// 运行期配置表：除 SAP_CENTER_PORT / SAP_CENTER_HOST / SAP_CENTER_DB 之外的所有配置都在这里。
//
// 为什么放数据库：部署时不用再拷贝配置文件，换版本也不会因为配置项增删而麻烦；
// 有一个数据库就能跑，其余配置在界面上一点点补。
//
// 键名用点分（`llm.model`、`security.auth_mode`），值统一 JSON 编码，读取时按 DEFAULTS 归一。

import { codedError, decodeJson, encodeJson, nowIso } from './json.mjs';

/** 配置默认值：新增配置项先在这里登记，再决定要不要给界面。 */
export const SETTING_DEFAULTS = Object.freeze({
  // 模型接入
  'llm.base_url': '',
  'llm.api_key': '',
  'llm.model': 'deepseek-chat',
  'llm.timeout_ms': 30000,
  // 权限
  'security.auth_mode': 'optional',
  'security.role_enforcement': 'on',
  // MCP 内部接口共享密钥（首次读取时生成）
  'mcp.secret': '',
  // 凭据加密密钥（部署环境账号密码、向日葵/VPN 配置）。首次使用时自动生成，
  // 不在界面展示，只由 secrets.mjs 内部读写。
  'security.credential_key': '',
  // 前端构建产物目录（空 = 用 center/../web/dist）
  'web_dist': '',
});

/** 配置的展示名，给界面用；不在表里的键不展示。 */
export const SETTING_LABELS = Object.freeze({
  'llm.base_url': '模型服务地址',
  'llm.api_key': '模型 API Key',
  'llm.model': '默认模型',
  'llm.timeout_ms': '模型超时（毫秒）',
  'security.auth_mode': '登录鉴权',
  'security.role_enforcement': '角色校验',
  'mcp.secret': 'MCP 共享密钥',
  'web_dist': '前端产物目录',
});

/** 敏感字段：列表接口只回「已配置 / 未配置」，不回原文。 */
const SECRET_KEYS = new Set(['llm.api_key', 'mcp.secret', 'security.credential_key']);

/** 值归一：数字、布尔、字符串。 */
function normalizeValue(key, value) {
  const fallback = SETTING_DEFAULTS[key];
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof fallback === 'number') {
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
  }
  return String(value);
}

/** 读单个配置；没有就用默认值。 */
export function getSetting(db, key, fallback) {
  const row = db.prepare('SELECT value FROM settings WHERE setting_key = ?').get(String(key));
  if (!row) return fallback ?? SETTING_DEFAULTS[key];
  const parsed = decodeJson(row.value, null);
  return parsed === null || parsed === undefined ? (fallback ?? SETTING_DEFAULTS[key]) : parsed;
}

/** 写单个配置。 */
export function setSetting(db, key, value, actor = 'system') {
  if (!Object.hasOwn(SETTING_DEFAULTS, key)) {
    throw codedError('SETTING_UNKNOWN', `未知配置项：${key}`, 400);
  }
  const normalized = normalizeValue(key, value);
  const now = nowIso();
  db.prepare(`INSERT INTO settings (setting_key, value, updated_by, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(setting_key) DO UPDATE SET
                value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
    .run(key, encodeJson(normalized), actor, now);
  return { key, value: normalized };
}

/** 批量写；只接受已登记的键。 */
export function setSettings(db, values = {}, actor = 'system') {
  const updated = [];
  for (const [key, value] of Object.entries(values)) {
    if (!Object.hasOwn(SETTING_DEFAULTS, key)) continue;
    updated.push(setSetting(db, key, value, actor));
  }
  return updated;
}

/** 读全部配置（扁平对象，含默认值）。 */
export function readSettings(db) {
  const out = { ...SETTING_DEFAULTS };
  // 不用 AS key：key 是 MySQL 保留字，别名同样会被解析成关键字。
  const rows = db.prepare('SELECT setting_key, value FROM settings').all();
  for (const row of rows) {
    if (!Object.hasOwn(SETTING_DEFAULTS, row.setting_key)) continue;
    const parsed = decodeJson(row.value, null);
    if (parsed !== null && parsed !== undefined && parsed !== '') out[row.setting_key] = parsed;
  }
  return out;
}

/** 给界面的列表：敏感字段只给「已配置」，不给原文。 */
export function listSettingsForUi(db) {
  const values = readSettings(db);
  return Object.keys(SETTING_DEFAULTS).map((key) => {
    const value = values[key];
    if (SECRET_KEYS.has(key)) {
      return { key, label: SETTING_LABELS[key] || key, secret: true, configured: Boolean(value) };
    }
    return { key, label: SETTING_LABELS[key] || key, secret: false, value };
  });
}

/** 某个配置段（`llm` / `security` / `mcp`）。 */
export function readSection(db, section) {
  const values = readSettings(db);
  const prefix = `${section}.`;
  const out = {};
  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith(prefix)) out[key.slice(prefix.length)] = value;
  }
  return out;
}

/**
 * 首次启动时把旧的 config.json 迁进数据库。
 * 只在 settings 表还空着的时候做一次；迁移完配置就以数据库为准，不再读文件。
 */
export function importLegacyConfig(db, fileValues = {}, actor = 'system') {
  if (!fileValues || typeof fileValues !== 'object') return { imported: 0 };
  const existing = db.prepare('SELECT COUNT(*) AS n FROM settings').get();
  if (Number(existing?.n) > 0) return { imported: 0, skipped: 'settings 已有数据' };

  const flat = {};
  for (const [section, value] of Object.entries(fileValues)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    for (const [key, item] of Object.entries(value)) {
      flat[`${section}.${key}`] = item;
    }
  }
  const updated = setSettings(db, flat, actor);
  return { imported: updated.length, keys: updated.map((one) => one.key) };
}
