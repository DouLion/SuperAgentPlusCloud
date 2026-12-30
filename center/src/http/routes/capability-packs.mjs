// 能力包的 HTTP 路由。
//
// 两种执行位置：
//   server —— 服务端执行，实际是告诉客户端「用哪个 sap_* 工具、传什么参数」
//   client —— 服务端只声明，客户端自己执行（清理本地 .tmp、读本地文件）
//
// 注意：不要跟同目录的 capabilities.mjs 混淆——那个是「Agent 能力等级」的路由。
import {
  createCapabilityPack,
  deleteCapabilityPack,
  getCapabilityPack,
  listCapabilityPacks,
  searchCapabilityPacks,
  updateCapabilityPack,
} from '../../db/capability-packs.mjs';

export const capabilityPackRoutes = [
  {
    method: 'GET',
    pattern: '/capability-packs',
    handler: ({ db, url }) => {
      const q = url.searchParams;
      if (q.get('q')) {
        return {
          status: 200,
          body: {
            items: searchCapabilityPacks(db, {
              q: q.get('q'),
              project_id: q.get('project_id'),
              limit: q.get('limit'),
            }),
          },
        };
      }
      return {
        status: 200,
        body: {
          items: listCapabilityPacks(db, {
            project_id: q.get('project_id'),
            execution: q.get('execution'),
            scope: q.get('scope'),
            status: q.get('status'),
            limit: q.get('limit'),
          }),
        },
      };
    },
  },
  {
    method: 'POST',
    pattern: '/capability-packs',
    handler: ({ db, body }) => ({ status: 201, body: createCapabilityPack(db, body ?? {}) }),
  },
  {
    method: 'GET',
    pattern: '/capability-packs/:id',
    handler: ({ db, params }) => ({ status: 200, body: getCapabilityPack(db, params.id) }),
  },
  {
    method: 'PATCH',
    pattern: '/capability-packs/:id',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: updateCapabilityPack(db, params.id, body ?? {}),
    }),
  },
  {
    method: 'DELETE',
    pattern: '/capability-packs/:id',
    handler: ({ db, params }) => ({ status: 200, body: deleteCapabilityPack(db, params.id) }),
  },
];
