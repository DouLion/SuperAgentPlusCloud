// Center AI 的 git 只读工具：列出项目仓库、看提交、读文件、全文搜索。
// 只执行只读 git 命令（log / show / grep）；不 fetch / pull / checkout / commit。
// 仓库按当前项目隔离；本地路径不返回给模型（只给 local_available）。

import fs from 'node:fs';
import { codedError } from '../db/json.mjs';
import { getRepository, listRepositories } from '../db/repositories.mjs';
import { listRepositoryCommits } from '../git/sync.mjs';
import { readCommits, readFileAt, searchGit } from '../git/reader.mjs';

const MAX_FILE_CHARS = 8000;
const MAX_MATCHES = 40;

function localAvailable(repository) {
  return Boolean(repository?.local_path) && fs.existsSync(repository.local_path);
}

function publicRepository(db, repository) {
  const count = db.prepare(
    "SELECT COUNT(*) AS n FROM external_facts WHERE repository_id = ? AND source = 'git'",
  ).get(repository.repository_id);
  return {
    repository_id: repository.repository_id,
    name: repository.name,
    url: repository.url,
    provider: repository.provider,
    status: repository.status,
    default_branch: repository.default_branch || null,
    last_branch: repository.last_branch || null,
    last_head: repository.last_head || null,
    last_synced_at: repository.last_synced_at || null,
    commit_count: Number(count?.n || 0),
    local_available: localAvailable(repository),
  };
}

function requireRepository(db, projectId, args) {
  const repositoryId = String(args?.repository_id ?? args?.repositoryId ?? '').trim();
  if (!repositoryId) throw codedError('REPOSITORY_ID_REQUIRED', '缺少 repository_id（先用 repo_list 查）', 400);
  const repository = getRepository(db, repositoryId);
  if (!repository) throw codedError('REPOSITORY_NOT_FOUND', `仓库不存在：${repositoryId}`, 404);
  if (repository.project_id !== projectId) {
    throw codedError('REPOSITORY_NOT_IN_PROJECT', '该仓库不属于当前项目，不能读取', 403);
  }
  return repository;
}

function shortCommit(commit) {
  return {
    sha: commit.sha,
    short_sha: String(commit.sha || '').slice(0, 12),
    author_name: commit.author_name || '',
    committed_at: commit.committed_at || '',
    subject: String(commit.subject || '').slice(0, 240),
    files_changed: (commit.files_changed || []).slice(0, 20),
  };
}

const TOOLS = [
  {
    name: 'repo_list',
    description: '列出当前项目登记的 git 仓库（名称、地址、默认分支、最近同步、提交数、本地是否可读）。先调用它拿 repository_id。',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
    handler: async ({ db, projectId }) => {
      const rows = listRepositories(db, { project_id: projectId });
      return { repositories: rows.map((row) => publicRepository(db, row)) };
    },
  },
  {
    name: 'repo_log',
    description: '看一个仓库的最近提交历史（sha、作者、时间、主题、改动文件）。本地仓库可读时读实时 git；否则返回最近一次同步的提交事实。',
    input_schema: {
      type: 'object',
      properties: {
        repository_id: { type: 'string', description: '仓库 ID（repo_…）；先用 repo_list 查' },
        limit: { type: 'integer', description: '返回条数，1–50，默认 20' },
        branch: { type: 'string', description: '分支 / tag / HEAD（可选，默认仓库默认分支）' },
      },
      required: ['repository_id'],
      additionalProperties: false,
    },
    handler: async ({ db, projectId, args }) => {
      const repository = requireRepository(db, projectId, args);
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 50);
      if (!localAvailable(repository)) {
        const commits = listRepositoryCommits(db, repository.repository_id, { limit });
        return {
          repository_id: repository.repository_id,
          source: 'synced_facts',
          warning: '本地仓库路径不可用，返回的是最近一次同步的提交事实（可能不是最新）。',
          synced_at: repository.last_synced_at || null,
          branch: repository.last_branch || null,
          commits: commits.map(shortCommit),
        };
      }
      const branch = String(args.branch || repository.default_branch || repository.last_branch || 'HEAD');
      const commits = await readCommits({ path: repository.local_path, branch, limit });
      return {
        repository_id: repository.repository_id,
        source: 'git',
        branch,
        commits: commits.map(shortCommit),
      };
    },
  },
  {
    name: 'repo_read_file',
    description: '读取仓库某个引用（默认 HEAD）下的一个文件内容，用于核对实现、配置或文档。只读，不改工作区。',
    input_schema: {
      type: 'object',
      properties: {
        repository_id: { type: 'string', description: '仓库 ID（repo_…）' },
        path: { type: 'string', description: '仓库内相对路径，例如 center/src/ai/advisor.mjs' },
        ref: { type: 'string', description: '分支 / tag / HEAD / sha（可选，默认 HEAD）' },
      },
      required: ['repository_id', 'path'],
      additionalProperties: false,
    },
    handler: async ({ db, projectId, args }) => {
      const repository = requireRepository(db, projectId, args);
      if (!localAvailable(repository)) {
        throw codedError('REPO_LOCAL_UNAVAILABLE', '仓库本地路径不可用，无法读取文件内容；可以用 repo_log 看已同步的提交，或请管理员在仓库页同步。', 409);
      }
      const ref = String(args.ref || 'HEAD');
      const raw = await readFileAt({ path: repository.local_path, filePath: args.path, ref });
      if (raw.slice(0, 4000).includes('\u0000')) {
        return { repository_id: repository.repository_id, path: args.path, ref, binary: true, message: '二进制文件，未返回内容' };
      }
      return {
        repository_id: repository.repository_id,
        path: args.path,
        ref,
        bytes: Buffer.byteLength(raw, 'utf8'),
        truncated: raw.length > MAX_FILE_CHARS,
        content: raw.slice(0, MAX_FILE_CHARS),
      };
    },
  },
  {
    name: 'repo_search',
    description: '在仓库某引用（默认 HEAD）的源码里全文搜索（git grep -F -i），返回文件、行号和匹配行。本地不可读时退化为搜索已同步的提交主题/改动文件。',
    input_schema: {
      type: 'object',
      properties: {
        repository_id: { type: 'string', description: '仓库 ID（repo_…）' },
        q: { type: 'string', description: '搜索词（固定字符串，不区分大小写）' },
        ref: { type: 'string', description: '分支 / tag / HEAD / sha（可选，默认 HEAD）' },
      },
      required: ['repository_id', 'q'],
      additionalProperties: false,
    },
    handler: async ({ db, projectId, args }) => {
      const repository = requireRepository(db, projectId, args);
      const query = String(args.q ?? '').trim();
      if (!query) throw codedError('GIT_QUERY_REQUIRED', '缺少搜索词 q', 400);
      if (!localAvailable(repository)) {
        const commits = listRepositoryCommits(db, repository.repository_id, { limit: 200 });
        const needle = query.toLowerCase();
        const matches = commits.filter((commit) => String(commit.subject || '').toLowerCase().includes(needle)
          || (commit.files_changed || []).some((name) => String(name).toLowerCase().includes(needle)))
          .slice(0, 20)
          .map((commit) => ({
            sha: commit.sha,
            subject: commit.subject,
            files_changed: (commit.files_changed || []).filter((name) => String(name).toLowerCase().includes(needle)).slice(0, 10),
          }));
        return {
          repository_id: repository.repository_id,
          source: 'synced_facts',
          warning: '本地仓库路径不可用，只搜索了已同步提交的主题和改动文件名，未搜索文件内容。',
          query,
          matches,
        };
      }
      const ref = String(args.ref || 'HEAD');
      const stdout = await searchGit({ path: repository.local_path, q: query, ref });
      const lines = stdout.split(/\r?\n/).filter((line) => line.trim() !== '');
      const matches = [];
      for (const line of lines.slice(0, MAX_MATCHES)) {
        const parsed = /^(.*?):(\d+):(.*)$/.exec(line);
        matches.push(parsed
          ? { path: parsed[1], line: Number(parsed[2]), text: parsed[3].slice(0, 300) }
          : { text: line.slice(0, 300) });
      }
      return {
        repository_id: repository.repository_id,
        source: 'git',
        query,
        ref,
        total_matches: lines.length,
        truncated: lines.length > MAX_MATCHES,
        matches,
      };
    },
  },
];

export const GIT_TOOL_NAMES = new Set(TOOLS.map((tool) => tool.name));

/** OpenAI tools 格式的定义（只含 name / description / parameters）。 */
export function gitToolDefinitions() {
  return TOOLS.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema,
    },
  }));
}

export async function runGitTool(db, projectId, name, args = {}) {
  const tool = TOOLS.find((one) => one.name === name);
  if (!tool) throw codedError('AI_TOOL_UNKNOWN', `未知工具：${name}`, 404);
  return tool.handler({ db, projectId, args: args && typeof args === 'object' ? args : {} });
}
