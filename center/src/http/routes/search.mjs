// 全局搜索路由（P0 §3.3 / P0-spec §4.3）：GET /sap-cloud/api/search?q=&project_id=&limit=&offset=
// 错误码：SEARCH_QUERY_REQUIRED / SEARCH_QUERY_TOO_LONG（400）、
// PROJECT_NOT_FOUND / ACTOR_NOT_FOUND（404）、ACTOR_INACTIVE（403）。

import { searchCenter } from '../../db/search.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/search',
    handler: ({ url, db }) => {
      const query = {};
      for (const key of ['q', 'project_id', 'actor_id', 'limit', 'offset']) {
        const value = url.searchParams.get(key);
        if (value !== null && value !== '') query[key] = value;
      }
      return searchCenter(db, query);
    },
  },
];
