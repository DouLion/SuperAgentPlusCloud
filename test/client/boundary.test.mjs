// Client 边界测试：任务声明允许路径、交付自报改动文件并展示越界。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { run as runTask } from '../../client/src/commands/task.mjs';
import { run as runDeliver } from '../../client/src/commands/deliver.mjs';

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

test('task add：--allow 写入允许路径并回显', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      ...received,
      task_id: 'task_1',
      status: 'open',
      done_when: [{ text: '能跑通', check: { kind: 'manual' } }],
    }));
  });
  const sink = collect();
  try {
    const code = await runTask([
      'add', '--project', 'prj_1', '--purpose', '实现模块',
      '--done-when', '能跑通',
      '--allow', 'center/src/db/**', '--allow', 'test/center/*.test.mjs',
      '--serves', 'item_1',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.deepEqual(received.allowed_paths, ['center/src/db/**', 'test/center/*.test.mjs']);
    assert.match(sink.lines.join('\n'), /允许改动/);
  } finally {
    server.close();
  }
});

test('deliver：--changed 上报改动文件并提示越界', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      submission_id: 'sub_1',
      submitted_by: 'alice',
      commit_refs: received.commit_refs,
      known_gaps: [],
      changed_files: received.changed_files,
      changed_files_source: 'self',
      boundary: {
        status: 'outside',
        allowed: ['center/src/db/**'],
        changed: received.changed_files,
        outside: ['center/src/http/server.mjs'],
      },
    }));
  });
  const sink = collect();
  try {
    const code = await runDeliver([
      '--task', 'task_1', '--worker', 'alice',
      '--commit', 'repo@abc1234',
      '--changed', 'center/src/db/tasks.mjs',
      '--changed', 'center/src/http/server.mjs',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.deepEqual(received.changed_files, ['center/src/db/tasks.mjs', 'center/src/http/server.mjs']);
    const text = sink.lines.join('\n');
    assert.match(text, /越界 1 个文件/);
    assert.match(text, /center\/src\/http\/server\.mjs/);
  } finally {
    server.close();
  }
});
