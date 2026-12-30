// 开工包（/bootstrap）与身份能力（/auth/me）测试。
// 依据 docs/04_客户端接入契约.md §4.1：
//   bootstrap 一次返回 project / me / tasks / inbox / conventions，并带截断标记；
//   auth/me 除主体与项目角色外，还要下发 capabilities。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import {
  addMember,
  createActor,
  createProject,
  createTask,
  issueCredential,
  openStoreAsync,
} from '../../center/src/store.mjs';
import { activateConventionPack, createConventionPack } from '../../center/src/db/conventions.mjs';
import { createServer } from '../../center/src/server.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-bootstrap-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let project;
let me;
let token;

async function get(urlPath, actorToken) {
  const headers = actorToken ? { authorization: `Bearer ${actorToken}` } : {};
  return fetch(`${base}/sap-cloud/api${urlPath}`, { headers });
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '开工包测试项目' });
  me = createActor(db, { type: 'human', display_name: '开工测试', created_by: 'bootstrap' });
  addMember(db, project.project_id, { actor_id: me.actor_id, roles: ['contributor'] });
  ({ token } = issueCredential(db, me.actor_id, { label: 'test' }));

  createTask(db, {
    project_id: project.project_id,
    purpose: '我的任务',
    done_when: ['完成'],
    assignee_id: me.actor_id,
  });
  createTask(db, { project_id: project.project_id, purpose: '别人的任务', done_when: ['完成'] });

  const pack = createConventionPack(db, {
    project_id: project.project_id,
    name: '后端约定',
    scope: 'project',
    rules: [{ key: 'no-deps', title: '零第三方依赖' }],
    created_by: me.actor_id,
  });
  activateConventionPack(db, pack.pack_id, { activated_by: me.actor_id, reason: '测试启用' });

  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  db.close();
  await fs.rm(dbPath, { force: true }).catch(() => {});
});

test('bootstrap：缺 project_id 返回 400', async () => {
  const res = await get('/bootstrap');
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, 'INVALID_ARGUMENT');
});

test('bootstrap：项目不存在返回 404', async () => {
  const res = await get('/bootstrap?project_id=prj_missing');
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.code, 'PROJECT_NOT_FOUND');
});

test('bootstrap：无令牌时 me 为空，任务按项目返回并分页', async () => {
  const res = await get(`/bootstrap?project_id=${project.project_id}&limit=1`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.project.project_id, project.project_id);
  assert.equal(body.me, null);
  assert.equal(body.tasks.total, 2);
  assert.equal(body.tasks.items.length, 1);
  assert.equal(body.truncated.tasks, true);
  assert.equal(body.conventions.length, 1);
});

test('bootstrap：带令牌时只返回派给我的任务，并下发能力清单', async () => {
  const res = await get(`/bootstrap?project_id=${project.project_id}`, token);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.me.actor.actor_id, me.actor_id);
  assert.ok(Array.isArray(body.me.capabilities));
  assert.ok(body.me.capabilities.includes('read'));
  assert.ok(body.me.capabilities.includes('write'));
  assert.equal(body.me.projects.length, 1);
  assert.equal(body.me.projects[0].project_id, project.project_id);
  assert.equal(body.tasks.total, 1);
  assert.equal(body.tasks.items[0].purpose, '我的任务');
});

test('auth/me：带令牌时返回主体、项目角色与能力清单', async () => {
  const res = await get('/auth/me', token);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.actor.actor_id, me.actor_id);
  assert.equal(body.actor.type, 'human');
  assert.equal(body.projects[0].project_id, project.project_id);
  assert.deepEqual(body.projects[0].roles, ['contributor']);
  assert.ok(body.capabilities.includes('read'));
  assert.ok(body.capabilities.includes('write'));
});

test('auth/me：无令牌返回 401', async () => {
  const res = await get('/auth/me');
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.code, 'AUTH_REQUIRED');
});
