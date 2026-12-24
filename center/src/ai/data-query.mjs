// AI 数据查询执行器：按项目白名单里的「数据动作」向外部服务发只读/受控请求。
//
// 模型只能给 endpoint 名称 + 参数；URL、方法、鉴权都由 Center 决定。
// 结果统一脱敏 + 截断，避免把 token 或整库数据灌进上下文。

import { codedError } from '../db/json.mjs';
import {
  findDataEndpointByName,
  getDataSourceSecrets,
  listDataEndpoints,
} from '../db/data-sources.mjs';

const DEFAULT_TIMEOUT_MS = 25000;
const MAX_RESULT_CHARS = 12000;
const MAX_ITEMS = 40;
const SENSITIVE_KEY = /(token|secret|password|passwd|api_?key|credential|authorization|session)/i;

/** 递归剔除敏感字段；同时把数组截到 MAX_ITEMS。 */
export function redact(value, depth = 0) {
  if (depth > 6) return '…';
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((item) => redact(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(key)) {
        out[key] = '***';
        continue;
      }
      out[key] = redact(item, depth + 1);
    }
    return out;
  }
  return value;
}

export function truncateResult(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (text === undefined) return { data: value, truncated: false, chars: 0 };
  if (text.length <= MAX_RESULT_CHARS) return { data: value, truncated: false, chars: text.length };
  return {
    data: `${text.slice(0, MAX_RESULT_CHARS)}…（已截断，原长 ${text.length} 字符）`,
    truncated: true,
    chars: text.length,
  };
}

function buildUrl(baseUrl, path, params, method) {
  const used = new Set();
  let resolved = path;
  // 路径占位符：/api/skby/calc_unit/{unitcd}/flood-events
  resolved = resolved.replace(/\{([A-Za-z0-9_]+)\}/g, (match, key) => {
    const value = params?.[key] ?? params?.[key.toLowerCase()];
    if (value === undefined || value === null || value === '') {
      throw codedError('DATA_PARAM_REQUIRED', `缺少路径参数：${key}`, 400);
    }
    used.add(key);
    return encodeURIComponent(String(value));
  });

  const query = [];
  if (method === 'GET') {
    for (const [key, value] of Object.entries(params || {})) {
      if (used.has(key) || value === undefined || value === null || value === '') continue;
      if (Array.isArray(value)) {
        for (const one of value) query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(one))}`);
      } else {
        query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
      }
    }
  }
  const url = `${baseUrl}${resolved}${query.length ? `?${query.join('&')}` : ''}`;
  return { url, used };
}

function buildHeaders(source) {
  const headers = { accept: 'application/json' };
  if (source.auth_mode === 'bearer' && source.auth?.token) {
    headers.authorization = `Bearer ${source.auth.token}`;
  } else if (source.auth_mode === 'header' && source.auth?.header_name) {
    headers[source.auth.header_name] = source.auth.header_value || source.auth.token || '';
  }
  return headers;
}

/** 把「这个项目能查什么」描述给模型。 */
export function describeDataEndpoints(db, projectId) {
  const endpoints = listDataEndpoints(db, projectId);
  const sources = new Map(
    db.prepare('SELECT source_id, name, description FROM project_data_sources WHERE project_id = ? AND enabled = 1')
      .all(String(projectId || ''))
      .map((row) => [row.source_id, row]),
  );
  return endpoints
    .filter((endpoint) => sources.has(endpoint.source_id))
    .map((endpoint) => ({
      name: endpoint.name,
      method: endpoint.method,
      summary: endpoint.summary,
      source: sources.get(endpoint.source_id)?.name || endpoint.source_id,
      source_note: sources.get(endpoint.source_id)?.description || '',
      path: endpoint.path,
      param_schema: endpoint.param_schema,
      result_hint: endpoint.result_hint,
    }));
}

/**
 * 执行一次数据查询。
 * @returns {Promise<{ok: true, endpoint: string, source: string, status: number, data: any, truncated: boolean, duration_ms: number} | {ok: false, error: string, code?: string}>}
 */
export async function executeDataQuery(db, projectId, endpointName, params = {}) {
  const endpoint = findDataEndpointByName(db, projectId, endpointName);
  if (!endpoint || !endpoint.enabled) {
    return {
      ok: false,
      code: 'DATA_ENDPOINT_NOT_FOUND',
      error: `这个项目没有名为「${endpointName}」的数据动作（先用 data_endpoints 看可用列表）`,
    };
  }
  const source = getDataSourceSecrets(db, endpoint.source_id);
  if (!source || !source.enabled) {
    return { ok: false, code: 'DATA_SOURCE_DISABLED', error: `数据源「${endpoint.name}」已停用，请在项目数据源里启用` };
  }

  let url;
  try {
    ({ url } = buildUrl(source.base_url, endpoint.path, params, endpoint.method));
  } catch (error) {
    return { ok: false, code: error.code || 'DATA_PARAM_REQUIRED', error: error.message };
  }

  const headers = buildHeaders(source);
  const body = endpoint.method === 'POST' ? JSON.stringify(params || {}) : undefined;
  if (body) headers['content-type'] = 'application/json';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  const started = Date.now();
  let response;
  try {
    response = await globalThis.fetch(url, {
      method: endpoint.method,
      headers,
      body,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error?.name === 'AbortError') {
      return { ok: false, code: 'DATA_TIMEOUT', error: `数据源响应超时（${DEFAULT_TIMEOUT_MS}ms）` };
    }
    return { ok: false, code: 'DATA_UNREACHABLE', error: `连不上数据源：${error.message}` };
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => '');
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!response.ok) {
    const detail = typeof parsed === 'object' && parsed
      ? (parsed.detail || parsed.message || parsed.error || '')
      : String(parsed || '').slice(0, 300);
    return {
      ok: false,
      code: response.status === 401 ? 'DATA_UNAUTHORIZED' : 'DATA_UPSTREAM_ERROR',
      error: `数据源返回 ${response.status}${detail ? `：${detail}` : ''}${response.status === 401 ? '（数据源需要登录 token，请在项目数据源里配置）' : ''}`,
      status: response.status,
    };
  }

  const { data, truncated } = truncateResult(redact(parsed));
  return {
    ok: true,
    endpoint: endpoint.name,
    source: source.name,
    status: response.status,
    data,
    truncated,
    duration_ms: Date.now() - started,
  };
}