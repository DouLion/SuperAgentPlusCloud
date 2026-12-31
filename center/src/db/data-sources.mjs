// 项目数据源：AI 助手可调用的外部查询入口（只登记连接与白名单动作）。
//
// 安全边界：
// - 模型只能看到「动作名 + 参数说明」，看不到 base_url / token。
// - 查询由 Center 服务端发起，只允许白名单里的 endpoint path，不接受任意 URL。
// - 对外返回的连接信息一律脱敏（token 只写不读）。

import { appendEvent } from './events.mjs';
import { assertProjectExists } from './projects.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick, required } from './json.mjs';

export const DATA_SOURCE_KINDS = ['http', 'sqlite', 'mysql', 'sqlserver', 'dm'];
export const DATA_AUTH_MODES = ['none', 'bearer', 'header'];
export const DATA_METHODS = ['GET', 'POST'];

/** 数据库源需要的额外字段（只在内网内部接口里带出，普通列表不返回）。 */
function dbFields(row) {
  if (!['sqlite', 'mysql', 'sqlserver', 'dm'].includes(row.kind)) return {};
  const auth = decodeJson(row.auth_config, {});
  return {
    kind: row.kind,
    path: row.kind === 'sqlite' ? row.base_url : null,
    host: auth.host || null,
    port: auth.port || null,
    schema: auth.schema || null,
    user: auth.user || null,
    password: auth.password || null,
    command: auth.command || null,
    command_script: auth.command_script || null,
    enabled: Boolean(row.enabled),
  };
}

/** 脱敏后的数据源（给前端 / 给模型看）。 */
export function publicDataSource(row) {
  if (!row) return null;
  const auth = decodeJson(row.auth_config, {});
  const isDb = ['sqlite', 'mysql', 'dm'].includes(row.kind);
  return {
    source_id: row.source_id,
    project_id: row.project_id,
    name: row.name,
    kind: row.kind,
    base_url: isDb && row.kind === 'sqlite' ? row.base_url : row.base_url,
    auth_mode: row.auth_mode,
    auth_hint: auth?.header_name || (row.auth_mode === 'bearer' ? 'Authorization: Bearer ***' : ''),
    has_token: Boolean(auth?.token || auth?.header_value),
    description: row.description || '',
    enabled: Boolean(row.enabled),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function getDataSource(db, sourceId) {
  return db.prepare('SELECT * FROM project_data_sources WHERE source_id = ?').get(String(sourceId || '')) ?? null;
}

export function listDataSources(db, projectId) {
  const rows = db.prepare(
    `SELECT * FROM project_data_sources WHERE project_id = ?
     ORDER BY created_at ASC, source_id ASC`,
  ).all(String(projectId || ''));
  return rows.map(publicDataSource);
}

/**
 * 内部用：给 MCP 进程的数据库连接信息（含密码）。
 * 只经 `/ai/data/db-sources` + 共享密钥暴露，普通列表接口永远看不到。
 */
export function listDbSourcesForMcp(db, projectId) {
  const rows = projectId
    ? db.prepare(
      `SELECT * FROM project_data_sources
       WHERE project_id = ? AND kind IN ('sqlite','mysql','sqlserver','dm') AND enabled = 1
       ORDER BY created_at ASC`,
    ).all(String(projectId))
    : db.prepare(
      `SELECT * FROM project_data_sources
       WHERE kind IN ('sqlite','mysql','sqlserver','dm') AND enabled = 1
       ORDER BY project_id, created_at ASC`,
    ).all();
  return rows.map((row) => ({
    source_id: row.source_id,
    project_id: row.project_id,
    name: row.name,
    enabled: Boolean(row.enabled),
    ...dbFields(row),
  }));
}

/** 内部用：带鉴权配置（只在服务端执行查询时使用）。 */
export function getDataSourceSecrets(db, sourceId) {
  const row = getDataSource(db, sourceId);
  if (!row) return null;
  return { ...row, auth: decodeJson(row.auth_config, {}) };
}

function validateBaseUrl(url) {
  const value = String(url || '').trim();
  if (!/^https?:\/\/[^\s]+$/i.test(value)) {
    throw codedError('DATA_SOURCE_URL_INVALID', '数据源地址必须是 http(s):// 开头', 400);
  }
  return value.replace(/\/+$/, '');
}

export function createDataSource(db, input = {}) {
  const projectId = required(input, 'project_id', 'projectId');
  const name = required(input, 'name');
  const kind = pick(input, 'kind') ?? 'http';
  if (!DATA_SOURCE_KINDS.includes(kind)) throw codedError('DATA_SOURCE_KIND_INVALID', `非法的数据源类型：${kind}`, 400);
  const isDb = ['sqlite', 'mysql', 'sqlserver', 'dm'].includes(kind);
  const rawUrl = pick(input, 'base_url', 'baseUrl');
  const baseUrl = isDb ? String(rawUrl || '').trim() : validateBaseUrl(rawUrl);
  if (isDb && !baseUrl && !pick(input, 'path')) {
    throw codedError('DATA_SOURCE_URL_INVALID', '数据库源需要连接信息（SQLite 给 path，MySQL/达梦给 host）', 400);
  }
  const authMode = pick(input, 'auth_mode', 'authMode') ?? 'none';
  if (!DATA_AUTH_MODES.includes(authMode)) {
    throw codedError('DATA_SOURCE_AUTH_INVALID', `非法的鉴权方式：${authMode}`, 400);
  }
  assertProjectExists(db, projectId);
  const duplicated = db.prepare(
    'SELECT source_id FROM project_data_sources WHERE project_id = ? AND name = ?',
  ).get(projectId, name);
  if (duplicated) throw codedError('DATA_SOURCE_EXISTS', `该项目已有同名数据源：${name}`, 409);

  const sourceId = pick(input, 'source_id', 'sourceId') ?? newId('dsrc');
  const now = nowIso();
  const authConfig = {
    ...(decodeJson(pick(input, 'auth_config', 'authConfig'), {}) || {}),
    ...(pick(input, 'token') ? { token: String(pick(input, 'token')) } : {}),
    ...(pick(input, 'path') ? { path: String(pick(input, 'path')) } : {}),
    ...(pick(input, 'host') ? { host: String(pick(input, 'host')) } : {}),
    ...(pick(input, 'port') ? { port: Number(pick(input, 'port')) } : {}),
    ...(pick(input, 'schema') ? { schema: String(pick(input, 'schema')) } : {}),
    ...(pick(input, 'user') ? { user: String(pick(input, 'user')) } : {}),
    ...(pick(input, 'password') ? { password: String(pick(input, 'password')) } : {}),
    ...(pick(input, 'command') ? { command: String(pick(input, 'command')) } : {}),
    ...(pick(input, 'command_script') ? { command_script: String(pick(input, 'command_script')) } : {}),
  };
  const storedUrl = kind === 'sqlite' ? (baseUrl || String(pick(input, 'path') || '').trim()) : (baseUrl || kind);
  db.prepare(`INSERT INTO project_data_sources (
    source_id, project_id, name, kind, base_url, auth_mode, auth_config,
    description, enabled, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    sourceId, projectId, name, kind, storedUrl, authMode, encodeJson(authConfig),
    pick(input, 'description') ?? '', pick(input, 'enabled') === false ? 0 : 1,
    pick(input, 'created_by', 'createdBy') ?? null, now, now,
  );
  appendEvent(db, {
    project_id: projectId,
    object_type: 'project_data_source',
    object_id: sourceId,
    event_type: 'data_source.created',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: `${name} ${baseUrl}`,
    refs: [baseUrl],
  });
  return publicDataSource(getDataSource(db, sourceId));
}

export function updateDataSource(db, sourceId, patch = {}) {
  const row = getDataSource(db, sourceId);
  if (!row) throw codedError('DATA_SOURCE_NOT_FOUND', `数据源不存在：${sourceId}`, 404);
  const isDb = ['sqlite', 'mysql', 'sqlserver', 'dm'].includes(row.kind);
  const next = {
    name: pick(patch, 'name') ?? row.name,
    // 数据库源（尤其 sqlite）的 base_url 是路径/连接串，不是 http URL，不能过 validateBaseUrl
    base_url: patch.base_url || patch.baseUrl
      ? (isDb ? String(pick(patch, 'base_url', 'baseUrl')).trim() : validateBaseUrl(pick(patch, 'base_url', 'baseUrl')))
      : row.base_url,
    auth_mode: pick(patch, 'auth_mode', 'authMode') ?? row.auth_mode,
    description: pick(patch, 'description') ?? row.description,
    enabled: pick(patch, 'enabled') === undefined ? row.enabled : (pick(patch, 'enabled') ? 1 : 0),
  };
  if (!DATA_AUTH_MODES.includes(next.auth_mode)) {
    throw codedError('DATA_SOURCE_AUTH_INVALID', `非法的鉴权方式：${next.auth_mode}`, 400);
  }
  const auth = decodeJson(row.auth_config, {});
  if (pick(patch, 'token')) auth.token = String(pick(patch, 'token'));
  if (pick(patch, 'header_name', 'headerName')) auth.header_name = String(pick(patch, 'header_name', 'headerName'));
  if (pick(patch, 'header_value', 'headerValue')) auth.header_value = String(pick(patch, 'header_value', 'headerValue'));
  if (pick(patch, 'clear_token', 'clearToken') === true) delete auth.token;

  const now = nowIso();
  db.prepare(`UPDATE project_data_sources SET
    name = ?, base_url = ?, auth_mode = ?, auth_config = ?, description = ?, enabled = ?, updated_at = ?
    WHERE source_id = ?`).run(
    next.name, next.base_url, next.auth_mode, encodeJson(auth), next.description, next.enabled, now, sourceId,
  );
  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'project_data_source',
    object_id: sourceId,
    event_type: 'data_source.updated',
    actor: pick(patch, 'actor') ?? 'system',
    occurred_at: now,
    reason: pick(patch, 'reason') ?? '更新数据源配置',
    refs: [],
  });
  return publicDataSource(getDataSource(db, sourceId));
}

export function deleteDataSource(db, sourceId) {
  const row = getDataSource(db, sourceId);
  if (!row) throw codedError('DATA_SOURCE_NOT_FOUND', `数据源不存在：${sourceId}`, 404);
  db.prepare('DELETE FROM project_data_endpoints WHERE source_id = ?').run(sourceId);
  db.prepare('DELETE FROM project_data_sources WHERE source_id = ?').run(sourceId);
  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'project_data_source',
    object_id: sourceId,
    event_type: 'data_source.deleted',
    actor: 'system',
    occurred_at: nowIso(),
    reason: `删除数据源：${row.name}`,
    refs: [],
  });
  return { ok: true, source_id: sourceId };
}

// ---------------------------------------------------------------- 白名单动作

export function publicDataEndpoint(row) {
  if (!row) return null;
  return {
    endpoint_id: row.endpoint_id,
    source_id: row.source_id,
    project_id: row.project_id,
    name: row.name,
    method: row.method,
    path: row.path,
    summary: row.summary || '',
    param_schema: decodeJson(row.param_schema, {}),
    result_hint: row.result_hint || '',
    enabled: Boolean(row.enabled),
  };
}

export function getDataEndpoint(db, endpointId) {
  return db.prepare('SELECT * FROM project_data_endpoints WHERE endpoint_id = ?').get(String(endpointId || '')) ?? null;
}

export function findDataEndpointByName(db, projectId, name) {
  return db.prepare(
    'SELECT * FROM project_data_endpoints WHERE project_id = ? AND name = ?',
  ).get(String(projectId || ''), String(name || '')) ?? null;
}

export function listDataEndpoints(db, projectId, options = {}) {
  const onlyEnabled = options.enabled !== false;
  const rows = db.prepare(
    `SELECT * FROM project_data_endpoints WHERE project_id = ?${onlyEnabled ? ' AND enabled = 1' : ''}
     ORDER BY name ASC, endpoint_id ASC`,
  ).all(String(projectId || ''));
  return rows.map(publicDataEndpoint);
}

export function createDataEndpoint(db, input = {}) {
  const sourceId = required(input, 'source_id', 'sourceId');
  const source = getDataSource(db, sourceId);
  if (!source) throw codedError('DATA_SOURCE_NOT_FOUND', `数据源不存在：${sourceId}`, 404);
  const name = required(input, 'name');
  const method = String(pick(input, 'method') ?? 'GET').toUpperCase();
  if (!DATA_METHODS.includes(method)) throw codedError('DATA_ENDPOINT_METHOD_INVALID', `非法的方法：${method}`, 400);
  const path = String(pick(input, 'path') ?? '').trim();
  if (!path.startsWith('/')) throw codedError('DATA_ENDPOINT_PATH_INVALID', 'path 必须以 / 开头', 400);
  const duplicated = db.prepare(
    'SELECT endpoint_id FROM project_data_endpoints WHERE project_id = ? AND name = ?',
  ).get(source.project_id, name);
  if (duplicated) throw codedError('DATA_ENDPOINT_EXISTS', `该项目已有同名数据动作：${name}`, 409);

  const endpointId = pick(input, 'endpoint_id', 'endpointId') ?? newId('dep');
  db.prepare(`INSERT INTO project_data_endpoints (
    endpoint_id, source_id, project_id, name, method, path, summary, param_schema, result_hint, enabled, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    endpointId, sourceId, source.project_id, name, method, path,
    pick(input, 'summary') ?? '', encodeJson(pick(input, 'param_schema', 'paramSchema') ?? {}),
    pick(input, 'result_hint', 'resultHint') ?? '',
    pick(input, 'enabled') === false ? 0 : 1, nowIso(),
  );
  return publicDataEndpoint(getDataEndpoint(db, endpointId));
}

export function updateDataEndpoint(db, endpointId, patch = {}) {
  const row = getDataEndpoint(db, endpointId);
  if (!row) throw codedError('DATA_ENDPOINT_NOT_FOUND', `数据动作不存在：${endpointId}`, 404);
  const method = String(pick(patch, 'method') ?? row.method).toUpperCase();
  if (!DATA_METHODS.includes(method)) throw codedError('DATA_ENDPOINT_METHOD_INVALID', `非法的方法：${method}`, 400);
  const path = String(pick(patch, 'path') ?? row.path).trim();
  if (!path.startsWith('/')) throw codedError('DATA_ENDPOINT_PATH_INVALID', 'path 必须以 / 开头', 400);
  db.prepare(`UPDATE project_data_endpoints SET
    name = ?, method = ?, path = ?, summary = ?, param_schema = ?, result_hint = ?, enabled = ?
    WHERE endpoint_id = ?`).run(
    pick(patch, 'name') ?? row.name,
    method,
    path,
    pick(patch, 'summary') ?? row.summary,
    encodeJson(pick(patch, 'param_schema', 'paramSchema') ?? decodeJson(row.param_schema, {})),
    pick(patch, 'result_hint', 'resultHint') ?? row.result_hint,
    pick(patch, 'enabled') === undefined ? row.enabled : (pick(patch, 'enabled') ? 1 : 0),
    endpointId,
  );
  return publicDataEndpoint(getDataEndpoint(db, endpointId));
}

export function deleteDataEndpoint(db, endpointId) {
  const row = getDataEndpoint(db, endpointId);
  if (!row) throw codedError('DATA_ENDPOINT_NOT_FOUND', `数据动作不存在：${endpointId}`, 404);
  db.prepare('DELETE FROM project_data_endpoints WHERE endpoint_id = ?').run(endpointId);
  return { ok: true, endpoint_id: endpointId };
}
