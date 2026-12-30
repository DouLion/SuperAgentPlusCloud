// Center 配置与设置服务测试。
//
// 配置模型：外部只认 SAP_CENTER_PORT / SAP_CENTER_HOST / SAP_CENTER_DB 三个环境变量，
// 其余配置存在数据库 settings 表里（部署时只要有一个库，不再拷贝配置文件）。
// 运行：node --test test/center/

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/store.mjs';
import { createServer } from '../../center/src/server.mjs';
import {
  readConfigFile,
  resolveConfig,
  llmConfig,
  aiConfigured,
  config,
  setSettingsProvider,
} from '../../center/src/config.mjs';
import { readSettings } from '../../center/src/db/settings.mjs';
import { setupStatus, initSetup, updateSetup } from '../../center/src/setup.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-setup-test-'));
const configPath = path.join(dir, 'config.json');
const dbPath = path.join(dir, 'center.db');
let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  // 和线上同一条路径：配置从数据库读
  setSettingsProvider(() => readSettings(db));
});

test.after(async () => {
  setSettingsProvider(() => ({}));
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('readConfigFile：旧配置文件不存在时返回 exists:false（只用于首次迁移）', async () => {
  const result = readConfigFile({ SAP_CONFIG_PATH: configPath });
  assert.equal(result.exists, false);
  assert.deepEqual(result.values, {});
});

test('resolveConfig：三个启动变量生效，其余来自数据库', async () => {
  const resolved = resolveConfig({
    SAP_CENTER_PORT: '9100',
    SAP_CENTER_HOST: '127.0.0.1',
    SAP_CENTER_DB: path.join(dir, 'x.db'),
  });
  assert.equal(resolved.port, 9100);
  assert.equal(resolved.host, '127.0.0.1');
  assert.equal(resolved.db.path, path.join(dir, 'x.db'));
  assert.ok(path.isAbsolute(resolved.db.path));
});

test('resolveConfig：db.path 兼容 center/data/center.db 写法', async () => {
  const plain = resolveConfig({ SAP_CENTER_DB: 'data/other.db' }).db.path;
  const prefixed = resolveConfig({ SAP_CENTER_DB: 'center/data/other.db' }).db.path;

  assert.equal(prefixed, plain);
  assert.ok(prefixed.endsWith(path.join('center', 'data', 'other.db')));
  assert.equal(prefixed.includes(`${path.sep}center${path.sep}center${path.sep}`), false);
});

test('llmConfig / aiConfigured 跟随数据库配置', async () => {
  initSetup({ llm: { base_url: 'https://llm.example', api_key: 'secret', model: 'm2' } }, process.env, db);
  assert.equal(llmConfig().api_key, 'secret');
  assert.equal(aiConfigured(), true);

  // 环境变量不再覆盖模型配置
  assert.equal(llmConfig({ SAP_LLM_API_KEY: 'other' }).api_key, 'secret');
  assert.equal(llmConfig({ SAP_LLM_MODEL: 'override' }).model, 'm2');

  initSetup({ llm: { base_url: '', api_key: '', model: 'm2' } }, process.env, db);
  assert.equal(aiConfigured(), false);
  assert.equal(aiConfigured({ SAP_LLM_BASE_URL: 'https://x', SAP_LLM_API_KEY: 'k' }), false);
});

test('setupStatus：字段完整且不回显 api_key', async () => {
  const secret = 'sk-do-not-leak';
  initSetup({ llm: { base_url: 'https://llm.example', api_key: secret, model: 'm3' } }, process.env, db);
  const status = setupStatus();
  assert.equal(status.llm.configured, true);
  assert.equal(status.llm.model, 'm3');
  assert.deepEqual(status.needs_restart, []);
  assert.equal(JSON.stringify(status).includes(secret), false);
});

test('initSetup：写入数据库，端口与库路径仍来自环境变量', async () => {
  const status = initSetup(
    { initialized: true },
    { SAP_CENTER_PORT: '8787', SAP_CENTER_DB: dbPath },
    db,
  );
  assert.equal(status.initialized, true);
  assert.equal(status.port, 8787);
  assert.equal(status.db_type, 'sqlite');
  // 没传的键保留原值（配置在库里，不会重置）
  assert.equal(readSettings(db)['llm.model'], 'm3');
});

test('updateSetup：模型改完立即可用；端口不在配置里，不需要重启标记', async () => {
  const modelUpdate = updateSetup(
    { llm: { base_url: 'https://llm.example', api_key: 'k', model: 'instant' } },
    process.env,
    db,
  );
  assert.deepEqual(modelUpdate.needs_restart, []);
  assert.equal(modelUpdate.status.llm.configured, true);
  assert.equal(llmConfig().model, 'instant');

  const portUpdate = updateSetup({ port: 9300 }, { SAP_CENTER_PORT: '9300' }, db);
  assert.deepEqual(portUpdate.needs_restart, []);
  assert.equal(portUpdate.status.port, 9300);
});

test('校验：非法值抛 400 + code', async () => {
  const cases = [
    [{ port: 0 }, 'INVALID_PORT'],
    [{ port: 70000 }, 'INVALID_PORT'],
    [{ db: { type: 'oracle' } }, 'UNSUPPORTED_DB_TYPE'],
    [{ db: { path: '' } }, 'INVALID_DB_PATH'],
    [{ llm: { timeout_ms: 0 } }, 'INVALID_TIMEOUT'],
  ];
  for (const [values, code] of cases) {
    assert.throws(() => initSetup(values, process.env, db), (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.code, code);
      return true;
    });
  }
});

test('方言：postgres / mysql 可保存；同步 openStore 只放行 sqlite', async () => {
  // 类型可以保存（配置层不限制），实际连接由 openStoreAsync 负责。
  const status = initSetup({ db: { type: 'postgres', path: 'pg-placeholder' } }, process.env, db);
  assert.equal(status.db_type, 'sqlite');

  const { openStore } = await import('../../center/src/db/store.mjs');
  const { createDialect } = await import('../../center/src/db/dialect.mjs');
  assert.equal(typeof openStore, 'function');
  // 同步入口对异步方言给出明确指引，而不是悄悄失败。
  assert.throws(
    () => createDialect({ type: 'postgres', database: 'ignored' }),
    (err) => err.code === 'DB_DIALECT_ASYNC_REQUIRED',
  );
  // 未知类型仍然明确拒绝。
  assert.throws(
    () => createDialect({ type: 'oracle', database: 'ignored' }),
    (err) => err.code === 'UNSUPPORTED_DB_TYPE',
  );
});

test('HTTP：/setup/status 不泄漏密钥，/setup/init 与 /setup 可用', async () => {
  const server = createServer(db);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  const secret = 'sk-http-secret';

  try {
    initSetup(
      { initialized: false, llm: { base_url: 'https://llm.example', api_key: secret, model: 'm4' } },
      process.env,
      db,
    );

    const statusResponse = await fetch(`${base}/setup/status`);
    assert.equal(statusResponse.status, 200);
    const statusBody = await statusResponse.json();
    assert.equal(statusBody.llm.configured, true);
    assert.equal(JSON.stringify(statusBody).includes(secret), false);

    const initResponse = await fetch(`${base}/setup/init`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ initialized: true }),
    });
    assert.equal(initResponse.status, 200);
    const initBody = await initResponse.json();
    assert.equal(initBody.initialized, true);
    assert.equal(JSON.stringify(initBody).includes(secret), false);

    const updateResponse = await fetch(`${base}/setup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ llm: { base_url: 'https://new.example', model: 'm5' } }),
    });
    assert.equal(updateResponse.status, 200);
    const updateBody = await updateResponse.json();
    assert.equal(updateBody.status.llm.model, 'm5');
    assert.equal(llmConfig().base_url, 'https://new.example');

    const badResponse = await fetch(`${base}/setup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ db: { type: 'oracle' } }),
    });
    assert.equal(badResponse.status, 400);
    const badBody = await badResponse.json();
    assert.equal(badBody.code, 'UNSUPPORTED_DB_TYPE');
  } finally {
    server.closeIdleConnections?.();
    await new Promise((resolve) => server.close(resolve));
    server.closeAllConnections?.();
  }
});

test('config 快照保留既有字段名', async () => {
  assert.equal(typeof config.port, 'number');
  assert.equal(typeof config.host, 'string');
  assert.equal(typeof config.db_path, 'string');
  assert.equal(typeof config.web_dist, 'string');
  assert.equal(typeof config.llm.model, 'string');
});
