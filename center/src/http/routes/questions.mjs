// 待决问题路由：探索任务的合法关联对象，不是主干条目的替代品。
// 设计见 docs/03 §3、docs/04 §6.1。

import {
  addQuestionComment,
  answerQuestion,
  createQuestion,
  dropQuestion,
  getQuestionDetail,
  listQuestions,
} from '../../db/questions.mjs';

function requireQuestion(db, id) {
  const detail = getQuestionDetail(db, id);
  if (!detail) {
    return { status: 404, body: { ok: false, code: 'QUESTION_NOT_FOUND', error: `待决问题不存在：${id}` } };
  }
  return detail;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/questions',
    handler: ({ db, url }) => listQuestions(db, {
      project_id: url.searchParams.get('project_id') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
    }),
  },
  {
    method: 'POST',
    pattern: '/questions',
    handler: ({ db, body }) => ({ status: 201, body: createQuestion(db, body) }),
  },
  {
    method: 'GET',
    pattern: '/questions/:id',
    handler: ({ db, params }) => requireQuestion(db, params.id),
  },
  {
    method: 'GET',
    pattern: '/questions/:id/comments',
    handler: ({ db, params }) => {
      const detail = requireQuestion(db, params.id);
      if (detail?.status === 404) return detail;
      return detail.comments;
    },
  },
  {
    method: 'POST',
    pattern: '/questions/:id/comments',
    handler: ({ db, params, body }) => ({ status: 201, body: addQuestionComment(db, params.id, body) }),
  },
  {
    method: 'POST',
    pattern: '/questions/:id/answer',
    handler: ({ db, params, body }) => ({ status: 200, body: answerQuestion(db, params.id, body) }),
  },
  {
    method: 'POST',
    pattern: '/questions/:id/drop',
    handler: ({ db, params, body }) => ({ status: 200, body: dropQuestion(db, params.id, body) }),
  },
];
