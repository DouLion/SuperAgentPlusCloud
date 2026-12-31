// L2 协作记忆（MPAC）的 HTTP 路由。
//
// 解决「两个人同时改一个文件谁都不知道」：
//   begin_task 公告意图 → check_overlap 查冲突 → 干活 → submit_change → yield_task 释放
import {
  beginTaskIntent,
  checkOverlap,
  expireTaskIntents,
  getTaskIntent,
  heartbeatTaskIntent,
  listTaskIntents,
  workspaceState,
  yieldTaskIntent,
} from '../../db/mpac.mjs';
import { saveWorkspaceSnapshot } from '../../db/workspace-snapshots.mjs';

export const mpacRoutes = [
  {
    method: 'GET',
    pattern: '/mpac/intents',
    handler: ({ db, url }) => ({
      status: 200,
      body: {
        items: listTaskIntents(db, {
          project_id: url.searchParams.get('project_id'),
          workspace_dir: url.searchParams.get('workspace_dir'),
          actor_id: url.searchParams.get('actor_id'),
          status: url.searchParams.get('status'),
          limit: url.searchParams.get('limit'),
        }),
      },
    }),
  },
  {
    // 开工公告：同一 workspace 下同一 actor 的旧意图自动释放
    method: 'POST',
    pattern: '/mpac/begin',
    handler: ({ db, body }) => ({ status: 201, body: beginTaskIntent(db, body ?? {}) }),
  },
  {
    // 冲突检查：给定文件列表，返回同一 workspace 下其他人的重叠 + 工作区事实
    method: 'POST',
    pattern: '/mpac/check-overlap',
    handler: ({ db, body }) => ({ status: 200, body: checkOverlap(db, body ?? {}) }),
  },
  {
    // 工作区事实上报：客户端把 git status / branch / head 报上来
    method: 'POST',
    pattern: '/mpac/workspace-snapshot',
    handler: ({ db, body }) => ({ status: 201, body: saveWorkspaceSnapshot(db, body ?? {}) }),
  },
  {
    // 只看工作区事实，不查重叠
    method: 'GET',
    pattern: '/mpac/workspace-state',
    handler: ({ db, url }) => {
      const workspaceDir = url.searchParams.get('workspace_dir');
      if (!workspaceDir) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：workspace_dir' } };
      }
      return { status: 200, body: workspaceState(db, workspaceDir) };
    },
  },
  {
    method: 'GET',
    pattern: '/mpac/intents/:id',
    handler: ({ db, params }) => ({ status: 200, body: getTaskIntent(db, params.id) }),
  },
  {
    // 心跳续租
    method: 'POST',
    pattern: '/mpac/intents/:id/heartbeat',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: heartbeatTaskIntent(db, params.id, body ?? {}),
    }),
  },
  {
    // 释放（MPAC yield_task）
    method: 'POST',
    pattern: '/mpac/intents/:id/yield',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: yieldTaskIntent(db, params.id, body ?? {}),
    }),
  },
  {
    // 清理过期意图（定时任务或手动调用）
    method: 'POST',
    pattern: '/mpac/expire',
    handler: ({ db }) => ({ status: 200, body: expireTaskIntents(db) }),
  },
];
