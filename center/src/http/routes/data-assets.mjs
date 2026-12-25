// Center HTTP 路由：数据资产登记（大数据只记位置）。
//
// GET    /data-assets              列数据资产
// POST   /data-assets              登记
// GET    /data-assets/:id          单个
// PATCH  /data-assets/:id          更新
// DELETE /data-assets/:id          删除
//
// 路由注册由 server.mjs 统一完成。

import {
  createDataAsset,
  deleteDataAsset,
  getDataAsset,
  listDataAssets,
  publicDataAsset,
  updateDataAsset,
} from '../../db/data-assets.mjs';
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
    pattern: '/data-assets',
    handler: ({ url, db }) => ({
      assets: listDataAssets(db, {
        scope: url.searchParams.get('scope') ?? undefined,
        project_id: url.searchParams.get('project_id') ?? undefined,
        kind: url.searchParams.get('kind') ?? undefined,
        q: url.searchParams.get('q') ?? undefined,
        enabled: url.searchParams.has('enabled') ? url.searchParams.get('enabled') !== 'false' : undefined,
        limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
      }),
    }),
  },
  {
    method: 'POST',
    pattern: '/data-assets',
    handler: ({ body, db, req }) => createDataAsset(db, withActor(db, req, body)),
  },
  {
    method: 'GET',
    pattern: '/data-assets/:id',
    handler: ({ params, db }) => {
      const row = getDataAsset(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `数据资产不存在：${params.id}`, code: 'DATA_ASSET_NOT_FOUND' } };
      }
      return publicDataAsset(row);
    },
  },
  {
    method: 'PATCH',
    pattern: '/data-assets/:id',
    handler: ({ params, body, db, req }) => updateDataAsset(db, params.id, withActor(db, req, body)),
  },
  {
    method: 'DELETE',
    pattern: '/data-assets/:id',
    handler: ({ params, body, db, req }) => {
      const payload = { ...(body ?? {}) };
      const auth = resolveRequestActor(db, req);
      if (auth?.actor && !payload.actor) payload.actor = auth.actor.actor_id;
      return { ok: deleteDataAsset(db, params.id, payload) };
    },
  },
];