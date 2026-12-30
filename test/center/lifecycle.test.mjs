// P15 第三刀：立项 / 发布 / 故障 测试。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createProject, createActor } from '../../center/src/store.mjs';
import {
  buildOpsOverview,
  createIncident,
  createRelease,
  getIncident,
  getInitiation,
  listIncidents,
  listReleases,
  saveInitiation,
  updateIncident,
  updateReleaseStatus,
} from '../../center/src/db/lifecycle.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-lifecycle-${process.pid}-${Date.now()}.db`);
let db;
let project;
let actor;
let server;
let base;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '生命周期项目' });
  actor = createActor(db, { type: 'human', display_name: 'Alice' });
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('P15 立项：可创建、可更新、不强制闭环', async () => {
  const created = saveInitiation(db, {
    project_id: project.project_id,
    background: '省级平台需要扩展',
    goals: ['支撑 B 省', '复用 A 省模型'],
    non_goals: ['重做底层'],
    stakeholders: ['B 省负责人', '产品'],
    constraints: ['内网部署'],
    success_criteria: ['B 省上线'],
    domain_notes: '水文业务',
    created_by: actor.actor_id,
  });
  assert.equal(created.status, 'draft');
  assert.equal(created.goals.length, 2);
  assert.equal(getInitiation(db, project.project_id).initiation_id, created.initiation_id);

  const confirmed = saveInitiation(db, {
    project_id: project.project_id,
    status: 'confirmed',
    goals: ['支撑 B 省'],
    created_by: actor.actor_id,
  });
  assert.equal(confirmed.status, 'confirmed');
  assert.ok(confirmed.confirmed_at);
  assert.equal(confirmed.goals.length, 1);

  assert.throws(
    () => saveInitiation(db, { project_id: 'prj_missing', goals: [] }),
    (err) => err.code === 'PROJECT_NOT_FOUND',
  );
});

test('P15 发布：计划→发布→回滚，版本唯一', async () => {
  const planned = createRelease(db, {
    project_id: project.project_id,
    version: '1.0.0',
    title: '首次发布',
    environments: ['内网'],
  });
  assert.equal(planned.status, 'planned');
  assert.equal(planned.released_at, null);

  const released = updateReleaseStatus(db, planned.release_id, {
    status: 'released', actor: actor.actor_id,
  });
  assert.equal(released.status, 'released');
  assert.ok(released.released_at);

  const rolled = updateReleaseStatus(db, planned.release_id, {
    status: 'rolled_back', reason: '接口不兼容', actor: actor.actor_id,
  });
  assert.equal(rolled.status, 'rolled_back');
  assert.ok(rolled.rolled_back_at);

  assert.throws(
    () => createRelease(db, { project_id: project.project_id, version: '1.0.0' }),
    (err) => err.code === 'RELEASE_VERSION_DUPLICATED' && err.status === 409,
  );
  assert.throws(
    () => createRelease(db, { project_id: project.project_id }),
    (err) => err.code === 'RELEASE_VERSION_REQUIRED',
  );
  assert.equal(listReleases(db, project.project_id).length, 1);
});

test('P15 故障：登记、升级、根因、解决', async () => {
  const created = createIncident(db, {
    project_id: project.project_id,
    title: '短信网关超时',
    severity: 'major',
    impact: '部分用户收不到验证码',
    reported_by: actor.actor_id,
  });
  assert.equal(created.status, 'open');
  assert.equal(created.severity, 'major');

  const updated = updateIncident(db, created.incident_id, {
    status: 'investigating',
    root_cause: '网关连接池耗尽',
    note: '已定位到连接池',
    actor: actor.actor_id,
  });
  assert.equal(updated.status, 'investigating');
  assert.equal(updated.root_cause, '网关连接池耗尽');
  assert.equal(updated.timeline.length, 1);

  const resolved = updateIncident(db, created.incident_id, {
    status: 'resolved', mitigation: '扩容连接池', actor: actor.actor_id,
  });
  assert.equal(resolved.status, 'resolved');
  assert.ok(resolved.resolved_at);

  assert.throws(
    () => createIncident(db, { project_id: project.project_id }),
    (err) => err.code === 'INCIDENT_TITLE_REQUIRED',
  );
  assert.equal(listIncidents(db, { project_id: project.project_id }).length, 1);
});

test('P15 运维总览：故障与发布聚合', async () => {
  const overview = buildOpsOverview(db, { project_id: project.project_id });
  assert.equal(overview.project_id, project.project_id);
  assert.equal(overview.incidents.total, 1);
  assert.equal(overview.incidents.open, 0);
  assert.equal(overview.releases.total, 1);
  assert.equal(overview.releases.latest.version, '1.0.0');
});

test('HTTP：生命周期路由返回正确状态码', async () => {
  const put = await fetch(`${base}/projects/${project.project_id}/initiation`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ goals: ['HTTP 立项'], background: '接口验证' }),
  });
  assert.equal(put.status, 200);
  assert.equal((await put.json()).goals.length, 1);

  const rel = await fetch(`${base}/projects/${project.project_id}/releases`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: '2.0.0', title: '接口发布' }),
  });
  assert.equal(rel.status, 201);
  const release = await rel.json();
  assert.equal(release.version, '2.0.0');

  const patch = await fetch(`${base}/releases/${release.release_id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'released' }),
  });
  assert.equal(patch.status, 200);
  assert.equal((await patch.json()).status, 'released');

  const inc = await fetch(`${base}/incidents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ project_id: project.project_id, title: 'HTTP 故障', severity: 'minor' }),
  });
  assert.equal(inc.status, 201);
  const incident = await inc.json();

  const incidentPatch = await fetch(`${base}/incidents/${incident.incident_id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'resolved', note: 'HTTP 修复' }),
  });
  assert.equal(incidentPatch.status, 200);

  const ops = await fetch(`${base}/projects/${project.project_id}/ops`);
  assert.equal(ops.status, 200);
  const opsBody = await ops.json();
  assert.equal(opsBody.incidents.total, 2);
  assert.equal(opsBody.releases.total, 2);

  const missing = await fetch(`${base}/incidents/inc_missing`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).code, 'INCIDENT_NOT_FOUND');
  assert.equal((await fetch(`${base}/projects/${project.project_id}/initiation`)).status, 200);
  assert.ok(getIncident(db, incident.incident_id));
});
