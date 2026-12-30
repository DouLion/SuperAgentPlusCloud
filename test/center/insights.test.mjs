// Center 运营洞察测试（P4 §4）：GET /sap-cloud/api/insights?project_id=<id|all>
// 覆盖：空数据、单项目/跨项目隔离、项目不存在 404、四组指标口径（评审 / 任务 / Agent / 记忆）、
// HTTP 路由 200 与错误信封。
// 运行：node --test test/center/insights.test.mjs
//
// 每个测试用独立临时库，保证计数确定、互不干扰。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildInsights } from '../../center/src/db/insights.mjs';
import { createFeedback } from '../../center/src/db/feedback.mjs';
import {
  openStoreAsync,
  createProject,
  createActor,
  addMember,
  issueCredential,
  createTrunkItem,
  createTask,
  claimTask,
  createSubmission,
  createReview,
} from '../../center/src/store.mjs';
import { ROUTES as INSIGHTS_ROUTES } from '../../center/src/http/routes/insights.mjs';
import { createServer } from '../../center/src/server.mjs';

let seq = 0;

/** 每个测试用独立临时库，保证计数确定、互不干扰。 */
async function withDb(fn) {
  const file = path.join(
    os.tmpdir(),
    `sap-insights-test-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.db`,
  );
  const db = await openStoreAsync(file);
  try {
    await fn(db);
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
}

function iso(ms) {
  return new Date(ms).toISOString();
}

function tag() {
  seq += 1;
  return `${Date.now().toString(16)}-${seq}`;
}

function seedProject(db, extra = {}) {
  return createProject(db, { name: `洞察项目-${tag()}`, purpose: 'Insights 测试', ...extra });
}

function seedActor(db, name = '张三') {
  return createActor(db, { type: 'human', display_name: `${name}-${tag()}` });
}

/** 建一个 active 主干条目（默认带 rationale 与来源）。 */
function seedItem(db, projectId, extra = {}) {
  return createTrunkItem(db, {
    project_id: projectId,
    kind: 'goal',
    statement: `洞察条目-${tag()}`,
    rationale: 'Insights 测试',
    status: 'active',
    source_refs: ['docs/p4/P4-brief.md'],
    created_by: 'seed',
    ...extra,
  });
}

/** 建一个已开放任务并认领，返回 { task, claim }。 */
function seedClaimedTask(db, projectId, itemId, actor, extra = {}) {
  const task = createTask(db, {
    project_id: projectId,
    purpose: `洞察任务-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
    created_by: actor.actor_id,
    ...extra,
  });
  const { claim } = claimTask(db, task.task_id, actor.actor_id, { role: 'owner' });
  return { task, claim };
}

/** 提交一次成果（owner 提交会把任务推进到 submitted）。 */
function seedSubmission(db, taskId, actor, submittedAt) {
  return createSubmission(db, {
    task_id: taskId,
    summary: '完成',
    submitted_by: actor.actor_id,
    commit_refs: [`${tag()}${tag()}${tag()}${tag()}`],
    ...(submittedAt ? { submitted_at: submittedAt } : {}),
  });
}

function seedConfirm(db, submissionId, reviewerId, reviewedAt) {
  return createReview(db, {
    submission_id: submissionId,
    reviewer_id: reviewerId,
    conclusion: 'confirm',
    criterion_results: [{ criterion: 'npm test', result: 'pass' }],
    ...(reviewedAt ? { reviewed_at: reviewedAt } : {}),
  });
}

// ── P5 反馈（feedback_items，P5-brief §2/§3.6）────────────────────────────
// 表由 schema.sql 建；这里走反馈后端的 createFeedback 真实写入路径。
const DAY_MS = 24 * 60 * 60 * 1000;

/** 落一条反馈（走 createFeedback，支持注入 created_at）。 */
function seedFeedback(db, extra = {}) {
  const { status: extraStatus, severity: extraSeverity, source: extraSource, created_at: extraCreatedAt, ...rest } = extra;
  const created = createFeedback(db, {
    kind: 'bug',
    title: `反馈-${tag()}`,
    severity: 'normal',
    source: 'web',
    ...rest,
  });
  const status = extraStatus ?? 'new';
  const severity = extraSeverity ?? 'normal';
  const source = extraSource ?? 'web';
  const createdAt = extraCreatedAt ?? new Date().toISOString();
  db.prepare('UPDATE feedback_items SET status = ?, severity = ?, source = ?, created_at = ?, updated_at = ? WHERE feedback_id = ?')
    .run(status, severity, source, createdAt, createdAt, created.feedback_id);
  return db.prepare('SELECT * FROM feedback_items WHERE feedback_id = ?').get(created.feedback_id);
}

/** 反馈指标的空结构（P5 §3.6：计数 0、by_page 空；trend 逐日补 0，单独断言）。 */
function emptyFeedback() {
  return {
    new: 0,
    triaged: 0,
    accepted: 0,
    rejected: 0,
    duplicate: 0,
    implemented: 0,
    closed: 0,
    total: 0,
    by_kind: { bug: 0, feature: 0, improvement: 0, question: 0, praise: 0 },
    by_severity: { low: 0, normal: 0, high: 0, critical: 0 },
    by_source: { web: 0, cli: 0, mcp: 0, api: 0 },
    by_page: [],
  };
}

/** 空数据断言：计数全 0、by_page 空、trend 为 days 天逐日 0。 */
function assertEmptyFeedback(fb, days = 14) {
  const { trend, ...rest } = fb;
  assert.deepEqual(rest, emptyFeedback());
  assert.equal(trend.length, days);
  assert.ok(trend.every((point) => point.count === 0));
}

test('Insights：空数据返回完整结构与 0/null（跨项目）', async () => withDb(async (db) => {
  const now = Date.now();
  const view = buildInsights(db, { project_id: 'all' }, { now });

  assert.equal(view.generated_at, iso(now));
  assert.equal(view.scope, 'all');
  assert.equal(view.project_id, null);

  assert.deepEqual(view.reviews, {
    awaiting: 0,
    confirmed: 0,
    rejected: 0,
    needs_info: 0,
    superseded: 0,
    sla_breached: 0,
    avg_latency_hours: null,
    sla_breach_rate: 0,
  });
  assert.deepEqual(view.tasks, {
    open: 0,
    claimed: 0,
    submitted: 0,
    accepted: 0,
    rework: 0,
    throughput_7d: 0,
  });
  assert.deepEqual(view.agents, { actors: 0, online: 0, active_claims: 0, stuck: 0 });
  assert.deepEqual(view.memory, {
    active_trunk: 0,
    missing_rationale: 0,
    missing_sources: 0,
    memory_health: 0,
  });
  assertEmptyFeedback(view.feedback);
}));

test('Insights：缺省 project_id 视为 all', async () => withDb(async (db) => {
  const view = buildInsights(db, {}, { now: Date.now() });
  assert.equal(view.scope, 'all');
  assert.equal(view.project_id, null);
}));

test('Insights：feedback 空数据返回 0 与空数组（all / 单项目）', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db);

  assertEmptyFeedback(buildInsights(db, { project_id: 'all' }, { now }).feedback);
  assertEmptyFeedback(
    buildInsights(db, { project_id: project.project_id }, { now }).feedback,
  );
  // days 只影响 trend 长度，空数据仍为逐日 0。
  assertEmptyFeedback(buildInsights(db, { days: 30 }, { now }).feedback, 30);
}));

test('Insights：feedback 指标口径（状态/类型/严重度/来源/页面/趋势）与计数一致', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db);
  const pid = project.project_id;
  const PAGE_A = '/sap-cloud/project/p/reviews';
  const PAGE_B = '/sap-cloud/project/p/settings';
  const PAGE_C = '/sap-cloud/project/p/feedback';

  // 窗口内 12 条（ageDays 0..11）+ 窗口外 1 条（ageDays 20）。
  const rows = [
    { kind: 'bug', severity: 'high', status: 'new', source: 'web', page_url: PAGE_A, ageDays: 0 },
    { kind: 'bug', severity: 'normal', status: 'new', source: 'web', page_url: PAGE_A, ageDays: 1 },
    { kind: 'feature', severity: 'normal', status: 'triaged', source: 'cli', page_url: PAGE_B, ageDays: 2 },
    { kind: 'bug', severity: 'critical', status: 'accepted', source: 'web', page_url: PAGE_C, ageDays: 3 },
    { kind: 'improvement', severity: 'low', status: 'accepted', source: 'mcp', page_url: null, ageDays: 4 },
    { kind: 'question', severity: 'normal', status: 'accepted', source: 'web', page_url: null, ageDays: 5 },
    { kind: 'bug', severity: 'high', status: 'rejected', source: 'api', page_url: PAGE_B, ageDays: 6 },
    { kind: 'feature', severity: 'normal', status: 'duplicate', source: 'web', page_url: PAGE_C, ageDays: 7 },
    { kind: 'praise', severity: 'low', status: 'implemented', source: 'web', page_url: PAGE_A, ageDays: 8 },
    { kind: 'improvement', severity: 'high', status: 'implemented', source: 'cli', page_url: null, ageDays: 9 },
    { kind: 'question', severity: 'normal', status: 'closed', source: 'mcp', page_url: PAGE_B, ageDays: 10 },
    { kind: 'bug', severity: 'normal', status: 'closed', source: 'web', page_url: PAGE_A, ageDays: 11 },
    { kind: 'feature', severity: 'normal', status: 'new', source: 'web', page_url: null, ageDays: 20 },
  ];
  for (const row of rows) {
    const createdAt = iso(now - row.ageDays * DAY_MS);
    seedFeedback(db, { ...row, project_id: pid, created_at: createdAt });
  }

  const eventsBefore = Number(db.prepare('SELECT COUNT(*) AS n FROM events').get().n);
  const view = buildInsights(db, { project_id: pid }, { now });
  const eventsAfter = Number(db.prepare('SELECT COUNT(*) AS n FROM events').get().n);
  const fb = view.feedback;

  // 只读：不写 events。
  assert.equal(eventsAfter, eventsBefore);

  assert.equal(fb.total, 13);
  assert.deepEqual(
    {
      new: fb.new,
      triaged: fb.triaged,
      accepted: fb.accepted,
      rejected: fb.rejected,
      duplicate: fb.duplicate,
      implemented: fb.implemented,
      closed: fb.closed,
    },
    { new: 3, triaged: 1, accepted: 3, rejected: 1, duplicate: 1, implemented: 2, closed: 2 },
  );
  assert.equal(
    fb.new + fb.triaged + fb.accepted + fb.rejected + fb.duplicate + fb.implemented + fb.closed,
    fb.total,
  );

  assert.deepEqual(fb.by_kind, { bug: 5, feature: 3, improvement: 2, question: 2, praise: 1 });
  assert.deepEqual(fb.by_severity, { low: 2, normal: 7, high: 3, critical: 1 });
  assert.deepEqual(fb.by_source, { web: 8, cli: 2, mcp: 2, api: 1 });

  // 计数一致：各维度之和等于 total。
  const sum = (record) => Object.values(record).reduce((acc, value) => acc + value, 0);
  assert.equal(sum(fb.by_kind), fb.total);
  assert.equal(sum(fb.by_severity), fb.total);
  assert.equal(sum(fb.by_source), fb.total);

  // 页面：忽略空 page_url，count 降序。
  assert.deepEqual(fb.by_page, [
    { page_url: PAGE_A, count: 4 },
    { page_url: PAGE_B, count: 3 },
    { page_url: PAGE_C, count: 2 },
  ]);

  // 趋势：默认 14 天逐日计数（无反馈的日期补 0），窗口内 12 条，窗口外那条不计入。
  assert.equal(fb.trend.length, 14);
  assert.equal(fb.trend.reduce((acc, point) => acc + point.count, 0), 12);
  const dates = fb.trend.map((point) => point.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(dates[dates.length - 1], new Date().toISOString().slice(0, 10));
  assert.ok(!dates.includes(iso(now - 20 * DAY_MS).slice(0, 10)));

  // days=30 时窗口外那条进入趋势，total 不变。
  const wide = buildInsights(db, { project_id: pid, days: 30 }, { now }).feedback;
  assert.equal(wide.total, 13);
  assert.equal(wide.trend.length, 30);
  assert.equal(wide.trend.reduce((acc, point) => acc + point.count, 0), 13);

  // days 超过上限按 90 截断，不报错。
  const capped = buildInsights(db, { project_id: pid, days: 9999 }, { now }).feedback;
  assert.equal(capped.total, 13);
  assert.equal(capped.trend.length, 90);
}));

test('Insights：feedback 跨项目聚合与单项目隔离（含无项目反馈）', async () => withDb(async (db) => {
  const now = Date.now();
  const projectA = seedProject(db);
  const projectB = seedProject(db);

  seedFeedback(db, {
    project_id: projectA.project_id, kind: 'bug', status: 'new', source: 'web', page_url: '/p/a',
  });
  seedFeedback(db, {
    project_id: projectA.project_id, kind: 'feature', status: 'accepted', source: 'cli', page_url: '/p/b',
  });
  seedFeedback(db, {
    project_id: projectB.project_id, kind: 'bug', status: 'closed', source: 'mcp', page_url: '/p/c',
  });
  seedFeedback(db, { kind: 'question', status: 'new' }); // project_id 为空，只计入 all

  const all = buildInsights(db, { project_id: 'all' }, { now }).feedback;
  assert.equal(all.total, 4);
  assert.equal(all.by_kind.bug, 2);
  assert.equal(all.by_kind.feature, 1);
  assert.equal(all.by_kind.question, 1);
  assert.equal(all.by_source.web, 2); // 项目A 的 bug + 无项目反馈（默认 web）
  assert.equal(all.by_source.cli, 1);
  assert.equal(all.by_source.mcp, 1);
  assert.equal(all.by_source.api, 0);
  assert.equal(all.by_page.length, 3);

  const viewA = buildInsights(db, { project_id: projectA.project_id }, { now }).feedback;
  assert.equal(viewA.total, 2);
  assert.deepEqual(viewA.by_kind, { bug: 1, feature: 1, improvement: 0, question: 0, praise: 0 });
  assert.equal(viewA.by_source.web, 1);
  assert.equal(viewA.by_source.cli, 1);
  assert.deepEqual(viewA.by_page.map((row) => row.page_url), ['/p/a', '/p/b']);

  const viewB = buildInsights(db, { project_id: projectB.project_id }, { now }).feedback;
  assert.equal(viewB.total, 1);
  assert.equal(viewB.by_kind.bug, 1);
  assert.equal(viewB.by_source.mcp, 1);
}));

test('Insights：feedback by_page 最多 20 条且按 count 降序', async () => withDb(async (db) => {
  // page-00 出现 3 次，page-01..page-24 各 1 次 → 25 个页面，只取前 20。
  for (let i = 0; i < 3; i += 1) seedFeedback(db, { page_url: '/p/page-00' });
  for (let i = 1; i < 25; i += 1) {
    seedFeedback(db, { page_url: `/p/page-${String(i).padStart(2, '0')}` });
  }

  const fb = buildInsights(db, {}, { now: Date.now() }).feedback;
  assert.equal(fb.total, 27);
  assert.equal(fb.by_page.length, 20);
  assert.deepEqual(fb.by_page[0], { page_url: '/p/page-00', count: 3 });
  assert.ok(fb.by_page.slice(1).every((row) => row.count === 1));
  const counts = fb.by_page.map((row) => row.count);
  assert.deepEqual(counts, [...counts].sort((x, y) => y - x));
}));

test('Insights：单项目只统计该项目，all 跨项目聚合', async () => withDb(async (db) => {
  const now = Date.now();
  const projectA = seedProject(db);
  const projectB = seedProject(db);
  const actorA = seedActor(db);
  const actorB = seedActor(db);
  addMember(db, projectA.project_id, { actor_id: actorA.actor_id, roles: ['owner'] });
  addMember(db, projectB.project_id, { actor_id: actorB.actor_id, roles: ['owner'] });

  // A：1 个 open 任务 + 1 条 active 主干。
  const itemA = seedItem(db, projectA.project_id);
  createTask(db, {
    project_id: projectA.project_id,
    purpose: `A-open-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemA.item_id],
    status: 'open',
    created_by: actorA.actor_id,
  });
  // B：2 个 open 任务 + 1 个 accepted 任务 + 2 条 active 主干（其中 1 条缺 rationale）。
  const itemB1 = seedItem(db, projectB.project_id);
  const itemB2 = seedItem(db, projectB.project_id, { rationale: null, source_refs: [] });
  for (let i = 0; i < 2; i += 1) {
    createTask(db, {
      project_id: projectB.project_id,
      purpose: `B-open-${tag()}`,
      done_when: ['npm test'],
      serves_item_ids: [itemB1.item_id],
      status: 'open',
      created_by: actorB.actor_id,
    });
  }
  const { task: acceptedTask } = seedClaimedTask(db, projectB.project_id, itemB1.item_id, actorB);
  const submission = seedSubmission(db, acceptedTask.task_id, actorB);
  seedConfirm(db, submission.submission_id, actorB.actor_id);

  const viewA = buildInsights(db, { project_id: projectA.project_id }, { now });
  assert.equal(viewA.scope, 'project');
  assert.equal(viewA.project_id, projectA.project_id);
  assert.equal(viewA.tasks.open, 1);
  assert.equal(viewA.tasks.accepted, 0);
  assert.equal(viewA.memory.active_trunk, 1);
  assert.equal(viewA.agents.actors, 1);

  const viewB = buildInsights(db, { project_id: projectB.project_id }, { now });
  assert.equal(viewB.tasks.open, 2);
  assert.equal(viewB.tasks.accepted, 1);
  assert.equal(viewB.memory.active_trunk, 2);
  assert.equal(viewB.memory.missing_rationale, 1);
  assert.equal(viewB.agents.actors, 1);
  assert.ok(itemB2.item_id);

  const viewAll = buildInsights(db, { project_id: 'all' }, { now });
  assert.equal(viewAll.tasks.open, 3);
  assert.equal(viewAll.tasks.accepted, 1);
  assert.equal(viewAll.memory.active_trunk, 3);
  assert.equal(viewAll.agents.actors, 2);
}));

test('Insights：项目不存在抛 PROJECT_NOT_FOUND（404）', async () => withDb(async (db) => {
  assert.throws(
    () => buildInsights(db, { project_id: 'prj_missing' }, { now: Date.now() }),
    (err) => {
      assert.equal(err.code, 'PROJECT_NOT_FOUND');
      assert.equal(err.status, 404);
      return true;
    },
  );
}));

test('Insights：reviews 指标口径（5 状态 + SLA 超时 + 平均时延 + 超时率）', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  // 1) awaiting：30 小时前提交，未评审 → 超 SLA（默认 24h）。
  const awaiting = seedClaimedTask(db, project.project_id, itemId, actor);
  seedSubmission(db, awaiting.task.task_id, actor, iso(now - 30 * 3600_000));

  // 2) confirmed：时延 2h。
  const confirmed1 = seedClaimedTask(db, project.project_id, itemId, actor);
  const sub1 = seedSubmission(db, confirmed1.task.task_id, actor, iso(now - 10 * 3600_000));
  seedConfirm(db, sub1.submission_id, actor.actor_id, iso(now - 8 * 3600_000));

  // 3) confirmed：时延 4h。
  const confirmed2 = seedClaimedTask(db, project.project_id, itemId, actor);
  const sub2 = seedSubmission(db, confirmed2.task.task_id, actor, iso(now - 20 * 3600_000));
  seedConfirm(db, sub2.submission_id, actor.actor_id, iso(now - 16 * 3600_000));

  // 4) rejected：时延 6h。
  const rejected = seedClaimedTask(db, project.project_id, itemId, actor);
  const sub3 = seedSubmission(db, rejected.task.task_id, actor, iso(now - 12 * 3600_000));
  createReview(db, {
    submission_id: sub3.submission_id,
    reviewer_id: actor.actor_id,
    conclusion: 'reject',
    reason: '证据不足',
    reviewed_at: iso(now - 6 * 3600_000),
  });

  // 5) needs_info：时延 8h。
  const needsInfo = seedClaimedTask(db, project.project_id, itemId, actor);
  const sub4 = seedSubmission(db, needsInfo.task.task_id, actor, iso(now - 8 * 3600_000));
  createReview(db, {
    submission_id: sub4.submission_id,
    reviewer_id: actor.actor_id,
    conclusion: 'needs_info',
    reason: '补充说明',
    reviewed_at: iso(now - 0),
  });

  // 6) superseded：提交后任务已不在 submitted 且无评审。
  const superseded = seedClaimedTask(db, project.project_id, itemId, actor);
  seedSubmission(db, superseded.task.task_id, actor, iso(now - 5 * 3600_000));
  db.prepare(`UPDATE tasks SET status = 'open' WHERE task_id = ?`).run(superseded.task.task_id);

  const view = buildInsights(db, { project_id: project.project_id }, { now });

  assert.equal(view.reviews.awaiting, 1);
  assert.equal(view.reviews.confirmed, 2);
  assert.equal(view.reviews.rejected, 1);
  assert.equal(view.reviews.needs_info, 1);
  assert.equal(view.reviews.superseded, 1);
  assert.equal(view.reviews.sla_breached, 1);
  // 已评审 4 条时延：2h / 4h / 6h / 8h → 平均 5.0h。
  assert.equal(view.reviews.avg_latency_hours, 5);
  // 分母 = awaiting(1) + 已评审(4) = 5；超时 1 → 0.2。
  assert.equal(view.reviews.sla_breach_rate, 0.2);
  assert.equal(view.tasks.accepted, 2);
}));

test('Insights：tasks 指标口径（状态计数 + throughput_7d 窗口）', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db);
  const actor = seedActor(db);
  const itemId = seedItem(db, project.project_id).item_id;

  // open / claimed / submitted / rework 各 1 个。
  createTask(db, {
    project_id: project.project_id,
    purpose: `open-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
    created_by: actor.actor_id,
  });
  seedClaimedTask(db, project.project_id, itemId, actor); // claimed
  const submitted = seedClaimedTask(db, project.project_id, itemId, actor);
  seedSubmission(db, submitted.task.task_id, actor); // submitted
  const rework = seedClaimedTask(db, project.project_id, itemId, actor);
  seedSubmission(db, rework.task.task_id, actor);
  createReview(db, {
    submission_id: (db.prepare('SELECT submission_id FROM submissions WHERE task_id = ?')
      .get(rework.task.task_id)).submission_id,
    reviewer_id: actor.actor_id,
    conclusion: 'reject',
    reason: '打回重做',
  });

  // accepted：2 天内确认（计入吞吐）与 10 天前确认（不计入）。
  const recent = seedClaimedTask(db, project.project_id, itemId, actor);
  const recentSub = seedSubmission(db, recent.task.task_id, actor);
  seedConfirm(db, recentSub.submission_id, actor.actor_id, iso(now - 2 * 24 * 3600_000));

  const old = seedClaimedTask(db, project.project_id, itemId, actor);
  const oldSub = seedSubmission(db, old.task.task_id, actor);
  seedConfirm(db, oldSub.submission_id, actor.actor_id, iso(now - 10 * 24 * 3600_000));

  const view = buildInsights(db, { project_id: project.project_id }, { now });

  assert.equal(view.tasks.open, 1);
  assert.equal(view.tasks.claimed, 1);
  assert.equal(view.tasks.submitted, 1);
  assert.equal(view.tasks.rework, 1);
  assert.equal(view.tasks.accepted, 2);
  assert.equal(view.tasks.throughput_7d, 1);
}));

test('Insights：agents 指标口径（actors/online/active_claims/stuck）', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db);
  const online = seedActor(db, '在线');
  const idle = seedActor(db, '离线');
  addMember(db, project.project_id, { actor_id: online.actor_id, roles: ['owner'] });
  addMember(db, project.project_id, { actor_id: idle.actor_id, roles: ['contributor'] });

  issueCredential(db, online.actor_id);
  db.prepare('UPDATE actor_credentials SET last_used_at = ? WHERE actor_id = ?')
    .run(iso(now - 60_000), online.actor_id);
  issueCredential(db, idle.actor_id);
  db.prepare('UPDATE actor_credentials SET last_used_at = ? WHERE actor_id = ?')
    .run(iso(now - 2 * 3600_000), idle.actor_id);

  const itemId = seedItem(db, project.project_id).item_id;

  // 活跃认领 1 个。
  seedClaimedTask(db, project.project_id, itemId, online);

  // 卡住任务：租约 2 分钟后到期，最后心跳在 3.2 小时前。
  const stuck = seedClaimedTask(db, project.project_id, itemId, idle);
  db.prepare(`UPDATE claims SET heartbeat_at = ?, lease_expires_at = ?, claimed_at = ?
    WHERE task_id = ? AND status = 'active'`).run(
    iso(now - (3.2 * 3600 + 120) * 1000),
    iso(now + 2 * 60_000),
    iso(now - 4 * 3600_000),
    stuck.task.task_id,
  );

  const view = buildInsights(db, { project_id: project.project_id }, { now });

  assert.equal(view.agents.actors, 2);
  assert.equal(view.agents.online, 1);
  assert.equal(view.agents.active_claims, 2);
  assert.equal(view.agents.stuck, 1);
}));

test('Insights：memory 指标口径（active 主干存量与缺口）', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db);

  seedItem(db, project.project_id); // 完整
  seedItem(db, project.project_id, { rationale: null, source_refs: [] }); // 缺 rationale + 缺来源
  seedItem(db, project.project_id, { source_refs: [] }); // 缺来源
  seedItem(db, project.project_id, { status: 'proposed' }); // 非 active，不计入

  const view = buildInsights(db, { project_id: project.project_id }, { now });

  assert.equal(view.memory.active_trunk, 3);
  assert.equal(view.memory.missing_rationale, 1);
  assert.equal(view.memory.missing_sources, 2);
  assert.equal(view.memory.memory_health, 3);
}));

test('HTTP：GET /insights 返回 200；项目不存在走统一 404 信封', async () => withDb(async (db) => {
  const project = seedProject(db);
  const actor = seedActor(db);
  addMember(db, project.project_id, { actor_id: actor.actor_id, roles: ['owner'] });
  seedItem(db, project.project_id);

  const server = createServer(db, { routes: INSIGHTS_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const all = await fetch(`${base}/insights?project_id=all`);
    assert.equal(all.status, 200);
    const allBody = await all.json();
    assert.equal(allBody.scope, 'all');
    assert.equal(allBody.project_id, null);
    assert.equal(allBody.memory.active_trunk, 1);
    assert.equal(allBody.agents.actors, 1);
    assert.ok('reviews' in allBody && 'tasks' in allBody && 'memory' in allBody && 'feedback' in allBody);
    assertEmptyFeedback(allBody.feedback);

    const single = await fetch(`${base}/insights?project_id=${project.project_id}`);
    assert.equal(single.status, 200);
    const singleBody = await single.json();
    assert.equal(singleBody.scope, 'project');
    assert.equal(singleBody.project_id, project.project_id);
    assert.equal(singleBody.memory.active_trunk, 1);
    assertEmptyFeedback(singleBody.feedback);

    const notFound = await fetch(`${base}/insights?project_id=prj_missing`);
    assert.equal(notFound.status, 404);
    const notFoundBody = await notFound.json();
    assert.equal(notFoundBody.ok, false);
    assert.equal(notFoundBody.code, 'PROJECT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}));
