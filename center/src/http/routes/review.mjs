// P1 §3：Review Workspace 路由。
// - GET    /submissions/:id/review-context          评审工作台上下文（一次批量查询）
// - GET    /submissions/:id/patch?hash=<sha>        只读 commit patch（需要仓库 local_path）
// - GET    /submissions/:id/comments?limit=&offset= 评论列表（时间升序，total 不含已删除）
// - POST   /submissions/:id/comments                追加评论（写 author_type 快照）
// - DELETE /submissions/:id/comments/:commentId     软删除评论（正文替换 [已删除]）
// 路由由 center/src/http/server.mjs 统一注册。

import { buildReviewContext, getSubmissionRow, resolveRequestActorState } from '../../db/review-context.mjs';
import {
  createSubmissionComment,
  getSubmissionComment,
  softDeleteSubmissionComment,
  submissionComments,
} from '../../db/submission-comments.mjs';
import { readCommitPatch, resolveCommitRepository } from '../../git/diff.mjs';
import { codedError, pick } from '../../db/json.mjs';
import { projectRoles } from '../../auth/policy.mjs';

function submissionNotFound(id) {
  return {
    status: 404,
    body: { ok: false, code: 'SUBMISSION_NOT_FOUND', error: `提交不存在：${id}` },
  };
}

/** 解析请求主体；带 token 但解析失败一律 401，不降级成 legacy。 */
function requestActor(db, req) {
  const state = resolveRequestActorState(db, req);
  if (state.reason === 'actor_inactive') {
    throw codedError('ACTOR_INACTIVE', `主体已停用：${state.actor.display_name}`, 403);
  }
  if (state.reason !== 'ok' && state.reason !== 'no_token') {
    throw codedError('AUTH_INVALID', '凭据无效、已撤销或已过期', 401);
  }
  return state.actor ? { actor: state.actor } : null;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/submissions/:id/review-context',
    handler: ({ params, url, db, req }) => {
      // 评审者身份：优先 Bearer token，其次 ?actor_id=；都没有时按兼容期 legacy 处理。
      const state = resolveRequestActorState(db, req);
      const actorId = state.actor?.actor_id ?? url.searchParams.get('actor_id') ?? null;
      const context = buildReviewContext(db, params.id, { req, actorId });
      if (!context) return submissionNotFound(params.id);
      return context;
    },
  },
  {
    method: 'GET',
    pattern: '/submissions/:id/patch',
    handler: async ({ params, url, db }) => {
      const submission = getSubmissionRow(db, params.id);
      if (!submission) return submissionNotFound(params.id);

      const hash = url.searchParams.get('hash') ?? '';
      const { repository, sha, resolved_by } = resolveCommitRepository(
        db,
        { project_id: submission.project_id, commit_refs: submission.commit_refs },
        hash,
      );
      const patch = await readCommitPatch({
        repositoryPath: repository.local_path,
        repositoryName: repository.name,
        hash: sha,
      });
      return {
        ...patch,
        repository_id: repository.repository_id,
        repository_name: repository.name,
        resolved_by,
      };
    },
  },
  {
    method: 'GET',
    pattern: '/submissions/:id/comments',
    handler: ({ params, url, db }) => {
      if (!getSubmissionRow(db, params.id)) return submissionNotFound(params.id);
      return submissionComments(db, params.id, {
        limit: url.searchParams.get('limit'),
        offset: url.searchParams.get('offset'),
      });
    },
  },
  {
    method: 'POST',
    pattern: '/submissions/:id/comments',
    handler: ({ params, body, db, req }) => {
      if (!getSubmissionRow(db, params.id)) return submissionNotFound(params.id);

      const auth = requestActor(db, req);
      const bodyAuthorId = pick(body, 'author_id', 'authorId');
      let authorId;
      let authorType;
      if (auth?.actor) {
        if (auth.actor.status !== 'active') {
          throw codedError('ACTOR_INACTIVE', `主体已停用：${auth.actor.display_name}`, 403);
        }
        if (bodyAuthorId && bodyAuthorId !== auth.actor.actor_id) {
          throw codedError('COMMENT_AUTHOR_MISMATCH', 'author_id 与当前凭据不一致', 403);
        }
        authorId = auth.actor.actor_id;
        authorType = auth.actor.type;
      } else {
        if (!bodyAuthorId) {
          throw codedError('COMMENT_AUTHOR_REQUIRED', '未鉴权时必须提供 author_id', 400);
        }
        authorId = bodyAuthorId;
        authorType = 'legacy';
      }

      const comment = createSubmissionComment(db, {
        submission_id: params.id,
        author_id: authorId,
        author_type: authorType,
        body: pick(body, 'body'),
      });
      return { status: 201, body: { comment } };
    },
  },
  {
    method: 'DELETE',
    pattern: '/submissions/:id/comments/:commentId',
    handler: ({ params, url, body, db, req }) => {
      const submission = getSubmissionRow(db, params.id);
      if (!submission) return submissionNotFound(params.id);

      const comment = getSubmissionComment(db, params.commentId);
      if (!comment || comment.submission_id !== params.id) {
        throw codedError('COMMENT_NOT_FOUND', `评论不存在：${params.commentId}`, 404);
      }

      const auth = requestActor(db, req);
      if (auth?.actor && auth.actor.status !== 'active') {
        throw codedError('ACTOR_INACTIVE', `主体已停用：${auth.actor.display_name}`, 403);
      }

      const actorId = auth?.actor?.actor_id
        ?? pick(body, 'author_id', 'authorId')
        ?? url.searchParams.get('author_id')
        ?? null;
      const isAuthor = Boolean(actorId && comment.author_id && actorId === comment.author_id);
      const isOwner = auth?.actor
        ? projectRoles(db, auth.actor.actor_id, submission.project_id).includes('owner')
        : false;
      if (!isAuthor && !isOwner) {
        throw codedError('COMMENT_DELETE_FORBIDDEN', '只有作者本人或项目 owner 可以删除评论', 403);
      }

      const updated = softDeleteSubmissionComment(db, comment.comment_id, { deleted_by: actorId });
      return { comment: updated };
    },
  },
];
