// P2 §3 / P2-spec §6.1、§6.5；P4-brief §5：Review List 查询与路由。
// 覆盖：提交维度行集（已评审行不消失）、5 值行状态（含 superseded）、include_history、
// SLA（默认 24h / 项目级覆盖 / 24h 边界 / 只对 awaiting 判超时）、counts、
// sort=sla|submitted_at、分页上限、submitter 过滤（含协作者）、错误码、HTTP 错误信封、
// submission_index（1 起）、submitter=me（actor_id / Bearer token / 缺 actor 400）、全局分页边界。
// 说明：整个文件共用一个临时库（建库迁移成本高），每个测试用独立项目隔离；
// 需要全局空态、精确跨项目计数或改表结构的用例单独开临时库。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  buildReviewList,
  REVIEW_LIST_MAX_LIMIT,
  REVIEW_LIST_MAX_OFFSET,
  REVIEW_LIST_STATUSES,
  REVIEW_SLA_HOURS,
} from '../../center/src/db/reviews.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createActor, issueCredential } from '../../center/src/db/actors.mjs';
import { createTask } from '../../center/src/db/tasks.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission, createReview } from '../../center/src/db/submissions.mjs';
import { ROUTES as REVIEW_ROUTES } from '../../center/src/http/routes/reviews.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-reviews-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

/** 需要全局空态、精确跨项目计数或改表结构时，单独开一个临时库。 */
async function withFreshStore(fn) {
  const file = path.join(os.tmpdir(), `sap-reviews-fresh-${process.pid}-${Date.now()}-${tag()}.db`);
  const store = await openStoreAsync(file);
  try {
    return await fn(store);
  } finally {
    store.close();
    fs.rmSync(file, { force: true });
  }
}

function seedProject(store, name = 'Review 项目') {
  return createProject(store, { name: `${name}-${tag()}`, purpose: 'Review List 测试' });
}

function seedActor(store, name = '张三') {
  return createActor(store, { type: 'human', display_name: `${name}-${tag()}` });
}

function seedItem(store, projectId) {
  return createTrunkItem(store, {
    project_id: projectId,
    kind: 'goal',
    statement: `Review 目标-${tag()}`,
    rationale: 'Review List 测试',
    status: 'active',
    created_by: 'seed',
  });
}

/** 建一个 open 任务并认领，返回 { task, claim }。 */
function seedClaimedTask(store, projectId, itemId, actor, patch = {}) {
  const task = createTask(store, {
    project_id: projectId,
    purpose: `评审任务-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
    created_by: actor.actor_id,
    ...patch,
  });
  const { claim } = claimTask(store, task.task_id, actor.actor_id, { role: 'owner' });
  return { task, claim };
}

/** 提交一次成果（owner 提交会把任务推进到 submitted）。 */
function seedSubmission(store, taskId, actor, patch = {}) {
  return createSubmission(store, {
    task_id: taskId,
    summary: '完成',
    submitted_by: actor.actor_id,
    commit_refs: [`${tag()}${tag()}${tag()}${tag()}`],
    ...patch,
  });
}

/** 一条 awaiting 记录：open → claimed → submitted，无评审。 */
function seedAwaiting(store, projectId, itemId, actor, patch = {}) {
  const { task } = seedClaimedTask(store, projectId, itemId, actor);
  const submission = seedSubmission(store, task.task_id, actor, patch);
  return { task, submission };
}

/** 通过评审：done_when 只有一条 'npm test'。 */
function seedReview(store, submissionId, reviewerId, conclusion, patch = {}) {
  return createReview(store, {
    submission_id: submissionId,
    reviewer_id: reviewerId,
    conclusion,
    criterion_results: conclusion === 'confirm'
      ? [{ criterion: 'npm test', result: 'pass' }]
      : [],
    ...patch,
  });
}

test('Review List：awaiting 返回提交维度完整字段', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;
  const { task, submission } = seedAwaiting(db, project.project_id, itemId, actor);

  const page = buildReviewList(db, { project_id: project.project_id, status: 'awaiting' });

  assert.equal(page.total, 1);
  assert.equal(page.limit, 20);
  assert.equal(page.offset, 0);
  assert.equal(page.has_more, false);
  assert.equal(page.items.length, 1);

  const item = page.items[0];
  assert.equal(item.submission_id, submission.submission_id);
  assert.equal(item.task_id, task.task_id);
  assert.equal(item.project_id, project.project_id);
  assert.equal(item.project_name, project.name);
  assert.equal(item.task_purpose, task.purpose);
  assert.equal(item.requirement_id, null);
  assert.equal(item.submitter, actor.actor_id);
  assert.equal(item.submitter_name, actor.display_name);
  assert.equal(item.submitter_type, 'human');
  assert.equal(item.submitted_at, submission.submitted_at);
  assert.equal(item.status, 'awaiting');
  assert.equal(item.review_conclusion, null);
  assert.equal(item.review_reason, null);
  assert.equal(item.reviewed_at, null);
  assert.equal(item.reviewer_id, null);
  assert.equal(item.reviewer_name, null);
  assert.equal(item.reviewer_type, null);
  assert.equal(item.review_latency_seconds, null);
  assert.equal(item.sla_breached, false);
  assert.equal(item.sla_hours, REVIEW_SLA_HOURS);
  assert.equal(item.sla_source, 'default');
  assert.ok(item.sla_deadline);
  assert.ok(item.age_seconds >= 0 && item.age_seconds < 3600);
  assert.ok(item.sla_remaining_seconds > 0);
  assert.equal(item.href, `/sap-cloud/project/${project.project_id}/review/${submission.submission_id}`);

  assert.deepEqual(page.counts, {
    awaiting: 1,
    confirmed: 0,
    rejected: 0,
    needs_info: 0,
    superseded: 0,
    sla_breached: 0,
    total: 1,
  });
  assert.deepEqual(page.sla, { hours: REVIEW_SLA_HOURS, source: 'default' });
});

test('Review List：已评审行不因任务状态推进而消失（R1 回归）', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  const confirmed = seedAwaiting(db, project.project_id, itemId, actor);
  seedReview(db, confirmed.submission.submission_id, actor.actor_id, 'confirm');
  // confirm 会把任务推进到 accepted；行仍必须可查。
  assert.equal(db.prepare('SELECT status FROM tasks WHERE task_id = ?').get(confirmed.task.task_id).status, 'accepted');

  const page = buildReviewList(db, { project_id: project.project_id, status: 'confirmed' });
  assert.equal(page.total, 1);
  assert.equal(page.items[0].submission_id, confirmed.submission.submission_id);
  assert.equal(page.items[0].status, 'confirmed');
  assert.equal(page.items[0].review_conclusion, 'confirm');
  assert.equal(page.items[0].reviewer_id, actor.actor_id);
  assert.equal(page.items[0].reviewer_name, actor.display_name);
  assert.equal(page.items[0].reviewer_type, 'human');
  assert.equal(page.items[0].sla_breached, false);
  assert.ok(page.items[0].review_latency_seconds >= 0);
  assert.ok(page.items[0].reviewed_at);
  assert.equal(page.counts.confirmed, 1);
  assert.equal(page.counts.total, 1);
});

test('Review List：confirmed / rejected / needs_info 取最新评审结论', async () => {
  const project = seedProject(db);
  const reviewer = seedActor(db, '李四');
  const itemId = seedItem(db, project.project_id).item_id;

  const confirmed = seedAwaiting(db, project.project_id, itemId, reviewer);
  seedReview(db, confirmed.submission.submission_id, reviewer.actor_id, 'confirm');

  const rejected = seedAwaiting(db, project.project_id, itemId, reviewer);
  seedReview(db, rejected.submission.submission_id, reviewer.actor_id, 'reject', {
    reason: '缺少失败用例证据',
  });

  const needsInfo = seedAwaiting(db, project.project_id, itemId, reviewer);
  seedReview(db, needsInfo.submission.submission_id, reviewer.actor_id, 'needs_info', {
    reason: '补充回归范围',
  });

  const confirmedPage = buildReviewList(db, { project_id: project.project_id, status: 'confirmed' });
  assert.equal(confirmedPage.total, 1);
  assert.equal(confirmedPage.items[0].review_conclusion, 'confirm');
  assert.equal(confirmedPage.items[0].review_reason, null);

  const rejectedPage = buildReviewList(db, { project_id: project.project_id, status: 'rejected' });
  assert.equal(rejectedPage.total, 1);
  assert.equal(rejectedPage.items[0].status, 'rejected');
  assert.equal(rejectedPage.items[0].review_conclusion, 'reject');
  assert.equal(rejectedPage.items[0].review_reason, '缺少失败用例证据');

  const needsInfoPage = buildReviewList(db, { project_id: project.project_id, status: 'needs_info' });
  assert.equal(needsInfoPage.total, 1);
  assert.equal(needsInfoPage.items[0].status, 'needs_info');
  assert.equal(needsInfoPage.items[0].review_conclusion, 'needs_info');
  assert.equal(needsInfoPage.items[0].review_reason, '补充回归范围');

  // 三个状态互斥；counts 不受 status 过滤影响。
  const awaitingPage = buildReviewList(db, { project_id: project.project_id, status: 'awaiting' });
  assert.equal(awaitingPage.total, 0);
  assert.deepEqual(awaitingPage.items, []);
  assert.deepEqual(awaitingPage.counts, {
    awaiting: 0,
    confirmed: 1,
    rejected: 1,
    needs_info: 1,
    superseded: 0,
    sla_breached: 0,
    total: 3,
  });
});

test('Review List：无 review 且任务非 submitted 的行是 superseded（R2 回归）', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  // 任务被取消：提交没有评审 → superseded，不再丢行。
  const cancelled = seedAwaiting(db, project.project_id, itemId, actor);
  db.prepare(`UPDATE tasks SET status = 'cancelled' WHERE task_id = ?`).run(cancelled.task.task_id);

  // 任务被手工打回 rework：同样 superseded。
  const rework = seedAwaiting(db, project.project_id, itemId, actor);
  db.prepare(`UPDATE tasks SET status = 'rework' WHERE task_id = ?`).run(rework.task.task_id);

  const page = buildReviewList(db, { project_id: project.project_id, status: 'superseded' });
  assert.equal(page.total, 2);
  const ids = page.items.map((one) => one.submission_id).sort();
  assert.deepEqual(
    ids,
    [cancelled.submission.submission_id, rework.submission.submission_id].sort(),
  );
  for (const item of page.items) {
    assert.equal(item.status, 'superseded');
    assert.equal(item.review_conclusion, null);
    assert.equal(item.sla_breached, false);
  }
  assert.equal(page.counts.superseded, 2);
  assert.equal(page.counts.total, 2);

  // 没有提交的任务仍然不入列。
  seedClaimedTask(db, project.project_id, itemId, actor);
  assert.equal(
    buildReviewList(db, { project_id: project.project_id, status: 'awaiting' }).total,
    0,
  );
});

test('Review List：同一提交取最新评审；最新提交无评审时回到 awaiting', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  // 同一提交先 needs_info 再 confirm：以最新评审为准。
  const resubmitted = seedAwaiting(db, project.project_id, itemId, actor);
  const submissionId = resubmitted.submission.submission_id;
  seedReview(db, submissionId, actor.actor_id, 'needs_info', { reason: '先要信息' });
  seedReview(db, submissionId, actor.actor_id, 'confirm', { reviewed_at: new Date().toISOString() });
  const confirmedPage = buildReviewList(db, { project_id: project.project_id, status: 'confirmed' });
  assert.equal(confirmedPage.total, 1);
  assert.equal(confirmedPage.items[0].submission_id, submissionId);
  assert.equal(confirmedPage.items[0].review_conclusion, 'confirm');
  assert.equal(
    buildReviewList(db, { project_id: project.project_id, status: 'needs_info' }).total,
    0,
  );

  // 打回后重新提交：默认只取最新提交 → awaiting，旧评审不顶替。
  const rework = seedAwaiting(db, project.project_id, itemId, actor);
  seedReview(db, rework.submission.submission_id, actor.actor_id, 'reject', { reason: '重做' });
  assert.equal(
    buildReviewList(db, { project_id: project.project_id, status: 'rejected' }).total,
    1,
  );

  claimTask(db, rework.task.task_id, actor.actor_id, { role: 'owner' });
  const second = seedSubmission(db, rework.task.task_id, actor);

  const awaitingPage = buildReviewList(db, { project_id: project.project_id, status: 'awaiting' });
  assert.equal(awaitingPage.total, 1);
  assert.equal(awaitingPage.items[0].submission_id, second.submission_id);
  assert.equal(awaitingPage.items[0].task_id, rework.task.task_id);
  assert.equal(awaitingPage.items[0].review_conclusion, null);
  assert.equal(
    buildReviewList(db, { project_id: project.project_id, status: 'rejected' }).total,
    0,
  );

  // include_history=1：两次提交都成行，旧提交仍是 rejected。
  const history = buildReviewList(db, {
    project_id: project.project_id,
    status: 'rejected',
    include_history: 1,
  });
  assert.equal(history.total, 1);
  assert.equal(history.items[0].submission_id, rework.submission.submission_id);
  assert.equal(
    buildReviewList(db, { project_id: project.project_id, status: 'awaiting', include_history: 1 }).total,
    1,
  );
});

test('Review List：SLA 只对 awaiting 生效，24 小时为边界', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  const recent = seedAwaiting(db, project.project_id, itemId, actor, {
    submitted_at: new Date(Date.now() - 23 * 3_600_000).toISOString(),
  });
  // 截断到整秒：SQLite datetime() 计算 sla_deadline 会丢掉毫秒，避免边界断言抖动。
  const overdueAt = new Date(
    Math.floor((Date.now() - 25 * 3_600_000) / 1000) * 1000,
  ).toISOString();
  const overdue = seedAwaiting(db, project.project_id, itemId, actor, {
    submitted_at: overdueAt,
  });

  const page = buildReviewList(db, { project_id: project.project_id, status: 'awaiting' });
  assert.equal(page.total, 2);
  // 默认 sort=sla：超时的排前面，其余按剩余时间升序。
  assert.equal(page.items[0].submission_id, overdue.submission.submission_id);
  assert.equal(page.items[0].sla_breached, true);
  assert.ok(page.items[0].sla_remaining_seconds < 0);
  assert.equal(page.items[1].submission_id, recent.submission.submission_id);
  assert.equal(page.items[1].sla_breached, false);
  assert.ok(page.items[1].sla_remaining_seconds > 0);
  assert.equal(page.counts.sla_breached, 1);

  // 注入 now 精确卡边界：正好 24 小时不算超时，超过才算。
  const submittedAt = overdue.submission.submitted_at;
  const overdueId = overdue.submission.submission_id;
  const atBoundary = buildReviewList(
    db,
    { project_id: project.project_id, status: 'awaiting' },
    { now: Date.parse(submittedAt) + REVIEW_SLA_HOURS * 3_600_000 },
  );
  const boundaryItem = atBoundary.items.find((one) => one.submission_id === overdueId);
  assert.ok(Math.abs(boundaryItem.age_seconds - REVIEW_SLA_HOURS * 3600) <= 1);
  assert.ok(Math.abs(boundaryItem.sla_remaining_seconds) <= 1);
  assert.equal(boundaryItem.sla_breached, boundaryItem.sla_remaining_seconds < 0);

  const overBoundary = buildReviewList(
    db,
    { project_id: project.project_id, status: 'awaiting' },
    { now: Date.parse(submittedAt) + (REVIEW_SLA_HOURS + 0.5) * 3_600_000 },
  );
  const overItem = overBoundary.items.find((one) => one.submission_id === overdueId);
  assert.equal(overItem.age_seconds, (REVIEW_SLA_HOURS + 0.5) * 3600);
  assert.equal(overItem.sla_remaining_seconds, -1800);
  assert.equal(overItem.sla_breached, true);

  // 已评审的不判 SLA，即使提交时间很久远；review_latency_seconds 仍返回。
  // 用同一基准时间，避免两次 Date.now() 的毫秒差把 3600 秒算成 3601。
  const reviewedBase = Date.now();
  const reviewed = seedAwaiting(db, project.project_id, itemId, actor, {
    submitted_at: new Date(reviewedBase - 48 * 3_600_000).toISOString(),
  });
  seedReview(db, reviewed.submission.submission_id, actor.actor_id, 'confirm', {
    reviewed_at: new Date(reviewedBase - 47 * 3_600_000).toISOString(),
  });
  const confirmedPage = buildReviewList(db, { project_id: project.project_id, status: 'confirmed' });
  assert.equal(confirmedPage.total, 1);
  assert.equal(confirmedPage.items[0].sla_breached, false);
  assert.equal(confirmedPage.items[0].review_latency_seconds, 3600);
  assert.ok(confirmedPage.items[0].age_seconds >= 48 * 3600);
});

test('Review List：项目级 review_sla_hours 覆盖默认阈值', async () => {
  await withFreshStore((store) => {
    // schema.sql 已包含该列；旧库测试里再模拟迁移后的形态。
    const columns = store.prepare('PRAGMA table_info(projects)').all().map((row) => row.name);
    if (!columns.includes('review_sla_hours')) {
      store.exec('ALTER TABLE projects ADD COLUMN review_sla_hours REAL');
    }
    const project = createProject(store, {
      name: `SLA 项目-${tag()}`,
      purpose: 'SLA 覆盖测试',
    });
    store.prepare('UPDATE projects SET review_sla_hours = 1 WHERE project_id = ?').run(project.project_id);

    const actor = seedActor(store);
    const itemId = seedItem(store, project.project_id).item_id;
    seedAwaiting(store, project.project_id, itemId, actor, {
      submitted_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    });

    const page = buildReviewList(store, { project_id: project.project_id, status: 'awaiting' });
    assert.equal(page.total, 1);
    assert.equal(page.items[0].sla_hours, 1);
    assert.equal(page.items[0].sla_source, 'project');
    assert.equal(page.items[0].sla_breached, true);
    assert.ok(page.items[0].sla_remaining_seconds < 0);
    assert.deepEqual(page.sla, { hours: 1, source: 'project' });
    assert.equal(page.counts.sla_breached, 1);
  });
});

test('Review List：project_id=all 跨项目聚合，单项目仍精确过滤', async () => {
  await withFreshStore((store) => {
    const projectA = seedProject(store, '项目A');
    const projectB = seedProject(store, '项目B');
    const actor = seedActor(store);
    const itemA = seedItem(store, projectA.project_id).item_id;
    const itemB = seedItem(store, projectB.project_id).item_id;

    const awaitingA = seedAwaiting(store, projectA.project_id, itemA, actor);
    const confirmedA = seedAwaiting(store, projectA.project_id, itemA, actor);
    seedReview(store, confirmedA.submission.submission_id, actor.actor_id, 'confirm');
    const awaitingB = seedAwaiting(store, projectB.project_id, itemB, actor);

    const allAwaiting = buildReviewList(store, { project_id: 'all', status: 'awaiting' });
    assert.equal(allAwaiting.total, 2);
    const ids = allAwaiting.items.map((one) => one.submission_id).sort();
    assert.deepEqual(
      ids,
      [awaitingA.submission.submission_id, awaitingB.submission.submission_id].sort(),
    );
    for (const item of allAwaiting.items) {
      assert.ok(item.project_id === projectA.project_id || item.project_id === projectB.project_id);
      assert.ok(item.project_name === projectA.name || item.project_name === projectB.name);
      assert.ok(item.href.startsWith('/sap-cloud/project/'));
    }
    assert.deepEqual(allAwaiting.sla, { hours: null, source: 'per_project' });
    assert.deepEqual(allAwaiting.counts, {
      awaiting: 2,
      confirmed: 1,
      rejected: 0,
      needs_info: 0,
      superseded: 0,
      sla_breached: 0,
      total: 3,
    });

    const allConfirmed = buildReviewList(store, { project_id: 'all', status: 'confirmed' });
    assert.equal(allConfirmed.total, 1);
    assert.equal(allConfirmed.items[0].project_id, projectA.project_id);
    assert.equal(allConfirmed.items[0].project_name, projectA.name);

    // 单项目只返回该项目。
    const onlyB = buildReviewList(store, { project_id: projectB.project_id, status: 'awaiting' });
    assert.equal(onlyB.total, 1);
    assert.equal(onlyB.items[0].submission_id, awaitingB.submission.submission_id);
  });
});

test('Review List：sort=submitted_at 倒序，sort=sla 超时优先', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  const overdue = seedAwaiting(db, project.project_id, itemId, actor, {
    submitted_at: new Date(Date.now() - 30 * 3_600_000).toISOString(),
  });
  const overdue2 = seedAwaiting(db, project.project_id, itemId, actor, {
    submitted_at: new Date(Date.now() - 25 * 3_600_000).toISOString(),
  });
  const fresh = seedAwaiting(db, project.project_id, itemId, actor, {
    submitted_at: new Date(Date.now() - 1 * 3_600_000).toISOString(),
  });

  const bySla = buildReviewList(db, { project_id: project.project_id, status: 'awaiting', sort: 'sla' });
  assert.deepEqual(bySla.items.map((one) => one.submission_id), [
    overdue.submission.submission_id,
    overdue2.submission.submission_id,
    fresh.submission.submission_id,
  ]);

  const bySubmitted = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    sort: 'submitted_at',
  });
  assert.deepEqual(bySubmitted.items.map((one) => one.submission_id), [
    fresh.submission.submission_id,
    overdue2.submission.submission_id,
    overdue.submission.submission_id,
  ]);
  assert.equal(bySubmitted.total, 3);
});

test('Review List：分页与 limit / offset 上限', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  const created = [];
  for (let index = 0; index < 3; index += 1) {
    const { submission } = seedAwaiting(db, project.project_id, itemId, actor, {
      submitted_at: new Date(Date.now() - (3 - index) * 3_600_000).toISOString(),
    });
    created.push(submission.submission_id);
  }

  const first = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    sort: 'submitted_at',
    limit: 2,
    offset: 0,
  });
  assert.equal(first.total, 3);
  assert.equal(first.limit, 2);
  assert.equal(first.has_more, true);
  assert.deepEqual(first.items.map((one) => one.submission_id), [created[2], created[1]]);

  const second = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    sort: 'submitted_at',
    limit: 2,
    offset: 2,
  });
  assert.equal(second.total, 3);
  assert.equal(second.offset, 2);
  assert.equal(second.has_more, false);
  assert.deepEqual(second.items.map((one) => one.submission_id), [created[0]]);

  // 上限值本身合法。
  const capped = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    limit: REVIEW_LIST_MAX_LIMIT,
    offset: REVIEW_LIST_MAX_OFFSET,
  });
  assert.equal(capped.limit, REVIEW_LIST_MAX_LIMIT);
  assert.equal(capped.offset, REVIEW_LIST_MAX_OFFSET);
  assert.equal(capped.items.length, 0);
  assert.equal(capped.has_more, false);

  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, limit: 0 }),
    (err) => err.code === 'REVIEW_LIMIT_INVALID' && err.status === 400,
  );
  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, limit: REVIEW_LIST_MAX_LIMIT + 1 }),
    (err) => err.code === 'REVIEW_LIMIT_INVALID' && err.status === 400,
  );
  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, limit: 'abc' }),
    (err) => err.code === 'REVIEW_LIMIT_INVALID' && err.status === 400,
  );
  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, offset: REVIEW_LIST_MAX_OFFSET + 1 }),
    (err) => err.code === 'REVIEW_OFFSET_OUT_OF_RANGE' && err.status === 400,
  );
  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, offset: -1 }),
    (err) => err.code === 'REVIEW_OFFSET_OUT_OF_RANGE' && err.status === 400,
  );
});

test('Review List：submitter 过滤（含协作者写入形态）', async () => {
  const project = seedProject(db);
  const owner = seedActor(db, 'Owner');
  const collaborator = seedActor(db, 'Collaborator');
  const itemId = seedItem(db, project.project_id).item_id;

  const mine = seedAwaiting(db, project.project_id, itemId, owner);

  // 协作者提交：submitted_by 落库为 "<actor_id> (collaborator)"。
  // owner 先提交把任务推进到 submitted，协作者再补一次提交（不改任务状态）。
  const { task } = seedClaimedTask(db, project.project_id, itemId, owner);
  seedSubmission(db, task.task_id, owner, {
    submitted_at: new Date(Date.now() - 120_000).toISOString(),
  });
  claimTask(db, task.task_id, collaborator.actor_id, { role: 'collaborator' });
  const contributed = seedSubmission(db, task.task_id, collaborator, {
    submitted_at: new Date().toISOString(),
  });
  assert.equal(contributed.submitted_by, `${collaborator.actor_id} (collaborator)`);

  const page = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    submitter: collaborator.actor_id,
  });
  assert.equal(page.total, 1);
  assert.equal(page.items[0].submission_id, contributed.submission_id);
  assert.equal(page.items[0].submitter_name, collaborator.display_name);
  assert.equal(page.items[0].submitter_type, 'human');

  const ownerPage = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    submitter: owner.actor_id,
  });
  assert.equal(ownerPage.total, 1);
  assert.equal(ownerPage.items[0].submission_id, mine.submission.submission_id);

  const none = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    submitter: 'act_missing',
  });
  assert.equal(none.total, 0);
  assert.deepEqual(none.items, []);
});

test('Review List：错误码与项目校验', async () => {
  const project = seedProject(db);

  assert.throws(
    () => buildReviewList(db, {}),
    (err) => err.code === 'REVIEW_PROJECT_REQUIRED' && err.status === 400,
  );

  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, status: 'pending' }),
    (err) => err.code === 'REVIEW_STATUS_INVALID' && err.status === 400,
  );

  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, sort: 'created_at' }),
    (err) => err.code === 'REVIEW_SORT_INVALID' && err.status === 400,
  );

  assert.throws(
    () => buildReviewList(db, { project_id: 'prj_missing', status: 'awaiting' }),
    (err) => err.code === 'PROJECT_NOT_FOUND' && err.status === 404,
  );

  // all 是保留字，不做项目存在性校验。
  const all = buildReviewList(db, { project_id: 'all', status: 'awaiting' });
  assert.equal(typeof all.total, 'number');
  assert.equal(REVIEW_LIST_STATUSES.length, 5);
});

test('HTTP：GET /reviews 返回 200 与分页/counts；错误走统一信封', async () => {
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;
  const { submission } = seedAwaiting(db, project.project_id, itemId, actor);

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(
      `${base}/reviews?project_id=${project.project_id}&status=awaiting&limit=5&offset=0&sort=sla`,
    );
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.total, 1);
    assert.equal(body.limit, 5);
    assert.equal(body.offset, 0);
    assert.equal(body.has_more, false);
    assert.equal(body.items[0].submission_id, submission.submission_id);
    assert.equal(body.items[0].status, 'awaiting');
    assert.equal(body.items[0].project_name, project.name);
    assert.equal(body.counts.awaiting, 1);
    assert.equal(body.counts.total, 1);

    const all = await fetch(`${base}/reviews?project_id=all&status=awaiting&include_history=1`);
    assert.equal(all.status, 200);
    assert.ok((await all.json()).total >= 1);

    const badStatus = await fetch(`${base}/reviews?project_id=${project.project_id}&status=done`);
    assert.equal(badStatus.status, 400);
    const badBody = await badStatus.json();
    assert.equal(badBody.ok, false);
    assert.equal(badBody.code, 'REVIEW_STATUS_INVALID');

    const badSort = await fetch(`${base}/reviews?project_id=${project.project_id}&sort=created_at`);
    assert.equal(badSort.status, 400);
    assert.equal((await badSort.json()).code, 'REVIEW_SORT_INVALID');

    const badLimit = await fetch(`${base}/reviews?project_id=${project.project_id}&limit=51`);
    assert.equal(badLimit.status, 400);
    assert.equal((await badLimit.json()).code, 'REVIEW_LIMIT_INVALID');

    const badOffset = await fetch(`${base}/reviews?project_id=${project.project_id}&offset=1001`);
    assert.equal(badOffset.status, 400);
    assert.equal((await badOffset.json()).code, 'REVIEW_OFFSET_OUT_OF_RANGE');

    const missing = await fetch(`${base}/reviews?status=awaiting`);
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).code, 'REVIEW_PROJECT_REQUIRED');

    const notFound = await fetch(`${base}/reviews?project_id=prj_missing&status=awaiting`);
    assert.equal(notFound.status, 404);
    assert.equal((await notFound.json()).code, 'PROJECT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Review List：submission_index 按任务提交历史 1 起编号', async () => {
  const project = seedProject(db, 'Index 项目');
  const actor = seedActor(db, 'IndexActor');
  const itemId = seedItem(db, project.project_id).item_id;
  const { task } = seedClaimedTask(db, project.project_id, itemId, actor);

  const base = Date.now() - 900_000;
  const first = seedSubmission(db, task.task_id, actor, {
    submitted_at: new Date(base).toISOString(),
  });
  const second = seedSubmission(db, task.task_id, actor, {
    submitted_at: new Date(base + 60_000).toISOString(),
  });
  const third = seedSubmission(db, task.task_id, actor, {
    submitted_at: new Date(base + 120_000).toISOString(),
  });

  const history = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    include_history: 1,
    sort: 'submitted_at',
  });
  assert.equal(history.total, 3);
  assert.deepEqual(
    history.items.map((one) => [one.submission_id, one.submission_index]),
    [[third.submission_id, 3], [second.submission_id, 2], [first.submission_id, 1]],
  );

  // 默认只返回最新提交，序号仍是该任务历史中的 3。
  const latest = buildReviewList(db, { project_id: project.project_id, status: 'awaiting' });
  assert.equal(latest.total, 1);
  assert.equal(latest.items[0].submission_id, third.submission_id);
  assert.equal(latest.items[0].submission_index, 3);
});

test('Review List：submitter=me 解析当前 actor；缺 actor 400', async () => {
  const project = seedProject(db, 'Me 项目');
  const owner = seedActor(db, 'MeOwner');
  const other = seedActor(db, 'MeOther');
  const itemId = seedItem(db, project.project_id).item_id;

  const mine = seedAwaiting(db, project.project_id, itemId, owner);
  const theirs = seedAwaiting(db, project.project_id, itemId, other);

  const me = buildReviewList(db, {
    project_id: project.project_id,
    status: 'awaiting',
    submitter: 'me',
    actor_id: owner.actor_id,
  });
  assert.equal(me.total, 1);
  assert.equal(me.items[0].submission_id, mine.submission.submission_id);

  // 大小写/空白归一，options.actorId 作为兜底。
  const meUpper = buildReviewList(
    db,
    { project_id: project.project_id, status: 'awaiting', submitter: ' ME ' },
    { actorId: other.actor_id },
  );
  assert.equal(meUpper.total, 1);
  assert.equal(meUpper.items[0].submission_id, theirs.submission.submission_id);

  assert.throws(
    () => buildReviewList(db, { project_id: project.project_id, status: 'awaiting', submitter: 'me' }),
    (err) => err.code === 'REVIEW_ACTOR_REQUIRED' && err.status === 400,
  );
  assert.throws(
    () => buildReviewList(db, {
      project_id: project.project_id,
      status: 'awaiting',
      submitter: 'me',
      actor_id: '   ',
    }),
    (err) => err.code === 'REVIEW_ACTOR_REQUIRED' && err.status === 400,
  );
});

test('Review List：全局分页 has_more / next_offset / offset 上限', async () => {
  await withFreshStore(async (store) => {
    const project = seedProject(store, 'Global 项目');
    const actor = seedActor(store, 'GlobalActor');
    const itemId = seedItem(store, project.project_id).item_id;

    const created = [];
    for (let index = 0; index < 3; index += 1) {
      const { submission } = seedAwaiting(store, project.project_id, itemId, actor, {
        submitted_at: new Date(Date.now() - (3 - index) * 3_600_000).toISOString(),
      });
      created.push(submission.submission_id);
    }

    const first = buildReviewList(store, {
      project_id: 'all',
      status: 'awaiting',
      sort: 'submitted_at',
      limit: 2,
      offset: 0,
    });
    assert.equal(first.total, 3);
    assert.equal(first.has_more, true);
    assert.equal(first.next_offset, 2);
    assert.deepEqual(first.items.map((one) => one.submission_id), [created[2], created[1]]);

    const second = buildReviewList(store, {
      project_id: 'all',
      status: 'awaiting',
      sort: 'submitted_at',
      limit: 2,
      offset: first.next_offset,
    });
    assert.equal(second.total, 3);
    assert.equal(second.offset, 2);
    assert.equal(second.has_more, false);
    assert.equal(second.next_offset, null);
    assert.deepEqual(second.items.map((one) => one.submission_id), [created[0]]);

    // offset 上限值本身合法，但没有下一页。
    const capped = buildReviewList(store, {
      project_id: 'all',
      status: 'awaiting',
      offset: REVIEW_LIST_MAX_OFFSET,
    });
    assert.equal(capped.offset, REVIEW_LIST_MAX_OFFSET);
    assert.equal(capped.items.length, 0);
    assert.equal(capped.has_more, false);
    assert.equal(capped.next_offset, null);

    assert.throws(
      () => buildReviewList(store, { project_id: 'all', offset: REVIEW_LIST_MAX_OFFSET + 1 }),
      (err) => err.code === 'REVIEW_OFFSET_OUT_OF_RANGE' && err.status === 400,
    );
  });
});

test('HTTP：GET /reviews?submitter=me 需要 actor_id，支持 Bearer token', async () => {
  const project = seedProject(db, 'HTTP Me 项目');
  const owner = seedActor(db, 'HttpOwner');
  const other = seedActor(db, 'HttpOther');
  const itemId = seedItem(db, project.project_id).item_id;
  const mine = seedAwaiting(db, project.project_id, itemId, owner);
  seedAwaiting(db, project.project_id, itemId, other);
  const { token } = issueCredential(db, owner.actor_id, { label: 'reviews-me-test' });

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const byQuery = await fetch(
      `${base}/reviews?project_id=${project.project_id}&status=awaiting&submitter=me&actor_id=${owner.actor_id}`,
    );
    assert.equal(byQuery.status, 200);
    const body = await byQuery.json();
    assert.equal(body.total, 1);
    assert.equal(body.items[0].submission_id, mine.submission.submission_id);
    assert.equal(body.items[0].submission_index, 1);

    const byToken = await fetch(
      `${base}/reviews?project_id=${project.project_id}&status=awaiting&submitter=me`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    assert.equal(byToken.status, 200);
    const tokenBody = await byToken.json();
    assert.equal(tokenBody.total, 1);
    assert.equal(tokenBody.items[0].submission_id, mine.submission.submission_id);

    const missing = await fetch(
      `${base}/reviews?project_id=${project.project_id}&status=awaiting&submitter=me`,
    );
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).code, 'REVIEW_ACTOR_REQUIRED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
