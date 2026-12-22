// Today 路由（P0 §3.1 / P0-spec §4.1）：单项目聚合「需要我处理、受阻、待检查影响、Agent 活动」。
// 只读接口；错误码：TODAY_PROJECT_REQUIRED / TODAY_ACTOR_REQUIRED（400）、
// PROJECT_NOT_FOUND / ACTOR_NOT_FOUND（404）、ACTOR_INACTIVE（403）。

import { buildToday } from '../../db/today.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/today',
    handler: ({ url, db }) => {
      const query = {};
      for (const key of ['project_id', 'actor_id', 'limit', 'offset']) {
        const value = url.searchParams.get(key);
        if (value !== null && value !== '') query[key] = value;
      }
      return buildToday(db, query);
    },
  },
];
