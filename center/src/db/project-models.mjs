// 项目模型清单（docs/05_phase2b_规格.md §1.3）：回答「这个项目有哪些模型、它干什么、
// 输入输出是什么、谁调它、有什么约定」。
//
// 与 data_assets(kind='model') 的分工：data_assets 登记「模型数据文件在哪」，
// 这里登记「模型本身是什么」，两者用 repo_ref / doc_ref 互指。
// 与 llm_models 也无关：那是 AI 接入配置（llm_ 前缀），这里是水文业务模型（mdl_ 前缀）。

import { appendEvent } from './events.mjs';
import { getProject } from './projects.mjs';
import { PROJECT_MODEL_KINDS, PROJECT_MODEL_STATUSES } from './enums.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick } from './json.mjs';

/**
 * 调用方名字索引：{model_id → 当前 name}。
 * callers 存的是录入时的快照，读取时用本项目当前模型名覆盖，避免改名后清单里还是旧名字
 * （快照本身不改，便于追溯；见规格 §8 第 6 条）。
 */
export function callerNameIndex(db, projectId) {
  const rows = db
    .prepare('SELECT model_id, name FROM project_models WHERE project_id = ?')
    .all(projectId);
  return new Map(rows.map((row) => [row.model_id, row.name]));
}

function refreshCallers(callers, names) {
  if (!names || names.size === 0) return callers;
  return callers.map((one) => {
    if (!one || typeof one !== 'object' || Array.isArray(one)) return one;
    const current = one.model_id ? names.get(one.model_id) : undefined;
    return current ? { ...one, name: current } : one;
  });
}

/** 模型清单项（GET /project-models 的 items）：不含 inputs / outputs / conventions。 */
export function publicProjectModelSummary(row, db = null, callerNames = null) {
  if (!row) return null;
  // 不传索引时按项目现查一次，避免调用方忘了传而读到改名前的旧名字。
  const names = callerNames ?? (db ? callerNameIndex(db, row.project_id) : null);
  return {
    model_id: row.model_id,
    project_id: row.project_id,
    name: row.name,
    kind: row.kind,
    purpose: row.purpose,
    callers: refreshCallers(decodeJson(row.callers, []), names),
    doc_ref: row.doc_ref ?? null,
    repo_ref: row.repo_ref ?? null,
    status: row.status,
  };
}

/** 模型详情（GET /project-models/:id）：完整对象，含 inputs / outputs / callers / conventions。 */
export function publicProjectModel(row, db = null, callerNames = null) {
  if (!row) return null;
  return {
    ...publicProjectModelSummary(row, db, callerNames),
    inputs: decodeJson(row.inputs, []),
    outputs: decodeJson(row.outputs, []),
    conventions: row.conventions ?? null,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** 取必填字段；缺失时抛 400 INVALID_ARGUMENT（HTTP 层原样映射 code）。 */
function requireField(source, ...keys) {
  const value = pick(source, ...keys);
  if (value === undefined || String(value).trim() === '') {
    throw codedError('INVALID_ARGUMENT', `缺少必填字段：${keys[0]}`, 400);
  }
  return String(value).trim();
}

/** 项目必须存在：不存在抛 404 PROJECT_NOT_FOUND。 */
function requireProject(db, projectId) {
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
}

/** 端口列表 / 调用方列表必须是数组：存 TEXT(JSON)，不建参数 schema 树。 */
function requireArray(source, key) {
  const value = pick(source, key);
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw codedError('INVALID_ARGUMENT', `${key} 必须是数组`, 400);
  }
  return value;
}

export function getProjectModel(db, modelId, projectId = null) {
  const id = String(modelId || '');
  if (projectId) {
    return db
      .prepare('SELECT * FROM project_models WHERE model_id = ? AND project_id = ?')
      .get(id, String(projectId)) ?? null;
  }
  return db.prepare('SELECT * FROM project_models WHERE model_id = ?').get(id) ?? null;
}

/**
 * 列项目模型。
 *
 * @param {object} db
 * @param {object} [query]
 * @param {string} query.project_id 必填
 * @param {string} [query.kind] 模型类型
 * @param {string} [query.q] 关键词，匹配 name / purpose
 * @param {number} [query.limit] 上限；内部多取一条用于判截断
 * @returns {object[]} 原始行（含 limit+1 条以内的结果，由调用方 slice）
 */
export function listProjectModels(db, query = {}) {
  const projectId = requireField(query, 'project_id', 'projectId');
  requireProject(db, projectId);

  const clauses = ['project_id = ?'];
  const params = [projectId];

  const kind = pick(query, 'kind');
  if (kind) {
    if (!PROJECT_MODEL_KINDS.includes(kind)) {
      throw codedError('PROJECT_MODEL_KIND_INVALID', `非法的模型类型：${kind}`, 400);
    }
    clauses.push('kind = ?');
    params.push(kind);
  }

  const keyword = String(pick(query, 'q') ?? '').trim();
  if (keyword) {
    // 用户输入里的 LIKE 通配符按字面匹配，避免 `%` 把整库都搜出来。
    const like = `%${keyword.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    clauses.push("(name LIKE ? ESCAPE '\\' OR purpose LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }

  const limit = Number(pick(query, 'limit'));
  // 多取一条用于判断是否截断，避免额外发一次 COUNT。
  const fetch = Number.isInteger(limit) && limit > 0 ? limit + 1 : undefined;
  return db
    .prepare(
      `SELECT * FROM project_models
       WHERE ${clauses.join(' AND ')}
       ORDER BY name ASC, model_id ASC
       ${fetch ? 'LIMIT ?' : ''}`,
    )
    .all(...(fetch ? [...params, fetch] : params));
}

export function createProjectModel(db, input = {}) {
  const projectId = requireField(input, 'project_id', 'projectId');
  requireProject(db, projectId);
  const name = requireField(input, 'name');
  const purpose = requireField(input, 'purpose');

  const kind = pick(input, 'kind') ?? 'other';
  if (!PROJECT_MODEL_KINDS.includes(kind)) {
    throw codedError('PROJECT_MODEL_KIND_INVALID', `非法的模型类型：${kind}`, 400);
  }
  const inputs = requireArray(input, 'inputs');
  const outputs = requireArray(input, 'outputs');
  const callers = requireArray(input, 'callers');

  const modelId = pick(input, 'model_id', 'modelId') ?? newId('mdl');
  const createdBy = pick(input, 'created_by', 'createdBy') ?? null;
  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  db.prepare(`INSERT INTO project_models (
    model_id, project_id, name, kind, purpose, inputs, outputs, callers,
    conventions, doc_ref, repo_ref, status, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`).run(
    modelId, projectId, name, kind, purpose,
    encodeJson(inputs ?? []),
    encodeJson(outputs ?? []),
    encodeJson(callers ?? []),
    pick(input, 'conventions') ?? null,
    pick(input, 'doc_ref', 'docRef') ?? null,
    pick(input, 'repo_ref', 'repoRef') ?? null,
    createdBy, now, now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'project_models',
    object_id: modelId,
    event_type: 'project_models.created',
    actor: createdBy ?? 'system',
    occurred_at: now,
    reason: name,
    refs: [kind],
  });

  return publicProjectModel(getProjectModel(db, modelId), db, callerNameIndex(db, projectId));
}

export function updateProjectModel(db, modelId, patch = {}) {
  const row = getProjectModel(db, modelId);
  if (!row) throw codedError('MODEL_NOT_FOUND', `模型不存在：${modelId}`, 404);

  const fields = [];
  const params = [];
  const set = (column, value) => { fields.push(`${column} = ?`); params.push(value); };

  if (pick(patch, 'name') !== undefined) set('name', requireField(patch, 'name'));
  if (pick(patch, 'purpose') !== undefined) set('purpose', requireField(patch, 'purpose'));
  if (pick(patch, 'kind') !== undefined) {
    const kind = pick(patch, 'kind');
    if (!PROJECT_MODEL_KINDS.includes(kind)) {
      throw codedError('PROJECT_MODEL_KIND_INVALID', `非法的模型类型：${kind}`, 400);
    }
    set('kind', kind);
  }
  for (const key of ['inputs', 'outputs', 'callers']) {
    const value = requireArray(patch, key);
    if (value !== undefined) set(key, encodeJson(value));
  }
  if (pick(patch, 'conventions') !== undefined) set('conventions', pick(patch, 'conventions') ?? null);
  if (pick(patch, 'doc_ref', 'docRef') !== undefined) set('doc_ref', pick(patch, 'doc_ref', 'docRef') ?? null);
  if (pick(patch, 'repo_ref', 'repoRef') !== undefined) set('repo_ref', pick(patch, 'repo_ref', 'repoRef') ?? null);

  let retired = false;
  if (pick(patch, 'status') !== undefined) {
    const status = pick(patch, 'status');
    if (!PROJECT_MODEL_STATUSES.includes(status)) {
      throw codedError('PROJECT_MODEL_STATUS_INVALID', `非法的模型状态：${status}`, 400);
    }
    set('status', status);
    retired = status === 'retired' && row.status !== 'retired';
  }

  if (fields.length === 0) {
    return publicProjectModel(row, db, callerNameIndex(db, row.project_id));
  }

  const now = nowIso();
  set('updated_at', now);
  params.push(modelId);
  db.prepare(`UPDATE project_models SET ${fields.join(', ')} WHERE model_id = ?`).run(...params);

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'project_models',
    object_id: modelId,
    event_type: retired ? 'project_models.retired' : 'project_models.updated',
    actor: pick(patch, 'actor') ?? 'system',
    occurred_at: now,
    reason: retired ? `模型退役：${row.name}` : `更新模型：${pick(patch, 'name') ?? row.name}`,
    refs: [],
  });

  return publicProjectModel(getProjectModel(db, modelId), db, callerNameIndex(db, row.project_id));
}
