// P0 §3.2 / P0-spec §4.2：Inbox 聚合。
// 覆盖：actor 必填/404/403、三组聚合与计数同源、unread 只过滤通知、
// 通知只返回该 actor、分页、空态、HTTP 错误信封。
// 说明：整个文件共用一个临时库（建库迁移成本高），每个测试用独立主体/项目隔离。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildInbox } from '../../center/src/db/inbox.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createActor, setActorStatus } from '../../center/src/db/actors.mjs';
import { createTask } from '../../center/src/db/tasks.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createTrunkChange } from '../../center/src/db/changes.mjs';
import { addImpact } from '../../center/src/db/impacts.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission } from '../../center/src/db/submissions.mjs';
import { createNotification, markRead } from '../../center/src/db/notifications.mjs';
import { ROUTES as INBOX_ROUTES } from '../../center/src/http/routes/inbox.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-inbox-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

/** 空态测试需要全局无数据，单独开一个临时库。 */
async function withFreshStore(fn) {
  const file = path.join(os.tmpdir(), `sap-inbox-fresh-${process.pid}-${Date.now()}-${tag()}.db`);
  const store = await openStoreAsync(file);
  try {
    return await fn(store);
  } finally {
    store.close();
    fs.rmSync(file, { force: true });
  }
}

function seedProject(name = 'Inbox 项目') {
  return createProject(db, { name: `${name}-${tag()}`, purpose: 'Inbox 测试' });
}

function seedActor(name = '王五') {
  return createActor(db, { type: 'human', display_name: `${name}-${tag()}` });
}

function seedTrunkItem(projectId) {
  return createTrunkItem(db, {
    project_id: projectId,
    kind: 'goal',
    statement: `Inbox 目标-${tag()}`,
    rationale: 'Inbox 测试',
    status: 'active',
    created_by: 'seed',
  });
}

function seedSubmittedTask(projectId, itemId, actor) {
  const task = createTask(db, {
    project_id: projectId,
    purpose: `待评审任务-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
    created_by: actor.actor_id,
  });
  claimTask(db, task.task_id, actor.actor_id, { role: 'owner' });
  createSubmission(db, {
    task_id: task.task_id,
    summary: '完成',
    submitted_by: actor.actor_id,
    commit_refs: [`${tag()}${tag()}${tag()}${tag()}`],
  });
  return task;
}

function seedNotification(actorId, projectId, refId) {
  return createNotification(db, {
    actor_id: actorId,
    kind: 'review_requested',
    title: `通知-${tag()}`,
    dedupe_key: `inbox-${tag()}`,
    project_id: projectId,
    ref_type: 'task',
    ref_id: refId,
  });
}

test('Inbox：actor_id 缺失 400，不存在 404，非 active 403', async () => {
  assert.throws(
    () => buildInbox(db, {}),
    (error) => error.code === 'INBOX_ACTOR_REQUIRED' && error.status === 400,
  );
  assert.throws(
    () => buildInbox(db, { actor_id: 'act_missing' }),
    (error) => error.code === 'ACTOR_NOT_FOUND' && error.status === 404,
  );

  const actor = seedActor();
  setActorStatus(db, actor.actor_id, 'disabled');
  assert.throws(
    () => buildInbox(db, { actor_id: actor.actor_id }),
    (error) => error.code === 'ACTOR_INACTIVE' && error.status === 403,
  );
});

test('Inbox：三组聚合，计数与列表 total 同源', async () => {
  const project = seedProject();
  const actor = seedActor();
  const itemId = seedTrunkItem(project.project_id).item_id;

  const task = seedSubmittedTask(project.project_id, itemId, actor);
  const change = createTrunkChange(db, {
    project_id: project.project_id,
    reason: `Inbox 变更-${tag()}`,
    created_by: actor.actor_id,
  });
  const impact = addImpact(db, {
    source_type: 'trunk_change',
    source_id: change.change_id,
    target_type: 'task',
    target_id: task.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'Inbox 影响',
  });
  const notification = seedNotification(actor.actor_id, project.project_id, task.task_id);

  const inbox = buildInbox(db, { actor_id: actor.actor_id, limit: 20 });

  assert.equal(inbox.actor.actor_id, actor.actor_id);
  assert.match(inbox.generated_at, /Z$/);

  // 三组 {total, items}
  for (const group of ['notifications', 'review_requests', 'impacts_to_check']) {
    assert.equal(typeof inbox[group].total, 'number');
    assert.ok(Array.isArray(inbox[group].items));
    assert.equal(inbox[group].limit, 20);
    assert.equal(inbox[group].offset, 0);
    assert.equal(typeof inbox[group].has_more, 'boolean');
  }

  // 计数与 total 同源
  assert.equal(inbox.unread_count, inbox.notifications.total);
  assert.equal(inbox.review_count, inbox.review_requests.total);
  assert.equal(inbox.impact_count, inbox.impacts_to_check.total);

  // 通知只返回该 actor 的
  assert.ok(inbox.notifications.items.some((item) => item.id === notification.notification_id));
  assert.ok(inbox.notifications.items.every((item) => item.kind === 'notification'));

  // 待评审
  const review = inbox.review_requests.items.find((item) => item.task_id === task.task_id);
  assert.ok(review, '应包含 submitted 任务');
  assert.equal(review.kind, 'review');
  assert.equal(review.submitter, actor.actor_id);
  assert.ok(review.submitted_at);
  assert.ok(review.href.startsWith('/sap-cloud/project/'));
  assert.ok(!review.href.includes('/sap-cloud/api'));

  // 待检查影响
  const impactItem = inbox.impacts_to_check.items.find((item) => item.id === impact.impact_item_id);
  assert.ok(impactItem, '应包含 to_check 影响项');
  assert.equal(impactItem.kind, 'impact');
  assert.equal(impactItem.target_type, 'task');
  assert.equal(impactItem.change_id, change.change_id);
});

test('Inbox：unread 只过滤通知，不影响待评审与影响', async () => {
  const project = seedProject();
  const actor = seedActor();
  const itemId = seedTrunkItem(project.project_id).item_id;

  const task = seedSubmittedTask(project.project_id, itemId, actor);
  const first = seedNotification(actor.actor_id, project.project_id, task.task_id);
  seedNotification(actor.actor_id, project.project_id, task.task_id);
  markRead(db, first.notification_id, actor.actor_id);

  const all = buildInbox(db, { actor_id: actor.actor_id, limit: 20 });
  const unreadOnly = buildInbox(db, { actor_id: actor.actor_id, unread: '1', limit: 20 });

  assert.equal(all.notifications.total, 2);
  assert.equal(unreadOnly.notifications.total, 1);
  assert.ok(unreadOnly.notifications.items.every((item) => item.unread === true));

  // 待评审与影响不受 unread 影响
  assert.equal(unreadOnly.review_requests.total, all.review_requests.total);
  assert.equal(unreadOnly.impacts_to_check.total, all.impacts_to_check.total);
  assert.equal(unreadOnly.review_count, all.review_count);
  assert.equal(unreadOnly.impact_count, all.impact_count);
});

test('Inbox：通知只返回该 actor 的', async () => {
  const project = seedProject();
  const actor = seedActor('甲');
  const other = seedActor('乙');

  const mine = seedNotification(actor.actor_id, project.project_id, 'task_x');
  seedNotification(other.actor_id, project.project_id, 'task_y');

  const inbox = buildInbox(db, { actor_id: actor.actor_id, limit: 20 });
  const ids = inbox.notifications.items.map((item) => item.id);
  assert.ok(ids.includes(mine.notification_id));
  assert.equal(inbox.notifications.items.length, 1);
  assert.equal(inbox.unread_count, 1);
});

test('Inbox：分页 limit / offset / has_more', async () => {
  const project = seedProject();
  const actor = seedActor();
  for (let index = 0; index < 5; index += 1) {
    seedNotification(actor.actor_id, project.project_id, `task_${index}`);
  }

  const first = buildInbox(db, { actor_id: actor.actor_id, limit: 2 });
  assert.equal(first.notifications.total, 5);
  assert.equal(first.notifications.items.length, 2);
  assert.equal(first.notifications.has_more, true);

  const second = buildInbox(db, { actor_id: actor.actor_id, limit: 2, offset: 4 });
  assert.equal(second.notifications.total, 5);
  assert.equal(second.notifications.items.length, 1);
  assert.equal(second.notifications.has_more, false);

  const firstIds = first.notifications.items.map((item) => item.id);
  const secondIds = second.notifications.items.map((item) => item.id);
  assert.deepEqual(firstIds.filter((id) => secondIds.includes(id)), []);

  // 非法 limit 归一化
  assert.equal(buildInbox(db, { actor_id: actor.actor_id, limit: 'abc' }).notifications.limit, 20);
  assert.equal(buildInbox(db, { actor_id: actor.actor_id, limit: 0 }).notifications.limit, 1);
});

test('Inbox：空态返回空数组与 0 计数', async () => {
  await withFreshStore(async (fresh) => {
    const actor = createActor(fresh, { type: 'human', display_name: `空主体-${tag()}` });
    const inbox = buildInbox(fresh, { actor_id: actor.actor_id });

    assert.deepEqual(inbox.notifications.items, []);
    assert.deepEqual(inbox.review_requests.items, []);
    assert.deepEqual(inbox.impacts_to_check.items, []);
    assert.equal(inbox.unread_count, 0);
    assert.equal(inbox.review_requests.total, 0);
    assert.equal(inbox.impacts_to_check.total, 0);
  });
});

test('HTTP：GET /inbox 返回 200；缺 actor_id 400', async () => {
  const project = seedProject();
  const actor = seedActor();
  seedNotification(actor.actor_id, project.project_id, 'task_http');

  const server = createServer(db, { routes: INBOX_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(`${base}/inbox?actor_id=${actor.actor_id}`);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.actor.actor_id, actor.actor_id);
    assert.equal(body.unread_count, body.notifications.total);
    assert.equal(body.review_count, body.review_requests.total);
    assert.equal(body.impact_count, body.impacts_to_check.total);

    const missing = await fetch(`${base}/inbox`);
    assert.equal(missing.status, 400);
    const missingBody = await missing.json();
    assert.equal(missingBody.ok, false);
    assert.equal(missingBody.code, 'INBOX_ACTOR_REQUIRED');

    const notFound = await fetch(`${base}/inbox?actor_id=act_missing`);
    assert.equal(notFound.status, 404);
    assert.equal((await notFound.json()).code, 'ACTOR_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// P2 §5 / P2-spec §6.6 F26–F31：project_id=all|prj_x 跨项目收件箱。

test('Inbox：project_id=all 跨项目，item 带 project_name，projects 摘要计数一致', async () => {
  const projectA = seedProject('InboxAllA');
  const projectB = seedProject('InboxAllB');
  const actor = seedActor('跨项目收件人');
  const itemA = seedTrunkItem(projectA.project_id).item_id;
  const itemB = seedTrunkItem(projectB.project_id).item_id;

  const taskA = seedSubmittedTask(projectA.project_id, itemA, actor);
  const taskB = seedSubmittedTask(projectB.project_id, itemB, actor);
  seedNotification(actor.actor_id, projectA.project_id, taskA.task_id);
  seedNotification(actor.actor_id, projectB.project_id, taskB.task_id);

  const changeA = createTrunkChange(db, {
    project_id: projectA.project_id,
    reason: `InboxAll 变更A-${tag()}`,
    created_by: actor.actor_id,
  });
  const impactA = addImpact(db, {
    source_type: 'trunk_change',
    source_id: changeA.change_id,
    target_type: 'task',
    target_id: taskA.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'InboxAll 影响A',
  });
  const changeB = createTrunkChange(db, {
    project_id: projectB.project_id,
    reason: `InboxAll 变更B-${tag()}`,
    created_by: actor.actor_id,
  });
  const impactB = addImpact(db, {
    source_type: 'trunk_change',
    source_id: changeB.change_id,
    target_type: 'task',
    target_id: taskB.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'InboxAll 影响B',
  });

  const inbox = buildInbox(db, {
    actor_id: actor.actor_id,
    project_id: 'all',
    unread: '1',
    limit: 20,
  });

  assert.equal(inbox.scope, 'all');
  assert.ok(Array.isArray(inbox.projects), 'projects 摘要必返');

  // 跨项目：两边的待评审与影响都在
  const reviewIds = inbox.review_requests.items.map((item) => item.task_id);
  assert.ok(reviewIds.includes(taskA.task_id));
  assert.ok(reviewIds.includes(taskB.task_id));
  const impactIds = inbox.impacts_to_check.items.map((item) => item.id);
  assert.ok(impactIds.includes(impactA.impact_item_id));
  assert.ok(impactIds.includes(impactB.impact_item_id));

  // F29：每个 item 带 project_id / project_name
  const items = [
    ...inbox.notifications.items,
    ...inbox.review_requests.items,
    ...inbox.impacts_to_check.items,
  ];
  assert.ok(items.length > 0);
  for (const item of items) {
    assert.equal(typeof item.project_id, 'string');
    assert.notEqual(item.project_id, 'all');
    assert.equal(typeof item.project_name, 'string');
    assert.ok(item.project_name.length > 0);
  }
  const reviewA = inbox.review_requests.items.find((item) => item.task_id === taskA.task_id);
  assert.equal(reviewA.project_name, projectA.name);
  const reviewB = inbox.review_requests.items.find((item) => item.task_id === taskB.task_id);
  assert.equal(reviewB.project_name, projectB.name);

  // F30：projects 摘要 { project_id, name, counts: { unread, review, impact } }
  const summaryA = inbox.projects.find((row) => row.project_id === projectA.project_id);
  const summaryB = inbox.projects.find((row) => row.project_id === projectB.project_id);
  assert.ok(summaryA && summaryB);
  assert.deepEqual(Object.keys(summaryA.counts).sort(), ['impact', 'review', 'unread']);
  assert.equal(summaryA.name, projectA.name);
  assert.equal(summaryA.counts.unread, 1);
  assert.equal(summaryA.counts.review, 1);
  assert.equal(summaryA.counts.impact, 1);
  assert.equal(summaryB.counts.unread, 1);
  assert.equal(summaryB.counts.review, 1);
  assert.equal(summaryB.counts.impact, 1);

  // 计数与 total 同源：sum(projects[].counts.X) === 顶层计数 === 段 total
  const sum = (key) => inbox.projects.reduce((total, row) => total + row.counts[key], 0);
  assert.equal(sum('unread'), inbox.unread_count);
  assert.equal(sum('unread'), inbox.notifications.total);
  assert.equal(sum('review'), inbox.review_count);
  assert.equal(sum('review'), inbox.review_requests.total);
  assert.equal(sum('impact'), inbox.impact_count);
  assert.equal(sum('impact'), inbox.impacts_to_check.total);
});

test('Inbox：project_id=prj_x 只返回该项目，total 按项目重算', async () => {
  const projectA = seedProject('InboxOneA');
  const projectB = seedProject('InboxOneB');
  const actor = seedActor('单项目收件人');
  const itemA = seedTrunkItem(projectA.project_id).item_id;
  const itemB = seedTrunkItem(projectB.project_id).item_id;

  const taskA = seedSubmittedTask(projectA.project_id, itemA, actor);
  const taskB = seedSubmittedTask(projectB.project_id, itemB, actor);
  const mine = seedNotification(actor.actor_id, projectA.project_id, taskA.task_id);
  seedNotification(actor.actor_id, projectB.project_id, taskB.task_id);

  const changeA = createTrunkChange(db, {
    project_id: projectA.project_id,
    reason: `InboxOne 变更A-${tag()}`,
    created_by: actor.actor_id,
  });
  const impactA = addImpact(db, {
    source_type: 'trunk_change',
    source_id: changeA.change_id,
    target_type: 'task',
    target_id: taskA.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'InboxOne 影响A',
  });
  const changeB = createTrunkChange(db, {
    project_id: projectB.project_id,
    reason: `InboxOne 变更B-${tag()}`,
    created_by: actor.actor_id,
  });
  const impactB = addImpact(db, {
    source_type: 'trunk_change',
    source_id: changeB.change_id,
    target_type: 'task',
    target_id: taskB.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'InboxOne 影响B',
  });

  const inbox = buildInbox(db, {
    actor_id: actor.actor_id,
    project_id: projectA.project_id,
    limit: 20,
  });

  assert.equal(inbox.scope, 'project');
  assert.ok(inbox.notifications.items.every((item) => item.project_id === projectA.project_id));
  assert.ok(inbox.notifications.items.some((item) => item.notification_id === mine.notification_id));
  assert.ok(inbox.review_requests.items.every((item) => item.project_id === projectA.project_id));
  assert.ok(inbox.review_requests.items.some((item) => item.task_id === taskA.task_id));
  assert.ok(!inbox.review_requests.items.some((item) => item.task_id === taskB.task_id));
  assert.ok(inbox.impacts_to_check.items.every((item) => item.project_id === projectA.project_id));
  assert.ok(inbox.impacts_to_check.items.some((item) => item.id === impactA.impact_item_id));
  assert.ok(!inbox.impacts_to_check.items.some((item) => item.id === impactB.impact_item_id));

  // total 用同一项目条件重算
  const expectedReview = Number(db.prepare(
    "SELECT COUNT(*) AS n FROM tasks WHERE status = 'submitted' AND project_id = ?",
  ).get(projectA.project_id).n);
  assert.equal(inbox.review_requests.total, expectedReview);
  assert.equal(inbox.review_count, expectedReview);
  assert.equal(inbox.unread_count, 1);
  assert.equal(inbox.notifications.total, 1);

  // 单项目摘要只列该项目
  assert.equal(inbox.projects.length, 1);
  assert.equal(inbox.projects[0].project_id, projectA.project_id);
  assert.equal(inbox.projects[0].counts.review, expectedReview);
});

test('Inbox：项目不存在 404 PROJECT_NOT_FOUND', async () => {
  const actor = seedActor('项目404');
  assert.throws(
    () => buildInbox(db, { actor_id: actor.actor_id, project_id: 'prj_missing' }),
    (error) => error.code === 'PROJECT_NOT_FOUND' && error.status === 404,
  );
});

test('Inbox：project_id / scope_project_id 为 NULL 归入 [未归属]，不丢弃', async () => {
  const actor = seedActor('未归属主体');
  const notification = createNotification(db, {
    actor_id: actor.actor_id,
    kind: 'system',
    title: `无项目通知-${tag()}`,
    dedupe_key: `unassigned-${tag()}`,
  });

  // 来源不存在的制品 → LEFT JOIN 后 scope_project_id 为 NULL（绕过 addImpact 的存在性校验）
  const orphanId = `imp_orphan_${tag()}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO impact_items (impact_item_id, change_id, source_type, source_id, target_type,
        target_id, assessment_status, resolution, updated_at, created_at)
     VALUES (?, NULL, 'artifact', ?, 'task', ?, 'to_check', 'pending', ?, ?)`,
  ).run(orphanId, `art_missing_${tag()}`, `task_${tag()}`, now, now);

  const all = buildInbox(db, { actor_id: actor.actor_id, limit: 20 });

  const unassignedNotification = all.notifications.items
    .find((item) => item.notification_id === notification.notification_id);
  assert.ok(unassignedNotification);
  assert.equal(unassignedNotification.project_id, null);
  assert.equal(unassignedNotification.project_name, '[未归属]');

  const orphan = all.impacts_to_check.items.find((item) => item.id === orphanId);
  assert.ok(orphan, '未归属影响项不应被丢弃');
  assert.equal(orphan.project_id, null);
  assert.equal(orphan.project_name, '[未归属]');

  const unassignedSummary = all.projects.find((row) => row.project_id === null);
  assert.ok(unassignedSummary, 'projects 摘要应包含 [未归属]');
  assert.equal(unassignedSummary.name, '[未归属]');
  assert.ok(unassignedSummary.counts.impact >= 1);

  // 单项目模式不出现未归属影响
  const project = seedProject('未归属对照');
  const single = buildInbox(db, { actor_id: actor.actor_id, project_id: project.project_id });
  assert.ok(!single.impacts_to_check.items.some((item) => item.id === orphanId));
});

test('HTTP：GET /inbox?project_id=all 200；project_id 不存在 404', async () => {
  const project = seedProject('InboxHTTPAll');
  const actor = seedActor('InboxHTTPAll主体');
  seedNotification(actor.actor_id, project.project_id, 'task_http_all');

  const server = createServer(db, { routes: INBOX_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(`${base}/inbox?actor_id=${actor.actor_id}&project_id=all`);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.scope, 'all');
    assert.ok(Array.isArray(body.projects));
    assert.ok(body.projects.some((row) => row.project_id === project.project_id));

    const single = await fetch(
      `${base}/inbox?actor_id=${actor.actor_id}&project_id=${project.project_id}`,
    );
    assert.equal(single.status, 200);
    const singleBody = await single.json();
    assert.equal(singleBody.scope, 'project');
    assert.ok(singleBody.notifications.items.every((item) => item.project_id === project.project_id));

    const notFound = await fetch(
      `${base}/inbox?actor_id=${actor.actor_id}&project_id=prj_missing`,
    );
    assert.equal(notFound.status, 404);
    assert.equal((await notFound.json()).code, 'PROJECT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
