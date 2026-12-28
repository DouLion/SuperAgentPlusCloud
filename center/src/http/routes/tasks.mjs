// Center HTTP 路由：任务、认领、租约与提交。

import {
  assignTask,
  batchAssignTasks,
  createTask,
  getTask,
  getTaskAttribution,
  getTaskAttributions,
  listTasks,
  openTask,
  taskProgressOverview,
  updateTaskSimple,
  updateTaskProgress,
} from '../../db/tasks.mjs';
import {
  claimTask,
  expireLeases,
  heartbeatClaim,
  listClaims,
  releaseClaim,
  releaseTask,
} from '../../db/claims.mjs';
import { createSubmission, listSubmissions } from '../../db/submissions.mjs';
import { resolveRequestActor } from '../../auth/policy.mjs';
import { assertProjectMember } from '../../auth/policy.mjs';

/** 读路径惰性回收过期租约，保证返回的是生效状态。 */
function sweep(db, projectId) {
  try {
    expireLeases(db, projectId ? { project_id: projectId } : {});
  } catch {
    // 回收失败不应阻断读取。
  }
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/tasks',
    handler: ({ url, db }) => {
      const query = {};
      // assignee_id 供"我名下的任务"过滤；page/page_size 交 paginate 处理。
      for (const key of ['project_id', 'status', 'requirement_id', 'assignee_id', 'page', 'page_size']) {
        const value = url.searchParams.get(key);
        if (value) query[key] = value;
      }
      sweep(db, query.project_id);
      return listTasks(db, query);
    },
  },
  {
    method: 'POST',
    pattern: '/tasks',
    handler: ({ body, db, req }) => {
      // 非项目成员只能查看，不能建任务/拆解（管理员放行）。
      assertProjectMember(db, req, body?.project_id);
      const task = createTask(db, body);
      return {
        status: 201,
        body: task.status === 'draft'
          ? openTask(db, task.task_id, { actor: body.created_by })
          : task,
      };
    },
  },
  {
    method: 'GET',
    pattern: '/tasks/:id',
    handler: ({ params, db }) => {
      sweep(db);
      const task = getTask(db, params.id);
      if (!task) {
        return { status: 404, body: { ok: false, error: `任务不存在：${params.id}` } };
      }
      return task;
    },
  },
  {
    method: 'PATCH',
    pattern: '/tasks/:id',
    handler: ({ params, body, db }) => updateTaskSimple(db, params.id, body ?? {}),
  },
  {
    method: 'POST',
    pattern: '/tasks/:id/assign',
    handler: ({ params, body, db, req }) => {
      const task = getTask(db, params.id);
      if (!task) {
        return { status: 404, body: { ok: false, error: `任务不存在：${params.id}` } };
      }
      // 指派是项目写动作：非项目成员不能派任务（管理员放行）
      assertProjectMember(db, req, task.project_id, 'task.assign');
      return assignTask(db, params.id, body ?? {});
    },
  },
  {
    method: 'GET',
    pattern: '/tasks/:id/attribution',
    handler: ({ params, db }) => getTaskAttribution(db, params.id),
  },
  {
    // 任务进度总览：按状态分组 + 平均进度 + 「已认领但进度为 0」的卡住清单。
    method: 'GET',
    pattern: '/task-progress',
    handler: ({ url, db }) => taskProgressOverview(db, {
      project_id: url.searchParams.get('project_id') ?? undefined,
      actor_id: url.searchParams.get('actor_id') ?? undefined,
    }),
  },
  {
    // 更新单个任务进度（完成度），与流程态 status 正交。
    method: 'PATCH',
    pattern: '/tasks/:id/progress',
    handler: ({ params, body, db, req }) => {
      const auth = resolveRequestActor(db, req);
      const payload = { ...(body ?? {}) };
      if (auth?.actor && !payload.actor) payload.actor = auth.actor.actor_id;
      return updateTaskProgress(db, params.id, payload);
    },
  },
  {
    method: 'POST',
    pattern: '/tasks/batch-assign',
    handler: ({ body, db, req }) => {
      const taskIds = body?.task_ids ?? body?.taskIds ?? [];
      // 批量指派：逐个校验项目成员身份（跨项目批量时按各自项目校验）
      for (const taskId of Array.isArray(taskIds) ? taskIds : []) {
        const task = getTask(db, taskId);
        if (task) assertProjectMember(db, req, task.project_id, 'task.assign');
      }
      return batchAssignTasks(db, taskIds, body ?? {});
    },
  },
  {
    method: 'POST',
    pattern: '/tasks/attribution',
    handler: ({ body, db }) => ({ items: getTaskAttributions(db, body?.task_ids ?? body?.taskIds ?? []) }),
  },
  {
    method: 'POST',
    pattern: '/tasks/:id/claim',
    handler: ({ params, body, db, req }) => {
      const task = getTask(db, params.id);
      if (!task) return { status: 404, body: { ok: false, error: `任务不存在：${params.id}` } };
      // 非项目成员不能认领任务（管理员放行）。
      assertProjectMember(db, req, task.project_id, 'claim');
      return {
        status: 201,
        body: claimTask(db, params.id, body.actor_id ?? body.actorId ?? body.worker_id ?? body.workerId, {
          role: body.role,
          ttl_seconds: body.ttl_seconds ?? body.ttlSeconds,
          worker_id: body.worker_id ?? body.workerId,
        }),
      };
    },
  },
  {
    method: 'POST',
    pattern: '/tasks/:id/join',
    handler: ({ params, body, db }) => ({
      status: 201,
      body: claimTask(db, params.id, body.actor_id ?? body.actorId ?? body.worker_id ?? body.workerId, {
        role: 'collaborator',
        ttl_seconds: body.ttl_seconds ?? body.ttlSeconds,
      }),
    }),
  },
  {
    method: 'POST',
    pattern: '/tasks/:id/release',
    handler: ({ params, body, db }) => ({
      status: 201,
      body: releaseTask(db, params.id, body.actor_id ?? body.actorId ?? body.worker_id ?? body.workerId),
    }),
  },
  {
    method: 'POST',
    pattern: '/tasks/:id/heartbeat',
    handler: ({ params, body, db }) => {
      const claims = listClaims(db, params.id);
      const actor = body.actor_id ?? body.actorId ?? body.worker_id ?? body.workerId;
      const active = claims.find((row) => row.status === 'active'
        && (row.actor_id === actor || row.worker_id === actor));
      if (!active) {
        return { status: 404, body: { ok: false, code: 'CLAIM_NOT_FOUND', error: '该主体在此任务上没有活跃认领' } };
      }
      return {
        status: 200,
        body: heartbeatClaim(db, active.claim_id, actor, { ttl_seconds: body.ttl_seconds ?? body.ttlSeconds }),
      };
    },
  },
  {
    method: 'POST',
    pattern: '/claims/:id/heartbeat',
    handler: ({ params, body, db }) => ({
      status: 200,
      body: heartbeatClaim(db, params.id, body.actor_id ?? body.actorId ?? body.worker_id ?? body.workerId, {
        ttl_seconds: body.ttl_seconds ?? body.ttlSeconds,
      }),
    }),
  },
  {
    method: 'POST',
    pattern: '/claims/:id/release',
    handler: ({ params, body, db }) => ({
      status: 200,
      body: releaseClaim(db, params.id, body.actor_id ?? body.actorId ?? body.worker_id ?? body.workerId, {
        reason: body.reason,
      }),
    }),
  },
  {
    method: 'GET',
    pattern: '/tasks/:id/claims',
    handler: ({ params, db }) => {
      sweep(db);
      return listClaims(db, params.id);
    },
  },
  {
    method: 'POST',
    pattern: '/leases/sweep',
    handler: ({ body, db }) => ({
      status: 200,
      body: { expired: expireLeases(db, { project_id: body?.project_id ?? body?.projectId }) },
    }),
  },
  {
    method: 'GET',
    pattern: '/tasks/:id/submissions',
    handler: ({ params, db }) => {
      if (!getTask(db, params.id)) {
        return { status: 404, body: { ok: false, error: `任务不存在：${params.id}` } };
      }
      return listSubmissions(db, { task_id: params.id });
    },
  },
  {
    method: 'POST',
    pattern: '/tasks/:id/submissions',
    handler: ({ params, body, db, req }) => {
      const task = getTask(db, params.id);
      if (!task) return { status: 404, body: { ok: false, error: `任务不存在：${params.id}` } };
      // 非项目成员不能提交成果（管理员放行）。
      assertProjectMember(db, req, task.project_id, 'submit');
      return { status: 201, body: createSubmission(db, { ...body, task_id: params.id }) };
    },
  },
];
