// Center 主干条目存储（T7 归置）。

import { appendEvent } from './events.mjs';
import {
  TRUNK_ITEM_GRANULARITIES,
  TRUNK_ITEM_KINDS,
  TRUNK_ITEM_SCOPES,
  TRUNK_ITEM_STATUSES,
} from './enums.mjs';
import {
  camel,
  codedError,
  decodeJson,
  encodeJson,
  jsonField,
  newId,
  notFound,
  nowIso,
  pick,
  required,
} from './json.mjs';

const INSERT_TRUNK_ITEM = `INSERT INTO trunk_items (
  item_id, project_id, kind, statement, rationale, status, valid_from, valid_until,
  relations, source_refs, created_at, created_by, confirmed_at, confirmed_by,
  superseded_by, scope, topic, granularity
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function parseTrunkItem(row) {
  if (!row) return null;
  return {
    ...row,
    relations: decodeJson(row.relations, []),
    source_refs: decodeJson(row.source_refs, []),
  };
}

/**
 * 新建主干条目。item_id 缺省自动生成 `item_` 前缀 ID。
 * @returns {object} 已解析 JSON 字段的完整行
 */
export function createTrunkItem(db, input = {}) {
  const itemId = pick(input, 'item_id', 'itemId') ?? newId('item');
  const projectId = required(input, 'project_id', 'projectId');
  const kind = required(input, 'kind');
  const statement = required(input, 'statement');
  const status = pick(input, 'status') ?? 'proposed';

  if (!TRUNK_ITEM_KINDS.includes(kind)) {
    throw new Error(`非法的主干条目类型：${kind}`);
  }
  if (!TRUNK_ITEM_STATUSES.includes(status)) {
    throw new Error(`非法的主干条目状态：${status}`);
  }
  const scope = pick(input, 'scope') ?? 'project';
  if (!TRUNK_ITEM_SCOPES.includes(scope)) {
    throw new Error(`非法的记忆范围：${scope}（可选 ${TRUNK_ITEM_SCOPES.join(' / ')}）`);
  }
  const granularity = pick(input, 'granularity') ?? 'topic';
  if (!TRUNK_ITEM_GRANULARITIES.includes(granularity)) {
    throw new Error(`非法的记忆粒度：${granularity}（可选 ${TRUNK_ITEM_GRANULARITIES.join(' / ')}）`);
  }

  db.prepare(INSERT_TRUNK_ITEM).run(
    itemId,
    projectId,
    kind,
    statement,
    pick(input, 'rationale'),
    status,
    pick(input, 'valid_from', 'validFrom'),
    pick(input, 'valid_until', 'validUntil'),
    jsonField(input, 'relations'),
    jsonField(input, 'source_refs'),
    pick(input, 'created_at', 'createdAt') ?? nowIso(),
    pick(input, 'created_by', 'createdBy'),
    pick(input, 'confirmed_at', 'confirmedAt'),
    pick(input, 'confirmed_by', 'confirmedBy'),
    pick(input, 'superseded_by', 'supersededBy'),
    scope,
    pick(input, 'topic') ?? null,
    granularity,
  );
  return getTrunkItem(db, itemId);
}

/** 按 ID 查询主干条目；不存在返回 null。 */
export function getTrunkItem(db, itemId) {
  const row = db
    .prepare('SELECT * FROM trunk_items WHERE item_id = ?')
    .get(itemId);
  return parseTrunkItem(row);
}

/**
 * 删除主干条目：只允许删「待确认」的。
 * 已生效的条目不能删，只能走退役（保留历史与事件）。
 */
export function deleteTrunkItem(db, itemId) {
  const item = getTrunkItem(db, itemId);
  if (!item) throw codedError('TRUNK_ITEM_NOT_FOUND', `主干条目不存在：${itemId}`, 404);
  if (item.status !== 'proposed') {
    throw codedError('TRUNK_ITEM_NOT_PROPOSED', '只有待确认的条目可以删除；已生效的请走退役', 409);
  }
  db.prepare('DELETE FROM trunk_items WHERE item_id = ?').run(itemId);
  appendEvent(db, {
    project_id: item.project_id,
    object_type: 'trunk_item',
    object_id: itemId,
    event_type: 'trunk_item.deleted',
    actor: item.created_by ?? null,
    reason: '删除待确认条目',
    refs: [],
  });
  return { item_id: itemId, deleted: true };
}

/**
 * 列出主干条目，可按 project_id / status / kind 过滤。
 * @param {object} [query]
 */
export function listTrunkItems(db, query = {}) {
  const clauses = [];
  const params = [];

  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const status = pick(query, 'status');
  if (status) {
    clauses.push('status = ?');
    params.push(status);
  }
  // kind 支持多值（逗号分隔）：目标域与共识域按类型分组取数。
  const kind = pick(query, 'kind');
  if (kind) {
    const kinds = String(kind)
      .split(',')
      .map((one) => one.trim())
      .filter(Boolean);
    const invalid = kinds.filter((one) => !TRUNK_ITEM_KINDS.includes(one));
    if (invalid.length > 0) {
      throw codedError('TRUNK_ITEM_KIND_INVALID', `非法的主干条目类型：${invalid.join(',')}`, 400);
    }
    if (kinds.length > 0) {
      clauses.push(`kind IN (${kinds.map(() => '?').join(', ')})`);
      params.push(...kinds);
    }
  }
  // 范围过滤：项目内 / 团队 / 行业。支持多值（逗号分隔），不传表示全部。
  const scope = pick(query, 'scope');
  if (scope) {
    const scopes = String(scope)
      .split(',')
      .map((one) => one.trim())
      .filter(Boolean);
    const invalid = scopes.filter((one) => !TRUNK_ITEM_SCOPES.includes(one));
    if (invalid.length > 0) {
      throw codedError('TRUNK_ITEM_SCOPE_INVALID', `非法的记忆范围：${invalid.join(',')}`, 400);
    }
    if (scopes.length > 0) {
      clauses.push(`scope IN (${scopes.map(() => '?').join(', ')})`);
      params.push(...scopes);
    }
  }
  // 主题过滤：同一主题（如「雨水情库」）下的条目归成一组。
  const topic = pick(query, 'topic');
  if (topic) {
    clauses.push('topic = ?');
    params.push(String(topic));
  }
  // 粒度过滤：只取主题级 / 单表结构 / 经验 / 规则。
  const granularity = pick(query, 'granularity');
  if (granularity) {
    const levels = String(granularity)
      .split(',')
      .map((one) => one.trim())
      .filter(Boolean);
    const invalid = levels.filter((one) => !TRUNK_ITEM_GRANULARITIES.includes(one));
    if (invalid.length > 0) {
      throw codedError('TRUNK_ITEM_GRANULARITY_INVALID', `非法的记忆粒度：${invalid.join(',')}`, 400);
    }
    if (levels.length > 0) {
      clauses.push(`granularity IN (${levels.map(() => '?').join(', ')})`);
      params.push(...levels);
    }
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      // 范围权重：项目内（project）> 平台侧（platform）> 团队（team）> 行业（industry）。
      // 与 enums.mjs 的 TRUNK_ITEM_SCOPE_WEIGHT 保持一致。
      `SELECT * FROM trunk_items ${where}
       ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'platform' THEN 1
                           WHEN 'team' THEN 2 ELSE 3 END,
                created_at ASC, item_id ASC`,
    )
    .all(...params);
  return rows.map(parseTrunkItem);
}

/**
 * 领域知识检索（供 `GET /domain-knowledge` 与 MCP `sap_domain_knowledge` 用）。
 *
 * 与 listTrunkItems 的区别：固定只取 active，额外支持 statement / rationale 的
 * 关键词匹配，并且只挑领域知识需要的字段。listTrunkItems 没有 q 参数，
 * 若复用就得全量拉回项目条目再在内存里过滤，项目大了会白读。
 *
 * @param {object} [query]
 * @param {string} query.project_id 必填，项目 ID
 * @param {string} [query.kind] 逗号分隔的 kind 多值
 * @param {string} [query.q] 关键词，匹配 statement / rationale
 * @param {number} [query.limit] 返回条数上限
 */
export function listDomainKnowledge(db, query = {}) {
  const projectId = required(query, 'project_id', 'projectId');
  const clauses = ['project_id = ?', "status = 'active'"];
  const params = [projectId];

  const kind = pick(query, 'kind');
  if (kind) {
    const kinds = String(kind)
      .split(',')
      .map((one) => one.trim())
      .filter(Boolean);
    const invalid = kinds.filter((one) => !TRUNK_ITEM_KINDS.includes(one));
    if (invalid.length > 0) {
      throw codedError('TRUNK_ITEM_KIND_INVALID', `非法的主干条目类型：${invalid.join(',')}`, 400);
    }
    if (kinds.length > 0) {
      clauses.push(`kind IN (${kinds.map(() => '?').join(', ')})`);
      params.push(...kinds);
    }
  }

  const keyword = pick(query, 'q');
  if (keyword) {
    // 用户输入里的 LIKE 通配符按字面匹配，避免 `%` 把整库都搜出来。
    const like = `%${String(keyword).trim().replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    clauses.push("(statement LIKE ? ESCAPE '\\' OR rationale LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }

  const where = `WHERE ${clauses.join(' AND ')}`;
  const limit = pick(query, 'limit');
  // 多取一条用于判断是否截断，避免额外发一次 COUNT。
  const fetch = Number.isInteger(limit) && limit > 0 ? limit + 1 : undefined;
  const rows = db
    .prepare(
      `SELECT item_id, kind, statement, rationale, status, scope FROM trunk_items ${where}
       ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'platform' THEN 1
                            WHEN 'team' THEN 2 ELSE 3 END,
                created_at ASC, item_id ASC
       ${fetch ? 'LIMIT ?' : ''}`,
    )
    .all(...(fetch ? [...params, fetch] : params));
  return rows.map(parseTrunkItem);
}

const TRUNK_SCALAR_PATCH = {
  statement: 'statement',
  rationale: 'rationale',
  scope: 'scope',
  topic: 'topic',
  granularity: 'granularity',
  valid_from: 'valid_from',
  valid_until: 'valid_until',
  confirmed_at: 'confirmed_at',
  confirmed_by: 'confirmed_by',
  superseded_by: 'superseded_by',
};

const TRUNK_JSON_PATCH = {
  relations: 'relations',
  source_refs: 'source_refs',
};

/**
 * 更新主干条目状态，可附带更新确认信息、生效时间或被替代条目。
 * @param {object} [patch] 允许的附加字段
 * @returns {object|null} 更新后的完整行
 */
export function updateTrunkItemStatus(db, itemId, status, patch = {}) {
  if (!TRUNK_ITEM_STATUSES.includes(status)) {
    throw new Error(`非法的主干条目状态：${status}`);
  }
  const existing = getTrunkItem(db, itemId);
  if (!existing) throw new Error(`主干条目不存在：${itemId}`);

  const assignments = ['status = ?'];
  const params = [status];

  for (const [key, column] of Object.entries(TRUNK_SCALAR_PATCH)) {
    if (patch[key] !== undefined || patch[camel(key)] !== undefined) {
      assignments.push(`${column} = ?`);
      params.push(pick(patch, key, camel(key)));
    }
  }
  for (const [key, column] of Object.entries(TRUNK_JSON_PATCH)) {
    if (patch[key] !== undefined || patch[camel(key)] !== undefined) {
      assignments.push(`${column} = ?`);
      params.push(encodeJson(pick(patch, key, camel(key))));
    }
  }

  params.push(itemId);
  db.prepare(
    `UPDATE trunk_items SET ${assignments.join(', ')} WHERE item_id = ?`,
  ).run(...params);
  return getTrunkItem(db, itemId);
}

/**
 * 确认主干条目：仅 proposed 可确认 → active。
 * confirmed_by 必填；valid_from 可空（缺省保留原值）。写事件 trunk_item.confirmed。
 * 非 proposed 状态抛 code=INVALID_TRANSITION（409）。
 * @returns {object} 更新后的完整行
 */
export function confirmTrunkItem(db, itemId, patch = {}) {
  const item = getTrunkItem(db, itemId);
  if (!item) throw notFound(`主干条目不存在：${itemId}`);
  if (item.status !== 'proposed') {
    throw codedError('INVALID_TRANSITION', `主干条目当前状态不可确认：${item.status}`);
  }

  const confirmedBy = required(patch, 'confirmed_by', 'confirmedBy');
  const now = pick(patch, 'confirmed_at', 'confirmedAt') ?? nowIso();
  const validFrom = pick(patch, 'valid_from', 'validFrom') ?? item.valid_from ?? null;

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE trunk_items
       SET status = 'active', confirmed_at = ?, confirmed_by = ?, valid_from = ?
       WHERE item_id = ?`,
    ).run(now, confirmedBy, validFrom, itemId);

    appendEvent(db, {
      project_id: item.project_id,
      object_type: 'trunk_item',
      object_id: itemId,
      event_type: 'trunk_item.confirmed',
      actor: confirmedBy,
      occurred_at: now,
      reason: validFrom
        ? `主干条目已确认生效，生效时间：${validFrom}`
        : '主干条目已确认生效',
      refs: [itemId],
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getTrunkItem(db, itemId);
}

/**
 * 退役主干条目：仅 active 可退役 → retired（停止生效，保留历史）。
 * confirmed_by 必填，作为退役操作人写入事件 trunk_item.retired；
 * 不覆盖原有的 confirmed_at / confirmed_by，避免抹掉首次确认痕迹。
 * 非 active 状态抛 code=INVALID_TRANSITION（409）。
 * @returns {object} 更新后的完整行
 */
export function retireTrunkItem(db, itemId, patch = {}) {
  const item = getTrunkItem(db, itemId);
  if (!item) throw notFound(`主干条目不存在：${itemId}`);
  if (item.status !== 'active') {
    throw codedError('INVALID_TRANSITION', `主干条目当前状态不可退役：${item.status}`);
  }

  const confirmedBy = required(patch, 'confirmed_by', 'confirmedBy');
  const now = pick(patch, 'confirmed_at', 'confirmedAt') ?? nowIso();

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE trunk_items SET status = 'retired' WHERE item_id = ?`,
    ).run(itemId);

    appendEvent(db, {
      project_id: item.project_id,
      object_type: 'trunk_item',
      object_id: itemId,
      event_type: 'trunk_item.retired',
      actor: confirmedBy,
      occurred_at: now,
      reason: '主干条目已退役，停止生效并保留历史',
      refs: [itemId],
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getTrunkItem(db, itemId);
}
