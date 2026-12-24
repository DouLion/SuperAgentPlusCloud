// Center Review List 查询（P2 §3 / P2-spec §6.1、§6.5；P4-brief §5 收尾）。
//
// GET /sap-cloud/api/reviews?project_id=<id|all>&status=<...>&submitter=<id|me>
//      &actor_id=<当前主体>&sort=sla|submitted_at&include_history=0|1&limit=&offset=
//
// 口径（P2-spec F1/F2）：
// - 行集是**提交维度**：默认每个任务的最新提交（submitted_at DESC, submission_id DESC）；
//   include_history=1 时返回该范围内全部提交。已评审的行不会因任务状态推进而消失。
// - 行状态由该提交的最新 review（reviewed_at DESC, review_id DESC）决定，固定 5 值：
//     awaiting   无 review 且任务 status='submitted'
//     confirmed  review.conclusion='confirm'
//     rejected   review.conclusion='reject'
//     needs_info review.conclusion='needs_info'
//     superseded 无 review 且任务 status≠'submitted'
// - SLA（P2-spec §6.5）：sla_deadline = submitted_at + sla_hours；
//   sla_remaining_seconds = round((sla_deadline - now)/1000)，负数为已超时；
//   sla_hours 取 projects.review_sla_hours（存在时 source='project'），缺省 24（source='default'）；
//   sla_breached 只对 awaiting 为 true。
// - counts 与 items 同 project/submitter 条件，但**不受 status 过滤影响**（否则其他状态恒为 0）。
// - 排序：sort=sla（默认）→ 超时优先，再按剩余时间升序；sort=submitted_at → 提交时间倒序。
// - submission_index（P4 §5）：该提交在任务提交历史中的序号（1 起，按 submitted_at ASC,
//   submission_id ASC）；include_history=0 时返回最新提交的序号。
// - submitter=me（P4 §5）：需要 actor_id（或请求 Bearer token）；缺 actor 抛
//   REVIEW_ACTOR_REQUIRED（400），解析后以 actor_id 过滤提交人。
// - 全局分页（P4 §5）：has_more 控制「加载更多」，next_offset 为下一页 offset；
//   offset 上限 1000，超过无法再翻页时 has_more=false。
// - 错误码：REVIEW_PROJECT_REQUIRED / REVIEW_STATUS_INVALID / REVIEW_SORT_INVALID /
//   REVIEW_LIMIT_INVALID / REVIEW_OFFSET_OUT_OF_RANGE / REVIEW_ACTOR_REQUIRED（400）、
//   PROJECT_NOT_FOUND（404）。
// 只读 Center 表，不写事件、不调用 MPAC。

import { getProject } from './projects.mjs';
import { codedError, pick } from './json.mjs';
import { paginate } from './pagination.mjs';

/** 行状态枚举（固定 5 值）。 */
export const REVIEW_LIST_STATUSES = ['awaiting', 'confirmed', 'rejected', 'needs_info', 'superseded'];
/** 排序枚举。 */
export const REVIEW_LIST_SORTS = ['sla', 'submitted_at'];
export const REVIEW_LIST_DEFAULT_LIMIT = 20;
export const REVIEW_LIST_MAX_LIMIT = 50;
export const REVIEW_LIST_MAX_OFFSET = 1000;
/** 默认 SLA（小时）；项目级 projects.review_sla_hours 可覆盖。 */
export const REVIEW_SLA_HOURS = 24;
/** 跨项目聚合的哨兵值。 */
export const REVIEW_ALL_PROJECTS = 'all';

/** 提交人写入形态：协作者提交会把 "<actor_id> (collaborator)" 存进 submitted_by。 */
const COLLABORATOR_SUFFIX = ' (collaborator)';
const SUBMITTER_ID_SQL = `CASE
    WHEN s.submitted_by LIKE '%${COLLABORATOR_SUFFIX}'
    THEN substr(s.submitted_by, 1, length(s.submitted_by) - ${COLLABORATOR_SUFFIX.length})
    ELSE s.submitted_by
  END`;

/** projects.review_sla_hours 是否已建列；按 db 实例缓存，避免每请求一次 PRAGMA。 */
const slaColumnCache = new WeakMap();

function resolveSlaColumn(db) {
  if (slaColumnCache.has(db)) return slaColumnCache.get(db);
  let column = null;
  try {
    const columns = db.prepare('PRAGMA table_info(projects)').all().map((row) => row.name);
    if (columns.includes('review_sla_hours')) column = 'p.review_sla_hours';
  } catch {
    column = null;
  }
  slaColumnCache.set(db, column);
  return column;
}

/**
 * 候选行：提交 × 任务 × 项目 × 该提交的最新评审，并算出 review_status / SLA 字段。
 * @param {object} db 方言外观对象
 * @param {boolean} includeHistory true 时不过滤「最新提交」
 */
function scopeSql(db, includeHistory) {
  const slaColumn = resolveSlaColumn(db);
  const slaHours = slaColumn ? `COALESCE(${slaColumn}, ${REVIEW_SLA_HOURS})` : `${REVIEW_SLA_HOURS}`;
  const slaSource = slaColumn
    ? `CASE WHEN ${slaColumn} IS NULL THEN 'default' ELSE 'project' END`
    : `'default'`;
  const latestOnly = includeHistory
    ? ''
    : `AND s.submission_id = (
         SELECT s2.submission_id FROM submissions s2
          WHERE s2.task_id = s.task_id
          ORDER BY s2.submitted_at DESC, s2.submission_id DESC
          LIMIT 1)`;

  return `SELECT
      s.submission_id AS submission_id,
      s.task_id AS task_id,
      t.project_id AS project_id,
      p.name AS project_name,
      t.purpose AS task_purpose,
      t.requirement_id AS requirement_id,
      t.status AS task_status,
      s.submitted_by AS submitted_by,
      ${SUBMITTER_ID_SQL} AS submitter_id,
      s.submitted_at AS submitted_at,
      (SELECT COUNT(*) FROM submissions s3
        WHERE s3.task_id = s.task_id
          AND (s3.submitted_at < s.submitted_at
            OR (s3.submitted_at = s.submitted_at AND s3.submission_id <= s.submission_id))) AS submission_index,
      r.review_id AS review_id,
      r.reviewer_id AS reviewer_id,
      r.conclusion AS review_conclusion,
      r.reason AS review_reason,
      r.reviewed_at AS reviewed_at,
      ${slaHours} AS sla_hours,
      ${slaSource} AS sla_source,
      datetime(s.submitted_at, '+' || (${slaHours}) || ' hours') AS sla_deadline,
      CASE
        WHEN r.review_id IS NULL AND t.status = 'submitted' THEN 'awaiting'
        WHEN r.conclusion = 'confirm' THEN 'confirmed'
        WHEN r.conclusion = 'reject' THEN 'rejected'
        WHEN r.conclusion = 'needs_info' THEN 'needs_info'
        WHEN r.review_id IS NULL THEN 'superseded'
        ELSE NULL
      END AS review_status,
      COALESCE(sa.display_name, ${SUBMITTER_ID_SQL}) AS submitter_name,
      COALESCE(sa.type, CASE WHEN ${SUBMITTER_ID_SQL} IS NULL THEN NULL ELSE 'legacy' END) AS submitter_type,
      COALESCE(ra.display_name, r.reviewer_id) AS reviewer_name,
      COALESCE(ra.type, CASE WHEN r.reviewer_id IS NULL THEN NULL ELSE 'legacy' END) AS reviewer_type
    FROM submissions s
    JOIN tasks t ON t.task_id = s.task_id
    JOIN projects p ON p.project_id = t.project_id
    LEFT JOIN reviews r ON r.review_id = (
      SELECT r2.review_id FROM reviews r2
       WHERE r2.submission_id = s.submission_id
       ORDER BY r2.reviewed_at DESC, r2.review_id DESC
       LIMIT 1)
    LEFT JOIN actors sa ON sa.actor_id = ${SUBMITTER_ID_SQL}
    LEFT JOIN actors ra ON ra.actor_id = r.reviewer_id
    WHERE 1 = 1 ${latestOnly}`;
}

/** 在候选行上补 age_seconds / sla_remaining_seconds；两个 ? 都绑定当前时间。 */
function timedSql(db, includeHistory) {
  return `SELECT *,
      MAX(0, CAST(ROUND((julianday(?) - julianday(submitted_at)) * 86400.0) AS INTEGER)) AS age_seconds,
      CAST(ROUND((julianday(sla_deadline) - julianday(?)) * 86400.0) AS INTEGER) AS sla_remaining_seconds
    FROM (${scopeSql(db, includeHistory)})`;
}

function normalizeLimit(value) {
  if (value === undefined || value === null || value === '') return REVIEW_LIST_DEFAULT_LIMIT;
  const raw = Number(value);
  if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 1 || raw > REVIEW_LIST_MAX_LIMIT) {
    throw codedError(
      'REVIEW_LIMIT_INVALID',
      `非法的 limit：${value}（1 - ${REVIEW_LIST_MAX_LIMIT}）`,
      400,
    );
  }
  return raw;
}

function normalizeOffset(value) {
  if (value === undefined || value === null || value === '') return 0;
  const raw = Number(value);
  if (!Number.isFinite(raw) || raw < 0 || raw > REVIEW_LIST_MAX_OFFSET) {
    throw codedError(
      'REVIEW_OFFSET_OUT_OF_RANGE',
      `offset 超出范围：${value}（0 - ${REVIEW_LIST_MAX_OFFSET}）`,
      400,
    );
  }
  return Math.trunc(raw);
}

/** 校验并归一 status；缺失时默认 awaiting。 */
function normalizeStatus(value) {
  const status = value === undefined || value === null || value === ''
    ? 'awaiting'
    : String(value).trim();
  if (!REVIEW_LIST_STATUSES.includes(status)) {
    throw codedError(
      'REVIEW_STATUS_INVALID',
      `非法的评审状态：${status}（可选 ${REVIEW_LIST_STATUSES.join(' / ')}）`,
      400,
    );
  }
  return status;
}

/** 校验并归一 sort；缺失时默认 sla。 */
function normalizeSort(value) {
  const sort = value === undefined || value === null || value === ''
    ? 'sla'
    : String(value).trim();
  if (!REVIEW_LIST_SORTS.includes(sort)) {
    throw codedError(
      'REVIEW_SORT_INVALID',
      `非法的排序：${sort}（可选 ${REVIEW_LIST_SORTS.join(' / ')}）`,
      400,
    );
  }
  return sort;
}

function isIncludeHistory(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

/**
 * 归一 submitter：`me` 解析为当前 actor（query.actor_id / options.actorId）。
 * 缺 actor 时抛 REVIEW_ACTOR_REQUIRED（400）；其他值原样返回。
 */
function resolveSubmitter(query, options) {
  const raw = pick(query, 'submitter');
  if (raw === undefined) return undefined;
  const value = String(raw).trim();
  if (value.toLowerCase() !== 'me') return value;
  const actorId = pick(query, 'actor_id', 'actorId') ?? options.actorId;
  if (actorId === undefined || String(actorId).trim() === '') {
    throw codedError('REVIEW_ACTOR_REQUIRED', 'submitter=me 需要 actor_id（当前主体）', 400);
  }
  return String(actorId).trim();
}

/** 排序：sla 超时优先，其余按剩余时间升序；submitted_at 按提交时间倒序。 */
function orderByFor(sort) {
  if (sort === 'submitted_at') return 'submitted_at DESC, submission_id DESC';
  return `(CASE WHEN review_status = 'awaiting' AND sla_remaining_seconds < 0 THEN 0 ELSE 1 END) ASC,
          sla_remaining_seconds ASC, submitted_at ASC, submission_id ASC`;
}

/** 项目 + 提交人过滤（不含 status）。 */
function scopeWhere({ projectId, submitter }) {
  const clauses = [];
  const params = [];
  if (projectId !== REVIEW_ALL_PROJECTS) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  if (submitter !== undefined) {
    clauses.push('(submitter_id = ? OR submitted_by = ?)');
    params.push(submitter, submitter);
  }
  return { where: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function isoFromSqlite(value) {
  if (!value) return null;
  const iso = String(value).replace(' ', 'T');
  const withZone = /Z$|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const ms = Date.parse(withZone);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function toItem(row) {
  const ageSeconds = Number(row.age_seconds ?? 0);
  const remaining = row.sla_remaining_seconds === null || row.sla_remaining_seconds === undefined
    ? null
    : Number(row.sla_remaining_seconds);
  const status = row.review_status;
  const submittedMs = Date.parse(row.submitted_at);
  const reviewedMs = row.reviewed_at ? Date.parse(row.reviewed_at) : Number.NaN;
  const latency = Number.isFinite(submittedMs) && Number.isFinite(reviewedMs)
    ? Math.max(0, Math.round((reviewedMs - submittedMs) / 1000))
    : null;

  return {
    submission_id: row.submission_id,
    submission_index: Number(row.submission_index ?? 0),
    task_id: row.task_id,
    project_id: row.project_id,
    project_name: row.project_name,
    task_purpose: row.task_purpose,
    requirement_id: row.requirement_id,
    submitter: row.submitted_by,
    submitter_name: row.submitter_name,
    submitter_type: row.submitter_type,
    submitted_at: row.submitted_at,
    status,
    review_conclusion: row.review_conclusion,
    review_reason: row.review_reason,
    reviewed_at: row.reviewed_at,
    reviewer_id: row.reviewer_id,
    reviewer_name: row.reviewer_name,
    reviewer_type: row.reviewer_type,
    age_seconds: ageSeconds,
    age_hours: Math.round((ageSeconds / 3600) * 10) / 10,
    review_latency_seconds: latency,
    sla_hours: Number(row.sla_hours),
    sla_deadline: isoFromSqlite(row.sla_deadline),
    sla_remaining_seconds: remaining,
    sla_source: row.sla_source,
    sla_breached: status === 'awaiting' && remaining !== null && remaining < 0,
    href: `/sap-cloud/project/${row.project_id}/review/${row.submission_id}`,
  };
}

function emptyCounts() {
  return {
    awaiting: 0,
    confirmed: 0,
    rejected: 0,
    needs_info: 0,
    superseded: 0,
    sla_breached: 0,
    total: 0,
  };
}

/**
 * 构建评审列表（P2 §3 / P2-spec §6.1；P4-brief §5 收尾）。
 * @param {object} db 方言外观对象
 * @param {object} [query] { project_id, status, submitter, actor_id, sort, include_history, limit, offset }
 * @param {object} [options] { now, actorId } now 便于测试注入当前时间（毫秒）；actorId 为 submitter=me 的兜底
 * @returns {{total:number, limit:number, offset:number, has_more:boolean, next_offset:number|null,
 *   counts:object, sla:object, items:Array}}
 */
export function buildReviewList(db, query = {}, options = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId === undefined) {
    throw codedError('REVIEW_PROJECT_REQUIRED', '需要 project_id（或 all）', 400);
  }
  const status = normalizeStatus(pick(query, 'status'));
  const sort = normalizeSort(pick(query, 'sort'));
  const submitter = resolveSubmitter(query, options);
  const limit = normalizeLimit(pick(query, 'limit'));
  const offset = normalizeOffset(pick(query, 'offset'));
  // 统一支持 page/page_size（列表页 el-pagination），老的 limit/offset 继续可用。
  const page = Number(pick(query, 'page'));
  const pageSize = Number(pick(query, 'page_size', 'pageSize'));
  const paging = Number.isFinite(page) && page > 0 && Number.isFinite(pageSize) && pageSize > 0
    ? { limit: Math.trunc(pageSize), offset: (Math.trunc(page) - 1) * Math.trunc(pageSize) }
    : { limit, offset };
  const includeHistory = isIncludeHistory(pick(query, 'include_history', 'includeHistory'));
  const nowMs = Number.isFinite(options.now) ? options.now : Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const scope = String(projectId);
  let project = null;
  if (scope !== REVIEW_ALL_PROJECTS) {
    project = getProject(db, scope);
    if (!project) {
      throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
    }
  }

  const { where: scopeWhereSql, params: scopeParams } = scopeWhere({ projectId: scope, submitter });
  const timed = timedSql(db, includeHistory);

  // counts：同 project/submitter 条件，不受 status 过滤影响。
  const counts = emptyCounts();
  const countRows = db
    .prepare(
      `SELECT review_status,
              COUNT(*) AS n,
              SUM(CASE WHEN review_status = 'awaiting' AND sla_remaining_seconds < 0 THEN 1 ELSE 0 END) AS breached
         FROM (${timed}) ${scopeWhereSql}
        GROUP BY review_status`,
    )
    .all(nowIso, nowIso, ...scopeParams);
  for (const row of countRows) {
    const n = Number(row.n ?? 0);
    counts.total += n;
    if (row.review_status && Object.hasOwn(counts, row.review_status)) {
      counts[row.review_status] += n;
    }
    counts.sla_breached += Number(row.breached ?? 0);
  }

  const rows = db
    .prepare(
      `SELECT * FROM (${timed}) ${scopeWhereSql}
        ${scopeWhereSql ? 'AND' : 'WHERE'} review_status = ?
       ORDER BY ${orderByFor(sort)}
       LIMIT ? OFFSET ?`,
    )
    .all(nowIso, nowIso, ...scopeParams, status, limit, offset);

  const items = rows.map(toItem);
  const total = countTotal(db, timed, scopeWhereSql, scopeParams, status, nowIso);
  const nextOffset = paging.offset + items.length;
  const hasMore = items.length > 0
    && nextOffset < total
    && nextOffset <= REVIEW_LIST_MAX_OFFSET;

  // 顶层 sla：单项目取该项目配置；all 模式各项目各自取，顶层只标记 per_project。
  const slaColumn = resolveSlaColumn(db);
  const projectSlaHours = project && slaColumn ? project.review_sla_hours : null;
  const sla = scope === REVIEW_ALL_PROJECTS
    ? { hours: null, source: 'per_project' }
    : {
      hours: projectSlaHours === null || projectSlaHours === undefined
        ? REVIEW_SLA_HOURS
        : Number(projectSlaHours),
      source: projectSlaHours === null || projectSlaHours === undefined ? 'default' : 'project',
    };

  return {
    total,
    limit: paging.limit,
    offset: paging.offset,
    page: Number.isFinite(page) && page > 0 ? Math.trunc(page) : 1,
    page_size: paging.limit,
    has_more: hasMore,
    next_offset: hasMore ? nextOffset : null,
    counts,
    sla,
    items,
  };
}

function countTotal(db, timed, scopeWhereSql, scopeParams, status, nowIso) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM (${timed}) ${scopeWhereSql}
        ${scopeWhereSql ? 'AND' : 'WHERE'} review_status = ?`,
    )
    .get(nowIso, nowIso, ...scopeParams, status);
  return Number(row?.n ?? 0);
}
