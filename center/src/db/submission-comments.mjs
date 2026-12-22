// P1 §3.3 提交评论：评审者、提交者与 Agent 在提交下留讨论上下文。
// 规则（docs/p1/P1-spec.md §3）：
// - 正文 1–4000 字符；不可编辑；允许软删除（正文替换 [已删除]，作者/时间/author_type 保留）；
// - 读出按 created_at ASC, comment_id ASC；total 不含已删除，items 保留占位行；
// - author_type 快照 ∈ human | agent | service | legacy。

import { codedError, newId, nowIso, pick } from './json.mjs';

export const COMMENT_BODY_MIN = 1;
export const COMMENT_BODY_MAX = 4000;
export const COMMENT_PAGE_LIMIT_DEFAULT = 50;
export const COMMENT_PAGE_LIMIT_MAX = 200;
export const COMMENT_DELETED_BODY = '[已删除]';
export const COMMENT_AUTHOR_TYPES = ['human', 'agent', 'service', 'legacy'];

/** 归一化评论正文：必须是 1–4000 字符（按码点计）。 */
export function normalizeCommentBody(value) {
  const raw = typeof value === 'string' ? value : '';
  const body = raw.trim();
  const length = Array.from(body).length;
  if (length < COMMENT_BODY_MIN) {
    throw codedError('COMMENT_BODY_INVALID', '评论内容不能为空', 400);
  }
  if (length > COMMENT_BODY_MAX) {
    throw codedError(
      'COMMENT_BODY_INVALID',
      `评论内容不能超过 ${COMMENT_BODY_MAX} 字符（当前 ${length}）`,
      400,
    );
  }
  return body;
}

/** author_type 快照；未知值回落 legacy。 */
export function normalizeAuthorType(value) {
  return COMMENT_AUTHOR_TYPES.includes(value) ? value : 'legacy';
}

/** 评论行 → 响应对象（补 edited / deleted 标记）。 */
export function serializeComment(row) {
  if (!row) return null;
  return {
    ...row,
    author_type: normalizeAuthorType(row.author_type),
    edited: Boolean(row.updated_at && row.updated_at !== row.created_at),
    deleted: Boolean(row.deleted_at),
  };
}

/** 按 ID 查询单条评论；不存在返回 null。 */
export function getSubmissionComment(db, commentId) {
  return db
    .prepare('SELECT * FROM submission_comments WHERE comment_id = ?')
    .get(commentId) ?? null;
}

/** 列出某次提交的全部评论，按时间升序（同一时间按 ID 稳定排序）。 */
export function listSubmissionComments(db, submissionId, page = {}) {
  const limit = normalizeLimit(page.limit);
  const offset = normalizeOffset(page.offset);
  return db.prepare(`SELECT * FROM submission_comments
    WHERE submission_id = ?
    ORDER BY created_at ASC, comment_id ASC
    LIMIT ? OFFSET ?`).all(submissionId, limit, offset).map(serializeComment);
}

/** 未删除评论数（total 口径）。 */
export function countActiveComments(db, submissionId) {
  return Number(db.prepare(`SELECT COUNT(*) AS n FROM submission_comments
    WHERE submission_id = ? AND deleted_at IS NULL`).get(submissionId).n);
}

function normalizeLimit(value) {
  const limit = Number(value);
  if (!Number.isFinite(limit) || limit <= 0) return COMMENT_PAGE_LIMIT_DEFAULT;
  return Math.min(Math.floor(limit), COMMENT_PAGE_LIMIT_MAX);
}

function normalizeOffset(value) {
  const offset = Number(value);
  if (!Number.isFinite(offset) || offset <= 0) return 0;
  return Math.floor(offset);
}

/**
 * 评论列表视图：{ total, items, limit, offset, has_more }。
 * total 不含已删除；items 保留已删除的占位行。
 */
export function submissionComments(db, submissionId, page = {}) {
  const limit = normalizeLimit(page.limit);
  const offset = normalizeOffset(page.offset);
  const total = countActiveComments(db, submissionId);
  const items = listSubmissionComments(db, submissionId, { limit, offset });
  return { total, items, limit, offset, has_more: offset + items.length < total };
}

/**
 * 追加一条评论。author_id 保留传入的原始 ID；author_type 由调用方按主体快照写入。
 * @returns {object} 新建的评论行
 */
export function createSubmissionComment(db, input = {}) {
  const submissionId = pick(input, 'submission_id', 'submissionId');
  if (!submissionId) throw codedError('COMMENT_AUTHOR_REQUIRED', '缺少 submission_id', 400);
  const body = normalizeCommentBody(pick(input, 'body'));
  const authorId = pick(input, 'author_id', 'authorId') ?? null;
  const authorType = normalizeAuthorType(pick(input, 'author_type', 'authorType'));
  const commentId = pick(input, 'comment_id', 'commentId') ?? newId('scm');
  const createdAt = pick(input, 'created_at', 'createdAt') ?? nowIso();

  db.prepare(`INSERT INTO submission_comments
    (comment_id, submission_id, author_id, author_type, body, created_at, updated_at, deleted_at, deleted_by)
    VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL)`).run(
    commentId, submissionId, authorId, authorType, body, createdAt,
  );

  return serializeComment(getSubmissionComment(db, commentId));
}

/**
 * 软删除评论：正文替换为 [已删除]，作者 / 时间 / author_type 保留。
 * 幂等：已删除时原样返回。
 * @returns {object} 删除后的评论行
 */
export function softDeleteSubmissionComment(db, commentId, patch = {}) {
  const existing = getSubmissionComment(db, commentId);
  if (!existing) throw codedError('COMMENT_NOT_FOUND', `评论不存在：${commentId}`, 404);
  if (existing.deleted_at) return serializeComment(existing);

  const now = nowIso();
  const deletedBy = pick(patch, 'deleted_by', 'deletedBy') ?? null;
  db.prepare(`UPDATE submission_comments
    SET body = ?, deleted_at = ?, deleted_by = ?, updated_at = ?
    WHERE comment_id = ?`).run(COMMENT_DELETED_BODY, now, deletedBy, now, commentId);

  return serializeComment(getSubmissionComment(db, commentId));
}
