// 授权码：一人一码、长期有效、管理员换码后旧码立即失效。
// 设计依据：负责人确认（长期凭证 / 一人一码 / 码不带角色 / 可轮换）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createActor, createProject } from '../../center/src/store.mjs';
import { addMember } from '../../center/src/db/actors.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-credentials-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let admin;
let adminToken;
let member;
let project;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  admin = createActor(db, { type: 'human', display_name: '管理员', is_admin: 1 });
  member = createActor(db, { type: 'human', display_name: '成员甲' });
  project = createProject(db, { name: '授权码项目' });
  addMember(db, project.project_id, { actor_id: member.actor_id, roles: ['contributor'], created_by: admin.actor_id });
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;

  // 引导期：系统还没有任何凭据，首个签发不需要管理员身份。
  const res = await fetch(`${base}/actors/${admin.actor_id}/credentials`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ label: '管理员码' }),
  });
  assert.equal(res.status, 201);
  adminToken = (await res.json()).token;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

function authHeaders(extra = {}) {
  return { 'content-type': 'application/json', authorization: `Bearer ${adminToken}`, ...extra };
}

async function issue(actorId) {
  const res = await fetch(`${base}/actors/${actorId}/credentials`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ label: '成员码' }),
  });
  assert.equal(res.status, 201);
  return res.json();
}

async function me(token) {
  return fetch(`${base}/auth/me`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

test('授权码：签发后可直接当凭证用，明文只返回一次', async () => {
  const issued = await issue(member.actor_id);
  assert.match(issued.token, /^sap_[0-9a-f]{48}$/);
  assert.equal(issued.credential.token_hash, undefined);

  const list = await fetch(`${base}/actors/${member.actor_id}/credentials`).then((res) => res.json());
  assert.ok(Array.isArray(list));
  assert.ok(list.every((row) => row.token_hash === undefined));

  const res = await me(issued.token);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.actor.actor_id, member.actor_id);
  assert.equal(body.is_admin, false);
  assert.equal(body.projects.length, 1);
  assert.deepEqual(body.projects[0].roles, ['contributor']);
  assert.equal(body.credential.credential_id, issued.credential.credential_id);
});

test('授权码：无码 / 错码 / 撤销后一律 401', async () => {
  assert.equal((await me(null)).status, 401);
  assert.equal((await me('sap_deadbeef')).status, 401);

  const issued = await issue(member.actor_id);
  assert.equal((await me(issued.token)).status, 200);

  const revoked = await fetch(`${base}/credentials/${issued.credential.credential_id}`, {
    method: 'DELETE',
    headers: authHeaders(),
    body: JSON.stringify({}),
  });
  assert.equal(revoked.status, 200);
  assert.equal((await me(issued.token)).status, 401);
});

test('授权码：换码后旧码立即失效，新码可用', async () => {
  const first = await issue(member.actor_id);
  assert.equal((await me(first.token)).status, 200);

  const rotated = await fetch(`${base}/actors/${member.actor_id}/credentials/rotate`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ label: '轮换后' }),
  });
  assert.equal(rotated.status, 200);
  const body = await rotated.json();
  assert.ok(body.revoked.includes(first.credential.credential_id));
  assert.notEqual(body.token, first.token);

  assert.equal((await me(first.token)).status, 401);
  assert.equal((await me(body.token)).status, 200);
});

test('授权码：非管理员不能换别人的码', async () => {
  const memberCred = await issue(member.actor_id);
  const res = await fetch(`${base}/actors/${admin.actor_id}/credentials/rotate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${memberCred.token}` },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 403);
});

test('授权码：停用主体后其码失效，恢复后重新可用', async () => {
  const issued = await issue(member.actor_id);
  assert.equal((await me(issued.token)).status, 200);

  await fetch(`${base}/actors/${member.actor_id}/disable`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({}),
  });
  assert.equal((await me(issued.token)).status, 401);

  await fetch(`${base}/actors/${member.actor_id}/enable`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({}),
  });
  // 码本身没被撤销，主体恢复 active 后重新可用。
  assert.equal((await me(issued.token)).status, 200);
});