// 中转站代理：鉴权 → 模型授权 → IP 管控 → 转发 → 记账。
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createActor, createProject } from '../../center/src/store.mjs';
import { createLlmModel } from '../../center/src/db/llm.mjs';
import { grantModel } from '../../center/src/db/llm-grants.mjs';
import { addIp, summarizeUsage } from '../../center/src/db/actor-ips.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-relay-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let admin;
let member;
let model;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  admin = createActor(db, { type: 'human', display_name: '管理员', username: 'admin', is_admin: 1 });
  member = createActor(db, { type: 'human', display_name: '成员甲', username: 'member_a' });
  model = createLlmModel(db, {
    name: '测试模型',
    provider: 'openai',
    base_url: 'https://example.invalid/v1',
    api_key: 'sk-test',
    model: 'gpt-test',
    is_default: true,
  });
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

function tokenFor(actorId) {
  const { issueCredential } = require('../src/db/actors.mjs');
  return issueCredential(db, actorId, { label: 't' }).token;
}

test('缺少凭据 → 401 且写日志', async () => {
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: '测试模型', messages: [] }),
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.code, 'RELAY_TOKEN_REQUIRED');
  const usage = summarizeUsage(db, {});
  assert.equal(usage.totals.calls, 1);
});

test('凭据无效 → 401', async () => {
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer sap_deadbeef' },
    body: JSON.stringify({ model: '测试模型', messages: [] }),
  });
  assert.equal(res.status, 401);
  assert.equal((await res.json()).code, 'RELAY_TOKEN_INVALID');
});

test('模型不存在 → 404', async () => {
  const { issueCredential } = await import('../../center/src/db/actors.mjs');
  const token = issueCredential(db, admin.actor_id, { label: 't' }).token;
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ model: '不存在的模型', messages: [] }),
  });
  assert.equal(res.status, 404);
  assert.equal((await res.json()).code, 'RELAY_MODEL_NOT_FOUND');
});

test('未授权成员 → 403 且原因说人话', async () => {
  const { issueCredential } = await import('../../center/src/db/actors.mjs');
  const token = issueCredential(db, member.actor_id, { label: 't' }).token;
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ model: '测试模型', messages: [] }),
  });
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.code, 'RELAY_MODEL_NOT_GRANTED');
  assert.match(body.error, /没有这个模型的使用权限/);
});

test('授权后可转发（上游不可达 → 502，但已记账）', async () => {
  const { issueCredential } = await import('../../center/src/db/actors.mjs');
  grantModel(db, { model_id: model.model_id, actor_id: member.actor_id, granted_by: admin.actor_id });
  addIp(db, { actor_id: member.actor_id, ip: '127.0.0.1', label: '本机' });
  const token = issueCredential(db, member.actor_id, { label: 't' }).token;

  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ model: '测试模型', messages: [{ role: 'user', content: 'hi' }] }),
  });
  // 上游是 example.invalid，必然不可达
  assert.equal(res.status, 502);
  assert.equal((await res.json()).code, 'RELAY_UPSTREAM_ERROR');

  const usage = summarizeUsage(db, { actor_id: member.actor_id });
  assert.ok(usage.totals.calls >= 1);
});

test('IP 不在白名单 → 403 且不转发', async () => {
  const { issueCredential } = await import('../../center/src/db/actors.mjs');
  const other = createActor(db, { type: 'human', display_name: '成员乙', username: 'member_b' });
  grantModel(db, { model_id: model.model_id, actor_id: other.actor_id, granted_by: admin.actor_id });
  addIp(db, { actor_id: other.actor_id, ip: '10.0.0.9', label: '办公室' });
  const token = issueCredential(db, other.actor_id, { label: 't' }).token;

  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      'x-forwarded-for': '10.0.0.77',
    },
    body: JSON.stringify({ model: '测试模型', messages: [] }),
  });
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.code, 'RELAY_IP_BLOCKED');
  assert.match(body.error, /10\.0\.0\.9/);
});

test('GET /v1/models 只返回被授权的模型', async () => {
  const { issueCredential } = await import('../../center/src/db/actors.mjs');
  const token = issueCredential(db, member.actor_id, { label: 't' }).token;
  const res = await fetch(`${base}/v1/models`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.object, 'list');
  assert.equal(body.data.length, 1);
  assert.equal(body.data[0].id, '测试模型');
});

test('管理员不受模型授权限制', async () => {
  const { issueCredential } = await import('../../center/src/db/actors.mjs');
  const token = issueCredential(db, admin.actor_id, { label: 't' }).token;
  const res = await fetch(`${base}/v1/models`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json();
  assert.equal(body.data.length, 1);
});