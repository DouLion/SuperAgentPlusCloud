// 项目模型清单（/project-models）路由测试，骨架参考 test/domain-knowledge.test.mjs。
//
// 覆盖：只读清单的缺参与截断、详情接口的字段完整性、跨项目隔离（不泄露存在性）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createActor, createProject, issueCredential, openStoreAsync } from '../../center/src/store.mjs';
import { createProjectModel } from '../../center/src/db/project-models.mjs';
import { createServer } from '../../center/src/server.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-project-models-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let project;
let otherProject;
let dispatch;
let rainfall;

async function get(urlPath) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`);
  return { status: res.status, body: await res.json() };
}

async function post(urlPath, input, token) {
  const res = await fetch(`${base}/sap-cloud/api${urlPath}`, {
    method: 'POST',
    headers: token
      ? { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
      : { 'content-type': 'application/json' },
    body: JSON.stringify(input ?? {}),
  });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '模型清单测试项目' });
  otherProject = createProject(db, { name: '别的项目' });

  rainfall = createProjectModel(db, {
    project_id: project.project_id,
    name: '降雨径流模型',
    kind: 'rainfall_runoff',
    purpose: '由降雨推求流域出口流量过程。',
    inputs: [{ name: '降雨', unit: 'mm', description: '日尺度面雨量' }],
    outputs: [{ name: '出口流量', unit: 'm³/s', description: '日尺度' }],
    created_by: 'test',
  });
  dispatch = createProjectModel(db, {
    project_id: project.project_id,
    name: '水库优化调度模型',
    kind: 'reservoir_dispatch',
    purpose: '在满足下游生态流量与防洪限制的前提下求解密闭水库的日放水过程。',
    inputs: [
      { name: '入库流量', unit: 'm³/s', description: '日尺度，来自降雨径流模型出口' },
      { name: '库水位', unit: 'm', description: '时段初值' },
    ],
    outputs: [
      { name: '放水流量', unit: 'm³/s', description: '日尺度' },
      { name: '末库水位', unit: 'm', description: '时段末值' },
    ],
    callers: [{ model_id: rainfall.model_id, name: '降雨径流模型', role: 'upstream' }],
    conventions: '单位统一 m³/s 与 m；计算时段为日；率定期 2015–2020。',
    doc_ref: 'docs/模型说明-水库优化调度.md',
    repo_ref: 'sap-hydro/models/dispatch',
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

test('project-models：缺 project_id 返回 400', async () => {
  const { status, body } = await get('/project-models');
  assert.equal(status, 400);
  assert.equal(body.code, 'INVALID_ARGUMENT');
});

test('project-models：详情返回完整模型对象', async () => {
  const { status, body } = await get(
    `/project-models/${dispatch.model_id}?project_id=${project.project_id}`,
  );
  assert.equal(status, 200);
  assert.equal(body.model_id, dispatch.model_id);
  assert.equal(body.kind, 'reservoir_dispatch');
  assert.equal(body.inputs.length, 2);
  assert.equal(body.outputs.length, 2);
  assert.equal(body.callers.length, 1);
  assert.equal(body.callers[0].role, 'upstream');
  assert.equal(body.callers[0].name, '降雨径流模型');
  assert.match(body.conventions, /m³\/s/);
  assert.equal(body.doc_ref, 'docs/模型说明-水库优化调度.md');
  assert.equal(body.status, 'active');
});

test('project-models：跨项目查详情返回 404 MODEL_NOT_FOUND', async () => {
  const { status, body } = await get(
    `/project-models/${dispatch.model_id}?project_id=${otherProject.project_id}`,
  );
  assert.equal(status, 404);
  assert.equal(body.code, 'MODEL_NOT_FOUND');
});

test('project-models：callers 名称读取期按当前模型名刷新，快照本身不变', async () => {
  db.prepare("UPDATE project_models SET name = '降雨径流模型（改名后）' WHERE model_id = ?")
    .run(rainfall.model_id);
  try {
    const { status, body } = await get(
      `/project-models/${dispatch.model_id}?project_id=${project.project_id}`,
    );
    assert.equal(status, 200);
    assert.equal(body.callers[0].name, '降雨径流模型（改名后）');

    // 快照保留录入时的名字，便于追溯；刷新只发生在读取期。
    const raw = db.prepare('SELECT callers FROM project_models WHERE model_id = ?').get(dispatch.model_id);
    assert.match(raw.callers, /降雨径流模型/);
    assert.doesNotMatch(raw.callers, /改名后/);
  } finally {
    db.prepare("UPDATE project_models SET name = '降雨径流模型' WHERE model_id = ?")
      .run(rainfall.model_id);
  }
});

test('project-models：清单模式按 limit 截断，且不含 inputs', async () => {
  const { status, body } = await get(`/project-models?project_id=${project.project_id}&limit=1`);
  assert.equal(status, 200);
  assert.equal(body.items.length, 1);
  assert.equal(body.truncated, true);
  assert.equal(body.limit, 1);
  assert.equal('inputs' in body.items[0], false);
  assert.equal('outputs' in body.items[0], false);
  assert.equal('conventions' in body.items[0], false);
});

test('project-models：agent 主体写入返回 403 HUMAN_ACTION_REQUIRED 且不写库', async () => {
  const owner = createActor(db, { type: 'human', display_name: `责任人-${process.pid}` });
  const agent = createActor(db, {
    type: 'agent',
    display_name: `代理-${process.pid}`,
    on_behalf_of: owner.actor_id,
  });
  const token = issueCredential(db, agent.actor_id, { label: 'test' }).token;

  const { status, body } = await post('/project-models', {
    project_id: project.project_id,
    name: 'agent 想塞进来的模型',
    purpose: '这条不该落库。',
  }, token);
  assert.equal(status, 403);
  assert.equal(body.code, 'HUMAN_ACTION_REQUIRED');

  const { body: listed } = await get(
    `/project-models?project_id=${project.project_id}&q=agent 想塞进来的模型`,
  );
  assert.equal(listed.items.length, 0);
});
