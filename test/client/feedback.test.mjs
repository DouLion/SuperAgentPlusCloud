// Client feedback 命令测试（P5）：提交 / 列表 / 详情 / 转需求 / 缺参与错误码。
// 用本地 http 替身承接 Center 请求，不启动真实 Center。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { run } from '../../client/src/commands/feedback.mjs';
import { buildHelp, PLANNED_COMMANDS } from '../../client/src/help.mjs';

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

/** 不发任何请求的 fetch 替身：用于断言本地校验先于网络。 */
function noFetch() {
  return async () => {
    throw new Error('本地校验失败时不应发出请求');
  };
}

test('feedback 提交：POST /feedback，默认 source=cli，打印编号与中文状态', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/sap-cloud/api/feedback');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      feedback_id: 'fb_1',
      project_id: received.project_id,
      kind: received.kind,
      title: received.title,
      severity: received.severity,
      status: 'new',
      source: received.source,
      tags: received.tags,
      created_at: '2026-12-22T01:00:00.000Z',
    }));
  });
  const sink = collect();
  try {
    const code = await run([
      '--kind', 'bug', '--title', '评审列表加载更多后重复一行',
      '--body', '点击加载更多后第 2 页出现第 1 页最后一行',
      '--project-id', 'prj_1', '--page-url', '/sap-cloud/project/prj_1/reviews',
      '--tag', 'review-list', '--tag', 'pagination', '--actor-id', 'act_1',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.kind, 'bug');
    assert.equal(received.project_id, 'prj_1');
    assert.equal(received.page_url, '/sap-cloud/project/prj_1/reviews');
    assert.equal(received.source, 'cli');
    assert.equal(received.severity, 'normal');
    assert.deepEqual(received.tags, ['review-list', 'pagination']);
    assert.equal(received.actor_id, 'act_1');
    const text = sink.lines.join('\n');
    assert.match(text, /反馈已提交：fb_1/);
    assert.match(text, /\[新反馈\]/);
    assert.match(text, /缺陷/);
    assert.match(text, /评审列表加载更多后重复一行/);
  } finally {
    server.close();
  }
});

test('feedback 提交：缺 --title 时非零退出且不发请求', async () => {
  const sink = collect();
  const code = await run(['--kind', 'bug'], { ...sink.io, fetchImpl: noFetch() });
  assert.equal(code, 1);
  assert.match(sink.errors.join('\n'), /--title/);
});

test('feedback 提交：非法 --kind 与超长 --body 都被本地拦下', async () => {
  const bad = collect();
  assert.equal(await run(['--kind', 'wrong', '--title', 'x'], { ...bad.io, fetchImpl: noFetch() }), 1);
  assert.match(bad.errors.join('\n'), /--kind/);

  const long = collect();
  const body = 'x'.repeat(8001);
  assert.equal(await run(['--kind', 'bug', '--title', 'x', '--body', body], { ...long.io, fetchImpl: noFetch() }), 1);
  assert.match(long.errors.join('\n'), /--body 最长 8000/);
});

test('feedback list：按状态过滤，打印状态汇总与条目', async () => {
  const { server, url } = await startServer((req, res) => {
    assert.equal(req.method, 'GET');
    assert.equal(req.url, '/sap-cloud/api/feedback?status=new');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      total: 2,
      limit: 20,
      offset: 0,
      has_more: false,
      counts: { new: 2, triaged: 0, accepted: 0, rejected: 0, duplicate: 0, implemented: 0, closed: 0, total: 2 },
      items: [
        {
          feedback_id: 'fb_1', project_id: 'prj_1', project_name: '项目A', kind: 'bug',
          title: '评审列表重复一行', severity: 'normal', status: 'new', source: 'cli',
          created_at: '2026-12-22T01:00:00.000Z',
        },
        {
          feedback_id: 'fb_2', project_id: null, project_name: null, kind: 'feature',
          title: '希望支持批量导出', severity: 'low', status: 'new', source: 'web',
          created_at: '2026-12-21T09:00:00.000Z',
        },
      ],
    }));
  });
  const sink = collect();
  try {
    const code = await run(['list', '--status', 'new'], { ...sink.io, url });
    assert.equal(code, 0);
    const text = sink.lines.join('\n');
    assert.match(text, /反馈共 2 条/);
    assert.match(text, /新反馈 2/);
    assert.match(text, /fb_1/);
    assert.match(text, /项目A/);
    assert.match(text, /（无项目）/);
  } finally {
    server.close();
  }
});

test('feedback list：空结果与 --project-id all 不产生 project_id 查询', async () => {
  const { server, url } = await startServer((req, res) => {
    assert.equal(req.url, '/sap-cloud/api/feedback?limit=5');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ total: 0, limit: 5, offset: 0, has_more: false, counts: {}, items: [] }));
  });
  const sink = collect();
  try {
    const code = await run(['list', '--project-id', 'all', '--limit', '5'], { ...sink.io, url });
    assert.equal(code, 0);
    assert.match(sink.lines.join('\n'), /没有反馈/);
  } finally {
    server.close();
  }
});

test('feedback list：--limit 超上限与非法 --status 在本地报错', async () => {
  const tooMany = collect();
  assert.equal(await run(['list', '--limit', '51'], { ...tooMany.io, fetchImpl: noFetch() }), 1);
  assert.match(tooMany.errors.join('\n'), /--limit 最大 50/);

  const badStatus = collect();
  assert.equal(await run(['list', '--status', 'open'], { ...badStatus.io, fetchImpl: noFetch() }), 1);
  assert.match(badStatus.errors.join('\n'), /--status/);
});

test('feedback show：GET 详情并打印关联需求与事件', async () => {
  const { server, url } = await startServer((req, res) => {
    assert.equal(req.method, 'GET');
    assert.equal(req.url, '/sap-cloud/api/feedback/fb_1');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      feedback_id: 'fb_1',
      project_id: 'prj_1',
      project_name: '项目A',
      actor_id: 'act_1',
      actor_name: '张三',
      kind: 'bug',
      title: '评审列表重复一行',
      body: '第 2 页重复',
      expected: '不重复',
      actual: '重复一行',
      steps: '1. 打开评审列表\n2. 点击加载更多',
      page_url: '/sap-cloud/project/prj_1/reviews',
      browser: 'Chrome 131 / Windows 11',
      app_version: '0.1.0',
      severity: 'high',
      status: 'accepted',
      source: 'cli',
      tags: ['review-list'],
      linked_requirement_id: 'req_1',
      linked_task_id: null,
      resolution_note: '确认是分页 offset 边界问题',
      created_at: '2026-12-22T01:00:00.000Z',
      updated_at: '2026-12-22T02:00:00.000Z',
      events: [
        { event_type: 'feedback.created', occurred_at: '2026-12-22T01:00:00.000Z', actor: 'act_1' },
        { event_type: 'feedback.converted', occurred_at: '2026-12-22T02:00:00.000Z' },
      ],
    }));
  });
  const sink = collect();
  try {
    const code = await run(['show', 'fb_1'], { ...sink.io, url });
    assert.equal(code, 0);
    const text = sink.lines.join('\n');
    assert.match(text, /fb_1/);
    assert.match(text, /\[已接受\]/);
    assert.match(text, /项目A/);
    assert.match(text, /张三/);
    assert.match(text, /关联需求：req_1/);
    assert.match(text, /分页 offset 边界问题/);
    assert.match(text, /事件（2）/);
    assert.match(text, /feedback.converted/);
  } finally {
    server.close();
  }
});

test('feedback show / convert 缺 ID 时非零退出且不发请求', async () => {
  const show = collect();
  assert.equal(await run(['show'], { ...show.io, fetchImpl: noFetch() }), 1);
  assert.match(show.errors.join('\n'), /缺少反馈 ID/);

  const convert = collect();
  assert.equal(await run(['convert'], { ...convert.io, fetchImpl: noFetch() }), 1);
  assert.match(convert.errors.join('\n'), /缺少反馈 ID/);
});

test('feedback convert：POST /convert 并打印需求编号', async () => {
  let received;
  const { server, url } = await startServer(async (req, res) => {
    assert.equal(req.method, 'POST');
    assert.equal(req.url, '/sap-cloud/api/feedback/fb_1/convert');
    received = await readBody(req);
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      feedback: {
        feedback_id: 'fb_1',
        status: 'accepted',
        linked_requirement_id: 'req_1',
        updated_at: '2026-12-22T02:00:00.000Z',
      },
      requirement: {
        requirement_id: 'req_1',
        raw_text: '评审列表加载更多后重复一行',
        kind: 'bug',
      },
    }));
  });
  const sink = collect();
  try {
    const code = await run([
      'convert', 'fb_1', '--project-id', 'prj_1', '--kind', 'bug', '--actor-id', 'act_1',
    ], { ...sink.io, url });
    assert.equal(code, 0);
    assert.equal(received.project_id, 'prj_1');
    assert.equal(received.kind, 'bug');
    assert.equal(received.actor_id, 'act_1');
    const text = sink.lines.join('\n');
    assert.match(text, /已转需求：req_1/);
    assert.match(text, /\[已接受\]/);
  } finally {
    server.close();
  }
});

test('feedback：Center 错误码透出，未知子命令非零退出', async () => {
  const { server, url } = await startServer((req, res) => {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: '反馈不存在', code: 'FEEDBACK_NOT_FOUND' }));
  });
  const sink = collect();
  try {
    assert.equal(await run(['show', 'fb_404'], { ...sink.io, url }), 1);
    const text = sink.errors.join('\n');
    assert.match(text, /FEEDBACK_NOT_FOUND/);
    assert.match(text, /反馈不存在/);
  } finally {
    server.close();
  }

  const bad = collect();
  assert.equal(await run(['frobnicate'], { ...bad.io, fetchImpl: noFetch() }), 1);
  assert.match(bad.errors.join('\n'), /未知子命令/);
});

test('帮助与命令清单已登记 feedback', async () => {
  const help = buildHelp();
  assert.ok(help.includes('feedback'));
  const entry = PLANNED_COMMANDS.find((cmd) => cmd.name === 'feedback');
  assert.ok(entry, 'PLANNED_COMMANDS 缺少 feedback');
  assert.equal(entry.implemented, true);
  assert.match(help, /sap feedback/);
});
