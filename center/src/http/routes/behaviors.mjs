// AI 行为习惯的 HTTP 路由。
//
// 页面上的用法：跟一个干净的 AI 对话，把「我要什么思考方式」说清楚，
// 它帮你写成一条条约束，改到满意再保存。这些约束之后会注入工作区 AI 的上下文。
import {
  createBehavior,
  deleteBehavior,
  getBehavior,
  listBehaviors,
  updateBehavior,
} from '../../db/behaviors.mjs';
import { assertProjectMember } from '../../auth/policy.mjs';
import { draftBehaviorConstraints } from '../../ai/behavior-draft.mjs';

function requireScopeActor(db, req, scope, projectId) {
  if (scope !== 'project') return null;
  return assertProjectMember(db, req, projectId, 'project.write');
}

export const behaviorRoutes = [
  {
    method: 'GET',
    pattern: '/ai/behaviors',
    handler: ({ db, url, req }) => {
      const scope = String(url.searchParams.get('scope') || 'platform');
      const projectId = String(url.searchParams.get('project_id') || '').trim();
      requireScopeActor(db, req, scope, projectId);
      return { status: 200, body: { items: listBehaviors(db, { scope, project_id: projectId }) } };
    },
  },
  {
    method: 'POST',
    pattern: '/ai/behaviors',
    handler: ({ db, body, req }) => {
      const scope = String(body?.scope || 'platform');
      const projectId = String(body?.project_id || '').trim();
      requireScopeActor(db, req, scope, projectId);
      const created = createBehavior(db, {
        ...body,
        scope,
        project_id: scope === 'project' ? projectId : undefined,
        created_by: req?.actor?.actor_id ?? body?.created_by ?? null,
      });
      return { status: 201, body: created };
    },
  },
  {
    method: 'GET',
    pattern: '/ai/behaviors/:id',
    handler: ({ db, params }) => ({ status: 200, body: getBehavior(db, params.id) }),
  },
  {
    method: 'PATCH',
    pattern: '/ai/behaviors/:id',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: updateBehavior(db, params.id, body ?? {}),
    }),
  },
  {
    method: 'DELETE',
    pattern: '/ai/behaviors/:id',
    handler: ({ db, params }) => ({ status: 200, body: deleteBehavior(db, params.id) }),
  },
  {
    // 对话式起草：干净的 AI，按用户要求补充思考约束。
    // 不落库，只返回约束，用户满意后自己调 POST/PATCH 保存。
    method: 'POST',
    pattern: '/ai/behaviors/draft',
    handler: async ({ db, body, req }) => {
      const scope = String(body?.scope || 'platform');
      const projectId = String(body?.project_id || '').trim();
      requireScopeActor(db, req, scope, projectId);
      const result = await draftBehaviorConstraints({
        history: body?.history,
        current: body?.current,
      });
      return { status: 200, body: result };
    },
  },
];
