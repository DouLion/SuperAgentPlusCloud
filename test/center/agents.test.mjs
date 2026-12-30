// Center Agent 控制台测试（P3 §4）：跨项目/单项目/项目不存在/空数据、MPAC 未配置/失败降级/成功、stuck 上限。
// 运行：node --test test/center/agents.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  openStoreAsync,
  createProject,
  createRequirement,
  createTrunkItem,
  createTask,
  openTask,
} from '../../center/src/store.mjs';
import { createActor, issueCredential } from '../../center/src/db/actors.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import {
  AGENT_STUCK_LIMIT,
  MPAC_NOT_CONFIGURED_REASON,
  buildAgentOverview,
  mpacOverview,
} from '../../center/src/db/agents.mjs';
import { ROUTES as AGENT_ROUTES } from '../../center/src/http/routes/agents.mjs';
import { createServer } from '../../center/src/server.mjs';

let seq = 0;

/** 每个测试用独立临时库，保证计数确定、互不干扰。 */
async function withDb(fn) {
  const file = path.join(
    os.tmpdir(),
    `sap-agents-test-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.db`,
  );
  const db = await openStoreAsync(file);
  try {
    await fn(db);
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
}

function iso(ms) {
  return new Date(ms).toISOString();
}

function seedProject(db, name) {
  seq += 1;
  return createProject(db, { name: name ?? `Agent 项目-${seq}` });
}

/** 建需求 + 主干条目 + 已开放任务。 */
function seedOpenTask(db, projectId, extra = {}) {
  seq += 1;
  const requirement = createRequirement(db, {
    project_id: projectId,
    raw_text: `需求-${seq}`,
    author: 'alice',
  });
  const item = createTrunkItem(db, {
    project_id: projectId,
    kind: 'scope',
    statement: `条目-${seq}`,
  });
  const task = createTask(db, {
    project_id: projectId,
    requirement_id: requirement.requirement_id,
    purpose: `任务-${seq}`,
    done_when: ['可检验'],
    serves_item_ids: [item.item_id],
    ...extra,
  });
  return openTask(db, task.task_id, { actor: 'alice' });
}

/**
 * 批量造 lease_expiring 卡住任务（直接写表，跳过事件/通知，用于上限测试）。
 */
function seedRawStuck(db, projectId, now, count) {
  const insertTask = db.prepare(`INSERT INTO tasks (
    task_id, project_id, serves_item_ids, done_when, acceptance_evidence, blocked_by,
    allowed_paths, status, concern, purpose, created_at
  ) VALUES (?, ?, '[]', '[]', '[]', '[]', '[]', 'claimed', 'other', ?, ?)`);
  const insertClaim = db.prepare(`INSERT INTO claims (
    claim_id, task_id, worker_id, actor_id, role, claimed_at, heartbeat_at,
    lease_expires_at, fencing_token, attempt_no, status, created_at
  ) VALUES (?, ?, 'agent-raw', 'agent-raw', 'owner', ?, ?, ?, 1, 1, 'active', ?)`);
  for (let i = 0; i < count; i += 1) {
    insertTask.run(`task_raw_${i}`, projectId, `原始任务-${i}`, iso(now));
    insertClaim.run(
      `clm_raw_${i}`, `task_raw_${i}`,
      iso(now - 4 * 3600_000), iso(now - (3.2 * 3600 + 120) * 1000), iso(now + 2 * 60_000), iso(now),
    );
  }
}

/** 造一个 lease_expiring 卡住任务：租约 2 分钟后到期，最后心跳在 3.2 小时前。 */
function seedStuckExpiring(db, projectId, now) {
  const task = seedOpenTask(db, projectId);
  const claim = claimTask(db, task.task_id, `agent-${task.task_id.slice(-6)}`, { role: 'owner' }).claim;
  db.prepare(`UPDATE claims SET heartbeat_at = ?, lease_expires_at = ?, claimed_at = ?
    WHERE claim_id = ?`).run(
    iso(now - (3.2 * 3600 + 120) * 1000),
    iso(now + 2 * 60_000),
    iso(now - 4 * 3600_000),
    claim.claim_id,
  );
  return task;
}

test('Agent Overview：空数据返回完整结构（跨项目）', async () => withDb(async (db) => {
  const now = Date.now();
  const view = await buildAgentOverview(db, { project_id: 'all' }, { now, env: {} });

  assert.equal(view.generated_at, iso(now));
  assert.equal(view.scope, 'all');
  assert.equal(view.project_id, null);
  assert.deepEqual(view.actors, []);
  assert.deepEqual(view.stuck, []);
  assert.deepEqual(view.stats, {
    actors: 0,
    online: 0,
    stuck: 0,
    open_tasks: 0,
    submitted_tasks: 0,
  });
  assert.deepEqual(view.mpac, { configured: false, reason: MPAC_NOT_CONFIGURED_REASON });
}));

test('Agent Overview：跨项目聚合主体/卡住/统计，且不写 events', async () => withDb(async (db) => {
  const now = Date.now();
  const projectA = seedProject(db, 'Agent 项目A');
  const projectB = seedProject(db, 'Agent 项目B');

  const stuckA = seedStuckExpiring(db, projectA.project_id, now);
  const stuckB = seedStuckExpiring(db, projectB.project_id, now);

  // 健康任务：租约充裕、刚心跳 → 不算卡住
  const healthy = seedOpenTask(db, projectA.project_id);
  claimTask(db, healthy.task_id, 'agent-healthy', { role: 'owner' });
  db.prepare('UPDATE claims SET heartbeat_at = ?, lease_expires_at = ? WHERE task_id = ?')
    .run(iso(now - 60_000), iso(now + 25 * 60_000), healthy.task_id);

  // 未认领的 open 任务
  seedOpenTask(db, projectA.project_id);

  const online = createActor(db, { type: 'human', display_name: '在线人' });
  issueCredential(db, online.actor_id, { label: 'test' });
  db.prepare('UPDATE actor_credentials SET last_used_at = ? WHERE actor_id = ?')
    .run(iso(now), online.actor_id);

  const idle = createActor(db, {
    type: 'agent',
    display_name: '闲置 Agent',
    on_behalf_of: online.actor_id,
  });
  const disabled = createActor(db, { type: 'service', display_name: '停用服务' });
  db.prepare("UPDATE actors SET status = 'disabled' WHERE actor_id = ?").run(disabled.actor_id);

  const eventsBefore = Number(db.prepare('SELECT COUNT(*) AS n FROM events').get().n);

  const view = await buildAgentOverview(db, {}, { now, env: {} });

  const eventsAfter = Number(db.prepare('SELECT COUNT(*) AS n FROM events').get().n);
  assert.equal(eventsAfter, eventsBefore, '只读聚合不应写 events');

  assert.equal(view.scope, 'all');
  assert.equal(view.project_id, null);

  const byId = Object.fromEntries(view.actors.map((actor) => [actor.actor_id, actor]));
  assert.equal(byId[online.actor_id].is_online, true);
  assert.equal(byId[online.actor_id].last_seen, iso(now));
  assert.equal(byId[online.actor_id].type, 'human');
  assert.equal(byId[idle.actor_id].is_online, false);
  assert.equal(byId[idle.actor_id].last_seen, null);
  assert.equal(byId[disabled.actor_id], undefined, 'disabled 主体不出现');
  assert.equal(view.stats.actors, 2);
  assert.equal(view.stats.online, 1);

  const stuckIds = view.stuck.map((item) => item.task_id).sort();
  assert.deepEqual(stuckIds, [stuckA.task_id, stuckB.task_id].sort());
  assert.ok(!stuckIds.includes(healthy.task_id), '健康任务不误报');

  const itemA = view.stuck.find((item) => item.task_id === stuckA.task_id);
  assert.equal(itemA.project_id, projectA.project_id);
  assert.equal(itemA.status, 'claimed');
  assert.equal(itemA.reason, 'lease_expiring');
  assert.equal(itemA.age_hours, 3.2);
  assert.equal(typeof itemA.purpose, 'string');

  assert.equal(view.stats.stuck, 2);
  assert.equal(view.stats.open_tasks, 1);
  assert.equal(view.stats.submitted_tasks, 0);
}));

test('Agent Overview：单项目作用域只统计该项目', async () => withDb(async (db) => {
  const now = Date.now();
  const a = seedProject(db, '作用域A');
  const b = seedProject(db, '作用域B');

  const stuckA = seedStuckExpiring(db, a.project_id, now);
  seedStuckExpiring(db, b.project_id, now);

  seedOpenTask(db, a.project_id);
  seedOpenTask(db, b.project_id);

  const submittedA = seedOpenTask(db, a.project_id);
  claimTask(db, submittedA.task_id, 'agent-sub', { role: 'owner' });
  db.prepare("UPDATE tasks SET status = 'submitted' WHERE task_id = ?").run(submittedA.task_id);

  const view = await buildAgentOverview(db, { project_id: a.project_id }, { now, env: {} });

  assert.equal(view.scope, 'project');
  assert.equal(view.project_id, a.project_id);
  assert.deepEqual(view.stuck.map((item) => item.task_id), [stuckA.task_id]);
  assert.ok(view.stuck.every((item) => item.project_id === a.project_id));
  assert.equal(view.stats.stuck, 1);
  assert.equal(view.stats.open_tasks, 1);
  assert.equal(view.stats.submitted_tasks, 1);
}));

test('Agent Overview：项目不存在返回 PROJECT_NOT_FOUND(404)', async () => withDb(async (db) => {
  await assert.rejects(
    () => buildAgentOverview(db, { project_id: 'prj_missing' }, { env: {} }),
    (err) => err.code === 'PROJECT_NOT_FOUND' && err.status === 404,
  );
}));

test('Agent Overview 路由：all / 单项目 / 项目不存在 / MPAC 未配置', async () => withDb(async (db) => {
  const saved = process.env.MPAC_SIDECAR_URL;
  delete process.env.MPAC_SIDECAR_URL;

  const project = seedProject(db, '路由项目');
  seedStuckExpiring(db, project.project_id, Date.now());

  const server = createServer(db, { routes: AGENT_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const all = await fetch(`${base}/agents/overview?project_id=all`).then(async (res) => ({
      status: res.status,
      body: await res.json(),
    }));
    assert.equal(all.status, 200);
    assert.equal(all.body.scope, 'all');
    assert.equal(all.body.stuck.length, 1);
    assert.deepEqual(all.body.mpac, { configured: false, reason: MPAC_NOT_CONFIGURED_REASON });

    // 缺省 project_id 等价于 all
    const bare = await fetch(`${base}/agents/overview`).then((res) => res.json());
    assert.equal(bare.scope, 'all');

    const single = await fetch(`${base}/agents/overview?project_id=${project.project_id}`)
      .then((res) => res.json());
    assert.equal(single.scope, 'project');
    assert.equal(single.project_id, project.project_id);
    assert.equal(single.stuck.length, 1);

    const missing = await fetch(`${base}/agents/overview?project_id=prj_nope`);
    assert.equal(missing.status, 404);
    const missingBody = await missing.json();
    assert.equal(missingBody.code, 'PROJECT_NOT_FOUND');
  } finally {
    server.close();
    if (saved === undefined) delete process.env.MPAC_SIDECAR_URL;
    else process.env.MPAC_SIDECAR_URL = saved;
  }
}));

test('MPAC 摘要：未设置 MPAC_SIDECAR_URL 返回 configured:false', async () => {
  assert.deepEqual(await mpacOverview({ env: {} }), {
    configured: false,
    reason: MPAC_NOT_CONFIGURED_REASON,
  });
  assert.deepEqual(await mpacOverview({ env: { MPAC_SIDECAR_URL: '   ' } }), {
    configured: false,
    reason: MPAC_NOT_CONFIGURED_REASON,
  });
});

test('MPAC 摘要：WebSocket SESSION_SUMMARY 成功返回参与者/冲突数', async () => {
  const sent = [];
  class FakeSocket {
    constructor(url) {
      this.url = url;
      this.listeners = new Map();
      queueMicrotask(() => {
        this.emit('open');
        this.emit('message', {
          data: JSON.stringify({
            type: 'SESSION_SUMMARY',
            session_id: 'ses_1',
            participants: [{ id: 'a' }, { id: 'b' }],
            conflicts: 1,
          }),
        });
      });
    }

    addEventListener(type, handler) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(handler);
    }

    emit(type, event) {
      for (const handler of this.listeners.get(type) ?? []) handler(event);
    }

    send(data) {
      sent.push(String(data));
    }

    close() {
      this.emit('close');
    }
  }

  const mpac = await mpacOverview({
    url: 'ws://127.0.0.1:38089/sidecar',
    WebSocket: FakeSocket,
    timeoutMs: 500,
  });

  assert.deepEqual(mpac, {
    configured: true,
    available: true,
    participants: 2,
    conflicts: 1,
    session_id: 'ses_1',
  });
  assert.equal(sent.length, 1);
  assert.match(sent[0], /SESSION_SUMMARY/);
});

test('MPAC 摘要：连接失败 / 无响应超时都降级为 available:false', async () => {
  class SilentSocket {
    constructor() {
      this.listeners = new Map();
    }

    addEventListener(type, handler) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(handler);
    }

    emit(type, event) {
      for (const handler of this.listeners.get(type) ?? []) handler(event);
    }

    send() {}

    close() {
      this.emit('close');
    }
  }

  class ErrorSocket extends SilentSocket {
    constructor(url) {
      super();
      queueMicrotask(() => this.emit('error', { message: 'connect ECONNREFUSED' }));
      this.url = url;
    }
  }

  const timeout = await mpacOverview({
    url: 'ws://127.0.0.1:38089/sidecar',
    WebSocket: SilentSocket,
    timeoutMs: 60,
  });
  assert.equal(timeout.configured, true);
  assert.equal(timeout.available, false);
  assert.equal(timeout.code, 'MPAC_UNAVAILABLE');
  assert.equal(timeout.error, 'MPAC 摘要不可用');

  const refused = await mpacOverview({
    url: 'ws://127.0.0.1:38089/sidecar',
    WebSocket: ErrorSocket,
    timeoutMs: 500,
  });
  assert.equal(refused.configured, true);
  assert.equal(refused.available, false);
  assert.equal(refused.code, 'MPAC_UNAVAILABLE');
  assert.equal(refused.error, 'MPAC 摘要不可用');
});

test('Agent Overview：MPAC 已配置但连接失败时降级（真实 WebSocket）', async () => {
  // 找一个确认关闭的本地端口，保证连接被拒绝。
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const deadPort = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));

  const saved = process.env.MPAC_SIDECAR_URL;
  process.env.MPAC_SIDECAR_URL = `ws://127.0.0.1:${deadPort}`;
  try {
    const mpac = await mpacOverview({});
    assert.equal(mpac.configured, true);
    assert.equal(mpac.available, false);
    assert.equal(typeof mpac.error, 'string');
    assert.ok(mpac.error.length > 0);
  } finally {
    if (saved === undefined) delete process.env.MPAC_SIDECAR_URL;
    else process.env.MPAC_SIDECAR_URL = saved;
  }
});

test('Agent Overview：stuck 列表最多 50 条，stats.stuck 为总数', async () => withDb(async (db) => {
  const now = Date.now();
  const project = seedProject(db, '上限项目');
  const total = AGENT_STUCK_LIMIT + 5;
  seedRawStuck(db, project.project_id, now, total);

  const view = await buildAgentOverview(db, {}, { env: {} });
  assert.equal(view.stuck.length, AGENT_STUCK_LIMIT);
  assert.equal(view.stats.stuck, total);
  assert.ok(view.stuck.every((item) => item.reason === 'lease_expiring'));
}));
