// 模型授权：限制成员能用哪些模型。
// 设计依据：负责人要求「限制成员能用哪些模型」；管理员（is_admin=1）不受授权限制。
// 测试库落在 os.tmpdir()，不碰 center/data/center.db。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/store.mjs';
import { createServer } from '../../center/src/server.mjs';
import { createActor, issueCredential } from '../../center/src/db/actors.mjs';
import { createLlmModel } from '../../center/src/db/llm.mjs';
import { ROUTES as GRANT_ROUTES } from '../../center/src/http/routes/llm-grants.mjs';
import {
  assertModelAllowed,
  grantModel,
  listGrantedModelIds,
  listGrants,
  revokeGrant,
} from '../../center/src/db/llm-grants.mjs';

const dbPath = path.join(os.tmpdir(), `sap-llm-grants-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let admin;
let member;
let other;
let modelA;
let modelB;
let adminToken;
let memberToken;

/** 只挂授权路由：不依赖 server.mjs 里的统一注册，也不改它。 */
async function callApi(pathname, { method = 'GET', token = '', body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  // 首个主体自动成为管理员；这里显式写清，避免依赖创建顺序。
  admin = createActor(db, {
    type: 'human',
    display_name: '管理员',
    username: 'admin',
    is_admin: true,
  });
  member = createActor(db, {
    type: 'human',
    display_name: '张三',
    username: 'zhangsan',
    is_admin: false,
  });
  other = createActor(db, {
    type: 'human',
    display_name: '李四',
    username: 'lisi',
    is_admin: false,
  });
  modelA = createLlmModel(db, {
    name: '模型 A',
    provider: 'deepseek',
    base_url: 'https://api.deepseek.com/v1',
    api_key: 'sk-aaaaaaaaaaaaaaaa',
    model: 'deepseek-chat',
  });
  modelB = createLlmModel(db, {
    name: '模型 B',
    provider: 'openai',
    base_url: 'https://api.openai.com/v1',
    api_key: 'sk-bbbbbbbbbbbbbbbb',
    model: 'gpt-4o-mini',
    is_default: true,
  });
  adminToken = issueCredential(db, admin.actor_id, { label: 'test-admin' }).token;
  memberToken = issueCredential(db, member.actor_id, { label: 'test-member' }).token;

  server = createServer(db, { routes: GRANT_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('授权幂等：重复授权返回同一条记录，不新增行', async () => {
  const first = grantModel(db, { model_id: modelA.model_id, actor_id: member.actor_id, granted_by: admin.actor_id });
  const second = grantModel(db, { model_id: modelA.model_id, actor_id: member.actor_id, granted_by: admin.actor_id });

  assert.equal(second.grant_id, first.grant_id);
  assert.equal(second.granted_at, first.granted_at);
  assert.equal(first.granted_by, admin.actor_id);
  assert.equal(first.actor_id, member.actor_id);
  assert.equal(first.model_id, modelA.model_id);

  const rows = listGrants(db, { model_id: modelA.model_id, actor_id: member.actor_id });
  assert.equal(rows.length, 1);
  assert.deepEqual(listGrantedModelIds(db, member.actor_id), [modelA.model_id]);
});

test('列表：返回成员姓名与模型名', async () => {
  grantModel(db, { model_id: modelB.model_id, actor_id: other.actor_id, granted_by: admin.actor_id });

  const rows = listGrants(db, {});
  assert.ok(rows.length >= 2);

  const row = rows.find((one) => one.model_id === modelB.model_id && one.actor_id === other.actor_id);
  assert.ok(row, '应能查到李四的模型 B 授权');
  assert.equal(row.actor_name, '李四');
  assert.equal(row.actor_username, 'lisi');
  assert.equal(row.model_name, '模型 B');
  assert.equal(row.model_key, 'gpt-4o-mini');
  assert.equal(row.actor_is_admin, false);

  // 按成员过滤只返回该成员的授权
  const mine = listGrants(db, { actor_id: other.actor_id });
  assert.ok(mine.length >= 1);
  assert.ok(mine.every((one) => one.actor_id === other.actor_id));
});

test('取消授权：撤销后不再可用，重复撤销不报错', async () => {
  const revoked = revokeGrant(db, modelA.model_id, member.actor_id);
  assert.equal(revoked.revoked, true);
  assert.equal(revoked.model_id, modelA.model_id);
  assert.equal(revoked.actor_id, member.actor_id);
  assert.deepEqual(listGrantedModelIds(db, member.actor_id), []);

  // 本来就没有授权：幂等返回，不抛错
  const again = revokeGrant(db, modelA.model_id, member.actor_id);
  assert.equal(again.revoked, false);
});

test('管理员放行：没有授权也能用任意模型', async () => {
  assert.deepEqual(listGrantedModelIds(db, admin.actor_id), []);

  const result = assertModelAllowed(db, admin.actor_id, modelA.model_id);
  assert.equal(result.allowed, true);
  assert.equal(result.via, 'admin');
  assert.equal(result.grant, null);
});

test('非授权成员被拒：403 MODEL_NOT_GRANTED', async () => {
  assert.throws(
    () => assertModelAllowed(db, member.actor_id, modelB.model_id),
    (error) => {
      assert.equal(error.code, 'MODEL_NOT_GRANTED');
      assert.equal(error.status, 403);
      assert.equal(error.message, '该成员没有这个模型的使用权限');
      return true;
    },
  );
});

test('授权后成员可用：assertModelAllowed 返回 via grant', async () => {
  grantModel(db, { model_id: modelB.model_id, actor_id: member.actor_id, granted_by: admin.actor_id });
  const result = assertModelAllowed(db, member.actor_id, modelB.model_id);
  assert.equal(result.allowed, true);
  assert.equal(result.via, 'grant');
  assert.equal(result.grant.model_id, modelB.model_id);
  assert.equal(result.grant.actor_name, '张三');
});

test('授权校验：模型或成员不存在时明确报错', async () => {
  assert.throws(
    () => grantModel(db, { model_id: 'llm_missing', actor_id: member.actor_id }),
    (error) => error.code === 'LLM_MODEL_NOT_FOUND' && error.status === 404,
  );
  assert.throws(
    () => grantModel(db, { model_id: modelA.model_id, actor_id: 'act_missing' }),
    (error) => error.code === 'ACTOR_NOT_FOUND' && error.status === 404,
  );
  assert.throws(
    () => grantModel(db, { model_id: '', actor_id: member.actor_id }),
    (error) => error.code === 'GRANT_MODEL_REQUIRED' && error.status === 400,
  );
});

test('HTTP：管理员授权 / 成员读自己的可用模型 / 取消授权', async () => {
  // 先清干净，保证下面的断言不受前面用例影响。
  revokeGrant(db, modelB.model_id, member.actor_id);

  const created = await callApi('/llm/grants', {
    method: 'POST',
    token: adminToken,
    body: { model_id: modelB.model_id, actor_id: member.actor_id },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.grant.model_id, modelB.model_id);
  assert.equal(created.data.grant.actor_name, '张三');
  assert.equal(created.data.grant.model_name, '模型 B');
  assert.equal(created.data.grant.granted_by, admin.actor_id);

  // 重复授权仍然成功（幂等）
  const repeated = await callApi('/llm/grants', {
    method: 'POST',
    token: adminToken,
    body: { model_id: modelB.model_id, actor_id: member.actor_id },
  });
  assert.equal(repeated.status, 201);
  assert.equal(repeated.data.grant.grant_id, created.data.grant.grant_id);

  // 成员自己只能看到被授权的模型
  const mine = await callApi('/llm/grants/mine', { token: memberToken });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.is_admin, false);
  assert.deepEqual(mine.data.items.map((one) => one.model_id), [modelB.model_id]);

  // 管理员看自己：全部模型都可用
  const adminMine = await callApi('/llm/grants/mine', { token: adminToken });
  assert.equal(adminMine.status, 200);
  assert.equal(adminMine.data.is_admin, true);
  assert.equal(adminMine.data.total, 2);

  // 授权列表（管理员）
  const list = await callApi(`/llm/grants?actor_id=${member.actor_id}`, { token: adminToken });
  assert.equal(list.status, 200);
  assert.equal(list.data.total, 1);
  assert.equal(list.data.items[0].actor_name, '张三');

  const removed = await callApi(`/llm/grants/${modelB.model_id}/${member.actor_id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(removed.status, 200);
  assert.equal(removed.data.revoked, true);

  const after = await callApi('/llm/grants/mine', { token: memberToken });
  assert.deepEqual(after.data.items, []);
});

test('HTTP：非管理员与未登录都不能改授权', async () => {
  const forbidden = await callApi('/llm/grants', {
    method: 'POST',
    token: memberToken,
    body: { model_id: modelA.model_id, actor_id: other.actor_id },
  });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.data.code, 'ADMIN_REQUIRED');

  const anonymous = await callApi('/llm/grants', {
    method: 'POST',
    body: { model_id: modelA.model_id, actor_id: other.actor_id },
  });
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.data.code, 'AUTH_REQUIRED');

  // 授权列表对登录者开放（只读）；「改」仍然限管理员
  const list = await callApi('/llm/grants', { token: memberToken });
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.data.items));

  const anonymousList = await callApi('/llm/grants', {});
  assert.equal(anonymousList.status, 401);

  const removed = await callApi(`/llm/grants/${modelA.model_id}/${other.actor_id}`, {
    method: 'DELETE',
    token: memberToken,
  });
  assert.equal(removed.status, 403);
  assert.equal(removed.data.code, 'ADMIN_REQUIRED');
});
