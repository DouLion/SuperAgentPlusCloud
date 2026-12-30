// P1 §3.3：提交评论（submission-comments）。
// 覆盖：正文 1–4000、时间升序、total 不含已删除、author_type 快照、
// 软删除（正文 [已删除]，作者/时间保留）、删除权限、分页、HTTP 201/400/403/404。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createTask, openTask } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission } from '../../center/src/db/submissions.mjs';
import { createActor, issueCredential, setActorStatus, addMember } from '../../center/src/db/actors.mjs';
import {
  COMMENT_BODY_MAX,
  createSubmissionComment,
  getSubmissionComment,
  normalizeCommentBody,
  softDeleteSubmissionComment,
  submissionComments,
} from '../../center/src/db/submission-comments.mjs';
import { ROUTES as REVIEW_ROUTES } from '../../center/src/http/routes/review.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-submission-comments-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

/** 建项目 / 主干 / 任务 / 认领 / 提交，返回 { project, task, submission }。 */
function seedSubmission() {
  const project = createProject(db, { name: `评论项目-${tag()}` });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: `范围-${tag()}`,
    status: 'active',
    created_by: 'alice',
  });
  const task = openTask(db, createTask(db, {
    project_id: project.project_id,
    purpose: '实现提交评论',
    done_when: ['评论可追加'],
    serves_item_ids: [item.item_id],
    created_by: 'alice',
  }).task_id);
  const claim = claimTask(db, task.task_id, 'worker_a');
  const submission = createSubmission(db, {
    task_id: task.task_id,
    claim_id: claim.claim.claim_id,
    commit_refs: [{ hash: 'c'.repeat(40) }],
    summary: '实现提交评论',
    submitted_by: 'worker_a',
  });
  return { project, task, submission };
}

function authedReq(token) {
  return { headers: { authorization: `Bearer ${token}` } };
}

test('Comments：正文归一化 1–4000 字符', async () => {
  assert.equal(normalizeCommentBody('  评审结论已记录  '), '评审结论已记录');
  assert.equal(normalizeCommentBody('x'.repeat(COMMENT_BODY_MAX)).length, COMMENT_BODY_MAX);

  for (const bad of ['', '   ', 'x'.repeat(COMMENT_BODY_MAX + 1), undefined, null, 42]) {
    assert.throws(
      () => normalizeCommentBody(bad),
      (error) => error.code === 'COMMENT_BODY_INVALID' && error.status === 400,
    );
  }
});

test('Comments：按时间升序，同一时间按 ID 稳定排序', async () => {
  const { submission } = seedSubmission();
  const base = '2026-01-01T00:00:00.000Z';
  const ids = ['scm_b', 'scm_a', 'scm_c'];
  ids.forEach((commentId, index) => {
    createSubmissionComment(db, {
      comment_id: commentId,
      submission_id: submission.submission_id,
      author_id: 'alice',
      author_type: 'human',
      body: `评论 ${commentId}`,
      created_at: index === 1 ? base : '2026-01-02T00:00:00.000Z',
    });
  });

  const view = submissionComments(db, submission.submission_id);
  assert.equal(view.total, 3);
  assert.deepEqual(view.items.map((item) => item.comment_id), ['scm_a', 'scm_b', 'scm_c']);
  assert.equal(view.has_more, false);
  assert.equal(view.limit, 50);
  assert.equal(view.offset, 0);
});

test('Comments：author_type 快照写入，作者原始 ID 保留', async () => {
  const { submission } = seedSubmission();
  const comment = createSubmissionComment(db, {
    submission_id: submission.submission_id,
    author_id: 'agent-7',
    author_type: 'agent',
    body: 'Agent 自检结果已附',
  });
  assert.equal(comment.author_id, 'agent-7');
  assert.equal(comment.author_type, 'agent');
  assert.equal(comment.edited, false);
  assert.equal(comment.deleted, false);

  const unknown = createSubmissionComment(db, {
    submission_id: submission.submission_id,
    author_id: 'legacy-1',
    author_type: 'unknown-type',
    body: '兼容期评论',
  });
  assert.equal(unknown.author_type, 'legacy');
});

test('Comments：软删除保留作者与时间，total 不含已删除，items 保留占位行', async () => {
  const { submission } = seedSubmission();
  const first = createSubmissionComment(db, {
    submission_id: submission.submission_id,
    author_id: 'alice',
    author_type: 'human',
    body: '这条会被删除',
    created_at: '2026-02-01T00:00:00.000Z',
  });
  createSubmissionComment(db, {
    submission_id: submission.submission_id,
    author_id: 'bob',
    author_type: 'human',
    body: '这条保留',
    created_at: '2026-02-02T00:00:00.000Z',
  });

  const deleted = softDeleteSubmissionComment(db, first.comment_id, { deleted_by: 'alice' });
  assert.equal(deleted.body, '[已删除]');
  assert.equal(deleted.author_id, 'alice');
  assert.equal(deleted.author_type, 'human');
  assert.equal(deleted.created_at, '2026-02-01T00:00:00.000Z');
  assert.ok(deleted.deleted_at);
  assert.equal(deleted.deleted, true);

  const view = submissionComments(db, submission.submission_id);
  assert.equal(view.total, 1);
  assert.equal(view.items.length, 2);
  assert.equal(view.items[0].deleted, true);
  assert.equal(view.items[1].deleted, false);

  // 幂等：重复删除返回同一行
  const again = softDeleteSubmissionComment(db, first.comment_id, { deleted_by: 'alice' });
  assert.equal(again.deleted_at, deleted.deleted_at);
});

test('Comments：删除不存在的评论抛 COMMENT_NOT_FOUND', async () => {
  assert.throws(
    () => softDeleteSubmissionComment(db, 'scm_missing', {}),
    (error) => error.code === 'COMMENT_NOT_FOUND' && error.status === 404,
  );
});

test('Comments：分页 limit / offset / has_more', async () => {
  const { submission } = seedSubmission();
  for (let index = 0; index < 5; index += 1) {
    createSubmissionComment(db, {
      submission_id: submission.submission_id,
      author_id: 'alice',
      author_type: 'human',
      body: `评论 ${index}`,
      created_at: `2026-03-0${index + 1}T00:00:00.000Z`,
    });
  }

  const page = submissionComments(db, submission.submission_id, { limit: 2, offset: 1 });
  assert.equal(page.total, 5);
  assert.equal(page.items.length, 2);
  assert.equal(page.has_more, true);
  assert.equal(page.items[0].body, '评论 1');

  const last = submissionComments(db, submission.submission_id, { limit: 200, offset: 4 });
  assert.equal(last.has_more, false);
  assert.equal(last.items.length, 1);

  // limit 上限 200
  const capped = submissionComments(db, submission.submission_id, { limit: 1000 });
  assert.equal(capped.limit, 200);
});

test('Comments：HTTP 201 追加、400 正文非法、404 提交不存在', async () => {
  const { submission } = seedSubmission();
  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const created = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ author_id: 'alice', body: '评审结论：需要补充测试证据' }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.comment.author_id, 'alice');
    assert.equal(createdBody.comment.author_type, 'legacy');

    const listed = await fetch(`${base}/submissions/${submission.submission_id}/comments`);
    assert.equal(listed.status, 200);
    const listBody = await listed.json();
    assert.equal(listBody.total, 1);
    assert.equal(listBody.items[0].body, '评审结论：需要补充测试证据');

    const blank = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ author_id: 'alice', body: '   ' }),
    });
    assert.equal(blank.status, 400);
    assert.equal((await blank.json()).code, 'COMMENT_BODY_INVALID');

    const tooLong = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ author_id: 'alice', body: 'y'.repeat(COMMENT_BODY_MAX + 1) }),
    });
    assert.equal(tooLong.status, 400);
    assert.equal((await tooLong.json()).code, 'COMMENT_BODY_INVALID');

    const missing = await fetch(`${base}/submissions/sub_missing/comments`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, 'SUBMISSION_NOT_FOUND');

    const missingPost = await fetch(`${base}/submissions/sub_missing/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ author_id: 'alice', body: '评论' }),
    });
    assert.equal(missingPost.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Comments：未鉴权缺少 author_id 返回 COMMENT_AUTHOR_REQUIRED', async () => {
  const { submission } = seedSubmission();
  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body: '没有作者的评论' }),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'COMMENT_AUTHOR_REQUIRED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Comments：带 token 时 author_type 取主体类型，author_id 不一致返回 403', async () => {
  const { submission } = seedSubmission();
  const agentOwner = createActor(db, { type: 'human', display_name: `责任人-${tag()}` });
  const agent = createActor(db, {
    type: 'agent',
    display_name: `代理-${tag()}`,
    on_behalf_of: agentOwner.actor_id,
  });
  const token = issueCredential(db, agent.actor_id, { label: 'test' }).token;

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ body: 'Agent 自检：已完成' }),
    });
    assert.equal(ok.status, 201);
    const body = await ok.json();
    assert.equal(body.comment.author_id, agent.actor_id);
    assert.equal(body.comment.author_type, 'agent');

    const mismatch = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ author_id: 'someone-else', body: '冒充他人' }),
    });
    assert.equal(mismatch.status, 403);
    assert.equal((await mismatch.json()).code, 'COMMENT_AUTHOR_MISMATCH');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Comments：停用主体评论返回 403 ACTOR_INACTIVE', async () => {
  const { submission } = seedSubmission();
  const actor = createActor(db, { type: 'human', display_name: `停用者-${tag()}` });
  const token = issueCredential(db, actor.actor_id, { label: 'test' }).token;
  setActorStatus(db, actor.actor_id, 'disabled', { reason: '测试' });

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(`${base}/submissions/${submission.submission_id}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ body: '停用后评论' }),
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'ACTOR_INACTIVE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Comments：DELETE 软删除，作者本人可删，他人 403，owner 可删', async () => {
  const { project, submission } = seedSubmission();
  const author = createActor(db, { type: 'human', display_name: `作者-${tag()}` });
  const other = createActor(db, { type: 'human', display_name: `他人-${tag()}` });
  const owner = createActor(db, { type: 'human', display_name: `所有者-${tag()}` });
  addMember(db, project.project_id, { actor_id: owner.actor_id, roles: ['owner'] });

  const authorToken = issueCredential(db, author.actor_id, { label: 'test' }).token;
  const otherToken = issueCredential(db, other.actor_id, { label: 'test' }).token;
  const ownerToken = issueCredential(db, owner.actor_id, { label: 'test' }).token;

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  const url = `${base}/submissions/${submission.submission_id}/comments`;
  try {
    const created = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${authorToken}` },
      body: JSON.stringify({ body: '作者自己的评论' }),
    });
    const { comment } = await created.json();

    const forbidden = await fetch(`${url}/${comment.comment_id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${otherToken}` },
    });
    assert.equal(forbidden.status, 403);
    assert.equal((await forbidden.json()).code, 'COMMENT_DELETE_FORBIDDEN');

    const byAuthor = await fetch(`${url}/${comment.comment_id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${authorToken}` },
    });
    assert.equal(byAuthor.status, 200);
    const deletedBody = await byAuthor.json();
    assert.equal(deletedBody.comment.body, '[已删除]');
    assert.equal(deletedBody.comment.author_id, author.actor_id);

    const second = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${authorToken}` },
      body: JSON.stringify({ body: 'owner 来删除' }),
    });
    const secondComment = (await second.json()).comment;
    const byOwner = await fetch(`${url}/${secondComment.comment_id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(byOwner.status, 200);

    const missing = await fetch(`${url}/scm_missing`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, 'COMMENT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Comments：DELETE 后 total 不含已删除，items 保留占位行', async () => {
  const { submission } = seedSubmission();
  const comment = createSubmissionComment(db, {
    submission_id: submission.submission_id,
    author_id: 'alice',
    author_type: 'human',
    body: '待删除',
  });
  softDeleteSubmissionComment(db, comment.comment_id, { deleted_by: 'alice' });

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(`${base}/submissions/${submission.submission_id}/comments`);
    const body = await response.json();
    assert.equal(body.total, 0);
    assert.equal(body.items.length, 1);
    assert.equal(body.items[0].deleted, true);
    assert.equal(body.items[0].body, '[已删除]');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Comments：getSubmissionComment 按 ID 读取', async () => {
  const { submission } = seedSubmission();
  const comment = createSubmissionComment(db, {
    submission_id: submission.submission_id,
    author_id: 'alice',
    author_type: 'human',
    body: '按 ID 读取',
  });
  assert.equal(getSubmissionComment(db, comment.comment_id).body, '按 ID 读取');
  assert.equal(getSubmissionComment(db, 'scm_missing'), null);
});
