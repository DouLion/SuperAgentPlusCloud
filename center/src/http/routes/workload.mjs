// 工作量视图路由（P7）。

import { buildWorkload, buildWorkloadOverview } from '../../db/workload.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/workload/overview',
    handler: ({ url, db }) => buildWorkloadOverview(db, Object.fromEntries(url.searchParams)),
  },
  {
    method: 'GET',
    pattern: '/workload',
    handler: ({ url, db }) => buildWorkload(db, Object.fromEntries(url.searchParams)),
  },
];
