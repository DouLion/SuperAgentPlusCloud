// Center HTTP 路由：需求、评估、决定与批量拆解（T7 归置）。

import {
  createAssessment,
  createDecision,
  createRequirement,
  getRequirement,
  listAssessments,
  listDecisions,
  listRequirementTimeline,
  listRequirements,
  updateRequirementStatus,
} from '../../db/requirements.mjs';
import { createTask, openTask, taskConcernCoverage } from '../../db/tasks.mjs';
import { judgmentSummary, listJudgments } from '../../db/judgments.mjs';
import {
  assertCan,
  assertProjectMember,
  assertProjectRole,
  resolveRequestActor,
  stampActorType,
} from '../../auth/policy.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/requirements',
    handler: ({ url, db }) => {
      const query = {};
      for (const key of ['project_id', 'status', 'kind', 'q', 'author', 'page', 'page_size', 'summary']) {
        const value = url.searchParams.get(key);
        if (value) query[key] = value;
      }
      return listRequirements(db, query);
    },
  },
  {
    method: 'POST',
    pattern: '/requirements',
    handler: ({ body, db, req }) => {
      // 非项目成员只能查看，不能提需求（管理员放行）。
      assertProjectMember(db, req, body?.project_id);
      // 提出人没填就按当前登录主体补：列表要能看出是谁提的，
      // 事件（requirement.submitted）也记同一个人。
      const actor = body ? resolveRequestActor(db, req) : null;
      if (body && !body.author && actor?.display_name) body.author = actor.display_name;
      return { status: 201, body: createRequirement(db, body) };
    },
  },

  {
    method: 'GET',
    pattern: '/requirements/:id',
    handler: ({ params, db }) => {
      const requirement = getRequirement(db, params.id);
      if (!requirement) {
        return { status: 404, body: { ok: false, error: `需求不存在：${params.id}` } };
      }
      return {
        ...requirement,
        judgments: listJudgments(db, params.id),
        judgment_summary: judgmentSummary(db, params.id),
      };
    },
  },
  {
    method: 'GET',
    pattern: '/requirements/:id/assessments',
    handler: ({ params, db }) => listAssessments(db, params.id),
  },
  {
    method: 'PATCH',
    pattern: '/requirements/:id',
    handler: ({ params, body, db, req }) => {
      const requirement = getRequirement(db, params.id);
      if (!requirement) {
        return { status: 404, body: { ok: false, error: `需求不存在：${params.id}` } };
      }
      // 改需求字段（提出人/来源等）与建需求同一道门禁：非项目成员只能看。
      // 用 assertProjectMember 而不是角色校验：管理员不受项目角色限制。
      assertProjectMember(db, req, requirement.project_id, 'project.write');
      return updateRequirementStatus(db, params.id, requirement.status, body);
    },
  },  {
    method: 'GET',
    pattern: '/requirements/:id/decisions',
    handler: ({ params, db }) => listDecisions(db, params.id),
  },
  {
    method: 'GET',
    pattern: '/requirements/:id/timeline',
    handler: ({ params, db }) => listRequirementTimeline(db, params.id),
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/assessments',
    handler: ({ params, body, db }) => ({
      status: 201,
      body: createAssessment(db, { ...body, requirement_id: params.id }),
    }),
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/decision',
    handler: ({ params, body, db, req }) => {
      const requirement = getRequirement(db, params.id);
      if (!requirement) {
        return { status: 404, body: { ok: false, error: `需求不存在：${params.id}` } };
      }
      const auth = assertCan(db, req, 'decision.confirm', { project_id: requirement.project_id });
      assertProjectRole(db, auth, 'decision.confirm', { project_id: requirement.project_id });
      const payload = { ...body, requirement_id: params.id };
      if (!payload.confirmed_by && !payload.confirmedBy && auth.actor) {
        payload.confirmed_by = auth.actor.display_name;
      }
      const decision = createDecision(db, payload);
      stampActorType(db, 'decisions', 'decision_id', decision.decision_id, auth.actor_type);
      return { status: 201, body: { ...decision, confirmed_actor_type: auth.actor_type } };
    },
  },

  {
    method: 'GET',
    pattern: '/requirements/:id/task-coverage',
    handler: ({ params, db }) => taskConcernCoverage(db, params.id),
  },

  {
    method: 'POST',
    pattern: '/requirements/:id/tasks',
    handler: ({ params, body, db }) => {
      const requirement = getRequirement(db, params.id);
      if (!requirement) {
        return { status: 404, body: { ok: false, error: `需求不存在：${params.id}` } };
      }
      const tasks = body.tasks;
      if (!Array.isArray(tasks)) {
        return { status: 400, body: { ok: false, error: '缺少必填字段：tasks（必须是数组）' } };
      }
      const createdBy = body.created_by ?? body.createdBy;
      // 批量拆解整体原子：任一条不合法则全部回滚，避免“部分已开放”的中间态。
      db.exec('BEGIN');
      try {
        const created = tasks.map((item) => {
          const task = createTask(db, {
            ...item,
            // 批量拆解不要求调用方重复提供 project_id，按需求所属项目落库。
            project_id: requirement.project_id,
            requirement_id: requirement.requirement_id,
            created_by: createdBy,
          });
          // 拆解完成即进入可认领状态。
          return openTask(db, task.task_id, { actor: createdBy, reason: '任务拆解后开放' });
        });
        db.exec('COMMIT');
        return { status: 201, body: created };
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  },
];
