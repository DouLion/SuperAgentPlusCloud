// 运营洞察路由（P4 §4）：
// GET /sap-cloud/api/insights?project_id=<id|all>
// 只读聚合：评审 / 任务 / Agent / 记忆四组指标；不写 events。
// 错误码：PROJECT_NOT_FOUND（404）。
// 路由注册由主 Agent 在 center/src/http/server.mjs 统一完成。

import { buildInsights } from '../../db/insights.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/insights',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      return buildInsights(db, {
        project_id: projectId === null || projectId === '' ? undefined : projectId,
      });
    },
  },
];
