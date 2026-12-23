// 成员内网 IP 白名单与中转站调用日志。
// 目标：记录成员固定 IP、发现异常来源、统计模型调用消耗。
// 只读写 actor_ips / llm_usage_logs 两张表；llm_model_grants 由模型授权模块维护。

import { codedError, newId, nowIso, pick } from './json.mjs';

/** 每个成员最多登记的固定 IP 数（内网环境，一人 1-2 个出口地址）。 */
export const MAX_IPS_PER_ACTOR = 2;

/** 自动登记时的备注文案。 */
export const AUTO_LABEL = '自动登记';

const IP_SELECT = `
  SELECT a.ip_id, a.actor_id, a.ip, a.label, a.created_at,
         s.display_name, s.org
  FROM actor_ips a
  LEFT JOIN actors s ON s.actor_id = a.actor_id
`;

/** IP 去空白；空值归一为空字符串。 */
function normalizeIp(value) {
  // 兼容 x-forwarded-for 的多段值（逗号/空格分隔）与数组入参，只取第一个真实来源
  const raw = Array.isArray(value) ? value[0] : value;
  const text = String(raw ?? '').trim();
  if (!text) return '';
  const first = text.split(/[\s,]+/).filter(Boolean)[0] ?? '';
  return first.replace(/^::ffff:/, '');
}

/** 成员已登记的 IP 条数。 */
function countIps(db, actorId) {
  return Number(db.prepare('SELECT COUNT(*) AS n FROM actor_ips WHERE actor_id = ?').get(actorId).n);
}

/** 取成员某条 IP 登记记录（含成员姓名与组织）。 */
function findIp(db, actorId, ip) {
  return db.prepare(`${IP_SELECT} WHERE a.actor_id = ? AND a.ip = ?`).get(actorId, ip) ?? null;
}

/** 成员基本信息；不存在返回 null。 */
function findActor(db, actorId) {
  return db.prepare('SELECT actor_id, display_name, org FROM actors WHERE actor_id = ?').get(actorId) ?? null;
}

/**
 * IP 白名单列表。
 * @param {object} db
 * @param {{actor_id?: string}} [filter] 省略时返回全部登记记录
 * @returns {object[]} 每行含 ip_id / actor_id / ip / label / created_at / display_name / org
 */
export function listIps(db, filter = {}) {
  const actorId = pick(filter, 'actor_id', 'actorId');
  if (actorId) {
    return db.prepare(`${IP_SELECT} WHERE a.actor_id = ? ORDER BY a.created_at ASC, a.ip ASC`).all(actorId);
  }
  return db.prepare(`${IP_SELECT} ORDER BY a.created_at DESC, a.ip ASC`).all();
}

/**
 * 登记成员固定 IP。幂等：同一成员同一 IP 重复登记返回原记录（created=false）。
 * @param {object} db
 * @param {{actor_id: string, ip: string, label?: string, added_by?: string}} input
 *   added_by 预留为审计字段，当前表无对应列，仅接受不落库。
 * @returns {object} 登记记录 + created 标记
 * @throws {Error} ACTOR_IP_ACTOR_REQUIRED / ACTOR_IP_REQUIRED / ACTOR_NOT_FOUND / ACTOR_IP_LIMIT
 */
export function addIp(db, input = {}) {
  const actorId = pick(input, 'actor_id', 'actorId');
  const ip = normalizeIp(pick(input, 'ip'));
  if (!actorId) throw codedError('ACTOR_IP_ACTOR_REQUIRED', '缺少成员：请先选择要登记 IP 的成员', 400);
  if (!ip) throw codedError('ACTOR_IP_REQUIRED', '缺少 IP：请填写要登记的固定 IP', 400);

  const actor = findActor(db, actorId);
  if (!actor) throw codedError('ACTOR_NOT_FOUND', `成员不存在：${actorId}`, 404);

  // 幂等优先于限额：已在白名单里的 IP 重复登记不算新增。
  const existing = findIp(db, actorId, ip);
  if (existing) return { ...existing, created: false };

  if (countIps(db, actorId) >= MAX_IPS_PER_ACTOR) {
    throw codedError('ACTOR_IP_LIMIT', `每个成员最多登记 ${MAX_IPS_PER_ACTOR} 个固定 IP`, 409);
  }

  const ipId = newId('ip');
  const createdAt = nowIso();
  const label = String(pick(input, 'label') ?? '').trim() || null;
  db.prepare('INSERT INTO actor_ips (ip_id, actor_id, ip, label, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(ipId, actorId, ip, label, createdAt);

  return {
    ip_id: ipId,
    actor_id: actorId,
    ip,
    label,
    created_at: createdAt,
    display_name: actor.display_name,
    org: actor.org,
    created: true,
  };
}

/**
 * 删除一条 IP 登记。
 * @throws {Error} ACTOR_IP_NOT_FOUND
 */
export function removeIp(db, ipId) {
  const row = db.prepare('SELECT ip_id, actor_id, ip, label FROM actor_ips WHERE ip_id = ?').get(ipId);
  if (!row) throw codedError('ACTOR_IP_NOT_FOUND', '这条 IP 登记不存在或已被删除', 404);
  db.prepare('DELETE FROM actor_ips WHERE ip_id = ?').run(ipId);
  return { removed: true, ...row };
}

/**
 * 写一条模型调用日志。
 * @param {object} db
 * @param {{actor_id?: string, model_id?: string, model?: string, ip?: string,
 *   prompt_tokens?: number, completion_tokens?: number, latency_ms?: number,
 *   status?: string, created_at?: string}} entry
 * @returns {object} 落库后的日志行
 */
export function recordUsage(db, entry = {}) {
  const logId = newId('log');
  const row = {
    log_id: logId,
    actor_id: pick(entry, 'actor_id', 'actorId') ?? null,
    model_id: pick(entry, 'model_id', 'modelId') ?? null,
    model: pick(entry, 'model') ?? null,
    ip: normalizeIp(pick(entry, 'ip')) || null,
    prompt_tokens: Number(pick(entry, 'prompt_tokens', 'promptTokens') ?? 0) || 0,
    completion_tokens: Number(pick(entry, 'completion_tokens', 'completionTokens') ?? 0) || 0,
    latency_ms: pick(entry, 'latency_ms', 'latencyMs') === undefined
      ? null
      : Number(pick(entry, 'latency_ms', 'latencyMs')),
    status: String(pick(entry, 'status') ?? 'ok'),
    created_at: pick(entry, 'created_at', 'createdAt') ?? nowIso(),
  };
  db.prepare(`
    INSERT INTO llm_usage_logs
      (log_id, actor_id, model_id, model, ip, prompt_tokens, completion_tokens, latency_ms, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row.log_id, row.actor_id, row.model_id, row.model, row.ip,
    row.prompt_tokens, row.completion_tokens, row.latency_ms, row.status, row.created_at,
  );
  return row;
}

/**
 * 来源 IP 是否异常。
 * - 该成员一条 IP 都没登记过：放行，并自动登记（label = 「自动登记」）。
 * - 已登记且当前 IP 在白名单内：放行。
 * - 已登记但当前 IP 不在白名单：拦截，并给出原因。
 * @returns {{allowed: boolean, reason: string, auto_registered?: boolean}}
 */
export function detectIpAnomaly(db, actorId, ip) {
  const target = normalizeIp(ip);
  if (!actorId) {
    return { allowed: false, reason: '缺少成员标识，无法判断这个来源 IP 是否合法' };
  }
  const actor = findActor(db, actorId);
  if (!actor) {
    return { allowed: false, reason: `成员不存在：${actorId}` };
  }
  if (!target) {
    return { allowed: false, reason: `${actor.display_name} 这次调用没有来源 IP，无法核对` };
  }

  const registered = db
    .prepare('SELECT ip FROM actor_ips WHERE actor_id = ? ORDER BY created_at ASC')
    .all(actorId);

  if (registered.length === 0) {
    addIp(db, { actor_id: actorId, ip: target, label: AUTO_LABEL });
    return {
      allowed: true,
      auto_registered: true,
      reason: `${actor.display_name} 首次使用，已自动登记 ${target}`,
    };
  }

  if (registered.some((one) => one.ip === target)) {
    return { allowed: true, reason: `${target} 在 ${actor.display_name} 的白名单内` };
  }

  const listed = registered.map((one) => one.ip).join('、');
  return {
    allowed: false,
    reason: `${actor.display_name} 未登记来源 IP ${target}（已登记：${listed}）`,
  };
}

/** 时间窗口条件：days 有效时只统计最近 N 天。列名统一带 l. 前缀，避免 join 后歧义。 */
function windowClause(filter) {
  const actorId = pick(filter, 'actor_id', 'actorId');
  const dayCount = Number(pick(filter, 'days'));
  const where = [];
  const params = [];
  if (actorId) {
    where.push('l.actor_id = ?');
    params.push(actorId);
  }
  if (Number.isFinite(dayCount) && dayCount > 0) {
    where.push('l.created_at >= ?');
    params.push(new Date(Date.now() - dayCount * 86400000).toISOString());
  }
  return {
    actorId: actorId ?? null,
    days: Number.isFinite(dayCount) && dayCount > 0 ? dayCount : null,
    clause: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params,
  };
}

/** 聚合行补一个 tokens 合计字段。 */
function withTokens(row) {
  return { ...row, tokens: Number(row.prompt_tokens) + Number(row.completion_tokens) };
}

/**
 * 调用统计：按成员与模型聚合调用次数、token 数、最近调用时间。
 * @param {object} db
 * @param {{actor_id?: string, days?: number}} [filter] days 省略表示全部时间
 * @returns {{days: number|null, actor_id: string|null, totals: object, by_actor: object[], by_model: object[]}}
 */
export function summarizeUsage(db, filter = {}) {
  const { actorId, days, clause, params } = windowClause(filter ?? {});

  const totals = db.prepare(`
    SELECT COUNT(*) AS calls,
           COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
           COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
           COUNT(DISTINCT actor_id) AS actors,
           MAX(created_at) AS last_used_at
    FROM llm_usage_logs l ${clause}
  `).get(...params);

  const byActor = db.prepare(`
    SELECT l.actor_id,
           s.display_name,
           s.org,
           COUNT(*) AS calls,
           COALESCE(SUM(l.prompt_tokens), 0) AS prompt_tokens,
           COALESCE(SUM(l.completion_tokens), 0) AS completion_tokens,
           MAX(l.created_at) AS last_used_at,
           GROUP_CONCAT(DISTINCT l.ip) AS ips
    FROM llm_usage_logs l
    LEFT JOIN actors s ON s.actor_id = l.actor_id
    ${clause}
    GROUP BY l.actor_id, s.display_name, s.org
    ORDER BY calls DESC, last_used_at DESC
  `).all(...params);

  const byModel = db.prepare(`
    SELECT COALESCE(model, model_id) AS model,
           model_id,
           COUNT(*) AS calls,
           COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
           COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
           MAX(created_at) AS last_used_at
    FROM llm_usage_logs l ${clause}
    GROUP BY COALESCE(model, model_id), model_id
    ORDER BY calls DESC, last_used_at DESC
  `).all(...params);

  return {
    days,
    actor_id: actorId,
    totals: withTokens({ ...totals, actors: Number(totals.actors) }),
    by_actor: byActor.map(withTokens),
    by_model: byModel.map(withTokens),
  };
}
