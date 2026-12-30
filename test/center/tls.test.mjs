// TLS 配置解析测试：证书缺失时不该让服务起不来，配好了要能识别。
//
// 录音（getUserMedia）只在安全上下文可用，HTTPS 是必需能力，
// 但证书是本地生成的（mkcert），测试环境通常没有，所以重点是「缺失时降级而不是崩溃」。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  CERT_FILE,
  KEY_FILE,
  describeTls,
  resolveTlsConfig,
  tlsDir,
} from '../../center/src/http/tls.mjs';

/** 临时目录 + 恢复环境变量。 */
async function withTempEnv(vars, fn) {
  const previous = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    if (vars[key] === undefined) delete process.env[key];
    else process.env[key] = vars[key];
  }
  try {
    await fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('没有证书目录时：禁用 HTTPS 并给出原因，不抛错', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sap-tls-'));
  try {
    const config = resolveTlsConfig({ SAP_CENTER_TLS_DIR: dir });
    assert.equal(config.enabled, false);
    assert.match(config.reason, /证书不完整/);
    assert.deepEqual(config.missing, [CERT_FILE, KEY_FILE]);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('只有证书没有私钥：仍然禁用', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sap-tls-'));
  try {
    await fs.writeFile(path.join(dir, CERT_FILE), 'dummy');
    const config = resolveTlsConfig({ SAP_CENTER_TLS_DIR: dir });
    assert.equal(config.enabled, false);
    assert.deepEqual(config.missing, [KEY_FILE]);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('证书与私钥都在：启用 HTTPS', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sap-tls-'));
  try {
    await fs.writeFile(path.join(dir, CERT_FILE), 'cert');
    await fs.writeFile(path.join(dir, KEY_FILE), 'key');
    const config = resolveTlsConfig({ SAP_CENTER_TLS_DIR: dir });
    assert.equal(config.enabled, true);
    assert.equal(config.certPath, path.join(dir, CERT_FILE));
    assert.equal(config.keyPath, path.join(dir, KEY_FILE));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('SAP_CENTER_HTTPS=0 强制关闭，即使证书存在', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sap-tls-'));
  try {
    await fs.writeFile(path.join(dir, CERT_FILE), 'cert');
    await fs.writeFile(path.join(dir, KEY_FILE), 'key');
    for (const value of ['0', 'false', 'off', 'no']) {
      const config = resolveTlsConfig({ SAP_CENTER_TLS_DIR: dir, SAP_CENTER_HTTPS: value });
      assert.equal(config.enabled, false, `${value} 应关闭 HTTPS`);
      assert.match(config.reason, /显式关闭/);
    }
    // 其它值不关闭
    assert.equal(resolveTlsConfig({ SAP_CENTER_TLS_DIR: dir, SAP_CENTER_HTTPS: '1' }).enabled, true);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('默认证书目录在仓库下 certs/', async () => {
  await withTempEnv({ SAP_CENTER_TLS_DIR: undefined }, () => {
    const dir = tlsDir({});
    assert.equal(path.basename(dir), 'certs');
    // 目录名是 certs，且在仓库内（往上能找到 package.json）
    assert.equal(fs.access(path.join(dir, '..', 'package.json')).then(() => true).catch(() => false) instanceof Promise, true);
  });
});

test('SAP_CENTER_TLS_DIR 覆盖默认目录', () => {
  assert.equal(tlsDir({ SAP_CENTER_TLS_DIR: '/custom/certs' }), path.resolve('/custom/certs'));
});

test('describeTls：启用时给 https 地址，未启用时给原因', () => {
  // 单端口：https 与 http 都在同一个 port 上。
  const enabled = describeTls({ enabled: true }, { host: '0.0.0.0', port: 8787 });
  assert.match(enabled, /https:\/\/localhost:8787/);
  assert.match(enabled, /同一端口也接受 http/);

  const disabled = describeTls({ enabled: false, reason: '证书不完整' }, { host: '0.0.0.0', port: 8787 });
  assert.match(disabled, /HTTPS 未启用/);
  assert.match(disabled, /证书不完整/);
});