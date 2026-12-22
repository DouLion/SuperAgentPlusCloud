// Agent 控制台路由（P3 §4）：
// GET /sap-cloud/api/agents/overview?project_id=<id|all>
// 只读聚合：主体在线 / 卡住任务 / 统计 / 可选 MPAC 摘要；不写 events。
// 错误码：PROJECT_NOT_FOUND（404）。
// 路由注册由主 Agent 在 center/src/http/server.mjs 统一完成。

import { buildAgentOverview } from '../../db/agents.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/agents/overview',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      return buildAgentOverview(db, {
        project_id: projectId === null || projectId === '' ? undefined : projectId,
      });
    },
  },
];
