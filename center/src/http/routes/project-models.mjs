// Center HTTP 路由：项目模型清单（docs/05_phase2b_规格.md §3）。
//
//   GET   /project-models?project_id=<prj_…>&kind=<枚举>&q=<关键词>&limit=<≤20>
//   GET   /project-models/:id?project_id=<prj_…>
//   POST  /project-models
//   PATCH /project-models/:id
//
// GET 是只读接口（给 AI 宿主）：不写 events、不发 command_id；清单不返回
// inputs / outputs / conventions，避免一次拉全量撑爆上下文，细节走详情接口。
// POST / PATCH 是写入接口（给人 / Web）：项目成员 + 主体必须是人员，且写 events。

import {
  callerNameIndex,
  createProjectModel,
  getProjectModel,
  listProjectModels,
  publicProjectModel,
  publicProjectModelSummary,
  updateProjectModel,
} from '../../db/project-models.mjs';
import { assertHumanProjectWriter } from '../../auth/policy.mjs';

const MAX_LIMIT = 20;

/** 读正整数，非法或缺失用默认值。 */
function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/project-models',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      const limit = Math.min(positiveInt(url.searchParams.get('limit'), MAX_LIMIT), MAX_LIMIT);
      const rows = listProjectModels(db, {
        project_id: projectId,
        kind: url.searchParams.get('kind') || undefined,
        q: url.searchParams.get('q') || undefined,
        limit,
      });
      const names = callerNameIndex(db, projectId);
      // 多取一条判断截断，避免额外 COUNT。
      const items = rows.slice(0, limit).map((row) => publicProjectModelSummary(row, db, names));
      return { status: 200, body: { items, truncated: rows.length > items.length, limit } };
    },
  },
  {
    method: 'GET',
    pattern: '/project-models/:id',
    handler: ({ params, url, db }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      // 跨项目查询与不存在返回同一个错误码，不泄露存在性。
      const row = getProjectModel(db, params.id, projectId);
      if (!row) {
        return { status: 404, body: { ok: false, code: 'MODEL_NOT_FOUND', error: `模型不存在：${params.id}` } };
      }
      return { status: 200, body: publicProjectModel(row, db) };
    },
  },
  {
    method: 'POST',
    pattern: '/project-models',
    handler: ({ body, db, req }) => {
      const projectId = body?.project_id ?? body?.projectId;
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      // 门禁：项目成员 + 人员主体；agent / service 返回 403 HUMAN_ACTION_REQUIRED，不写库。
      const writer = assertHumanProjectWriter(db, req, projectId);
      return {
        status: 201,
        body: createProjectModel(db, { ...body, created_by: body.created_by ?? body.createdBy ?? writer.actor_id }),
      };
    },
  },
  {
    method: 'PATCH',
    pattern: '/project-models/:id',
    handler: ({ params, body, db, req }) => {
      const row = getProjectModel(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, code: 'MODEL_NOT_FOUND', error: `模型不存在：${params.id}` } };
      }
      const writer = assertHumanProjectWriter(db, req, row.project_id);
      return { status: 200, body: updateProjectModel(db, params.id, { ...body, actor: writer.actor_id }) };
    },
  },
];
