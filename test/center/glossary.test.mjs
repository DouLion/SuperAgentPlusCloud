// 项目术语表（/glossary）路由测试，骨架参考 test/domain-knowledge.test.mjs。
//
// 覆盖：只读接口的缺参 / scope 过滤 / q 匹配定义；写入接口的重复登记冲突；
// 以及「术语与模型清单只能由人员写入」这条硬规则（agent 返回 403 HUMAN_ACTION_REQUIRED）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createProject, openStoreAsync } from '../../center/src/store.mjs';
import { createGlossaryTerm } from '../../center/src/db/glossary.mjs';
import { listEvents } from '../../center/src/db/events.mjs';
import { createActor, issueCredential } from '../../center/src/db/actors.mjs';
import { createServer } from '../../center/src/server.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-glossary-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let project;

async function get(urlPath) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`);
  return { status: res.status, body: await res.json() };
}

async function post(urlPath, payload, token = null) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '术语表测试项目' });

  // 种子：一条项目专有术语、一条行业通用术语。
  createGlossaryTerm(db, {
    project_id: project.project_id,
    term: '河段',
    definition: '本项目指模型网格中的一段河道，上下游断面由率定文件 grid.csv 定义。',
    scope: 'project',
    topic: '水文',
    source: '项目需求文档 R-012',
    created_by: 'test',
  });
  createGlossaryTerm(db, {
    project_id: project.project_id,
    term: '雨水情库',
    definition: '按 SL323-2011 组织的水雨情数据存储。',
    scope: 'industry',
    topic: '水文',
    source: 'SL323-2011',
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

test('glossary：缺 project_id 返回 400', async () => {
  const { status, body } = await get('/glossary');
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_ARGUMENT');
});

test('glossary：按 scope 过滤，只回该范围的术语', async () => {
  const { status, body } = await get(`/glossary?project_id=${project.project_id}&scope=industry`);
  assert.equal(status, 200);
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].scope, 'industry');
  assert.equal(body.items[0].term, '雨水情库');
  assert.equal(body.truncated, false);
  assert.equal(body.limit, 20);
});

test('glossary：q 不只匹配 term，也匹配 definition', async () => {
  const { status, body } = await get(`/glossary?project_id=${project.project_id}&q=grid.csv`);
  assert.equal(status, 200);
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].term, '河段');
});

test('glossary：无令牌可写入；同项目同词重复登记返回 409', async () => {
  const first = await post('/glossary', {
    project_id: project.project_id,
    term: '率定',
    definition: '用实测资料调整模型参数，使模拟值与实测值吻合。',
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.scope, 'project');
  assert.equal(first.body.status, 'active');

  const second = await post('/glossary', {
    project_id: project.project_id,
    term: '率定',
    definition: '重复登记的同一个词。',
  });
  assert.equal(second.status, 409);
  assert.equal(second.body.code, 'GLOSSARY_TERM_CONFLICT');

  const events = listEvents(db, { project_id: project.project_id, object_type: 'project_glossary' })
    .filter((event) => event.object_id === first.body.term_id);
  assert.deepEqual(events.map((event) => event.event_type), ['project_glossary.created']);
});

test('glossary：agent 主体写入返回 403 HUMAN_ACTION_REQUIRED 且不写库', async () => {
  const owner = createActor(db, { type: 'human', display_name: `责任人-${process.pid}` });
  const agent = createActor(db, {
    type: 'agent',
    display_name: `代理-${process.pid}`,
    on_behalf_of: owner.actor_id,
  });
  const token = issueCredential(db, agent.actor_id, { label: 'test' }).token;

  const { status, body } = await post('/glossary', {
    project_id: project.project_id,
    term: 'agent 想塞进来的词',
    definition: '这条不该落库。',
  }, token);
  assert.equal(status, 403);
  assert.equal(body.code, 'HUMAN_ACTION_REQUIRED');

  const { body: listed } = await get(`/glossary?project_id=${project.project_id}&q=agent 想塞进来的词`);
  assert.equal(listed.items.length, 0);
});
