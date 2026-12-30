// Client judgment 命令测试：请求路径、输出与错误码透出。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { run } from '../../client/src/commands/judgment.mjs';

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

test('judgment add：批量登记判断点', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/sap-cloud/api/requirements/req_1/judgments');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      requirement_id: 'req_1',
      items: received.items.map((item, index) => ({ judgment_id: `jdg_${index}`, text: item.text })),
    }));
  });
  const sink = collect();
  try {
    const code = await run([
      'add', '--requirement', 'req_1', '--text', '预警应通用化', '--text', '先做雨量', '--by', '会议',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.items.length, 2);
    assert.equal(received.created_by, '会议');
    assert.match(sink.lines.join('\n'), /已登记 2 条判断点/);
  } finally {
    server.close();
  }
});

test('judgment list：打印汇总与逐条状态', async () => {
  const { server, url } = await startServer((req, res) => {
    assert.equal(req.url, '/sap-cloud/api/requirements/req_1/judgments');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      requirement_id: 'req_1',
      summary: { total: 2, reasonable: 1, unreasonable: 0, undecided: 1 },
      items: [
        { judgment_id: 'jdg_1', text: '预警应通用化', verdict: 'reasonable', reason: '骨架相同', judged_by: '张' },
        { judgment_id: 'jdg_2', text: '先做雨量', verdict: 'undecided', reason: null, judged_by: null },
      ],
    }));
  });
  const sink = collect();
  try {
    const code = await run(['list', '--requirement', 'req_1'], { ...sink.io, url });
    assert.equal(code, 0);
    const text = sink.lines.join('\n');
    assert.match(text, /共 2 条/);
    assert.match(text, /合理/);
    assert.match(text, /未决/);
  } finally {
    server.close();
  }
});

test('judgment judge：提交裁决并打印结果', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.url, '/sap-cloud/api/judgment-points/jdg_1/judge');
    received = await readBody(req);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      judgment_id: 'jdg_1', text: '先做雨量', verdict: received.verdict,
    }));
  });
  const sink = collect();
  try {
    const code = await run([
      'judge', 'jdg_1', '--verdict', 'unreasonable', '--reason', '客户要多种预警', '--by', '张',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.verdict, 'unreasonable');
    assert.equal(received.judged_by, '张');
    assert.match(sink.lines.join('\n'), /不合理/);
  } finally {
    server.close();
  }
});

test('judgment judge：缺参数时给出用法并非零退出', async () => {
  const sink = collect();
  const code = await run(['judge', 'jdg_1', '--verdict', 'reasonable'], sink.io);
  assert.equal(code, 1);
  assert.match(sink.errors.join('\n'), /reason/);
});

test('judgment：未裁决完时服务端错误码透出', async () => {
  const { server, url } = await startServer((req, res) => {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      ok: false,
      code: 'JUDGMENTS_PENDING',
      error: '还有 1 条判断点未裁决',
      pending: ['先做雨量'],
    }));
  });
  const sink = collect();
  try {
    const code = await run(['list', '--requirement', 'req_1'], { ...sink.io, url });
    assert.equal(code, 1);
    assert.match(sink.errors.join('\n'), /未裁决/);
  } finally {
    server.close();
  }
});
