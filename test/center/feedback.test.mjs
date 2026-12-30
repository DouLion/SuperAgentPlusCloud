// 真实使用反馈（P5 §2/§3）：提交、列表、详情、分诊、转需求、统计与错误码。
// 覆盖：提交/列表/详情/分诊/转需求/统计/错误码/项目不存在/actor 不存在/分页。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createActor } from '../../center/src/db/actors.mjs';
import { listEvents } from '../../center/src/db/events.mjs';
import { getFeedback } from '../../center/src/db/feedback.mjs';
import { createServer } from '../../center/src/server.mjs';
import { ROUTES as FEEDBACK_ROUTES } from '../../center/src/http/routes/feedback.mjs';

const dbPath = path.join(os.tmpdir(), `sap-feedback-${process.pid}-${Date.now()}.db`);
const db = await openStoreAsync(dbPath);
const server = createServer(db, { routes: FEEDBACK_ROUTES });
let base;

test.before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  server.close();
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function seedProject(name = `反馈项目-${Date.now()}-${Math.random()}`) {
  return createProject(db, { name });
}

function seedActor(name = `反馈主体-${Math.random()}`) {
  return createActor(db, { type: 'human', display_name: name });
}

async function api(pathname, options = {}) {
  const response = await fetch(`${base}${pathname}`, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const body = await response.json();
  return { status: response.status, body };
}

function post(pathname, payload) {
  return api(pathname, { method: 'POST', body: JSON.stringify(payload) });
}

function patch(pathname, payload) {
  return api(pathname, { method: 'PATCH', body: JSON.stringify(payload) });
}

function feedbackEvents(feedbackId) {
  return listEvents(db, { object_type: 'feedback', object_id: feedbackId });
}

// ---------------------------------------------------------------------------
// 提交
// ---------------------------------------------------------------------------

test('POST /feedback：提交成功返回完整行并写 feedback.created', async () => {
  const project = seedProject();
  const actor = seedActor();

  const { status, body } = await post('/feedback', {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    kind: 'bug',
    title: '评审列表加载更多后重复一行',
    body: '点击加载更多后第 2 页出现第 1 页最后一行',
    expected: '不重复',
    actual: '重复一行',
    steps: '1. 打开评审列表\n2. 点击加载更多',
    page_url: '/sap-cloud/project/prj_x/reviews',
    browser: 'Chrome 131 / Windows 11',
    app_version: '0.1.0',
    severity: 'normal',
    source: 'web',
    tags: ['review-list', 'pagination'],
    attachments: [],
  });

  assert.equal(status, 201);
  assert.match(body.feedback_id, /^fb_/);
  assert.equal(body.kind, 'bug');
  assert.equal(body.status, 'new');
  assert.equal(body.severity, 'normal');
  assert.equal(body.source, 'web');
  assert.deepEqual(body.tags, ['review-list', 'pagination']);
  assert.equal(body.project_id, project.project_id);
  assert.equal(body.actor_id, actor.actor_id);
  assert.ok(body.created_at);
  assert.ok(body.updated_at);

  const events = feedbackEvents(body.feedback_id);
  assert.equal(events.length, 1);
  assert.equal(events[0].event_type, 'feedback.created');
  assert.equal(events[0].actor, actor.actor_id);
});

test('POST /feedback：project_id / actor_id 可空；severity/source 有默认值', async () => {
  const { status, body } = await post('/feedback', {
    kind: 'praise',
    title: '整体很好用',
  });
  assert.equal(status, 201);
  assert.equal(body.project_id, null);
  assert.equal(body.actor_id, null);
  assert.equal(body.severity, 'normal');
  assert.equal(body.source, 'web');
  assert.equal(body.status, 'new');
});

test('POST /feedback：错误码覆盖类型/标题/长度/项目/主体', async () => {
  const project = seedProject();

  const badKind = await post('/feedback', { kind: 'nope', title: '标题' });
  assert.equal(badKind.status, 400);
  assert.equal(badKind.body.code, 'FEEDBACK_KIND_INVALID');

  const noTitle = await post('/feedback', { kind: 'bug' });
  assert.equal(noTitle.status, 400);
  assert.equal(noTitle.body.code, 'FEEDBACK_TITLE_REQUIRED');

  const longTitle = await post('/feedback', { kind: 'bug', title: 'x'.repeat(201) });
  assert.equal(longTitle.status, 400);
  assert.equal(longTitle.body.code, 'FEEDBACK_TITLE_INVALID');

  const longBody = await post('/feedback', { kind: 'bug', title: '标题', body: 'x'.repeat(8001) });
  assert.equal(longBody.status, 400);
  assert.equal(longBody.body.code, 'FEEDBACK_BODY_INVALID');

  const longSteps = await post('/feedback', { kind: 'bug', title: '标题', steps: 'x'.repeat(4001) });
  assert.equal(longSteps.status, 400);
  assert.equal(longSteps.body.code, 'FEEDBACK_STEPS_INVALID');

  const badSeverity = await post('/feedback', { kind: 'bug', title: '标题', severity: 'urgent' });
  assert.equal(badSeverity.status, 400);
  assert.equal(badSeverity.body.code, 'FEEDBACK_SEVERITY_INVALID');

  const badSource = await post('/feedback', { kind: 'bug', title: '标题', source: 'phone' });
  assert.equal(badSource.status, 400);
  assert.equal(badSource.body.code, 'FEEDBACK_SOURCE_INVALID');

  const missingProject = await post('/feedback', {
    kind: 'bug',
    title: '标题',
    project_id: 'prj_missing',
  });
  assert.equal(missingProject.status, 404);
  assert.equal(missingProject.body.code, 'PROJECT_NOT_FOUND');

  const missingActor = await post('/feedback', {
    kind: 'bug',
    title: '标题',
    project_id: project.project_id,
    actor_id: 'act_missing',
  });
  assert.equal(missingActor.status, 404);
  assert.equal(missingActor.body.code, 'ACTOR_NOT_FOUND');
});

// ---------------------------------------------------------------------------
// 列表 / 分页
// ---------------------------------------------------------------------------

test('GET /feedback：列表带 counts、project_name、actor_name，且 counts 不受 status 影响', async () => {
  const project = seedProject();
  const actor = seedActor();
  const ids = [];
  for (const kind of ['bug', 'feature', 'improvement']) {
    const { body } = await post('/feedback', {
      project_id: project.project_id,
      actor_id: actor.actor_id,
      kind,
      title: `列表-${kind}`,
      page_url: '/sap-cloud/project/x/reviews',
    });
    ids.push(body.feedback_id);
  }
  await patch(`/feedback/${ids[0]}`, { actor_id: actor.actor_id, status: 'accepted' });
  await patch(`/feedback/${ids[1]}`, { actor_id: actor.actor_id, status: 'rejected' });

  const all = await api(`/feedback?project_id=${project.project_id}`);
  assert.equal(all.status, 200);
  assert.equal(all.body.total, 3);
  assert.equal(all.body.limit, 20);
  assert.equal(all.body.offset, 0);
  assert.equal(all.body.has_more, false);
  assert.equal(all.body.counts.total, 3);
  assert.equal(all.body.counts.accepted, 1);
  assert.equal(all.body.counts.rejected, 1);
  assert.equal(all.body.counts.new, 1);
  assert.equal(all.body.counts.triaged, 0);
  assert.equal(all.body.counts.duplicate, 0);
  assert.equal(all.body.counts.implemented, 0);
  assert.equal(all.body.counts.closed, 0);
  assert.equal(all.body.items.length, 3);
  assert.equal(all.body.items[0].project_name, project.name);
  assert.equal(all.body.items[0].actor_name, actor.display_name);
  assert.ok(Array.isArray(all.body.items[0].tags));

  // status 过滤只影响 items，不影响 counts。
  const onlyNew = await api(`/feedback?project_id=${project.project_id}&status=new`);
  assert.equal(onlyNew.body.items.length, 1);
  assert.equal(onlyNew.body.items[0].status, 'new');
  assert.equal(onlyNew.body.counts.total, 3);
  assert.equal(onlyNew.body.counts.accepted, 1);

  // kind / severity / q 过滤。
  const byKind = await api(`/feedback?project_id=${project.project_id}&kind=bug`);
  assert.equal(byKind.body.items.length, 1);
  assert.equal(byKind.body.items[0].kind, 'bug');

  const byQ = await api(`/feedback?project_id=${project.project_id}&q=${encodeURIComponent('列表-feature')}`);
  assert.equal(byQ.body.items.length, 1);
  assert.equal(byQ.body.items[0].kind, 'feature');

  // q 命中 title/body/expected/actual/steps。
  const byQAll = await api(`/feedback?project_id=${project.project_id}&q=${encodeURIComponent('列表')}`);
  assert.equal(byQAll.body.items.length, 3);
});

test('GET /feedback：project_id 省略或 all 为跨项目；项目不存在 404', async () => {
  const cross = await api('/feedback');
  assert.equal(cross.status, 200);
  assert.ok(cross.body.total >= 1);

  const all = await api('/feedback?project_id=all');
  assert.equal(all.status, 200);
  assert.equal(all.body.total, cross.body.total);

  const missing = await api('/feedback?project_id=prj_missing');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'PROJECT_NOT_FOUND');
});

test('GET /feedback：分页 limit 默认 20 最大 50，offset 上限 1000', async () => {
  const project = seedProject();
  for (let i = 0; i < 5; i += 1) {
    await post('/feedback', {
      project_id: project.project_id,
      kind: 'question',
      title: `分页-${i}`,
    });
  }

  const first = await api(`/feedback?project_id=${project.project_id}&limit=2&offset=0`);
  assert.equal(first.status, 200);
  assert.equal(first.body.items.length, 2);
  assert.equal(first.body.has_more, true);
  assert.equal(first.body.total, 5);

  const second = await api(`/feedback?project_id=${project.project_id}&limit=2&offset=2`);
  assert.equal(second.body.items.length, 2);
  assert.equal(second.body.offset, 2);

  // limit 超过 50 被夹到 50。
  const capped = await api(`/feedback?project_id=${project.project_id}&limit=999`);
  assert.equal(capped.body.limit, 50);

  // offset 超过 1000 被夹到 1000。
  const farOffset = await api(`/feedback?project_id=${project.project_id}&offset=5000`);
  assert.equal(farOffset.body.offset, 1000);
  assert.equal(farOffset.body.items.length, 0);
  assert.equal(farOffset.body.has_more, false);
});

test('GET /feedback：按 created_at DESC, feedback_id DESC 排序', async () => {
  const project = seedProject();
  const created = [];
  for (let i = 0; i < 3; i += 1) {
    const { body } = await post('/feedback', {
      project_id: project.project_id,
      kind: 'improvement',
      title: `排序-${i}`,
    });
    created.push(body.feedback_id);
  }
  const list = await api(`/feedback?project_id=${project.project_id}&kind=improvement`);
  const titles = list.body.items.map((item) => item.title);
  assert.deepEqual(titles, ['排序-2', '排序-1', '排序-0']);
});

// ---------------------------------------------------------------------------
// 详情
// ---------------------------------------------------------------------------

test('GET /feedback/:id：返回完整行 + events + 名称 + 关联对象', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    kind: 'bug',
    title: '详情测试',
    body: '详细描述',
  });

  const detail = await api(`/feedback/${created.body.feedback_id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.feedback_id, created.body.feedback_id);
  assert.equal(detail.body.project_name, project.name);
  assert.equal(detail.body.actor_name, actor.display_name);
  assert.equal(detail.body.linked_requirement, null);
  assert.equal(detail.body.linked_task, null);
  assert.equal(detail.body.events.length, 1);
  assert.equal(detail.body.events[0].event_type, 'feedback.created');

  const missing = await api('/feedback/fb_missing');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'FEEDBACK_NOT_FOUND');
});

// ---------------------------------------------------------------------------
// 分诊
// ---------------------------------------------------------------------------

test('PATCH /feedback/:id：分诊成功写 feedback.updated，返回完整行', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    kind: 'bug',
    title: '分诊测试',
  });

  const { status, body } = await patch(`/feedback/${created.body.feedback_id}`, {
    actor_id: actor.actor_id,
    status: 'accepted',
    severity: 'high',
    resolution_note: '确认是分页 offset 边界问题',
  });

  assert.equal(status, 200);
  assert.equal(body.status, 'accepted');
  assert.equal(body.severity, 'high');
  assert.equal(body.resolution_note, '确认是分页 offset 边界问题');
  assert.equal(body.triaged_by, actor.actor_id);
  assert.ok(body.triaged_at);

  const events = feedbackEvents(created.body.feedback_id);
  assert.equal(events.length, 2);
  assert.equal(events[0].event_type, 'feedback.updated');
  assert.equal(events[0].actor, actor.actor_id);
  assert.match(events[0].reason, /status=accepted/);
});

test('PATCH /feedback/:id：actor 缺失/不存在、状态与严重度非法、反馈不存在', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    kind: 'bug',
    title: '分诊错误',
  });
  const id = created.body.feedback_id;

  const noActor = await patch(`/feedback/${id}`, { status: 'triaged' });
  assert.equal(noActor.status, 400);
  assert.equal(noActor.body.code, 'ACTOR_REQUIRED');

  const missingActor = await patch(`/feedback/${id}`, {
    actor_id: 'act_missing',
    status: 'triaged',
  });
  assert.equal(missingActor.status, 404);
  assert.equal(missingActor.body.code, 'ACTOR_NOT_FOUND');

  const badStatus = await patch(`/feedback/${id}`, {
    actor_id: actor.actor_id,
    status: 'done',
  });
  assert.equal(badStatus.status, 400);
  assert.equal(badStatus.body.code, 'FEEDBACK_STATUS_INVALID');

  const badSeverity = await patch(`/feedback/${id}`, {
    actor_id: actor.actor_id,
    severity: 'urgent',
  });
  assert.equal(badSeverity.status, 400);
  assert.equal(badSeverity.body.code, 'FEEDBACK_SEVERITY_INVALID');

  const missing = await patch('/feedback/fb_missing', {
    actor_id: actor.actor_id,
    status: 'triaged',
  });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'FEEDBACK_NOT_FOUND');
});

// ---------------------------------------------------------------------------
// 转需求
// ---------------------------------------------------------------------------

test('POST /feedback/:id/convert：创建需求并回填 linked_requirement_id', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    kind: 'bug',
    title: '评审列表加载更多后重复一行',
    body: '点击加载更多后重复',
  });

  const { status, body } = await post(`/feedback/${created.body.feedback_id}/convert`, {
    actor_id: actor.actor_id,
    kind: 'issue',
    raw_text: '评审列表加载更多后重复一行',
  });

  assert.equal(status, 201);
  assert.match(body.requirement.requirement_id, /^req_/);
  assert.equal(body.requirement.project_id, project.project_id);
  assert.equal(body.requirement.kind, 'issue');
  assert.equal(body.requirement.raw_text, '评审列表加载更多后重复一行');
  assert.equal(body.requirement.source_ref, `feedback:${created.body.feedback_id}`);
  assert.equal(body.requirement.status, 'submitted');

  assert.equal(body.feedback.linked_requirement_id, body.requirement.requirement_id);
  assert.equal(body.feedback.status, 'accepted');

  const events = feedbackEvents(created.body.feedback_id);
  assert.equal(events[0].event_type, 'feedback.converted');
  assert.deepEqual(events[0].refs, [body.requirement.requirement_id]);

  // 详情里能取到关联需求。
  const detail = await api(`/feedback/${created.body.feedback_id}`);
  assert.equal(detail.body.linked_requirement.requirement_id, body.requirement.requirement_id);
});

test('POST /feedback/:id/convert：project_id 默认取反馈项目；已 accepted 不改状态', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    kind: 'improvement',
    title: '默认项目转需求',
  });
  await patch(`/feedback/${created.body.feedback_id}`, {
    actor_id: actor.actor_id,
    status: 'triaged',
  });

  const { status, body } = await post(`/feedback/${created.body.feedback_id}/convert`, {
    actor_id: actor.actor_id,
  });

  assert.equal(status, 201);
  assert.equal(body.requirement.project_id, project.project_id);
  // P13：improvement → improvement
  assert.equal(body.requirement.kind, 'improvement');
  // 当前是 triaged，转需求后进入 accepted。
  assert.equal(body.feedback.status, 'accepted');
  assert.equal(body.feedback.linked_requirement_id, body.requirement.requirement_id);
});

test('POST /feedback/:id/convert：反馈不存在 / 项目不存在 / 类型非法', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    kind: 'question',
    title: '转换错误',
  });

  const missing = await post('/feedback/fb_missing/convert', { actor_id: actor.actor_id });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'FEEDBACK_NOT_FOUND');

  const missingProject = await post(`/feedback/${created.body.feedback_id}/convert`, {
    actor_id: actor.actor_id,
    project_id: 'prj_missing',
  });
  assert.equal(missingProject.status, 404);
  assert.equal(missingProject.body.code, 'PROJECT_NOT_FOUND');

  const badKind = await post(`/feedback/${created.body.feedback_id}/convert`, {
    actor_id: actor.actor_id,
    kind: 'nope',
  });
  assert.equal(badKind.status, 400);
  assert.equal(badKind.body.code, 'REQUIREMENT_KIND_INVALID');
});

// ---------------------------------------------------------------------------
// 统计
// ---------------------------------------------------------------------------

test('GET /feedback/stats：返回 counts / by_* / by_page / trend', async () => {
  const project = seedProject();
  const actor = seedActor();
  for (const [kind, severity, source] of [
    ['bug', 'high', 'web'],
    ['bug', 'normal', 'cli'],
    ['feature', 'low', 'mcp'],
  ]) {
    await post('/feedback', {
      project_id: project.project_id,
      actor_id: actor.actor_id,
      kind,
      severity,
      source,
      title: `统计-${kind}-${severity}`,
      page_url: '/sap-cloud/project/x/reviews',
    });
  }

  const { status, body } = await api(`/feedback/stats?project_id=${project.project_id}`);
  assert.equal(status, 200);
  assert.ok(body.generated_at);
  assert.equal(body.scope, 'project');
  assert.equal(body.counts.total, 3);
  assert.equal(body.counts.new, 3);
  assert.equal(body.by_kind.bug, 2);
  assert.equal(body.by_kind.feature, 1);
  assert.equal(body.by_kind.praise, 0);
  assert.equal(body.by_severity.high, 1);
  assert.equal(body.by_severity.normal, 1);
  assert.equal(body.by_severity.low, 1);
  assert.equal(body.by_severity.critical, 0);
  assert.equal(body.by_source.web, 1);
  assert.equal(body.by_source.cli, 1);
  assert.equal(body.by_source.mcp, 1);
  assert.equal(body.by_source.api, 0);
  assert.equal(body.by_page.length, 1);
  assert.equal(body.by_page[0].page_url, '/sap-cloud/project/x/reviews');
  assert.equal(body.by_page[0].count, 3);
  assert.equal(body.trend.length, 14);
  assert.equal(body.trend.at(-1).count, 3);
});

test('GET /feedback/stats：scope=all、days 上限 90、空数据返回 0/空数组', async () => {
  const all = await api('/feedback/stats');
  assert.equal(all.status, 200);
  assert.equal(all.body.scope, 'all');
  assert.ok(all.body.trend.length === 14);

  const capped = await api('/feedback/stats?days=999');
  assert.equal(capped.status, 200);
  assert.equal(capped.body.trend.length, 90);

  const empty = await api(`/feedback/stats?project_id=${seedProject().project_id}`);
  assert.equal(empty.status, 200);
  assert.equal(empty.body.counts.total, 0);
  assert.equal(empty.body.by_kind.bug, 0);
  assert.deepEqual(empty.body.by_page, []);
  assert.ok(empty.body.trend.every((point) => point.count === 0));

  const missing = await api('/feedback/stats?project_id=prj_missing');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'PROJECT_NOT_FOUND');
});

test('GET /feedback/stats：不被 /feedback/:id 路由遮蔽', async () => {
  const { status, body } = await api('/feedback/stats');
  assert.equal(status, 200);
  assert.equal(typeof body.counts, 'object');
  assert.equal(body.feedback_id, undefined);
});

// ---------------------------------------------------------------------------
// 落库一致性
// ---------------------------------------------------------------------------

test('反馈行可经 getFeedback 读回，tags/attachments 已解析', async () => {
  const project = seedProject();
  const created = await post('/feedback', {
    project_id: project.project_id,
    kind: 'bug',
    title: '解析测试',
    tags: ['a', 'b'],
    attachments: ['shot.png'],
  });
  const row = getFeedback(db, created.body.feedback_id);
  assert.deepEqual(row.tags, ['a', 'b']);
  assert.deepEqual(row.attachments, ['shot.png']);
});

test('POST /feedback：客户端伪造 status/created_at 被拒绝', async () => {
  const res = await post('/feedback', {
    kind: 'bug',
    title: '伪造字段',
    status: 'accepted',
    created_at: '2020-01-01T00:00:00.000Z',
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'FEEDBACK_FIELD_FORBIDDEN');
});

test('POST /feedback/:id/convert：closed 状态不能转需求', async () => {
  const project = seedProject();
  const actor = seedActor();
  const created = await post('/feedback', {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    kind: 'bug',
    title: '关闭后不能转',
  });
  await patch(`/feedback/${created.body.feedback_id}`, {
    actor_id: actor.actor_id,
    status: 'closed',
  });
  const res = await post(`/feedback/${created.body.feedback_id}/convert`, {
    actor_id: actor.actor_id,
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'FEEDBACK_CONVERT_FORBIDDEN');
});
