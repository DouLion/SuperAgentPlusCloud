// 运行期配置路由：除 SAP_CENTER_PORT / SAP_CENTER_HOST / SAP_CENTER_DB 之外的配置都在这里读写。
//
// 密钥类字段（llm.api_key / mcp.secret）列表只回「已配置」，不回原文；
// 写入时传空字符串表示清空，不传表示不改。

import { codedError } from '../../db/json.mjs';
import {
  SETTING_DEFAULTS,
  SETTING_LABELS,
  listSettingsForUi,
  readSettings,
  setSetting,
  setSettings,
} from '../../db/settings.mjs';

/** 允许通过接口改的键（启动变量不在这里，它们只从环境变量读）。 */
const WRITABLE = new Set(Object.keys(SETTING_DEFAULTS));

function actorOf(req) {
  const headers = req?.headers || {};
  return String(headers['x-actor-id'] || headers['x-sap-actor'] || 'ui').slice(0, 64);
}

export const ROUTES = [
  {
    // 配置清单（含默认值与「已配置」标记）
    method: 'GET',
    pattern: '/settings',
    handler: ({ db }) => ({
      settings: listSettingsForUi(db),
      startup: {
        note: '这三项只从环境变量读，改完要重启 Center',
        port: process.env.SAP_CENTER_PORT || process.env.CENTER_PORT || null,
        host: process.env.SAP_CENTER_HOST || process.env.CENTER_HOST || null,
        db: process.env.SAP_CENTER_DB || process.env.CENTER_DB || null,
      },
    }),
  },
  {
    // 批量更新：body 直接是 { "llm.model": "…", … } 或 { values: { … } }
    method: 'PATCH',
    pattern: '/settings',
    handler: ({ body, db, req }) => {
      const values = body?.values && typeof body.values === 'object' ? body.values : body;
      if (!values || typeof values !== 'object' || Array.isArray(values)) {
        throw codedError('SETTINGS_BODY_INVALID', '请求体必须是 { "配置键": 值 } 或 { values: { … } }', 400);
      }
      const unknown = Object.keys(values).filter((key) => !WRITABLE.has(key));
      if (unknown.length > 0) {
        throw codedError('SETTING_UNKNOWN', `未知配置项：${unknown.join('、')}`, 400);
      }
      const updated = setSettings(db, values, actorOf(req));
      return { updated, settings: listSettingsForUi(db) };
    },
  },
  {
    // 单项读取（密钥只给「已配置」）
    method: 'GET',
    pattern: '/settings/:key',
    handler: ({ params, db }) => {
      const key = String(params.key || '');
      if (!WRITABLE.has(key)) throw codedError('SETTING_UNKNOWN', `未知配置项：${key}`, 404);
      const values = readSettings(db);
      const item = listSettingsForUi(db).find((one) => one.key === key);
      return { ...item, value: item?.secret ? undefined : values[key] };
    },
  },
  {
    // 单项写入
    method: 'PATCH',
    pattern: '/settings/:key',
    handler: ({ params, body, db, req }) => {
      const key = String(params.key || '');
      if (!WRITABLE.has(key)) throw codedError('SETTING_UNKNOWN', `未知配置项：${key}`, 404);
      const value = body?.value !== undefined ? body.value : body;
      return { ...setSetting(db, key, value, actorOf(req)), label: SETTING_LABELS[key] || key };
    },
  },
];