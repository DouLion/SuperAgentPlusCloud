// 用 gh 提交并推送：完全不调用 git，只走 GitHub 的 Git Data API。
//
//   node scripts/gh-git.mjs -m "做了什么：细节" [--branch master] [--dry-run] [path ...]
//
// 流程：取远端 ref → 算本地文件 blob → 建 blob → 建 tree（base_tree）→ 建 commit → PATCH ref。
// 删掉的文件在 tree 里用 sha=null 表示。
//
// 与 git 的差异只有一处需要自己复刻：仓库 core.autocrlf=true，文本文件提交时 CRLF 要归一成 LF，
// 否则算出来的 blob 和 git 的不一致，推上去等于把整个仓库换行符改一遍。
// 判定「文本」用 git 同款启发式：前 8000 字节里没有 NUL 就当文本。

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OWNER_REPO = 'DouLion/SuperAgentPlusCloud';

/** 始终跳过的目录（与 .gitignore 一致，另外补上 .git）。 */
const IGNORE_DIRS = new Set([
  '.git', '.tmp', '.taste-skill', '.entirecontext',
  'node_modules', '__pycache__', 'data', 'dist',
]);

const IGNORE_FILES = new Set([
  '.DS_Store', 'config.json',
]);

function isIgnored(rel) {
  const parts = rel.split('/');
  const base = parts.at(-1);
  if (parts.some((part) => IGNORE_DIRS.has(part))) return true;
  if (IGNORE_FILES.has(base)) return true;
  if (base.endsWith('.db')) return true;
  return false;
}

function walk(dir, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (isIgnored(rel)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

/** git 的 blob 对象哈希：sha1("blob <len>\0" + content)。 */
function blobSha(buffer) {
  const header = Buffer.from(`blob ${buffer.length}\0`, 'utf8');
  return crypto.createHash('sha1').update(header).update(buffer).digest('hex');
}

/** autocrlf=true：文本文件按 LF 归一后再算哈希。 */
function normalize(buffer) {
  const head = buffer.subarray(0, 8000);
  if (head.includes(0)) return buffer;
  return Buffer.from(buffer.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
}

function gh(args, { allowFail = false, input } = {}) {
  try {
    return execFileSync('gh', args, {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      ...(input === undefined ? {} : { input }),
    });
  } catch (error) {
    if (allowFail) return null;
    const detail = String(error?.stderr || error?.message || '').trim();
    throw new Error(`gh ${args.join(' ')} 失败：${detail}`);
  }
}

function ghJson(args) {
  const text = gh(args).trim();
  return text ? JSON.parse(text) : null;
}

/** `--jq` 取标量（字符串 / null）时用：返回纯文本而不是 JSON。 */
function ghText(args) {
  const text = gh(args).trim();
  return text === '' || text === 'null' ? null : text;
}

/**
 * 带 JSON body 的 API 调用。
 * `gh api -f` 只能发字符串，tree / parents 这种数组必须走 `--input -`，否则 422 Invalid tree info。
 */
function ghApiJson(method, endpoint, body) {
  return gh(['api', '-X', method, endpoint, '--input', '-'], { input: JSON.stringify(body) });
}

async function main() {
  const argv = process.argv.slice(2);
  const messageIndex = argv.findIndex((one) => one === '-m' || one === '--message');
  const dryRun = argv.includes('--dry-run');
  const branchFlag = argv.findIndex((one) => one === '--branch');
  const branch = branchFlag >= 0 ? argv[branchFlag + 1] : 'master';
  const paths = argv.filter((one, index) => {
    if (one.startsWith('-')) return false;
    if (messageIndex >= 0 && index === messageIndex + 1) return false;
    if (branchFlag >= 0 && index === branchFlag + 1) return false;
    return true;
  });
  const message = messageIndex >= 0 ? argv[messageIndex + 1] : '';

  if (!message) {
    console.error('用法：node scripts/gh-git.mjs -m "做了什么：细节" [--branch master] [--dry-run] [path ...]');
    process.exit(2);
  }

  // 1. 远端当前提交与 tree
  const ref = ghText(['api', `repos/${OWNER_REPO}/git/ref/heads/${branch}`, '--jq', '.object.sha']);
  const commit = ghJson(['api', `repos/${OWNER_REPO}/git/commits/${ref}`]);
  const baseTree = commit.tree.sha;
  const parentSha = ref;

  // 2. 远端已有文件（递归 tree）
  const remoteTree = ghJson(['api', `repos/${OWNER_REPO}/git/trees/${baseTree}?recursive=1`]);
  const remoteByPath = new Map(
    (remoteTree.tree || [])
      .filter((one) => one.type === 'blob')
      .map((one) => [one.path, one.sha]),
  );

  // 3. 本地文件
  const localFiles = walk(ROOT).filter((rel) => !paths.length || paths.some((p) => rel === p || rel.startsWith(`${p}/`)));
  const localByPath = new Map();
  for (const rel of localFiles) {
    const buffer = normalize(fs.readFileSync(path.join(ROOT, rel)));
    localByPath.set(rel, { sha: blobSha(buffer), buffer });
  }

  // 4. 差异
  const added = [];
  const modified = [];
  const removed = [];
  for (const [rel, info] of localByPath) {
    const before = remoteByPath.get(rel);
    if (!before) added.push(rel);
    else if (before !== info.sha) modified.push(rel);
  }
  for (const rel of remoteByPath.keys()) {
    // 被忽略的目录（.taste-skill/ .tmp/ …）里的历史文件不算「删除」：
    // .gitignore 不会让已跟踪的文件变成未跟踪，git 也照样当它还在。
    if (isIgnored(rel)) continue;
    if (!localByPath.has(rel)) removed.push(rel);
  }

  console.log(`远端 ${branch}：${parentSha.slice(0, 7)}  tree ${baseTree.slice(0, 7)}`);
  console.log(`新增 ${added.length} / 修改 ${modified.length} / 删除 ${removed.length}`);
  for (const rel of [...added, ...modified, ...removed]) console.log(`  ${rel}`);

  if (added.length + modified.length + removed.length === 0) {
    console.log('没有变化，不建提交。');
    return;
  }
  if (dryRun) {
    console.log('--dry-run：到此为止，未推送。');
    return;
  }

  // 5. 建 blob
  const tree = [];
  const pending = [...added, ...modified];
  for (let index = 0; index < pending.length; index += 1) {
    const rel = pending[index];
    const info = localByPath.get(rel);
    const created = ghText([
      'api', '-X', 'POST', `repos/${OWNER_REPO}/git/blobs`,
      '-f', `content=${info.buffer.toString('base64')}`,
      '-f', 'encoding=base64',
      '--jq', '.sha',
    ]);
    tree.push({ path: rel, mode: '100644', type: 'blob', sha: created });
    process.stdout.write(`\r建 blob ${index + 1}/${pending.length}`);
  }
  process.stdout.write('\n');
  for (const rel of removed) tree.push({ path: rel, mode: '100644', type: 'blob', sha: null });

  // 6. 建 tree / commit / 更新 ref
  const newTree = JSON.parse(
    ghApiJson('POST', `repos/${OWNER_REPO}/git/trees`, { base_tree: baseTree, tree }),
  ).sha;
  const newCommit = JSON.parse(
    ghApiJson('POST', `repos/${OWNER_REPO}/git/commits`, {
      message,
      tree: newTree,
      parents: [parentSha],
    }),
  ).sha;
  ghApiJson('PATCH', `repos/${OWNER_REPO}/git/refs/heads/${branch}`, {
    sha: newCommit,
    force: false,
  });

  console.log(`已推送 ${branch}：${parentSha.slice(0, 7)} → ${newCommit.slice(0, 7)}（tree ${newTree.slice(0, 7)}）`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
