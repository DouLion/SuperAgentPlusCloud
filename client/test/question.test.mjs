// Client question 命令测试：请求路径、输出与错误透出。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { run } from '../src/commands/question.mjs';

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

test('question add：POST /questions 并打印问题编号', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/sap-cloud/api/questions');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      question_id: 'qst_1', status: 'open', text: received.text, asked_by: received.asked_by,
    }));
  });
  const sink = collect();
  try {
    const code = await run(['add', '--project', 'prj_1', '--text', '导出是否异步', '--by', '负责人'], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.project_id, 'prj_1');
    assert.equal(received.asked_by, '负责人');
    assert.match(sink.lines.join('\n'), /qst_1/);
    assert.match(sink.lines.join('\n'), /open/);
  } finally {
    server.close();
  }
});

test('question list：按状态过滤并逐条打印', async () => {
  const { server, url } = await startServer((req, res) => {
    assert.equal(req.url, '/sap-cloud/api/questions?project_id=prj_1&status=open');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify([
      { question_id: 'qst_1', status: 'open', text: '边界在哪', asked_by: '负责人' },
    ]));
  });
  const sink = collect();
  try {
    const code = await run(['list', '--project', 'prj_1', '--status', 'open'], { ...sink.io, url });
    assert.equal(code, 0);
    assert.match(sink.lines.join('\n'), /边界在哪/);
  } finally {
    server.close();
  }
});

test('question answer：POST 回答并打印结论', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/sap-cloud/api/questions/qst_1/answer');
    received = await readBody(req);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      question_id: 'qst_1', status: 'answered', text: '边界在哪',
      answer: received.answer, answered_by: received.answered_by,
    }));
  });
  const sink = collect();
  try {
    const code = await run(['answer', 'qst_1', '--answer', '一期不做', '--by', '负责人'], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.answer, '一期不做');
    assert.match(sink.lines.join('\n'), /已解决/);
  } finally {
    server.close();
  }
});

test('question drop 缺少理由时非零退出且不发请求', async () => {
  const sink = collect();
  const code = await run(['drop', 'qst_1'], sink.io);
  assert.equal(code, 1);
  assert.match(sink.errors.join('\n'), /--reason/);
});
