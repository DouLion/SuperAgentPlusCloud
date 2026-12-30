// 按块验收：完成条件带检查方式，评审必须逐条覆盖。
// 运行：node --test test/center/acceptance.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openStoreAsync,
  createProject,
  createTrunkItem,
  createTask,
  getTask,
  openTask,
  claimTask,
  createSubmission,
  createReview,
} from '../../center/src/store.mjs';

const dbPath = path.join(
  os.tmpdir(),
  `sap-acceptance-test-${process.pid}-${Date.now()}.db`,
);

let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
});

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

/** 建项目与主干条目。 */
function seed() {
  const project = createProject(db, { name: '按块验收项目' });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: '验收范围',
  });
  return { project, item };
}

/** 建任务并开放；done_when 原样透传。 */
function openTaskWith(doneWhen, extra = {}) {
  const { project, item } = seed();
  return openTask(db, createTask(db, {
    project_id: project.project_id,
    purpose: '实现按块验收',
    done_when: doneWhen,
    serves_item_ids: [item.item_id],
    created_by: 'alice',
    ...extra,
  }).task_id);
}

/** 认领并提交，返回 { task, claim, submission }。 */
function submitOn(task, worker = 'worker_a') {
  const claimed = claimTask(db, task.task_id, worker);
  const submission = createSubmission(db, {
    task_id: task.task_id,
    commit_refs: ['sap@abc123'],
    summary: '完成实现',
    submitted_by: worker,
  });
  return { claim: claimed.claim, submission };
}

test('完成条件：旧字符串读出为对象，命令检查可存可读', async () => {
  const legacy = openTaskWith(['接口返回列表']);
  assert.deepEqual(legacy.done_when, [
    { text: '接口返回列表', check: { kind: 'manual' } },
  ]);

  const withCommand = openTaskWith([
    { text: '接口返回列表', check: { kind: 'command', run: 'npm test' } },
    '文档已更新',
  ]);
  const fetched = getTask(db, withCommand.task_id);
  assert.deepEqual(fetched.done_when[0].check, { kind: 'command', run: 'npm test' });
  assert.deepEqual(fetched.done_when[1].check, { kind: 'manual' });
});

test('完成条件：命令检查缺 run 时拒绝创建', async () => {
  const { project, item } = seed();
  assert.throws(
    () => createTask(db, {
      project_id: project.project_id,
      purpose: '缺命令',
      done_when: [{ text: '能跑通', check: { kind: 'command' } }],
      serves_item_ids: [item.item_id],
    }),
    (err) => err.code === 'DONE_WHEN_INVALID' && /run/.test(err.message),
  );
});

test('评审：未覆盖全部完成条件时不能确认', async () => {
  const task = openTaskWith(['接口返回列表', '错误码有测试']);
  const { submission } = submitOn(task);

  assert.throws(
    () => createReview(db, {
      submission_id: submission.submission_id,
      reviewer_id: 'reviewer_a',
      conclusion: 'confirm',
      criterion_results: [{ criterion: '接口返回列表', result: '通过', evidence: '截图' }],
    }),
    (err) => err.code === 'DONE_WHEN_UNCOVERED'
      && err.details.uncovered.length === 1
      && err.details.uncovered[0] === '错误码有测试',
  );
  assert.equal(getTask(db, task.task_id).status, 'submitted');
});

test('评审：有一条未通过时不能确认', async () => {
  const task = openTaskWith(['接口返回列表', '错误码有测试']);
  const { submission } = submitOn(task);

  assert.throws(
    () => createReview(db, {
      submission_id: submission.submission_id,
      reviewer_id: 'reviewer_a',
      conclusion: 'confirm',
      criterion_results: [
        { criterion: '接口返回列表', result: '通过' },
        { criterion: '错误码有测试', result: '未通过' },
      ],
    }),
    (err) => err.code === 'CRITERION_FAILED' && err.details.failed.length === 1,
  );
});

test('评审：条目不在完成条件中时拒绝', async () => {
  const task = openTaskWith(['接口返回列表']);
  const { submission } = submitOn(task);

  assert.throws(
    () => createReview(db, {
      submission_id: submission.submission_id,
      reviewer_id: 'reviewer_a',
      conclusion: 'confirm',
      criterion_results: [{ criterion: '自造的条件', result: '通过' }],
    }),
    (err) => err.code === 'CRITERION_UNKNOWN'
      && err.details.unknown[0] === '自造的条件',
  );
});

test('评审：全条件通过时任务 accepted，coverage 正确', async () => {
  const task = openTaskWith([
    { text: '接口返回列表', check: { kind: 'command', run: 'npm test' } },
    '错误码有测试',
  ]);
  const { submission } = submitOn(task);

  const review = createReview(db, {
    submission_id: submission.submission_id,
    reviewer_id: 'reviewer_a',
    conclusion: 'confirm',
    criterion_results: [
      { criterion: '接口返回列表', result: 'pass', evidence: '测试输出', ran: 'npm test' },
      { criterion: '错误码有测试', result: '通过', evidence: '用例文件' },
    ],
  });

  assert.equal(review.coverage.total, 2);
  assert.equal(review.coverage.passed, 2);
  assert.equal(review.coverage.failed, 0);
  assert.deepEqual(review.coverage.uncovered, []);
  assert.equal(review.criterion_results[0].ran, 'npm test');
  assert.equal(getTask(db, task.task_id).status, 'accepted');
});

test('评审：打回允许只覆盖部分条件', async () => {
  const task = openTaskWith(['接口返回列表', '错误码有测试']);
  const { submission } = submitOn(task);

  const review = createReview(db, {
    submission_id: submission.submission_id,
    reviewer_id: 'reviewer_a',
    conclusion: 'reject',
    reason: '缺错误码测试',
    criterion_results: [{ criterion: '错误码有测试', result: '未通过', evidence: '没有用例' }],
  });

  assert.equal(review.conclusion, 'reject');
  assert.equal(review.coverage.uncovered.length, 1);
  assert.equal(getTask(db, task.task_id).status, 'rework');
});

test('提交：check_results 只做形状校验并原样保存', async () => {
  const task = openTaskWith(['接口返回列表']);
  const claimed = claimTask(db, task.task_id, 'worker_a');
  const submission = createSubmission(db, {
    task_id: task.task_id,
    claim_id: claimed.claim.claim_id,
    commit_refs: ['sap@abc123'],
    summary: '带自测',
    submitted_by: 'worker_a',
    check_results: [{ criterion: '接口返回列表', result: '通过', ran: 'npm test' }],
  });
  assert.equal(submission.check_results.length, 1);
  assert.equal(submission.check_results[0].result, 'pass');
  assert.equal(submission.check_results[0].ran, 'npm test');
});
