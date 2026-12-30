// Client task --concern 与 plan 分组输出测试。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { run as runTask } from '../../client/src/commands/task.mjs';
import { run as runPlan } from '../../client/src/commands/plan.mjs';

function startServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve({
      server,
      url: `http://127.0.0.1:${server.address().port}`,
    }));
  });
}

function collect() {
  const lines = [];
  const errors = [];
  return {
    lines,
    errors,
    io: { stdout: (line) => lines.push(String(line)), stderr: (line) => errors.push(String(line)) },
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => resolve(raw ? JSON.parse(raw) : {}));
  });
}

test('task add --concern：关注点随任务提交', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.url, '/sap-cloud/api/tasks');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      task_id: 'task_1',
      status: 'draft',
      purpose: received.purpose,
      concern: received.concern,
      done_when: received.done_when,
      allowed_paths: [],
    }));
  });
  const sink = collect();
  try {
    const code = await runTask([
      'add', '--project', 'prj_1', '--purpose', '接入客户服务数据',
      '--done-when', '接口返回客户等级', '--concern', 'data_source',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.concern, 'data_source');
  } finally {
    server.close();
  }
});

test('task add --concern：非法值由服务端拒并透出', async () => {
  const { server, url } = await startServer((req, res) => {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, code: 'TASK_CONCERN_INVALID', error: '非法的关注点：frontend' }));
  });
  const sink = collect();
  try {
    const code = await runTask([
      'add', '--project', 'prj_1', '--purpose', 'x', '--done-when', 'y', '--concern', 'frontend',
    ], { ...sink.io, url });
    assert.equal(code, 1);
    assert.match(sink.errors.join('\n'), /非法的关注点/);
  } finally {
    server.close();
  }
});

test('plan：按关注点分组并提示缺失', async () => {
  const { server, url } = await startServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      suggestion: { suggestion_id: 'sug_1', model: 'test', created_at: '2026-01-01T00:00:00.000Z' },
      draft: [
        {
          purpose: '跨模块：接入客户等级数据源',
          done_when: ['字段可用'],
          scope: '',
          non_scope: '',
          serves_item_ids: ['item_1'],
          concern: 'data_source',
          cross_module_impacts: [{ module: 'customer', why: '等级来自客户服务' }],
        },
        {
          purpose: '列表展示客户等级',
          done_when: ['页面可见'],
          scope: '',
          non_scope: '',
          serves_item_ids: ['item_1'],
          concern: 'presentation',
          cross_module_impacts: [],
        },
      ],
    }));
  });
  const sink = collect();
  try {
    const code = await runPlan(['--requirement', 'req_1'], { ...sink.io, url });
    assert.equal(code, 0);
    const text = sink.lines.join('\n');
    assert.match(text, /【数据来源】1 条/);
    assert.match(text, /【展示与接口】1 条/);
    assert.match(text, /缺少关注点：数据处理/);
    assert.match(text, /跨模块：customer/);
  } finally {
    server.close();
  }
});
