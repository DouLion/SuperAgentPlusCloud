// 任务工作量视图（P7）：谁在处理、谁空闲、哪些指派超时。
// 只读；不写事件。

import { listActors } from './actors.mjs';
import { getProject, getRoleCapacities, listProjects } from './projects.mjs';
import { codedError, decodeJson } from './json.mjs';

export const WORKLOAD_CAPACITY = 5;
export const WORKLOAD_TREND_DEFAULT_DAYS = 14;
export const WORKLOAD_TREND_MAX_DAYS = 90;
export const WORKLOAD_DEFAULT_TIMEZONE = 'Asia/Shanghai';
export const WORKLOAD_GRANULARITIES = ['day', 'week', 'month'];

function parseMs(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/** 解析趋势时区：query.tz > SAP_TZ 环境变量 > 默认 Asia/Shanghai。 */
function resolveTimezone(query = {}) {
  return query.tz || query.timeZone || process.env.SAP_TZ || WORKLOAD_DEFAULT_TIMEZONE;
}

/** 把 ISO 时间转成本地日期键（YYYY-MM-DD）；无效值返回 null。 */
function dayKey(value, timeZone) {
  if (!value) return null;
  const time = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(time.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(time);
}

/** 生成最近 days 天的本地日期键，从早到晚。 */
function trendDates(days, timeZone) {
  const now = Date.now();
  const dates = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = dayKey(new Date(now - i * 24 * 60 * 60 * 1000), timeZone);
    if (key && !dates.includes(key)) dates.push(key);
  }
  return dates;
}

/** 按本地日期键聚合计数。 */
function countByDay(rows, field, timeZone) {
  const counts = new Map();
  for (const row of rows) {
    const key = dayKey(row[field], timeZone);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** 解析趋势粒度：day（默认）/ week / month。 */
function resolveGranularity(query = {}) {
  const value = String(query.granularity ?? query.group_by ?? 'day').toLowerCase();
  return WORKLOAD_GRANULARITIES.includes(value) ? value : 'day';
}

function dayParts(dayKeyValue) {
  const [year, month, day] = dayKeyValue.split('-').map(Number);
  return { year, month, day };
}

/** 本地日期所在周的周一（YYYY-MM-DD）。 */
function weekStartKey(dayKeyValue) {
  const { year, month, day } = dayParts(dayKeyValue);
  const date = new Date(Date.UTC(year, month - 1, day));
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

function bucketOf(dayKeyValue, granularity) {
  if (granularity === 'week') return weekStartKey(dayKeyValue);
  if (granularity === 'month') return dayKeyValue.slice(0, 7);
  return dayKeyValue;
}

function bucketLabel(key, granularity) {
  if (granularity === 'month') return key;
  if (granularity === 'week') return `${key.slice(5)} 周`;
  return key.slice(5);
}

/** 把逐日计数合并成日/周/月趋势，逐桶补 0。 */
function buildTrend(dailyMaps, days, granularity, timeZone) {
  const buckets = new Map();
  for (const day of trendDates(days, timeZone)) {
    const key = bucketOf(day, granularity);
    if (!buckets.has(key)) {
      buckets.set(key, {
        date: key,
        label: bucketLabel(key, granularity),
        assigned: 0,
        claimed: 0,
        submitted: 0,
        reassigned: 0,
      });
    }
  }
  for (const [field, counts] of Object.entries(dailyMaps)) {
    for (const [day, count] of counts) {
      const bucket = buckets.get(bucketOf(day, granularity));
      if (bucket) bucket[field] += count;
    }
  }
  return [...buckets.values()];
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
  const timeZone = resolveTimezone(query);
  const granularity = resolveGranularity(query);
  const slaHours = Number(project.assignment_sla_hours ?? 24);
  const capacity = Number(project.workload_capacity ?? WORKLOAD_CAPACITY);
  const roleCapacities = getRoleCapacities(db, projectId);
  const memberRoles = new Map(
    db.prepare('SELECT actor_id, roles FROM project_members WHERE project_id = ?')
      .all(projectId)
      .map((row) => [row.actor_id, decodeJson(row.roles, [])]),
  );
  // 成员容量 = 其角色容量的最大值；没有角色配置时回落到项目容量。
  const capacityFor = (actorId) => {
    const roles = memberRoles.get(actorId) ?? [];
    const values = roles
      .map((role) => roleCapacities[role])
      .filter((value) => Number.isFinite(value));
    return values.length > 0 ? Math.max(...values) : capacity;
  };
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
    const actorCapacity = capacityFor(actor.actor_id);
    const assigned = tasks.filter((task) => task.assignee_id === actor.actor_id
      && ['open', 'rework'].includes(task.status));
    const claimed = claims.filter((claim) => claim.actor_id === actor.actor_id || claim.worker_id === actor.actor_id);
    const submitted = tasks.filter((task) => task.assignee_id === actor.actor_id && task.status === 'submitted');
    const overdue = assigned.filter((task) => {
      const assignedMs = parseMs(task.assigned_at);
      return assignedMs !== null && assignedMs + slaHours * 3600000 < now;
    });
    const totalLoad = assigned.length + claimed.length + submitted.length;
    const ratio = totalLoad / actorCapacity;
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
      capacity: actorCapacity,
      load_ratio: Number(ratio.toFixed(2)),
      load_status: ratio > 1 ? 'overloaded' : ratio >= 0.5 ? 'balanced' : 'free',
      last_active: credential?.last_used_at ?? null,
      overdue_task_ids: overdue.map((task) => task.task_id),
    };
  });

  const unassigned = tasks.filter((task) => !task.assignee_id && ['open', 'rework'].includes(task.status));
  const assignedTotal = tasks.filter((task) => task.assignee_id).length;
  const overdueTotal = actors.reduce((sum, actor) => sum + actor.overdue_assigned, 0);

  const assignedByDay = countByDay(tasks, 'assigned_at', timeZone);
  const claimRows = taskIds.length > 0
    ? db.prepare(`SELECT claimed_at FROM claims WHERE task_id IN (${taskIds.map(() => '?').join(', ')})`)
      .all(...taskIds)
    : [];
  const claimedByDay = countByDay(claimRows, 'claimed_at', timeZone);
  const submissionRows = db.prepare(`SELECT s.submitted_at FROM submissions s
    JOIN tasks t ON t.task_id = s.task_id WHERE t.project_id = ?`).all(projectId);
  const submittedByDay = countByDay(submissionRows, 'submitted_at', timeZone);
  const reassignedRows = db.prepare(`SELECT occurred_at FROM events
    WHERE project_id = ? AND event_type = 'task.reassigned'`).all(projectId);
  const reassignedByDay = countByDay(reassignedRows, 'occurred_at', timeZone);
  const trend = buildTrend({
    assigned: assignedByDay,
    claimed: claimedByDay,
    submitted: submittedByDay,
    reassigned: reassignedByDay,
  }, days, granularity, timeZone);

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
  // PostgreSQL 要求 SELECT 里的非聚合列全部出现在 GROUP BY 中（SQLite 容忍这种写法）。
  // 这里按 task_id 分组，purpose / assignee_name 用 MAX() 取——同一 task_id 下它们是唯一的。
  const topReassigned = db.prepare(`SELECT e.object_id AS task_id, COUNT(*) AS count,
      MAX(t.purpose) AS purpose, MAX(a.display_name) AS assignee_name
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
    timezone: timeZone,
    granularity,
    assignment_sla_hours: slaHours,
    capacity,
    capacity_source: project.workload_capacity ? 'project' : 'default',
    role_capacities: roleCapacities,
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
  const timeZone = resolveTimezone(query);
  const granularity = resolveGranularity(query);

  const projects = listProjects(db, { status: 'active' });
  const items = projects.map((project) => {
    const view = buildWorkload(db, {
      project_id: project.project_id, days, tz: timeZone, granularity,
    });
    const ratio = view.capacity > 0
      ? Number((view.summary.total_load / view.capacity).toFixed(2))
      : 0;
    const roleCapacityValues = Object.values(view.role_capacities).map(Number);
    const roleCapacityTotal = roleCapacityValues.reduce((sum, value) => sum + value, 0);
    const roleCapacityMax = roleCapacityValues.length > 0 ? Math.max(...roleCapacityValues) : 0;
    return {
      project_id: view.project_id,
      project_name: view.project_name,
      capacity: view.capacity,
      capacity_source: view.capacity_source,
      role_capacities: view.role_capacities,
      role_capacity_total: roleCapacityTotal,
      role_capacity_max: roleCapacityMax,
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
  const sort = String(query.sort ?? 'load');
  if (sort === 'capacity') {
    items.sort((a, b) => b.role_capacity_total - a.role_capacity_total
      || b.load_ratio - a.load_ratio
      || a.project_id.localeCompare(b.project_id));
  } else {
    items.sort((a, b) => b.load_ratio - a.load_ratio || a.project_id.localeCompare(b.project_id));
  }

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
    timezone: timeZone,
    granularity,
    sort,
    totals,
    projects: items,
  };
}
