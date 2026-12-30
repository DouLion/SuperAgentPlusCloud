// Client 按块验收测试：task add 的命令检查、review 的逐条覆盖与错误透出。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { run as runTask } from '../../client/src/commands/task.mjs';
import { run as runReview } from '../../client/src/commands/review.mjs';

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

test('task add：--check 把完成条件标为命令检查', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/sap-cloud/api/tasks');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ...received, task_id: 'task_1', status: 'open' }));
  });
  const sink = collect();
  try {
    const code = await runTask([
      'add', '--project', 'prj_1', '--purpose', '实现导出',
      '--done-when', '接口返回列表', '--done-when', '错误码有测试',
      '--check', '错误码有测试=npm test',
      '--serves', 'item_1', '--by', 'alice',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.done_when[0].check.kind, 'manual');
    assert.deepEqual(received.done_when[1].check, { kind: 'command', run: 'npm test' });
    assert.match(sink.lines.join('\n'), /命令 npm test/);
  } finally {
    server.close();
  }
});

test('task add：--check 引用不存在的条件时报错', async () => {
  const sink = collect();
  const code = await runTask([
    'add', '--project', 'prj_1', '--purpose', '实现导出', '--done-when', '接口返回列表',
    '--check', '不存在的条件=npm test',
  ], { ...sink.io, url: 'http://127.0.0.1:1' });
  assert.equal(code, 1);
  assert.match(sink.errors.join('\n'), /不存在的完成条件/);
});

test('review：逐条覆盖并透出覆盖统计', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.url, '/sap-cloud/api/submissions/sub_1/review');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      review_id: 'rev_1',
      conclusion: 'confirm',
      self_review: 0,
      reviewed_at: '2026-01-01T00:00:00.000Z',
      criterion_results: received.criterion_results,
      coverage: { total: 2, passed: 2, failed: 0, uncovered: [] },
    }));
  });
  const sink = collect();
  try {
    const code = await runReview([
      '--submission', 'sub_1', '--reviewer', 'bob', '--conclusion', 'confirm',
      '--criterion', '接口返回列表|通过|截图',
      '--criterion', '错误码有测试|通过|用例',
      '--ran', '错误码有测试=npm test',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.criterion_results[0].evidence, '截图');
    assert.equal(received.criterion_results[1].ran, 'npm test');
    assert.match(sink.lines.join('\n'), /完成条件：2 条，通过 2/);
  } finally {
    server.close();
  }
});

test('review：未覆盖错误原样透出', async () => {
  const { server, url } = await startServer((req, res) => {
    res.writeHead(400, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      ok: false,
      code: 'DONE_WHEN_UNCOVERED',
      error: '还有 1 条完成条件未覆盖：错误码有测试',
      uncovered: ['错误码有测试'],
    }));
  });
  const sink = collect();
  try {
    const code = await runReview([
      '--submission', 'sub_1', '--reviewer', 'bob', '--conclusion', 'confirm',
      '--criterion', '接口返回列表=通过',
    ], { ...sink.io, url });
    assert.equal(code, 1);
    assert.match(sink.errors.join('\n'), /未覆盖/);
  } finally {
    server.close();
  }
});
