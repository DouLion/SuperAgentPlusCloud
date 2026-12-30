// 单端口同时接受 HTTP 与 HTTPS 的测试。
//
// 这个能力是为了「浏览器用 https、本机脚本继续用 http」而做的：
// 录音（getUserMedia）要求安全上下文，但不想为内部调用改一堆配置。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { createMixedServer } from '../../center/src/http/connection-server.mjs';

/** 用 mkcert 现签一张测试证书；没有 mkcert 就跳过。 */
function makeTestCert(dir) {
  const certPath = path.join(dir, 'center.crt');
  const keyPath = path.join(dir, 'center-key.pem');
  try {
    execFileSync(
      'mkcert',
      ['-key-file', keyPath, '-cert-file', certPath, 'localhost', '127.0.0.1'],
      { cwd: dir, stdio: 'ignore' },
    );
  } catch {
    return null;
  }
  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) return null;
  return { cert: fs.readFileSync(certPath), key: fs.readFileSync(keyPath) };
}

/** 起一个服务并请求，返回 { status, body, scheme }。 */
function request(port, { tls, path: requestPath = '/ping' }) {
  return new Promise((resolve, reject) => {
    const options = { host: '127.0.0.1', port, path: requestPath, servername: 'localhost' };
    const client = tls ? https : http;
    if (tls) options.rejectUnauthorized = false;
    const req = client.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

/** 监听一个空闲端口。 */
function listen(server, host = '127.0.0.1') {
  return new Promise((resolve) => {
    server.listen(0, host, () => resolve(server.address().port));
  });
}

function close(server) {
  // closeAll 会先断开 keep-alive 连接，否则 close 回调一直不触发。
  return new Promise((resolve) => {
    if (typeof server.closeAll === 'function') {
      server.closeAll(() => resolve());
      return;
    }
    server.close(() => resolve());
  });
}

test('没有证书时退回纯 HTTP，行为与从前一致', async () => {
  const server = http.createServer((req, res) => res.end('plain'));
  const port = await listen(server);
  try {
    const result = await request(port, { tls: false });
    assert.equal(result.status, 200);
    assert.equal(result.body, 'plain');
  } finally {
    await close(server);
  }
});

test('同一端口：https 与 http 都能用', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-mixed-'));
  const tls = makeTestCert(dir);
  if (!tls) {
    t.skip('没有 mkcert，跳过证书相关断言');
    return;
  }
  try {
    const handler = (req, res) => {
      res.end(JSON.stringify({ scheme: req.socket.encrypted ? 'https' : 'http' }));
    };
    const server = createMixedServer(handler, tls);
    const port = await listen(server);
    try {
      // HTTPS 请求：应该被识别成 TLS 连接
      const secure = await request(port, { tls: true });
      assert.equal(secure.status, 200);
      assert.equal(JSON.parse(secure.body).scheme, 'https');

      // HTTP 请求：同一个端口，明文也能用
      const plain = await request(port, { tls: false });
      assert.equal(plain.status, 200);
      assert.equal(JSON.parse(plain.body).scheme, 'http');
    } finally {
      await close(server);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('TLS 握手首字节判定：0x16 走 https，其余走 http', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-mixed-'));
  const tls = makeTestCert(dir);
  if (!tls) {
    t.skip('没有 mkcert，跳过');
    return;
  }
  try {
    const seen = [];
    const handler = (req, res) => {
      seen.push(req.socket.encrypted ? 'tls' : 'plain');
      res.end('ok');
    };
    const server = createMixedServer(handler, tls);
    const port = await listen(server);
    try {
      await request(port, { tls: true });
      await request(port, { tls: false });
      await request(port, { tls: true });
      assert.deepEqual(seen, ['tls', 'plain', 'tls']);
    } finally {
      await close(server);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
