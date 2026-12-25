// Memory Panel 路由（P1-brief §4）：只读记忆分层与项目记忆健康。
//
// 路由（注册前缀 /sap-cloud/api）：
// - GET /memory/layers             → center/src/db/memory-layers.json 的内容；缺失 503 MEMORY_REGISTRY_MISSING
// - GET /memory/health?project_id= → profile / layer_count / quality / gaps / generated_at
//
// 注册表路径用环境变量 SAP_MEMORY_REGISTRY 注入（测试与部署覆盖）；每次请求重新解析，
// 不做进程级缓存。只读：不写库、不调用 EntireContext / MPAC。

import { buildMemoryHealth, readMemoryRegistry } from '../../db/memory.mjs';
import {
  archiveMemory,
  buildMemoryOverview,
  buildPlatformMemoryOverview,
  exportMemory,
  fillMemoryGap,
  getMemoryPolicy,
  listLayerItems,
  searchMemory,
  setMemoryPolicy,
  supersedeMemoryItem,
} from '../../db/memory-manage.mjs';
import { assertCan, assertProjectRole } from '../../auth/policy.mjs';

/** 记忆管理动作的鉴权：能对该项目做治理动作的主体。 */
function memoryGuard(db, req, projectId, action) {
  const auth = assertCan(db, req, action, { project_id: projectId });
  assertProjectRole(db, auth, action, { project_id: projectId });
  return auth;
}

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
  {
    // 分层总览：每层存量 / 最后更新 / 缺口 / 保留策略 / 能否在 Center 里管。
    method: 'GET',
    pattern: '/memory/overview',
    handler: ({ url, db }) => buildMemoryOverview(db, {
      project_id: url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? undefined,
    }),
  },
  {
    // 跨记忆检索：主干 / 材料 / 需求 / 决定 / 任务 / 反馈 / 约定包，一次查完按层归类。
    method: 'GET',
    pattern: '/memory/search',
    handler: ({ url, db }) => searchMemory(db, {
      q: url.searchParams.get('q') ?? url.searchParams.get('keyword') ?? '',
      project_id: url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? null,
      layer: url.searchParams.get('layer') ?? '',
      limit: url.searchParams.get('limit') ?? 30,
    }),
  },
  {
    // 平台侧：跨项目记忆统计（每层总量 + 覆盖项目数）。
    method: 'GET',
    pattern: '/memory/platform-overview',
    handler: ({ db }) => buildPlatformMemoryOverview(db),
  },
  {
    // 单层内容清单：记忆域按层分子域（domain / decision / authority / …）时用。
    method: 'GET',
    pattern: '/memory/layer-items',
    handler: ({ url, db }) => listLayerItems(db, {
      layer: url.searchParams.get('layer') ?? '',
      project_id: url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? null,
      limit: url.searchParams.get('limit') ?? 200,
    }),
  },
  {
    method: 'GET',
    pattern: '/memory/policy',
    handler: ({ url, db }) => ({
      project_id: url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? '',
      policy: getMemoryPolicy(
        db,
        url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? '',
      ),
    }),
  },
  {
    method: 'PUT',
    pattern: '/memory/policy',
    handler: ({ db, body, req }) => {
      const projectId = body?.project_id ?? body?.projectId;
      memoryGuard(db, req, projectId, 'project.update');
      const saved = setMemoryPolicy(db, projectId, body?.layer_id ?? body?.layerId, body ?? {});
      return { status: 200, body: { ok: true, policy: saved } };
    },
  },
  {
    // 缺口一键补：补理由 / 补来源（只对 Center 持有的主干条目）。
    method: 'POST',
    pattern: '/memory/gaps/fill',
    handler: ({ db, body, req }) => {
      const item = db.prepare('SELECT * FROM trunk_items WHERE item_id = ?').get(body?.item_id ?? body?.itemId ?? '');
      if (!item) return { status: 404, body: { ok: false, error: `主干条目不存在：${body?.item_id ?? body?.itemId}` } };
      memoryGuard(db, req, item.project_id, 'trunk_item.update');
      return { status: 200, body: { ok: true, item: fillMemoryGap(db, body ?? {}) } };
    },
  },
  {
    // 过期标记：superseded（保留历史，不再作为当前上下文）。
    method: 'POST',
    pattern: '/memory/items/supersede',
    handler: ({ db, body, req }) => {
      const item = db.prepare('SELECT * FROM trunk_items WHERE item_id = ?').get(body?.item_id ?? body?.itemId ?? '');
      if (!item) return { status: 404, body: { ok: false, error: `主干条目不存在：${body?.item_id ?? body?.itemId}` } };
      memoryGuard(db, req, item.project_id, 'trunk_item.retire');
      return { status: 200, body: { ok: true, item: supersedeMemoryItem(db, body ?? {}) } };
    },
  },
  {
    method: 'GET',
    pattern: '/memory/export',
    handler: ({ url, db }) => exportMemory(
      db,
      url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? '',
    ),
  },
  {
    // 批量归档：按层保留策略把超期 active 主干条目标记 superseded；dry_run 只预览。
    method: 'POST',
    pattern: '/memory/archive',
    handler: ({ db, body, req }) => {
      const projectId = body?.project_id ?? body?.projectId;
      memoryGuard(db, req, projectId, 'trunk_item.retire');
      return { status: 200, body: { ok: true, ...archiveMemory(db, body ?? {}) } };
    },
  },
];
