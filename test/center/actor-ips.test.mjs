// 成员 IP 白名单与中转站调用统计测试。
// 覆盖：登记 IP、幂等、超过 2 个被拒、首次自动放行、非白名单拦截、调用日志聚合、HTTP 路由。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { rm } from 'node:fs/promises';

import { openStoreAsync } from '../../center/src/db/store.mjs';
import {
  MAX_IPS_PER_ACTOR,
  addIp,
  detectIpAnomaly,
  listIps,
  recordUsage,
  removeIp,
  summarizeUsage,
} from '../../center/src/db/actor-ips.mjs';
import { createActor, issueCredential } from '../../center/src/db/actors.mjs';
import { createServer } from '../../center/src/http/server.mjs';
import { ROUTES as IP_ROUTES } from '../../center/src/http/routes/actor-ips.mjs';

const dbPath = path.join(os.tmpdir(), `sap-actor-ips-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;

/** 建一个人员主体。 */
function member(displayName, org) {
  return createActor(db, { type: 'human', display_name: displayName, org });
}

function api(pathname, init = {}) {
  return fetch(`${base}/sap-cloud/api${pathname}`, init);
}

function postJson(pathname, body, token) {
  return api(pathname, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  server = createServer(db, { routes: IP_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  db.close();
  await Promise.all(
    [dbPath, `${dbPath}-wal`, `${dbPath}-shm`].map((file) => rm(file, { force: true })),
  );
});

test('登记 IP：成功、幂等，列表带成员姓名与组织', async () => {
  const zhang = member(`张三-${Date.now()}`, '北京');
  const first = addIp(db, { actor_id: zhang.actor_id, ip: '10.0.0.11', label: '工位' });
  assert.equal(first.created, true);
  assert.match(first.ip_id, /^ip_/);
  assert.equal(first.ip, '10.0.0.11');

  // 幂等：同一成员同一 IP 再登记返回原记录，不新增。
  const again = addIp(db, { actor_id: zhang.actor_id, ip: '10.0.0.11' });
  assert.equal(again.created, false);
  assert.equal(again.ip_id, first.ip_id);

  const rows = listIps(db, { actor_id: zhang.actor_id });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].display_name, zhang.display_name);
  assert.equal(rows[0].org, '北京');
  assert.equal(listIps(db).length, 1);
});

test(`同一成员最多 ${MAX_IPS_PER_ACTOR} 个 IP，超限被拒且不影响他人`, async () => {
  const zhang = member(`张三限-${Date.now()}`, '北京');
  addIp(db, { actor_id: zhang.actor_id, ip: '10.0.1.11' });
  addIp(db, { actor_id: zhang.actor_id, ip: '10.0.1.12' });
  assert.equal(listIps(db, { actor_id: zhang.actor_id }).length, MAX_IPS_PER_ACTOR);

  assert.throws(
    () => addIp(db, { actor_id: zhang.actor_id, ip: '10.0.1.13' }),
    (err) => err.code === 'ACTOR_IP_LIMIT' && err.status === 409
      && /最多登记 2 个固定 IP/.test(err.message),
  );

  // 超限不影响其他成员。
  const li = member(`李四-${Date.now()}`, '河南分公司');
  assert.equal(addIp(db, { actor_id: li.actor_id, ip: '10.2.0.1' }).created, true);

  // 删除一条后可以再登记。
  const [first] = listIps(db, { actor_id: zhang.actor_id });
  assert.equal(removeIp(db, first.ip_id).removed, true);
  assert.equal(addIp(db, { actor_id: zhang.actor_id, ip: '10.0.1.77' }).created, true);

  // 删除不存在的记录报 404。
  assert.throws(() => removeIp(db, 'ip_missing'), (err) => err.code === 'ACTOR_IP_NOT_FOUND');
});

test('未登记过 IP 的成员首次使用放行并自动登记', async () => {
  const fresh = member(`王五-${Date.now()}`, '湖南分公司');
  const result = detectIpAnomaly(db, fresh.actor_id, '172.16.0.8');
  assert.equal(result.allowed, true);
  assert.equal(result.auto_registered, true);
  assert.match(result.reason, /首次使用/);

  const rows = listIps(db, { actor_id: fresh.actor_id });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ip, '172.16.0.8');
  assert.equal(rows[0].label, '自动登记', '自动登记的备注固定为「自动登记」');
});

test('已登记成员的非白名单 IP 被拦，且不自动登记', async () => {
  const memberRow = member(`赵六-${Date.now()}`, '北京');
  addIp(db, { actor_id: memberRow.actor_id, ip: '10.3.0.11', label: '工位' });

  const allowed = detectIpAnomaly(db, memberRow.actor_id, '10.3.0.11');
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.auto_registered, undefined);

  const blocked = detectIpAnomaly(db, memberRow.actor_id, '10.9.9.9');
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason, /10\.9\.9\.9/);
  assert.match(blocked.reason, /10\.3\.0\.11/, '原因里要给出已登记的 IP');
  assert.equal(listIps(db, { actor_id: memberRow.actor_id }).length, 1, '被拦的 IP 不应写进白名单');

  // 缺成员标识 / 成员不存在：一律不放行。
  assert.equal(detectIpAnomaly(db, null, '10.3.0.11').allowed, false);
  assert.equal(detectIpAnomaly(db, 'act_missing', '10.3.0.11').allowed, false);
});

test('调用日志：写入并按成员 / 模型聚合，支持 days 窗口', async () => {
  const zhao = member(`孙七-${Date.now()}`, '北京');
  const qian = member(`周八-${Date.now()}`, '河南分公司');
  const old = new Date(Date.now() - 10 * 86400000).toISOString();

  recordUsage(db, {
    actor_id: zhao.actor_id, model_id: 'mdl_ds', model: 'deepseek-chat',
    ip: '10.3.0.11', prompt_tokens: 100, completion_tokens: 50, latency_ms: 1200,
  });
  recordUsage(db, {
    actor_id: zhao.actor_id, model_id: 'mdl_ds', model: 'deepseek-chat',
    ip: '10.3.0.11', prompt_tokens: 20, completion_tokens: 10, latency_ms: 800,
  });
  recordUsage(db, {
    actor_id: qian.actor_id, model_id: 'mdl_ds', model: 'deepseek-chat',
    ip: '10.2.0.1', prompt_tokens: 7, completion_tokens: 3, latency_ms: 400,
  });
  // 10 天前的历史调用：只应出现在不带 days 的统计里。
  recordUsage(db, {
    actor_id: zhao.actor_id, model_id: 'mdl_old', model: '旧模型',
    ip: '10.3.0.11', prompt_tokens: 1, completion_tokens: 1, created_at: old,
  });

  const all = summarizeUsage(db);
  assert.equal(all.totals.calls, 4);
  assert.equal(all.totals.prompt_tokens, 128);
  assert.equal(all.totals.completion_tokens, 64);
  assert.equal(all.totals.tokens, 192);
  assert.equal(all.totals.actors, 2);
  assert.equal(all.by_model.find((one) => one.model === 'deepseek-chat').calls, 3);
  assert.equal(all.by_model.find((one) => one.model === '旧模型').calls, 1);

  const zhaoRow = all.by_actor.find((one) => one.actor_id === zhao.actor_id);
  assert.equal(zhaoRow.calls, 3);
  assert.equal(zhaoRow.tokens, 182);
  assert.equal(zhaoRow.org, '北京');
  assert.ok(zhaoRow.last_used_at, '要有最近调用时间');
  assert.match(zhaoRow.ips, /10\.3\.0\.11/);

  // 按成员过滤。
  const onlyQian = summarizeUsage(db, { actor_id: qian.actor_id });
  assert.equal(onlyQian.totals.calls, 1);
  assert.equal(onlyQian.by_actor.length, 1);
  assert.equal(onlyQian.actor_id, qian.actor_id);

  // days=1 只看最近一天：旧记录被排除。
  const recent = summarizeUsage(db, { days: 1 });
  assert.equal(recent.days, 1);
  assert.equal(recent.totals.calls, 3);
  assert.equal(recent.by_model.some((one) => one.model === '旧模型'), false);
});

test('HTTP：登记 / 列表 / 删除 / 统计 / 来源核对', async () => {
  // 引导期（还没有签发过任何凭据）放行管理动作。
  const target = member(`吴九-${Date.now()}`, '湖南分公司');

  const created = await postJson('/actor-ips', { actor_id: target.actor_id, ip: '10.7.7.7', label: '测试工位' });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.ip.ip, '10.7.7.7');
  assert.equal(createdBody.ip.display_name, target.display_name);

  const repeated = await postJson('/actor-ips', { actor_id: target.actor_id, ip: '10.7.7.7' });
  assert.equal(repeated.status, 200, '重复登记幂等，返回 200');

  const listRes = await api(`/actor-ips?actor_id=${encodeURIComponent(target.actor_id)}`);
  const list = await listRes.json();
  assert.equal(list.total, 1);
  assert.equal(list.items[0].ip, '10.7.7.7');

  const checkRes = await postJson('/llm/usage/check', { actor_id: target.actor_id, ip: '10.7.7.7' });
  const check = await checkRes.json();
  assert.equal(check.allowed, true);

  const blockedRes = await postJson('/llm/usage/check', { actor_id: target.actor_id, ip: '10.8.8.8' });
  const blocked = await blockedRes.json();
  assert.equal(blocked.allowed, false);

  const usageRes = await api(`/llm/usage?actor_id=${encodeURIComponent(target.actor_id)}&days=7`);
  const usage = await usageRes.json();
  assert.equal(usage.actor_id, target.actor_id);
  assert.equal(usage.by_actor.length, 0, '还没调用过时按成员聚合为空');

  const removedRes = await api(`/actor-ips/${createdBody.ip.ip_id}`, { method: 'DELETE' });
  assert.equal(removedRes.status, 200);
  const removed = await removedRes.json();
  assert.equal(removed.removed, true);
  const afterRemove = await (await api(`/actor-ips?actor_id=${encodeURIComponent(target.actor_id)}`)).json();
  assert.equal(afterRemove.total, 0);
});

test('HTTP：签发凭据后管理动作仅管理员可执行', async () => {
  const normal = member(`普通成员-${Date.now()}`, '北京');
  const normalToken = issueCredential(db, normal.actor_id, {}).token;
  const admin = createActor(db, { type: 'human', display_name: `管理员-${Date.now()}`, org: '北京', is_admin: true });
  const adminToken = issueCredential(db, admin.actor_id, {}).token;

  const denied = await postJson('/actor-ips', { actor_id: normal.actor_id, ip: '10.11.0.1' }, normalToken);
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, 'ADMIN_REQUIRED');

  const deniedUsage = await api('/llm/usage', { headers: { authorization: `Bearer ${normalToken}` } });
  assert.equal(deniedUsage.status, 403);

  const ok = await postJson('/actor-ips', { actor_id: normal.actor_id, ip: '10.11.0.1' }, adminToken);
  assert.equal(ok.status, 201);
  const body = await ok.json();
  assert.equal(body.ip.ip, '10.11.0.1');

  // 核对接口不做管理员限制：中转站代理匿名调用也能拿到结论。
  const check = await (await postJson('/llm/usage/check', { actor_id: normal.actor_id, ip: '10.11.0.1' })).json();
  assert.equal(check.allowed, true);
});