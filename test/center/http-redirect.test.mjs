// 明文请求的重定向规则：只有本机访问放行，其它一律 301 到 HTTPS。
//
// 为什么要这条规则：录音用 getUserMedia()，非安全上下文会被浏览器拒绝。
// 如果不挡住 http，用户用局域网 IP 打开 http 地址时录音会静默失效。
import test from 'node:test';
import assert from 'node:assert/strict';

import { isLocalHostHeader, isLoopbackAddress } from '../../center/src/http/server.mjs';

test('回环地址判定', () => {
  assert.equal(isLoopbackAddress('127.0.0.1'), true);
  assert.equal(isLoopbackAddress('127.1.2.3'), true, '127.0.0.0/8 都是回环');
  assert.equal(isLoopbackAddress('::1'), true);
  assert.equal(isLoopbackAddress('::ffff:127.0.0.1'), true, 'IPv4-mapped IPv6');
  assert.equal(isLoopbackAddress('192.168.0.7'), false);
  assert.equal(isLoopbackAddress('172.17.0.1'), false, 'Docker 网桥网关不是回环');
  assert.equal(isLoopbackAddress(undefined), false);
  assert.equal(isLoopbackAddress(''), false);
});

test('Host 头判定：脚本与容器健康检查用本机名，放行', () => {
  assert.equal(isLocalHostHeader('127.0.0.1:8787'), true);
  assert.equal(isLocalHostHeader('localhost:8787'), true);
  assert.equal(isLocalHostHeader('LOCALHOST'), true, '大小写不敏感');
  assert.equal(isLocalHostHeader('[::1]:8787'), true, 'IPv6 带方括号');
  assert.equal(isLocalHostHeader('localhost'), true);
});

test('Host 头判定：局域网 IP 与域名不放行', () => {
  assert.equal(isLocalHostHeader('192.168.0.7:8787'), false);
  assert.equal(isLocalHostHeader('10.0.0.5'), false);
  assert.equal(isLocalHostHeader('sap.example.com'), false);
  assert.equal(isLocalHostHeader('sap.example.com:8787'), false);
  assert.equal(isLocalHostHeader(undefined), false);
  assert.equal(isLocalHostHeader(''), false);
});

test('127.0.0.1 的子网不会被 localhost 误判', () => {
  // 反例：主机名里含 127.0.0.1 但不是本机
  assert.equal(isLocalHostHeader('127.0.0.1.evil.com'), false);
  assert.equal(isLocalHostHeader('notlocalhost'), false);
});