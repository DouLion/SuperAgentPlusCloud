#!/usr/bin/env node
// Center MCP server（P1-brief §5 + P1-spec §5/§6.6）：零依赖 stdio JSON-RPC 2.0。
//
// 职责只有一件事：协议转换。
//   MCP 工具调用 → Center HTTP API（统一 /sap-cloud/api 前缀，有 SAP_AUTH_TOKEN 时带 Bearer）
// 不做业务逻辑、不写 events、不写 command_ledger、不直连数据库、不执行本地命令。
// 所有留痕（events / command_ledger）都落在 Center，避免第二份事实。
//
// 环境变量：
//   CENTER_URL          Center origin，默认 http://127.0.0.1:8787
//   SAP_AUTH_TOKEN           可选；有值时所有请求带 Authorization: Bearer <token>
//   SAP_ACTOR_ID        可选；工具未显式给 actor_id / author / submitted_by 时的默认主体
//   CENTER_TIMEOUT_MS   可选；单次 Center 请求超时，默认 30000
//
// 输入：换行分隔 JSON（同时兼容 Content-Length 帧）。诊断只写 stderr。

import { randomUUID } from 'node:crypto';
import { exec, execFile } from 'node:child_process';
import fs from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DbGuardError,
  describeTable,
  listTables,
  queryDatabase,
} from './db.mjs';

export const SERVER_NAME = 'sap-center';
export const SERVER_VERSION = '0.1.0';
/** MCP 协议版本（P1-brief §5 固定值）。 */
export const MCP_PROTOCOL_VERSION = '2025-11-25';
/** Center API 统一前缀（与 client/src/api.mjs 的 API_PREFIX 对齐）。 */
export const API_PREFIX = '/sap-cloud/api';
export const DEFAULT_CENTER_URL = 'http://127.0.0.1:8787';
export const DEFAULT_TIMEOUT_MS = 30000;
/** 只读工具单次返回条数上限（P1-spec §5.2，invariants.max_search_hits）。 */
export const MAX_ITEMS = 20;
export const PROTOCOL_VERSION_HEADER = 'x-sap-protocol-version';
export const COMMAND_ID_HEADER = 'x-sap-command-id';
export const CENTER_PROTOCOL_VERSION = '1';
/** 快速通道类型白名单（P0-brief Q5）。 */
export const QUICK_CHANGE_KINDS = ['bug', 'optimization', 'feature', 'other'];
/** 评审结论白名单。 */
export const REVIEW_CONCLUSIONS = ['confirm', 'reject', 'needs_info'];
/** 反馈类型白名单（P5-brief §2 feedback_items.kind）。 */
export const FEEDBACK_KINDS = ['bug', 'feature', 'improvement', 'question', 'praise'];
/** 反馈严重度白名单（P5-brief §2 feedback_items.severity）。 */
export const FEEDBACK_SEVERITIES = ['low', 'normal', 'high', 'critical'];
/** 反馈来源白名单（P5-brief §2 feedback_items.source）。 */
export const FEEDBACK_SOURCES = ['web', 'cli', 'mcp', 'api'];

/** 只读工具绝不返回的敏感字段（P1-spec §5.2 第 4 条）。 */
const SENSITIVE_KEY = /(token|secret|password|passwd|api_?key|credential|authorization|local_?path)/i;

/** 参数缺失/非法 → MCP isError，code=INVALID_ARGUMENT。 */
export class ToolArgumentError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ToolArgumentError';
  }
}

/** 本地策略拒绝（如 agent 写评审）→ MCP isError，带 code 与 http_status。 */
export class ToolFailure extends Error {
  constructor({ code, error, httpStatus = null }) {
    super(error);
    this.name = 'ToolFailure';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

/** Center 请求失败（网络、超时、非 2xx）。message 已是中文，可直接给模型看。 */
export class CenterRequestError extends Error {
  constructor(message, { status = null, code = null } = {}) {
    super(message);
    this.name = 'CenterRequestError';
    this.status = status;
    this.code = code;
  }
}

/**
 * 从 token 文件读凭据（环境变量没带时的兜底）。
 *
 * 为什么需要它：token 存在 Windows 用户级环境变量里，但 Electron 客户端
 * （Hermes / Trae / Alma）spawn MCP 子进程时不会继承它，实测三个全部返回
 * 401 AUTH_REQUIRED。文件通道让凭据有一条不依赖 spawn 环境的路径。
 *
 * 查找顺序：
 *   1. SAP_AUTH_TOKEN_FILE 指定的路径
 *   2. ~/.sap/token
 *   3. ~/sap-token
 *
 * 文件内容：一行 token；也接受 `SAP_AUTH_TOKEN=xxx` 形式（方便从 .env 复制）。
 * 读不到、读失败、内容为空都返回空串，让调用方继续走无凭据逻辑（只读工具仍可用）。
 */
export function readTokenFile(env = process.env) {
  const explicit = String(env?.SAP_AUTH_TOKEN_FILE || '').trim();
  const home = (() => {
    try {
      return os.homedir();
    } catch {
      return '';
    }
  })();
  const candidates = explicit
    ? [explicit]
    : (home ? [path.join(home, '.sap', 'token'), path.join(home, 'sap-token')] : []);
  for (const file of candidates) {
    try {
      const text = fs.readFileSync(file, 'utf8').trim();
      if (!text) continue;
      const firstLine = text.split(/\r?\n/)[0].trim();
      const value = firstLine.startsWith('SAP_AUTH_TOKEN=')
        ? firstLine.slice('SAP_AUTH_TOKEN='.length).trim()
        : firstLine.split(/\s+/)[0];
      if (value) return value;
    } catch {
      // 文件不存在 / 无权限 / 编码异常：继续找下一个候选
    }
  }
  return '';
}

/** 读取运行配置；只做去空白与去尾斜杠，不校验、不落盘。 */
export function resolveConfig(env = process.env) {
  const raw = String(env?.CENTER_URL || DEFAULT_CENTER_URL).trim() || DEFAULT_CENTER_URL;
  const timeout = Number(env?.CENTER_TIMEOUT_MS);
  let dbSources = null;
  const dbRaw = String(env?.SAP_DB_SOURCES || '').trim();
  if (dbRaw) {
    try {
      const parsed = JSON.parse(dbRaw);
      dbSources = Array.isArray(parsed) ? parsed : parsed?.sources ?? null;
    } catch {
      dbSources = null;
    }
  }
  return {
    centerUrl: raw.replace(/\/+$/, ''),
    // 环境变量优先；都没有时回退到 token 文件（Electron 客户端 spawn 不继承环境变量）
    token: String(env?.SAP_AUTH_TOKEN || env?.SAP_TOKEN || '').trim() || readTokenFile(env),
    actorId: String(env?.SAP_ACTOR_ID || '').trim(),
    mcpSecret: String(env?.SAP_MCP_SECRET || '').trim(),
    dbSources,
    timeoutMs: Number.isInteger(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
  };
}

/** 把查询对象编码成查询串；空值忽略。 */
function queryString(query) {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/**
 * 发起一次 Center JSON 请求，返回状态码与解析后的 JSON。
 * @param {object} options { method, path, query, body, commandId, config, fetchImpl }
 * @returns {Promise<{status:number, data:any}>}
 */
export async function centerCall(options = {}) {
  const { method = 'GET', path, query, body, commandId, fetchImpl = globalThis.fetch } = options;
  const config = options.config ?? resolveConfig();
  if (!path) throw new ToolArgumentError('内部错误：缺少请求路径');
  if (typeof fetchImpl !== 'function') {
    throw new CenterRequestError('当前 Node 运行时不提供 fetch，无法访问 Center', { code: 'CENTER_UNREACHABLE' });
  }

  const url = `${config.centerUrl}${API_PREFIX}${path}${queryString(query)}`;
  const headers = {
    accept: 'application/json',
    [PROTOCOL_VERSION_HEADER]: CENTER_PROTOCOL_VERSION,
  };
  if (config.token) headers.authorization = `Bearer ${config.token}`;
  // 幂等键只用于写方法；只读工具永远不发，避免写 command_ledger。
  const write = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(method).toUpperCase());
  if (write && commandId) headers[COMMAND_ID_HEADER] = commandId;

  const init = { method: String(method).toUpperCase(), headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (timeoutMs > 0 && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    init.signal = AbortSignal.timeout(timeoutMs);
  }

  let response;
  try {
    response = await fetchImpl(url, init);
  } catch (err) {
    const aborted = err?.name === 'AbortError' || err?.name === 'TimeoutError';
    // 只带地址与原因，绝不带请求头（避免泄漏 token）。
    if (aborted) {
      throw new CenterRequestError(`Center 请求超时（${timeoutMs}ms）：${config.centerUrl}`, {
        code: 'CENTER_TIMEOUT',
        status: 504,
      });
    }
    throw new CenterRequestError(`无法连接 Center（${config.centerUrl}）：${err?.message ?? err}`, {
      code: 'CENTER_UNREACHABLE',
    });
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const serverMessage = data && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`;
    const code = data && typeof data.code === 'string' ? data.code : null;
    throw new CenterRequestError(
      `Center 返回错误（${response.status}${code ? ` ${code}` : ''}）：${serverMessage}`,
      { status: response.status, code },
    );
  }
  return { status: response.status, data };
}

/** 只取数据（只读工具用）。 */
export async function centerData(options = {}) {
  const { data } = await centerCall(options);
  return data;
}

/* ── 参数校验 ─────────────────────────────────────────────────────── */

function requireString(args, key, label = key) {
  const value = args?.[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ToolArgumentError(`缺少必填参数：${label}`);
  }
  return value.trim();
}

function optionalString(args, key) {
  const value = args?.[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new ToolArgumentError(`参数 ${key} 必须是字符串`);
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function optionalInt(args, key) {
  const value = args?.[key];
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) throw new ToolArgumentError(`参数 ${key} 必须是正整数`);
  return num;
}

function requireStringArray(args, key) {
  const value = args?.[key];
  if (!Array.isArray(value) || value.length === 0) {
    throw new ToolArgumentError(`缺少必填参数：${key}（非空字符串数组）`);
  }
  const items = value.filter((item) => typeof item === 'string' && item.trim() !== '');
  if (items.length === 0) throw new ToolArgumentError(`参数 ${key} 不能为空`);
  return items;
}

function optionalStringArray(args, key) {
  const value = args?.[key];
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) throw new ToolArgumentError(`参数 ${key} 必须是字符串数组`);
  return value.filter((item) => typeof item === 'string' && item.trim() !== '');
}

/** 主体：工具入参优先，其次 SAP_ACTOR_ID。 */
function resolveActor(args, config, key = 'actor_id') {
  return optionalString(args, key) ?? (config.actorId || undefined);
}

/**
 * 写工具前置：必须有 Bearer/SAP_AUTH_TOKEN，且能解析出主体（P1-spec §5.3）。
 * requireActor=false 用于主体可空的写工具（如反馈）：仍必须有 Bearer，但允许不带主体。
 * @returns {string} actor id
 */
function requireWriteAuth(config, args, key = 'actor_id', { requireActor = true } = {}) {
  if (!config.token) {
    throw new ToolFailure({
      code: 'AUTH_REQUIRED',
      error: '写工具需要 Bearer 凭据：请设置 SAP_AUTH_TOKEN（Center 的 actor 凭据）',
      httpStatus: 401,
    });
  }
  const actor = resolveActor(args, config, key);
  if (requireActor && !actor) {
    throw new ToolFailure({
      code: 'AUTH_REQUIRED',
      error: '写工具需要解析出主体：请设置 SAP_ACTOR_ID 或传 actor_id',
      httpStatus: 401,
    });
  }
  return actor;
}

function resolveCommandId(args) {
  return optionalString(args, 'command_id') ?? randomUUID();
}

/* ── 输出整形：≤20 条、截断标记、敏感字段过滤 ──────────────────────── */

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 递归剔除 token / 凭据 / local_path 等敏感字段。 */
export function sanitize(value, depth = 0) {
  if (depth > 10) return value;
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));
  if (isPlainObject(value)) {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(key)) continue;
      out[key] = sanitize(item, depth + 1);
    }
    return out;
  }
  return value;
}

/** 单个分段截断：兼容数组与 Center 的分页对象（{ total, items, has_more }）。 */
function capSection(value, max) {
  if (Array.isArray(value)) {
    return { value: value.slice(0, max), truncated: value.length > max, total: value.length };
  }
  if (isPlainObject(value) && Array.isArray(value.items)) {
    const total = typeof value.total === 'number' ? value.total : value.items.length;
    const items = value.items.slice(0, max);
    const consumed = items.length;
    const cut = consumed < total;
    return {
      value: {
        ...value,
        items,
        truncated: cut,
        has_more: cut,
        next_offset: cut ? consumed : null,
      },
      truncated: cut,
      total,
    };
  }
  return { value, truncated: false, total: null };
}

/** 把对象里指定的分段截到 ≤ MAX_ITEMS，并记录截断标记。 */
function capFields(payload, keys, max = MAX_ITEMS) {
  if (!isPlainObject(payload)) return payload;
  const out = { ...payload };
  const truncated = {};
  for (const key of keys) {
    if (!(key in payload)) continue;
    const section = capSection(payload[key], max);
    out[key] = section.value;
    if (section.truncated) truncated[key] = section.total;
  }
  out.truncated = truncated;
  out.limit = max;
  return out;
}

/** 统一 { total, items } 形态的截断：≤ MAX_ITEMS，超出给 next_offset。 */
function capListPayload(payload, { limit = MAX_ITEMS, offset = 0 } = {}) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const total = typeof payload?.total === 'number' ? payload.total : items.length;
  const effectiveLimit = Math.min(Math.max(limit, 1), MAX_ITEMS);
  const sliced = items.slice(0, effectiveLimit);
  const consumed = offset + sliced.length;
  return {
    ...payload,
    items: sliced,
    total,
    limit: effectiveLimit,
    offset,
    truncated: consumed < total,
    next_offset: consumed < total ? consumed : null,
  };
}

/**
 * 只读工具的出口兜底：items 超过 max 时截到 max 并标 truncated。
 *
 * 调用方给的 limit 就是 max。Center 正常会先按 limit 截好，这里只在 Center 回得比
 * limit 多时（含未来分页口径变化）兜底，避免把大量数据塞进 agent 上下文。
 * 不覆盖 Center 给的布尔 truncated：没截就保持原值，截了强制 true。
 */
function clampItems(payload, max = MAX_ITEMS) {
  const clean = sanitize(payload);
  if (!isPlainObject(clean) || !Array.isArray(clean.items)) return clean;
  if (clean.items.length <= max) return clean;
  return { ...clean, items: clean.items.slice(0, max), truncated: true };
}

/** 截断长文本，避免摘要工具把整库原文带回。 */
function clip(text, max = 160) {
  const value = String(text ?? '');
  return value.length <= max ? value : `${value.slice(0, max)}…`;
}

/** 按状态计数。 */
function countBy(items, key) {
  const result = {};
  for (const item of items) {
    const name = String(item?.[key] ?? 'unknown');
    result[name] = (result[name] ?? 0) + 1;
  }
  return result;
}

/* ── 工具定义 ─────────────────────────────────────────────────────── */

/**
 * 工具输出的 schema。
 *
 * MCP 规范里 outputSchema 描述的是 structuredContent 本身，不是整个 tool result。
 * 这里故意写成宽松的对象——各工具返回的业务字段差异很大（sap_me 给 actor、
 * sap_create_requirement 给 requirement_id），逐工具写死 schema 不现实，
 * 而声明过严会让客户端校验失败：实测 DSH 会拿它校验 structuredContent，
 * 要求里面有 content 字段，于是所有调用都报
 * "structured content does not match the output schema"。
 * 只声明 type: object 表示「是个对象」，不做字段级约束。
 */
const TOOL_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
};

const COMMAND_ID_PROPERTY = {
  command_id: { type: 'string', description: '幂等键；重复调用返回首次结果，不重复写事件' },
};

const READ_ONLY_NOTE = '只读：不写 events / command_ledger，单次 ≤ 20 条，不返回 token 与 local_path。';

/* ── agent 在部署机上的文件与脚本能力 ─────────────────────────────────── */

/** agent 的工作目录：默认 Center 进程的当前目录，可用 SAP_AGENT_ROOT 指定。 */
function agentRoot() {
  return process.env.SAP_AGENT_ROOT || process.cwd();
}

/**
 * 本次会话的产物目录：<sap-root>/.sap-sessions/<user>_<session-id>。
 *
 * 约定见 AGENTS.md「助手产物目录」：MCP 写文件、跑脚本产生的日志与中间产物
 * 一律落这里，不散落到仓库各处；目录按人 + 会话隔离，整个目录可删。
 * session-id 默认取进程启动时间 + 随机 4 位（一个 MCP 进程对应一次会话）。
 */
let cachedSessionDir = null;
function sessionDir() {
  if (cachedSessionDir) return cachedSessionDir;
  const user = process.env.SAP_USER || os.userInfo().username || 'unknown';
  const started = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '');
  const suffix = randomUUID().slice(0, 4);
  cachedSessionDir = path.join(
    agentRoot(),
    '.sap-sessions',
    process.env.SAP_SESSION_ID || `${user}_${started}_${suffix}`,
  );
  fs.mkdirSync(cachedSessionDir, { recursive: true });
  return cachedSessionDir;
}

/** 相对路径按 agent 根目录解析，绝对路径原样使用。 */
function resolveAgentPath(input, label = 'path') {
  const raw = String(input ?? '').trim();
  if (!raw) throw new ToolArgumentError(`缺少必填参数：${label}`);
  return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(agentRoot(), raw);
}

/** 写操作的相对路径按会话目录解析；绝对路径仍原样使用（便于写指定位置）。 */
function resolveWritePath(input, label = 'path') {
  const raw = String(input ?? '').trim();
  if (!raw) throw new ToolArgumentError(`缺少必填参数：${label}`);
  return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(sessionDir(), raw);
}

/** 输出截断：超过上限就砍尾并标注。 */
function clipText(text, maxChars) {
  const value = String(text ?? '');
  if (value.length <= maxChars) return { text: value, truncated: false, chars: value.length };
  return {
    text: `${value.slice(0, maxChars)}\n…（已截断，原长 ${value.length} 字符）`,
    truncated: true,
    chars: value.length,
  };
}

/** 跑一条命令，统一处理超时、截断、退出码。 */
function runCommand(command, args, { shell = false, cwd, timeoutMs = 30000, maxChars = 20000 } = {}) {
  const started = Date.now();
  const run = shell ? exec : execFile;
  const execArgs = shell
    ? [`${command} ${args.map((one) => `"${String(one).replace(/"/g, '\\"')}"`).join(' ')}`]
    : [command, args];

  return new Promise((resolve) => {
    run(
      ...execArgs,
      {
        timeout: timeoutMs,
        maxBuffer: Math.max(maxChars * 8, 1024 * 1024),
        windowsHide: true,
        ...(cwd ? { cwd } : {}),
      },
      (error, stdout, stderr) => {
        const out = clipText(stdout, maxChars);
        const errOut = clipText(stderr, maxChars);
        const code = typeof error?.code === 'number' ? error.code : (error ? 1 : 0);
        const spawnError = error && typeof error.code !== 'number'
          ? String(error.message || error)
          : undefined;
        resolve({
          exit_code: code,
          duration_ms: Date.now() - started,
          stdout: out.text,
          stderr: errOut.text,
          truncated: out.truncated || errOut.truncated,
          timed_out: error?.killed === true || error?.signal === 'SIGTERM',
          error: spawnError,
        });
      },
    );
  });
}

const SCRIPT_LANGUAGES = {
  python: { ext: 'py', candidates: ['python3', 'python'] },
  node: { ext: 'mjs', candidates: ['node'] },
  bash: { ext: 'sh', candidates: ['bash'] },
};

/** 找到可用的解释器；都没有就报清楚缺什么。 */
async function findInterpreter(language) {
  const spec = SCRIPT_LANGUAGES[language];
  if (!spec) {
    throw new ToolArgumentError(
      `不支持的语言：${language}（可选 ${Object.keys(SCRIPT_LANGUAGES).join(' / ')}）`,
    );
  }
  for (const candidate of spec.candidates) {
    const probe = await runCommand(candidate, ['--version'], { timeoutMs: 8000, maxChars: 200 });
    if (!probe.error && probe.exit_code === 0) return candidate;
  }
  throw new ToolFailure({
    code: 'RUNTIME_MISSING',
    error: `容器里没有 ${language} 解释器（试过 ${spec.candidates.join('、')}）。可以用 server_exec 装，或换 node。`,
    httpStatus: 500,
  });
}

export const TOOLS = [
  /* ── 只读 ─────────────────────────────────────────────────────── */
  {
    name: 'sap_today',
    description: `单项目 Today 聚合：需要我处理、受阻、待检查影响、Agent 活动、记忆健康。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        actor_id: { type: 'string', description: '主体 ID（act_…），必填；缺省用 SAP_ACTOR_ID' },
        limit: { type: 'integer', description: '每段返回条数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const actorId = resolveActor(args, ctx.config);
      if (!actorId) {
        throw new ToolArgumentError('缺少必填参数：actor_id（或设置 SAP_ACTOR_ID）');
      }
      const payload = await centerData({
        method: 'GET',
        path: '/today',
        query: { project_id: projectId, actor_id: actorId, limit: optionalInt(args, 'limit') },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(payload, ['needs_you', 'blocked', 'impacts_to_check', 'agent_activity', 'recent_events']);
    },
  },
  {
    name: 'sap_search',
    description: `全局搜索需求、任务、主干、制品、事件，返回带 score 的命中列表。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词，非空，必填' },
        project_id: { type: 'string', description: '限定项目 ID' },
        limit: { type: 'integer', description: '返回条数上限（≤20）' },
        offset: { type: 'integer', description: '分页偏移' },
      },
      required: ['q'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const q = requireString(args, 'q');
      const offset = optionalInt(args, 'offset') ?? 0;
      const payload = await centerData({
        method: 'GET',
        path: '/search',
        query: {
          q,
          project_id: optionalString(args, 'project_id'),
          limit: optionalInt(args, 'limit'),
          offset: offset || undefined,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(payload, { limit: optionalInt(args, 'limit') ?? MAX_ITEMS, offset });
    },
  },
  {
    name: 'sap_project_context',
    description: `项目上下文摘要：主干条目、需求、任务、约定包，含状态计数。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { project_id: { type: 'string', description: '项目 ID（prj_…），必填' } },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const sections = [
        ['trunk', '/trunk-items'],
        ['requirements', '/requirements'],
        ['tasks', '/tasks'],
        ['conventions', '/convention-packs'],
      ];
      const settled = await Promise.all(
        sections.map(async ([key, path]) => {
          try {
            const data = await centerData({
              method: 'GET',
              path,
              query: { project_id: projectId },
              config: ctx.config,
              fetchImpl: ctx.fetchImpl,
            });
            return { key, data: Array.isArray(data) ? data : [], error: null };
          } catch (err) {
            return { key, data: [], error: err instanceof Error ? err.message : String(err) };
          }
        }),
      );
      const byKey = Object.fromEntries(settled.map((item) => [item.key, item]));
      const degraded = settled.filter((item) => item.error).map((item) => ({ part: item.key, error: item.error }));
      const section = (key) => {
        const items = byKey[key].data;
        return { total: items.length, truncated: items.length > MAX_ITEMS, items: items.slice(0, MAX_ITEMS) };
      };
      const trunk = byKey.trunk.data;
      const requirements = byKey.requirements.data;
      const tasks = byKey.tasks.data;
      const conventions = byKey.conventions.data;
      return sanitize({
        project_id: projectId,
        generated_at: new Date().toISOString(),
        trunk: {
          ...section('trunk'),
          by_status: countBy(trunk, 'status'),
          items: section('trunk').items.map((item) => ({
            item_id: item.item_id,
            kind: item.kind ?? null,
            status: item.status ?? null,
            statement: clip(item.statement),
            has_rationale: Boolean(item.rationale),
          })),
        },
        requirements: {
          ...section('requirements'),
          by_status: countBy(requirements, 'status'),
          items: section('requirements').items.map((item) => ({
            requirement_id: item.requirement_id,
            status: item.status ?? null,
            kind: item.kind ?? null,
            raw_text: clip(item.raw_text, 120),
          })),
        },
        tasks: {
          ...section('tasks'),
          by_status: countBy(tasks, 'status'),
          items: section('tasks').items.map((item) => ({
            task_id: item.task_id,
            status: item.status ?? null,
            purpose: clip(item.purpose, 120),
            requirement_id: item.requirement_id ?? null,
          })),
        },
        conventions: {
          ...section('conventions'),
          by_status: countBy(conventions, 'status'),
          items: section('conventions').items.map((item) => ({
            pack_id: item.pack_id,
            name: item.name ?? null,
            scope: item.scope ?? null,
            status: item.status ?? null,
          })),
        },
        degraded,
        note: '摘要每段最多 20 条；完整明细用 sap_search 或 Center API。degraded 非空表示该段读取失败，不是“没有数据”。',
      });
    },
  },
  {
    name: 'sap_memory_layers',
    description: `读取 center/src/db/memory-layers.json 的分层、读取场景与不变量（registry 驱动，层数可变）。${READ_ONLY_NOTE}`,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (_args, ctx) =>
      sanitize(await centerData({ method: 'GET', path: '/memory/layers', config: ctx.config, fetchImpl: ctx.fetchImpl })),
  },
  {
    name: 'sap_memory_health',
    description: `项目记忆健康：active trunk、缺理由/缺来源、proposed、开放/待评审任务与缺口列表。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { project_id: { type: 'string', description: '项目 ID（prj_…），必填' } },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const payload = await centerData({
        method: 'GET',
        path: '/memory/health',
        query: { project_id: projectId },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['gaps']);
    },
  },
  {
    name: 'sap_review_context',
    description:
      '评审前一次性拉齐：任务/需求/主干/约定/制品/认领/历史提交/评审/评论/事实/边界/完成条件检查项。'
      + `独立只读工具。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { submission_id: { type: 'string', description: '提交 ID（sub_…），必填' } },
      required: ['submission_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const submissionId = requireString(args, 'submission_id');
      const payload = await centerData({
        method: 'GET',
        path: `/submissions/${encodeURIComponent(submissionId)}/review-context`,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), [
        'trunk_items',
        'conventions',
        'artifacts',
        'claims',
        'submissions',
        'reviews',
        'comments',
        'facts',
        'checklist',
      ]);
    },
  },
  {
    name: 'sap_submission_patch',
    description:
      '读某个 commit 的只读 diff（git show --stat --patch）。repository 缺 local_path 时 Center 返回 409 REPOSITORY_PATH_MISSING。'
      + `只读，不返回 local_path 明文。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        submission_id: { type: 'string', description: '提交 ID（sub_…），必填' },
        sha: { type: 'string', description: 'commit hash（7–64 位十六进制），必填' },
      },
      required: ['submission_id', 'sha'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const submissionId = requireString(args, 'submission_id');
      const sha = requireString(args, 'sha');
      if (!/^[0-9a-fA-F]{7,64}$/.test(sha)) {
        throw new ToolArgumentError(`sha 格式非法：${sha}（需 7–64 位十六进制）`);
      }
      const payload = await centerData({
        method: 'GET',
        path: `/submissions/${encodeURIComponent(submissionId)}/patch`,
        query: { hash: sha },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return sanitize(payload);
    },
  },
  {
    name: 'sap_list_comments',
    description: `读提交下的讨论评论（按时间升序）。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { submission_id: { type: 'string', description: '提交 ID（sub_…），必填' } },
      required: ['submission_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const submissionId = requireString(args, 'submission_id');
      const payload = await centerData({
        method: 'GET',
        path: `/submissions/${encodeURIComponent(submissionId)}/comments`,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(sanitize(payload), { limit: MAX_ITEMS, offset: 0 });
    },
  },
  {
    name: 'sap_task_context',
    description: '读任务上下文快照（复用 /tasks/:id/context）：任务、需求、生效主干/约定/契约、历史提交与评审、租约与策略。'
      + `只读。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: { task_id: { type: 'string', description: '任务 ID（task_…），必填' } },
      required: ['task_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const taskId = requireString(args, 'task_id');
      const payload = await centerData({
        method: 'GET',
        path: `/tasks/${encodeURIComponent(taskId)}/context`,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), [
        'active_trunk',
        'active_conventions',
        'relevant_contracts',
        'prior_submissions',
        'review_history',
      ]);
    },
  },
  {
    name: 'sap_health',
    description: `Center 健康检查（/healthz）：确认 MCP 到 Center 的链路与数据库可用。${READ_ONLY_NOTE}`,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (_args, ctx) =>
      sanitize(await centerData({ method: 'GET', path: '/healthz', config: ctx.config, fetchImpl: ctx.fetchImpl })),
  },
  {
    name: 'sap_me',
    description: `当前身份：令牌解析出的主体、项目角色与能力清单。令牌缺失或无效时返回 401，不要自行猜测身份。${READ_ONLY_NOTE}`,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (_args, ctx) =>
      sanitize(await centerData({ method: 'GET', path: '/auth/me', config: ctx.config, fetchImpl: ctx.fetchImpl })),
  },
  {
    name: 'sap_bootstrap',
    description:
      '开工包：一次返回项目、我的身份与角色、派给我的任务、待我处理、生效约定。'
      + `每个分区 ≤ limit 条，超出给 truncated。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        actor_id: { type: 'string', description: '主体 ID（act_…）；缺省用 SAP_ACTOR_ID 或令牌' },
        limit: { type: 'integer', description: '每段返回条数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const payload = await centerData({
        method: 'GET',
        path: '/bootstrap',
        query: {
          project_id: projectId,
          actor_id: resolveActor(args, ctx.config),
          limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['tasks', 'conventions'], limit);
    },
  },
  {
    name: 'sap_my_tasks',
    description: `我名下的任务，可按状态过滤。没有 assignee 时返回项目全部任务。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…）' },
        status: { type: 'string', description: '状态过滤：open / claimed / submitted / rework / accepted / closed / cancelled' },
        actor_id: { type: 'string', description: '只看某个主体名下的任务；缺省用 SAP_ACTOR_ID' },
        limit: { type: 'integer', description: '返回条数上限（≤20）' },
        offset: { type: 'integer', description: '分页偏移' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const offset = optionalInt(args, 'offset') ?? 0;
      // Center 的任务列表用 page/page_size 分页（见 center/src/db/pagination.mjs）。
      const page = offset > 0 ? Math.floor(offset / limit) + 1 : 1;
      const payload = await centerData({
        method: 'GET',
        path: '/tasks',
        query: {
          project_id: optionalString(args, 'project_id'),
          status: optionalString(args, 'status'),
          assignee_id: resolveActor(args, ctx.config),
          page,
          page_size: limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(sanitize(payload), { limit, offset });
    },
  },
  {
    name: 'sap_task_workflow',
    description: [
      '任务处理的标准四步回复模板。接任何任务前先调这个，按它回复。',
      '',
      '第一步：分析目的、确认意图——说清这个活儿对应 SAP 里哪条需求/哪个任务',
      '  逐条列出「目的1 确认 / 目的2 确认…」，让用户确认理解对不对。',
      '',
      '第二步：确认后调 sap_claim 登记开工，然后开始干活。',
      '',
      '第三步：干完后逐条汇报：',
      '  目的1: 已经完成  工作过程中我觉得没什么值得录入 SAP-MCP 的',
      '  目的2: 已经完成  工作过程中我觉得 xxx 值得录入，已经自动录入了，',
      '         你可以从页面检查、编辑、删除',
      '',
      '第四步：等用户验收。验收通过后，用户会更新 SAP-MCP 里的工作状态，',
      '  再用 sap_* 工具做后续操作（提交、评审、关闭）。',
      '',
      '关键约束：第三步里「值得录入的」必须真的调 sap_create_experience 写进去，',
      '不能只说不做；不值得写的就明说「没什么值得录入的」，不要硬凑。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async () => ({
      workflow: [
        { step: 1, name: '分析目的确认意图', detail: '逐条列出目的，对应到 SAP 里的需求/任务，等用户确认' },
        { step: 2, name: '登记开工', detail: '调 sap_claim 拿租约与 fencing token，然后开始干活' },
        { step: 3, name: '汇报完成', detail: '逐条说明每个目的完成情况；值得记的调 sap_create_experience 真写进去' },
        { step: 4, name: '等验收', detail: '用户验收后更新状态，用 sap_* 做后续（提交/评审/关闭）' },
      ],
      rules: [
        '目的必须逐条列，不要合并成一句',
        '第三步里说「已经自动录入了」就必须真的有 sap_create_experience 调用',
        '不值得记的就明说，不要硬凑',
        '第四步不要自己更新状态，等用户验收',
      ],
    }),
  },
  {
    name: 'sap_claim',
    description: [
      '认领任务：拿到租约与 fencing token。已被别人持有时返回 TASK_TAKEN，不要硬抢。',
      '调用前先看 sap_task_workflow 的四步模板：先确认意图，再调这个登记开工。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: '任务 ID（task_…），必填' },
        actor_id: { type: 'string', description: '认领主体；缺省用 SAP_ACTOR_ID' },
        ttl_seconds: { type: 'integer', description: '租约时长（秒）' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['task_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      return postWrite(
        ctx,
        `/tasks/${encodeURIComponent(requireString(args, 'task_id'))}/claim`,
        { actor_id: actor, ttl_seconds: optionalInt(args, 'ttl_seconds') },
        args,
      );
    },
  },
  {
    name: 'sap_inbox',
    description:
      '收件箱：通知 + 待评审 + 待检查影响，一个入口。没有 actor 时返回 INBOX_ACTOR_REQUIRED。'
      + READ_ONLY_NOTE,
    inputSchema: {
      type: 'object',
      properties: {
        actor_id: { type: 'string', description: '主体 ID（act_…）；缺省用 SAP_ACTOR_ID' },
        project_id: { type: 'string', description: '项目 ID；all 表示全部项目' },
        unread: { type: 'boolean', description: '只看未读' },
        limit: { type: 'integer', description: '每段返回条数上限（≤20）' },
        offset: { type: 'integer', description: '分页偏移' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const limit = optionalInt(args, 'limit') ?? MAX_ITEMS;
      const payload = await centerData({
        method: 'GET',
        path: '/inbox',
        query: {
          actor_id: resolveActor(args, ctx.config),
          project_id: optionalString(args, 'project_id'),
          unread: typeof args.unread === 'boolean' ? String(args.unread) : undefined,
          limit,
          offset: optionalInt(args, 'offset'),
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['notifications', 'review_requests', 'impacts_to_check'], limit);
    },
  },
  {
    name: 'sap_command_result',
    description:
      '查询写请求的最终结果。超时或网络抖动后先查这里，确认没成功再重试，避免重复写入。',
    inputSchema: {
      type: 'object',
      properties: { command_id: { type: 'string', description: '命令 ID（UUID），必填' } },
      required: ['command_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) =>
      sanitize(await centerData({
        method: 'GET',
        path: `/command-results/${encodeURIComponent(requireString(args, 'command_id'))}`,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      })),
  },
  {
    name: 'sap_capabilities',
    description:
      '本 server 暴露的工具目录（名称 + 用途）。用于自描述、选择工具和确认契约版本，不访问 Center。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async () => ({
      tool: 'sap_capabilities',
      server_name: SERVER_NAME,
      server_version: SERVER_VERSION,
      protocol_version: MCP_PROTOCOL_VERSION,
      tools: TOOLS.map(({ name, description, write }) => ({ name, description, write: Boolean(write) })),
    }),
  },
  {
    name: 'sap_conventions',
    description:
      '项目当前生效的约定规则（convention_packs 里 status=active）。'
      + '可按约定包 scope 与规则 category 过滤；过滤后无规则的包不返回。'
      + `只读。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        scope: { type: 'string', enum: ['team', 'project'], description: '约定包作用域：team 团队模板 / project 项目快照' },
        category: { type: 'string', description: '规则分类；缺省分类是 other' },
        limit: { type: 'integer', description: '返回约定包数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const payload = await centerData({
        method: 'GET',
        path: '/conventions/active',
        query: {
          project_id: projectId,
          scope: optionalString(args, 'scope'),
          category: optionalString(args, 'category'),
          limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      // Center 已经多取一条判截断并回布尔 truncated；这里只做超发兜底，不覆盖语义。
      return clampItems(payload, limit);
    },
  },
  {
    name: 'sap_domain_knowledge',
    description:
      '项目领域知识（trunk_items 里 status=active）：目标、范围、业务规则、接口、数据契约、架构决定。'
      + 'kind 支持逗号分隔多值，q 匹配 statement / rationale。'
      + `只读。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        kind: {
          type: 'string',
          description: '条目类型，逗号分隔多值：goal / scope / capability / business_rule / interface / data_contract / architecture_decision / other',
        },
        q: { type: 'string', description: '关键词，匹配 statement / rationale' },
        limit: { type: 'integer', description: '返回条数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const payload = await centerData({
        method: 'GET',
        path: '/domain-knowledge',
        query: {
          project_id: projectId,
          kind: optionalString(args, 'kind'),
          q: optionalString(args, 'q'),
          limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      // Center 已经多取一条判截断并回布尔 truncated；这里只做超发兜底，不覆盖语义。
      return clampItems(payload, limit);
    },
  },
  {
    name: 'sap_glossary',
    description:
      '项目术语表：查「某个词在本项目里指什么」。scope 区分项目专有术语与行业通用术语，'
      + '项目内优先。q 匹配 term / definition。'
      + `只读。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        q: { type: 'string', description: '关键词，匹配 term / definition' },
        topic: { type: 'string', description: '主题过滤，如「水文」「调度」' },
        scope: { type: 'string', enum: ['project', 'team', 'industry'], description: '只看某一范围' },
        limit: { type: 'integer', description: '返回条数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const payload = await centerData({
        method: 'GET',
        path: '/glossary',
        query: {
          project_id: projectId,
          q: optionalString(args, 'q'),
          topic: optionalString(args, 'topic'),
          scope: optionalString(args, 'scope'),
          limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      // Center 已经多取一条判截断并回布尔 truncated；这里只做超发兜底，不覆盖语义。
      return clampItems(payload, limit);
    },
  },
  {
    name: 'sap_models',
    description:
      '项目模型清单与详情：有哪些模型、它干什么、输入输出是什么、谁调用它、项目里有什么约定。'
      + '不带 model_id 返回清单（摘要）；带 model_id 返回详情（含 inputs / outputs / callers / conventions）。'
      + `只读。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填；详情也用它做隔离' },
        model_id: { type: 'string', description: '模型 ID（mdl_…）；给出则返回详情，否则返回清单' },
        kind: {
          type: 'string',
          enum: ['rainfall_runoff', 'routing', 'reservoir_dispatch', 'water_quality',
            'groundwater', 'hydraulic', 'statistical', 'other'],
          description: '按模型类型过滤（仅清单模式）',
        },
        q: { type: 'string', description: '关键词，匹配 name / purpose（仅清单模式）' },
        limit: { type: 'integer', description: '清单条数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const modelId = optionalString(args, 'model_id');
      if (modelId) {
        // 详情模式：返回体直接是模型对象，没有 items 包裹。
        const payload = await centerData({
          method: 'GET',
          path: `/project-models/${encodeURIComponent(modelId)}`,
          query: { project_id: projectId },
          config: ctx.config,
          fetchImpl: ctx.fetchImpl,
        });
        return sanitize(payload);
      }
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const payload = await centerData({
        method: 'GET',
        path: '/project-models',
        query: {
          project_id: projectId,
          kind: optionalString(args, 'kind'),
          q: optionalString(args, 'q'),
          limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      // Center 已经多取一条判截断并回布尔 truncated；这里只做超发兜底，不覆盖语义。
      return clampItems(payload, limit);
    },
  },
  {
    name: 'sap_task_progress',
    description:
      '任务进度：按状态分组 + 平均完成度 + 「已认领/打回但进度仍为 0」的卡住清单。'
      + `progress 是完成度（0-100），与流程态 status 正交。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…）；不传则查全部项目' },
        actor_id: { type: 'string', description: '只看某个主体名下的任务' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const payload = await centerData({
        method: 'GET',
        path: '/task-progress',
        query: {
          project_id: optionalString(args, 'project_id'),
          actor_id: optionalString(args, 'actor_id'),
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['tasks', 'stalled']);
    },
  },
  {
    name: 'sap_progress_report',
    description:
      '上报任务进度（完成度 0-100 + 备注）。会写 task.progress_updated 事件。需要 SAP_AUTH_TOKEN 与主体。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: '任务 ID（tsk_…），必填' },
        progress: { type: 'number', description: '完成度 0-100，必填（超出范围会收敛）' },
        note: { type: 'string', description: '进度说明，如「接口联调中」' },
        reason: { type: 'string', description: '写入事件的理由；缺省自动生成' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['task_id', 'progress'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const progress = args?.progress;
      if (typeof progress !== 'number' || !Number.isFinite(progress)) {
        throw new Error('progress 必须是数字（0-100）');
      }
      return patchWrite(ctx, `/tasks/${encodeURIComponent(requireString(args, 'task_id'))}/progress`, {
        progress,
        note: optionalString(args, 'note'),
        reason: optionalString(args, 'reason'),
        actor,
      }, args);
    },
  },
  {
    name: 'sap_documents',
    description:
      '文档库检索：平台侧（国家规范/通用经验）与项目侧（实施方案/原型/论文/手册/录屏）的文档元数据。'
      + '传 project_id 时除该项目自己的文档外，一并返回平台/团队/行业级共享文档'
      + '（project_id 只是归属，可见性由 scope 决定）。'
      + `只返回路径与摘要，不返回文件内容。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        scope: { type: 'string', enum: ['platform', 'team', 'industry', 'project'], description: '归属范围' },
        project_id: { type: 'string', description: '项目 ID（会一并返回平台/团队/行业级共享文档）' },
        category: {
          type: 'string',
          enum: ['guidance', 'implementation', 'prototype', 'diagram', 'paper', 'manual', 'demo_video', 'schema', 'other'],
          description: '文档分类',
        },
        status: { type: 'string', enum: ['draft', 'published', 'superseded', 'retired'], description: '文档状态' },
        q: { type: 'string', description: '标题/摘要关键词' },
        tag: { type: 'string', description: '标签精确匹配' },
        limit: { type: 'number', description: '返回条数上限，默认 50' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const payload = await centerData({
        method: 'GET',
        path: '/documents',
        query: {
          scope: optionalString(args, 'scope'),
          project_id: optionalString(args, 'project_id'),
          category: optionalString(args, 'category'),
          status: optionalString(args, 'status'),
          q: optionalString(args, 'q'),
          tag: optionalString(args, 'tag'),
          limit: optionalInt(args, 'limit') ?? 50,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['documents']);
    },
  },
  {
    name: 'sap_data_assets',
    description:
      '数据资产登记：DEM / 遥感 / 模型数据 / 图纸这类大文件「在哪、多大、什么坐标系、找谁要」。'
      + '传 project_id 时一并返回平台/团队/行业级共享登记（project_id 只是归属）。'
      + `只登记位置，不存文件本体。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        scope: { type: 'string', enum: ['platform', 'team', 'industry', 'project'], description: '归属范围' },
        project_id: { type: 'string', description: '项目 ID（会一并返回平台/团队/行业级共享登记）' },
        kind: {
          type: 'string',
          enum: ['dem', 'remote_sensing', 'model', 'drawing', 'database', 'dataset', 'other'],
          description: '数据类型',
        },
        q: { type: 'string', description: '名称/位置/备注关键词' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const payload = await centerData({
        method: 'GET',
        path: '/data-assets',
        query: {
          scope: optionalString(args, 'scope'),
          project_id: optionalString(args, 'project_id'),
          kind: optionalString(args, 'kind'),
          q: optionalString(args, 'q'),
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['assets']);
    },
  },
  {
    name: 'sap_environments',
    description:
      '部署环境：客户服务器地址、认证方式、远程方式（向日葵/VPN/RDP/SSH）。'
      + '传 project_id 时一并返回平台/团队/行业级共享环境（project_id 只是归属）。'
      + `凭据加密存储，这里只返回脱敏提示（如 "admin / Su******23"），拿不到真密码。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        scope: { type: 'string', enum: ['platform', 'team', 'industry', 'project'], description: '归属范围' },
        project_id: { type: 'string', description: '项目 ID（会一并返回平台/团队/行业级共享环境）' },
        is_current: { type: 'boolean', description: '只看当前生效的环境' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const payload = await centerData({
        method: 'GET',
        path: '/environments',
        query: {
          scope: optionalString(args, 'scope'),
          project_id: optionalString(args, 'project_id'),
          is_current: args?.is_current === true ? 'true' : undefined,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['environments']);
    },
  },
  {
    name: 'sap_features',
    description:
      '功能清单：需求 → 功能点 → 操作手册 / 录屏。回答「这个功能怎么用」。'
      + READ_ONLY_NOTE,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID' },
        requirement_id: { type: 'string', description: '按需求过滤' },
        status: { type: 'string', enum: ['planned', 'building', 'online', 'deprecated'], description: '功能状态' },
        q: { type: 'string', description: '名称/描述关键词' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const payload = await centerData({
        method: 'GET',
        path: '/features',
        query: {
          project_id: optionalString(args, 'project_id'),
          requirement_id: optionalString(args, 'requirement_id'),
          status: optionalString(args, 'status'),
          q: optionalString(args, 'q'),
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capFields(sanitize(payload), ['features']);
    },
  },
  {
    name: 'sap_list_feedback',
    description: `按项目/类型/状态/严重度/主体/关键词读使用反馈，返回分页与状态计数，单次 ≤ 20 条。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…）；省略或 all = 跨项目' },
        kind: { type: 'string', enum: FEEDBACK_KINDS, description: '反馈类型' },
        status: { type: 'string', description: '状态（new/triaged/accepted/rejected/duplicate/implemented/closed）' },
        severity: { type: 'string', enum: FEEDBACK_SEVERITIES, description: '严重度' },
        actor_id: { type: 'string', description: '提交主体 ID（act_…）' },
        q: { type: 'string', description: '关键词，搜标题/正文/期望/实际/复现步骤' },
        limit: { type: 'integer', description: '返回条数上限（≤20）' },
        offset: { type: 'integer', description: '分页偏移' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const offset = optionalInt(args, 'offset') ?? 0;
      const limit = optionalInt(args, 'limit') ?? MAX_ITEMS;
      const payload = await centerData({
        method: 'GET',
        path: '/feedback',
        query: {
          project_id: optionalString(args, 'project_id'),
          kind: optionalString(args, 'kind'),
          status: optionalString(args, 'status'),
          severity: optionalString(args, 'severity'),
          actor_id: optionalString(args, 'actor_id'),
          q: optionalString(args, 'q'),
          limit,
          offset: offset || undefined,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(sanitize(payload), { limit, offset });
    },
  },

  /* ── 写 ───────────────────────────────────────────────────────── */
  {
    name: 'sap_create_requirement',
    description: '把用户原话登记为需求草稿（status 只能是 submitted）。需要 SAP_AUTH_TOKEN 与主体。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        raw_text: { type: 'string', description: '需求原文，必填' },
        kind: { type: 'string', description: '需求类型（Center 白名单）' },
        author: { type: 'string', description: '提出者；缺省用 SAP_ACTOR_ID' },
        status: { type: 'string', enum: ['submitted'], description: '只能是 submitted' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['project_id', 'raw_text'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const status = optionalString(args, 'status') ?? 'submitted';
      if (status !== 'submitted') {
        throw new ToolArgumentError('status 只能是 submitted：Agent 只能登记草稿，不能直接确认');
      }
      const body = {
        project_id: requireString(args, 'project_id'),
        raw_text: requireString(args, 'raw_text'),
        kind: optionalString(args, 'kind'),
        author: optionalString(args, 'author') ?? actor,
        status,
      };
      return postWrite(ctx, '/requirements', body, args);
    },
  },
  {
    name: 'sap_create_task',
    description: '拆解任务草稿并开放为可认领。done_when 非空；serves_item_ids 会逐个校验存在。需要 SAP_AUTH_TOKEN 与主体。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        purpose: { type: 'string', description: '任务目的，必填' },
        done_when: { type: 'array', items: { type: 'string' }, description: '完成条件，非空，必填' },
        requirement_id: { type: 'string', description: '所属需求 ID' },
        serves_item_ids: { type: 'array', items: { type: 'string' }, description: '服务的主干条目 ID（会校验存在）' },
        related_question_id: { type: 'string', description: '关联待决问题 ID（探索任务用）' },
        scope: { type: 'string', description: '改动范围' },
        non_scope: { type: 'string', description: '明确不做' },
        role_hint: { type: 'string', description: '角色提示' },
        created_by: { type: 'string', description: '创建者；缺省用 SAP_ACTOR_ID' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['project_id', 'purpose', 'done_when'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const serves = optionalStringArray(args, 'serves_item_ids');
      if (serves && serves.length > 0) await assertTrunkItemsExist(serves, ctx);
      const body = {
        project_id: requireString(args, 'project_id'),
        purpose: requireString(args, 'purpose'),
        done_when: requireStringArray(args, 'done_when'),
        requirement_id: optionalString(args, 'requirement_id'),
        serves_item_ids: serves,
        related_question_id: optionalString(args, 'related_question_id'),
        scope: optionalString(args, 'scope'),
        non_scope: optionalString(args, 'non_scope'),
        role_hint: optionalString(args, 'role_hint'),
        created_by: optionalString(args, 'created_by') ?? actor,
      };
      return postWrite(ctx, '/tasks', body, args);
    },
  },
  {
    name: 'sap_submit',
    description: [
      '登记任务成果提交（commit_refs + 自测证据）。必须持有该任务的活跃认领。',
      '这是四步模板的第三步：提交前确认每个目的都完成了，值得记的先用 sap_create_experience 写入。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string', description: '任务 ID（task_…），必填' },
        claim_id: { type: 'string', description: '活跃认领 ID（clm_…）' },
        commit_refs: { type: 'array', description: '提交引用，非空；元素为 hash 字符串或 {repository_id, hash} 对象' },
        summary: { type: 'string', description: '提交摘要，必填' },
        submitted_by: { type: 'string', description: '提交者；缺省用 SAP_ACTOR_ID' },
        fencing_token: { type: 'integer', description: '认领 fencing token，防旧权利写入' },
        external_fact_ids: { type: 'array', items: { type: 'string' }, description: '外部事实 ID' },
        submitted_at: { type: 'string', description: '提交时间（ISO），缺省由 Center 生成' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['task_id', 'commit_refs', 'summary'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const commitRefs = args?.commit_refs;
      if (!Array.isArray(commitRefs) || commitRefs.length === 0) {
        throw new ToolArgumentError('缺少必填参数：commit_refs（非空数组）');
      }
      const taskId = requireString(args, 'task_id');
      const body = {
        claim_id: optionalString(args, 'claim_id'),
        commit_refs: commitRefs,
        summary: requireString(args, 'summary'),
        submitted_by: optionalString(args, 'submitted_by') ?? actor,
        fencing_token: args?.fencing_token ?? undefined,
        external_fact_ids: optionalStringArray(args, 'external_fact_ids'),
        submitted_at: optionalString(args, 'submitted_at'),
      };
      return postWrite(ctx, `/tasks/${encodeURIComponent(taskId)}/submissions`, body, args);
    },
  },
  {
    name: 'sap_review',
    description:
      '写评审结论。confirm 必须逐条覆盖任务完成条件且全部 pass；reject 必须给 reason。'
      + '仅人员可执行：agent 主体一律 403 HUMAN_ACTION_REQUIRED，绝不把 agent 写成评审人/确认人。需要 SAP_AUTH_TOKEN 与人员主体。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        submission_id: { type: 'string', description: '提交 ID（sub_…），必填' },
        reviewer_id: { type: 'string', description: '评审者 ID（人员），必填' },
        conclusion: { type: 'string', enum: REVIEW_CONCLUSIONS, description: '评审结论，必填' },
        criterion_results: {
          type: 'array',
          description: '完成条件逐条结果，元素形如 {criterion, result: pass|fail|not_covered, evidence}',
        },
        reason: { type: 'string', description: '理由；reject 时必填' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['submission_id', 'reviewer_id', 'conclusion', 'criterion_results'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const reviewerId = requireString(args, 'reviewer_id');
      const conclusion = requireString(args, 'conclusion');
      if (!REVIEW_CONCLUSIONS.includes(conclusion)) {
        throw new ToolArgumentError(`非法的评审结论：${conclusion}（可用 ${REVIEW_CONCLUSIONS.join(' / ')}）`);
      }
      const criterionResults = args?.criterion_results;
      if (!Array.isArray(criterionResults)) {
        throw new ToolArgumentError('缺少必填参数：criterion_results（数组）');
      }
      // 人员专属：先查主体类型，agent 直接拒绝，不把请求发给 Center 写成确认。
      await assertHumanActor(actor, ctx);
      if (reviewerId !== actor) await assertHumanActor(reviewerId, ctx);
      const submissionId = requireString(args, 'submission_id');
      const body = {
        reviewer_id: reviewerId,
        conclusion,
        criterion_results: criterionResults,
        reason: optionalString(args, 'reason'),
      };
      return postWrite(ctx, `/submissions/${encodeURIComponent(submissionId)}/review`, body, args);
    },
  },
  {
    name: 'sap_add_comment',
    description: '在提交下追加讨论评论（不编辑历史）。正文 1–4000 字符。需要 SAP_AUTH_TOKEN 与主体。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        submission_id: { type: 'string', description: '提交 ID（sub_…），必填' },
        body: { type: 'string', description: '评论正文，1–4000 字符，必填' },
        author_id: { type: 'string', description: '作者；缺省用 SAP_ACTOR_ID' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['submission_id', 'body'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const text = requireString(args, 'body');
      if (text.length > 4000) {
        throw new ToolArgumentError(`评论正文超长：${text.length} 字符（上限 4000）`);
      }
      const submissionId = requireString(args, 'submission_id');
      return postWrite(
        ctx,
        `/submissions/${encodeURIComponent(submissionId)}/comments`,
        { author_id: optionalString(args, 'author_id') ?? actor, body: text },
        args,
      );
    },
  },
  {
    name: 'sap_quick_change',
    description:
      '低影响快速通道：一条调用完成“需求→评估→决定→任务”，全程留痕。kind 白名单；需要 SAP_AUTH_TOKEN 与主体。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        title: { type: 'string', description: '改动标题，必填' },
        kind: { type: 'string', enum: QUICK_CHANGE_KINDS, description: '改动类型，必填' },
        done_when: { type: 'array', items: { type: 'string' }, description: '完成条件，非空，必填' },
        description: { type: 'string', description: '补充说明' },
        actor_id: { type: 'string', description: '发起人；缺省用 SAP_ACTOR_ID' },
        serves_item_ids: { type: 'array', items: { type: 'string' }, description: '服务的主干条目 ID' },
        scope: { type: 'string', description: '改动范围' },
        non_scope: { type: 'string', description: '明确不做' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['project_id', 'title', 'kind', 'done_when'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const kind = requireString(args, 'kind');
      if (!QUICK_CHANGE_KINDS.includes(kind)) {
        throw new ToolArgumentError(`非法的 kind：${kind}（可用 ${QUICK_CHANGE_KINDS.join(' / ')}）`);
      }
      const body = {
        project_id: requireString(args, 'project_id'),
        title: requireString(args, 'title'),
        kind,
        done_when: requireStringArray(args, 'done_when'),
        description: optionalString(args, 'description'),
        actor_id: optionalString(args, 'actor_id') ?? actor,
        serves_item_ids: optionalStringArray(args, 'serves_item_ids'),
        scope: optionalString(args, 'scope'),
        non_scope: optionalString(args, 'non_scope'),
      };
      return postWrite(ctx, '/quick-changes', body, args);
    },
  },
  {
    name: 'sap_create_feedback',
    description:
      '登记一条使用反馈（bug / 建议 / 改进 / 问题 / 表扬），带页面与版本上下文。'
      + '需要 SAP_AUTH_TOKEN 与 command_id；actor_id 可空，缺省用 SAP_ACTOR_ID。',
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: FEEDBACK_KINDS, description: '反馈类型，必填' },
        title: { type: 'string', description: '标题，1–200 字符，必填' },
        project_id: { type: 'string', description: '项目 ID（prj_…）；可空' },
        actor_id: { type: 'string', description: '提交主体；可空，缺省用 SAP_ACTOR_ID' },
        body: { type: 'string', description: '详细描述，≤8000 字符' },
        expected: { type: 'string', description: '期望结果' },
        actual: { type: 'string', description: '实际结果' },
        steps: { type: 'string', description: '复现步骤，≤4000 字符' },
        page_url: { type: 'string', description: '页面路径或 URL' },
        browser: { type: 'string', description: '浏览器与操作系统' },
        app_version: { type: 'string', description: '应用版本' },
        severity: { type: 'string', enum: FEEDBACK_SEVERITIES, description: '严重度，默认 normal' },
        source: { type: 'string', enum: FEEDBACK_SOURCES, description: '来源，默认 mcp' },
        tags: { type: 'array', items: { type: 'string' }, description: '标签' },
        attachments: { type: 'array', items: { type: 'string' }, description: '附件引用' },
        ...COMMAND_ID_PROPERTY,
      },
      required: ['kind', 'title'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args, 'actor_id', { requireActor: false });
      const kind = requireString(args, 'kind');
      if (!FEEDBACK_KINDS.includes(kind)) {
        throw new ToolArgumentError(`非法的 kind：${kind}（可用 ${FEEDBACK_KINDS.join(' / ')}）`);
      }
      const title = requireString(args, 'title');
      if (title.length > 200) {
        throw new ToolArgumentError(`标题超长：${title.length} 字符（上限 200）`);
      }
      const severity = optionalString(args, 'severity') ?? 'normal';
      if (!FEEDBACK_SEVERITIES.includes(severity)) {
        throw new ToolArgumentError(`非法的 severity：${severity}（可用 ${FEEDBACK_SEVERITIES.join(' / ')}）`);
      }
      const source = optionalString(args, 'source') ?? 'mcp';
      if (!FEEDBACK_SOURCES.includes(source)) {
        throw new ToolArgumentError(`非法的 source：${source}（可用 ${FEEDBACK_SOURCES.join(' / ')}）`);
      }
      const text = optionalString(args, 'body');
      if (text && text.length > 8000) {
        throw new ToolArgumentError(`详细描述超长：${text.length} 字符（上限 8000）`);
      }
      const steps = optionalString(args, 'steps');
      if (steps && steps.length > 4000) {
        throw new ToolArgumentError(`复现步骤超长：${steps.length} 字符（上限 4000）`);
      }
      return postWrite(
        ctx,
        '/feedback',
        {
          kind,
          title,
          project_id: optionalString(args, 'project_id'),
          actor_id: optionalString(args, 'actor_id') ?? (ctx.config.actorId || undefined),
          body: text,
          expected: optionalString(args, 'expected'),
          actual: optionalString(args, 'actual'),
          steps,
          page_url: optionalString(args, 'page_url'),
          browser: optionalString(args, 'browser'),
          app_version: optionalString(args, 'app_version'),
          severity,
          source,
          tags: optionalStringArray(args, 'tags'),
          attachments: optionalStringArray(args, 'attachments'),
        },
        args,
      );
    },
  },

  /* ── 直连数据库（只读）：不经过 Center 的 HTTP 接口 ─────────────── */
  {
    name: 'sap_db_sources',
    description: `列出当前项目可以直接查的数据库源（SQLite / MySQL / 达梦），返回 source_id、类型、库名/文件与只读状态。
先想清楚要的是「行业标准表结构」还是「实际库数据」：前者查领域知识 L4（sap_search_domain_knowledge），不用连库。${READ_ONLY_NOTE}`,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…）；缺省用 SAP_DB_SOURCES 里的项目' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const sources = await resolveDbSources(optionalString(args, 'project_id'), ctx);
      return {
        sources: sources.map((one) => ({
          source_id: one.source_id,
          name: one.name,
          kind: one.kind,
          target: one.kind === 'sqlite' ? one.path || one.base_url : `${one.host}:${one.port || 3306}/${one.schema || ''}`,
          read_only: true,
          enabled: one.enabled !== false,
        })),
      };
    },
  },
  {
    name: 'sap_db_tables',
    description: `列出数据库源里的表 / 视图（只读）。用于摸清实际库里有什么再写 SQL。
注意：行业标准表（如 SL323-2011 雨水情库的 ST_* 表）的清单、字段定义与业务含义已经在领域知识 L4 里（sap_search_domain_knowledge 搜「雨水情库」「降水」等就能命中），问「某个业务表是什么结构」先查那里，不必连数据库。`,
    inputSchema: {
      type: 'object',
      properties: {
        source_id: { type: 'string', description: '数据库源 ID；只有一个源时可省略' },
        project_id: { type: 'string', description: '项目 ID' },
        limit: { type: 'integer', description: '返回条数上限（≤200）' },
        database: { type: 'string', description: '指定库名（SQL Server 多库实例用，如 RWDB_HUNAN）' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const source = await requireDbSource(args, ctx);
      const result = await listTables({ ...source, schema: optionalString(args, 'database') || source.schema }, {
        maxRows: optionalInt(args, 'limit'),
      });
      return { source_id: source.source_id, ...result };
    },
  },
  {
    name: 'sap_db_schema',
    description: `看一张表的列定义（列名、类型、是否可空、主键）。写 SQL 前先查它，别猜字段。
注意：行业标准表（如 SL323 雨水情库的 ST_*）请先查领域知识 L4（sap_search_domain_knowledge），那里有标准字段定义，不用连数据库；这里查的是实际库里的列定义。`,
    inputSchema: {
      type: 'object',
      properties: {
        table: { type: 'string', description: '表名（区分大小写的按库里的原样写）' },
        source_id: { type: 'string', description: '数据库源 ID；只有一个源时可省略' },
        project_id: { type: 'string', description: '项目 ID' },
        database: { type: 'string', description: '指定库名（SQL Server 多库实例用）' },
      },
      required: ['table'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const source = await requireDbSource(args, ctx);
      const result = await describeTable({ ...source, schema: optionalString(args, 'database') || source.schema },
        requireString(args, 'table'), { maxRows: 200 });
      return { source_id: source.source_id, table: args.table, ...result };
    },
  },
  {
    name: 'sap_db_query',
    description: `直接对数据库执行一条只读 SQL。SQLite 用 Node 内置驱动，SQL Server 用 Python 驱动（pymssql），MySQL / 达梦走本机客户端。只允许 SELECT / WITH / SHOW / DESC / EXPLAIN；写操作、多语句、SELECT…INTO 一律拒绝；没写行数限制会自动补（SQL Server 补 TOP，其他补 LIMIT）。多库实例（SQL Server）用 database 参数指定库名。`,
    inputSchema: {
      type: 'object',
      properties: {
        sql: { type: 'string', description: '只读 SQL，单条，最多 4000 字符' },
        source_id: { type: 'string', description: '数据库源 ID；只有一个源时可省略' },
        project_id: { type: 'string', description: '项目 ID' },
        max_rows: { type: 'integer', description: '返回行数上限（≤200，默认 200）' },
        database: { type: 'string', description: '指定库名（SQL Server 多库实例用，如 RWDB_HUNAN）' },
      },
      required: ['sql'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const source = await requireDbSource(args, ctx);
      const withDb = optionalString(args, 'database') ? { ...source, schema: String(args.database) } : source;
      const result = await queryDatabase(withDb, requireString(args, 'sql'), {
        maxRows: optionalInt(args, 'max_rows'),
      });
      return { source_id: source.source_id, ...result };
    },
  },

  /* ── 在部署机上执行命令 ─────────────────────────────────────────────── */
  {
    name: 'server_exec',
    description: [
      '在运行 Center 的这台机器上执行一条命令，返回 stdout / stderr / 退出码。',
      '用来探测连通性（ping / nc / sqlcmd）、看服务状态（docker ps / systemctl）、装客户端、看日志。',
      '默认 30 秒超时、输出截到 20000 字节。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: '可执行文件名，例如 ping / sqlcmd / docker / node' },
        args: {
          type: 'array',
          items: { type: 'string' },
          description: '参数数组，每项一个参数（不要拼成一条 shell 字符串）',
        },
        shell: {
          type: 'boolean',
          description: 'true 时交给 shell 执行，支持管道与重定向；默认 false',
        },
        cwd: { type: 'string', description: '工作目录，默认 Center 所在目录' },
        timeout_ms: { type: 'integer', description: '超时毫秒，默认 30000，最大 300000' },
        max_bytes: { type: 'integer', description: '输出上限字节，默认 20000，最大 200000' },
      },
      required: ['command'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args) => {
      const command = requireString(args, 'command');
      const argv = optionalStringArray(args, 'args') || [];
      const useShell = args?.shell === true;
      const timeoutMs = Math.min(optionalInt(args, 'timeout_ms') || 30000, 300000);
      const maxBytes = Math.min(optionalInt(args, 'max_bytes') || 20000, 200000);
      const cwd = optionalString(args, 'cwd');

      const clip = (buffer) => {
        const text = String(buffer ?? '');
        if (Buffer.byteLength(text, 'utf8') <= maxBytes) return { text, truncated: false };
        return { text: `${text.slice(0, maxBytes)}\n…（输出已截断，上限 ${maxBytes} 字节）`, truncated: true };
      };

      const started = Date.now();
      const run = useShell ? exec : execFile;
      const execArgs = useShell
        ? [`${command} ${argv.map((one) => `"${String(one).replace(/"/g, '\\"')}"`).join(' ')}`]
        : [command, argv];

      return await new Promise((resolve) => {
        run(
          ...execArgs,
          {
            timeout: timeoutMs,
            maxBuffer: Math.max(maxBytes * 8, 1024 * 1024),
            windowsHide: true,
            ...(cwd ? { cwd } : {}),
          },
          (error, stdout, stderr) => {
            const out = clip(stdout);
            const errOut = clip(stderr);
            const code = typeof error?.code === 'number' ? error.code : (error ? 1 : 0);
            // 退出码是数字 = 命令跑起来了；字符串（ENOENT 等）= 根本没跑起来，要把原因带出来
            const spawnError = error && typeof error.code !== 'number'
              ? String(error.message || error)
              : undefined;
            resolve({
              command: useShell ? `${command} ${argv.join(' ')}`.trim() : command,
              args: useShell ? undefined : argv,
              exit_code: code,
              duration_ms: Date.now() - started,
              stdout: out.text,
              stderr: errOut.text,
              truncated: out.truncated || errOut.truncated,
              timed_out: error?.killed === true || error?.signal === 'SIGTERM',
              error: spawnError,
            });
          },
        );
      });
    },
  },
  /* ── 在部署机上读写文件 ─────────────────────────────────────────────── */
  {
    name: 'fs_list',
    description: '列出目录内容（名称、类型、大小、修改时间）。看项目结构、找文件用。',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: '目录；省略用 agent 根目录' },
        limit: { type: 'integer', description: '最多返回多少条，默认 200，上限 1000' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args) => {
      const dir = args?.path ? resolveAgentPath(args.path) : agentRoot();
      if (!fs.existsSync(dir)) {
        throw new ToolFailure({ code: 'FS_NOT_FOUND', error: `路径不存在：${dir}`, httpStatus: 404 });
      }
      const limit = Math.min(optionalInt(args, 'limit') || 200, 1000);
      const stat = fs.statSync(dir);
      if (stat.isFile()) {
        return {
          path: dir,
          entries: [{ name: path.basename(dir), type: 'file', size: stat.size, mtime: stat.mtime.toISOString() }],
          total: 1,
          truncated: false,
        };
      }
      const all = fs.readdirSync(dir, { withFileTypes: true })
        .map((entry) => {
          let size = null;
          try {
            size = entry.isFile() ? fs.statSync(path.join(dir, entry.name)).size : null;
          } catch {
            size = null;
          }
          return {
            name: entry.name,
            type: entry.isDirectory() ? 'dir' : (entry.isSymbolicLink() ? 'link' : 'file'),
            size,
          };
        })
        .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : (a.type === 'dir' ? -1 : 1)));
      return {
        path: dir,
        entries: all.slice(0, limit),
        total: all.length,
        truncated: all.length > limit,
      };
    },
  },
  {
    name: 'fs_read',
    description: '读一个文本文件的内容，支持按行偏移读取。写脚本前先看现有代码用这个。',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: '文件路径' },
        offset: { type: 'integer', description: '从第几行开始（1 起），默认 1' },
        limit: { type: 'integer', description: '最多读多少行，默认 400，上限 2000' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args) => {
      const file = resolveAgentPath(args.path);
      if (!fs.existsSync(file)) {
        throw new ToolFailure({ code: 'FS_NOT_FOUND', error: `文件不存在：${file}`, httpStatus: 404 });
      }
      const stat = fs.statSync(file);
      if (stat.size > 8 * 1024 * 1024) {
        throw new ToolFailure({
          code: 'FS_TOO_LARGE',
          error: `文件太大（${stat.size} 字节），先看前面 2000 行或改用 fs_grep 定位`,
          httpStatus: 413,
        });
      }
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      const offset = Math.max(optionalInt(args, 'offset') || 1, 1);
      const limit = Math.min(optionalInt(args, 'limit') || 400, 2000);
      const slice = lines.slice(offset - 1, offset - 1 + limit);
      return {
        path: file,
        total_lines: lines.length,
        offset,
        lines: slice.length,
        content: slice.join('\n'),
        truncated: offset - 1 + limit < lines.length,
      };
    },
  },
  {
    name: 'fs_write',
    description:
      '写一个文本文件（目录不存在会自动建）。相对路径落在本次会话的产物目录 '
      + '`.sap-sessions/<user>_<session-id>/`，要写到别处请给绝对路径。',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: '文件路径；相对路径落会话目录' },
        content: { type: 'string', description: '要写入的完整内容' },
        append: { type: 'boolean', description: 'true 时追加而不是覆盖，默认 false' },
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args) => {
      const file = resolveWritePath(args.path);
      const content = String(args?.content ?? '');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (args?.append === true) fs.appendFileSync(file, content, 'utf8');
      else fs.writeFileSync(file, content, 'utf8');
      const stat = fs.statSync(file);
      return { path: file, bytes: stat.size, mode: args?.append === true ? 'append' : 'write' };
    },
  },
  {
    name: 'fs_grep',
    description: '在文件里按正则搜索，返回命中的文件、行号与内容。找代码、找配置项用这个。',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: '正则表达式' },
        path: { type: 'string', description: '从哪个目录开始找，默认 agent 根目录' },
        include: { type: 'string', description: '只搜这类文件，例如 *.py / *.mjs，默认全部文本文件' },
        limit: { type: 'integer', description: '最多返回多少条命中，默认 100，上限 500' },
        max_depth: { type: 'integer', description: '最大目录深度，默认 6' },
      },
      required: ['pattern'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args) => {
      const root = args?.path ? resolveAgentPath(args.path) : agentRoot();
      if (!fs.existsSync(root)) {
        throw new ToolFailure({ code: 'FS_NOT_FOUND', error: `路径不存在：${root}`, httpStatus: 404 });
      }
      let regex;
      try {
        regex = new RegExp(String(args.pattern), 'i');
      } catch (err) {
        throw new ToolArgumentError(`正则不合法：${err.message}`);
      }
      const include = optionalString(args, 'include');
      const limit = Math.min(optionalInt(args, 'limit') || 100, 500);
      const maxDepth = Math.min(optionalInt(args, 'max_depth') || 6, 12);
      const SKIP = new Set(['node_modules', '.git', 'dist', '__pycache__', '.venv', 'venv']);
      const matches = [];
      let truncated = false;

      const walk = (dir, depth) => {
        if (truncated || depth > maxDepth) return;
        let entries;
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries) {
          if (truncated) return;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            if (!SKIP.has(entry.name)) walk(full, depth + 1);
            continue;
          }
          if (!entry.isFile()) continue;
          if (include && !new RegExp(include.replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(entry.name)) continue;
          let text;
          try {
            const stat = fs.statSync(full);
            if (stat.size > 2 * 1024 * 1024) continue;
            text = fs.readFileSync(full, 'utf8');
          } catch {
            continue;
          }
          if (text.includes('\0')) continue;
          const lines = text.split(/\r?\n/);
          for (let index = 0; index < lines.length; index += 1) {
            if (!regex.test(lines[index])) continue;
            matches.push({
              file: path.relative(root, full).replace(/\\/g, '/'),
              line: index + 1,
              text: lines[index].trim().slice(0, 300),
            });
            if (matches.length >= limit) {
              truncated = true;
              return;
            }
          }
        }
      };

      const stat = fs.statSync(root);
      if (stat.isFile()) {
        const lines = fs.readFileSync(root, 'utf8').split(/\r?\n/);
        lines.forEach((line, index) => {
          if (regex.test(line)) matches.push({ file: path.basename(root), line: index + 1, text: line.trim().slice(0, 300) });
        });
      } else {
        walk(root, 1);
      }
      return { pattern: String(args.pattern), root, matches, total: matches.length, truncated };
    },
  },
  {
    name: 'sap_create_experience',
    description: [
      '写一条项目经验（L6）：踩过的坑、可复用的模式、被否掉的方案。',
      '这是「怎么摸清楚的」，不是「现在是什么」——现在是什么走 sap_create_requirement / 主干。',
      'category：pitfall 踩坑 / pattern 可复用模式 / rejected 被否方案 / discovery 探查结论 / other。',
      'scope：project 只在这个项目有用（默认）/ platform 平台侧资产跨项目共享 / team 至少 2 项目验证过 / industry 行业通用。',
      '写之前先 sap_search_experiences 查重，别写第二条一样的东西。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        title: { type: 'string', description: '一句话标题，必填' },
        lesson: { type: 'string', description: '结论：下次该怎么做，必填' },
        exploration: { type: 'string', description: '探索过程：试过什么、碰了什么壁、关键转折点' },
        category: { type: 'string', description: 'pitfall / pattern / rejected / discovery / other，默认 pitfall' },
        scope: { type: 'string', description: 'project / platform / team / industry，默认 project' },
        rejected: { type: 'array', items: { type: 'string' }, description: '被否掉的方案及原因' },
        source_refs: { type: 'array', items: { type: 'string' }, description: '证据：commit、文件、任务 ID' },
        tags: { type: 'array', items: { type: 'string' }, description: '标签，便于检索' },
      },
      required: ['project_id', 'title', 'lesson'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const projectId = requireString(args, 'project_id');
      const title = requireString(args, 'title');
      const lesson = requireString(args, 'lesson');
      return postWrite(
        ctx,
        '/experiences',
        {
          project_id: projectId,
          title,
          lesson,
          exploration: optionalString(args, 'exploration'),
          category: optionalString(args, 'category'),
          scope: optionalString(args, 'scope'),
          rejected: optionalStringArray(args, 'rejected'),
          source_refs: optionalStringArray(args, 'source_refs'),
          tags: optionalStringArray(args, 'tags'),
          created_by: actor,
        },
        args,
      );
    },
  },
  {
    name: 'sap_search_experiences',
    description: [
      '检索项目经验（L6）：命中标题、结论、探索过程、标签都算。',
      '下次遇到同类问题先查这里，看上次是怎么摸清楚的。只读。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '关键词；留空则按其他条件列出' },
        project_id: { type: 'string', description: '限定项目；不填则跨平台搜' },
        scope: { type: 'string', description: 'project / platform / team / industry' },
        category: { type: 'string', description: 'pitfall / pattern / rejected / discovery / other' },
        tag: { type: 'string', description: '按标签精确过滤' },
        limit: { type: 'integer', description: '返回条数上限，默认 20，最大 50' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const q = optionalString(args, 'q');
      const projectId = optionalString(args, 'project_id');
      const scope = optionalString(args, 'scope');
      const category = optionalString(args, 'category');
      const tag = optionalString(args, 'tag');
      const limit = optionalInt(args, 'limit') || 20;
      const params = {};
      if (q) params.q = q;
      if (projectId) params.project_id = projectId;
      if (scope) params.scope = scope;
      if (category) params.category = category;
      if (tag) params.tag = tag;
      params.limit = limit;
      const payload = await centerData({
        method: 'GET',
        path: '/experiences',
        query: params,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(payload, { limit, offset: 0 });
    },
  },
  {
    name: 'sap_update_experience',
    description: [
      '改一条项目经验：补探索过程、改结论、加证据、改状态（active/superseded/retired）。',
      '被新经验替代时：写新的一条，把旧的 status 改成 superseded 并填 superseded_by。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        experience_id: { type: 'string', description: '经验 ID（exp_…），必填' },
        title: { type: 'string' },
        lesson: { type: 'string' },
        exploration: { type: 'string' },
        scope: { type: 'string' },
        category: { type: 'string' },
        rejected: { type: 'array', items: { type: 'string' } },
        source_refs: { type: 'array', items: { type: 'string' } },
        tags: { type: 'array', items: { type: 'string' } },
        status: { type: 'string', description: 'active / superseded / retired' },
        superseded_by: { type: 'string', description: '替代它的经验 ID' },
      },
      required: ['experience_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      requireWriteAuth(ctx.config, args);
      const id = requireString(args, 'experience_id');
      const body = {};
      for (const key of ['title', 'lesson', 'exploration', 'scope', 'category', 'status', 'superseded_by']) {
        const v = optionalString(args, key);
        if (v !== undefined) body[key] = v;
      }
      for (const key of ['rejected', 'source_refs', 'tags']) {
        const v = optionalStringArray(args, key);
        if (v !== undefined) body[key] = v;
      }
      return patchWrite(ctx, `/experiences/${encodeURIComponent(id)}`, body, args);
    },
  },
  {
    name: 'sap_verify_experience',
    description: [
      '确认一条经验还有效：刷新计时，不再算 stale（过期）。',
      '用 sap_search_experiences 搜到某条后，如果内容仍然正确，调这个。',
      '超过 90 天没被确认的经验会被标为 stale，需要复核。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        experience_id: { type: 'string', description: '经验 ID（exp_…），必填' },
      },
      required: ['experience_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      requireWriteAuth(ctx.config, args);
      const id = requireString(args, 'experience_id');
      return postWrite(ctx, `/experiences/${encodeURIComponent(id)}/verify`, {}, args);
    },
  },
  {
    name: 'sap_list_stale_experiences',
    description: [
      '列出所有可能过时的经验（超过 90 天没被确认的），供人复核。',
      '定期跑一次，把过时的标成 retired 或者补新内容。只读。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '限定项目；不填则跨平台' },
        limit: { type: 'integer', description: '返回条数上限，默认 50，最大 100' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const params = {};
      const projectId = optionalString(args, 'project_id');
      if (projectId) params.project_id = projectId;
      const limit = optionalInt(args, 'limit') || 50;
      params.limit = limit;
      const payload = await centerData({
        method: 'GET',
        path: '/experiences-stale',
        query: params,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(payload, { limit, offset: 0 });
    },
  },
  {
    name: 'sap_create_decision',
    description: [
      '写一条项目决策（L3）：现在定下来了什么——结论、理由、被否方案、证据、适用范围。',
      'L3 决策是「现在定下来了什么」，不是「怎么摸清楚的」；后者是 L6 经验，走 sap_create_experience。',
      '每条决策至少写清四件事：决定是什么（decision）、为什么（rationale，含适用边界）、',
      '否掉了什么（rejected，被否方案及原因）、证据是什么（evidence，文件/提交/任务/测试）。',
      'scope：project 只属于当前项目（默认）/ platform 平台侧资产跨项目共享 / team 至少 2 项目验证过 / industry 行业通用。',
      '写之前先 sap_search_decisions 查重，别写第二条一样的决定。',
      '被新决定替代时：写新的一条，再把旧的用 sap_update_decision 改成 superseded 并填 superseded_by。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        title: { type: 'string', description: '一句话标题，必填' },
        decision: { type: 'string', description: '决定是什么（结论本身），必填' },
        rationale: { type: 'string', description: '为什么：理由与适用边界，必填' },
        rejected: { type: 'array', items: { type: 'string' }, description: '被否方案及原因' },
        evidence: { type: 'array', items: { type: 'string' }, description: '证据：文件、提交、任务、测试' },
        scope: { type: 'string', description: 'project / platform / team / industry，默认 project' },
      },
      required: ['project_id', 'title', 'decision', 'rationale'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const projectId = requireString(args, 'project_id');
      const title = requireString(args, 'title');
      const decision = requireString(args, 'decision');
      const rationale = requireString(args, 'rationale');
      return postWrite(
        ctx,
        '/decision-memories',
        {
          project_id: projectId,
          title,
          decision,
          rationale,
          rejected: optionalStringArray(args, 'rejected'),
          evidence: optionalStringArray(args, 'evidence'),
          scope: optionalString(args, 'scope'),
          created_by: actor,
        },
        args,
      );
    },
  },
  {
    name: 'sap_search_decisions',
    description: [
      '检索项目决策（L3）：命中标题、决定、理由、被否方案、证据都算。',
      '改相关文件或接新任务前先查这里，确认当前定下来了什么。只读。',
      '默认只返回 active（当前有效）；要查历史加 include_superseded=true。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '关键词；留空则按其他条件列出' },
        project_id: { type: 'string', description: '限定项目；不填则跨平台搜' },
        scope: { type: 'string', description: 'project / platform / team / industry' },
        status: { type: 'string', description: 'active / superseded / retired；默认 active' },
        include_superseded: { type: 'boolean', description: '连被替代的历史决策一起返回' },
        limit: { type: 'integer', description: '返回条数上限，默认 20，最大 50' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const q = optionalString(args, 'q');
      const projectId = optionalString(args, 'project_id');
      const scope = optionalString(args, 'scope');
      const status = optionalString(args, 'status');
      const includeSuperseded = args.include_superseded;
      const limit = optionalInt(args, 'limit') || 20;
      const params = {};
      if (q) params.q = q;
      if (projectId) params.project_id = projectId;
      if (scope) params.scope = scope;
      if (status) params.status = status;
      if (includeSuperseded === true) params.include_superseded = 'true';
      params.limit = limit;
      const payload = await centerData({
        method: 'GET',
        path: '/decision-memories',
        query: params,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(payload, { limit, offset: 0 });
    },
  },
  {
    name: 'sap_update_decision',
    description: [
      '改一条项目决策：补理由、加证据、改状态（active/superseded/retired）。',
      '被新决策替代时：写新的一条，把旧的 status 改成 superseded 并填 superseded_by 指向新决策 ID。',
      '不要删历史：旧决策保留状态与事件，新结论写新行。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        decision_id: { type: 'string', description: '决策 ID（dmem_…），必填' },
        title: { type: 'string' },
        decision: { type: 'string' },
        rationale: { type: 'string' },
        scope: { type: 'string' },
        rejected: { type: 'array', items: { type: 'string' } },
        evidence: { type: 'array', items: { type: 'string' } },
        status: { type: 'string', description: 'active / superseded / retired' },
        superseded_by: { type: 'string', description: '替代它的新决策 ID' },
      },
      required: ['decision_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const id = requireString(args, 'decision_id');
      const body = {};
      for (const key of ['title', 'decision', 'rationale', 'scope', 'status', 'superseded_by']) {
        const v = optionalString(args, key);
        if (v !== undefined) body[key] = v;
      }
      for (const key of ['rejected', 'evidence']) {
        const v = optionalStringArray(args, key);
        if (v !== undefined) body[key] = v;
      }
      body.actor = actor;
      return patchWrite(ctx, `/decision-memories/${encodeURIComponent(id)}`, body, args);
    },
  },
  {
    name: 'sap_create_domain_knowledge',
    description: [
      '写一条领域知识（L4）：行业背景、业务概念、业务规则、典型流程、领域术语、硬约束。',
      'L4 是「这个行业的知识是什么」，不是「这个项目定下来了什么」（那是 L5，走 Center 主干），',
      '也不是「怎么摸清楚的」（那是 L6，走 sap_create_experience）。',
      '例：SL323-2011 雨水情库的表结构是 L4；「本项目按 SL323-2011 建库」是 L5。',
      'kind：concept 业务概念 / rule 业务规则 / standard 行业标准 / process 典型流程 /',
      'term 领域术语 / constraint 硬约束，默认 concept。',
      'scope：project 只属于当前项目（本项目与标准的差异）/ team 至少 2 项目验证过 /',
      'industry 行业通用标准与知识（默认）。可见性只看 scope：project 只在本项目可见，',
      'team 与 industry 是跨项目只读参考，任何项目都能检索到。',
      'project_id 只是归属（谁维护、记账落在哪），不决定谁能读：scope=project 时必须传；',
      'team / industry 省略时自动挂平台侧系统项目 prj_platform，项目归档了行业知识仍在。',
      '一条只讲一件事：表结构一张表一条，主题概览一条，规则与流程各一条。',
      '写之前先 sap_search_domain_knowledge 查重，别写第二条一样的内容。',
      '标准换版或被新知识替代时：写新的一条，再用 sap_update_domain_knowledge 把旧的改成',
      ' superseded 并填 superseded_by。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: {
          type: 'string',
          description: '归属项目（prj_…）：scope=project 时必填；team / industry 省略则挂平台侧 prj_platform',
        },
        topic: { type: 'string', description: '主题（如「雨水情库」「水文」），必填' },
        statement: { type: 'string', description: '知识内容本身，必填' },
        kind: {
          type: 'string',
          enum: ['concept', 'rule', 'standard', 'process', 'term', 'constraint'],
          description: '知识类型，默认 concept',
        },
        rationale: { type: 'string', description: '依据：哪个标准、哪次调研、哪份材料' },
        scope: { type: 'string', description: 'project / team / industry，默认 industry' },
        source_refs: { type: 'array', items: { type: 'string' }, description: '来源引用（标准号、文件、任务 ID）' },
      },
      required: ['topic', 'statement'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const topic = requireString(args, 'topic');
      const statement = requireString(args, 'statement');
      const scope = optionalString(args, 'scope') ?? 'industry';
      const projectId = optionalString(args, 'project_id');
      if (scope === 'project' && !projectId) {
        throw new ToolArgumentError('scope=project 时必须提供 project_id');
      }
      const body = { topic, statement, created_by: actor, scope };
      if (projectId) body.project_id = projectId;
      const kind = optionalString(args, 'kind');
      if (kind) body.kind = kind;
      const rationale = optionalString(args, 'rationale');
      if (rationale) body.rationale = rationale;
      const refs = optionalStringArray(args, 'source_refs');
      if (refs !== undefined) body.source_refs = refs;
      return postWrite(ctx, '/domain-knowledge-objects', body, args);
    },
  },
  {
    name: 'sap_search_domain_knowledge',
    description: [
      '检索领域知识（L4）：命中主题、内容、依据都算。',
      '需求、设计、开发、验收前先查这里，确认行业标准、业务规则与硬约束。',
      '混合检索：关键词（按空白拆词 LIKE）+ 语义（bge-m3 向量近邻），RRF 融合后返回原文条目；',
      '条目带 similarity（0–1）表示语义命中，关键词命中的没有这个字段。',
      '可见范围：本项目自己的记录 ∪ 所有 team / industry 的行业知识（跨项目只读），',
      'project 范围优先排序；默认只返回 active。',
      '留空 q 则按 topic / kind / scope 列出。只读。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '关键词；留空则按其他条件列出' },
        project_id: { type: 'string', description: '当前项目（prj_…），必填：项目内记录 + 行业知识一起返回' },
        topic: { type: 'string', description: '主题精确匹配（仅列表模式）' },
        kind: {
          type: 'string',
          description: '知识类型，逗号分隔多值：concept / rule / standard / process / term / constraint',
        },
        scope: { type: 'string', description: 'project / team / industry' },
        limit: { type: 'integer', description: '返回条数上限（≤20）' },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const projectId = requireString(args, 'project_id');
      const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
      const payload = await centerData({
        method: 'GET',
        path: '/domain-knowledge-objects',
        query: {
          project_id: projectId,
          q: optionalString(args, 'q'),
          topic: optionalString(args, 'topic'),
          kind: optionalString(args, 'kind'),
          scope: optionalString(args, 'scope'),
          limit,
        },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return clampItems(payload, limit);
    },
  },
  {
    name: 'sap_update_domain_knowledge',
    description: [
      '改一条领域知识：补依据、加来源、改范围或类型、改状态（active/superseded/retired）。',
      '被新知识替代时：写新的一条，把旧的 status 改成 superseded 并填 superseded_by 指向新 ID。',
      '不要删历史：旧知识保留状态与事件，新结论写新行。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        knowledge_id: { type: 'string', description: '领域知识 ID（dk_…），必填' },
        topic: { type: 'string' },
        statement: { type: 'string' },
        kind: {
          type: 'string',
          enum: ['concept', 'rule', 'standard', 'process', 'term', 'constraint'],
        },
        rationale: { type: 'string' },
        scope: { type: 'string', description: 'project / team / industry' },
        source_refs: { type: 'array', items: { type: 'string' } },
        status: { type: 'string', description: 'active / superseded / retired' },
        superseded_by: { type: 'string', description: '替代它的新知识 ID' },
      },
      required: ['knowledge_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const id = requireString(args, 'knowledge_id');
      const body = {};
      for (const key of ['topic', 'statement', 'kind', 'rationale', 'scope', 'status', 'superseded_by']) {
        const value = optionalString(args, key);
        if (value !== undefined) body[key] = value;
      }
      const refs = optionalStringArray(args, 'source_refs');
      if (refs !== undefined) body.source_refs = refs;
      body.actor = actor;
      return patchWrite(ctx, `/domain-knowledge-objects/${encodeURIComponent(id)}`, body, args);
    },
  },
  {
    name: 'sap_begin_task',
    description: [
      '开工公告（MPAC begin_task）：告诉别人你要在哪个工作区、改哪些文件、做什么。',
      '同一工作区下同一主体的旧意图会自动释放，不会堆一堆。',
      '流程：先 sap_begin_task → 再 sap_check_overlap 查冲突 → 干活 → sap_yield_task 释放。',
      '文件范围写清楚，别人才知道你在动什么。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        workspace_dir: { type: 'string', description: '工作区绝对路径，必填（如 D:/work/SuperAgentPlusCloud）' },
        goal: { type: 'string', description: '这次要做什么，必填' },
        task_id: { type: 'string', description: '关联的任务 ID（task_…），可空' },
        file_scope: { type: 'array', items: { type: 'string' }, description: '要改的文件（相对工作区），如 ["center/src/db/mpac.mjs"]' },
        actor_id: { type: 'string', description: '主体；缺省用 SAP_ACTOR_ID' },
        lease_ms: { type: 'integer', description: '租约毫秒，默认 1800000（30 分钟）' },
      },
      required: ['project_id', 'workspace_dir', 'goal'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const body = {
        project_id: requireString(args, 'project_id'),
        workspace_dir: requireString(args, 'workspace_dir'),
        goal: requireString(args, 'goal'),
        actor_id: actor,
      };
      const taskId = optionalString(args, 'task_id');
      if (taskId) body.task_id = taskId;
      const scope = optionalStringArray(args, 'file_scope');
      if (scope) body.file_scope = scope;
      const lease = optionalInt(args, 'lease_ms');
      if (lease) body.lease_ms = lease;
      return postWrite(ctx, '/mpac/begin', body, args);
    },
  },
  {
    name: 'sap_check_overlap',
    description: [
      '冲突检查（MPAC check_overlap）：给定文件列表，看同一工作区里有没有别人在改同样的文件。',
      '开工前必调。返回 overlaps（对方 goal 与重叠文件）与 workspace（工作区事实）。',
      'workspace.unclaimed 是「工作区里有改动、但没有任何活跃意图认领」的文件 ——',
      '有人没公告就动手时，这里会冒出来；overlaps 为空只说明没人公告，不代表工作区干净。',
      'workspace.needs_pull 为 true 说明本地落后远程，开工前先 git pull（有未提交改动先 stash）。',
      'file_scope 可以不传：只传 workspace_dir 就是「先看看这地方有没有人在动」。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        workspace_dir: { type: 'string', description: '工作区绝对路径，必填' },
        file_scope: { type: 'array', items: { type: 'string' }, description: '要改的文件列表（可空，空则只看工作区事实）' },
        exclude_intent: { type: 'string', description: '排除自己的意图 ID（begin_task 返回的）' },
      },
      required: ['workspace_dir'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const body = {
        workspace_dir: requireString(args, 'workspace_dir'),
        file_scope: optionalStringArray(args, 'file_scope') || [],
      };
      const exclude = optionalString(args, 'exclude_intent');
      if (exclude) body.exclude_intent = exclude;
      const payload = await centerData({
        method: 'POST',
        path: '/mpac/check-overlap',
        body,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
        token: ctx.config.token,
        actorId: ctx.config.actorId,
      });
      return {
        overlaps: payload.overlaps || [],
        checked: payload.checked ?? 0,
        has_conflict: (payload.overlaps || []).length > 0,
        workspace: payload.workspace ?? null,
      };
    },
  },
  {
    name: 'sap_workspace_report',
    description: [
      '上报工作区事实快照（MPAC workspace）：把 git 的分支 / HEAD / 未提交文件 / 落后领先报给 Center。',
      '',
      '为什么需要：sap_check_overlap 只能看见「主动公告过」的意图，不公告的人 Invisible；',
      '这里报的是 git 的既成事实，Center 用它算出「被改了但没人认领」的文件（workspace.unclaimed）。',
      '',
      '采集方法（在客户端跑，再按输出填字段）：',
      '  git rev-parse --abbrev-ref HEAD        → branch',
      '  git rev-parse HEAD                     → head',
      '  git status --porcelain=v1              → 每行 "XY 路径"，填进 dirty_files',
      '',
      '开工前「要不要先拉代码」的判据（先 fetch 再算）：',
      '  git rev-list --count HEAD..@{u}        → behind_count',
      '  git rev-list --count @{u}..HEAD        → ahead_count',
      'behind_count > 0 就是落后远程；此时如果工作区还有未提交改动，',
      '必须先 stash 或提交再 pull，否则 rebase 会把你的改动带乱。',
      '',
      '建议开工前报一次、收尾前再报一次。快照超过 10 分钟，中心侧会标 stale=true。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        workspace_dir: { type: 'string', description: '工作区绝对路径（与 sap_begin_task 保持一致），必填' },
        project_id: { type: 'string', description: '项目 ID（可选，便于按项目检索）' },
        branch: { type: 'string', description: '当前分支名' },
        head: { type: 'string', description: '当前 HEAD 的 commit hash' },
        behind_count: { type: 'integer', description: '落后上游多少个提交（先 git fetch 再算）' },
        ahead_count: { type: 'integer', description: '领先上游多少个提交' },
        dirty_files: {
          type: 'array',
          description: '未提交文件：元素可以是 "路径" 或 {path, status}',
          items: {
            anyOf: [
              { type: 'string' },
              { type: 'object', properties: { path: { type: 'string' }, status: { type: 'string' } } },
            ],
          },
        },
      },
      required: ['workspace_dir'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const body = {
        workspace_dir: requireString(args, 'workspace_dir'),
        captured_by: actor,
      };
      const projectId = optionalString(args, 'project_id');
      if (projectId) body.project_id = projectId;
      const branch = optionalString(args, 'branch');
      if (branch) body.branch = branch;
      const head = optionalString(args, 'head');
      if (head) body.head = head;
      for (const key of ['behind_count', 'ahead_count']) {
        const raw = args?.[key];
        if (raw === undefined || raw === null || raw === '') continue;
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 0) throw new ToolArgumentError(`${key} 必须是非负整数`);
        body[key] = n;
      }
      if (Array.isArray(args?.dirty_files)) body.dirty_files = args.dirty_files;
      return postWrite(ctx, '/mpac/workspace-snapshot', body, args);
    },
  },
  {
    name: 'sap_yield_task',
    description: [
      '释放任务意图（MPAC yield_task）：干完了或不做之后调，把工作区让出来。',
      '不调的话意图会一直 active 到租约过期（默认 30 分钟），别人会以为你还在改。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        intent_id: { type: 'string', description: '意图 ID（int_…），必填' },
        reason: { type: 'string', description: '释放原因（可空）' },
      },
      required: ['intent_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      requireWriteAuth(ctx.config, args);
      const id = requireString(args, 'intent_id');
      const body = {};
      const reason = optionalString(args, 'reason');
      if (reason) body.reason = reason;
      return postWrite(ctx, `/mpac/intents/${encodeURIComponent(id)}/yield`, body, args);
    },
  },
  {
    name: 'sap_list_task_intents',
    description: [
      '列出当前活跃的任务意图（MPAC）：谁在哪个工作区、改哪些文件、做什么。',
      '开工前先看一眼，知道有没有人已经在改你要动的文件。只读。。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '限定项目' },
        workspace_dir: { type: 'string', description: '限定工作区' },
        actor_id: { type: 'string', description: '限定主体' },
        status: { type: 'string', description: '状态过滤，默认 active' },
        limit: { type: 'integer', description: '返回条数上限，默认 50' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const params = {};
      for (const key of ['project_id', 'workspace_dir', 'actor_id', 'status']) {
        const v = optionalString(args, key);
        if (v) params[key] = v;
      }
      const limit = optionalInt(args, 'limit') || 50;
      params.limit = limit;
      const payload = await centerData({
        method: 'GET',
        path: '/mpac/intents',
        query: params,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(payload, { limit, offset: 0 });
    },
  },
  {
    name: 'sap_create_capability',
    description: [
      '写一条「能力」：这个活儿怎么做。',
      '',
      '跟 L6 经验的区别：',
      '  L6 经验 = 「上次怎么摸清楚的」（参考）',
      '  能力    = 「这个活儿怎么做」（可执行）',
      '',
      'execution 两种：',
      '  server —— 服务端执行。操作 Center 数据的活儿（写需求、改任务、建经验），',
      '            实际对应现有的 sap_* 工具，steps 里写「用哪个工具、传什么参数」。',
      '  client —— 服务端只声明，客户端自己执行。清理本地 .tmp、读客户端本地文件、',
      '            跑客户端自己的命令。服务端在容器里看不到宿主机，这类活儿只能客户端干。',
      '',
      '用客户端能力时：按 steps 一步步做，最后用 verify 自检。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
        name: { type: 'string', description: '能力名字（如「清理临时产物」），必填' },
        description: { type: 'string', description: '一句话说明' },
        execution: { type: 'string', description: 'server（服务端执行）或 client（客户端执行），默认 client' },
        trigger_when: { type: 'string', description: '什么时候用这个能力' },
        steps: { type: 'array', items: { type: 'string' }, description: '怎么做（分步骤），必填' },
        verify: { type: 'string', description: '怎么判断做完了' },
        params: { type: 'array', items: { type: 'string' }, description: '参数名列表（可选）' },
        on_failure: { type: 'string', description: '失败怎么办' },
        scope: { type: 'string', description: 'project（默认）/ team / industry / platform' },
      },
      required: ['project_id', 'name', 'steps'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const actor = requireWriteAuth(ctx.config, args);
      const body = {
        project_id: requireString(args, 'project_id'),
        name: requireString(args, 'name'),
        steps: optionalStringArray(args, 'steps') || [],
        created_by: actor,
      };
      for (const key of ['description', 'execution', 'trigger_when', 'verify', 'on_failure', 'scope']) {
        const v = optionalString(args, key);
        if (v) body[key] = v;
      }
      const params = optionalStringArray(args, 'params');
      if (params) body.params = params;
      return postWrite(ctx, '/capability-packs', body, args);
    },
  },
  {
    name: 'sap_search_capabilities',
    description: [
      '检索「能力」：这个活儿怎么做。',
      '命中名称、描述、步骤、触发时机都算。',
      '',
      '返回的每条形如：{ name, execution, steps, verify }',
      '  execution=client —— 你在客户端自己按 steps 执行（如清理本地 .tmp）',
      '  execution=server —— 用 SAP-MCP 的对应工具执行（steps 里写了用哪个工具）',
      '',
      '执行完按 verify 自检。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '关键词；留空则按其他条件列出' },
        project_id: { type: 'string', description: '限定项目' },
        execution: { type: 'string', description: 'server / client' },
        scope: { type: 'string', description: 'project / team / industry / platform' },
        limit: { type: 'integer', description: '返回条数上限，默认 20' },
      },
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      const params = {};
      for (const key of ['q', 'project_id', 'execution', 'scope']) {
        const v = optionalString(args, key);
        if (v) params[key] = v;
      }
      const limit = optionalInt(args, 'limit') || 20;
      params.limit = limit;
      const payload = await centerData({
        method: 'GET',
        path: '/capability-packs',
        query: params,
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return capListPayload(payload, { limit, offset: 0 });
    },
  },
  {
    name: 'sap_update_capability',
    description: [
      '改一条能力：补步骤、改触发条件、改执行位置、退役。',
      '被新能力替代时：写新的一条，把旧的 status 改成 superseded 并填 superseded_by。',
    ].join('\n'),
    write: true,
    inputSchema: {
      type: 'object',
      properties: {
        capability_id: { type: 'string', description: '能力 ID（cap_…），必填' },
        name: { type: 'string' },
        description: { type: 'string' },
        execution: { type: 'string', description: 'server / client' },
        trigger_when: { type: 'string' },
        steps: { type: 'array', items: { type: 'string' } },
        verify: { type: 'string' },
        params: { type: 'array', items: { type: 'string' } },
        on_failure: { type: 'string' },
        scope: { type: 'string' },
        status: { type: 'string', description: 'active / superseded / retired' },
        superseded_by: { type: 'string', description: '替代它的能力 ID' },
      },
      required: ['capability_id'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args, ctx) => {
      requireWriteAuth(ctx.config, args);
      const id = requireString(args, 'capability_id');
      const body = {};
      for (const key of ['name', 'description', 'execution', 'trigger_when', 'verify', 'on_failure', 'scope', 'status', 'superseded_by']) {
        const v = optionalString(args, key);
        if (v) body[key] = v;
      }
      for (const key of ['steps', 'params']) {
        const v = optionalStringArray(args, key);
        if (v) body[key] = v;
      }
      return patchWrite(ctx, `/capabilities/${encodeURIComponent(id)}`, body, args);
    },
  },
  {
    name: 'server_run_script',
    description: [
      '写一段脚本（python / node / bash）保存成文件并运行，返回输出与脚本路径。',
      '适合「写个脚本连数据库查一下」「处理一批数据」这类要写代码才能干的活。',
      '脚本落在 agent 根目录的 .agent-scripts/ 下，可以反复改、反复跑。',
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        language: { type: 'string', description: 'python / node / bash' },
        code: { type: 'string', description: '脚本内容' },
        name: { type: 'string', description: '脚本名（不含扩展名），省略则自动生成' },
        args: { type: 'array', items: { type: 'string' }, description: '传给脚本的参数' },
        timeout_ms: { type: 'integer', description: '超时毫秒，默认 60000，最大 600000' },
      },
      required: ['language', 'code'],
      additionalProperties: false,
    },
    outputSchema: TOOL_OUTPUT_SCHEMA,
    handler: async (args) => {
      const language = String(args?.language || '').trim().toLowerCase();
      const interpreter = await findInterpreter(language);
      const spec = SCRIPT_LANGUAGES[language];
      const code = String(args?.code ?? '');
      if (!code.trim()) throw new ToolArgumentError('缺少必填参数：code');

      const dir = path.join(sessionDir(), 'scripts');
      fs.mkdirSync(dir, { recursive: true });
      const base = String(optionalString(args, 'name') || `script_${Date.now()}`)
        .replace(/[^A-Za-z0-9_-]/g, '_')
        .slice(0, 60);
      const file = path.join(dir, `${base}.${spec.ext}`);
      fs.writeFileSync(file, code, 'utf8');

      const timeoutMs = Math.min(optionalInt(args, 'timeout_ms') || 60000, 600000);
      const result = await runCommand(interpreter, [file, ...(optionalStringArray(args, 'args') || [])], {
        timeoutMs,
        maxChars: 40000,
      });
      return {
        script: file,
        interpreter,
        language,
        ...result,
      };
    },
  },
];

/**
 * 当前生效的工具清单。
 *
 * 与 TOOLS（模块首次求值时的定义）分开，是为了支持「改完代码不重开会话」：
 * reloadToolset() 重新求值本模块后把新清单换到这里，tools/list 与 tools/call
 * 立即生效，再发 notifications/tools/list_changed 让客户端重新同步。
 */
let activeTools = TOOLS;

/** 工具清单（MCP tools/list 用）。 */
export function listTools() {
  return activeTools.map(({ name, description, inputSchema, outputSchema, write }) => ({
    name,
    description,
    inputSchema,
    outputSchema,
    // MCP Tool annotations：让客户端据此判断只读/写，不必再维护手写白名单。
    // 写工具（write: true）→ readOnlyHint: false；其余一律只读。
    annotations: { readOnlyHint: write !== true },
  }));
}

/**
 * 工具元信息（含 write 标记），给页面/指引展示用。
 * MCP 协议本身不需要 write 字段，所以 listTools 不带它。
 */
export function listToolMeta() {
  return activeTools.map(({ name, description, write }) => ({
    name,
    write: write === true,
    summary: String(description || '').split('\n')[0].slice(0, 120),
  }));
}

/* ── 工具清单热重载 ───────────────────────────────────────────────── */

/** 工具清单变化时通知客户端；由传输层注册（stdio 写一行 JSON-RPC 通知）。 */
let onToolListChanged = null;

/**
 * 注册「工具清单已变化」通知的发送方。
 * @returns {() => void} 注销函数
 */
export function setToolListChangedListener(listener) {
  onToolListChanged = typeof listener === 'function' ? listener : null;
  const registered = onToolListChanged;
  return () => {
    if (onToolListChanged === registered) onToolListChanged = null;
  };
}

/** 工具定义自检：清单非空、名称唯一、handler 与两个 schema 齐全。 */
function validateToolset(tools) {
  if (!Array.isArray(tools) || tools.length === 0) throw new Error('工具清单为空');
  const seen = new Set();
  for (const tool of tools) {
    if (!tool || typeof tool !== 'object') throw new Error('工具项必须是对象');
    if (typeof tool.name !== 'string' || tool.name === '') throw new Error('工具缺少 name');
    if (seen.has(tool.name)) throw new Error(`工具名重复：${tool.name}`);
    seen.add(tool.name);
    if (typeof tool.handler !== 'function') throw new Error(`工具 ${tool.name} 缺少 handler`);
    if (!tool.inputSchema || tool.inputSchema.type !== 'object') {
      throw new Error(`工具 ${tool.name} 缺少 object 入参 schema`);
    }
    if (!tool.outputSchema || tool.outputSchema.type !== 'object') {
      throw new Error(`工具 ${tool.name} 缺少 outputSchema`);
    }
  }
  return tools;
}

/** 重载序号：只用来给 import 加 query，绕过 ESM 模块缓存。 */
let reloadSeq = 0;

/**
 * 重新求值本模块并换上新的工具清单 —— 不重启进程、不断开连接、不重开会话。
 *
 * 为什么可行：带 query 的 import 会重新求值模块；而模块底部的入口判断用的是
 * `import.meta.url === pathToFileURL(process.argv[1]).href`，带 query 时两边天然不等，
 * 所以重新求值只会重新定义常量与 TOOLS，不会重复 startServer。
 *
 * 校验失败时保留旧清单并抛出，调用方据此回到「上次可用的状态」。
 *
 * @param {{ tools?: Array<object>, notify?: boolean }} [options] 测试可注入 tools
 * @returns {Promise<{ok: boolean, count: number, source: string, seq: number}>}
 */
export async function reloadToolset(options = {}) {
  let nextTools = options.tools;
  let source = 'injected';
  if (nextTools === undefined) {
    reloadSeq += 1;
    const url = new URL(import.meta.url);
    url.searchParams.set('reload', String(reloadSeq));
    const fresh = await import(url.href);
    nextTools = fresh.TOOLS;
    source = 'module';
  }
  const valid = validateToolset(nextTools);
  activeTools = valid;
  if (options.notify !== false && onToolListChanged) {
    try {
      onToolListChanged();
    } catch {
      // 通知失败不影响已经生效的清单；下次 tools/list 客户端自己会拉到新的。
    }
  }
  return { ok: true, count: valid.length, source, seq: reloadSeq };
}

/**
 * 监听 mcp-center 目录下的 .mjs 变化，自动重载工具清单。
 * 改完工具定义存盘即生效，不需要重开客户端会话。
 *
 * @param {{ dir?: string, stderr?: object }} [options]
 * @returns {() => void} 停止监听
 */
export function watchToolset(options = {}) {
  const dir = options.dir ?? path.dirname(fileURLToPath(import.meta.url));
  const stderr = options.stderr ?? process.stderr;
  let timer = null;
  let watcher;
  try {
    watcher = fs.watch(dir, { recursive: true }, (eventType, filename) => {
      if (!filename || !filename.endsWith('.mjs')) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        timer = null;
        try {
          const out = await reloadToolset();
          stderr.write(`[sap-center-mcp] 工具清单已热重载：${out.count} 个工具（${out.source}）\n`);
        } catch (err) {
          stderr.write(`[sap-center-mcp] 工具清单重载失败，保留旧清单：${err?.message ?? err}\n`);
        }
      }, 250);
    });
  } catch (err) {
    stderr.write(`[sap-center-mcp] 无法监听工具文件，热重载不可用：${err?.message ?? err}\n`);
    return () => {};
  }
  watcher.on('error', (err) => stderr.write(`[sap-center-mcp] 监听工具文件出错：${err?.message ?? err}\n`));
  return () => {
    if (timer) clearTimeout(timer);
    watcher.close();
  };
}

/* ── 直连数据库（只读） ───────────────────────────────────────────── */

/**
 * 取这个项目的数据库源。
 * 优先问 Center（内部接口，带共享密钥，返回完整连接信息）；
 * 拿不到时回落到环境变量 SAP_DB_SOURCES（JSON 数组），便于单机/离线使用。
 */
async function resolveDbSources(projectId, ctx) {
  if (Array.isArray(ctx.config.dbSources)) {
    return ctx.config.dbSources.filter(
      (one) => !projectId || one.project_id === projectId || !one.project_id,
    );
  }

  if (!ctx.config.mcpSecret) {
    throw new ToolFailure({
      code: 'DB_SECRET_MISSING',
      error: 'Center 未给 MCP 下发共享密钥（SAP_MCP_SECRET），无法读取数据库连接信息',
      httpStatus: 500,
    });
  }

  let response;
  try {
    response = await ctx.fetchImpl(
      `${ctx.config.centerUrl}${API_PREFIX}/ai/data/db-sources${queryString({ project_id: projectId })}`,
      {
        headers: {
          accept: 'application/json',
          [PROTOCOL_VERSION_HEADER]: CENTER_PROTOCOL_VERSION,
          'x-sap-mcp-secret': ctx.config.mcpSecret,
        },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
          ? AbortSignal.timeout(ctx.config.timeoutMs ?? DEFAULT_TIMEOUT_MS)
          : undefined,
      },
    );
  } catch (err) {
    throw new ToolFailure({
      code: 'DB_SOURCES_UNREACHABLE',
      error: `取数据库源失败：${err?.message ?? err}`,
      httpStatus: 502,
    });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ToolFailure({
      code: data?.code ?? 'DB_SOURCES_ERROR',
      error: data?.error ?? `Center 返回 ${response.status}`,
      httpStatus: response.status,
    });
  }
  return Array.isArray(data?.sources) ? data.sources : [];
}

async function requireDbSource(args, ctx) {
  const projectId = optionalString(args, 'project_id');
  const sourceId = optionalString(args, 'source_id');
  const sources = await resolveDbSources(projectId, ctx);
  if (sources.length === 0) {
    throw new ToolFailure({
      code: 'DB_SOURCE_EMPTY',
      error: '这个项目还没有登记数据库源（可在 Center 的「数据源」页添加 SQLite / MySQL / 达梦）',
      httpStatus: 404,
    });
  }
  if (!sourceId) {
    if (sources.length === 1) return sources[0];
    throw new ToolArgumentError(
      `该项目有 ${sources.length} 个数据库源，请给 source_id：${sources.map((one) => `${one.source_id}(${one.name})`).join('、')}`,
    );
  }
  const found = sources.find((one) => one.source_id === sourceId);
  if (!found) {
    throw new ToolFailure({
      code: 'DB_SOURCE_NOT_FOUND',
      error: `数据库源不存在：${sourceId}`,
      httpStatus: 404,
    });
  }
  return found;
}

function dbFailure(err) {
  if (err instanceof DbGuardError) {
    return failureResult({ code: err.code, error: err.message, httpStatus: 400 });
  }
  return null;
}

/* ── 写工具辅助 ───────────────────────────────────────────────────── */

async function postWrite(ctx, path, body, args) {
  const commandId = resolveCommandId(args);
  const { status, data } = await centerCall({
    method: 'POST',
    path,
    body,
    commandId,
    config: ctx.config,
    fetchImpl: ctx.fetchImpl,
  });
  return { commandId, status, data };
}

/** PATCH 写请求（如更新任务进度）。幂等键语义与 postWrite 一致。 */
async function patchWrite(ctx, path, body, args) {
  const commandId = resolveCommandId(args);
  const { status, data } = await centerCall({
    method: 'PATCH',
    path,
    body,
    commandId,
    config: ctx.config,
    fetchImpl: ctx.fetchImpl,
  });
  return { commandId, status, data };
}

/** 校验主干条目存在（P1-spec §5.1：serves_item_ids 校验存在）。 */
async function assertTrunkItemsExist(ids, ctx) {
  await Promise.all(
    ids.map(async (id) => {
      try {
        await centerData({
          method: 'GET',
          path: `/trunk-items/${encodeURIComponent(id)}`,
          config: ctx.config,
          fetchImpl: ctx.fetchImpl,
        });
      } catch (err) {
        if (err instanceof CenterRequestError && err.status === 404) {
          throw new ToolFailure({ code: 'TRUNK_ITEM_NOT_FOUND', error: `主干条目不存在：${id}`, httpStatus: 404 });
        }
        throw err;
      }
    }),
  );
}

/** 人员专属动作：agent 主体一律 403 HUMAN_ACTION_REQUIRED。 */
async function assertHumanActor(actorId, ctx) {
  let actor = null;
  try {
    actor = await centerData({
      method: 'GET',
      path: `/actors/${encodeURIComponent(actorId)}`,
      config: ctx.config,
      fetchImpl: ctx.fetchImpl,
    });
  } catch {
    // 查不到就交给 Center 的 assertCan 判定，不在这里猜。
    return;
  }
  if (actor && actor.type === 'agent') {
    throw new ToolFailure({
      code: 'HUMAN_ACTION_REQUIRED',
      error: `评审记录只能由人员执行：主体 ${actorId} 是 agent，不能写成评审人/确认人`,
      httpStatus: 403,
    });
  }
}

/* ── JSON-RPC ─────────────────────────────────────────────────────── */

function resultResponse(id, result) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function errorResponse(id, code, message) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

/** 工具失败：MCP isError + { code, error, http_status }。 */
function failureResult({ code, error, httpStatus = null }) {
  const payload = { code, error, http_status: httpStatus };
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    structuredContent: payload,
    isError: true,
  };
}

function successResult(payload) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  const result = { content: [{ type: 'text', text }] };
  if (isPlainObject(payload)) result.structuredContent = payload;
  return result;
}

/** 执行一次 tools/call；任何失败都变成 MCP isError + 中文错误。 */
export async function callTool(name, args, options = {}) {
  const config = options.config ?? resolveConfig(options.env);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const tool = activeTools.find((item) => item.name === name);
  if (!tool) {
    return failureResult({
      code: 'TOOL_NOT_FOUND',
      error: `未知工具：${name}。可用工具：${activeTools.map((item) => item.name).join('、')}`,
      httpStatus: 404,
    });
  }
  const ctx = { config, fetchImpl };
  try {
    const out = await tool.handler(args ?? {}, ctx);
    if (tool.write) {
      return successResult({
        tool: tool.name,
        command_id: out.commandId,
        http_status: out.status,
        result: out.data,
      });
    }
    return successResult(out);
  } catch (err) {
    if (err instanceof ToolFailure) {
      return failureResult({ code: err.code, error: err.message, httpStatus: err.httpStatus });
    }
    if (err instanceof ToolArgumentError) {
      return failureResult({ code: 'INVALID_ARGUMENT', error: err.message, httpStatus: 400 });
    }
    if (err instanceof CenterRequestError) {
      return failureResult({ code: err.code ?? 'CENTER_ERROR', error: err.message, httpStatus: err.status });
    }
    if (err instanceof DbGuardError) {
      return failureResult({ code: err.code, error: err.message, httpStatus: 400 });
    }
    return failureResult({
      code: 'TOOL_ERROR',
      error: `工具执行失败：${err?.message ?? err}`,
      httpStatus: null,
    });
  }
}

/**
 * 处理一条已解析的 JSON-RPC 消息。
 * @returns {Promise<object|null>} 通知（无 id）返回 null。
 */
export async function handleMessage(message, options = {}) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return errorResponse(null, -32600, '非法请求：消息必须是 JSON 对象');
  }
  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  if (typeof method !== 'string' || method === '') {
    return isNotification ? null : errorResponse(id, -32600, '非法请求：缺少 method');
  }

  // 通知一律不响应（含 notifications/initialized、notifications/cancelled）。
  if (method.startsWith('notifications/')) return null;

  let response;
  switch (method) {
    case 'initialize':
      response = resultResponse(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        // listChanged: true —— 工具清单热重载后会发 notifications/tools/list_changed，
        // 客户端（如 dsh-mcp-client）收到会重新 tools/list，不需要重连或重开会话。
        capabilities: { tools: { listChanged: true } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      });
      break;
    case 'ping':
      response = resultResponse(id, {});
      break;
    case 'tools/list':
      response = resultResponse(id, { tools: listTools() });
      break;
    case 'tools/reload': {
      // 非标准方法，给运维/调试用：手动触发一次热重载（重载成功后同样会发 list_changed）。
      try {
        const out = await reloadToolset();
        response = resultResponse(id, { reloaded: true, ...out });
      } catch (err) {
        response = errorResponse(id, -32603, `工具清单重载失败：${err?.message ?? err}`);
      }
      break;
    }
    case 'tools/call': {
      const name = params?.name;
      if (typeof name !== 'string' || name === '') {
        response = errorResponse(id, -32602, '非法参数：tools/call 需要 params.name');
        break;
      }
      response = resultResponse(id, await callTool(name, params?.arguments, options));
      break;
    }
    default:
      response = errorResponse(id, -32601, `方法未实现：${method}`);
      break;
  }
  return isNotification ? null : response;
}

/** 处理一行原始文本（含 JSON 解析错误映射）。 */
export async function handleRawMessage(text, options = {}) {
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return errorResponse(null, -32700, '解析失败：消息不是合法 JSON');
  }
  return handleMessage(message, options);
}

/**
 * 增量解析 stdio 输入：优先换行分隔 JSON，兼容 Content-Length 帧。
 * @param {(payload: string) => void} onMessage
 */
export function createMessageReader(onMessage) {
  let buffer = '';
  return {
    push(chunk) {
      buffer += String(chunk);
      for (;;) {
        const headerMatch = /^Content-Length:\s*(\d+)\s*\r?\n/i.exec(buffer);
        if (headerMatch) {
          const crlf = buffer.indexOf('\r\n\r\n');
          const lf = buffer.indexOf('\n\n');
          const sepIndex = crlf >= 0 ? crlf : lf;
          if (sepIndex < 0) return;
          const sepLength = crlf >= 0 ? 4 : 2;
          const length = Number(headerMatch[1]);
          const start = sepIndex + sepLength;
          if (buffer.length - start < length) return;
          const payload = buffer.slice(start, start + length);
          buffer = buffer.slice(start + length);
          onMessage(payload);
          continue;
        }
        const newline = buffer.indexOf('\n');
        if (newline < 0) return;
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        if (line.trim() === '') continue;
        onMessage(line);
      }
    },
    /** 剩余未处理内容（测试/调试用）。 */
    pending() {
      return buffer;
    },
  };
}

/**
 * 启动 stdio 服务。
 * @param {object} [options] { input, output, stderr, env, config, fetchImpl }
 * @returns {{ reader: object, write: (response: object) => void, config: object }}
 */
export function startServer(options = {}) {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const config = options.config ?? resolveConfig(options.env ?? process.env);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const write = (response) => {
    if (response === null || response === undefined) return;
    output.write(`${JSON.stringify(response)}\n`);
  };

  // 单连接串行处理 tools/call（P1-spec §6.6 M4），保证响应顺序与请求顺序一致。
  let chain = Promise.resolve();
  const reader = createMessageReader((payload) => {
    chain = chain
      .then(async () => {
        const response = await handleRawMessage(payload, { config, fetchImpl });
        write(response);
      })
      .catch((err) => {
        stderr.write(`[sap-center-mcp] 处理消息失败：${err?.message ?? err}\n`);
        write(errorResponse(null, -32603, `服务内部错误：${err?.message ?? err}`));
      });
  });

  if (typeof input.setEncoding === 'function') input.setEncoding('utf8');
  input.on('data', (chunk) => reader.push(chunk));
  input.on('error', (err) => stderr.write(`[sap-center-mcp] 输入流错误：${err?.message ?? err}\n`));

  // 工具清单变化时通知客户端重新同步；不监听时也要保证 write 可用。
  const disposeListener = setToolListChangedListener(() => {
    write({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
  });
  const stopWatching = options.watchTools === false ? null : watchToolset({ stderr });

  return {
    reader,
    write,
    config,
    stop() {
      disposeListener();
      if (stopWatching) stopWatching();
    },
  };
}

/**
 * 从 Center 的 /me 反解令牌对应的人。
 *
 * 为什么需要：HTTP 模式下客户端通常只带 Bearer，不带 actor_id；写工具要 actor。
 * 与其让每个客户端各配一个（多主体时会串味），不如由服务端按令牌解析。
 * 缓存按令牌存，避免每次调用都打一次 /me。
 */
const actorCache = new Map();

async function resolveActorFromToken(config, fetchImpl) {
  const token = String(config.token || '').trim();
  if (!token) return '';
  if (actorCache.has(token)) return actorCache.get(token);
  try {
    const response = await fetchImpl(`${config.centerUrl}${API_PREFIX}/auth/me`, {
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        [PROTOCOL_VERSION_HEADER]: CENTER_PROTOCOL_VERSION,
      },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(config.timeoutMs ?? DEFAULT_TIMEOUT_MS)
        : undefined,
    });
    if (!response.ok) return '';
    const payload = await response.json();
    const actorId = String(payload?.actor?.actor_id ?? '').trim();
    if (actorId) {
      if (actorCache.size > 100) actorCache.clear();
      actorCache.set(token, actorId);
    }
    return actorId;
  } catch {
    return '';
  }
}

/**
 * 启动 MCP over HTTP 服务（Streamable HTTP）。
 *
 * 为什么独立端口：MCP 入口是独立部署单元（和 Center 一样由 PM2 管），
 * 不和 Center 共用 8787 —— 共用就得有个转发层，Center 又要认识 mcp-center，
 * 依赖方向就反了（正确方向是 mcp-center → Center）。
 *
 *   POST /mcp      JSON-RPC（单条或 batch）；Bearer 令牌透传给 Center 调用
 *   GET  /mcp      服务信息，浏览器直接看
 *   GET  /healthz  存活探针 + 当前工具数
 */
export function startHttp(options = {}) {
  const port = Number(options.port ?? process.env.MCP_PORT ?? 8788);
  const host = String(options.host ?? process.env.MCP_HOST ?? '0.0.0.0');
  const stderr = options.stderr ?? process.stderr;
  const baseConfig = options.config ?? resolveConfig(options.env ?? process.env);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const sendJson = (res, status, payload) => {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(body),
    });
    res.end(body);
  };

  // 统一挂在 /sap-cloud/ 前缀下：以后加反向代理（按路径转发）时好配，
  // 也和 Center 的 /sap-cloud/api/... 保持同一命名习惯（只是它没有 /api）。
  const base = '/sap-cloud';

  const server = createHttpServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    // 存活探针：/sap-cloud/healthz 是正式路径；/healthz 保留给旧 healthcheck/脚本兼容
    if (req.method === 'GET' && (url.pathname === `${base}/healthz` || url.pathname === '/healthz')) {
      sendJson(res, 200, {
        ok: true,
        transport: 'http',
        tools: activeTools.length,
        center: baseConfig.centerUrl,
      });
      return;
    }

    // 工具元信息（含 write 标记与一句话摘要）：给 Center 的接入指引页用。
    // Center 不 import 这个文件，而是走 HTTP 调这里（依赖方向：mcp-center → Center）。
    if (req.method === 'GET' && url.pathname === `${base}/tools`) {
      sendJson(res, 200, { tools: listToolMeta() });
      return;
    }

    if (req.method === 'GET' && url.pathname === `${base}/mcp`) {
      sendJson(res, 200, {
        name: SERVER_NAME,
        version: SERVER_VERSION,
        transport: 'streamable-http',
        protocol: MCP_PROTOCOL_VERSION,
        endpoint: `${url.origin}${base}/mcp`,
        tool_count: activeTools.length,
        how: 'POST 一条 JSON-RPC（initialize → tools/list → tools/call）到上面这个端点',
        auth: 'Authorization: Bearer <Center 授权码>',
      });
      return;
    }

    if (req.method !== 'POST' || url.pathname !== `${base}/mcp`) {
      sendJson(res, 404, {
        ok: false,
        code: 'NOT_FOUND',
        error: `未知路径：${req.method ?? '?'} ${url.pathname}（MCP 端点是 POST ${base}/mcp）`,
      });
      return;
    }

    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (!raw) {
      sendJson(res, 200, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: '解析失败：请求体为空' },
      });
      return;
    }

    // 客户端带来的令牌透传给工具调用；写工具的权限仍由 Center 按令牌判定。
    const bearer = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim();
    const actorHeader = String(req.headers['x-sap-actor'] ?? '').trim();
    const config = {
      ...baseConfig,
      token: bearer || baseConfig.token,
      actorId: actorHeader || baseConfig.actorId,
    };
    // 没显式给主体时按令牌反解：HTTP 客户端一般只带 Bearer
    if (!config.actorId) {
      config.actorId = await resolveActorFromToken(config, fetchImpl);
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      sendJson(res, 200, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: '解析失败：消息不是合法 JSON' },
      });
      return;
    }

    try {
      if (Array.isArray(parsed)) {
        const out = [];
        for (const one of parsed) {
          const response = await handleMessage(one, { config, fetchImpl });
          if (response) out.push(response);
        }
        if (out.length === 0) {
          res.writeHead(202);
          res.end();
          return;
        }
        sendJson(res, 200, out);
        return;
      }
      const response = await handleMessage(parsed, { config, fetchImpl });
      if (!response) {
        res.writeHead(202);
        res.end();
        return;
      }
      sendJson(res, 200, response);
    } catch (err) {
      stderr.write(`[sap-mcp] 处理请求失败：${err?.message ?? err}\n`);
      sendJson(res, 500, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: `服务内部错误：${err?.message ?? err}` },
      });
    }
  });

  server.on('error', (err) => {
    stderr.write(`[sap-mcp] HTTP 服务出错：${err?.message ?? err}\n`);
  });

  server.listen(port, host, () => {
    stderr.write(`[sap-mcp] HTTP 传输已就绪：http://${host}:${port}/mcp（${activeTools.length} 个工具）\n`);
  });

  return server;
}

const entry = process.argv[1];
// PM2 的 fork 模式会用 ProcessContainerFork.js 做入口，process.argv[1] 不是脚本本身，
// 所以除了「直接 node 跑」，还要认 PM2 的 pm_id 环境变量（pm2 必设）。
const isMain = Boolean(entry)
  && (import.meta.url === pathToFileURL(entry).href || process.env.pm_id !== undefined);
if (isMain) {
  try {
    const transport = String(process.env.MCP_TRANSPORT || 'stdio').toLowerCase();
    if (transport === 'http') {
      startHttp();
    } else {
      startServer();
    }
  } catch (err) {
    process.stderr.write(`[sap-center-mcp] 启动失败：${err?.message ?? err}\n`);
    process.exitCode = 1;
  }
}
