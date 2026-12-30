// LLM 多模型：配置多个模型，指定当前使用哪一个。
// 设计依据：负责人要求「允许配置多个模型，以及当前使用哪个模型」。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/store.mjs';
import {
  activateLlmModel,
  createLlmModel,
  deleteLlmModel,
  getDefaultLlmModel,
  listLlmModels,
  updateLlmModel,
} from '../../center/src/db/llm.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-llm-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('模型：可配置多个，只有一个 is_default', async () => {
  const a = createLlmModel(db, {
    name: '主模型',
    provider: 'deepseek',
    base_url: 'https://api.deepseek.com/v1',
    api_key: 'sk-abcdef1234567890',
    model: 'deepseek-chat',
    is_default: true,
  });
  assert.equal(a.is_default, true);
  assert.equal(a.api_key, undefined);
  assert.equal(a.has_api_key, true);
  assert.equal(a.api_key_masked, 'sk-abc***7890');

  const b = createLlmModel(db, {
    name: '备用模型',
    provider: 'openai',
    base_url: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  });
  assert.equal(b.is_default, false);

  assert.equal(listLlmModels(db).length, 2);
  assert.equal(getDefaultLlmModel(db).model_id, a.model_id);

  // 切换当前模型：旧的 is_default 自动取消
  const activated = activateLlmModel(db, b.model_id);
  assert.equal(activated.is_default, true);
  assert.equal(listLlmModels(db).filter((one) => one.is_default).length, 1);
  assert.equal(getDefaultLlmModel(db).model_id, b.model_id);
});

test('模型：地址校验、必填校验、密钥留空表示不修改', async () => {
  assert.throws(
    () => createLlmModel(db, { name: 'x', base_url: 'api.example.com', model: 'm' }),
    (error) => error.code === 'LLM_BASE_URL_INVALID',
  );
  assert.throws(
    () => createLlmModel(db, { name: '', base_url: 'https://x.example.com', model: 'm' }),
    (error) => error.code === 'LLM_NAME_REQUIRED',
  );
  assert.throws(
    () => createLlmModel(db, { name: 'x', base_url: 'https://x.example.com', model: '' }),
    (error) => error.code === 'LLM_MODEL_NAME_REQUIRED',
  );
  assert.throws(
    () => createLlmModel(db, { name: 'x', base_url: 'https://x.example.com', model: 'm', provider: 'nope' }),
    (error) => error.code === 'LLM_PROVIDER_INVALID',
  );

  const created = createLlmModel(db, {
    name: '待改',
    base_url: 'https://x.example.com',
    model: 'm1',
    api_key: 'sk-1111111111',
  });
  const updated = updateLlmModel(db, created.model_id, { name: '已改', model: 'm2' });
  assert.equal(updated.name, '已改');
  assert.equal(updated.model, 'm2');
  // 没传 api_key 时保留原值
  assert.equal(updated.has_api_key, true);
});

test('模型：停用的模型不能设为当前，删除后列表减少', async () => {
  const model = createLlmModel(db, {
    name: '停用测试',
    base_url: 'https://y.example.com',
    model: 'm',
  });
  updateLlmModel(db, model.model_id, { status: 'disabled' });
  assert.throws(
    () => activateLlmModel(db, model.model_id),
    (error) => error.code === 'LLM_MODEL_DISABLED',
  );

  const before = listLlmModels(db).length;
  deleteLlmModel(db, model.model_id);
  assert.equal(listLlmModels(db).length, before - 1);
});

test('HTTP：模型列表 / 新增 / 切换当前', async () => {
  const created = await fetch(`${base}/llm/models`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'HTTP 模型',
      provider: 'other',
      base_url: 'https://llm.example.com/v1',
      api_key: 'sk-http-123456',
      model: 'http-model',
      is_default: true,
    }),
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.model.name, 'HTTP 模型');
  assert.equal(createdBody.active.model_id, createdBody.model.model_id);

  const list = await fetch(`${base}/llm/models`).then((res) => res.json());
  assert.ok(Array.isArray(list.items));
  assert.ok(list.items.length >= 1);
  assert.equal(list.active.model_id, createdBody.model.model_id);

  const active = await fetch(`${base}/llm/active`).then((res) => res.json());
  assert.equal(active.configured, true);
  assert.equal(active.active.model_id, createdBody.model.model_id);

  const patched = await fetch(`${base}/llm/models/${createdBody.model.model_id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'HTTP 模型改名' }),
  });
  assert.equal(patched.status, 200);
  assert.equal((await patched.json()).model.name, 'HTTP 模型改名');
});