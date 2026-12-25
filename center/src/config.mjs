// Center 配置读取。
//
// 外部只认三个环境变量：SAP_CENTER_PORT / SAP_CENTER_HOST / SAP_CENTER_DB。
// 其余配置（模型接入、权限、MCP 密钥、前端产物目录）全部来自数据库 settings 表——
// 部署时只要有一个数据库，不再拷贝配置文件，配置在界面上一点点补。
//
// 数据库还没准备好时（模块加载、单元测试）用默认值；服务起来后由
// setSettingsProvider() 注入真实的读取函数。

import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DB_PATH } from './db/store.mjs';
import { SETTING_DEFAULTS } from './db/settings.mjs';
import { detectDbType, normalizeDbType, parseDbConfig } from './db/dialect.mjs';

/** center/ 目录，用于解析相对默认路径。 */
const CENTER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 旧配置文件名：只在首次启动时读一次，把内容迁进数据库，之后不再读。 */
export const CONFIG_FILE_NAME = 'config.json';

/** 前端构建产物默认目录：center/../web/dist。 */
const DEFAULT_WEB_DIST = path.resolve(CENTER_DIR, '..', 'web', 'dist');

/** 支持的数据库类型：sqlite（默认）/ postgres / mysql。 */
export const DB_TYPES = ['sqlite', 'postgres', 'mysql'];

/** 默认配置骨架（同时作为旧配置文件的模板）。 */
export const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  initialized: false,
  port: 8787,
  host: '0.0.0.0',
  db: Object.freeze({ type: 'sqlite', path: 'center/data/center.db' }),
  llm: Object.freeze({
    base_url: SETTING_DEFAULTS['llm.base_url'],
    api_key: SETTING_DEFAULTS['llm.api_key'],
    model: SETTING_DEFAULTS['llm.model'],
    timeout_ms: SETTING_DEFAULTS['llm.timeout_ms'],
  }),
  security: Object.freeze({
    auth_mode: SETTING_DEFAULTS['security.auth_mode'],
    role_enforcement: SETTING_DEFAULTS['security.role_enforcement'],
  }),
  mcp: Object.freeze({ secret: SETTING_DEFAULTS['mcp.secret'] }),
});

/* ── 数据库配置的注入点 ─────────────────────────────────────────────── */

let settingsProvider = () => ({});
let settingsWriter = null;

/** 注入「读全部配置」的函数（服务启动后调用，返回扁平键值对象）。 */
export function setSettingsProvider(fn) {
  settingsProvider = typeof fn === 'function' ? fn : () => ({});
}

/** 注入「写单个配置」的函数（用于自动生成并持久化 MCP 密钥）。 */
export function setSettingsWriter(fn) {
  settingsWriter = typeof fn === 'function' ? fn : null;
}

/** 当前生效的配置；数据库还没就绪时回落默认值。 */
export function currentSettings() {
  try {
    return settingsProvider() || {};
  } catch {
    return {};
  }
}

/* ── 三个启动变量 ───────────────────────────────────────────────────── */

/**
 * 读启动变量：优先 `SAP_CENTER_*`，兼容旧的 `CENTER_*`（迁移期保留，之后可删）。
 * 用 SAP_ 前缀是为了不和其他环境的变量撞名。
 */
function startupEnv(env, name) {
  return env[`SAP_CENTER_${name}`] ?? env[`CENTER_${name}`];
}

/** 归一化端口：非法值回退默认 8787。 */
function normalizePort(value) {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : DEFAULT_CONFIG.port;
}

/**
 * 解析数据库配置：文件路径（SQLite）或连接串（PostgreSQL / MySQL）。
 *
 * 支持三种写法：
 *   · `/data/center.db`、`center/data/center.db`           SQLite 文件
 *   · `postgres://user:pass@host:5432/dbname?sslmode=require`
 *   · `mysql://user:pass@host:3306/dbname?charset=utf8mb4`
 *
 * 类型判定顺序：显式 SAP_CENTER_DB_TYPE > 连接串 scheme > 默认 sqlite。
 * 相对路径按 center 包目录解析（兼容旧写法 `center/data/center.db`）。
 */
function resolveDb(value, explicitType) {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : DEFAULT_DB_PATH;
  const type = normalizeDbType(explicitType || detectDbType(raw) || 'sqlite');
  const parsed = parseDbConfig(raw, { type });

  if (type === 'sqlite' && parsed.database && !path.isAbsolute(parsed.database)) {
    const rel = parsed.database.replace(/^(?:center[\\/])+/, '');
    return { ...parsed, type, path: path.resolve(CENTER_DIR, rel) };
  }
  // 非 SQLite：path 保存完整连接串（type 已由连接串 scheme 或显式配置确定）。
  return { ...parsed, type, path: parsed.connectionString ?? parsed.database };
}

/** 归一化超时时间：非正数回退默认 30000。 */
function normalizeTimeout(value) {
  const timeout = Number(value);
  return Number.isFinite(timeout) && timeout > 0 ? timeout : SETTING_DEFAULTS['llm.timeout_ms'];
}

/* ── 旧配置文件：只在首次迁移时读 ───────────────────────────────────── */

/** 旧配置文件绝对路径（兼容 SAP_CONFIG_PATH）。 */
export function configFilePath(env = process.env) {
  const raw = env.SAP_CONFIG_PATH || CONFIG_FILE_NAME;
  return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(CENTER_DIR, raw);
}

/** 读旧配置文件；不存在或解析失败都不抛崩。 */
export function readConfigFile(env = process.env) {
  const configPath = configFilePath(env);
  if (!fs.existsSync(configPath)) {
    return { exists: false, values: {}, path: configPath };
  }
  try {
    const values = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      return { exists: true, values: {}, error: '配置文件顶层必须是 JSON 对象', path: configPath };
    }
    return { exists: true, values, path: configPath };
  } catch (err) {
    return {
      exists: true,
      values: {},
      error: err instanceof Error ? err.message : String(err),
      path: configPath,
    };
  }
}

/** 深度合并；overlay 优先。 */
function mergeConfig(base, overlay) {
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(overlay || {})) {
    if (value === undefined) continue;
    if (
      value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && out[key]
      && typeof out[key] === 'object'
      && !Array.isArray(out[key])
    ) {
      out[key] = { ...out[key], ...value };
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** 原子写旧配置文件（首次迁移前的兼容写入）。 */
export function writeConfigFile(values = {}, env = process.env) {
  const configPath = configFilePath(env);
  const merged = mergeConfig(mergeConfig(DEFAULT_CONFIG, readConfigFile(env).values), values);
  merged.version = 1;

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const tempPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  fs.renameSync(tempPath, configPath);
  return configPath;
}

/* ── 解析后的配置 ───────────────────────────────────────────────────── */

/** 解析配置：三个启动变量 + 数据库里的其余配置。 */
export function resolveConfig(env = process.env) {
  const settings = currentSettings();
  const port = normalizePort(startupEnv(env, 'PORT'));
  const host = startupEnv(env, 'HOST') || DEFAULT_CONFIG.host;
  const db = resolveDb(startupEnv(env, 'DB'), startupEnv(env, 'DB_TYPE'));

  const llm = {
    base_url: String(settings['llm.base_url'] ?? SETTING_DEFAULTS['llm.base_url']),
    api_key: String(settings['llm.api_key'] ?? SETTING_DEFAULTS['llm.api_key']),
    model: String(settings['llm.model'] ?? SETTING_DEFAULTS['llm.model']),
    timeout_ms: normalizeTimeout(settings['llm.timeout_ms']),
  };
  const security = {
    auth_mode: normalizeAuthMode(settings['security.auth_mode']),
    role_enforcement: normalizeRoleEnforcement(settings['security.role_enforcement']),
  };
  const webDist = String(settings['web_dist'] || '').trim() || DEFAULT_WEB_DIST;

  return {
    version: 1,
    initialized: true,
    port,
    host,
    db,
    llm,
    security,
    web_dist: path.resolve(webDist),
    config_path: configFilePath(env),
    config_exists: fs.existsSync(configFilePath(env)),
  };
}

/** 前端构建产物目录（运行期读，配置可在界面上改）。 */
export function webDist(env = process.env) {
  return resolveConfig(env).web_dist;
}

/* ── 模型配置 ───────────────────────────────────────────────────────── */

/** 界面上选中的模型，优先于 settings 里的默认模型。 */
let activeLlm = null;

export function setActiveLlmModel(model) {
  activeLlm = model ? { ...model } : null;
}

export function getActiveLlmModel() {
  return activeLlm ? { ...activeLlm } : null;
}

/** 读取模型配置：界面选中的模型 > 数据库配置。 */
export function llmConfig(env = process.env) {
  const base = resolveConfig(env).llm;
  if (activeLlm) {
    return {
      ...base,
      ...activeLlm,
      timeout_ms: normalizeTimeout(activeLlm.timeout_ms ?? base.timeout_ms),
    };
  }
  return { ...base };
}

/** AI 功能是否可用：base_url 与 api_key 同时非空才为真。 */
export function aiConfigured(env = process.env) {
  const { base_url: baseUrl, api_key: apiKey } = llmConfig(env);
  return Boolean(baseUrl && apiKey);
}

/* ── MCP 共享密钥 ───────────────────────────────────────────────────── */

/**
 * MCP 内部接口共享密钥：数据库里没有就生成一次并写回去。
 * 只用于本机 Center ↔ MCP 进程之间的内部接口，不对外暴露。
 */
export function mcpSecret(env = process.env) {
  const existing = String(currentSettings()['mcp.secret'] || '').trim();
  if (existing) return existing;
  const generated = randomBytes(24).toString('hex');
  try {
    settingsWriter?.('mcp.secret', generated);
  } catch {
    // 写库失败（只读盘 / 库未就绪）时至少本次进程可用
  }
  return generated;
}

/* ── 权限模式 ───────────────────────────────────────────────────────── */

/** 授权模式：optional（默认，无 token 走 legacy）/ required（写操作必须带 token）。 */
export const AUTH_MODES = ['optional', 'required'];

/** 角色强制：off（仅记录）/ on（要求项目角色匹配动作）。 */
export const ROLE_ENFORCEMENT_MODES = ['off', 'on'];

function normalizeAuthMode(value) {
  const raw = String(value || SETTING_DEFAULTS['security.auth_mode']).toLowerCase();
  return AUTH_MODES.includes(raw) ? raw : SETTING_DEFAULTS['security.auth_mode'];
}

function normalizeRoleEnforcement(value) {
  const raw = String(value || SETTING_DEFAULTS['security.role_enforcement']).toLowerCase();
  return ROLE_ENFORCEMENT_MODES.includes(raw) ? raw : SETTING_DEFAULTS['security.role_enforcement'];
}

/** 读取认证模式。 */
export function authMode(env = process.env) {
  return resolveConfig(env).security.auth_mode;
}

/** 读取角色强制开关。 */
export function roleEnforcement(env = process.env) {
  return resolveConfig(env).security.role_enforcement;
}

/* ── 兼容现有引用的快照（模块加载时求值）────────────────────────────── */

const resolved = resolveConfig();

/** 监听端口，默认 8787（SAP_CENTER_PORT）。 */
export const PORT = resolved.port;

/** 监听地址，默认 0.0.0.0（SAP_CENTER_HOST）。 */
export const HOST = resolved.host;

/** 数据库文件路径，默认 center/data/center.db（SAP_CENTER_DB）。 */
export const DB_PATH = resolved.db.path;

/** 配置对象；llm / security / web_dist 用 getter，读的是当前数据库配置。 */
export const config = {
  port: resolved.port,
  host: resolved.host,
  db_path: resolved.db.path,
  db: resolved.db,
  config_path: resolved.config_path,
  get initialized() {
    return resolveConfig().initialized;
  },
  get web_dist() {
    return webDist();
  },
  get llm() {
    return llmConfig();
  },
  get security() {
    return resolveConfig().security;
  },
};
