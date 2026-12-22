// Center HTTP 路由：真实使用反馈（P5 §3）。
// POST /feedback、GET /feedback、GET /feedback/:id、PATCH /feedback/:id、
// POST /feedback/:id/convert、GET /feedback/stats。
// 路由注册由主 Agent 在 center/src/http/server.mjs 统一完成。

import {
  convertFeedback,
  createFeedback,
  feedbackStats,
  getFeedbackDetail,
  listFeedback,
  updateFeedback,
} from '../../db/feedback.mjs';
import { resolveRequestActor } from '../../auth/policy.mjs';

const FORBIDDEN_CREATE_FIELDS = [
  'status', 'linked_requirement_id', 'linkedRequirementId',
  'linked_task_id', 'linkedTaskId', 'triaged_by', 'triagedBy',
  'triaged_at', 'triagedAt', 'resolution_note', 'resolutionNote',
  'created_at', 'createdAt', 'feedback_id', 'feedbackId',
];

function withAuthenticatedActor(db, req, body) {
  const payload = { ...(body ?? {}) };
  const auth = resolveRequestActor(db, req);
  if (auth?.actor) payload.actor_id = auth.actor.actor_id;
  return payload;
}

/** 从 query string 取反馈相关参数（缺省不传，避免空串被当作过滤值）。 */
function feedbackQuery(url) {
  const query = {};
  for (const key of ['project_id', 'kind', 'status', 'severity', 'actor_id', 'q', 'days']) {
    const value = url.searchParams.get(key);
    if (value !== null && value !== '') query[key] = value;
  }
  for (const key of ['limit', 'offset']) {
    const value = url.searchParams.get(key);
    if (value !== null && value !== '') query[key] = Number(value);
  }
  return query;
}

export const ROUTES = [
  {
    method: 'POST',
    pattern: '/feedback',
    handler: ({ body, db, req }) => {
      const payload = body ?? {};
      const forbidden = FORBIDDEN_CREATE_FIELDS.filter((key) => Object.prototype.hasOwnProperty.call(payload, key));
      if (forbidden.length > 0) {
        return {
          status: 400,
          body: { ok: false, code: 'FEEDBACK_FIELD_FORBIDDEN', error: `这些字段只能由服务端写入：${forbidden.join(', ')}` },
        };
      }
      return { status: 201, body: createFeedback(db, withAuthenticatedActor(db, req, payload)) };
    },
  },
  {
    method: 'GET',
    pattern: '/feedback',
    handler: ({ url, db }) => listFeedback(db, feedbackQuery(url)),
  },
  {
    method: 'GET',
    pattern: '/feedback/:id',
    handler: ({ params, db }) => getFeedbackDetail(db, params.id),
  },
  {
    method: 'PATCH',
    pattern: '/feedback/:id',
    handler: ({ params, body, db, req }) => updateFeedback(db, params.id, withAuthenticatedActor(db, req, body)),
  },
  {
    method: 'POST',
    pattern: '/feedback/:id/convert',
    handler: ({ params, body, db, req }) => ({
      status: 201,
      body: convertFeedback(db, params.id, withAuthenticatedActor(db, req, body)),
    }),
  },
  // 统计必须排在 /feedback/:id 之后：matchRoute 后匹配者优先，
  // 否则 GET /feedback/stats 会被 :id 分支吃掉。
  {
    method: 'GET',
    pattern: '/feedback/stats',
    handler: ({ url, db }) => feedbackStats(db, feedbackQuery(url)),
  },
];
