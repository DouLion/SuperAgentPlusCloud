// Center HTTP 路由：功能清单（需求 → 功能点 → 操作手册 / 录屏）。
//
// GET    /features                 列功能
// POST   /features                 新建
// GET    /features/:id             单个
// PATCH  /features/:id             更新
// DELETE /features/:id             删除
//
// 路由注册由 server.mjs 统一完成。

import {
  createFeature,
  deleteFeature,
  getFeature,
  listFeatures,
  publicFeature,
  updateFeature,
} from '../../db/features.mjs';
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
    pattern: '/features',
    handler: ({ url, db }) => ({
      features: listFeatures(db, {
        project_id: url.searchParams.get('project_id') ?? undefined,
        requirement_id: url.searchParams.get('requirement_id') ?? undefined,
        status: url.searchParams.get('status') ?? undefined,
        q: url.searchParams.get('q') ?? undefined,
        limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
      }),
    }),
  },
  {
    method: 'POST',
    pattern: '/features',
    handler: ({ body, db, req }) => createFeature(db, withActor(db, req, body)),
  },
  {
    method: 'GET',
    pattern: '/features/:id',
    handler: ({ params, db }) => {
      const row = getFeature(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `功能不存在：${params.id}`, code: 'FEATURE_NOT_FOUND' } };
      }
      return publicFeature(row);
    },
  },
  {
    method: 'PATCH',
    pattern: '/features/:id',
    handler: ({ params, body, db, req }) => updateFeature(db, params.id, withActor(db, req, body)),
  },
  {
    method: 'DELETE',
    pattern: '/features/:id',
    handler: ({ params, body, db, req }) => {
      const payload = { ...(body ?? {}) };
      const auth = resolveRequestActor(db, req);
      if (auth?.actor && !payload.actor) payload.actor = auth.actor.actor_id;
      return { ok: deleteFeature(db, params.id, payload) };
    },
  },
];