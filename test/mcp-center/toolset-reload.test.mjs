// MCP 工具清单热重载（mcp-center/server.mjs）。
//
// 要保证的三件事：
//   · 改完 server.mjs 不用重开会话：重新求值模块 → 换掉生效清单 → 通知客户端重新拉
//   · 清单不合法时保留旧清单，不把服务弄坏
//   · initialize 必须声明 capabilities.tools.listChanged，否则客户端不会订阅通知

import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';

import {
  callTool,
  handleMessage,
  listTools,
  reloadToolset,
  startServer,
} from '../../mcp-center/server.mjs';

const fakeTools = [
  {
    name: 'fake_probe',
    description: '测试用假工具',
    write: false,
    inputSchema: { type: 'object', properties: {} },
    outputSchema: { type: 'object' },
    handler: async () => ({ ok: true, from: 'fake' }),
  },
];

/** 每次测试后把生效清单恢复成模块里的真实定义。 */
async function restore() {
  await reloadToolset();
}

test('initialize：声明 tools.listChanged，客户端才会订阅热更新通知', async () => {
  const response = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' }, {});
  assert.equal(response.result.serverInfo.name, 'sap-center');
  assert.equal(response.result.capabilities.tools.listChanged, true);
});

test('reloadToolset：注入的新清单立刻对 tools/list 与 tools/call 生效', async () => {
  try {
    const out = await reloadToolset({ tools: fakeTools, notify: false });
    assert.equal(out.ok, true);
    assert.equal(out.count, 1);
    assert.equal(out.source, 'injected');
    assert.deepEqual(listTools().map((one) => one.name), ['fake_probe']);

    const called = await callTool('fake_probe', {}, {});
    assert.equal(called.isError, undefined);
    assert.match(called.content[0].text, /"from": "fake"/);
  } finally {
    await restore();
  }
});

test('reloadToolset：无参重载会重新求值模块，工具数回到真实定义', async () => {
  const before = listTools().length;
  assert.ok(before > 50, '真实清单应该有一批工具');
  const out = await reloadToolset({ notify: false });
  assert.equal(out.source, 'module');
  assert.equal(out.count, before);
  assert.equal(listTools().length, before);
});

test('reloadToolset：清单不合法时抛错并保留旧清单', async () => {
  const before = listTools().length;
  await assert.rejects(
    () => reloadToolset({ tools: [{ name: 'broken' }] }),
    /缺少 handler/,
  );
  assert.equal(listTools().length, before, '校验失败不得替换生效清单');

  await assert.rejects(() => reloadToolset({ tools: [] }), /清单为空/);
  assert.equal(listTools().length, before);

  await assert.rejects(
    () => reloadToolset({
      tools: [
        { ...fakeTools[0] },
        { ...fakeTools[0] },
      ],
    }),
    /名称重复|工具名重复/,
  );
  assert.equal(listTools().length, before);
});

test('startServer：重载后向输出流写出 notifications/tools/list_changed', async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const stderr = new PassThrough();
  let captured = '';
  output.on('data', (chunk) => { captured += chunk.toString(); });

  const server = startServer({
    input,
    output,
    stderr,
    watchTools: false,
    config: { centerUrl: 'http://127.0.0.1:8787', timeoutMs: 1000 },
    fetchImpl: async () => new Response('{}'),
  });
  try {
    await reloadToolset({ tools: fakeTools });
    assert.match(captured, /notifications\/tools\/list_changed/, '重载后必须通知客户端');
  } finally {
    server.stop();
    await restore();
  }
});

test('tools/reload：手动触发重载并回执新工具数', async () => {
  try {
    const response = await handleMessage({ jsonrpc: '2.0', id: 7, method: 'tools/reload' }, {});
    assert.equal(response.result.reloaded, true);
    assert.ok(response.result.count > 50);
  } finally {
    await restore();
  }
});
