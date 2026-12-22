// P1 §3.2 Commit Patch：只读读取某个 commit 的 stat 与 patch。
// 安全边界见 docs/p1/P1-spec.md §6.5：
// - 只执行 `git show --no-color --stat --patch --unified=3 <sha>`，参数走 execFile 数组，不拼 shell；
// - sha 必须匹配 ^[0-9a-f]{7,40}$；
// - local_path 必须绝对路径，realpath 后不得逃逸出登记路径；
// - 环境变量 GIT_TERMINAL_PROMPT=0 / GIT_OPTIONAL_LOCKS=0 / LC_ALL=C，超时 10s；
// - patch 上限 512 KiB，截断点落在完整行边界，返回 patch_bytes / patch_total_bytes / truncated_at_line；
// - 错误信息只含仓库名与相对路径，不含 local_path 绝对路径。

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { codedError, decodeJson } from '../db/json.mjs';

const defaultRun = promisify(execFile);

/** patch 文本上限：512 KiB。 */
export const PATCH_MAX_BYTES = 512 * 1024;
/** 单条 git 命令超时（复用 reader.mjs 的 10s）。 */
export const PATCH_TIMEOUT_MS = 10_000;
/** 读入上限（复用 reader.mjs 的 16 MB）。 */
export const PATCH_MAX_BUFFER = 16 * 1024 * 1024;
/** 合法 commit hash：7–40 位小写十六进制。 */
export const SHA_PATTERN = /^[0-9a-f]{7,40}$/;

/** 只读 git 的环境：禁止交互提示、禁止可选锁、固定输出语言。 */
const GIT_ENV = {
  ...process.env,
  GIT_TERMINAL_PROMPT: '0',
  GIT_OPTIONAL_LOCKS: '0',
  LC_ALL: 'C',
};

/** git 认为「找不到这个提交」时写进 stderr 的说法。 */
const NOT_FOUND_PATTERNS = [
  /unknown revision/i,
  /bad revision/i,
  /bad object/i,
  /invalid object name/i,
  /needed a single revision/i,
  /does not have any commits yet/i,
  /ambiguous argument/i,
];

/** 取 commit_refs 里某项的 hash；兼容字符串与 hash / sha / commit_sha 写法。 */
function refHashOf(ref) {
  if (typeof ref === 'string') return ref.trim();
  if (!ref || typeof ref !== 'object') return '';
  return String(ref.hash ?? ref.sha ?? ref.commit_sha ?? '').trim();
}

function samePath(left, right) {
  const a = path.resolve(left);
  const b = path.resolve(right);
  if (process.platform === 'win32') return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

function withinPath(child, parent) {
  const c = path.resolve(child);
  const p = path.resolve(parent);
  if (process.platform === 'win32') {
    const lc = c.toLowerCase();
    const lp = p.toLowerCase();
    return lc === lp || lc.startsWith(`${lp}\\`) || lc.startsWith(`${lp}/`);
  }
  return c === p || c.startsWith(`${p}${path.sep}`);
}

/**
 * 校验并解析仓库根目录：绝对路径、存在、是目录、realpath 不逃逸出登记路径。
 * @returns {string} 解析后的真实路径
 */
export function resolveRepositoryRoot(repositoryPath, repositoryName = '') {
  const label = repositoryName ? `仓库 ${repositoryName}` : '仓库';
  if (typeof repositoryPath !== 'string' || repositoryPath.trim() === '') {
    throw codedError('REPOSITORY_PATH_MISSING', `${label}未配置本地路径（local_path）`, 409);
  }
  if (!path.isAbsolute(repositoryPath)) {
    throw codedError('REPOSITORY_PATH_INVALID', `${label}的本地路径必须是绝对路径`, 400);
  }
  let stat;
  try {
    stat = fs.statSync(repositoryPath);
  } catch {
    throw codedError('REPOSITORY_PATH_MISSING', `${label}的本地路径不存在`, 409);
  }
  if (!stat.isDirectory()) {
    throw codedError('REPOSITORY_PATH_INVALID', `${label}的本地路径不是目录`, 400);
  }
  let real;
  try {
    real = fs.realpathSync(repositoryPath);
  } catch {
    throw codedError('REPOSITORY_PATH_INVALID', `${label}的本地路径无法解析`, 400);
  }
  // 符号链接逃逸：解析后的路径必须仍落在登记的本地路径内。
  if (!samePath(real, repositoryPath) && !withinPath(real, repositoryPath)) {
    throw codedError('REPOSITORY_PATH_INVALID', `${label}解析后的路径不在登记的本地路径内`, 400);
  }
  return path.resolve(real);
}

/** 把绝对路径从错误信息里抹掉，只留仓库名与相对路径。 */
function redact(text, root) {
  if (!root) return text;
  return String(text).split(root).join('<repo>');
}

/**
 * 按字节上限截断 patch，截断点落在完整行边界。
 * @returns {{patch: string, truncated: boolean, patch_bytes: number,
 *   patch_total_bytes: number, truncated_at_line: number|null}}
 */
export function truncatePatch(text, maxBytes = PATCH_MAX_BYTES) {
  const source = String(text ?? '');
  const buffer = Buffer.from(source, 'utf8');
  if (buffer.length <= maxBytes) {
    return {
      patch: source,
      truncated: false,
      patch_bytes: buffer.length,
      patch_total_bytes: buffer.length,
      truncated_at_line: null,
    };
  }

  let cut = maxBytes;
  let sliced = buffer.subarray(0, cut).toString('utf8');
  // 截断落在多字节字符中间时回退一个字节。
  if (sliced.endsWith('\uFFFD')) {
    cut -= 1;
    sliced = buffer.subarray(0, cut).toString('utf8');
  }
  // 回退到上一个换行，保证不返回半行。
  const lastNewline = sliced.lastIndexOf('\n');
  if (lastNewline > 0) sliced = sliced.slice(0, lastNewline + 1);

  const keptLines = sliced.replace(/\n$/, '').split('\n');
  return {
    patch: sliced,
    truncated: true,
    patch_bytes: Buffer.byteLength(sliced, 'utf8'),
    patch_total_bytes: buffer.length,
    truncated_at_line: keptLines.length + 1,
  };
}

/** 从 patch 里摘出二进制文件（前端显示「二进制文件，不展示内容」）。 */
export function detectBinaryFiles(patchText) {
  const found = new Map();
  for (const line of String(patchText ?? '').split('\n')) {
    const match = /^Binary files (.*) and (.*) differ$/.exec(line.trim());
    if (!match) continue;
    const raw = match[1].replace(/^[ab]\//, '');
    if (raw && !found.has(raw)) found.set(raw, { path: raw });
  }
  return [...found.values()];
}

/**
 * 解析 `git show --stat --patch` 的输出：头部元信息、stat 块与 patch 块。
 * @returns {{sha: string, subject: string, author: string, committed_at: string,
 *   stat: string, patch: string}}
 */
export function parseShowOutput(output = '') {
  const lines = String(output).replace(/\r\n/g, '\n').split('\n');
  const diffIndex = lines.findIndex((line) => line.startsWith('diff --git '));
  const headLines = diffIndex === -1 ? lines : lines.slice(0, diffIndex);
  const patch = diffIndex === -1 ? '' : lines.slice(diffIndex).join('\n').replace(/\n+$/, '');

  let sha = '';
  let author = '';
  let committedAt = '';
  let dateIndex = -1;
  for (let index = 0; index < headLines.length; index += 1) {
    const line = headLines[index];
    if (!sha) {
      const commitMatch = /^commit\s+([0-9a-fA-F]{7,64})/.exec(line);
      if (commitMatch) sha = commitMatch[1];
    }
    if (!author) {
      const authorMatch = /^Author:\s*(.*)$/.exec(line);
      if (authorMatch) author = authorMatch[1].trim();
    }
    if (dateIndex === -1) {
      const dateMatch = /^Date:\s*(.*)$/.exec(line);
      if (dateMatch) {
        committedAt = dateMatch[1].trim();
        dateIndex = index;
      }
    }
  }

  // 提交信息是 Date 之后缩进 4 空格的块；其后的非空行是 stat。
  let cursor = dateIndex === -1 ? 0 : dateIndex + 1;
  while (cursor < headLines.length && headLines[cursor].trim() === '') cursor += 1;
  const messageLines = [];
  while (cursor < headLines.length) {
    const line = headLines[cursor];
    if (!line.startsWith('    ')) break;
    messageLines.push(line.trim());
    cursor += 1;
  }
  const stat = headLines.slice(cursor).filter((line) => line.trim() !== '').join('\n').trim();

  return {
    sha,
    subject: messageLines[0] ?? '',
    author,
    committed_at: committedAt,
    stat,
    patch,
  };
}

/** 把 git 失败翻译成稳定错误码；错误信息不含绝对路径。 */
function mapGitError(error, revision, root, repositoryName) {
  const label = repositoryName ? `仓库 ${repositoryName}` : '仓库';
  if (error?.code === 'ENOENT') {
    return codedError('GIT_UNAVAILABLE', '未安装 git 或不在 PATH 中', 503);
  }
  if (error?.killed || error?.signal === 'SIGTERM' || error?.code === 'ETIMEDOUT') {
    return codedError('GIT_TIMEOUT', `读取提交 ${revision} 超时`, 504);
  }
  const stderr = redact(String(error?.stderr || error?.message || '').trim(), root);
  if (/not a git repository/i.test(stderr)) {
    return codedError('REPOSITORY_PATH_INVALID', `${label}不是 git 仓库`, 400);
  }
  if (NOT_FOUND_PATTERNS.some((pattern) => pattern.test(stderr))) {
    return codedError('COMMIT_NOT_FOUND', `提交不存在：${revision}`, 404);
  }
  return codedError('GIT_COMMAND_FAILED', `${label} 读取提交 ${revision} 失败：${stderr.slice(0, 200)}`, 502);
}

/**
 * 读取某个 commit 的 patch。
 * @param {object} input
 * @param {string} input.repositoryPath 仓库本地路径（project_repositories.local_path）
 * @param {string} [input.repositoryName] 仓库名，仅用于错误信息
 * @param {string} input.hash commit hash（7–40 位小写十六进制）
 * @param {Function} [input.run] 可注入的执行器，默认 promisify(execFile)
 * @returns {Promise<object>} sha/subject/author/committed_at/stat/patch/truncated/...
 */
export async function readCommitPatch(input = {}) {
  const revision = String(input.hash ?? '').trim();
  if (!SHA_PATTERN.test(revision)) {
    throw codedError('COMMIT_REF_INVALID', 'commit hash 必须是 7–40 位小写十六进制字符串', 400);
  }
  const repositoryName = input.repositoryName ?? input.repository_name ?? '';
  const root = resolveRepositoryRoot(input.repositoryPath ?? input.local_path ?? '', repositoryName);
  const run = input.run ?? defaultRun;
  const timeoutMs = Number(input.timeoutMs) || PATCH_TIMEOUT_MS;

  let stdout;
  try {
    const result = await run(
      'git',
      ['-C', root, 'show', '--no-color', '--stat', '--patch', '--unified=3', revision],
      { timeout: timeoutMs, maxBuffer: PATCH_MAX_BUFFER, windowsHide: true, env: GIT_ENV },
    );
    stdout = result?.stdout ?? '';
  } catch (error) {
    throw mapGitError(error, revision, root, repositoryName);
  }

  const parsed = parseShowOutput(stdout);
  const truncated = truncatePatch(parsed.patch);
  return {
    sha: parsed.sha || revision,
    subject: parsed.subject,
    author: parsed.author,
    committed_at: parsed.committed_at,
    stat: parsed.stat,
    patch: truncated.patch,
    truncated: truncated.truncated,
    patch_bytes: truncated.patch_bytes,
    patch_total_bytes: truncated.patch_total_bytes,
    truncated_at_line: truncated.truncated_at_line,
    binary_files: detectBinaryFiles(parsed.patch),
  };
}

/**
 * 从提交的 commit_refs 里定位 hash 对应的仓库行。
 * 解析顺序（P1-spec §6.5 D11）：
 *   commit_ref.repository_id → external_fact → repo 匹配 url/name → 项目下唯一可用仓库。
 * @param {object} db
 * @param {{project_id?: string, commit_refs?: Array|string}} submission
 * @param {string} hash
 * @returns {{repository: object, sha: string, ref: object|null, resolved_by: string}}
 */
export function resolveCommitRepository(db, submission = {}, hash) {
  const projectId = submission.project_id ?? null;
  const wanted = String(hash ?? '').trim();
  if (!SHA_PATTERN.test(wanted)) {
    throw codedError('COMMIT_REF_INVALID', 'commit hash 必须是 7–40 位小写十六进制字符串', 400);
  }

  const refs = Array.isArray(submission.commit_refs)
    ? submission.commit_refs
    : decodeJson(submission.commit_refs, []);
  const list = Array.isArray(refs) ? refs : [];

  const matchedRefs = list.filter((ref) => {
    const refHash = refHashOf(ref).toLowerCase();
    if (!refHash) return false;
    return refHash === wanted || refHash.startsWith(wanted) || wanted.startsWith(refHash);
  });
  if (matchedRefs.length === 0) {
    throw codedError('COMMIT_NOT_FOUND', `提交引用里没有 ${wanted}`, 404);
  }

  const ref = matchedRefs[0];
  const sha = refHashOf(ref);

  // 1) commit_ref.repository_id
  const refRepositoryId = ref && typeof ref === 'object'
    ? (ref.repository_id ?? ref.repositoryId ?? null)
    : null;
  if (refRepositoryId) {
    const row = db
      .prepare('SELECT * FROM project_repositories WHERE repository_id = ?')
      .get(refRepositoryId);
    if (!row || (projectId && row.project_id !== projectId)) {
      throw codedError(
        'REPOSITORY_NOT_FOUND',
        `提交引用的仓库不存在或不属于该项目：${refRepositoryId}`,
        404,
      );
    }
    return { repository: row, sha, ref, resolved_by: 'commit_ref' };
  }

  // 2) external_fact（git 提交事实里登记的仓库）
  let fact = db.prepare(`SELECT repository_id FROM external_facts
    WHERE project_id = ? AND source = 'git' AND kind = 'commit'
      AND external_id = ? AND repository_id IS NOT NULL
    LIMIT 1`).get(projectId, sha);
  if (!fact) {
    const prefixed = db.prepare(`SELECT repository_id FROM external_facts
      WHERE project_id = ? AND source = 'git' AND kind = 'commit'
        AND external_id LIKE ? AND repository_id IS NOT NULL
      LIMIT 2`).all(projectId, `${sha}%`);
    if (prefixed.length === 1) fact = prefixed[0];
  }
  if (fact?.repository_id) {
    const row = db
      .prepare('SELECT * FROM project_repositories WHERE repository_id = ?')
      .get(fact.repository_id);
    if (row) return { repository: row, sha, ref, resolved_by: 'external_fact' };
  }

  // 3) commit_ref.repo 匹配仓库名或 URL
  const repoName = ref && typeof ref === 'object'
    ? (ref.repo ?? ref.repository ?? ref.name ?? null)
    : null;
  if (repoName) {
    const rows = db.prepare(`SELECT * FROM project_repositories
      WHERE project_id = ? AND (name = ? OR url = ?)`).all(projectId, repoName, repoName);
    if (rows.length > 1) {
      throw codedError('REPOSITORY_AMBIGUOUS', `提交引用匹配到多个仓库：${repoName}`, 409);
    }
    if (rows.length === 1) return { repository: rows[0], sha, ref, resolved_by: 'repo_match' };
  }

  // 4) 项目下唯一可用仓库
  const usable = db.prepare(`SELECT * FROM project_repositories
    WHERE project_id = ? AND status = 'active'
      AND local_path IS NOT NULL AND local_path <> ''
    ORDER BY created_at ASC, repository_id ASC`).all(projectId);
  if (usable.length === 1) {
    return { repository: usable[0], sha, ref, resolved_by: 'fallback_single_repo' };
  }
  if (usable.length > 1) {
    throw codedError(
      'REPOSITORY_AMBIGUOUS',
      '项目下有多个配置了本地路径的仓库，无法判定提交属于哪个仓库',
      409,
    );
  }
  throw codedError('REPOSITORY_PATH_MISSING', '项目下没有配置本地路径的仓库，无法读取 patch', 409);
}
