// L4 领域知识（/domain-knowledge-objects）测试。
//
// 覆盖：写入必填校验、范围/类型校验、列表与关键词检索、按范围权重排序、
// 更新与替代（superseded + superseded_by）、事件留痕、过时清单，
// 以及「不污染 L5 trunk_items」的隔离断言。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createProject, openStoreAsync } from '../../center/src/store.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { listEvents } from '../../center/src/db/events.mjs';
import {
  createDomainKnowledge,
  getDomainKnowledge,
  listDomainKnowledge,
  listStaleDomainKnowledge,
  searchDomainKnowledge,
  updateDomainKnowledge,
} from '../../center/src/db/domain-knowledge.mjs';
import { createServer } from '../../center/src/server.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-domain-knowledge-${process.pid}-${Date.now()}.db`);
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
  project = createProject(db, { name: '领域知识测试项目' });

  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  db.close();
  await fs.rm(dbPath, { force: true }).catch(() => {});
});

test('领域知识：缺 topic / statement 返回 400', async () => {
  const missingTopic = await post('/domain-knowledge-objects', {
    project_id: project.project_id,
    statement: 'SL323-2011 分 6 大类 77 张表',
  });
  assert.equal(missingTopic.status, 400);
  assert.equal(missingTopic.body.code, 'DOMAIN_KNOWLEDGE_FIELD_REQUIRED');

  const missingStatement = await post('/domain-knowledge-objects', {
    project_id: project.project_id,
    topic: '雨水情库',
  });
  assert.equal(missingStatement.status, 400);
  assert.equal(missingStatement.body.code, 'DOMAIN_KNOWLEDGE_FIELD_REQUIRED');
});

test('领域知识：项目不存在返回 404，非法类型/范围返回 400', async () => {
  const noProject = await post('/domain-knowledge-objects', {
    project_id: 'prj_not_exist',
    topic: '雨水情库',
    statement: '内容',
  });
  assert.equal(noProject.status, 404);
  assert.equal(noProject.body.code, 'PROJECT_NOT_FOUND');

  const badKind = await post('/domain-knowledge-objects', {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '内容',
    kind: 'table',
  });
  assert.equal(badKind.status, 400);
  assert.equal(badKind.body.code, 'DOMAIN_KNOWLEDGE_KIND_INVALID');

  const badScope = await post('/domain-knowledge-objects', {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '内容',
    scope: 'platform',
  });
  assert.equal(badScope.status, 400);
  assert.equal(badScope.body.code, 'DOMAIN_KNOWLEDGE_SCOPE_INVALID');
});

test('领域知识：写入默认 active / industry，来源引用存成数组', async () => {
  const created = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: 'SL323-2011 雨水情库分 6 大类 77 张表',
    kind: 'standard',
    rationale: 'SL323-2011 正文',
    source_refs: ['SL323-2011'],
    created_by: 'act_tester',
  });
  assert.equal(created.status, 'active');
  assert.equal(created.scope, 'industry');
  assert.deepEqual(created.source_refs, ['SL323-2011']);
  assert.match(created.knowledge_id, /^dk_/);
  assert.equal(created.created_by, 'act_tester');

  const events = listEvents(db, { project_id: project.project_id });
  assert.ok(events.some((one) => one.event_type === 'domain_knowledge.created'));
});

test('领域知识：列表按范围权重排序（project 先），可按 kind / scope / topic 过滤', () => {
  createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '本项目按 SL323-2011 建库',
    kind: 'rule',
    scope: 'project',
  });
  createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '水文',
    statement: '流域汇流计算采用单位线法',
    kind: 'process',
    scope: 'industry',
  });

  const all = listDomainKnowledge(db, { project_id: project.project_id, limit: 50 });
  assert.equal(all.length, 3);
  assert.equal(all[0].scope, 'project', 'project 范围必须排在最前');

  const standards = listDomainKnowledge(db, {
    project_id: project.project_id,
    kind: 'standard',
    limit: 50,
  });
  assert.equal(standards.length, 1);
  assert.equal(standards[0].kind, 'standard');

  const byTopic = listDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '水文',
    limit: 50,
  });
  assert.equal(byTopic.length, 1);

  assert.throws(
    () => listDomainKnowledge(db, { project_id: project.project_id, kind: 'table' }),
    (err) => err.code === 'DOMAIN_KNOWLEDGE_KIND_INVALID',
  );
});

test('领域知识：关键词检索命中主题、内容与依据', () => {
  const byStatement = searchDomainKnowledge(db, { project_id: project.project_id, q: '77 张表' });
  assert.equal(byStatement.length, 1);
  assert.equal(byStatement[0].kind, 'standard');

  const byRationale = searchDomainKnowledge(db, { project_id: project.project_id, q: 'SL323-2011 正文' });
  assert.equal(byRationale.length, 1);

  const byTopic = searchDomainKnowledge(db, { project_id: project.project_id, q: '单位线' });
  assert.equal(byTopic.length, 1);

  assert.deepEqual(searchDomainKnowledge(db, { project_id: project.project_id, q: '不存在的词' }), []);
});

test('领域知识：更新补依据、改范围，替代时留 superseded 事件', () => {
  const created = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '雨水情库命名规范',
    kind: 'rule',
  });

  const updated = updateDomainKnowledge(db, created.knowledge_id, {
    rationale: 'SL323-2011 命名规范章节',
    scope: 'team',
    source_refs: ['SL323-2011 §4'],
    actor: 'act_tester',
  });
  assert.equal(updated.rationale, 'SL323-2011 命名规范章节');
  assert.equal(updated.scope, 'team');
  assert.deepEqual(updated.source_refs, ['SL323-2011 §4']);

  const successor = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '雨水情库命名规范（2026 修订）',
    kind: 'rule',
  });
  const superseded = updateDomainKnowledge(db, created.knowledge_id, {
    status: 'superseded',
    superseded_by: successor.knowledge_id,
  });
  assert.equal(superseded.status, 'superseded');
  assert.equal(superseded.superseded_by, successor.knowledge_id);

  const events = listEvents(db, { project_id: project.project_id });
  assert.ok(events.some((one) => one.event_type === 'domain_knowledge.updated'));
  assert.ok(events.some((one) => one.event_type === 'domain_knowledge.superseded'));

  // 默认列表只给 active，被替代的那条不再出现。
  const active = listDomainKnowledge(db, { project_id: project.project_id, limit: 50 });
  assert.equal(active.some((one) => one.knowledge_id === created.knowledge_id), false);
});

test('领域知识：改类型/状态非法值被拒，不存在的 ID 返回 404', () => {
  const created = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '硬约束样例',
    kind: 'constraint',
  });

  assert.throws(
    () => updateDomainKnowledge(db, created.knowledge_id, { kind: 'table' }),
    (err) => err.code === 'DOMAIN_KNOWLEDGE_KIND_INVALID',
  );
  assert.throws(
    () => updateDomainKnowledge(db, created.knowledge_id, { status: 'deleted' }),
    (err) => err.code === 'DOMAIN_KNOWLEDGE_STATUS_INVALID',
  );
  assert.throws(
    () => getDomainKnowledge(db, 'dk_not_exist'),
    (err) => err.code === 'DOMAIN_KNOWLEDGE_NOT_FOUND' && err.status === 404,
  );
});

test('领域知识：过时清单只含 active 且久未确认的', () => {
  const created = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: '很久没复核的行业标准',
    kind: 'standard',
    created_at: '2020-01-01T00:00:00.000Z',
  });
  // updated_at 由写入时间决定，这里直接改库模拟「很久以前确认过」。
  db.prepare('UPDATE domain_knowledge SET updated_at = ? WHERE knowledge_id = ?')
    .run('2020-01-01T00:00:00.000Z', created.knowledge_id);

  const stale = listStaleDomainKnowledge(db, { project_id: project.project_id });
  assert.ok(stale.some((one) => one.knowledge_id === created.knowledge_id));
});

test('领域知识：HTTP 建 / 查 / 改 三步走通', async () => {
  const created = await post('/domain-knowledge-objects', {
    project_id: project.project_id,
    topic: '调度',
    statement: '水库调度按设计洪水过程线控制',
    kind: 'rule',
    scope: 'project',
    rationale: '设计文件',
    source_refs: ['设计洪水报告'],
  });
  assert.equal(created.status, 201);
  const id = created.body.knowledge_id;

  const list = await get(`/domain-knowledge-objects?project_id=${project.project_id}&topic=调度`);
  assert.equal(list.status, 200);
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].knowledge_id, id);
  assert.equal(list.body.items[0].topic, '调度');

  const searched = await get(`/domain-knowledge-objects?project_id=${project.project_id}&q=设计洪水`);
  assert.equal(searched.status, 200);
  assert.equal(searched.body.items.length, 1);

  const updated = await patch(`/domain-knowledge-objects/${id}`, {
    rationale: '设计洪水报告第 3 章',
    status: 'superseded',
    superseded_by: 'dk_successor',
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.status, 'superseded');
  assert.equal(updated.body.superseded_by, 'dk_successor');

  const missing = await get('/domain-knowledge-objects?project_id=prj_not_exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'PROJECT_NOT_FOUND');
});

test('领域知识：不写进 trunk_items，L5 权威记录不受影响', () => {
  const before = db.prepare('SELECT COUNT(*) AS n FROM trunk_items').get().n;
  createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'business_rule',
    statement: '本项目按 SL323-2011 建库（L5）',
    scope: 'project',
  });
  createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '雨水情库',
    statement: 'SL323-2011 表结构（L4）',
    kind: 'standard',
    scope: 'industry',
  });
  const after = db.prepare('SELECT COUNT(*) AS n FROM trunk_items').get().n;
  assert.equal(after, before + 1, '领域知识不得写进 trunk_items');
});

// 可见性模型（dmem_ec91c2f9）：project_id 只是归属，scope 才决定谁能读到。
test('领域知识：行业知识归平台侧、跨项目只读；项目专有只在本项目', () => {
  const other = createProject(db, { name: '另一个项目' });

  // 不传 project_id 的行业知识 → 归平台侧系统项目，不跟着任何业务项目走。
  const industry = createDomainKnowledge(db, {
    topic: '洪水频率',
    statement: 'AEP 与重现期互为倒数：重现期 = 100 / 频率%',
    kind: 'standard',
    scope: 'industry',
  });
  assert.equal(industry.project_id, 'prj_platform', '行业知识应归平台侧系统项目');

  const team = createDomainKnowledge(db, {
    topic: '汇流',
    statement: '单位线法适用于中小流域',
    kind: 'process',
    scope: 'team',
  });
  assert.equal(team.project_id, 'prj_platform', '团队级知识同样归平台侧');

  const privateOne = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '调度',
    statement: '本项目调度规则（仅本项目可见）',
    kind: 'rule',
    scope: 'project',
  });
  assert.equal(privateOne.project_id, project.project_id);

  const inOrigin = listDomainKnowledge(db, { project_id: project.project_id, limit: 50 });
  assert.ok(inOrigin.some((one) => one.knowledge_id === privateOne.knowledge_id));

  // 另一个项目：行业/团队知识可见，项目专有不可见。
  const fromOther = listDomainKnowledge(db, { project_id: other.project_id, limit: 50 });
  assert.ok(fromOther.some((one) => one.knowledge_id === industry.knowledge_id), '行业知识必须跨项目可见');
  assert.ok(fromOther.some((one) => one.knowledge_id === team.knowledge_id), '团队知识必须跨项目可见');
  assert.equal(
    fromOther.some((one) => one.knowledge_id === privateOne.knowledge_id),
    false,
    '项目专有知识不得跨项目泄露',
  );

  // 关键词检索同一条可见性规则。
  const hits = searchDomainKnowledge(db, { project_id: other.project_id, q: '重现期' });
  assert.ok(hits.some((one) => one.knowledge_id === industry.knowledge_id));

  // scope=project 必须有归属项目。
  assert.throws(
    () => createDomainKnowledge(db, { topic: 'x', statement: 'y', scope: 'project' }),
    (err) => err.code === 'DOMAIN_KNOWLEDGE_FIELD_REQUIRED',
  );
});
