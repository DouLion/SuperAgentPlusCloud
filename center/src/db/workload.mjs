// 任务工作量视图（P7）：谁在处理、谁空闲、哪些指派超时。
// 只读；不写事件。

import { listActors } from './actors.mjs';
import { getProject, listProjects } from './projects.mjs';
import { codedError } from './json.mjs';

export const WORKLOAD_CAPACITY = 5;
export const WORKLOAD_TREND_DEFAULT_DAYS = 14;
export const WORKLOAD_TREND_MAX_DAYS = 90;

function parseMs(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function trendDates(days) {
  const dates = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    dates.push(new Date(now.getTime() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * 项目工作量视图。
 * @param {object} db
 * @param {object} query { project_id }
 * @returns {object} workload 响应
 */
export function buildWorkload(db, query = {}) {
  const projectId = query.project_id ?? query.projectId;
  if (!projectId) {
    throw codedError('WORKLOAD_PROJECT_REQUIRED', '缺少必填字段：project_id', 400);
  }
  const project = getProject(db, projectId);
  if (!project) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }

  const now = Date.now();
  const slaHours = Number(project.assignment_sla_hours ?? 24);
  const capacity = Number(project.workload_capacity ?? WORKLOAD_CAPACITY);
  let days = Number(query.days);
  if (!Number.isFinite(days) || days <= 0) days = WORKLOAD_TREND_DEFAULT_DAYS;
  days = Math.min(Math.trunc(days), WORKLOAD_TREND_MAX_DAYS);
  const tasks = db.prepare('SELECT * FROM tasks WHERE project_id = ?').all(projectId);
  const taskIds = tasks.map((task) => task.task_id);
  const claims = taskIds.length > 0
    ? db.prepare(`SELECT * FROM claims WHERE status = 'active' AND task_id IN (${taskIds.map(() => '?').join(', ')})`)
      .all(...taskIds)
    : [];

  const actors = listActors(db, { status: 'active' }).map((actor) => {
    const assigned = tasks.filter((task) => task.assignee_id === actor.actor_id
      && ['open', 'rework'].includes(task.status));
    const claimed = claims.filter((claim) => claim.actor_id === actor.actor_id || claim.worker_id === actor.actor_id);
    const submitted = tasks.filter((task) => task.assignee_id === actor.actor_id && task.status === 'submitted');
    const overdue = assigned.filter((task) => {
      const assignedMs = parseMs(task.assigned_at);
      return assignedMs !== null && assignedMs + slaHours * 3600000 < now;
    });
    const totalLoad = assigned.length + claimed.length + submitted.length;
    const ratio = totalLoad / capacity;
    const credential = db.prepare('SELECT MAX(last_used_at) AS last_used_at FROM actor_credentials WHERE actor_id = ?')
      .get(actor.actor_id);
    return {
      actor_id: actor.actor_id,
      display_name: actor.display_name,
      type: actor.type,
      status: actor.status,
      assigned_open: assigned.length,
      claimed: claimed.length,
      submitted: submitted.length,
      overdue_assigned: overdue.length,
      total_load: totalLoad,
      capacity,
      load_ratio: Number(ratio.toFixed(2)),
      load_status: ratio > 1 ? 'overloaded' : ratio >= 0.5 ? 'balanced' : 'free',
      last_active: credential?.last_used_at ?? null,
      overdue_task_ids: overdue.map((task) => task.task_id),
    };
  });

  const unassigned = tasks.filter((task) => !task.assignee_id && ['open', 'rework'].includes(task.status));
  const assignedTotal = tasks.filter((task) => task.assignee_id).length;
  const overdueTotal = actors.reduce((sum, actor) => sum + actor.overdue_assigned, 0);

  const dates = trendDates(days);
  const assignedByDay = new Map(db.prepare(`SELECT substr(assigned_at, 1, 10) AS day, COUNT(*) AS count
    FROM tasks WHERE project_id = ? AND assigned_at IS NOT NULL GROUP BY day`).all(projectId)
    .map((row) => [row.day, Number(row.count)]));
  const claimedByDay = new Map(db.prepare(`SELECT substr(c.claimed_at, 1, 10) AS day, COUNT(*) AS count
    FROM claims c JOIN tasks t ON t.task_id = c.task_id
    WHERE t.project_id = ? GROUP BY day`).all(projectId)
    .map((row) => [row.day, Number(row.count)]));
  const submittedByDay = new Map(db.prepare(`SELECT substr(s.submitted_at, 1, 10) AS day, COUNT(*) AS count
    FROM submissions s JOIN tasks t ON t.task_id = s.task_id
    WHERE t.project_id = ? GROUP BY day`).all(projectId)
    .map((row) => [row.day, Number(row.count)]));
  const reassignedByDay = new Map(db.prepare(`SELECT substr(occurred_at, 1, 10) AS day, COUNT(*) AS count
    FROM events WHERE project_id = ? AND event_type = 'task.reassigned' GROUP BY day`).all(projectId)
    .map((row) => [row.day, Number(row.count)]));
  const trend = dates.map((date) => ({
    date,
    assigned: assignedByDay.get(date) ?? 0,
    claimed: claimedByDay.get(date) ?? 0,
    submitted: submittedByDay.get(date) ?? 0,
    reassigned: reassignedByDay.get(date) ?? 0,
  }));

  const claimLatencyRows = db.prepare(`SELECT t.task_id, t.assigned_at, MIN(c.claimed_at) AS first_claim
    FROM tasks t JOIN claims c ON c.task_id = t.task_id AND c.role = 'owner'
    WHERE t.project_id = ? AND t.assigned_at IS NOT NULL
    GROUP BY t.task_id`).all(projectId);
  const latencies = claimLatencyRows
    .map((row) => {
      const assigned = parseMs(row.assigned_at);
      const claimed = parseMs(row.first_claim);
      return assigned === null || claimed === null ? null : (claimed - assigned) / 3600000;
    })
    .filter((value) => Number.isFinite(value) && value >= 0);
  const avgClaimLatencyHours = latencies.length
    ? Number((latencies.reduce((sum, value) => sum + value, 0) / latencies.length).toFixed(1))
    : null;

  const reassignmentCount = Number(db.prepare(`SELECT COUNT(*) AS n FROM events
    WHERE project_id = ? AND event_type = 'task.reassigned'`).get(projectId).n);
  const topReassigned = db.prepare(`SELECT e.object_id AS task_id, COUNT(*) AS count,
      t.purpose, a.display_name AS assignee_name
    FROM events e
    LEFT JOIN tasks t ON t.task_id = e.object_id
    LEFT JOIN actors a ON a.actor_id = t.assignee_id
    WHERE e.project_id = ? AND e.event_type = 'task.reassigned'
    GROUP BY e.object_id
    ORDER BY count DESC, e.object_id ASC
    LIMIT 5`).all(projectId);

  return {
    generated_at: new Date(now).toISOString(),
    project_id: projectId,
    project_name: project.name,
    assignment_sla_hours: slaHours,
    capacity,
    capacity_source: project.workload_capacity ? 'project' : 'default',
    actors,
    trend,
    analytics: {
      avg_claim_latency_hours: avgClaimLatencyHours,
      overdue_rate: assignedTotal > 0 ? Number((overdueTotal / assignedTotal).toFixed(3)) : 0,
      reassignment_count: reassignmentCount,
      top_reassigned: topReassigned,
      assigned_total: assignedTotal,
    },
    summary: {
      actors: actors.length,
      overloaded: actors.filter((actor) => actor.load_status === 'overloaded').length,
      overdue: actors.reduce((sum, actor) => sum + actor.overdue_assigned, 0),
      unassigned: unassigned.length,
      total_load: actors.reduce((sum, actor) => sum + actor.total_load, 0),
      capacity,
    },
  };
}

/**
 * 跨项目工作量总览（P9）。
 * 只读；复用单项目 workload 口径，按负载率降序汇总所有 active 项目。
 * @param {object} db
 * @param {object} query { days }
 * @returns {object} overview 响应
 */
export function buildWorkloadOverview(db, query = {}) {
  let days = Number(query.days);
  if (!Number.isFinite(days) || days <= 0) days = WORKLOAD_TREND_DEFAULT_DAYS;
  days = Math.min(Math.trunc(days), WORKLOAD_TREND_MAX_DAYS);

  const projects = listProjects(db, { status: 'active' });
  const items = projects.map((project) => {
    const view = buildWorkload(db, { project_id: project.project_id, days });
    const ratio = view.capacity > 0
      ? Number((view.summary.total_load / view.capacity).toFixed(2))
      : 0;
    return {
      project_id: view.project_id,
      project_name: view.project_name,
      capacity: view.capacity,
      capacity_source: view.capacity_source,
      assignment_sla_hours: view.assignment_sla_hours,
      total_load: view.summary.total_load,
      load_ratio: ratio,
      load_status: ratio > 1 ? 'overloaded' : ratio >= 0.5 ? 'balanced' : 'free',
      assigned_total: view.analytics.assigned_total,
      overdue_total: view.summary.overdue,
      reassignment_total: view.analytics.reassignment_count,
      overloaded_actors: view.summary.overloaded,
      unassigned: view.summary.unassigned,
      trend: view.trend,
    };
  });
  items.sort((a, b) => b.load_ratio - a.load_ratio || a.project_id.localeCompare(b.project_id));

  const totals = items.reduce((acc, item) => ({
    projects: acc.projects + 1,
    capacity: acc.capacity + item.capacity,
    total_load: acc.total_load + item.total_load,
    assigned_total: acc.assigned_total + item.assigned_total,
    overdue_total: acc.overdue_total + item.overdue_total,
    reassignment_total: acc.reassignment_total + item.reassignment_total,
    unassigned_total: acc.unassigned_total + item.unassigned,
    overloaded_projects: acc.overloaded_projects + (item.load_status === 'overloaded' ? 1 : 0),
  }), {
    projects: 0,
    capacity: 0,
    total_load: 0,
    assigned_total: 0,
    overdue_total: 0,
    reassignment_total: 0,
    unassigned_total: 0,
    overloaded_projects: 0,
  });

  return {
    generated_at: new Date().toISOString(),
    days,
    totals,
    projects: items,
  };
}
