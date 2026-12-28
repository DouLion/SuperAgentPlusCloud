// Center HTTP 路由：项目术语表（docs/05_phase2b_规格.md §3）。
//
//   GET   /glossary?project_id=<prj_…>&scope=<project|team|industry>&topic=<主题>&q=<关键词>&limit=<≤20>
//   POST  /glossary
//   PATCH /glossary/:id
//
// GET 是只读接口（给 AI 宿主）：不写 events、不发 command_id。
// POST / PATCH 是写入接口（给人 / Web）：项目成员 + 主体必须是人员，且写 events。

import {
  createGlossaryTerm,
  getGlossaryTerm,
  listGlossaryTerms,
  publicGlossaryTerm,
  updateGlossaryTerm,
} from '../../db/glossary.mjs';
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
    pattern: '/glossary',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      const limit = Math.min(positiveInt(url.searchParams.get('limit'), MAX_LIMIT), MAX_LIMIT);
      const rows = listGlossaryTerms(db, {
        project_id: projectId,
        scope: url.searchParams.get('scope') || undefined,
        topic: url.searchParams.get('topic') || undefined,
        q: url.searchParams.get('q') || undefined,
        limit,
      });
      // 多取一条判断截断，避免额外 COUNT。
      const items = rows.slice(0, limit).map(publicGlossaryTerm);
      return { status: 200, body: { items, truncated: rows.length > items.length, limit } };
    },
  },
  {
    method: 'POST',
    pattern: '/glossary',
    handler: ({ body, db, req }) => {
      const projectId = body?.project_id ?? body?.projectId;
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      // 门禁：项目成员 + 人员主体；agent / service 返回 403 HUMAN_ACTION_REQUIRED，不写库。
      const writer = assertHumanProjectWriter(db, req, projectId);
      return {
        status: 201,
        body: createGlossaryTerm(db, { ...body, created_by: body.created_by ?? body.createdBy ?? writer.actor_id }),
      };
    },
  },
  {
    method: 'PATCH',
    pattern: '/glossary/:id',
    handler: ({ params, body, db, req }) => {
      const row = getGlossaryTerm(db, params.id);
      if (!row) {
        return {
          status: 404,
          body: { ok: false, code: 'GLOSSARY_TERM_NOT_FOUND', error: `术语不存在：${params.id}` },
        };
      }
      const writer = assertHumanProjectWriter(db, req, row.project_id);
      return { status: 200, body: updateGlossaryTerm(db, params.id, { ...body, actor: writer.actor_id }) };
    },
  },
];
