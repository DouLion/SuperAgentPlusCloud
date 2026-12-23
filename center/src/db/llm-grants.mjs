// 模型授权：限制成员能用哪些模型（llm_models × actors 多对多）。
// 设计依据：负责人要求「限制成员能用哪些模型」，模型授权是权限边界，不是模型配置。
// 模型本身的配置（地址、密钥、当前使用哪一个）仍在 db/llm.mjs。
// 管理员（actors.is_admin = 1）不受授权限制，由 assertModelAllowed 统一放行。

import { codedError, newId, nowIso, pick } from './json.mjs';

/** 授权列表的固定查询：带成员姓名与模型名，供列表与单条读取共用。 */
const GRANT_SELECT = `SELECT
    g.grant_id, g.model_id, g.actor_id, g.granted_at, g.granted_by,
    a.display_name AS actor_name, a.username AS actor_username, a.is_admin AS actor_is_admin,
    m.name AS model_name, m.model AS model_key, m.provider AS model_provider, m.status AS model_status
  FROM llm_model_grants g
  JOIN actors a ON a.actor_id = g.actor_id
  JOIN llm_models m ON m.model_id = g.model_id`;

function parseGrant(row) {
  if (!row) return null;
  return {
    grant_id: row.grant_id,
    model_id: row.model_id,
    actor_id: row.actor_id,
    granted_at: row.granted_at,
    granted_by: row.granted_by ?? null,
    actor_name: row.actor_name ?? null,
    actor_username: row.actor_username ?? null,
    actor_is_admin: Boolean(row.actor_is_admin),
    model_name: row.model_name ?? null,
    model_key: row.model_key ?? null,
    model_provider: row.model_provider ?? null,
    model_status: row.model_status ?? null,
  };
}

/** 模型必须存在；否则授权会指向一个已删除的模型。 */
function requireModel(db, modelId) {
  const row = db.prepare('SELECT model_id, name FROM llm_models WHERE model_id = ?').get(modelId);
  if (!row) throw codedError('LLM_MODEL_NOT_FOUND', `模型不存在：${modelId}`, 404);
  return row;
}

/** 成员必须存在；授权是「给某个人开的口子」，不能给不存在的主体。 */
function requireActor(db, actorId) {
  const row = db.prepare(
    'SELECT actor_id, display_name, is_admin FROM actors WHERE actor_id = ?',
  ).get(actorId);
  if (!row) throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  return row;
}

function normalizePair(input) {
  const modelId = String(pick(input, 'model_id', 'modelId') ?? '').trim();
  const actorId = String(pick(input, 'actor_id', 'actorId') ?? '').trim();
  if (!modelId) throw codedError('GRANT_MODEL_REQUIRED', 'model_id 不能为空', 400);
  if (!actorId) throw codedError('GRANT_ACTOR_REQUIRED', 'actor_id 不能为空', 400);
  return { modelId, actorId };
}

/**
 * 授权：某个成员可以使用某个模型。幂等——已存在则原样返回，不重复写入、不覆盖授权时间。
 * @returns {object|null} 授权行（含成员姓名与模型名）
 */
export function grantModel(db, input = {}) {
  const { modelId, actorId } = normalizePair(input);
  requireModel(db, modelId);
  requireActor(db, actorId);

  const existing = db.prepare(
    'SELECT grant_id FROM llm_model_grants WHERE model_id = ? AND actor_id = ?',
  ).get(modelId, actorId);

  if (!existing) {
    db.prepare(`INSERT INTO llm_model_grants (
      grant_id, model_id, actor_id, granted_at, granted_by
    ) VALUES (?, ?, ?, ?, ?)`).run(
      newId('grt'), modelId, actorId, nowIso(), pick(input, 'granted_by', 'grantedBy') ?? null,
    );
  }

  return parseGrant(
    db.prepare(`${GRANT_SELECT} WHERE g.model_id = ? AND g.actor_id = ?`).get(modelId, actorId),
  );
}

/** 取消授权；本来就没有授权时返回 revoked: false，不报错。 */
export function revokeGrant(db, modelId, actorId) {
  const result = db.prepare(
    'DELETE FROM llm_model_grants WHERE model_id = ? AND actor_id = ?',
  ).run(modelId, actorId);
  return {
    revoked: result.changes === 1,
    model_id: modelId,
    actor_id: actorId,
  };
}

/** 授权列表，可按成员 / 模型过滤；每行带成员姓名与模型名。 */
export function listGrants(db, query = {}) {
  const actorId = pick(query, 'actor_id', 'actorId');
  const modelId = pick(query, 'model_id', 'modelId');
  const clauses = [];
  const params = [];
  if (actorId) {
    clauses.push('g.actor_id = ?');
    params.push(actorId);
  }
  if (modelId) {
    clauses.push('g.model_id = ?');
    params.push(modelId);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`${GRANT_SELECT} ${where} ORDER BY g.granted_at DESC, g.grant_id ASC`)
    .all(...params)
    .map(parseGrant);
}

/** 某个成员已被授权的 model_id 数组（不含管理员放行）。 */
export function listGrantedModelIds(db, actorId) {
  if (!actorId) return [];
  return db.prepare(
    'SELECT model_id FROM llm_model_grants WHERE actor_id = ? ORDER BY granted_at ASC, model_id ASC',
  ).all(actorId).map((row) => row.model_id);
}

/**
 * 断言某成员可以使用某模型：管理员一律放行；其余必须在授权内，
 * 否则抛 403 MODEL_NOT_GRANTED。
 * @returns {{allowed: true, via: 'admin'|'grant', grant: object|null}}
 */
export function assertModelAllowed(db, actorId, modelId) {
  const actor = requireActor(db, actorId);
  if (actor.is_admin) return { allowed: true, via: 'admin', grant: null };

  const grant = db.prepare(
    `${GRANT_SELECT} WHERE g.model_id = ? AND g.actor_id = ?`,
  ).get(modelId, actorId);
  if (!grant) {
    throw codedError('MODEL_NOT_GRANTED', '该成员没有这个模型的使用权限', 403);
  }
  return { allowed: true, via: 'grant', grant: parseGrant(grant) };
}