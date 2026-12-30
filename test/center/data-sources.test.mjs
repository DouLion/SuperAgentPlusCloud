// 项目数据源测试：登记 / 脱敏 / 白名单执行 / 鉴权 / 错误映射 / 平台侧上下文。
// 运行：node --test test/center/data-sources.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync, createProject } from '../../center/src/store.mjs';
import {
  createDataEndpoint,
  createDataSource,
  deleteDataEndpoint,
  deleteDataSource,
  listDataEndpoints,
  listDataSources,
  updateDataSource,
} from '../../center/src/db/data-sources.mjs';
import {
  describeDataEndpoints,
  executeDataQuery,
  redact,
  truncateResult,
} from '../../center/src/ai/data-query.mjs';
import { createToolRuntime } from '../../center/src/ai/tool-registry.mjs';
import { chatWithMemory } from '../../center/src/ai/memory-assist.mjs';
import { testSettings } from '../../test/center/setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-data-sources-test-${process.pid}-${Date.now()}.db`);
const originalFetch = globalThis.fetch;

let db;
let projectId;
let mockServer;
let mockBase;
let lastRequest = null;

test.before(async () => {
  // 配置已进库：测试改内存里的那份配置（不再依赖开发机上的 config.json）
  Object.assign(testSettings, {
    'llm.base_url': 'https://llm.example',
    'llm.api_key': 'test-key',
    'llm.model': 'test-model',
  });
  db = await openStoreAsync(dbPath);
  const project = createProject(db, { name: '数据源测试项目' });
  projectId = project.project_id;

  // 本地 mock 上游：验证 URL 拼装、方法、鉴权头、错误码与脱敏
  mockServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      lastRequest = {
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: body ? JSON.parse(body) : null,
      };
      if (req.url.startsWith('/api/need-auth') && req.headers.authorization !== 'Bearer secret-token') {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ detail: '登录已失效，请重新登录' }));
        return;
      }
      if (req.url.startsWith('/api/fail')) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ detail: '上游炸了' }));
        return;
      }
      if (req.url.startsWith('/api/events')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          events: Array.from({ length: 60 }, (_, index) => ({
            name: `202607${String(index % 30 + 1).padStart(2, '0')}`,
            acpc: index * 3.5,
            token: 'should-be-hidden',
          })),
          total: 60,
        }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', db: 'connected', unitcd: 'U1' }));
    });
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  mockBase = `http://127.0.0.1:${mockServer.address().port}`;
});

test.after(async () => {
  globalThis.fetch = originalFetch;
  await new Promise((resolve) => mockServer.close(resolve));
  db.close();
  fs.rmSync(dbPath, { force: true });
});

test('数据源：登记后对外只给脱敏视图，token 不回落', async () => {
  const source = createDataSource(db, {
    project_id: projectId,
    name: '测试后端',
    base_url: `${mockBase}/`,
    auth_mode: 'bearer',
    token: 'secret-token',
    description: '降雨场次走这里',
  });
  assert.equal(source.name, '测试后端');
  assert.equal(source.base_url, mockBase);
  assert.equal(source.has_token, true);
  assert.equal(Object.hasOwn(source, 'token'), false);
  assert.equal(Object.hasOwn(source, 'auth_config'), false);

  const list = listDataSources(db, projectId);
  assert.equal(list.length, 1);
  assert.equal(JSON.stringify(list).includes('secret-token'), false);
});

test('数据源：地址非法 / 重名 / 鉴权方式非法都拒绝', async () => {
  assert.throws(
    () => createDataSource(db, { project_id: projectId, name: 'x', base_url: 'ftp://a' }),
    (error) => error.code === 'DATA_SOURCE_URL_INVALID',
  );
  assert.throws(
    () => createDataSource(db, { project_id: projectId, name: '测试后端', base_url: mockBase }),
    (error) => error.code === 'DATA_SOURCE_EXISTS',
  );
  assert.throws(
    () => createDataSource(db, { project_id: projectId, name: 'y', base_url: mockBase, auth_mode: 'magic' }),
    (error) => error.code === 'DATA_SOURCE_AUTH_INVALID',
  );
});

test('数据动作：路径必须 / 开头、方法白名单、重名拒绝', async () => {
  const source = listDataSources(db, projectId)[0];
  assert.throws(
    () => createDataEndpoint(db, { source_id: source.source_id, name: 'a', path: 'api/x' }),
    (error) => error.code === 'DATA_ENDPOINT_PATH_INVALID',
  );
  assert.throws(
    () => createDataEndpoint(db, { source_id: source.source_id, name: 'a', method: 'DELETE', path: '/api/x' }),
    (error) => error.code === 'DATA_ENDPOINT_METHOD_INVALID',
  );
  const endpoint = createDataEndpoint(db, {
    source_id: source.source_id,
    name: 'health',
    method: 'GET',
    path: '/api/health',
    summary: '连通性',
  });
  assert.equal(endpoint.name, 'health');
  assert.throws(
    () => createDataEndpoint(db, { source_id: source.source_id, name: 'health', path: '/api/health' }),
    (error) => error.code === 'DATA_ENDPOINT_EXISTS',
  );
});

test('执行查询：GET 参数进 query、路径占位符替换、结果脱敏并截断', async () => {
  const source = listDataSources(db, projectId)[0];
  const endpoint = createDataEndpoint(db, {
    source_id: source.source_id,
    name: 'events',
    method: 'GET',
    path: '/api/events',
    summary: '场次列表',
    param_schema: { limit: { type: 'integer' } },
  });

  const result = await executeDataQuery(db, projectId, 'events', { limit: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.status, 200);
  assert.equal(lastRequest.url, '/api/events?limit=5');
  // 60 条被截到 40 条
  assert.equal(result.data.events.length, 40);
  // 敏感字段被抹掉
  assert.equal(result.data.events[0].token, '***');
  assert.equal(endpoint.path, '/api/events');
});

test('执行查询：POST 走 JSON body，路径占位符缺失时报错', async () => {
  const source = listDataSources(db, projectId)[0];
  createDataEndpoint(db, {
    source_id: source.source_id,
    name: 'fetch_events',
    method: 'POST',
    path: '/api/calc_unit/{unitcd}/fetch-events',
    summary: '单元场次筛选',
  });

  const missing = await executeDataQuery(db, projectId, 'fetch_events', { btm: '20260101' });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'DATA_PARAM_REQUIRED');
  assert.match(missing.error, /unitcd/);

  const ok = await executeDataQuery(db, projectId, 'fetch_events', {
    unitcd: 'U1',
    btm: '20260101',
    etm: '20261231',
  });
  assert.equal(ok.ok, true);
  assert.equal(lastRequest.method, 'POST');
  assert.equal(lastRequest.url, '/api/calc_unit/U1/fetch-events');
  assert.deepEqual(lastRequest.body, { unitcd: 'U1', btm: '20260101', etm: '20261231' });
});

test('执行查询：Bearer 头生效；401 给出可操作的中文提示；上游错误映射', async () => {
  const source = listDataSources(db, projectId)[0];
  createDataEndpoint(db, {
    source_id: source.source_id,
    name: 'need_auth',
    method: 'GET',
    path: '/api/need-auth',
  });

  const ok = await executeDataQuery(db, projectId, 'need_auth', {});
  assert.equal(ok.ok, true);
  assert.equal(lastRequest.headers.authorization, 'Bearer secret-token');

  const source2 = createDataSource(db, {
    project_id: projectId,
    name: '无 token',
    base_url: mockBase,
    auth_mode: 'bearer',
  });
  createDataEndpoint(db, {
    source_id: source2.source_id,
    name: 'need_auth2',
    method: 'GET',
    path: '/api/need-auth',
  });
  const unauthorized = await executeDataQuery(db, projectId, 'need_auth2', {});
  assert.equal(unauthorized.ok, false);
  assert.equal(unauthorized.code, 'DATA_UNAUTHORIZED');
  assert.match(unauthorized.error, /登录 token/);
  assert.match(unauthorized.error, /401/);

  createDataEndpoint(db, {
    source_id: source.source_id,
    name: 'fail',
    method: 'GET',
    path: '/api/fail',
  });
  const failed = await executeDataQuery(db, projectId, 'fail', {});
  assert.equal(failed.ok, false);
  assert.equal(failed.code, 'DATA_UPSTREAM_ERROR');
  assert.match(failed.error, /上游炸了/);
});

test('执行查询：未登记的动作不发起请求', async () => {
  const result = await executeDataQuery(db, projectId, 'not_registered', {});
  assert.equal(result.ok, false);
  assert.equal(result.code, 'DATA_ENDPOINT_NOT_FOUND');
  assert.match(result.error, /data_endpoints/);
});

test('脱敏与截断：嵌套 token 全抹、超长结果截断', async () => {
  const cleaned = redact({ a: 1, nested: { password: 'p', list: [{ apiKey: 'k' }, { ok: 1 }] } });
  assert.deepEqual(cleaned, { a: 1, nested: { password: '***', list: [{ apiKey: '***' }, { ok: 1 }] } });

  const long = truncateResult('x'.repeat(30000));
  assert.equal(long.truncated, true);
  assert.ok(long.data.length < 30000);
});

test('工具注册：有数据源才暴露 data_endpoints / data_query，并列出可用动作', async () => {
  const described = describeDataEndpoints(db, projectId);
  assert.ok(described.some((one) => one.name === 'health'));
  assert.ok(described.some((one) => one.name === 'fetch_events'));

  const runtime = await createToolRuntime({
    db,
    projectId,
    centerUrl: 'http://127.0.0.1:1',
    model: 'test-model',
  });
  try {
    const names = runtime.definitions.map((one) => one.function.name);
    assert.ok(names.includes('data_endpoints'));
    assert.ok(names.includes('data_query'));

    const listed = await runtime.execute('data_endpoints', {});
    assert.equal(listed.ok, true);
    assert.ok(listed.data.endpoints.length >= 2);

    const queried = await runtime.execute('data_query', { endpoint: 'health', params: {} });
    assert.equal(queried.ok, true);
    assert.equal(queried.data.data.status, 'ok');

    const failed = await runtime.execute('data_query', { endpoint: 'nope', params: {} });
    assert.equal(failed.ok, false);
  } finally {
    runtime.close();
  }
});

test('工具注册：没有数据源的项目不暴露数据工具', async () => {
  const other = createProject(db, { name: '没有数据源的项目' });
  const runtime = await createToolRuntime({
    db,
    projectId: other.project_id,
    centerUrl: 'http://127.0.0.1:1',
    model: 'test-model',
  });
  try {
    const names = runtime.definitions.map((one) => one.function.name);
    assert.ok(!names.includes('data_query'));
    assert.ok(!names.includes('data_endpoints'));
  } finally {
    runtime.close();
  }
});

test('停用数据源后动作不再出现在清单里，查询被拒', async () => {
  const source = listDataSources(db, projectId).find((one) => one.name === '无 token');
  updateDataSource(db, source.source_id, { enabled: false, actor: 'tester' });
  const described = describeDataEndpoints(db, projectId);
  assert.ok(!described.some((one) => one.name === 'need_auth2'));

  const result = await executeDataQuery(db, projectId, 'need_auth2', {});
  assert.equal(result.ok, false);
  assert.equal(result.code, 'DATA_SOURCE_DISABLED');
});

test('平台侧对话：没有项目也能回答，且不调用任何项目工具', async () => {
  let toolCalls = 0;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    toolCalls += 1;
    const message = toolCalls === 1
      ? {
        role: 'assistant',
        content: '',
        tool_calls: [{
          id: 'call_1',
          type: 'function',
          function: { name: 'data_query', arguments: JSON.stringify({ endpoint: 'health' }) },
        }],
      }
      : {
        role: 'assistant',
        content: JSON.stringify({
          answer: '请先告诉我是哪个项目，我再帮你查。',
          used_refs: [],
        }),
      };
    return new Response(JSON.stringify({ choices: [{ message }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const result = await chatWithMemory(db, {
    messages: [{ role: 'user', content: '今年湖南的降雨场次有哪些？' }],
  });

  assert.equal(result.context.scope, 'platform');
  assert.equal(result.context.project, null);
  assert.equal(result.answer.includes('哪个项目'), true);
  // 平台侧有执行类工具（server_exec / fs_*），但没有项目数据工具（data_query 不可用）
  assert.equal(result.tool_steps.length, 1);
  assert.equal(result.tool_steps[0].ok, false);
  assert.match(result.tool_steps[0].error, /工具不可用/);
  assert.equal(result.used_refs.length, 0);
});

test('项目侧对话：返回项目上下文与数据动作数量', async () => {
  globalThis.fetch = async () => new Response(
    JSON.stringify({
      choices: [{
        message: {
          role: 'assistant',
          content: JSON.stringify({ answer: '这个项目登记了数据源。', used_refs: [] }),
        },
      }],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

  const result = await chatWithMemory(db, {
    project_id: projectId,
    messages: [{ role: 'user', content: '这个项目能查什么数据？' }],
  });
  assert.equal(result.context.scope, 'project');
  assert.equal(result.context.project.name, '数据源测试项目');
  assert.ok(result.context.data_endpoints.length >= 2);
  assert.ok(result.context.data_endpoints.some((one) => one.name === 'health'));
});

test('删除：动作先删、数据源后删，级联清理', async () => {
  const source = listDataSources(db, projectId).find((one) => one.name === '无 token');
  const endpoints = listDataEndpoints(db, projectId).filter((one) => one.source_id === source.source_id);
  for (const endpoint of endpoints) deleteDataEndpoint(db, endpoint.endpoint_id);
  assert.equal(listDataEndpoints(db, projectId).filter((one) => one.source_id === source.source_id).length, 0);
  deleteDataSource(db, source.source_id);
  assert.ok(!listDataSources(db, projectId).some((one) => one.source_id === source.source_id));
});
