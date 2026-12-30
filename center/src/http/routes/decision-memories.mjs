// L3 项目决策记忆的 HTTP 路由。
//
// 跟业务记录（需求/任务）分开：这一层存的是「现在定下来了什么」，
// 不是「怎么摸清楚的」（那是 L6 /experiences）。
import {
  createDecisionMemory,
  getDecisionMemory,
  importArchitectureDecisions,
  listDecisionMemories,
  listStaleDecisionMemories,
  searchDecisionMemories,
  updateDecisionMemory,
  verifyDecisionMemory,
} from '../../db/decision-memories.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/decision-memories',
    handler: ({ db, url }) => {
      const q = url.searchParams;
      if (q.get('q')) {
        return {
          status: 200,
          body: {
            items: searchDecisionMemories(db, {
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
          items: listDecisionMemories(db, {
            project_id: q.get('project_id'),
            scope: q.get('scope'),
            status: q.get('status'),
            include_superseded: q.get('include_superseded'),
            limit: q.get('limit'),
          }),
        },
      };
    },
  },
  {
    method: 'POST',
    pattern: '/decision-memories',
    handler: ({ db, body }) => ({ status: 201, body: createDecisionMemory(db, body ?? {}) }),
  },
  {
    method: 'GET',
    pattern: '/decision-memories/:id',
    handler: ({ db, params }) => ({ status: 200, body: getDecisionMemory(db, params.id) }),
  },
  {
    method: 'PATCH',
    pattern: '/decision-memories/:id',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: updateDecisionMemory(db, params.id, body ?? {}),
    }),
  },
  {
    // 确认这条决策还有效：刷新计时，不再算 stale。
    method: 'POST',
    pattern: '/decision-memories/:id/verify',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: verifyDecisionMemory(db, params.id, body?.actor),
    }),
  },
  {
    // 列出所有「可能过时」的决策，供人复核。
    method: 'GET',
    pattern: '/decision-memories-stale',
    handler: ({ db, url }) => ({
      status: 200,
      body: {
        items: listStaleDecisionMemories(db, {
          project_id: url.searchParams.get('project_id'),
          limit: url.searchParams.get('limit'),
        }),
      },
    }),
  },
  {
    // 把 trunk_items(kind='architecture_decision') 复制进决策记忆。
    // 只复制不删除：trunk_items 是 L5 权威记录。幂等，可重复调用。
    method: 'POST',
    pattern: '/decision-memories/import-from-trunk',
    handler: ({ db, body }) => ({
      status: 200,
      body: importArchitectureDecisions(db, body ?? {}),
    }),
  },
];
