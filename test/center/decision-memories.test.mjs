// L3 项目决策记忆（/decision-memories）测试。
//
// 覆盖：写入必填校验、去重、按 scope / status 过滤、关键词检索命中四类字段、
// 更新与替代（superseded + superseded_by）、事件留痕、过期标记、
// 以及「从 trunk_items 迁入只复制不删除」的幂等性。
//
// 另有一条回归断言：需求级 decisions 表不受影响（两套决定并存，互不干扰）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createProject, openStoreAsync } from '../../center/src/store.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createRequirement, createDecision } from '../../center/src/db/requirements.mjs';
import { listEvents } from '../../center/src/db/events.mjs';
import {
  createDecisionMemory,
  getDecisionMemory,
  importArchitectureDecisions,
  listDecisionMemories,
  listStaleDecisionMemories,
  searchDecisionMemories,
  updateDecisionMemory,
  verifyDecisionMemory,
} from '../../center/src/db/decision-memories.mjs';
import { createServer } from '../../center/src/server.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-decision-memories-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let project;

async function get(urlPath) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`);
  return { status: res.status, body: await res.json() };
}

async function post(urlPath, payload) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

async function patch(urlPath, payload) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '决策记忆测试项目' });

  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  db.close();
  await fs.rm(dbPath, { force: true }).catch(() => {});
});

test('决策记忆：缺 decision / rationale 返回 400', async () => {
  const { status, body } = await post('/decision-memories', {
    project_id: project.project_id,
    title: '只给标题',
  });
  assert.equal(status, 400);
  assert.equal(body.code, 'DECISION_FIELD_REQUIRED');

  const missingRationale = await post('/decision-memories', {
    project_id: project.project_id,
    title: '缺理由',
    decision: '就这么定',
  });
  assert.equal(missingRationale.status, 400);
  assert.equal(missingRationale.body.code, 'DECISION_FIELD_REQUIRED');
});

test('决策记忆：项目不存在返回 404', async () => {
  const { status, body } = await post('/decision-memories', {
    project_id: 'prj_not_exist',
    title: '孤儿决策',
    decision: '不该写进去',
    rationale: '没有这个项目',
  });
  assert.equal(status, 404);
  assert.equal(body.code, 'PROJECT_NOT_FOUND');
});

test('决策记忆：建 / 查 / 列出都通，字段原样回来', async () => {
  const created = await post('/decision-memories', {
    project_id: project.project_id,
    title: 'Web 前端固定 Vue 3 + Vite',
    decision: '前端只用 Vue 3 + Vite，不引 UI 框架。',
    rationale: '团队 20 人，维护一套组件库的成本高于收益；适用边界是管理后台类页面。',
    rejected: ['Element Plus：体积大且样式难改', '自研组件库：人力不够'],
    evidence: ['docs/00_平台能力模型.md', 'commit 6483d82'],
    scope: 'project',
    created_by: 'test',
  });
  assert.equal(created.status, 201);
  assert.match(created.body.decision_id, /^dmem_/);
  assert.equal(created.body.status, 'active');
  assert.equal(created.body.scope, 'project');
  assert.deepEqual(created.body.rejected, ['Element Plus：体积大且样式难改', '自研组件库：人力不够']);
  assert.deepEqual(created.body.evidence, ['docs/00_平台能力模型.md', 'commit 6483d82']);
  assert.equal(created.body.is_stale, false);

  const fetched = await get(`/decision-memories/${created.body.decision_id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.title, 'Web 前端固定 Vue 3 + Vite');

  const listed = await get(`/decision-memories?project_id=${project.project_id}`);
  assert.equal(listed.status, 200);
  assert.ok(listed.body.items.some((one) => one.decision_id === created.body.decision_id));

  const events = listEvents(db, {
    project_id: project.project_id,
    object_type: 'decision_memory',
  }).filter((event) => event.object_id === created.body.decision_id);
  assert.deepEqual(events.map((event) => event.event_type), ['decision_memory.created']);
  assert.equal(events[0].actor, 'test');
});

test('决策记忆：同项目同标题重复写入给 duplicate_of，不建第二条', async () => {
  const payload = {
    project_id: project.project_id,
    title: '  Web 前端固定 Vue 3 + Vite  ',
    decision: '换一种写法。',
    rationale: '理由不同但标题一样。',
  };
  const again = await post('/decision-memories', payload);
  assert.equal(again.status, 201);
  assert.ok(again.body.duplicate_of, '必须回重复提示而不是新建');
  assert.ok(again.body.duplicate_note.includes('sap_update_decision'));

  const listed = listDecisionMemories(db, { project_id: project.project_id });
  const sameTitle = listed.filter((one) => one.title === 'Web 前端固定 Vue 3 + Vite');
  assert.equal(sameTitle.length, 1);

  const forced = await post('/decision-memories', { ...payload, allow_duplicate: true });
  assert.equal(forced.status, 201);
  assert.equal(forced.body.duplicate_of, undefined);
});

test('决策记忆：检索命中标题 / 决定 / 理由 / 被否方案 / 证据', async () => {
  createDecisionMemory(db, {
    project_id: project.project_id,
    title: 'Center 单进程同时吃 HTTP 与 HTTPS',
    decision: '一个端口 8787 按首字节分流，不再单开 HTTPS 端口。',
    rationale: '少一个端口就少一份防火墙与安全组配置；边界是证书缺失时自动降级纯 HTTP。',
    rejected: ['双端口：运维要记两套地址'],
    evidence: ['center/src/http/connection-server.mjs'],
    created_by: 'test',
  });

  const cases = [
    ['Center 单进程', '标题'],
    ['按首字节分流', '决定'],
    ['防火墙', '理由'],
    ['双端口', '被否方案'],
    ['connection-server.mjs', '证据'],
  ];
  for (const [q, label] of cases) {
    const hits = searchDecisionMemories(db, { q, project_id: project.project_id });
    assert.ok(hits.length >= 1, `检索「${q}」应当命中（${label}）`);
  }

  const missed = searchDecisionMemories(db, { q: '完全不存在的关键词zzz', project_id: project.project_id });
  assert.equal(missed.length, 0);
});

test('决策记忆：检索会累加 recall_count，命中多的排前面', async () => {
  searchDecisionMemories(db, { q: '按首字节分流', project_id: project.project_id });
  searchDecisionMemories(db, { q: '按首字节分流', project_id: project.project_id });
  const hits = searchDecisionMemories(db, { q: '按首字节分流', project_id: project.project_id });
  assert.ok(hits[0].recall_count >= 2);
  assert.equal(hits[0].title, 'Center 单进程同时吃 HTTP 与 HTTPS');
});

test('决策记忆：更新理由 / 证据 / 状态，替代写 superseded_by 并留事件', async () => {
  const oldOne = createDecisionMemory(db, {
    project_id: project.project_id,
    title: '旧方案：前端用 Webpack',
    decision: '构建工具用 Webpack。',
    rationale: '当时团队熟悉 Webpack。',
    created_by: 'test',
  });
  const newOne = createDecisionMemory(db, {
    project_id: project.project_id,
    title: '新方案：前端用 Vite',
    decision: '构建工具换成 Vite。',
    rationale: '冷启动从 40s 降到 2s。',
    created_by: 'test',
  });

  const patched = await patch(`/decision-memories/${oldOne.decision_id}`, {
    status: 'superseded',
    superseded_by: newOne.decision_id,
    evidence: ['docs/迁移记录.md'],
    actor: 'test',
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.status, 'superseded');
  assert.equal(patched.body.superseded_by, newOne.decision_id);
  assert.deepEqual(patched.body.evidence, ['docs/迁移记录.md']);

  const events = listEvents(db, {
    project_id: project.project_id,
    object_type: 'decision_memory',
  }).filter((event) => event.object_id === oldOne.decision_id);
  assert.deepEqual(events.map((event) => event.event_type), [
    'decision_memory.superseded',
    'decision_memory.created',
  ]);

  // 默认列表只回 active，被替代的不该混进当前上下文
  const active = listDecisionMemories(db, { project_id: project.project_id });
  assert.equal(active.some((one) => one.decision_id === oldOne.decision_id), false);

  // 显式要历史才回
  const withHistory = listDecisionMemories(db, {
    project_id: project.project_id,
    include_superseded: true,
  });
  assert.equal(withHistory.some((one) => one.decision_id === oldOne.decision_id), true);
});

test('决策记忆：改名撞到已有标题返回 409', async () => {
  const other = createDecisionMemory(db, {
    project_id: project.project_id,
    title: '存储：JSON 字段统一存 TEXT',
    decision: '数组与对象字段都存 TEXT，写入 encodeJson、读出 decodeJson。',
    rationale: '三库方言差异大，TEXT 最稳。',
    created_by: 'test',
  });
  const target = createDecisionMemory(db, {
    project_id: project.project_id,
    title: '存储：时间统一 ISO 8601',
    decision: '时间字段一律存 ISO 8601 字符串。',
    rationale: '避免时区与时间戳歧义。',
    created_by: 'test',
  });
  assert.throws(
    () => updateDecisionMemory(db, target.decision_id, { title: other.title }),
    (error) => error.code === 'DECISION_TITLE_CONFLICT' && error.status === 409,
  );
});

test('决策记忆：scope 过滤与 platform 共享可见', async () => {
  createDecisionMemory(db, {
    project_id: project.project_id,
    title: '平台侧：记忆分层固定 9 层',
    decision: '层数与顺序由 memory-layers.json 驱动。',
    rationale: '层数变化不应散落在代码里。',
    scope: 'platform',
    created_by: 'test',
  });

  const platformOnly = listDecisionMemories(db, {
    project_id: project.project_id,
    scope: 'platform',
  });
  assert.ok(platformOnly.every((one) => one.scope === 'platform'));

  const otherProject = createProject(db, { name: '另一个项目' });
  const seenFromOther = listDecisionMemories(db, { project_id: otherProject.project_id });
  assert.ok(
    seenFromOther.some((one) => one.title === '平台侧：记忆分层固定 9 层'),
    'platform 级决策应跨项目可见',
  );
});

test('决策记忆：确认有效刷新计时，过期标记可列出', async () => {
  const old = createDecisionMemory(db, {
    project_id: project.project_id,
    title: '过期候选：本地存 SQLite',
    decision: '单机部署用 SQLite 文件。',
    rationale: '免运维。',
    created_by: 'test',
  });
  // 把最后确认时间挪到 200 天前，造一条 stale
  db.prepare(
    'UPDATE decision_memories SET last_verified_at = ? WHERE decision_id = ?',
  ).run(new Date(Date.now() - 200 * 86400000).toISOString(), old.decision_id);

  const stale = listStaleDecisionMemories(db, { project_id: project.project_id });
  assert.ok(stale.some((one) => one.decision_id === old.decision_id));

  const verified = verifyDecisionMemory(db, old.decision_id, 'test');
  assert.equal(verified.is_stale, false);
  assert.equal(verified.age_days, 0);

  const afterVerify = listStaleDecisionMemories(db, { project_id: project.project_id });
  assert.equal(afterVerify.some((one) => one.decision_id === old.decision_id), false);

  const events = listEvents(db, {
    project_id: project.project_id,
    object_type: 'decision_memory',
  }).filter((event) => event.object_id === old.decision_id);
  assert.equal(events[0].event_type, 'decision_memory.verified');
});

test('决策记忆：从 trunk_items 迁入只复制不删除，重复调用幂等', async () => {
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'architecture_decision',
    statement: 'Center 与 Client 之间只走 HTTP + JSON',
    rationale: '避免客户端直连数据库带来的鉴权与方言问题。',
    scope: 'project',
    status: 'active',
    source_refs: ['docs/00_平台能力模型.md'],
    created_by: 'test',
  });

  const first = importArchitectureDecisions(db, { project_id: project.project_id, actor: 'test' });
  const imported = first.imported.find((one) => one.item_id === item.item_id);
  assert.ok(imported, '必须迁出这条');
  assert.equal(getDecisionMemory(db, imported.decision_id).rationale, '避免客户端直连数据库带来的鉴权与方言问题。');

  // trunk_items 里的原文还在，没被删
  const stillThere = db
    .prepare("SELECT * FROM trunk_items WHERE item_id = ? AND kind = 'architecture_decision'")
    .get(item.item_id);
  assert.ok(stillThere, '迁移不得删除 trunk_items 原文');

  // 再跑一次：跳过已导入的，不产生重复
  const second = importArchitectureDecisions(db, { project_id: project.project_id, actor: 'test' });
  assert.equal(second.imported.length, 0);
  assert.ok(second.skipped.some((one) => one.item_id === item.item_id && one.reason === '已导入'));

  const events = listEvents(db, {
    project_id: project.project_id,
    object_type: 'decision_memory',
  }).filter((event) => event.object_id === imported.decision_id);
  assert.deepEqual(events.map((event) => event.event_type), ['decision_memory.imported']);
});

test('回归：需求级 decisions 表不受影响', async () => {
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '加一个决策记忆页面',
    author: 'test',
  });
  const decided = createDecision(db, {
    requirement_id: requirement.requirement_id,
    conclusion: 'accepted',
    final_level: 'L1',
    reason: 'L3 决策确实没有 MCP 入口。',
    confirmed_by: 'test',
  });
  assert.equal(decided.conclusion, 'accepted');

  const rows = db
    .prepare('SELECT * FROM decisions WHERE requirement_id = ?')
    .all(requirement.requirement_id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].requirement_id, requirement.requirement_id);

  // 两套决定各自独立：需求级那条不出现在决策记忆里
  const memories = listDecisionMemories(db, { project_id: project.project_id, include_superseded: true });
  assert.equal(
    memories.some((one) => one.title.includes('加一个决策记忆页面')),
    false,
  );
});
