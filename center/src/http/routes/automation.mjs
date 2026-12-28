// Center HTTP 路由：自动化任务（定时运行 / 临时手动运行，平台侧与项目侧）。

import {
  createAutomationTask,
  deleteAutomationTask,
  getAutomationTask,
  listAutomationRuns,
  listAutomationTasks,
  updateAutomationTask,
} from '../../db/automation.mjs';
import { assertCan, assertProjectMember, resolveRequestActor } from '../../auth/policy.mjs';
import { codedError } from '../../db/json.mjs';
import { describeSchedule, parseSchedule, upcomingRuns } from '../../schedule/rrule.mjs';
import { runAutomationTask } from '../../schedule/runner.mjs';

/** 按任务归属做写入门禁：项目侧要项目成员，平台侧要能写。 */
function assertTaskWriter(db, req, input) {
  const scope = String(input?.scope ?? 'project');
  if (scope === 'project') {
    assertProjectMember(db, req, String(input?.project_id ?? ''));
    return;
  }
  assertCan(db, req, 'write');
}

function requireTask(db, taskId) {
  const task = getAutomationTask(db, taskId);
  if (!task) throw codedError('AUTOMATION_TASK_NOT_FOUND', `自动化任务不存在：${taskId}`, 404);
  return task;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/automation/tasks',
    handler: ({ url, db }) => {
      const query = {};
      for (const key of ['scope', 'project_id', 'execution_mode', 'enabled', 'q', 'page', 'page_size']) {
        const value = url.searchParams.get(key);
        if (value !== null && value !== '') query[key] = value;
      }
      return listAutomationTasks(db, query);
    },
  },
  {
    method: 'POST',
    pattern: '/automation/tasks',
    handler: ({ body, db, req }) => {
      assertTaskWriter(db, req, body);
      const task = createAutomationTask(db, { ...body, created_by: body?.created_by ?? 'legacy' });
      return { status: 201, body: task };
    },
  },
  {
    method: 'GET',
    pattern: '/automation/tasks/:id',
    handler: ({ params, db }) => {
      const task = requireTask(db, params.id);
      return { ...task, runs: listAutomationRuns(db, { task_id: task.task_id, page: 1, page_size: 10 }) };
    },
  },
  {
    method: 'PATCH',
    pattern: '/automation/tasks/:id',
    handler: ({ params, body, db, req }) => {
      const task = requireTask(db, params.id);
      assertTaskWriter(db, req, { scope: task.scope, project_id: task.project_id });
      return updateAutomationTask(db, task.task_id, { ...body, actor_id: body?.actor_id ?? 'legacy' });
    },
  },
  {
    method: 'DELETE',
    pattern: '/automation/tasks/:id',
    handler: ({ params, db, req }) => {
      const task = requireTask(db, params.id);
      assertTaskWriter(db, req, { scope: task.scope, project_id: task.project_id });
      return deleteAutomationTask(db, task.task_id);
    },
  },
  {
    // 立即运行一次：定时任务与手动任务都允许（定时任务这一次不改动下次执行时间）
    method: 'POST',
    pattern: '/automation/tasks/:id/run',
    handler: ({ params, db, req }) => {
      const task = requireTask(db, params.id);
      assertTaskWriter(db, req, { scope: task.scope, project_id: task.project_id });
      if (task.execution_mode === 'scheduled' && !task.rrule) {
        throw codedError('AUTOMATION_RRULE_REQUIRED', '定时任务缺少执行时间，无法运行', 400);
      }
      const { run, session } = runAutomationTask(db, task, {
        triggerType: 'manual',
        actorId: resolveRequestActor(db, req)?.actor?.actor_id ?? null,
      });
      return { status: 202, body: { ok: true, run, session } };
    },
  },
  {
    method: 'GET',
    pattern: '/automation/tasks/:id/runs',
    handler: ({ params, url, db }) => {
      requireTask(db, params.id);
      const query = { task_id: params.id };
      for (const key of ['status', 'page', 'page_size']) {
        const value = url.searchParams.get(key);
        if (value !== null && value !== '') query[key] = value;
      }
      return listAutomationRuns(db, query);
    },
  },
  {
    // 建任务前先看规则对不对：给出接下来几次触发时刻与人类可读摘要
    method: 'POST',
    pattern: '/automation/preview',
    handler: ({ body }) => {
      const rule = parseSchedule(body?.rrule ?? '', { timezone: body?.timezone });
      const count = Math.min(Math.max(Number(body?.count ?? 5), 1), 20);
      const runs = upcomingRuns(rule, { count });
      return {
        summary: describeSchedule(rule),
        timezone: rule.timezone,
        next: runs.map((one) => one.toISOString()),
      };
    },
  },
];
