// 运行期配置（settings 表）测试：读写、脱敏、旧配置迁移、三个启动变量。
// 运行：node --test test/center/settings.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/store.mjs';
import {
  SETTING_DEFAULTS,
  getSetting,
  importLegacyConfig,
  listSettingsForUi,
  readSection,
  readSettings,
  setSetting,
  setSettings,
} from '../../center/src/db/settings.mjs';
import {
  resolveConfig,
  setSettingsProvider,
  setSettingsWriter,
  mcpSecret,
  llmConfig,
  authMode,
  roleEnforcement,
} from '../../center/src/config.mjs';

const dbPath = path.join(os.tmpdir(), `sap-settings-test-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
});

test.after(async () => {
  setSettingsProvider(() => ({}));
  setSettingsWriter(null);
  db.close();
  fs.rmSync(dbPath, { force: true });
});

// ------------------------------------------------------------------ settings 表

test('settings 表：空库读出来全是默认值', async () => {
  const values = readSettings(db);
  assert.equal(values['llm.model'], SETTING_DEFAULTS['llm.model']);
  assert.equal(values['security.auth_mode'], 'optional');
  assert.equal(values['security.role_enforcement'], 'on');
  assert.equal(values['mcp.secret'], '');
});

test('settings 表：写入后读回，类型保持', async () => {
  setSetting(db, 'llm.model', 'LongCat-Flash');
  setSetting(db, 'llm.timeout_ms', 45000);
  assert.equal(getSetting(db, 'llm.model'), 'LongCat-Flash');
  assert.equal(getSetting(db, 'llm.timeout_ms'), 45000);
  assert.equal(typeof getSetting(db, 'llm.timeout_ms'), 'number');
});

test('settings 表：未登记的键拒绝写入', async () => {
  assert.throws(
    () => setSetting(db, 'llm.not_exist', 'x'),
    (error) => error.code === 'SETTING_UNKNOWN',
  );
});

test('settings 表：批量写只接受已登记的键', async () => {
  const updated = setSettings(db, {
    'llm.model': 'm1',
    'security.auth_mode': 'required',
    'nope.key': 1,
  });
  assert.deepEqual(updated.map((one) => one.key).sort(), ['llm.model', 'security.auth_mode']);
  assert.equal(readSettings(db)['security.auth_mode'], 'required');
  assert.equal('nope.key' in readSettings(db), false);
});

test('settings 表：列表给界面时密钥只给「已配置」', async () => {
  setSetting(db, 'llm.api_key', 'sk-secret-value');
  const items = listSettingsForUi(db);
  const apiKey = items.find((one) => one.key === 'llm.api_key');
  assert.equal(apiKey.secret, true);
  assert.equal(apiKey.configured, true);
  assert.equal(Object.hasOwn(apiKey, 'value'), false);
  assert.equal(JSON.stringify(items).includes('sk-secret-value'), false);

  const plain = items.find((one) => one.key === 'llm.model');
  assert.equal(plain.secret, false);
  assert.equal(plain.value, 'm1');
});

test('settings 表：按段读取', async () => {
  const llm = readSection(db, 'llm');
  assert.equal(llm.model, 'm1');
  assert.equal(llm.timeout_ms, 45000);
  assert.equal('model' in readSection(db, 'security'), false);
});

// ------------------------------------------------------------------ 旧配置迁移

test('旧 config.json：只迁一次，迁完以数据库为准', async () => {
  const freshPath = path.join(os.tmpdir(), `sap-settings-mig-${process.pid}-${Date.now()}.db`);
  const fresh = await openStoreAsync(freshPath);
  try {
    const first = importLegacyConfig(fresh, {
      llm: { base_url: 'http://llm.local', api_key: 'k1', model: 'old-model' },
      security: { auth_mode: 'required' },
    });
    assert.equal(first.imported, 4);
    assert.equal(readSettings(fresh)['llm.model'], 'old-model');
    assert.equal(readSettings(fresh)['security.auth_mode'], 'required');

    // 第二次不再覆盖（库已有数据）
    const second = importLegacyConfig(fresh, { llm: { model: 'should-not-apply' } });
    assert.equal(second.imported, 0);
    assert.equal(readSettings(fresh)['llm.model'], 'old-model');
  } finally {
    fresh.close();
    fs.rmSync(freshPath, { force: true });
  }
});

// ------------------------------------------------------------------ 三个启动变量

test('启动变量：SAP_CENTER_* 优先，旧 CENTER_* 兼容', async () => {
  const env = { SAP_CENTER_PORT: '9999', SAP_CENTER_HOST: '127.0.0.1', SAP_CENTER_DB: './tmp/x.db' };
  const resolved = resolveConfig(env);
  assert.equal(resolved.port, 9999);
  assert.equal(resolved.host, '127.0.0.1');
  assert.ok(resolved.db.path.endsWith(path.join('tmp', 'x.db')));

  const legacy = resolveConfig({ CENTER_PORT: '8888', CENTER_HOST: '0.0.0.0' });
  assert.equal(legacy.port, 8888);
  assert.equal(legacy.host, '0.0.0.0');

  // 两个都给时用 SAP_ 那个
  const both = resolveConfig({ SAP_CENTER_PORT: '7777', CENTER_PORT: '6666' });
  assert.equal(both.port, 7777);
});

test('启动变量：非法端口回落默认', async () => {
  assert.equal(resolveConfig({ SAP_CENTER_PORT: 'abc' }).port, 8787);
  assert.equal(resolveConfig({ SAP_CENTER_PORT: '70000' }).port, 8787);
});

// ------------------------------------------------------------------ 配置来自数据库

test('运行期配置：注入 provider 后 llm / 权限都从数据库读', async () => {
  setSettingsProvider(() => ({
    'llm.base_url': 'http://db-llm',
    'llm.api_key': 'db-key',
    'llm.model': 'db-model',
    'llm.timeout_ms': 12345,
    'security.auth_mode': 'required',
    'security.role_enforcement': 'off',
  }));

  const resolved = resolveConfig();
  assert.equal(resolved.llm.base_url, 'http://db-llm');
  assert.equal(resolved.llm.model, 'db-model');
  assert.equal(resolved.llm.timeout_ms, 12345);
  assert.equal(authMode(), 'required');
  assert.equal(roleEnforcement(), 'off');

  // 数据库配置不再被环境变量覆盖
  const withEnv = resolveConfig({ SAP_LLM_MODEL: 'from-env', SAP_AUTH_MODE: 'optional' });
  assert.equal(withEnv.llm.model, 'db-model');
  assert.equal(withEnv.security.auth_mode, 'required');
});

test('运行期配置：provider 没注入时用默认值，不抛崩', async () => {
  setSettingsProvider(() => ({}));
  const resolved = resolveConfig();
  assert.equal(resolved.llm.model, SETTING_DEFAULTS['llm.model']);
  assert.equal(resolved.security.auth_mode, 'optional');
  assert.equal(llmConfig().model, SETTING_DEFAULTS['llm.model']);
});

test('MCP 密钥：库里没有就生成并写回，第二次读同一个', async () => {
  setSettingsProvider(() => ({}));
  let written = null;
  setSettingsWriter((key, value) => {
    written = { key, value };
  });
  const first = mcpSecret();
  assert.equal(written.key, 'mcp.secret');
  assert.equal(written.value, first);
  assert.ok(first.length >= 32);

  setSettingsProvider(() => ({ 'mcp.secret': written.value }));
  assert.equal(mcpSecret(), written.value);
});

test('旧环境变量不再生效：SAP_LLM_* / SAP_AUTH_MODE 都被数据库压过', async () => {
  setSettingsProvider(() => ({ 'llm.model': 'from-db' }));
  const resolved = resolveConfig({
    SAP_LLM_MODEL: 'from-env',
    SAP_LLM_BASE_URL: 'http://env',
    SAP_AUTH_MODE: 'required',
    SAP_ROLE_ENFORCEMENT: 'off',
  });
  assert.equal(resolved.llm.model, 'from-db');
  assert.equal(resolved.llm.base_url, '');
  assert.equal(resolved.security.auth_mode, 'optional');
  assert.equal(resolved.security.role_enforcement, 'on');
});
