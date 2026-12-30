// 项目成员门禁：管理员把用户拉进项目后才能参与开发/提需求；没拉进只能看。
// 设计依据：负责人确认（每个项目需管理员拉人；非成员只读）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createActor, createProject } from '../../center/src/store.mjs';
import { addMember, issueCredential } from '../../center/src/db/actors.mjs';
import { createRequirement } from '../../center/src/db/requirements.mjs';
import { assertProjectMember } from '../../center/src/auth/policy.mjs';
import { createServer } from '../../center/src/server.mjs';
import { testSettings } from '../../test/center/setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-member-gate-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let admin;
let owner;
let outsider;
let outsider2;
let project;

const ORIGINAL_ENV = testSettings['security.role_enforcement'];

test.before(async () => {
  testSettings['security.role_enforcement'] = 'on';
  db = await openStoreAsync(dbPath);
  admin = createActor(db, { type: 'human', display_name: '管理员', is_admin: 1, username: 'admin' });
  owner = createActor(db, { type: 'human', display_name: '项目负责人', username: 'owner' });
  outsider = createActor(db, { type: 'human', display_name: '外来者', username: 'outsider' });
  outsider2 = createActor(db, { type: 'human', display_name: '外来者乙', username: 'outsider2' });

  // 创建者自动成为 owner
  project = createProject(db, { name: '门禁项目', created_by: owner.actor_id });

  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  testSettings['security.role_enforcement'] = ORIGINAL_ENV;
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

function reqWith(token) {
  return { headers: token ? { authorization: `Bearer ${token}` } : {} };
}

test('创建项目：创建者自动成为 owner', async () => {
  const members = db.prepare('SELECT * FROM project_members WHERE project_id = ?').all(project.project_id);
  assert.equal(members.length, 1);
  assert.equal(members[0].actor_id, owner.actor_id);
  assert.deepEqual(JSON.parse(members[0].roles), ['owner']);
});

test('门禁：项目成员可以写，非成员被拒，管理员放行', async () => {
  const ownerToken = issueCredential(db, owner.actor_id, {}).token;
  const outsiderToken = issueCredential(db, outsider.actor_id, {}).token;
  const adminToken = issueCredential(db, admin.actor_id, {}).token;

  assert.equal(assertProjectMember(db, reqWith(ownerToken), project.project_id).member, true);
  assert.equal(assertProjectMember(db, reqWith(adminToken), project.project_id).member, true);

  assert.throws(
    () => assertProjectMember(db, reqWith(outsiderToken), project.project_id),
    (error) => error.code === 'PROJECT_MEMBER_REQUIRED' && error.status === 403,
  );

  // 匿名请求不在这里拒绝，交给各路由的 assertCan
  assert.equal(assertProjectMember(db, reqWith(null), project.project_id).member, false);

  // 没有 project_id 时不拦截（全局操作）
  assert.equal(assertProjectMember(db, reqWith(outsiderToken), null).member, true);
});

test('门禁：开关关闭时整条规则不生效', async () => {
  testSettings['security.role_enforcement'] = 'off';
  try {
    const outsiderToken = issueCredential(db, outsider.actor_id, {}).token;
    assert.equal(assertProjectMember(db, reqWith(outsiderToken), project.project_id).member, true);
  } finally {
    testSettings['security.role_enforcement'] = 'on';
  }
});

test('HTTP：非成员提需求 403，成员 201，管理员 201', async () => {
  const ownerToken = issueCredential(db, owner.actor_id, {}).token;
  const outsiderToken = issueCredential(db, outsider.actor_id, {}).token;
  const adminToken = issueCredential(db, admin.actor_id, {}).token;

  const post = (token, rawText) =>
    fetch(`${base}/requirements`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ project_id: project.project_id, raw_text: rawText }),
    });

  const denied = await post(outsiderToken, '外来者提需求');
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, 'PROJECT_MEMBER_REQUIRED');

  const ok = await post(ownerToken, '成员提需求');
  assert.equal(ok.status, 201);

  const byAdmin = await post(adminToken, '管理员代提需求');
  assert.equal(byAdmin.status, 201);
});

test('HTTP：非成员读项目数据仍然可以（只读）', async () => {
  const outsiderToken = issueCredential(db, outsider.actor_id, {}).token;
  const res = await fetch(`${base}/requirements?project_id=${project.project_id}`, {
    headers: { authorization: `Bearer ${outsiderToken}` },
  });
  assert.equal(res.status, 200);
  const items = await res.json();
  assert.ok(Array.isArray(items));
});

test('HTTP：拉进项目后立刻可以提需求', async () => {
  const outsiderToken = issueCredential(db, outsider.actor_id, {}).token;
  const before = await fetch(`${base}/requirements`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${outsiderToken}` },
    body: JSON.stringify({ project_id: project.project_id, raw_text: '拉进来之前' }),
  });
  assert.equal(before.status, 403);

  // 管理员把人拉进项目
  const added = await fetch(`${base}/projects/${project.project_id}/members`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${issueCredential(db, admin.actor_id, {}).token}` },
    body: JSON.stringify({ actor_id: outsider.actor_id, roles: ['contributor'] }),
  });
  assert.equal(added.status, 201);

  const after = await fetch(`${base}/requirements`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${outsiderToken}` },
    body: JSON.stringify({ project_id: project.project_id, raw_text: '拉进来之后' }),
  });
  assert.equal(after.status, 201);
});

test('HTTP：非成员不能认领任务', async () => {
  const ownerToken = issueCredential(db, owner.actor_id, {}).token;
  // 用 outsider2：outsider 已在「拉进项目」测试里被加成成员
  const outsiderToken = issueCredential(db, outsider2.actor_id, {}).token;

  // 先由 owner 建一个任务
  const created = await fetch(`${base}/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      project_id: project.project_id,
      purpose: '门禁测试任务',
      done_when: [{ text: '完成' }],
      status: 'open',
    }),
  });
  assert.equal(created.status, 201);
  const task = await created.json();

  const denied = await fetch(`${base}/tasks/${task.task_id}/claim`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${outsiderToken}` },
    body: JSON.stringify({ actor_id: outsider2.actor_id }),
  });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, 'PROJECT_MEMBER_REQUIRED');
});

test('db 层：createRequirement 不检查成员（门禁在路由层）', async () => {
  // 数据层保持纯粹：成员门禁是 HTTP 层策略，直接调 db 函数不受限（脚本/迁移用）。
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '数据层直调',
  });
  assert.ok(requirement.requirement_id);
});
