// Client `sap quick` 命令与 manifest 默认项目测试（P0 §3.4 / Q7）。
// 用 node:http 假 Center 验证请求路径、请求体、中文输出与错误非零退出。
// 运行：node --test test/client/quick.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run as runQuick } from '../../client/src/commands/quick.mjs';
import { api, readProjectManifest, defaultProjectId, clearProjectManifestCache } from '../../client/src/api.mjs';

/** 启动假 Center，记录请求并按需返回错误。 */
function startFakeCenter({ failStatus = null, failBody = null } = {}) {
  const state = { requests: [] };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const pathName = url.pathname.replace(/^\/sap-cloud\/api/, '');
      const raw = Buffer.concat(chunks).toString('utf8');
      let body = {};
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = {};
        }
      }
      state.requests.push({ method: req.method, path: url.pathname, body });

      const send = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(payload));
      };

      if (failStatus) return send(failStatus, failBody);

      if (req.method === 'POST' && pathName === '/quick-changes') {
        if (!body.project_id) {
          return send(400, { ok: false, code: 'QUICK_CHANGE_PROJECT_REQUIRED', error: '缺少必填字段：project_id' });
        }
        if (!body.title) return send(400, { ok: false, error: '缺少必填字段：title' });
        if (!body.actor_id) return send(400, { ok: false, error: '缺少必填字段：actor_id' });
        if (!body.kind) return send(422, { ok: false, error: '缺少必填字段：kind' });
        if (!Array.isArray(body.done_when) || body.done_when.length === 0) {
          return send(422, { ok: false, error: '完成条件必填（数组 ≥1）' });
        }
        if (!Array.isArray(body.serves_item_ids) || body.serves_item_ids.length === 0) {
          return send(422, { ok: false, error: '服务主干必填' });
        }
        return send(201, {
          requirement: {
            requirement_id: 'req_quick1',
            project_id: body.project_id,
            status: 'accepted',
            kind: body.kind,
          },
          assessment: { assessment_id: 'asm_quick1', assessed_level: 'L4', proposed_action: 'accept' },
          decision: { decision_id: 'dec_quick1', conclusion: 'accepted', reason: `快速改动：${body.title}` },
          task: { task_id: 'task_quick1', status: 'open' },
        });
      }

      return send(404, { ok: false, error: 'not_found' });
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        state,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

const ARGS = [
  '--project', 'prj_x',
  '--title', '修一下登录跳转',
  '--description', '登录后回到上一页',
  '--kind', 'bug',
  '--actor', 'act_1',
  '--item', 'item_1',
  '--item', 'item_2',
  '--done-when', '登录后回到上一页',
  '--done-when', '不出现重复跳转',
  '--scope', '登录页与路由',
  '--non-scope', '不改认证协议',
];

test('命令：quick 组装请求体、输出中文结果', async () => {
  const fake = await startFakeCenter();
  process.env.CENTER_URL = fake.url;
  const lines = [];
  const errors = [];
  const io = { stdout: (line) => lines.push(line), stderr: (line) => errors.push(line) };

  try {
    const code = await runQuick(ARGS, io);

    assert.equal(code, 0);
    assert.equal(errors.length, 0);
    assert.ok(lines.some((line) => line.includes('快速改动已创建')));
    assert.ok(lines.some((line) => line.includes('低影响快速通道，不替代正式评估')));
    assert.ok(lines.some((line) => line.includes('req_quick1')));
    assert.ok(lines.some((line) => line.includes('asm_quick1')));
    assert.ok(lines.some((line) => line.includes('dec_quick1')));
    assert.ok(lines.some((line) => line.includes('task_quick1')));

    const request = fake.state.requests[fake.state.requests.length - 1];
    assert.equal(request.method, 'POST');
    assert.equal(request.path, '/sap-cloud/api/quick-changes');
    assert.equal(request.body.project_id, 'prj_x');
    assert.equal(request.body.title, '修一下登录跳转');
    assert.equal(request.body.description, '登录后回到上一页');
    assert.equal(request.body.kind, 'bug');
    assert.equal(request.body.actor_id, 'act_1');
    assert.deepEqual(request.body.serves_item_ids, ['item_1', 'item_2']);
    assert.deepEqual(request.body.done_when, ['登录后回到上一页', '不出现重复跳转']);
    assert.equal(request.body.scope, '登录页与路由');
    assert.equal(request.body.non_scope, '不改认证协议');
  } finally {
    delete process.env.CENTER_URL;
    await fake.close();
  }
});

test('命令：quick 参数校验（缺参、非法 kind、缺 item/done-when）', async () => {
  const fake = await startFakeCenter();
  process.env.CENTER_URL = fake.url;
  const errors = [];
  const io = { stdout: () => {}, stderr: (line) => errors.push(line) };

  try {
    // 缺 --actor → 非零退出并给出用法。
    assert.equal(await runQuick(['--title', 'x'], io), 1);
    assert.ok(errors.some((line) => line.includes('--actor')));
    assert.ok(errors.some((line) => line.includes('用法：sap quick')));

    errors.length = 0;
    assert.equal(await runQuick([...ARGS, '--kind', 'direction'], io), 1);
    assert.ok(errors.some((line) => line.includes('--kind 只能是')));

    errors.length = 0;
    const noItem = ARGS.filter((token) => !(token === '--item' || token === 'item_1' || token === 'item_2'));
    assert.equal(await runQuick(noItem, io), 1);
    assert.ok(errors.some((line) => line.includes('--item')));

    errors.length = 0;
    const noDone = [];
    for (let i = 0; i < ARGS.length; i += 1) {
      if (ARGS[i] === '--done-when') { i += 2; continue; }
      noDone.push(ARGS[i]);
    }
    assert.equal(await runQuick(noDone, io), 1);
    assert.ok(errors.some((line) => line.includes('--done-when')));
  } finally {
    delete process.env.CENTER_URL;
    await fake.close();
  }
});

test('命令：quick 在 Center 报错时非零退出并透出错误', async () => {
  const fake = await startFakeCenter({
    failStatus: 422,
    failBody: { ok: false, code: 'QUICK_CHANGE_LEVEL_FORBIDDEN', error: 'direction 属于高影响类型' },
  });
  process.env.CENTER_URL = fake.url;
  const errors = [];
  const io = { stdout: () => {}, stderr: (line) => errors.push(line) };

  try {
    const code = await runQuick(ARGS, io);
    assert.equal(code, 1);
    assert.ok(errors.some((line) => line.includes('direction 属于高影响类型')));
  } finally {
    delete process.env.CENTER_URL;
    await fake.close();
  }
});

test('Q7：api 读取 sap.project.json 作为默认 project_id', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-quick-manifest-'));
  fs.writeFileSync(
    path.join(dir, 'sap.project.json'),
    JSON.stringify({ version: 1, project_id: 'prj_manifest', name: '清单项目', repos: [], agents: [] }),
    'utf8',
  );
  clearProjectManifestCache();
  const fake = await startFakeCenter();

  try {
    assert.equal(readProjectManifest({ dir }).project_id, 'prj_manifest');
    assert.equal(defaultProjectId({ dir }), 'prj_manifest');

    // 不传 project_id：由 manifest 补齐。
    const result = await api.createQuickChange({
      title: '修一下登录跳转',
      kind: 'bug',
      actor_id: 'act_1',
      serves_item_ids: ['item_1'],
      done_when: ['登录后回到上一页'],
    }, { url: fake.url, dir });
    assert.equal(result.requirement.project_id, 'prj_manifest');

    const request = fake.state.requests[fake.state.requests.length - 1];
    assert.equal(request.body.project_id, 'prj_manifest');

    // 显式 project_id 不被 manifest 覆盖。
    await api.createQuickChange({
      project_id: 'prj_explicit',
      title: '显式项目',
      kind: 'bug',
      actor_id: 'act_1',
      serves_item_ids: ['item_1'],
      done_when: ['登录后回到上一页'],
    }, { url: fake.url, dir });
    assert.equal(
      fake.state.requests[fake.state.requests.length - 1].body.project_id,
      'prj_explicit',
    );
  } finally {
    clearProjectManifestCache();
    await fake.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
