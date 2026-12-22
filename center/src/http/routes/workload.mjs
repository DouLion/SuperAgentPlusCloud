// 工作量视图路由（P7）。

import { buildWorkload } from '../../db/workload.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/workload',
    handler: ({ url, db }) => buildWorkload(db, Object.fromEntries(url.searchParams)),
  },
];
