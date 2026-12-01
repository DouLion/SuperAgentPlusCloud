// 待决问题路由：探索任务的合法关联对象，不是主干条目的替代品。
// 设计见 docs/03 §3、docs/04 §6.1。

import {
  answerQuestion,
  createQuestion,
  dropQuestion,
  getQuestion,
  listQuestions,
} from '../../db/questions.mjs';

function requireQuestion(db, id) {
  const question = getQuestion(db, id);
  if (!question) {
    return { status: 404, body: { ok: false, code: 'QUESTION_NOT_FOUND', error: `待决问题不存在：${id}` } };
  }
  return question;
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
