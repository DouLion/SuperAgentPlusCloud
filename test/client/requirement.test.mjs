// sap requirement：终端里提需求与查需求。
// 用 node:http 假 Center 验证项目名解析、请求体与错误透出。

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { run as runRequirement } from '../../client/src/commands/requirement.mjs';

const PROJECTS = [
  { project_id: 'prj_alpha', name: 'Alpha 平台' },
  { project_id: 'prj_beta', name: 'Beta 研究' },
  { project_id: 'prj_gamma', name: 'Alpha 副项目' },
];

const REQUIREMENTS = [
  { requirement_id: 'req_old', project_id: 'prj_alpha', raw_text: '较早的一条\n第二行', status: 'submitted', kind: 'issue' },
  { requirement_id: 'req_new', project_id: 'prj_alpha', raw_text: '最新的一条', status: 'accepted', kind: 'improvement' },
];

/** 假 Center：GET /projects 返回项目；GET /requirements 返回固定需求；POST /requirements 回显。 */
function startFakeCenter() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const path = url.pathname.replace(/^\/sap-cloud\/api/, '');
      const raw = Buffer.concat(chunks).toString('utf8');
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ method: req.method, path: req.url, body });

      const send = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(payload));
      };

      if (req.method === 'GET' && path === '/projects') return send(200, PROJECTS);

      if (req.method === 'GET' && path === '/requirements') {
        const projectId = url.searchParams.get('project_id');
        return send(200, REQUIREMENTS.filter((item) => item.project_id === projectId));
      }

      if (req.method === 'POST' && path === '/requirements') {
        if (!body.project_id) {
          return send(400, { ok: false, code: 'PROJECT_REQUIRED', error: '缺少必填字段：project_id' });
        }
        const project = PROJECTS.find((item) => item.project_id === body.project_id);
        if (!project) return send(404, { ok: false, error: `项目不存在：${body.project_id}` });
        return send(201, {
          requirement_id: 'req_created',
          project_id: body.project_id,
          raw_text: body.raw_text,
          status: 'submitted',
          kind: body.kind || 'issue',
          claimed_level: body.claimed_level || null,
        });
      }

      return send(404, { ok: false, error: 'not_found' });
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        server,
        url: `http://127.0.0.1:${server.address().port}`,
        requests,
        async close() {
          await new Promise((done) => server.close(done));
        },
      });
    });
  });
}

async function withFakeCenter(fn) {
  const fake = await startFakeCenter();
  const previous = process.env.CENTER_URL;
  process.env.CENTER_URL = fake.url;
  const lines = [];
  const errors = [];
  const io = { stdout: (line) => lines.push(line), stderr: (line) => errors.push(line) };
  try {
    return await fn({ fake, io, lines, errors });
  } finally {
    if (previous === undefined) delete process.env.CENTER_URL;
    else process.env.CENTER_URL = previous;
    await fake.close();
  }
}

test('create：--project 写项目名时先按名解析，再带 project_id 提交原文', async () => {
  await withFakeCenter(async ({ fake, io, lines }) => {
    const code = await runRequirement(
      ['create', '--project', 'Alpha 平台', '--text', '希望支持批量导出', '--kind', 'improvement'],
      io,
    );

    assert.equal(code, 0);
    assert.ok(lines.some((line) => line.includes('req_created')));
    assert.ok(lines.some((line) => line.includes('改进')));
    assert.deepEqual(
      fake.requests.map((item) => `${item.method} ${item.path}`),
      ['GET /sap-cloud/api/projects', 'POST /sap-cloud/api/requirements'],
    );
    assert.equal(fake.requests[1].body.project_id, 'prj_alpha');
    assert.equal(fake.requests[1].body.raw_text, '希望支持批量导出');
    assert.equal(fake.requests[1].body.kind, 'improvement');
  });
});

test('create：--project 直接给 ID 时不请求项目列表', async () => {
  await withFakeCenter(async ({ fake, io }) => {
    const code = await runRequirement(
      ['create', '--project', 'prj_alpha', '--text', '直接用 ID'],
      io,
    );
    assert.equal(code, 0);
    assert.deepEqual(
      fake.requests.map((item) => `${item.method} ${item.path}`),
      ['POST /sap-cloud/api/requirements'],
    );
  });
});

test('create：项目名匹配到多个时报错，不猜', async () => {
  await withFakeCenter(async ({ fake, io, errors }) => {
    const code = await runRequirement(['create', '--project', 'Alpha', '--text', '模糊名'], io);
    assert.equal(code, 1);
    assert.ok(errors.some((line) => line.includes('匹配到多个')));
    assert.ok(errors.some((line) => line.includes('prj_alpha')));
    assert.equal(fake.requests.length, 1);
  });
});

test('create：找不到项目时报错；非法类型与等级被本地拦下', async () => {
  await withFakeCenter(async ({ fake, io, errors }) => {
    const missing = await runRequirement(['create', '--project', '不存在的项目', '--text', 'x'], io);
    assert.equal(missing, 1);
    assert.ok(errors.some((line) => line.includes('找不到项目')));

    const badKind = await runRequirement(
      ['create', '--project', 'prj_alpha', '--text', 'x', '--kind', 'bug'],
      io,
    );
    assert.equal(badKind, 1);
    assert.ok(errors.some((line) => line.includes('--kind 只能是')));

    const badLevel = await runRequirement(
      ['create', '--project', 'prj_alpha', '--text', 'x', '--level', 'L9'],
      io,
    );
    assert.equal(badLevel, 1);
    assert.ok(errors.some((line) => line.includes('--level 只能是')));

    // 非法参数不产生任何写请求。
    assert.equal(fake.requests.filter((item) => item.method === 'POST').length, 0);
  });
});

test('list：按创建时间倒序展示，超过条数时提示可用 --limit 调大', async () => {
  await withFakeCenter(async ({ io, lines }) => {
    const code = await runRequirement(['list', '--project', 'prj_alpha', '--limit', '1'], io);

    assert.equal(code, 0);
    assert.ok(lines.some((line) => line.includes('最新的一条')));
    assert.ok(!lines.some((line) => line.includes('较早的一条')));
    assert.ok(lines.some((line) => line.includes('另有 1 条更早的需求')));
    // 标题只取第一行。
    assert.ok(lines.some((line) => line.includes('req_new')));
  });
});

test('list：没有需求时明确说明；缺 --project 时返回 1 并给用法', async () => {
  await withFakeCenter(async ({ io, lines, errors }) => {
    const code = await runRequirement(['list', '--project', 'prj_beta'], io);
    assert.equal(code, 0);
    assert.ok(lines.some((line) => line.includes('还没有需求')));

    const noProject = await runRequirement(['create', '--text', 'x'], io);
    assert.equal(noProject, 1);
    assert.ok(errors.some((line) => line.includes('--project')));
  });
});

test('未知子命令返回 1 并打印用法', async () => {
  const errors = [];
  const io = { stdout: () => {}, stderr: (line) => errors.push(line) };
  assert.equal(await runRequirement(['watch'], io), 1);
  assert.ok(errors.some((line) => line.includes('用法：sap requirement')));
});
