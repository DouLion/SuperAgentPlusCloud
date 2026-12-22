// Center HTTP 路由：快速改动（P0 §3.4）。
// 主 Agent 在 center/src/http/server.mjs 里注册：ROUTES 追加 ...QUICK_CHANGE_ROUTES。

import { createQuickChange } from '../../db/quick-changes.mjs';

export const QUICK_CHANGE_ROUTES = [
  {
    method: 'POST',
    pattern: '/quick-changes',
    handler: ({ body, db }) => ({
      status: 201,
      body: createQuickChange(db, body),
    }),
  },
];
