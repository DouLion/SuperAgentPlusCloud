// P1 §3.1：评审工作台上下文（review-context）。
// 覆盖：字段齐全、checklist 逐条结果与 criterion_id、can_review_detail 六种 code、
// 404、降级标注、列表上限、无 N+1（查询次数不随提交数量增长）、HTTP 200/404。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createRequirement } from '../../center/src/db/requirements.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createTask, openTask } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission, createReview } from '../../center/src/db/submissions.mjs';
import { createActor, issueCredential, setActorStatus, addMember } from '../../center/src/db/actors.mjs';
import { createConventionPack, activateConventionPack } from '../../center/src/db/conventions.mjs';
import { createArtifact } from '../../center/src/db/artifacts.mjs';
import { createFact } from '../../center/src/db/facts.mjs';
import { createSubmissionComment } from '../../center/src/db/submission-comments.mjs';
import { buildReviewContext, reviewPermissionDetail } from '../../center/src/db/review-context.mjs';
import { ROUTES as REVIEW_ROUTES } from '../../center/src/http/routes/review.mjs';
import { createServer } from '../../center/src/server.mjs';
import { testSettings } from '../../test/center/setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-review-context-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

/** 建项目 / 需求 / 主干 / 任务 / 认领 / 提交，返回整条链。 */
function seedSubmission(options = {}) {
  const project = createProject(db, { name: `评审上下文-${tag()}` });
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '希望评审工作台能看到任务、依据与证据',
    author: 'alice',
  });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: `范围-${tag()}`,
    status: 'active',
    created_by: 'alice',
  });
  const task = openTask(db, createTask(db, {
    project_id: project.project_id,
    requirement_id: options.withRequirement === false ? null : requirement.requirement_id,
    purpose: '实现评审工作台',
    done_when: [
      { text: '接口返回上下文', check: { kind: 'command', run: 'node --test' } },
      { text: '评审后状态正确' },
    ],
    serves_item_ids: [item.item_id],
    allowed_paths: ['center/src/**'],
    created_by: 'alice',
  }).task_id);
  const claim = claimTask(db, task.task_id, 'worker_a');
  const submission = createSubmission(db, {
    task_id: task.task_id,
    claim_id: claim.claim.claim_id,
    commit_refs: [{ hash: 'a'.repeat(40) }],
    summary: '实现评审工作台',
    submitted_by: 'worker_a',
    changed_files: ['center/src/db/review-context.mjs'],
    check_results: options.checkResults ?? [
      { criterion: '接口返回上下文', result: 'pass', evidence: 'node --test center/test' },
    ],
  });
  return { project, requirement, item, task, claim, submission };
}

/** 带 Bearer token 的假请求。 */
function authedReq(token) {
  return { headers: { authorization: `Bearer ${token}` } };
}

/** 统计 prepare 调用次数的代理，用于验证「有限批量查询、不 N+1」。 */
function countingDb(target) {
  const counter = { count: 0 };
  const proxy = new Proxy(target, {
    get(source, prop) {
      if (prop === 'prepare') {
        return (...args) => { counter.count += 1; return source.prepare(...args); };
      }
      const value = source[prop];
      return typeof value === 'function' ? value.bind(source) : value;
    },
  });
  return { proxy, counter };
}

test('Review Context：字段齐全，checklist 逐条覆盖，边界与评审资格可判定', async () => {
  const seed = seedSubmission();
  const actor = createActor(db, { type: 'human', display_name: `评审者-${tag()}` });
  const pack = createConventionPack(db, {
    name: `约定-${tag()}`,
    scope: 'project',
    project_id: seed.project.project_id,
    rules: [{ key: 'k1', title: '规则一', severity: 'should' }],
    created_by: 'alice',
  });
  activateConventionPack(db, pack.pack_id, { activated_by: 'alice', reason: '启用约定' });
  createArtifact(db, {
    project_id: seed.project.project_id,
    type: 'api_contract',
    name: '契约',
    content: { openapi: '3.0.0' },
    created_by: 'alice',
    source_task_id: seed.task.task_id,
  });
  const fact = createFact(db, {
    project_id: seed.project.project_id,
    source: 'ci',
    kind: 'build',
    external_id: `build-${tag()}`,
    payload: { status: 'success', summary: '构建通过' },
  });
  db.prepare('UPDATE submissions SET external_fact_ids = ? WHERE submission_id = ?')
    .run(JSON.stringify([fact.fact.fact_id]), seed.submission.submission_id);

  const context = buildReviewContext(db, seed.submission.submission_id, { actorId: actor.actor_id });

  assert.equal(context.project_id, seed.project.project_id);
  assert.equal(context.submission.submission_id, seed.submission.submission_id);
  assert.equal(context.task.task_id, seed.task.task_id);
  assert.equal(context.requirement.requirement_id, seed.requirement.requirement_id);
  assert.equal(context.trunk_items.length, 1);
  assert.equal(context.conventions.length, 1);
  assert.equal(context.conventions[0].rules.length, 1);
  assert.equal(context.artifacts.length, 1);
  assert.equal(context.artifacts[0].content.openapi, '3.0.0');
  assert.equal(context.claims.length, 1);
  assert.equal(context.submissions.length, 1);
  assert.equal(context.reviews.length, 0);
  assert.equal(context.comments.length, 0);
  assert.equal(context.facts.length, 1);
  assert.equal(context.facts[0].fact_id, fact.fact.fact_id);

  assert.equal(context.boundary.status, 'ok');
  assert.deepEqual(context.boundary.outside, []);

  assert.equal(context.checklist.length, 2);
  assert.deepEqual(context.checklist[0], {
    criterion_id: 'dw_0',
    criterion: '接口返回上下文',
    check: { kind: 'command', run: 'node --test' },
    latest_result: 'pass',
    evidence: [{ kind: 'text', ref: '', label: 'node --test center/test' }],
    source: 'done_when',
    result_source: 'check_result',
  });
  assert.equal(context.checklist[1].criterion_id, 'dw_1');
  assert.equal(context.checklist[1].latest_result, 'uncovered');
  assert.deepEqual(context.checklist[1].evidence, []);

  assert.equal(context.can_review, true);
  assert.equal(context.can_review_detail.code, 'ok');
  assert.ok(context.can_review_detail.required_roles.includes('reviewer'));
  assert.equal(context.can_comment, true);
  assert.deepEqual(context.degraded, []);
  assert.deepEqual(context.truncated, { submissions: false, reviews: false, comments: false });
  assert.ok(Number.isFinite(Date.parse(context.generated_at)));
});

test('Review Context：最近一次评审覆盖自述结果，证据转成数组', async () => {
  const seed = seedSubmission();
  createReview(db, {
    submission_id: seed.submission.submission_id,
    reviewer_id: 'alice',
    conclusion: 'needs_info',
    criterion_results: [
      { criterion: '接口返回上下文', result: 'fail', evidence: '还缺测试' },
    ],
  });

  const context = buildReviewContext(db, seed.submission.submission_id, {});
  assert.equal(context.reviews.length, 1);
  assert.equal(context.checklist[0].latest_result, 'fail');
  assert.equal(context.checklist[0].result_source, 'review');
  assert.deepEqual(context.checklist[0].evidence, [{ kind: 'text', ref: '', label: '还缺测试' }]);
  assert.equal(context.checklist[1].latest_result, 'uncovered');
});

test('Review Context：自报但不在 done_when 的检查项单独列出', async () => {
  const seed = seedSubmission({
    checkResults: [
      { criterion: '接口返回上下文', result: 'pass' },
      { criterion: '额外自测项', result: 'fail', evidence: '日志' },
    ],
  });
  const context = buildReviewContext(db, seed.submission.submission_id, {});
  assert.equal(context.checklist.length, 3);
  assert.equal(context.checklist[2].criterion_id, 'cr_0');
  assert.equal(context.checklist[2].criterion, '额外自测项');
  assert.equal(context.checklist[2].source, 'check_result');
  assert.equal(context.checklist[2].latest_result, 'fail');
});

test('Review Context：can_review_detail 覆盖六种 code', async () => {
  const seed = seedSubmission();
  const submissionId = seed.submission.submission_id;

  // 1) not_authenticated：required 模式且没有 token
  const previousAuthMode = testSettings['security.auth_mode'];
  testSettings['security.auth_mode'] = 'required';
  try {
    const anonymous = buildReviewContext(db, submissionId, {});
    assert.equal(anonymous.can_review, false);
    assert.equal(anonymous.can_review_detail.code, 'not_authenticated');
    assert.equal(anonymous.can_comment, false);
  } finally {
    if (previousAuthMode === undefined) delete testSettings['security.auth_mode'];
    else testSettings['security.auth_mode'] = previousAuthMode;
  }

  // 2) actor_inactive：显式 actor_id 指向停用主体
  const disabled = createActor(db, { type: 'human', display_name: `停用者-${tag()}` });
  const disabledToken = issueCredential(db, disabled.actor_id, { label: 'test' }).token;
  setActorStatus(db, disabled.actor_id, 'disabled', { reason: '测试' });
  const inactive = buildReviewContext(db, submissionId, { actorId: disabled.actor_id });
  assert.equal(inactive.can_review, false);
  assert.equal(inactive.can_review_detail.code, 'actor_inactive');
  assert.equal(inactive.can_comment, false);

  // 2b) actor_inactive：停用主体带 token 时同样判定为停用，而不是「未鉴权」
  const inactiveByToken = buildReviewContext(db, submissionId, { req: authedReq(disabledToken) });
  assert.equal(inactiveByToken.can_review_detail.code, 'actor_inactive');

  // 3) not_project_member：开启角色强制后，无项目角色的人员主体
  const outsider = createActor(db, { type: 'human', display_name: ` outsider-${tag()}`.trim() });
  const outsiderToken = issueCredential(db, outsider.actor_id, { label: 'test' }).token;
  const previousRoleEnforcement = testSettings['security.role_enforcement'];
  testSettings['security.role_enforcement'] = 'on';
  try {
    const noRole = buildReviewContext(db, submissionId, { req: authedReq(outsiderToken) });
    assert.equal(noRole.can_review_detail.code, 'not_project_member');
    assert.deepEqual(noRole.can_review_detail.required_roles.sort(), ['owner', 'reviewer']);
  } finally {
    if (previousRoleEnforcement === undefined) delete testSettings['security.role_enforcement'];
    else testSettings['security.role_enforcement'] = previousRoleEnforcement;
  }

  // 4) self_review：评审者就是提交者
  const selfActor = createActor(db, { type: 'human', display_name: 'worker_a' });
  const selfToken = issueCredential(db, selfActor.actor_id, { label: 'test' }).token;
  const selfReview = buildReviewContext(db, submissionId, { req: authedReq(selfToken) });
  assert.equal(selfReview.can_review_detail.code, 'self_review');

  // 5) already_reviewed：已有 confirm 评审
  const reviewer = createActor(db, { type: 'human', display_name: `复核者-${tag()}` });
  addMember(db, seed.project.project_id, { actor_id: reviewer.actor_id, roles: ['reviewer'] });
  const reviewerToken = issueCredential(db, reviewer.actor_id, { label: 'test' }).token;
  createReview(db, {
    submission_id: submissionId,
    reviewer_id: reviewer.display_name,
    conclusion: 'confirm',
    criterion_results: [
      { criterion: '接口返回上下文', result: 'pass', evidence: '已通过' },
      { criterion: '评审后状态正确', result: 'pass', evidence: '已通过' },
    ],
  });
  const already = buildReviewContext(db, submissionId, { req: authedReq(reviewerToken) });
  assert.equal(already.can_review_detail.code, 'already_reviewed');
  assert.equal(already.can_review, false);
});

test('Review Context：任务缺需求时降级为空并标注，HTTP 仍 200', async () => {
  const seed = seedSubmission({ withRequirement: false });
  const context = buildReviewContext(db, seed.submission.submission_id, {});
  assert.equal(context.requirement, null);
  assert.deepEqual(context.degraded, ['requirement']);

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(`${base}/submissions/${seed.submission.submission_id}/review-context`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.requirement, null);
    assert.deepEqual(body.degraded, ['requirement']);
    assert.equal(body.checklist.length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Review Context：HTTP 带停用主体 token 返回 actor_inactive', async () => {
  const seed = seedSubmission();
  const actor = createActor(db, { type: 'human', display_name: `停用者-${tag()}` });
  const token = issueCredential(db, actor.actor_id, { label: 'test' }).token;
  setActorStatus(db, actor.actor_id, 'disabled', { reason: '测试' });

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(
      `${base}/submissions/${seed.submission.submission_id}/review-context`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.can_review, false);
    assert.equal(body.can_review_detail.code, 'actor_inactive');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Review Context：提交不存在返回 null / HTTP 404 SUBMISSION_NOT_FOUND', async () => {
  assert.equal(buildReviewContext(db, 'sub_missing', {}), null);

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(`${base}/submissions/sub_missing/review-context`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'SUBMISSION_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Review Context：查询次数不随提交数量增长（无 N+1）', async () => {
  const seed = seedSubmission();
  const { proxy, counter } = countingDb(db);

  const before = counter.count;
  buildReviewContext(proxy, seed.submission.submission_id, {});
  const withOne = counter.count - before;

  for (let index = 0; index < 4; index += 1) {
    createSubmission(db, {
      task_id: seed.task.task_id,
      claim_id: seed.claim.claim_id,
      commit_refs: [{ hash: 'b'.repeat(40) }],
      summary: `补充提交 ${index}`,
      submitted_by: 'worker_a',
    });
    createSubmissionComment(db, {
      submission_id: seed.submission.submission_id,
      author_id: 'alice',
      author_type: 'human',
      body: `评论 ${index}`,
    });
  }

  const beforeMany = counter.count;
  const context = buildReviewContext(proxy, seed.submission.submission_id, {});
  const withMany = counter.count - beforeMany;

  assert.equal(context.submissions.length, 5);
  assert.equal(context.comments.length, 4);
  assert.equal(withMany, withOne, '查询次数应固定，不随关联数据量增长');
  assert.ok(withOne <= 20, `单次请求查询数应有限，实际 ${withOne}`);
});

test('Review Context：submissions / reviews / comments 各限 20 并标记 truncated', async () => {
  const seed = seedSubmission();
  for (let index = 0; index < 21; index += 1) {
    createSubmissionComment(db, {
      submission_id: seed.submission.submission_id,
      author_id: 'alice',
      author_type: 'human',
      body: `评论 ${index}`,
    });
  }
  const context = buildReviewContext(db, seed.submission.submission_id, {});
  assert.equal(context.comments.length, 20);
  assert.equal(context.truncated.comments, true);
  assert.equal(context.truncated.submissions, false);
});

test('Review Context：reviewers 列出项目成员与角色', async () => {
  const seed = seedSubmission();
  const reviewer = createActor(db, { type: 'human', display_name: `成员-${tag()}` });
  addMember(db, seed.project.project_id, { actor_id: reviewer.actor_id, roles: ['reviewer'] });

  const context = buildReviewContext(db, seed.submission.submission_id, {});
  assert.equal(context.reviewers.length, 1);
  assert.equal(context.reviewers[0].actor_id, reviewer.actor_id);
  assert.deepEqual(context.reviewers[0].roles, ['reviewer']);
});
