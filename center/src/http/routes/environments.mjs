// Center HTTP 路由：部署环境（客户服务器地址、账号、远程方式）。
//
// GET    /environments             列环境（脱敏）
// POST   /environments             登记
// GET    /environments/:id         单个（脱敏）
// PATCH  /environments/:id         更新
// DELETE /environments/:id         删除
//
// 安全：凭据加密存库，接口永远只返回 credential_hint / remote_hint，
// 拿不到真密码。需要真值只能走服务端内部调用（getEnvironmentSecrets）。
//
// 路由注册由 server.mjs 统一完成。

import {
  createEnvironment,
  deleteEnvironment,
  getEnvironment,
  listEnvironments,
  publicEnvironment,
  updateEnvironment,
} from '../../db/environments.mjs';
import { resolveRequestActor } from '../../auth/policy.mjs';

function withActor(db, req, body) {
  const payload = { ...(body ?? {}) };
  const auth = resolveRequestActor(db, req);
  if (auth?.actor && !payload.created_by && !payload.createdBy) {
    payload.created_by = auth.actor.actor_id;
  }
  if (auth?.actor && !payload.updated_by && !payload.updatedBy) {
    payload.updated_by = auth.actor.actor_id;
  }
  return payload;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/environments',
    handler: ({ url, db }) => ({
      environments: listEnvironments(db, {
        scope: url.searchParams.get('scope') ?? undefined,
        project_id: url.searchParams.get('project_id') ?? undefined,
        is_current: url.searchParams.has('is_current')
          ? url.searchParams.get('is_current') !== 'false'
          : undefined,
      }),
    }),
  },
  {
    method: 'POST',
    pattern: '/environments',
    handler: ({ body, db, req }) => createEnvironment(db, withActor(db, req, body)),
  },
  {
    method: 'GET',
    pattern: '/environments/:id',
    handler: ({ params, db }) => {
      const row = getEnvironment(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `部署环境不存在：${params.id}`, code: 'ENVIRONMENT_NOT_FOUND' } };
      }
      return publicEnvironment(row);
    },
  },
  {
    method: 'PATCH',
    pattern: '/environments/:id',
    handler: ({ params, body, db, req }) => updateEnvironment(db, params.id, withActor(db, req, body)),
  },
  {
    method: 'DELETE',
    pattern: '/environments/:id',
    handler: ({ params, body, db, req }) => {
      const payload = { ...(body ?? {}) };
      const auth = resolveRequestActor(db, req);
      if (auth?.actor && !payload.actor) payload.actor = auth.actor.actor_id;
      return { ok: deleteEnvironment(db, params.id, payload) };
    },
  },
];