// 授权码登录 + 短期 token + 静默续期。
// 设计依据：授权码（sap_，长期有效）只是入场券，登录后换 24 小时短期 token；
// token 过期后 7 天内可静默续期，超期、被撤销、主体停用一律 401 回登录页。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createActor } from '../../center/src/store.mjs';
import {
  LOGIN_CREDENTIAL_TTL_HOURS,
  ensureBootstrapAdmin,
  findActorByToken,
  issueCredential,
  loginByPassword,
  loginByToken,
  refreshCredential,
  setActorStatus,
} from '../../center/src/db/actors.mjs';
import { createServer } from '../../center/src/server.mjs';

const HOUR = 60 * 60 * 1000;
const dbPath = path.join(os.tmpdir(), `sap-auth-token-${process.pid}-${Date.now()}.db`);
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

/** 建一个普通成员，并给他发一个长期授权码（无 expires_at）。 */
function makeMember(name) {
  const actor = createActor(db, { type: 'human', display_name: name, username: `u_${name}` });
  const issued = issueCredential(db, actor.actor_id, { label: `${name} 的授权码` });
  return { actor, code: issued.token, credentialId: issued.credential.credential_id };
}

test('授权码登录：用 sap_ 授权码换 24 小时短期 token，不原样返回授权码', () => {
  const { actor, code, credentialId } = makeMember('code_login');
  assert.match(code, /^sap_[0-9a-f]{48}$/);

  const login = loginByToken(db, code);
  assert.ok(login);
  assert.equal(login.actor.actor_id, actor.actor_id);
  assert.notEqual(login.token, code, '授权码不能当登录 token 用，必须换发');
  assert.match(login.token, /^sap_[0-9a-f]{48}$/);

  // 24 小时有效期
  const expires = Date.parse(login.credential.expires_at);
  assert.ok(Math.abs(expires - (Date.now() + LOGIN_CREDENTIAL_TTL_HOURS * HOUR)) < 60_000);
  assert.equal(LOGIN_CREDENTIAL_TTL_HOURS, 24);

  // 新 token 能解析出真人，旧授权码也仍然有效（管理员可以一直发同一个码）
  assert.equal(findActorByToken(db, login.token).actor.actor_id, actor.actor_id);
  assert.ok(findActorByToken(db, code));

  // 授权码解析时会更新 last_used_at
  const used = db.prepare('SELECT last_used_at FROM actor_credentials WHERE credential_id = ?')
    .get(credentialId).last_used_at;
  assert.ok(used, '授权码登录后应记录 last_used_at');
});

test('授权码登录：无效码返回 null', () => {
  assert.equal(loginByToken(db, 'sap_000000000000000000000000000000000000000000000000'), null);
  assert.equal(loginByToken(db, ''), null);
  assert.equal(loginByToken(db, null), null);

  const { actor, code } = makeMember('revoked_code');
  const issued = db.prepare('SELECT credential_id FROM actor_credentials WHERE token_plain = ?').get(code);
  db.prepare('UPDATE actor_credentials SET revoked_at = ? WHERE credential_id = ?')
    .run(new Date().toISOString(), issued.credential_id);
  assert.equal(loginByToken(db, code), null);

  const disabled = makeMember('disabled_code');
  setActorStatus(db, disabled.actor.actor_id, 'disabled');
  assert.equal(loginByToken(db, disabled.code), null);
});

test('24 小时过期：密码登录与授权码登录签发的凭据都带 expires_at', () => {
  const passwordLogin = loginByPassword(db, { username: 'admin', password: '123' });
  const passwordExpires = Date.parse(passwordLogin.credential.expires_at);
  assert.ok(Math.abs(passwordExpires - (Date.now() + 24 * HOUR)) < 60_000,
    `密码登录凭据应 24 小时过期，实际 ${passwordLogin.credential.expires_at}`);

  const { code } = makeMember('ttl_check');
  const codeLogin = loginByToken(db, code);
  const codeExpires = Date.parse(codeLogin.credential.expires_at);
  assert.ok(Math.abs(codeExpires - (Date.now() + 24 * HOUR)) < 60_000,
    `授权码登录凭据应 24 小时过期，实际 ${codeLogin.credential.expires_at}`);
});

test('静默续期：未过期与宽限期内过期的凭据都能换新', () => {
  const { actor, code } = makeMember('refresh_ok');

  const fresh = refreshCredential(db, code);
  assert.equal(fresh.actor.actor_id, actor.actor_id);
  assert.match(fresh.token, /^sap_/);
  assert.ok(Date.parse(fresh.credential.expires_at) > Date.now());
  assert.equal(findActorByToken(db, fresh.token).actor.actor_id, actor.actor_id);

  // 过期 1 天（宽限期内）：允许续
  const soon = new Date(Date.now() - 24 * HOUR).toISOString();
  const lapsed = issueCredential(db, actor.actor_id, { label: '已过期', expires_at: soon });
  const renewed = refreshCredential(db, lapsed.token);
  assert.equal(renewed.actor.actor_id, actor.actor_id);
  assert.ok(Date.parse(renewed.credential.expires_at) > Date.now());
});

test('静默续期：过期超 7 天、已撤销、主体停用、码不存在都报 401', () => {
  const { actor } = makeMember('refresh_deny');

  const tooOld = issueCredential(db, actor.actor_id, {
    label: '过期太久',
    expires_at: new Date(Date.now() - 8 * 24 * HOUR).toISOString(),
  });
  assert.throws(
    () => refreshCredential(db, tooOld.token),
    (error) => error.code === 'CREDENTIAL_EXPIRED' && error.status === 401,
  );

  const revoked = issueCredential(db, actor.actor_id, { label: '被撤销' });
  db.prepare('UPDATE actor_credentials SET revoked_at = ? WHERE credential_id = ?')
    .run(new Date().toISOString(), revoked.credential.credential_id);
  assert.throws(
    () => refreshCredential(db, revoked.token),
    (error) => error.code === 'CREDENTIAL_REVOKED' && error.status === 401,
  );

  const disabled = makeMember('refresh_disabled');
  setActorStatus(db, disabled.actor.actor_id, 'disabled');
  assert.throws(
    () => refreshCredential(db, disabled.code),
    (error) => error.code === 'ACTOR_DISABLED' && error.status === 401,
  );

  assert.throws(
    () => refreshCredential(db, 'sap_ffffffffffffffffffffffffffffffffffffffffffffffff'),
    (error) => error.code === 'CREDENTIAL_NOT_FOUND' && error.status === 401,
  );
});

test('HTTP：授权码登录 → 新 token 调 /auth/me → /auth/refresh 换新', async () => {
  const { actor, code } = makeMember('http_code');

  const login = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: code }),
  });
  assert.equal(login.status, 200);
  const body = await login.json();
  assert.notEqual(body.token, code);
  assert.equal(body.actor.actor_id, actor.actor_id);
  assert.ok(Date.parse(body.credential.expires_at) > Date.now());

  // 兼容旧传法：授权码放在 username 字段里
  const legacy = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: code }),
  });
  assert.equal(legacy.status, 200);
  assert.match((await legacy.json()).token, /^sap_/);

  const me = await fetch(`${base}/auth/me`, {
    headers: { authorization: `Bearer ${body.token}` },
  });
  assert.equal(me.status, 200);
  const identity = await me.json();
  assert.equal(identity.actor.actor_id, actor.actor_id);
  assert.equal(identity.actor.username, `u_http_code`);

  const refresh = await fetch(`${base}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: body.token }),
  });
  assert.equal(refresh.status, 200);
  const refreshed = await refresh.json();
  assert.notEqual(refreshed.token, body.token);
  assert.equal(refreshed.actor.actor_id, actor.actor_id);
  assert.ok(Date.parse(refreshed.credential.expires_at) > Date.now());

  // 新 token 立即可用
  const me2 = await fetch(`${base}/auth/me`, {
    headers: { authorization: `Bearer ${refreshed.token}` },
  });
  assert.equal(me2.status, 200);

  // 无效授权码与缺少 token 都是 401
  const badCode = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: 'sap_abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdef' }),
  });
  assert.equal(badCode.status, 401);
  assert.equal((await badCode.json()).code, 'AUTH_INVALID');

  const missing = await fetch(`${base}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(missing.status, 401);
  assert.equal((await missing.json()).code, 'AUTH_REQUIRED');
});

test('HTTP：过期超 7 天的凭据调 /auth/refresh 返回 401', async () => {
  const { actor } = makeMember('http_expired');
  const stale = issueCredential(db, actor.actor_id, {
    label: '过期太久',
    expires_at: new Date(Date.now() - 30 * 24 * HOUR).toISOString(),
  });
  const res = await fetch(`${base}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: stale.token }),
  });
  assert.equal(res.status, 401);
  assert.equal((await res.json()).code, 'CREDENTIAL_EXPIRED');
});
