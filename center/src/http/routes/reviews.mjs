// Review List 路由（P2 §3 / P2-spec §6.1；P4-brief §5 收尾）：
// GET /sap-cloud/api/reviews?project_id=&status=&submitter=&actor_id=&sort=&include_history=&limit=&offset=
// 项目级待评审 / 已评审列表，显示 SLA。
// submitter=me：优先 Bearer token 解析当前 actor，其次 ?actor_id=；都没有时 400 REVIEW_ACTOR_REQUIRED。
// 错误码：REVIEW_PROJECT_REQUIRED / REVIEW_STATUS_INVALID / REVIEW_SORT_INVALID /
//         REVIEW_LIMIT_INVALID / REVIEW_OFFSET_OUT_OF_RANGE / REVIEW_ACTOR_REQUIRED（400）、
//         PROJECT_NOT_FOUND（404）。
// 路由注册由主 Agent 在 center/src/http/server.mjs 统一完成。

import { buildReviewList } from '../../db/reviews.mjs';
import { resolveRequestActorState } from '../../db/review-context.mjs';
import { codedError } from '../../db/json.mjs';

/** submitter=me 时解析当前主体：Bearer token 优先，其次 ?actor_id=。 */
function currentActorId(db, req, url) {
  const state = resolveRequestActorState(db, req);
  if (state.reason === 'actor_inactive') {
    throw codedError('ACTOR_INACTIVE', `主体已停用：${state.actor.display_name}`, 403);
  }
  if (state.reason !== 'ok' && state.reason !== 'no_token') {
    throw codedError('AUTH_INVALID', '凭据无效、已撤销或已过期', 401);
  }
  return state.actor?.actor_id ?? url.searchParams.get('actor_id') ?? null;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/reviews',
    handler: ({ url, db, req }) => {
      const query = {};
      for (const key of [
        'project_id', 'status', 'submitter', 'actor_id', 'sort', 'include_history', 'limit', 'offset',
      ]) {
        const value = url.searchParams.get(key);
        if (value !== null && value !== '') query[key] = value;
      }
      const submitter = url.searchParams.get('submitter');
      if (submitter !== null && submitter.trim().toLowerCase() === 'me') {
        const actorId = currentActorId(db, req, url);
        if (actorId) query.actor_id = actorId;
      }
      return buildReviewList(db, query);
    },
  },
];
