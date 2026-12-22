// 任务工作量视图（P7）：谁在处理、谁空闲、哪些指派超时。
// 只读；不写事件。

import { listActors } from './actors.mjs';
import { getProject } from './projects.mjs';
import { codedError } from './json.mjs';

export const WORKLOAD_CAPACITY = 5;

function parseMs(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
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
    const ratio = totalLoad / WORKLOAD_CAPACITY;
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
      capacity: WORKLOAD_CAPACITY,
      load_ratio: Number(ratio.toFixed(2)),
      load_status: ratio > 1 ? 'overloaded' : ratio >= 0.5 ? 'balanced' : 'free',
      last_active: credential?.last_used_at ?? null,
      overdue_task_ids: overdue.map((task) => task.task_id),
    };
  });

  const unassigned = tasks.filter((task) => !task.assignee_id && ['open', 'rework'].includes(task.status));
  return {
    generated_at: new Date(now).toISOString(),
    project_id: projectId,
    project_name: project.name,
    assignment_sla_hours: slaHours,
    actors,
    summary: {
      actors: actors.length,
      overloaded: actors.filter((actor) => actor.load_status === 'overloaded').length,
      overdue: actors.reduce((sum, actor) => sum + actor.overdue_assigned, 0),
      unassigned: unassigned.length,
      total_load: actors.reduce((sum, actor) => sum + actor.total_load, 0),
    },
  };
}
