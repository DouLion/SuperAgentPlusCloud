// Center Inbox 聚合（P0 §3.2 / P0-spec §4.2；P2 §5 增加 project_id=all|prj_x）。
//
// 通知 + 待评审 + 待检查影响，一个入口。
// 契约要点：
// - actor_id 必填：缺失 400 INBOX_ACTOR_REQUIRED；不存在 404 ACTOR_NOT_FOUND；非 active 403 ACTOR_INACTIVE；
// - project_id 省略或 all：跨项目；prj_x：只该项目，项目不存在 404 PROJECT_NOT_FOUND；
// - unread 只过滤 notifications；待评审与影响没有「已读」概念；
// - 三组各自 { total, limit, offset, has_more, items }，每个 item 带 project_id/project_name；
// - 通知只返回该 actor 的（不因 project_id 改变主体范围）；
// - 每段独立 try/catch：失败段返回 { error }，HTTP 仍 200；
// - 只读 Center 表，不调用 MPAC。

import { getActor } from './actors.mjs';
import { listNotifications, unreadCount } from './notifications.mjs';
import { getProject, listProjects } from './projects.mjs';
import { codedError, pick } from './json.mjs';

export const INBOX_DEFAULT_LIMIT = 20;
export const INBOX_MAX_LIMIT = 100;
/** listNotifications 单次上限 500；offset 上限据此收敛，保证 offset+limit 不越界。 */
export const INBOX_MAX_OFFSET = 480;

const TASK_SUBMITTED = "status = 'submitted'";

/**
 * 影响项 + 所属项目：主干变更取 change.project_id，契约制品取 artifact.project_id。
 * 与 today.mjs 的 IMPACT_SCOPE_SQL 同源，避免两处口径漂移。
 */
const IMPACT_SCOPE_SQL = `SELECT i.impact_item_id, i.source_type, i.source_id, i.change_id,
        i.target_type, i.target_id, i.assessment_status, i.resolution, i.owner_id, i.created_at,
        COALESCE(tc.project_id, ar.project_id) AS scope_project_id
   FROM impact_items i
   LEFT JOIN trunk_changes tc
          ON i.source_type = 'trunk_change' AND tc.change_id = i.source_id
   LEFT JOIN artifacts ar
          ON i.source_type = 'artifact' AND ar.artifact_id = i.source_id`;

function truncate(text, max = 80) {
  const value = text === undefined || text === null
    ? ''
    : String(text).replace(/\s+/g, ' ').trim();
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

function projectHref(projectId, tail) {
  return `/sap-cloud/project/${projectId}${tail}`;
}

function objectHref(projectId, objectType, objectId) {
  switch (objectType) {
    case 'requirement':
      return projectHref(projectId, `/requirements/${objectId}`);
    case 'task':
      return projectHref(projectId, `/tasks/${objectId}`);
    case 'trunk_item':
      return projectHref(projectId, '/trunk');
    case 'trunk_change':
    case 'impact_item':
      return projectHref(projectId, '/changes');
    case 'artifact':
      return projectHref(projectId, '/contracts');
    case 'review':
      return projectHref(projectId, `/review/${objectId}`);
    default:
      return projectHref(projectId, '/timeline');
  }
}

function normalizeLimit(value) {
  const raw = value === undefined || value === null || value === ''
    ? INBOX_DEFAULT_LIMIT
    : Number(value);
  if (!Number.isFinite(raw)) return INBOX_DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(raw), 1), INBOX_MAX_LIMIT);
}

function normalizeOffset(value) {
  const raw = value === undefined || value === null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(raw)) return 0;
  return Math.min(Math.max(Math.trunc(raw), 0), INBOX_MAX_OFFSET);
}

function isUnreadFlag(value) {
  return value === true || value === '1' || value === 'true';
}

function page(items, total, limit, offset) {
  return {
    total,
    limit,
    offset,
    has_more: offset + items.length < total,
    items,
  };
}

function emptyPage(limit, offset) {
  return page([], 0, limit, offset);
}

function countWhere(db, table, where, params) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get(...params);
  return Number(row?.n ?? 0);
}

function countSql(db, sql, params) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM (${sql})`).get(...params);
  return Number(row?.n ?? 0);
}

/** listNotifications 单次上限 500；offset 上限据此收敛。 */
const NOTIFICATION_PAGE_MAX = 500;

/** P2 §5：project_id=all 或省略表示跨项目；prj_x 只该项目。 */
export const INBOX_ALL_PROJECTS = 'all';
/** 无归属项目的显示名（F31：project_id / scope_project_id 为 NULL 时归入未归属）。 */
export const UNASSIGNED_PROJECT_NAME = '[未归属]';

function buildInboxScope(db, rawProjectId) {
  const value = rawProjectId === undefined || rawProjectId === null
    ? ''
    : String(rawProjectId).trim();
  if (value === '' || value === INBOX_ALL_PROJECTS) {
    return { scope: 'all', projectId: null, name: null };
  }
  const project = getProject(db, value);
  if (!project) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${value}`, 404);
  }
  return { scope: 'project', projectId: project.project_id, name: project.name };
}

/** 单项目过滤子句；all 返回 null（不过滤）。 */
function projectClause(scope, column) {
  if (!scope.projectId) return null;
  return { clause: `${column} = ?`, params: [scope.projectId] };
}

/** 项目名批量解析：一段最多一次查询，避免逐条 N+1。 */
function createNameResolver(db) {
  const cache = new Map();
  return {
    prime(ids) {
      const missing = [...new Set(ids.filter((id) => typeof id === 'string' && id !== '' && !cache.has(id)))];
      if (missing.length === 0) return;
      const rows = db.prepare(
        `SELECT project_id, name FROM projects WHERE project_id IN (${missing.map(() => '?').join(', ')})`,
      ).all(...missing);
      const found = new Set(rows.map((row) => row.project_id));
      for (const row of rows) cache.set(row.project_id, row.name);
      for (const id of missing) if (!found.has(id)) cache.set(id, null);
    },
    name(projectId) {
      if (projectId === null || projectId === undefined) return UNASSIGNED_PROJECT_NAME;
      return cache.get(projectId) ?? null;
    },
  };
}

/** 分组计数查询 → Map(project_id -> n)。 */
function groupCount(db, sql, params) {
  const map = new Map();
  for (const row of db.prepare(sql).all(...params)) {
    const key = row.project_id ?? null;
    map.set(key, (map.get(key) ?? 0) + Number(row.n ?? 0));
  }
  return map;
}

/** 未读数：单项目时同样按项目收敛，跨项目与 P0 一致。 */
function countUnreadNotifications(db, actorId, projectId) {
  if (projectId) {
    return countWhere(
      db,
      'notifications',
      'actor_id = ? AND read_at IS NULL AND project_id = ?',
      [actorId, projectId],
    );
  }
  return unreadCount(db, actorId);
}

/** 通知：只返回该 actor 的；unread 只作用于这一组；project_id 只缩小项目范围。 */
function buildNotifications(db, { scope, actorId, unread, limit, offset, names }) {
  const clause = projectClause(scope, 'project_id');
  const window = Math.min(offset + limit, NOTIFICATION_PAGE_MAX);
  let total;
  let rows;
  if (clause) {
    const where = `actor_id = ?${unread ? ' AND read_at IS NULL' : ''} AND ${clause.clause}`;
    const params = [actorId, ...clause.params];
    total = countWhere(db, 'notifications', where, params);
    rows = db.prepare(
      `SELECT * FROM notifications WHERE ${where}
        ORDER BY created_at DESC, notification_id DESC LIMIT ?`,
    ).all(...params, window);
  } else {
    total = unread
      ? unreadCount(db, actorId)
      : countWhere(db, 'notifications', 'actor_id = ?', [actorId]);
    rows = listNotifications(db, {
      actor_id: actorId,
      unread: unread ? '1' : undefined,
      limit: window,
    });
  }
  names.prime(rows.map((row) => row.project_id));
  const items = rows.slice(offset).map((row) => ({
    kind: 'notification',
    id: row.notification_id,
    notification_id: row.notification_id,
    title: row.title,
    body: row.body,
    notification_kind: row.kind,
    ref_type: row.ref_type,
    ref_id: row.ref_id,
    project_id: row.project_id,
    project_name: names.name(row.project_id),
    created_at: row.created_at,
    read_at: row.read_at,
    unread: row.read_at === null || row.read_at === undefined,
    href: row.project_id
      ? (row.ref_type
        ? objectHref(row.project_id, row.ref_type, row.ref_id)
        : projectHref(row.project_id, '/timeline'))
      : '',
  }));
  return page(items, total, limit, offset);
}

/** 待评审：tasks.status='submitted'，取最近一次提交人与提交时间。 */
function buildReviewRequests(db, { scope, limit, offset, names }) {
  const clause = projectClause(scope, 't.project_id');
  const total = clause
    ? countWhere(db, 'tasks', `${TASK_SUBMITTED} AND project_id = ?`, clause.params)
    : countWhere(db, 'tasks', TASK_SUBMITTED, []);
  const rows = db.prepare(
    `SELECT t.task_id, t.project_id, t.purpose, t.created_by,
            s.submission_id, s.submitted_at, s.submitted_by
       FROM tasks t
       LEFT JOIN submissions s ON s.submission_id = (
         SELECT s2.submission_id FROM submissions s2
           WHERE s2.task_id = t.task_id
           ORDER BY s2.submitted_at DESC, s2.submission_id DESC
           LIMIT 1
       )
      WHERE ${TASK_SUBMITTED}${clause ? ` AND ${clause.clause}` : ''}
      ORDER BY s.submitted_at DESC, t.task_id DESC
      LIMIT ? OFFSET ?`,
  ).all(...(clause?.params ?? []), limit, offset);

  names.prime(rows.map((row) => row.project_id));
  const items = rows.map((row) => ({
    kind: 'review',
    id: row.task_id,
    task_id: row.task_id,
    submission_id: row.submission_id ?? null,
    title: truncate(row.purpose ?? row.task_id),
    submitter: row.submitted_by ?? row.created_by ?? null,
    submitted_at: row.submitted_at,
    project_id: row.project_id,
    project_name: names.name(row.project_id),
    meta: [
      { label: '状态', value: '待评审' },
      { label: '提交人', value: row.submitted_by ?? row.created_by ?? '—' },
    ],
    href: row.submission_id
      ? objectHref(row.project_id, 'review', row.submission_id)
      : objectHref(row.project_id, 'task', row.task_id),
  }));
  return page(items, total, limit, offset);
}

/** 待检查影响：impact_items.assessment_status='to_check'。 */
function buildImpactsToCheck(db, { scope, limit, offset, names }) {
  const clause = projectClause(scope, 'scope_project_id');
  const where = clause ? ` AND ${clause.clause}` : '';
  const params = clause?.params ?? [];
  const total = countSql(
    db,
    // 再包一层：scope_project_id 是 IMPACT_SCOPE_SQL 的 SELECT 别名，
    // 不能在同一层 WHERE 里引用（PostgreSQL 报 column does not exist）。
    `SELECT * FROM (${IMPACT_SCOPE_SQL}) WHERE assessment_status = 'to_check'${where}`,
    params,
  );
  const rows = db.prepare(
    `SELECT * FROM (${IMPACT_SCOPE_SQL})
      WHERE assessment_status = 'to_check'
      ${clause ? `AND ${clause.clause}` : ''}
      ORDER BY created_at DESC, impact_item_id DESC
      LIMIT ? OFFSET ?`,
  ).all(...params, limit, offset);

  names.prime(rows.map((row) => row.scope_project_id));
  const items = rows.map((row) => ({
    kind: 'impact',
    id: row.impact_item_id,
    impact_item_id: row.impact_item_id,
    change_id: row.change_id,
    title: truncate(`影响对象 ${row.target_type}:${row.target_id ?? '未指定'}`),
    target_type: row.target_type,
    target_id: row.target_id,
    status: row.assessment_status,
    project_id: row.scope_project_id,
    project_name: names.name(row.scope_project_id),
    meta: [
      { label: '来源', value: row.source_type },
      { label: '处置', value: row.resolution },
    ],
    href: row.scope_project_id
      ? objectHref(row.scope_project_id, 'impact_item', row.source_id)
      : '',
  }));
  return page(items, total, limit, offset);
}

function safeSection(run, fallback) {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), value: fallback };
  }
}

function withError(result) {
  return result.ok ? result.value : { ...result.value, error: result.error };
}

/**
 * 跨项目摘要（F30，必返）：{ project_id, name, counts: { unread, review, impact } }。
 * 计数为批量分组查询，不随项目数增长；`project_id` 为 NULL 的行归入 `[未归属]`，不丢弃（F31）。
 */
function buildProjectSummary(db, { scope, actorId }) {
  const scoped = scope.projectId ? ' AND project_id = ?' : '';
  const scopedTask = scope.projectId ? ' AND t.project_id = ?' : '';
  const scopedImpact = scope.projectId ? ' AND scope_project_id = ?' : '';
  const params = scope.projectId ? [scope.projectId] : [];

  const unread = groupCount(
    db,
    `SELECT project_id, COUNT(*) AS n FROM notifications
      WHERE actor_id = ? AND read_at IS NULL${scoped}
      GROUP BY project_id`,
    [actorId, ...params],
  );
  const review = groupCount(
    db,
    `SELECT t.project_id AS project_id, COUNT(*) AS n
       FROM tasks t
      WHERE ${TASK_SUBMITTED}${scopedTask}
      GROUP BY t.project_id`,
    params,
  );
  const impact = groupCount(
    db,
    `SELECT scope_project_id AS project_id, COUNT(*) AS n
       FROM (${IMPACT_SCOPE_SQL})
      WHERE assessment_status = 'to_check'${scopedImpact}
      GROUP BY scope_project_id`,
    params,
  );

  const entries = new Map();
  const ensure = (projectId) => {
    const key = projectId ?? null;
    if (!entries.has(key)) {
      entries.set(key, {
        project_id: key,
        name: key === null ? UNASSIGNED_PROJECT_NAME : null,
        counts: { unread: 0, review: 0, impact: 0 },
      });
    }
    return entries.get(key);
  };

  // all：active 项目全部列出（含 0 计数）；单项目：只列该项目。
  if (scope.scope === 'all') {
    for (const project of listProjects(db, { status: 'active' })) {
      ensure(project.project_id).name = project.name;
    }
  } else {
    ensure(scope.projectId).name = scope.name;
  }

  // 数据里出现、但不在 active 列表的项目（含 NULL → [未归属]）也保留，不静默丢弃。
  const extraIds = new Set([...unread.keys(), ...review.keys(), ...impact.keys()]);
  const missing = [...extraIds].filter((id) => id !== null && !entries.has(id));
  if (missing.length > 0) {
    const rows = db.prepare(
      `SELECT project_id, name FROM projects WHERE project_id IN (${missing.map(() => '?').join(', ')})`,
    ).all(...missing);
    for (const row of rows) ensure(row.project_id).name = row.name;
    for (const id of missing) ensure(id);
  }
  if (extraIds.has(null)) ensure(null);

  for (const [key, entry] of entries) {
    entry.counts.unread = unread.get(key) ?? 0;
    entry.counts.review = review.get(key) ?? 0;
    entry.counts.impact = impact.get(key) ?? 0;
  }
  return [...entries.values()];
}

/**
 * 构建 Inbox 聚合。
 * @param {object} db 方言外观对象
 * @param {object} [query] { actor_id, project_id, unread, limit, offset }
 * @returns {object} Inbox 聚合
 */
export function buildInbox(db, query = {}) {
  const actorId = pick(query, 'actor_id', 'actorId');
  if (!actorId) {
    throw codedError('INBOX_ACTOR_REQUIRED', '需要 actor_id', 400);
  }

  const unread = isUnreadFlag(pick(query, 'unread'));
  const limit = normalizeLimit(pick(query, 'limit'));
  const offset = normalizeOffset(pick(query, 'offset'));

  const actor = getActor(db, actorId);
  if (!actor) {
    throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  }
  if (actor.status !== 'active') {
    throw codedError('ACTOR_INACTIVE', `主体未启用：${actorId}`, 403);
  }

  const scope = buildInboxScope(db, pick(query, 'project_id', 'projectId'));
  const names = createNameResolver(db);
  names.prime([scope.projectId]);

  const section = { scope, actorId, unread, limit, offset, names };
  const notifications = safeSection(() => buildNotifications(db, section), emptyPage(limit, offset));
  const reviewRequests = safeSection(() => buildReviewRequests(db, section), emptyPage(limit, offset));
  const impactsToCheck = safeSection(() => buildImpactsToCheck(db, section), emptyPage(limit, offset));
  const projects = safeSection(() => buildProjectSummary(db, { scope, actorId }), []);

  return {
    generated_at: new Date().toISOString(),
    scope: scope.scope,
    // projects 是数组契约（前端按 Array.isArray 判断），失败时返回空数组而不是 { error }。
    projects: projects.ok ? projects.value : [],
    actor: { actor_id: actor.actor_id, display_name: actor.display_name, type: actor.type },
    unread_count: countUnreadNotifications(db, actorId, scope.projectId),
    review_count: reviewRequests.value.total,
    impact_count: impactsToCheck.value.total,
    notifications: withError(notifications),
    review_requests: withError(reviewRequests),
    impacts_to_check: withError(impactsToCheck),
  };
}
