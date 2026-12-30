// 账号密码登录：测试阶段 admin/123，密码 scrypt 哈希，用户名唯一。
// 设计依据：负责人确认（测试阶段账号 admin / 密码 123，页面带记住账号密码）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createActor } from '../../center/src/store.mjs';
import {
  ensureBootstrapAdmin,
  findActorByUsername,
  hashPassword,
  loginByPassword,
  verifyPassword,
} from '../../center/src/db/actors.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-auth-login-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  ensureBootstrapAdmin(db);
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('密码：scrypt 哈希可校验，错误密码被拒', async () => {
  const stored = hashPassword('123');
  assert.match(stored, /^[0-9a-f]{32}:[0-9a-f]{64}$/);
  assert.equal(verifyPassword('123', stored), true);
  assert.equal(verifyPassword('124', stored), false);
  assert.equal(verifyPassword('', stored), false);
  assert.equal(verifyPassword('123', 'bad-format'), false);
  assert.equal(verifyPassword('123', null), false);
  // 同一密码两次哈希不同（salt 随机）
  assert.notEqual(hashPassword('123'), hashPassword('123'));
});

test('引导管理员：admin / 123 可登录，重复调用不重建', async () => {
  const actor = findActorByUsername(db, 'admin');
  assert.ok(actor);
  assert.equal(actor.is_admin, 1);
  assert.equal(actor.type, 'human');

  const again = ensureBootstrapAdmin(db);
  assert.equal(again.actor_id, actor.actor_id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM actors WHERE username = ?').get('admin').n, 1);

  const ok = loginByPassword(db, { username: 'admin', password: '123' });
  assert.ok(ok);
  assert.match(ok.token, /^sap_[0-9a-f]{48}$/);
  assert.equal(ok.actor.actor_id, actor.actor_id);

  assert.equal(loginByPassword(db, { username: 'admin', password: 'wrong' }), null);
  assert.equal(loginByPassword(db, { username: 'nobody', password: '123' }), null);
  assert.equal(loginByPassword(db, { username: '', password: '123' }), null);
  assert.equal(loginByPassword(db, { username: 'admin', password: '' }), null);
});

test('创建主体：非 admin 不允许密码登录（统一走授权码）；用户名重复 409', async () => {
  const created = createActor(db, {
    type: 'human',
    display_name: '成员乙',
    username: 'member_b',
    password: 'pass_b',
  });
  assert.equal(created.username, 'member_b');
  assert.equal(created.password_hash, undefined);

  assert.throws(
    () => loginByPassword(db, { username: 'member_b', password: 'pass_b' }),
    (error) => error.code === 'PASSWORD_LOGIN_DISABLED' && error.status === 403,
  );

  assert.throws(
    () => createActor(db, { type: 'human', display_name: '重复', username: 'member_b' }),
    (error) => error.code === 'ACTOR_USERNAME_DUPLICATED' && error.status === 409,
  );
});

test('HTTP：POST /auth/login 成功返回 token，失败 401', async () => {
  const ok = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: '123' }),
  });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.match(body.token, /^sap_/);
  assert.equal(body.actor.username, 'admin');
  assert.equal(body.credential.token_hash, undefined);

  const me = await fetch(`${base}/auth/me`, {
    headers: { authorization: `Bearer ${body.token}` },
  });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).actor.username, 'admin');

  for (const payload of [
    { username: 'admin', password: 'wrong' },
    { username: 'ghost', password: '123' },
    {},
  ]) {
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, 'AUTH_INVALID');
  }
});
