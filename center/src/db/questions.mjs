// 待决问题：探索任务的合法关联对象。
// 设计依据 02 §3、03 §3/§7、04 §6.1——任务可以关联「待决问题」，
// 不必为了通过校验虚构一个已生效的主干条目。

import { appendEvent } from './events.mjs';
import { assertProjectExists } from './projects.mjs';
import { QUESTION_SCENES } from './enums.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick, required } from './json.mjs';

export const QUESTION_STATUSES = ['open', 'answered', 'dropped'];

function parseQuestion(row) {
  if (!row) return null;
  return {
    ...row,
    participants: decodeJson(row.participants, []),
  };
}

function parseComment(row) {
  return row ? { ...row } : null;
}

export function getQuestion(db, questionId) {
  return parseQuestion(db.prepare('SELECT * FROM questions WHERE question_id = ?').get(questionId));
}

export function listQuestions(db, query = {}) {
  const clauses = [];
  const params = [];
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const status = pick(query, 'status');
  if (status) {
    if (!QUESTION_STATUSES.includes(status)) {
      throw new Error(`非法的待决问题状态：${status}`);
    }
    clauses.push('status = ?');
    params.push(status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM questions ${where}
    ORDER BY created_at ASC, question_id ASC`).all(...params).map(parseQuestion);
}

export function createQuestion(db, input = {}) {
  const projectId = required(input, 'project_id', 'projectId');
  const text = required(input, 'text');
  assertProjectExists(db, projectId);

  const raisedIn = pick(input, 'raised_in', 'raisedIn');
  if (raisedIn !== undefined && !QUESTION_SCENES.includes(raisedIn)) {
    throw codedError('QUESTION_SCENE_INVALID', `非法的问题场景：${raisedIn}`, 400);
  }
  const participants = pick(input, 'participants');
  if (participants !== undefined && !Array.isArray(participants)) {
    throw codedError('QUESTION_PARTICIPANTS_INVALID', 'participants 必须是数组', 400);
  }

  const questionId = pick(input, 'question_id', 'questionId') ?? newId('qst');
  const askedBy = pick(input, 'asked_by', 'askedBy');
  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  db.prepare(`INSERT INTO questions (
    question_id, project_id, text, status, raised_in, participants, asked_by, created_at, updated_at
  ) VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?)`).run(
    questionId, projectId, text, raisedIn ?? null,
    encodeJson(participants === undefined ? [] : participants), askedBy ?? null, now, now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'question',
    object_id: questionId,
    event_type: 'question.created',
    actor: askedBy,
    occurred_at: now,
    reason: text,
    refs: [],
  });
  return getQuestion(db, questionId);
}

/** 回答待决问题：open/dropped → answered（dropped 不可回答）。 */
export function answerQuestion(db, questionId, input = {}) {
  const existing = getQuestion(db, questionId);
  if (!existing) throw codedError('QUESTION_NOT_FOUND', `待决问题不存在：${questionId}`, 404);
  if (existing.status === 'answered') {
    throw codedError('QUESTION_ALREADY_ANSWERED', '待决问题已解决', 409);
  }
  if (existing.status === 'dropped') {
    throw codedError('QUESTION_DROPPED', '待决问题已作废，不能再回答', 409);
  }

  const answer = required(input, 'answer');
  const answeredBy = pick(input, 'answered_by', 'answeredBy');
  const now = pick(input, 'answered_at', 'answeredAt') ?? nowIso();
  db.prepare(`UPDATE questions SET status = 'answered', answer = ?, answered_by = ?,
    answered_at = ?, updated_at = ? WHERE question_id = ?`)
    .run(answer, answeredBy ?? null, now, now, questionId);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'question',
    object_id: questionId,
    event_type: 'question.answered',
    actor: answeredBy,
    occurred_at: now,
    reason: answer,
    refs: [],
  });
  return getQuestion(db, questionId);
}

/** 作废待决问题：必须写理由，保留记录。 */
export function dropQuestion(db, questionId, input = {}) {
  const existing = getQuestion(db, questionId);
  if (!existing) throw codedError('QUESTION_NOT_FOUND', `待决问题不存在：${questionId}`, 404);
  if (existing.status !== 'open') {
    throw codedError('QUESTION_NOT_OPEN', `当前状态不可作废：${existing.status}`, 409);
  }
  const reason = required(input, 'reason');
  const by = pick(input, 'by', 'asked_by');
  const now = nowIso();
  db.prepare(`UPDATE questions SET status = 'dropped', drop_reason = ?, updated_at = ?
    WHERE question_id = ?`).run(reason, now, questionId);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'question',
    object_id: questionId,
    event_type: 'question.dropped',
    actor: by,
    occurred_at: now,
    reason,
    refs: [],
  });
  return getQuestion(db, questionId);
}

/** 任务关联问题时的校验：必须存在且属于同一项目。 */
export function assertQuestionInProject(db, questionId, projectId) {
  const question = getQuestion(db, questionId);
  if (!question) throw codedError('QUESTION_NOT_FOUND', `待决问题不存在：${questionId}`, 400);
  if (projectId && question.project_id !== projectId) {
    throw codedError('QUESTION_PROJECT_MISMATCH', `待决问题不属于项目 ${projectId}：${questionId}`, 400);
  }
  return question;
}

// ------------------------------------------------------------------ 讨论

/**
 * 追加一条讨论意见。会议痕迹只追加，不提供改与删。
 * 未指定参与人时，作者自动进入参与人列表。
 */
export function addQuestionComment(db, questionId, input = {}) {
  const question = getQuestion(db, questionId);
  if (!question) throw codedError('QUESTION_NOT_FOUND', `待决问题不存在：${questionId}`, 404);

  const author = required(input, 'author');
  const text = required(input, 'text');
  const commentId = pick(input, 'comment_id', 'commentId') ?? newId('qcm');
  const now = nowIso();

  db.prepare(`INSERT INTO question_comments (comment_id, question_id, author, text, created_at)
    VALUES (?, ?, ?, ?, ?)`).run(commentId, questionId, author, text, now);

  if (!question.participants.includes(author)) {
    db.prepare('UPDATE questions SET participants = ?, updated_at = ? WHERE question_id = ?')
      .run(encodeJson([...question.participants, author]), now, questionId);
  } else {
    db.prepare('UPDATE questions SET updated_at = ? WHERE question_id = ?').run(now, questionId);
  }

  appendEvent(db, {
    project_id: question.project_id,
    object_type: 'question',
    object_id: questionId,
    event_type: 'question.commented',
    actor: author,
    occurred_at: now,
    reason: text,
    refs: [commentId],
  });
  return parseComment(db.prepare('SELECT * FROM question_comments WHERE comment_id = ?').get(commentId));
}

export function listComments(db, questionId) {
  return db.prepare(`SELECT * FROM question_comments WHERE question_id = ?
    ORDER BY created_at ASC, comment_id ASC`).all(questionId).map(parseComment);
}

/** 详情：问题本体 + 讨论串 + 条目数。 */
export function getQuestionDetail(db, questionId) {
  const question = getQuestion(db, questionId);
  if (!question) return null;
  const comments = listComments(db, questionId);
  return { ...question, comments, comment_count: comments.length };
}
