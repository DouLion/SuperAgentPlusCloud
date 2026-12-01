// Center HTTP 路由：方向性需求的判断点。
// 判断点只记录逐条裁决，不改变需求的评估与决定本身；决定门禁在 requirements 存储层。

import {
  addJudgment,
  addJudgments,
  deleteJudgment,
  judgePoint,
  judgmentSummary,
  listJudgments,
} from '../../db/judgments.mjs';
import { getRequirement } from '../../db/requirements.mjs';

function requireRequirement(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) {
    return { status: 404, body: { ok: false, error: `需求不存在：${requirementId}` } };
  }
  return requirement;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/requirements/:id/judgments',
    handler: ({ db, params }) => {
      const requirement = requireRequirement(db, params.id);
      if (requirement?.status === 404) return requirement;
      return {
        requirement_id: params.id,
        summary: judgmentSummary(db, params.id),
        items: listJudgments(db, params.id),
      };
    },
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/judgments',
    handler: ({ db, params, body }) => {
      const requirement = requireRequirement(db, params.id);
      if (requirement?.status === 404) return requirement;
      const createdBy = body.created_by ?? body.createdBy;

      // 支持单条 {text} 与批量 {items:[...]} 两种写法；批量整体原子。
      if (Array.isArray(body.items)) {
        db.exec('BEGIN');
        try {
          const items = addJudgments(db, params.id, body.items, { created_by: createdBy });
          db.exec('COMMIT');
          return { status: 201, body: { requirement_id: params.id, items } };
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }

      const created = addJudgment(db, {
        ...body,
        requirement_id: params.id,
        created_by: createdBy,
      });
      return { status: 201, body: created };
    },
  },
  {
    method: 'POST',
    pattern: '/judgment-points/:id/judge',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: judgePoint(db, params.id, body),
    }),
  },
  {
    method: 'DELETE',
    pattern: '/judgment-points/:id',
    handler: ({ db, params, body }) => ({
      status: 200,
      body: deleteJudgment(db, params.id, body ?? {}),
    }),
  },
];
