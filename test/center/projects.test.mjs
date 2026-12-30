// P3 §3：PATCH /sap-cloud/api/projects/:id（项目评审 SLA 与可选字段）。
// 覆盖：正常更新、null 恢复默认 24、非法值 400 PROJECT_SLA_INVALID、项目不存在 404
// PROJECT_NOT_FOUND、可选字段（name / purpose / scope_summary / policy_ref）、
// project.updated 事件与 reason、空 body 不写事件、HTTP 错误信封。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  createProject,
  getProject,
  updateProject,
  PROJECT_DEFAULT_SLA_HOURS,
  PROJECT_SLA_MAX_HOURS,
  PROJECT_SLA_MIN_HOURS,
} from '../../center/src/db/projects.mjs';
import { REVIEW_SLA_HOURS } from '../../center/src/db/reviews.mjs';
import { listEvents } from '../../center/src/db/events.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { ROUTES as PROJECT_ROUTES } from '../../center/src/http/routes/projects.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-projects-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

function seedProject(store, patch = {}) {
  return createProject(store, {
    name: `SLA 项目-${tag()}`,
    purpose: 'P3 评审 SLA 测试',
    ...patch,
  });
}

/** 该项目的 project.updated 事件（按发生时间倒序）。 */
function slaEvents(store, projectId) {
  return listEvents(store, {
    project_id: projectId,
    object_type: 'project',
    object_id: projectId,
    event_type: 'project.updated',
  });
}

test('PATCH 项目：review_sla_hours 正常更新并写 project.updated 事件', async () => {
  const project = seedProject(db);
  assert.equal(project.review_sla_hours, null);

  const updated = updateProject(db, project.project_id, { review_sla_hours: 48, actor: 'act_tester' });

  assert.equal(updated.project_id, project.project_id);
  assert.equal(updated.review_sla_hours, 48);
  assert.equal(getProject(db, project.project_id).review_sla_hours, 48);

  const events = slaEvents(db, project.project_id);
  assert.equal(events.length, 1);
  assert.equal(events[0].event_type, 'project.updated');
  assert.equal(events[0].actor, 'act_tester');
  assert.match(events[0].reason, /review_sla_hours=48/);

  // 边界值 1 与 720 都合法。
  assert.equal(updateProject(db, project.project_id, { review_sla_hours: PROJECT_SLA_MIN_HOURS }).review_sla_hours, 1);
  assert.equal(updateProject(db, project.project_id, { review_sla_hours: PROJECT_SLA_MAX_HOURS }).review_sla_hours, 720);

  // 数字字符串按整数接受（前端表单输入）。
  assert.equal(updateProject(db, project.project_id, { review_sla_hours: '12' }).review_sla_hours, 12);
});

test('PATCH 项目：assignment_sla_hours 独立更新并写事件', async () => {
  const project = seedProject(db);
  const updated = updateProject(db, project.project_id, {
    assignment_sla_hours: 4,
    actor: 'act_tester',
  });
  assert.equal(updated.assignment_sla_hours, 4);
  assert.equal(getProject(db, project.project_id).assignment_sla_hours, 4);
  const events = db.prepare(`SELECT * FROM events WHERE object_type = 'project' AND object_id = ?
    AND event_type = 'project.updated' ORDER BY occurred_at DESC`).all(project.project_id);
  assert.match(events[0].reason, /assignment_sla_hours=4/);
  assert.throws(
    () => updateProject(db, project.project_id, { assignment_sla_hours: 0 }),
    (err) => err.code === 'PROJECT_ASSIGNMENT_SLA_INVALID' && err.status === 400,
  );
});

test('PATCH 项目：workload_capacity 独立更新并校验', async () => {
  const project = seedProject(db);
  const updated = updateProject(db, project.project_id, { workload_capacity: 8, actor: 'act_tester' });
  assert.equal(updated.workload_capacity, 8);
  assert.equal(getProject(db, project.project_id).workload_capacity, 8);
  assert.throws(
    () => updateProject(db, project.project_id, { workload_capacity: 0 }),
    (err) => err.code === 'PROJECT_CAPACITY_INVALID' && err.status === 400,
  );
  assert.throws(
    () => updateProject(db, project.project_id, { workload_capacity: 51 }),
    (err) => err.code === 'PROJECT_CAPACITY_INVALID' && err.status === 400,
  );
});

test('PATCH 项目：null 恢复默认 24', async () => {
  const project = seedProject(db);
  updateProject(db, project.project_id, { review_sla_hours: 96 });

  const reset = updateProject(db, project.project_id, { review_sla_hours: null });

  assert.equal(reset.review_sla_hours, null);
  assert.equal(getProject(db, project.project_id).review_sla_hours, null);
  assert.equal(PROJECT_DEFAULT_SLA_HOURS, 24);
  assert.equal(PROJECT_DEFAULT_SLA_HOURS, REVIEW_SLA_HOURS);

  // 表单清空（空串）等同 null：恢复默认。
  updateProject(db, project.project_id, { review_sla_hours: 12 });
  assert.equal(updateProject(db, project.project_id, { review_sla_hours: '' }).review_sla_hours, null);

  const events = slaEvents(db, project.project_id);
  assert.equal(events.length, 4);
  assert.match(events[0].reason, /review_sla_hours=null/);
  assert.match(events[0].reason, /恢复默认 24/);
});

test('PATCH 项目：非法 SLA 抛 PROJECT_SLA_INVALID（400）', async () => {
  const project = seedProject(db);

  for (const bad of [0, -1, 721, 1000, 1.5, 24.5, 'abc', '24.5', true, [], {}]) {
    assert.throws(
      () => updateProject(db, project.project_id, { review_sla_hours: bad }),
      (err) => err.code === 'PROJECT_SLA_INVALID' && err.status === 400,
      `应拒绝非法 SLA：${JSON.stringify(bad)}`,
    );
  }

  // 失败不留痕：项目行未变，也没有事件。
  assert.equal(getProject(db, project.project_id).review_sla_hours, null);
  assert.equal(slaEvents(db, project.project_id).length, 0);
});

test('PATCH 项目：项目不存在抛 PROJECT_NOT_FOUND（404）', async () => {
  assert.throws(
    () => updateProject(db, 'prj_missing', { review_sla_hours: 24 }),
    (err) => err.code === 'PROJECT_NOT_FOUND' && err.status === 404,
  );
});

test('PATCH 项目：可选字段 name / purpose / scope_summary / policy_ref', async () => {
  const project = seedProject(db);

  const updated = updateProject(db, project.project_id, {
    name: `改名-${tag()}`,
    purpose: '新目的',
    scope_summary: '新范围',
    policy_ref: 'docs/p3/P3-brief.md',
  });

  assert.notEqual(updated.name, project.name);
  assert.match(updated.name, /^改名-/);
  assert.equal(updated.purpose, '新目的');
  assert.equal(updated.scope_summary, '新范围');
  assert.equal(updated.policy_ref, 'docs/p3/P3-brief.md');

  // camelCase 入参同样可用；空值清空可选字段。
  const camelUpdated = updateProject(db, project.project_id, {
    scopeSummary: 'camel 范围',
    policyRef: null,
  });
  assert.equal(camelUpdated.scope_summary, 'camel 范围');
  assert.equal(camelUpdated.policy_ref, null);
  assert.equal(camelUpdated.name, updated.name);

  const events = slaEvents(db, project.project_id);
  assert.equal(events.length, 2);
  assert.match(events[1].reason, /name=/);
  assert.match(events[1].reason, /scope_summary=/);
  assert.match(events[0].reason, /policy_ref=null/);
});

test('PATCH 项目：空 body 返回原行且不写事件', async () => {
  const project = seedProject(db);
  const before = slaEvents(db, project.project_id).length;

  const unchanged = updateProject(db, project.project_id, {});

  assert.deepEqual(unchanged, project);
  assert.equal(slaEvents(db, project.project_id).length, before);
});

test('HTTP：PATCH /projects/:id 返回完整行；404 / 400 走统一错误信封', async () => {
  const project = seedProject(db);

  const server = createServer(db, { routes: PROJECT_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ review_sla_hours: 72 }),
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.project_id, project.project_id);
    assert.equal(body.review_sla_hours, 72);
    assert.equal(body.purpose, project.purpose);
    assert.equal(body.name, project.name);
    assert.equal(body.sla_effective_hours, 72);
    assert.equal(body.sla_source, 'project');

    const readonly = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ review_sla_hours: 24, created_at: '2020-01-01T00:00:00.000Z' }),
    });
    assert.equal(readonly.status, 400);
    const readonlyBody = await readonly.json();
    assert.equal(readonlyBody.code, 'PROJECT_FIELD_READONLY');

    const notFound = await fetch(`${base}/projects/prj_missing`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ review_sla_hours: 24 }),
    });
    assert.equal(notFound.status, 404);
    const notFoundBody = await notFound.json();
    assert.equal(notFoundBody.ok, false);
    assert.equal(notFoundBody.code, 'PROJECT_NOT_FOUND');

    const invalid = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ review_sla_hours: 721 }),
    });
    assert.equal(invalid.status, 400);
    const invalidBody = await invalid.json();
    assert.equal(invalidBody.ok, false);
    assert.equal(invalidBody.code, 'PROJECT_SLA_INVALID');

    // 项目行未被非法请求污染。
    assert.equal(getProject(db, project.project_id).review_sla_hours, 72);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('HTTP：PATCH /projects/:id 支持 role_capacities 且不重置其他字段', async () => {
  const project = seedProject(db);
  const server = createServer(db, { routes: PROJECT_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const seeded = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ review_sla_hours: 48, workload_capacity: 7 }),
    });
    assert.equal(seeded.status, 200);

    const ok = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ role_capacities: { owner: 6, reviewer: 3 } }),
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.deepEqual(body.role_capacities, { owner: 6, reviewer: 3 });
    // 只改角色容量不应把 SLA / 项目容量重置为默认。
    assert.equal(body.review_sla_hours, 48);
    assert.equal(body.workload_capacity, 7);

    const invalid = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ role_capacities: { ghost: 3 } }),
    });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).code, 'ROLE_CAPACITY_ROLE_INVALID');

    const outOfRange = await fetch(`${base}/projects/${project.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ role_capacities: { owner: 51 } }),
    });
    assert.equal(outOfRange.status, 400);
    assert.equal((await outOfRange.json()).code, 'ROLE_CAPACITY_INVALID');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
