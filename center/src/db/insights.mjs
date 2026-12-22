// Center 运营洞察（P4 §4）：GET /sap-cloud/api/insights?project_id=<id|all>
//
// 只读聚合：不写 events、不改任何业务状态；project_id=all 跨项目，单项目只统计该项目，
// 项目不存在抛 PROJECT_NOT_FOUND（404）；空数据返回 0/null，不报错。
//
// 口径（P4-brief §4）：
// - reviews：与 Review List counts 同源（复用 buildReviewList），即「提交维度、每任务最新提交」：
//     awaiting   无 review 且任务 status='submitted'
//     confirmed  review.conclusion='confirm'
//     rejected   review.conclusion='reject'
//     needs_info review.conclusion='needs_info'
//     superseded 无 review 且任务 status≠'submitted'
//     sla_breached 只对 awaiting 为 true（submitted_at + SLA 已过期）
//   avg_latency_hours 只统计已评审提交（reviewed_at - submitted_at，取平均，1 位小数，无样本 null）；
//   sla_breach_rate = sla_breached / (awaiting + confirmed + rejected + needs_info)，分母 0 返回 0。
// - tasks：按 tasks.status 计数；throughput_7d = 最近 7 天内评审确认（conclusion='confirm'）的
//   不同任务数（按 reviewed_at 落窗口，跨项目时不限定项目）。
// - agents：单项目口径 = 该项目 active 成员；all 口径 = 全部 active 主体；
//   online = 最近凭据使用在 15 分钟内（复用 observability.actorStatus）；
//   active_claims = 活跃认领数（单项目按项目过滤）；stuck = 复用 stuckTasks 的卡住任务总数。
// - memory：active_trunk = status='active' 的主干条目数；
//   missing_rationale / missing_sources 为其中缺口数；memory_health = 两者之和（越小越健康）。
// - feedback（P5 §3.6）：直接复用 GET /feedback/stats 的同一聚合（db/feedback.mjs 的
//   feedbackStats，单一事实来源），只把嵌套的 counts 摊平到顶层，与 P4 其余指标同级：
//     7 状态 + total；by_kind / by_severity / by_source 按枚举补 0；
//     by_page 只统计非空 page_url，按 count 降序、page_url 升序，最多 20 条；
//     trend 覆盖最近 days 天（默认 14、最大 90）逐日计数，无反馈的日期为 0；
//     空数据返回 0 与空 by_page。
//
// 错误码：PROJECT_NOT_FOUND（404）。

import { actorStatus, stuckTasks } from '../observability/metrics.mjs';
import { buildReviewList } from './reviews.mjs';
import { feedbackStats } from './feedback.mjs';
import { getProject } from './projects.mjs';
import { codedError, decodeJson, pick } from './json.mjs';

/** 跨项目聚合的哨兵值。 */
export const INSIGHTS_ALL_PROJECTS = 'all';
/** 吞吐窗口（天）：最近 7 天内确认的任务。 */
export const THROUGHPUT_WINDOW_DAYS = 7;

/** rationale 是否为空白。 */
function isEmptyRationale(value) {
  return typeof value !== 'string' || value.trim() === '';
}

/** source_refs 是否为空数组（NULL / 空串 / '[]' / 非数组都算缺来源）。 */
function isEmptySources(value) {
  const refs = decodeJson(value, []);
  return !Array.isArray(refs) || refs.length === 0;
}

/** 比例：分母 0 返回 0（空数据不报错，前端显示 0）。 */
function rate(numerator, denominator) {
  if (!denominator) return 0;
  return Number((numerator / denominator).toFixed(4));
}

/** 平均时延（小时，1 位小数）；无样本返回 null。 */
function averageHours(values) {
  const list = values.filter((value) => Number.isFinite(value) && value >= 0);
  if (list.length === 0) return null;
  const avgMs = list.reduce((sum, value) => sum + value, 0) / list.length;
  return Number((avgMs / 3600000).toFixed(1));
}

/**
 * 反馈指标（P5 §3.6）：只读聚合，不写 events。
 * 复用 feedbackStats（与 GET /feedback/stats 同口径），仅把 counts 摊平到顶层。
 * @param {object} db 数据库连接
 * @param {string} scope `all` 或单个项目 ID
 * @param {number|string} [days] 趋势窗口天数，缺省 14、最大 90（由 feedbackStats 归一化）
 * @returns {object} feedback 指标
 */
function feedbackMetrics(db, scope, days) {
  const stats = feedbackStats(db, { project_id: scope, days });
  return {
    ...stats.counts,
    by_kind: stats.by_kind,
    by_severity: stats.by_severity,
    by_source: stats.by_source,
    by_page: stats.by_page,
    trend: stats.trend,
  };
}

/** 统计各任务状态数量（可跨项目）。 */
function taskStatusCounts(db, projectId) {
  const rows = projectId
    ? db.prepare('SELECT status, COUNT(*) AS n FROM tasks WHERE project_id = ? GROUP BY status').all(projectId)
    : db.prepare('SELECT status, COUNT(*) AS n FROM tasks GROUP BY status').all();
  return Object.fromEntries(rows.map((row) => [row.status, Number(row.n ?? 0)]));
}

/** 最近窗口内评审确认的不同任务数（吞吐）。 */
function throughput7d(db, projectId, nowMs) {
  const cutoff = new Date(nowMs - THROUGHPUT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const row = projectId
    ? db.prepare(
      `SELECT COUNT(DISTINCT t.task_id) AS n
         FROM reviews r
         JOIN submissions s ON s.submission_id = r.submission_id
         JOIN tasks t ON t.task_id = s.task_id
        WHERE r.conclusion = 'confirm' AND r.reviewed_at >= ? AND t.project_id = ?`,
    ).get(cutoff, projectId)
    : db.prepare(
      `SELECT COUNT(DISTINCT t.task_id) AS n
         FROM reviews r
         JOIN submissions s ON s.submission_id = r.submission_id
         JOIN tasks t ON t.task_id = s.task_id
        WHERE r.conclusion = 'confirm' AND r.reviewed_at >= ?`,
    ).get(cutoff);
  return Number(row?.n ?? 0);
}

/** 已评审提交的时延样本（毫秒）：reviewed_at - submitted_at，负值丢弃。 */
function reviewLatencySamples(db, projectId) {
  const rows = projectId
    ? db.prepare(
      `SELECT r.reviewed_at AS reviewed_at, s.submitted_at AS submitted_at
         FROM reviews r
         JOIN submissions s ON s.submission_id = r.submission_id
         JOIN tasks t ON t.task_id = s.task_id
        WHERE t.project_id = ?`,
    ).all(projectId)
    : db.prepare(
      `SELECT r.reviewed_at AS reviewed_at, s.submitted_at AS submitted_at
         FROM reviews r
         JOIN submissions s ON s.submission_id = r.submission_id`,
    ).all();
  const samples = [];
  for (const row of rows) {
    const submittedMs = Date.parse(row.submitted_at);
    const reviewedMs = Date.parse(row.reviewed_at);
    if (Number.isFinite(submittedMs) && Number.isFinite(reviewedMs) && reviewedMs >= submittedMs) {
      samples.push(reviewedMs - submittedMs);
    }
  }
  return samples;
}

/** 活跃认领数：单项目按项目过滤，all 为全局。 */
function activeClaimCount(db, projectId) {
  const row = projectId
    ? db.prepare(
      `SELECT COUNT(*) AS n FROM claims c JOIN tasks t ON t.task_id = c.task_id
        WHERE c.status = 'active' AND t.project_id = ?`,
    ).get(projectId)
    : db.prepare(`SELECT COUNT(*) AS n FROM claims WHERE status = 'active'`).get();
  return Number(row?.n ?? 0);
}

/** 洞察口径下的 active 主体集合：all 为全部 active；单项目为该项目 active 成员。 */
function scopedActorIds(db, projectId, actorRows) {
  if (!projectId) return new Set(actorRows.map((row) => row.actor_id));
  const members = db.prepare(
    `SELECT m.actor_id AS actor_id
       FROM project_members m
       JOIN actors a ON a.actor_id = m.actor_id
      WHERE m.project_id = ? AND a.status = 'active'`,
  ).all(projectId);
  return new Set(members.map((row) => row.actor_id));
}

/**
 * 构建运营洞察（P4 §4）。
 * 只读：不写 events、不改任务/评审/认领状态。
 * @param {object} db 数据库连接
 * @param {object} [query] { project_id, days } —— `all`、缺省或空串为跨项目；单个项目只统计该项目；
 *   `days` 只影响 feedback.trend 窗口（默认 14、最大 90）
 * @param {object} [options] { now } 便于测试注入当前时间（毫秒）
 * @returns {object} Insights 视图
 */
export function buildInsights(db, query = {}, options = {}) {
  const nowMs = Number.isFinite(options.now) ? options.now : Date.now();
  const requested = pick(query, 'project_id', 'projectId');
  const scope = requested === undefined || requested === null || String(requested).trim() === ''
    ? INSIGHTS_ALL_PROJECTS
    : String(requested).trim();
  const trendDays = pick(query, 'days', 'trend_days');

  let projectId = null;
  if (scope !== INSIGHTS_ALL_PROJECTS) {
    const project = getProject(db, scope);
    if (!project) throw codedError('PROJECT_NOT_FOUND', `项目不存在：${scope}`, 404);
    projectId = scope;
  }

  // ── 评审：复用 Review List counts（同口径），另算平均时延与超时率 ──────────
  const reviewList = buildReviewList(
    db,
    { project_id: scope, status: 'awaiting', limit: 1, offset: 0 },
    { now: nowMs },
  );
  const counts = reviewList.counts;
  const reviewedTotal = counts.confirmed + counts.rejected + counts.needs_info;
  const reviews = {
    awaiting: counts.awaiting,
    confirmed: counts.confirmed,
    rejected: counts.rejected,
    needs_info: counts.needs_info,
    superseded: counts.superseded,
    sla_breached: counts.sla_breached,
    avg_latency_hours: averageHours(reviewLatencySamples(db, projectId)),
    sla_breach_rate: rate(counts.sla_breached, counts.awaiting + reviewedTotal),
  };

  // ── 任务：状态计数 + 7 天吞吐 ────────────────────────────────────────────
  const byStatus = taskStatusCounts(db, projectId);
  const tasks = {
    open: byStatus.open ?? 0,
    claimed: byStatus.claimed ?? 0,
    submitted: byStatus.submitted ?? 0,
    accepted: byStatus.accepted ?? 0,
    rework: byStatus.rework ?? 0,
    throughput_7d: throughput7d(db, projectId, nowMs),
  };

  // ── Agent：主体 / 在线 / 活跃认领 / 卡住 ─────────────────────────────────
  const actorRows = actorStatus(db, nowMs).filter((row) => row.status === 'active');
  const inScope = scopedActorIds(db, projectId, actorRows);
  const scopedActors = actorRows.filter((row) => inScope.has(row.actor_id));
  const agents = {
    actors: scopedActors.length,
    online: scopedActors.filter((row) => row.presence === 'online').length,
    active_claims: activeClaimCount(db, projectId),
    stuck: stuckTasks(db, nowMs, projectId ? { project_id: projectId } : {}).length,
  };

  // ── 记忆：active 主干存量与缺口 ──────────────────────────────────────────
  const trunkRows = projectId
    ? db.prepare(
      `SELECT rationale, source_refs FROM trunk_items WHERE status = 'active' AND project_id = ?`,
    ).all(projectId)
    : db.prepare(`SELECT rationale, source_refs FROM trunk_items WHERE status = 'active'`).all();
  let missingRationale = 0;
  let missingSources = 0;
  for (const row of trunkRows) {
    if (isEmptyRationale(row.rationale)) missingRationale += 1;
    if (isEmptySources(row.source_refs)) missingSources += 1;
  }
  const memory = {
    active_trunk: trunkRows.length,
    missing_rationale: missingRationale,
    missing_sources: missingSources,
    memory_health: missingRationale + missingSources,
  };

  // ── 反馈：状态 / 类型 / 严重度 / 来源 / 页面 / 趋势（P5 §3.6）────────────
  const feedback = feedbackMetrics(db, scope, trendDays);

  return {
    generated_at: new Date(nowMs).toISOString(),
    scope: projectId ? 'project' : 'all',
    project_id: projectId,
    reviews,
    tasks,
    agents,
    memory,
    feedback,
  };
}
