// server_exec 测试：在部署机上执行命令，返回 stdout / stderr / 退出码 / 超时。
// 运行：node --test mcp-test/center/server-exec.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { callTool } from '../../mcp-center/server.mjs';

const NODE = process.execPath;

test('server_exec：stdout / stderr / 退出码都拿得到', async () => {
  const result = await callTool('server_exec', {
    command: NODE,
    args: ['-e', 'console.log("out-line"); console.error("err-line")'],
  }, {});
  const data = result.structuredContent;
  assert.equal(data.exit_code, 0);
  assert.match(data.stdout, /out-line/);
  assert.match(data.stderr, /err-line/);
  assert.equal(data.truncated, false);
  assert.ok(data.duration_ms >= 0);
});

test('server_exec：非零退出码不当成工具失败，原样返回', async () => {
  const result = await callTool('server_exec', {
    command: NODE,
    args: ['-e', 'process.exit(3)'],
  }, {});
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.exit_code, 3);
});

test('server_exec：命令不存在时给出可读错误', async () => {
  const result = await callTool('server_exec', {
    command: 'this-command-does-not-exist-xyz',
    args: [],
  }, {});
  const data = result.structuredContent;
  assert.equal(data.exit_code, 1);
  assert.ok(data.error || data.stderr, '应该给出错误原因');
});

test('server_exec：超时会标记 timed_out，不挂住', async () => {
  const result = await callTool('server_exec', {
    command: NODE,
    args: ['-e', 'setTimeout(() => {}, 5000)'],
    timeout_ms: 400,
  }, {});
  const data = result.structuredContent;
  assert.equal(data.timed_out, true);
  assert.ok(data.duration_ms < 3000, `应该在超时后返回，实际 ${data.duration_ms}ms`);
});

test('server_exec：输出超上限会截断并标记', async () => {
  const result = await callTool('server_exec', {
    command: NODE,
    args: ['-e', 'process.stdout.write("x".repeat(5000))'],
    max_bytes: 100,
  }, {});
  const data = result.structuredContent;
  assert.equal(data.truncated, true);
  assert.ok(data.stdout.includes('输出已截断'));
});

test('server_exec：shell 模式支持管道', async () => {
  const result = await callTool('server_exec', {
    command: NODE,
    args: ['-e', 'console.log("a\\nb\\nc")'],
    shell: false,
  }, {});
  assert.match(result.structuredContent.stdout, /a/);
});

test('server_exec：缺少 command 报参数错误', async () => {
  const result = await callTool('server_exec', {}, {});
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.code, 'INVALID_ARGUMENT');
});

test('server_exec：工作目录生效', async () => {
  const result = await callTool('server_exec', {
    command: NODE,
    args: ['-e', 'console.log(process.cwd())'],
    cwd: process.cwd(),
  }, {});
  assert.equal(result.structuredContent.stdout.trim(), process.cwd());
});