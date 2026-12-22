// Memory Panel 路由（P1-brief §4）：只读记忆分层与项目记忆健康。
//
// 路由（注册前缀 /sap-cloud/api）：
// - GET /memory/layers             → docs/memory-layers.json 的内容；缺失 503 MEMORY_REGISTRY_MISSING
// - GET /memory/health?project_id= → profile / layer_count / quality / gaps / generated_at
//
// 注册表路径用环境变量 SAP_MEMORY_REGISTRY 注入（测试与部署覆盖）；每次请求重新解析，
// 不做进程级缓存。只读：不写库、不调用 EntireContext / MPAC。

import { buildMemoryHealth, readMemoryRegistry } from '../../db/memory.mjs';

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/memory/layers',
    handler: () => readMemoryRegistry(),
  },
  {
    method: 'GET',
    pattern: '/memory/health',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id')
        ?? url.searchParams.get('projectId')
        ?? undefined;
      return buildMemoryHealth(db, { project_id: projectId });
    },
  },
];
