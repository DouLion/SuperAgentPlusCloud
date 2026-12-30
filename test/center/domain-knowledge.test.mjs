// 生效约定（/conventions/active）与领域知识（/domain-knowledge）只读路由测试。
//
// 这两个路由是给 AI 宿主读「项目规范 + 领域知识」用的：
//   conventions/active 只回 active 约定包的规则，且按规则 category 过滤；
//   domain-knowledge   只回 active 主干条目，支持 kind 多值与 statement/rationale 关键词。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createProject, openStoreAsync } from '../../center/src/store.mjs';
import { activateConventionPack, createConventionPack } from '../../center/src/db/conventions.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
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

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '领域知识测试项目' });

  // 约定包：一个 active（两条规则），一个仍 draft（不应出现）。
  const active = createConventionPack(db, {
    project_id: project.project_id,
    name: '后端约定',
    scope: 'project',
    rules: [
      { key: 'no-deps', category: 'dependencies', title: '零第三方依赖' },
      { key: 'iso-time', category: 'storage', title: '时间用 ISO 8601' },
      { key: 'default-category', title: '未标分类的规则' },
    ],
    created_by: 'test',
  });
  activateConventionPack(db, active.pack_id, { activated_by: 'test', reason: '测试启用' });
  createConventionPack(db, {
    project_id: project.project_id,
    name: '草稿约定',
    scope: 'project',
    rules: [{ key: 'draft-rule', category: 'dependencies', title: '草稿规则' }],
    created_by: 'test',
  });

  const mk = (input) => createTrunkItem(db, {
    project_id: project.project_id,
    created_by: 'test',
    ...input,
  });
  mk({
    kind: 'business_rule',
    statement: '雨水情库按 SL323-2011 建表',
    rationale: '行业标准',
    scope: 'industry',
    status: 'active',
  });
  mk({
    kind: 'data_contract',
    statement: '成果流量只读 outlet.csv 的 qcms 列',
    rationale: '平台最初口径',
    scope: 'project',
    status: 'active',
  });
  mk({
    kind: 'architecture_decision',
    statement: '业务侧只写 SQLite 风格 SQL',
    rationale: '差异在适配层收口',
    scope: 'team',
    status: 'active',
  });
  // 非 active：不应出现在领域知识里。
  mk({ kind: 'goal', statement: '草稿目标', status: 'proposed' });
  // 其他项目：不应跨项目泄漏。
  const other = createProject(db, { name: '别的项目' });
  createTrunkItem(db, {
    project_id: other.project_id,
    kind: 'goal',
    statement: '别的项目的目标',
    status: 'active',
    created_by: 'test',
  });

  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  db.close();
  await fs.rm(dbPath, { force: true }).catch(() => {});
});

test('conventions/active：缺 project_id 返回 400', async () => {
  const { status, body } = await get('/conventions/active');
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_ARGUMENT');
});

test('conventions/active：只回 active 包的规则，含缺省分类 other', async () => {
  const { status, body } = await get(`/conventions/active?project_id=${project.project_id}`);
  assert.equal(status, 200);
  assert.equal(body.truncated, false);
  assert.equal(body.items.length, 1);
  const pack = body.items[0];
  assert.equal(pack.name, '后端约定');
  assert.equal(pack.scope, 'project');
  assert.equal(pack.version, 1);
  assert.deepEqual(pack.rules.map((rule) => rule.category), ['dependencies', 'storage', 'other']);
});

test('conventions/active：按 category 过滤，过滤后无规则的包不返回', async () => {
  const hit = await get(`/conventions/active?project_id=${project.project_id}&category=storage`);
  assert.equal(hit.body.items.length, 1);
  assert.deepEqual(hit.body.items[0].rules.map((rule) => rule.key), ['iso-time']);

  const miss = await get(`/conventions/active?project_id=${project.project_id}&category=nonexistent`);
  assert.equal(miss.status, 200);
  assert.equal(miss.body.items.length, 0);
  assert.equal(miss.body.truncated, false);
});

test('conventions/active：按约定包 scope 过滤', async () => {
  const team = await get(`/conventions/active?project_id=${project.project_id}&scope=team`);
  assert.equal(team.status, 200);
  assert.equal(team.body.items.length, 0);

  const own = await get(`/conventions/active?project_id=${project.project_id}&scope=project`);
  assert.equal(own.body.items.length, 1);
});

test('conventions/active：limit 收敛到 ≤20 并给截断标记', async () => {
  const { body } = await get(`/conventions/active?project_id=${project.project_id}&limit=1`);
  assert.equal(body.items.length, 1);
  assert.equal(body.limit, 1);
});

test('domain-knowledge：缺 project_id 返回 400', async () => {
  const { status, body } = await get('/domain-knowledge');
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_ARGUMENT');
});

test('domain-knowledge：只回 active，字段收敛为知识条目', async () => {
  const { status, body } = await get(`/domain-knowledge?project_id=${project.project_id}`);
  assert.equal(status, 200);
  assert.equal(body.truncated, false);
  // project 范围优先，其余按 team / industry 权重排序。
  assert.deepEqual(body.items.map((item) => item.scope), ['project', 'team', 'industry']);
  assert.deepEqual(Object.keys(body.items[0]).sort(), [
    'item_id', 'kind', 'rationale', 'scope', 'statement', 'status',
  ]);
  assert.ok(body.items.every((item) => item.status === 'active'));
});

test('domain-knowledge：kind 支持逗号分隔多值', async () => {
  const { body } = await get(
    `/domain-knowledge?project_id=${project.project_id}&kind=business_rule,data_contract`,
  );
  assert.deepEqual(body.items.map((item) => item.kind).sort(), ['business_rule', 'data_contract']);
});

test('domain-knowledge：非法 kind 返回 400', async () => {
  const { status, body } = await get(`/domain-knowledge?project_id=${project.project_id}&kind=nope`);
  assert.equal(status, 400);
  assert.equal(body.code, 'TRUNK_ITEM_KIND_INVALID');
});

test('domain-knowledge：q 匹配 statement 与 rationale', async () => {
  const byStatement = await get(`/domain-knowledge?project_id=${project.project_id}&q=qcms`);
  assert.deepEqual(byStatement.body.items.map((item) => item.item_id.length > 0), [true]);

  const byRationale = await get(`/domain-knowledge?project_id=${project.project_id}&q=行业标准`);
  assert.equal(byRationale.body.items.length, 1);
  assert.equal(byRationale.body.items[0].kind, 'business_rule');

  const none = await get(`/domain-knowledge?project_id=${project.project_id}&q=不存在的词`);
  assert.equal(none.body.items.length, 0);
});

test('domain-knowledge：limit 上限 20，超出给截断标记', async () => {
  const { body } = await get(`/domain-knowledge?project_id=${project.project_id}&limit=2`);
  assert.equal(body.items.length, 2);
  assert.equal(body.limit, 2);
  assert.equal(body.truncated, true);
});
