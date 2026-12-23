// 模型授权路由：管理员给成员开「能用哪些模型」的口子，成员侧只读自己的可用模型。
// 授权是权限边界，所以写操作一律管理员专属；读取列表也限管理员，
// 成员自己看可用模型走 /llm/grants/mine。

import { resolveRequestActor } from '../../auth/policy.mjs';
import { listLlmModels } from '../../db/llm.mjs';
import {
  assertModelAllowed,
  grantModel,
  listGrantedModelIds,
  listGrants,
  revokeGrant,
} from '../../db/llm-grants.mjs';

/**
 * 管理员校验：必须是已登录主体且 is_admin = 1。
 * 未登录 401 AUTH_REQUIRED；非管理员 403 ADMIN_REQUIRED。
 * @returns {{error: object}|{auth: object}}
 */
function requireAdmin(db, req) {
  const resolved = resolveRequestActor(db, req);
  const viewer = resolved?.actor ?? null;
  if (!viewer) {
    return {
      error: {
        status: 401,
        body: { ok: false, code: 'AUTH_REQUIRED', error: '需要登录后才能管理模型授权' },
      },
    };
  }
  if (!viewer.is_admin) {
    return {
      error: {
        status: 403,
        body: { ok: false, code: 'ADMIN_REQUIRED', error: '模型授权需要管理员权限' },
      },
    };
  }
  return { auth: resolved };
}

export const ROUTES = [
  {
    // 授权列表：可按 actor_id / model_id 过滤；每行带成员姓名与模型名。
    method: 'GET',
    pattern: '/llm/grants',
    handler: ({ db, url, req }) => {
      // 查询放开给所有登录者：授权状态是公开信息，只有「改」才限管理员。
      const resolved = resolveRequestActor(db, req);
      if (!resolved) {
        return { status: 401, body: { ok: false, code: 'AUTH_REQUIRED', error: '请先登录后查看模型授权' } };
      }
      const items = listGrants(db, Object.fromEntries(url.searchParams));
      return { items, total: items.length };
    },
  },
  {
    // 当前登录者可用模型：管理员拿全部，普通成员只拿被授权的。
    method: 'GET',
    pattern: '/llm/grants/mine',
    handler: ({ db, req }) => {
      const resolved = resolveRequestActor(db, req);
      if (!resolved) {
        return {
          status: 401,
          body: { ok: false, code: 'AUTH_REQUIRED', error: '未认证：请先登录' },
        };
      }
      const actor = resolved.actor;
      const all = listLlmModels(db);
      const grantedIds = new Set(listGrantedModelIds(db, actor.actor_id));
      const items = actor.is_admin ? all : all.filter((one) => grantedIds.has(one.model_id));
      return {
        actor_id: actor.actor_id,
        is_admin: Boolean(actor.is_admin),
        items,
        total: items.length,
      };
    },
  },
  {
    // 授权：幂等，重复授权返回原记录。管理员专属。
    method: 'POST',
    pattern: '/llm/grants',
    handler: ({ db, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      const grant = grantModel(db, {
        ...(body ?? {}),
        granted_by: guard.auth.actor.actor_id,
      });
      return { status: 201, body: { grant } };
    },
  },
  {
    // 取消授权：本来没有授权也返回成功（revoked: false）。管理员专属。
    method: 'DELETE',
    pattern: '/llm/grants/:modelId/:actorId',
    handler: ({ db, params, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      const result = revokeGrant(db, params.modelId, params.actorId);
      return { status: 200, body: result };
    },
  },
  {
    // 校验某个成员能不能用某个模型：供中转站 / AI 调用前把关。
    // 管理员专属读取，避免把授权边界当公开信息。
    method: 'GET',
    pattern: '/llm/grants/:modelId/:actorId/check',
    handler: ({ db, params, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      const result = assertModelAllowed(db, params.actorId, params.modelId);
      return { status: 200, body: result };
    },
  },
];
