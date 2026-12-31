// mcp-center 测试（P1-brief §5 + P1-spec §5/§6.6）：spawn 真实 server 进程，走 stdio JSON-RPC 2.0，
// 用本地 mock Center HTTP server 验证请求前缀、Bearer、command_id、错误形状与只读铁律。
//
// 运行：node --test mcp-test/center/mcp.test.mjs

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.resolve(here, '..', '..', 'mcp-center', 'server.mjs');

const TOKEN = 'test-token-abc';
const ACTOR_ID = 'act_tester';
const PROJECT_ID = 'prj_demo';
const SUBMISSION_ID = 'sub_1';
const TASK_ID = 'task_1';

const MEMORY_REGISTRY = {
  version: 1,
  profile: 'default',
  layers: [
    { id: 'instruction', label: 'L0 指令入口', order: 0, kind: 'instruction' },
    { id: 'working', label: 'L1 会话工作记忆', order: 1, kind: 'working' },
  ],
  read_profiles: [{ id: 'default', layers: ['instruction', 'working'] }],
  invariants: ['层数由 registry 决定，不硬编码'],
};

const MANY_ITEMS = Array.from({ length: 25 }, (_, index) => ({
  type: 'requirement',
  id: `req_${index}`,
  title: `需求 ${index}`,
  subtitle: '',
  project_id: PROJECT_ID,
  href: '/x',
  score: 10 - index / 10,
}));

const FIXTURES = {
  // 与 Center 实际形态一致：分段是分页对象 { total, limit, offset, has_more, items }。
  today: {
    generated_at: '2026-01-01T00:00:00.000Z',
    project: { project_id: PROJECT_ID, name: '演示项目' },
    actor: { actor_id: ACTOR_ID, display_name: '测试主体', type: 'human' },
    counts: { needs_you: 1, blocked: 0, impacts_to_check: 0, memory_health: 0 },
    needs_you: {
      total: 1,
      limit: 20,
      offset: 0,
      has_more: false,
      items: [
        { kind: 'task', id: TASK_ID, title: '开放任务', status: 'open', project_id: PROJECT_ID, meta: '', href: '/x' },
      ],
    },
    blocked: { total: 0, limit: 20, offset: 0, has_more: false, items: [] },
    impacts_to_check: { total: 0, limit: 20, offset: 0, has_more: false, items: [] },
    agent_activity: { total: 0, limit: 20, offset: 0, has_more: false, items: [] },
    recent_events: { total: 0, limit: 20, offset: 0, has_more: false, items: [] },
    memory: { registry_profile: 'default', layer_count: 2, stale_decisions: 0, missing_rationale: 0 },
  },
  search: { query: '登录', total: MANY_ITEMS.length, items: MANY_ITEMS },
  'trunk-items': [
    { item_id: 'item_1', project_id: PROJECT_ID, kind: 'principle', status: 'active', statement: '零第三方依赖', rationale: '便于离线部署' },
  ],
  requirements: [
    { requirement_id: 'req_1', project_id: PROJECT_ID, status: 'submitted', kind: 'feature', raw_text: '登录后回到上一页' },
  ],
  tasks: [{ task_id: TASK_ID, project_id: PROJECT_ID, status: 'open', purpose: '修登录跳转', requirement_id: 'req_1' }],
  'convention-packs': [{ pack_id: 'pack_1', project_id: PROJECT_ID, name: '后端约定', scope: 'project', status: 'active' }],
  'decision-memories': {
    items: [
      {
        decision_id: 'dmem_1',
        project_id: PROJECT_ID,
        title: 'Center 单进程同时吃 HTTP 与 HTTPS',
        decision: '一个端口按首字节分流。',
        rationale: '少一份防火墙配置。',
        rejected: ['双端口'],
        evidence: ['center/src/http/connection-server.mjs'],
        scope: 'project',
        status: 'active',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
  'memory/layers': MEMORY_REGISTRY,
  'memory/health': {
    project_id: PROJECT_ID,
    profile: 'default',
    layer_count: 2,
    quality: { active_trunk: 1, missing_rationale: 1, open_tasks: 1 },
    gaps: [
      { kind: 'trunk', id: 'item_1', issue: 'missing_rationale', href: '/trunk/item_1' },
      { kind: 'trunk', id: 'item_2', issue: 'missing_sources', href: '/trunk/item_2' },
    ],
    generated_at: '2026-01-01T00:00:00.000Z',
  },
  'submissions/sub_1/review-context': {
    submission: { submission_id: SUBMISSION_ID, task_id: TASK_ID, status: 'submitted' },
    task: { task_id: TASK_ID, purpose: '修登录跳转', done_when: ['回到上一页'] },
    requirement: { requirement_id: 'req_1', status: 'submitted' },
    trunk_items: [],
    conventions: [],
    artifacts: [{ artifact_id: 'art_1', name: '接口契约', local_path: 'D:/secret/local' }],
    claims: [],
    submissions: [],
    reviews: [],
    comments: [],
    facts: [],
    boundary: { status: 'ok', outside: [] },
    checklist: [{ criterion: '回到上一页', check: { kind: 'manual' }, latest_result: '未覆盖', evidence: '' }],
    can_review: true,
    generated_at: '2026-01-01T00:00:00.000Z',
  },
  'submissions/sub_1/patch': {
    sha: 'deadbeef',
    subject: '修登录跳转',
    author: 'act_tester',
    committed_at: '2026-01-01T00:00:00.000Z',
    stat: ' web/src/views/Login.vue | 4 ++--',
    patch: 'diff --git a/web/src/views/Login.vue b/web/src/views/Login.vue',
    truncated: false,
  },
  'submissions/sub_1/comments': {
    total: 1,
    items: [{ comment_id: 'cmt_1', submission_id: SUBMISSION_ID, author_id: 'act_tester', body: '看起来对', created_at: '2026-01-01T00:00:00.000Z' }],
  },
  'tasks/task_1/context': {
    task: { task_id: TASK_ID, status: 'open', purpose: '修登录跳转' },
    requirement: { requirement_id: 'req_1', status: 'submitted' },
    active_trunk: [{ item_id: 'item_1', status: 'active' }],
    active_conventions: [],
    relevant_contracts: [],
    prior_submissions: [],
    review_history: [],
    policy: { allowed_actions: ['submit'], human_only: ['review.record'] },
    degraded: false,
    generated_at: '2026-01-01T00:00:00.000Z',
  },
  feedback: {
    total: 1,
    limit: 20,
    offset: 0,
    has_more: false,
    counts: { new: 1, triaged: 0, accepted: 0, rejected: 0, duplicate: 0, implemented: 0, closed: 0, total: 1 },
    items: [
      {
        feedback_id: 'fb_1',
        project_id: PROJECT_ID,
        project_name: '演示项目',
        actor_id: ACTOR_ID,
        actor_name: '测试主体',
        kind: 'bug',
        title: '评审列表加载更多后重复一行',
        severity: 'normal',
        status: 'new',
        source: 'mcp',
        page_url: '/sap-cloud/project/prj_demo/reviews',
        tags: ['review-list'],
        linked_requirement_id: null,
        linked_task_id: null,
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
  'auth/me': {
    actor: { actor_id: ACTOR_ID, display_name: '测试主体', type: 'human', is_admin: 0 },
    credential: { credential_id: 'crd_1', label: 'test', created_at: '2026-01-01T00:00:00.000Z' },
    is_admin: false,
    projects: [{ project_id: PROJECT_ID, project_name: '演示项目', roles: ['contributor'] }],
    capabilities: ['read', 'write', 'review.record'],
  },
  bootstrap: {
    project: { project_id: PROJECT_ID, name: '演示项目', purpose: '演示' },
    me: { actor: { actor_id: ACTOR_ID }, capabilities: ['read', 'write'] },
    tasks: {
      total: 3,
      items: [
        { task_id: TASK_ID, project_id: PROJECT_ID, status: 'open', purpose: '修登录跳转' },
        { task_id: 'task_2', project_id: PROJECT_ID, status: 'open', purpose: '补测试' },
        { task_id: 'task_3', project_id: PROJECT_ID, status: 'open', purpose: '写文档' },
      ],
    },
    inbox: {
      unread_count: 1,
      notifications: { total: 1, items: [{ notification_id: 'ntf_1', kind: 'task_available' }] },
      review_requests: { total: 0, items: [] },
      impacts_to_check: { total: 0, items: [] },
    },
    conventions: [{ pack_id: 'pack_1', name: '后端约定', status: 'active' }],
    truncated: { tasks: true, conventions: false },
  },
  'conventions/active': {
    items: [
      {
        pack_id: 'pack_1',
        name: '后端约定',
        scope: 'project',
        version: 2,
        rules: [
          { key: 'no-deps', category: 'dependencies', title: '零第三方依赖', severity: 'must', value: null, rationale: '便于离线部署', examples: [] },
          { key: 'iso-time', category: 'storage', title: '时间用 ISO 8601', severity: 'should', value: null, rationale: '', examples: [] },
        ],
      },
    ],
    truncated: false,
    limit: 20,
  },
  'domain-knowledge': {
    items: [
      { item_id: 'item_1', kind: 'business_rule', statement: '雨水情库按 SL323-2011 建表', rationale: '行业标准', status: 'active', scope: 'industry' },
      { item_id: 'item_2', kind: 'data_contract', statement: '成果流量只读 outlet.csv 的 qcms 列', rationale: '平台最初口径', status: 'active', scope: 'project' },
      { item_id: 'item_3', kind: 'architecture_decision', statement: '业务侧只写 SQLite 风格 SQL', rationale: '差异在适配层收口', status: 'active', scope: 'team' },
    ],
    // mock 固定回 3 条，工具传 limit=2：Center 侧已判出截断。
    truncated: true,
    limit: 2,
  },
  'domain-knowledge-objects': {
    items: [
      {
        knowledge_id: 'dk_1',
        project_id: PROJECT_ID,
        topic: '雨水情库',
        kind: 'standard',
        statement: 'SL323-2011 雨水情库分 6 大类 77 张表',
        rationale: 'SL323-2011 正文',
        scope: 'industry',
        status: 'active',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        knowledge_id: 'dk_2',
        project_id: PROJECT_ID,
        topic: '雨水情库',
        kind: 'rule',
        statement: '接入雨水情库必须先做省份差异比对',
        rationale: '某省自选字段',
        scope: 'team',
        status: 'active',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    truncated: false,
    limit: 20,
  },
  glossary: {
    items: [
      {
        term_id: 'trm_1',
        project_id: PROJECT_ID,
        scope: 'project',
        topic: '水文',
        term: '河段',
        definition: '本项目指模型网格中的一段河道，上下游断面由率定文件 grid.csv 定义。',
        source: '项目需求文档 R-012',
        status: 'active',
      },
      {
        term_id: 'trm_2',
        project_id: PROJECT_ID,
        scope: 'industry',
        topic: '水文',
        term: '雨水情库',
        definition: '按 SL323-2011 组织的水雨情数据存储。',
        source: 'SL323-2011',
        status: 'active',
      },
    ],
    truncated: false,
    limit: 20,
  },
  'project-models': {
    items: [
      {
        model_id: 'mdl_1',
        project_id: PROJECT_ID,
        name: '水库优化调度模型',
        kind: 'reservoir_dispatch',
        purpose: '在满足下游生态流量与防洪限制的前提下求解密闭水库的日放水过程。',
        callers: [{ model_id: 'mdl_9', name: '降雨径流模型', role: 'upstream' }],
        doc_ref: 'docs/模型说明-水库优化调度.md',
        repo_ref: 'sap-hydro/models/dispatch',
        status: 'active',
      },
    ],
    truncated: true,
    limit: 2,
  },
  inbox: {
    generated_at: '2026-01-01T00:00:00.000Z',
    actor: { actor_id: ACTOR_ID, display_name: '测试主体', type: 'human' },
    unread_count: 1,
    review_count: 1,
    impact_count: 0,
    notifications: {
      total: 1,
      items: [{ notification_id: 'ntf_1', kind: 'task_available', title: '可认领任务' }],
    },
    review_requests: {
      total: 1,
      items: [{ task_id: TASK_ID, submission_id: 'sub_1' }],
    },
    impacts_to_check: { total: 0, items: [] },
  },
  'command-results/cmd_1': {
    command_id: 'cmd_1',
    method: 'POST',
    path: '/tasks/task_1/claim',
    status_code: 201,
    created_at: '2026-01-01T00:00:00.000Z',
    response: { claim_id: 'clm_1', expires_at: '2026-01-01T01:00:00.000Z' },
  },
  healthz: { ok: true, db: 'ok', version: 1 },
};

/** 记录请求并返回固定响应的 mock Center。 */
function createMockCenter() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://mock.local');
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      let body = null;
      if (raw) {
        try { body = JSON.parse(raw); } catch { body = raw; }
      }
      requests.push({
        method: req.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: req.headers,
        body,
      });

      const send = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(payload));
      };

      const apiPath = url.pathname.startsWith('/sap-cloud/api/')
        ? url.pathname.slice('/sap-cloud/api'.length)
        : null;
      if (!apiPath) {
        send(404, { ok: false, error: 'not_found' });
        return;
      }

      // 错误映射用例：项目不存在。
      if (apiPath === '/today' && url.searchParams.get('project_id') === 'prj_missing') {
        send(404, { ok: false, error: '项目不存在：prj_missing', code: 'PROJECT_NOT_FOUND' });
        return;
      }
      // 分段截断用例：单段 25 条，超过只读上限 20。
      if (apiPath === '/today' && url.searchParams.get('project_id') === 'prj_many') {
        const items = Array.from({ length: 25 }, (_, index) => ({
          kind: 'task',
          id: `task_${index}`,
          title: `任务 ${index}`,
          status: 'open',
          project_id: 'prj_many',
          meta: '',
          href: '/x',
        }));
        send(200, {
          ...FIXTURES.today,
          project: { project_id: 'prj_many', name: '多任务项目' },
          needs_you: { total: 25, limit: 25, offset: 0, has_more: true, items },
        });
        return;
      }
      // 人员专属：agent 主体。
      const actorMatch = /^\/actors\/([^/]+)$/.exec(apiPath);
      if (actorMatch) {
        const actorId = decodeURIComponent(actorMatch[1]);
        send(200, { actor_id: actorId, type: actorId.startsWith('act_agent') ? 'agent' : 'human', status: 'active' });
        return;
      }
      // 主干条目存在性校验。
      const itemMatch = /^\/trunk-items\/([^/]+)$/.exec(apiPath);
      if (itemMatch) {
        const itemId = decodeURIComponent(itemMatch[1]);
        if (itemId === 'item_1') send(200, FIXTURES['trunk-items'][0]);
        else send(404, { ok: false, error: `主干条目不存在：${itemId}`, code: 'TRUNK_ITEM_NOT_FOUND' });
        return;
      }
      // 提交评审。
      if (req.method === 'POST' && apiPath === '/submissions/sub_1/review') {
        send(201, { review_id: 'rev_1', submission_id: SUBMISSION_ID, ...body });
        return;
      }
      // 提交评论。
      if (req.method === 'POST' && apiPath === '/submissions/sub_1/comments') {
        send(201, { comment: { comment_id: 'cmt_new', submission_id: SUBMISSION_ID, ...body } });
        return;
      }
      if (req.method === 'POST' && apiPath === '/quick-changes') {
        send(201, { requirement: { requirement_id: 'req_q' }, assessment: { assessment_id: 'asm_q' }, decision: { decision_id: 'dec_q' }, task: { task_id: 'task_q' }, ...body });
        return;
      }
      if (req.method === 'POST' && apiPath === '/requirements') {
        send(201, { requirement_id: 'req_new', project_id: PROJECT_ID, status: 'submitted', ...body });
        return;
      }
      if (req.method === 'POST' && apiPath === '/tasks') {
        send(201, { task_id: 'task_new', project_id: PROJECT_ID, status: 'open', ...body });
        return;
      }
      // 认领：返回租约与 fencing token。
      if (req.method === 'POST' && apiPath === '/tasks/task_1/claim') {
        send(201, {
          claim_id: 'clm_1',
          task_id: TASK_ID,
          status: 'active',
          expires_at: '2026-01-01T01:00:00.000Z',
          fencing_token: 'ft_1',
          ...body,
        });
        return;
      }
      if (req.method === 'POST' && apiPath === '/tasks/task_1/submissions') {
        send(201, { submission_id: SUBMISSION_ID, task_id: TASK_ID, status: 'submitted', ...body });
        return;
      }
      // 提交反馈。
      if (req.method === 'POST' && apiPath === '/feedback') {
        send(201, { feedback_id: 'fb_new', status: 'new', ...body });
        return;
      }

      // 决策记忆（L3）。
      if (req.method === 'POST' && apiPath === '/decision-memories') {
        send(201, {
          decision_id: 'dmem_new',
          project_id: PROJECT_ID,
          status: 'active',
          ...body,
        });
        return;
      }
      if (req.method === 'GET' && apiPath === '/decision-memories') {
        send(200, { items: FIXTURES['decision-memories'].items, total: 1 });
        return;
      }
      const decisionMatch = /^\/decision-memories\/([^/]+)$/.exec(apiPath);
      if (decisionMatch) {
        const decisionId = decodeURIComponent(decisionMatch[1]);
        if (req.method === 'PATCH') {
          send(200, { decision_id: decisionId, project_id: PROJECT_ID, ...body });
        } else {
          send(404, { ok: false, error: `mock 未实现：${req.method} ${apiPath}` });
        }
        return;
      }
      // 反馈分页用例：单页 25 条，超过只读上限 20。
      if (req.method === 'GET' && apiPath === '/feedback' && url.searchParams.get('project_id') === 'prj_many_feedback') {
        const items = Array.from({ length: 25 }, (_, index) => ({
          feedback_id: `fb_${index}`,
          project_id: 'prj_many_feedback',
          kind: 'bug',
          title: `反馈 ${index}`,
          severity: 'normal',
          status: 'new',
          source: 'mcp',
          tags: [],
          linked_requirement_id: null,
          linked_task_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        }));
        send(200, {
          total: 25,
          limit: 20,
          offset: 0,
          has_more: true,
          counts: { new: 25, triaged: 0, accepted: 0, rejected: 0, duplicate: 0, implemented: 0, closed: 0, total: 25 },
          items,
        });
        return;
      }

      // 任务分页：给了 page 才返回分页信封（与 Center 的 pagination 契约一致）。
      if (req.method === 'GET' && apiPath === '/tasks' && url.searchParams.get('page')) {
        send(200, {
          items: FIXTURES.tasks,
          total: FIXTURES.tasks.length,
          page: Number(url.searchParams.get('page')),
          page_size: Number(url.searchParams.get('page_size')),
        });
        return;
      }

      // 领域知识（L4 独立对象）写入与更新。
      if (req.method === 'POST' && apiPath === '/domain-knowledge-objects') {
        send(201, {
          knowledge_id: 'dk_new',
          project_id: PROJECT_ID,
          topic: '雨水情库',
          kind: 'standard',
          scope: 'industry',
          status: 'active',
          ...body,
        });
        return;
      }
      const domainMatch = /^\/domain-knowledge-objects\/([^/]+)$/.exec(apiPath);
      if (domainMatch) {
        const knowledgeId = decodeURIComponent(domainMatch[1]);
        if (req.method === 'PATCH') {
          send(200, { knowledge_id: knowledgeId, project_id: PROJECT_ID, ...body });
        } else {
          send(404, { ok: false, error: `mock 未实现：${req.method} ${apiPath}` });
        }
        return;
      }

      // Center 超发用例：回 25 条且不标截断，用来验证 MCP 出口的兜底分支。
      if (req.method === 'GET' && apiPath === '/domain-knowledge'
        && url.searchParams.get('project_id') === 'prj_many_knowledge') {
        const items = Array.from({ length: 25 }, (_, index) => ({
          item_id: `item_${index}`,
          kind: 'business_rule',
          statement: `业务规则 ${index}`,
          rationale: '',
          status: 'active',
          scope: 'project',
        }));
        send(200, { items, truncated: false, limit: 20 });
        return;
      }

      // 模型详情：带 model_id 查详情，用 project_id 做跨项目隔离。
      const modelMatch = /^\/project-models\/([^/]+)$/.exec(apiPath);
      if (req.method === 'GET' && modelMatch) {
        const modelId = decodeURIComponent(modelMatch[1]);
        if (modelId === 'mdl_1' && url.searchParams.get('project_id') === PROJECT_ID) {
          send(200, {
            ...FIXTURES['project-models'].items[0],
            inputs: [{ name: '入库流量', unit: 'm³/s', description: '日尺度，来自降雨径流模型出口' }],
            outputs: [{ name: '放水流量', unit: 'm³/s', description: '日尺度' }],
            conventions: '单位统一 m³/s 与 m；计算时段为日。',
            created_by: ACTOR_ID,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          });
        } else {
          send(404, { ok: false, error: `模型不存在：${modelId}`, code: 'MODEL_NOT_FOUND' });
        }
        return;
      }

      const listKey = apiPath.replace(/^\//, '');
      if (req.method === 'GET' && Object.hasOwn(FIXTURES, listKey)) {
        send(200, FIXTURES[listKey]);
        return;
      }

      send(404, { ok: false, error: `mock 未实现：${req.method} ${apiPath}` });
    });
  });

  return {
    requests,
    async start() {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      return `http://127.0.0.1:${port}`;
    },
    async stop() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/** 连接被测进程的 stdio，提供请求/响应读写。 */
function connect(child) {
  const state = { buffer: '', queue: [], waiters: [], stderr: '' };
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { state.stderr += chunk; });

  const flush = () => {
    while (state.queue.length > 0 && state.waiters.length > 0) {
      state.waiters.shift().resolve(state.queue.shift());
    }
  };

  child.stdout.on('data', (chunk) => {
    state.buffer += chunk;
    for (;;) {
      const index = state.buffer.indexOf('\n');
      if (index < 0) break;
      const line = state.buffer.slice(0, index).trim();
      state.buffer = state.buffer.slice(index + 1);
      if (line === '') continue;
      state.queue.push(JSON.parse(line));
    }
    flush();
  });

  return {
    send(message) {
      child.stdin.write(`${JSON.stringify(message)}\n`);
    },
    sendRaw(text) {
      child.stdin.write(`${text}\n`);
    },
    next(timeoutMs = 8000) {
      if (state.queue.length > 0) return Promise.resolve(state.queue.shift());
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('等待 MCP 响应超时')), timeoutMs);
        state.waiters.push({ resolve: (value) => { clearTimeout(timer); resolve(value); } });
      });
    },
    pendingCount() {
      return state.queue.length;
    },
    stderrText() {
      return state.stderr;
    },
  };
}

let mock;
let centerUrl;
let child;
let client;
let nextId = 1;

function spawnServer(envOverrides = {}) {
  // 默认指向一个不存在的文件：测试不该受开发机上 ~/.sap/token 的影响
  const proc = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      CENTER_URL: centerUrl,
      SAP_AUTH_TOKEN: TOKEN,
      SAP_ACTOR_ID: ACTOR_ID,
      SAP_AUTH_TOKEN_FILE: path.join(os.tmpdir(), 'sap-test-no-token-file'),
      ...envOverrides,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  return { proc, client: connect(proc) };
}

async function request(method, params, target = client) {
  const id = nextId++;
  target.send({ jsonrpc: '2.0', id, method, params });
  const response = await target.next();
  assert.equal(response.jsonrpc, '2.0');
  assert.equal(response.id, id);
  return response;
}

async function callTool(name, args, target = client) {
  return request('tools/call', { name, arguments: args }, target);
}

function toolText(response) {
  assert.equal(response.error, undefined, `预期工具成功，实际 JSON-RPC 错误：${JSON.stringify(response.error)}`);
  assert.ok(Array.isArray(response.result?.content), 'tools/call 必须返回 content 数组');
  assert.equal(response.result.content[0]?.type, 'text');
  return response.result.content[0].text;
}

function toolJson(response) {
  return JSON.parse(toolText(response));
}

/** 断言工具失败：isError + { code, error, http_status }。 */
function assertFailure(response, { code, httpStatus } = {}) {
  assert.equal(response.result?.isError, true, `预期 isError，实际：${toolText(response)}`);
  const payload = toolJson(response);
  assert.equal(typeof payload.code, 'string');
  assert.equal(typeof payload.error, 'string');
  assert.ok('http_status' in payload);
  if (code) assert.equal(payload.code, code);
  if (httpStatus !== undefined) assert.equal(payload.http_status, httpStatus);
  return payload;
}

before(async () => {
  mock = createMockCenter();
  centerUrl = await mock.start();
  const session = spawnServer();
  child = session.proc;
  client = session.client;
  const init = await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test' } });
  assert.equal(init.result?.serverInfo?.name, 'sap-center');
  client.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
});

after(async () => {
  if (child) {
    child.kill();
    await new Promise((resolve) => child.once('exit', resolve));
  }
  if (mock) await mock.stop();
});

test('initialize 返回协议版本、能力与 serverInfo', async () => {
  const response = await request('initialize', { protocolVersion: '2025-11-25' });
  assert.equal(response.result.protocolVersion, '2025-11-25');
  assert.deepEqual(response.result.capabilities, { tools: { listChanged: true } });
  assert.deepEqual(response.result.serverInfo, { name: 'sap-center', version: '0.1.0' });
});

test('notifications/initialized 不产生响应', async () => {
  client.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const response = await request('tools/list');
  assert.equal(response.result.tools.length > 0, true);
  assert.equal(client.pendingCount(), 0, '通知不应产生任何响应');
});

test('tools/list 暴露 57 个工具（含身份、开工包、约定与领域知识、术语与模型、任务流、决策记忆、领域知识写入、收件箱、能力目录）', async () => {
  const response = await request('tools/list');
  const tools = response.result.tools;
  assert.deepEqual(tools.map((tool) => tool.name), [
    'sap_today',
    'sap_search',
    'sap_project_context',
    'sap_memory_layers',
    'sap_memory_health',
    'sap_review_context',
    'sap_submission_patch',
    'sap_list_comments',
    'sap_task_context',
    'sap_health',
    'sap_me',
    'sap_bootstrap',
    'sap_my_tasks',
    'sap_task_workflow',
    'sap_claim',
    'sap_inbox',
    'sap_command_result',
    'sap_capabilities',
    'sap_conventions',
    'sap_domain_knowledge',
    'sap_glossary',
    'sap_models',
    'sap_task_progress',
    'sap_progress_report',
    'sap_documents',
    'sap_data_assets',
    'sap_environments',
    'sap_features',
    'sap_list_feedback',
    'sap_create_requirement',
    'sap_create_task',
    'sap_submit',
    'sap_review',
    'sap_add_comment',
    'sap_quick_change',
    'sap_create_feedback',
    'sap_db_sources',
    'sap_db_tables',
    'sap_db_schema',
    'sap_db_query',
    'server_exec',
    'fs_list',
    'fs_read',
    'fs_write',
    'fs_grep',
    'sap_create_experience',
    'sap_search_experiences',
    'sap_update_experience',
    'sap_verify_experience',
    'sap_list_stale_experiences',
    'sap_create_decision',
    'sap_search_decisions',
    'sap_update_decision',
    'sap_create_domain_knowledge',
    'sap_search_domain_knowledge',
    'sap_update_domain_knowledge',
    'sap_begin_task',
    'sap_check_overlap',
    'sap_workspace_report',
    'sap_yield_task',
    'sap_list_task_intents',
    'sap_create_capability',
    'sap_search_capabilities',
    'sap_update_capability',
    'server_run_script',
  ]);
  assert.equal(tools.length, 65);
  for (const tool of tools) {
    assert.equal(tool.inputSchema?.type, 'object', `${tool.name} 必须有 object 入参 schema`);
    assert.equal(tool.outputSchema?.type, 'object', `${tool.name} 必须有 outputSchema`);
  }
});

test('sap_today 走 /sap-cloud/api 前缀并带 Bearer', async () => {
  const before = mock.requests.length;
  const response = await callTool('sap_today', { project_id: PROJECT_ID, limit: 5 });
  const payload = toolJson(response);
  assert.equal(payload.project.project_id, PROJECT_ID);
  assert.equal(payload.needs_you.items.length, 1);
  assert.equal(response.result.isError, undefined);

  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/today');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/today 请求');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.limit, '5');
  assert.equal(call.query.actor_id, ACTOR_ID);
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(call.headers['x-sap-protocol-version'], '1');
  // 只读工具不写 command_ledger：不得带幂等键。
  assert.equal(call.headers['x-sap-command-id'], undefined);
});

test('sap_today 分页分段超过 20 条时截断', async () => {
  const payload = toolJson(await callTool('sap_today', { project_id: 'prj_many' }));
  assert.equal(payload.needs_you.total, 25);
  assert.equal(payload.needs_you.items.length, 20);
  assert.equal(payload.needs_you.has_more, true);
  assert.equal(payload.needs_you.next_offset, 20);
  assert.equal(payload.truncated.needs_you, 25);
});

test('sap_search 超过 20 条时截断并给 next_offset', async () => {
  const response = await callTool('sap_search', { q: '登录', project_id: PROJECT_ID });
  const payload = toolJson(response);
  assert.equal(payload.total, 25);
  assert.equal(payload.items.length, 20);
  assert.equal(payload.truncated, true);
  assert.equal(payload.next_offset, 20);
  const call = mock.requests.find((item) => item.path === '/sap-cloud/api/search');
  assert.equal(call.query.q, '登录');
});

test('sap_me 走 /auth/me 并返回能力清单', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_me', {}));
  assert.equal(payload.actor.actor_id, ACTOR_ID);
  assert.deepEqual(payload.capabilities, ['read', 'write', 'review.record']);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/auth/me');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/auth/me 请求');
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
});

test('sap_bootstrap 走 /bootstrap 并保留分区截断', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_bootstrap', { project_id: PROJECT_ID, limit: 2 }));
  assert.equal(payload.project.project_id, PROJECT_ID);
  assert.equal(payload.tasks.total, 3);
  assert.equal(payload.tasks.items.length, 2);
  assert.equal(payload.truncated.tasks, 3);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/bootstrap');
  assert.ok(call);
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.limit, '2');
});

test('sap_conventions 走 /conventions/active 并透传过滤参数', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_conventions', {
    project_id: PROJECT_ID,
    scope: 'project',
    category: 'storage',
    limit: 5,
  }));
  assert.equal(payload.items[0].pack_id, 'pack_1');
  assert.equal(payload.items[0].rules.length, 2);
  // 与 sap_search / sap_list_feedback 同形态：只读工具的 truncated 是布尔。
  assert.equal(payload.truncated, false);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/conventions/active');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/conventions/active 请求');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.scope, 'project');
  assert.equal(call.query.category, 'storage');
  assert.equal(call.query.limit, '5');
  // 只读工具不写 command_ledger：不得带幂等键。
  assert.equal(call.headers['x-sap-command-id'], undefined);
});

test('sap_conventions 缺 project_id 报参数错误', async () => {
  const payload = assertFailure(await callTool('sap_conventions', {}), {
    code: 'INVALID_ARGUMENT',
    httpStatus: 400,
  });
  assert.match(payload.error, /project_id/);
});

test('sap_domain_knowledge 走 /domain-knowledge 并透传 kind 与 q', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_domain_knowledge', {
    project_id: PROJECT_ID,
    kind: 'business_rule,data_contract',
    q: 'qcms',
    limit: 2,
  }));
  // MCP 出口按 limit 兜底：mock 回 3 条、limit=2，出口截到 2 条。
  assert.equal(payload.items.length, 2);
  assert.equal(payload.items[0].kind, 'business_rule');
  assert.equal(payload.truncated, true);
  assert.equal(payload.limit, 2);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/domain-knowledge');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/domain-knowledge 请求');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.kind, 'business_rule,data_contract');
  assert.equal(call.query.q, 'qcms');
  assert.equal(call.query.limit, '2');
  assert.equal(call.headers['x-sap-command-id'], undefined);
});

test('sap_domain_knowledge Center 超发时出口兜底到 ≤20 并强制 truncated', async () => {
  const payload = toolJson(await callTool('sap_domain_knowledge', {
    project_id: 'prj_many_knowledge',
    limit: 20,
  }));
  assert.equal(payload.items.length, 20);
  assert.equal(payload.truncated, true);
});

test('sap_create_domain_knowledge 带 Bearer 与 command_id 打到 POST /domain-knowledge-objects', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_create_domain_knowledge', {
    project_id: PROJECT_ID,
    topic: '雨水情库',
    statement: 'SL323-2011 雨水情库分 6 大类 77 张表',
    kind: 'standard',
    rationale: 'SL323-2011 正文',
    scope: 'industry',
    source_refs: ['SL323-2011'],
    command_id: 'cmd_dk_1',
  }));
  assert.equal(payload.tool, 'sap_create_domain_knowledge');
  assert.equal(payload.http_status, 201);
  assert.equal(payload.result.knowledge_id, 'dk_new');
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/domain-knowledge-objects');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/domain-knowledge-objects 请求');
  assert.equal(call.method, 'POST');
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(call.headers['x-sap-command-id'], 'cmd_dk_1');
  assert.equal(call.body.kind, 'standard');
  assert.deepEqual(call.body.source_refs, ['SL323-2011']);
  assert.equal(call.body.created_by, ACTOR_ID);
});

test('sap_create_domain_knowledge 缺 topic / statement 报参数错误且不访问 Center', async () => {
  const before = mock.requests.length;
  const payload = assertFailure(await callTool('sap_create_domain_knowledge', {
    project_id: PROJECT_ID,
    statement: '只有内容没有主题',
  }), { code: 'INVALID_ARGUMENT', httpStatus: 400 });
  assert.match(payload.error, /topic/);
  assert.equal(mock.requests.length, before, '缺必填参数时不得请求 Center');
});

test('sap_search_domain_knowledge 走 GET /domain-knowledge-objects 且不带幂等键', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_search_domain_knowledge', {
    q: 'SL323',
    project_id: PROJECT_ID,
    scope: 'industry',
    limit: 5,
  }));
  assert.equal(payload.items.length, 2);
  assert.equal(payload.items[0].knowledge_id, 'dk_1');
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/domain-knowledge-objects');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/domain-knowledge-objects 请求');
  assert.equal(call.method, 'GET');
  assert.equal(call.query.q, 'SL323');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.scope, 'industry');
  assert.equal(call.query.limit, '5');
  assert.equal(call.headers['x-sap-command-id'], undefined, '只读工具不得带幂等键');
});

test('sap_update_domain_knowledge 走 PATCH /domain-knowledge-objects/:id 并带 superseded_by', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_update_domain_knowledge', {
    knowledge_id: 'dk_old',
    status: 'superseded',
    superseded_by: 'dk_new',
    source_refs: ['SL323-2011 第 2 版'],
    command_id: 'cmd_dk_2',
  }));
  assert.equal(payload.tool, 'sap_update_domain_knowledge');
  assert.equal(payload.http_status, 200);
  assert.equal(payload.result.knowledge_id, 'dk_old');
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/domain-knowledge-objects/dk_old');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/domain-knowledge-objects/dk_old 请求');
  assert.equal(call.method, 'PATCH');
  assert.equal(call.headers['x-sap-command-id'], 'cmd_dk_2');
  assert.equal(call.body.status, 'superseded');
  assert.equal(call.body.superseded_by, 'dk_new');
  assert.deepEqual(call.body.source_refs, ['SL323-2011 第 2 版']);
  assert.equal(call.body.actor, ACTOR_ID);
});

test('sap_update_domain_knowledge 缺 knowledge_id 报参数错误', async () => {
  const before = mock.requests.length;
  const payload = assertFailure(await callTool('sap_update_domain_knowledge', {}), {
    code: 'INVALID_ARGUMENT',
    httpStatus: 400,
  });
  assert.match(payload.error, /knowledge_id/);
  assert.equal(mock.requests.length, before, '缺必填参数时不得请求 Center');
});

test('sap_glossary 走 /glossary 并透传 q / scope / topic', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_glossary', {
    project_id: PROJECT_ID,
    q: '河段',
    scope: 'industry',
    topic: '水文',
    limit: 5,
  }));
  assert.equal(payload.items.length, 2);
  assert.equal(payload.items[0].term, '河段');
  // 与 sap_conventions 同形态：只读工具的 truncated 是布尔。
  assert.equal(payload.truncated, false);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/glossary');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/glossary 请求');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.q, '河段');
  assert.equal(call.query.scope, 'industry');
  assert.equal(call.query.topic, '水文');
  assert.equal(call.query.limit, '5');
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
  // 只读工具不写 command_ledger：不得带幂等键。
  assert.equal(call.headers['x-sap-command-id'], undefined);
});

test('sap_glossary 缺 project_id 报参数错误且不访问 Center', async () => {
  const before = mock.requests.length;
  const payload = assertFailure(await callTool('sap_glossary', {}), {
    code: 'INVALID_ARGUMENT',
    httpStatus: 400,
  });
  assert.match(payload.error, /project_id/);
  assert.equal(mock.requests.length, before, '缺必填参数时不得请求 Center');
});

test('sap_models 不带 model_id 走 /project-models 返回清单', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_models', { project_id: PROJECT_ID, limit: 5 }));
  assert.equal(payload.items.length, 1);
  assert.equal(payload.items[0].model_id, 'mdl_1');
  // 清单模式不含 inputs / outputs / conventions。
  assert.equal('inputs' in payload.items[0], false);
  assert.ok('truncated' in payload);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/project-models');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/project-models 请求');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.limit, '5');
  assert.equal(call.headers['x-sap-command-id'], undefined);
});

test('sap_models 带 model_id 走 /project-models/:id 返回详情对象', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_models', { project_id: PROJECT_ID, model_id: 'mdl_1' }));
  // 详情模式直接返回模型对象，没有 items 包裹。
  assert.equal('items' in payload, false);
  assert.equal(payload.model_id, 'mdl_1');
  assert.equal(payload.inputs.length, 1);
  assert.equal(payload.inputs[0].unit, 'm³/s');
  assert.equal(payload.outputs.length, 1);
  assert.equal(payload.callers.length, 1);
  assert.match(payload.conventions, /m³\/s/);
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/project-models/mdl_1');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/project-models/mdl_1 请求');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.headers['x-sap-command-id'], undefined);
});

test('sap_models Center 404 转成 isError + MODEL_NOT_FOUND', async () => {
  const payload = assertFailure(await callTool('sap_models', {
    project_id: 'prj_other',
    model_id: 'mdl_1',
  }), { code: 'MODEL_NOT_FOUND', httpStatus: 404 });
  assert.match(payload.error, /模型不存在/);
});

test('sap_my_tasks 传 assignee_id 与 page/page_size', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_my_tasks', { project_id: PROJECT_ID, limit: 5 }));
  assert.equal(payload.items.length, 1);
  assert.equal(payload.total, 1);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/tasks');
  assert.ok(call);
  assert.equal(call.query.assignee_id, ACTOR_ID);
  assert.equal(call.query.page, '1');
  assert.equal(call.query.page_size, '5');
});

test('sap_create_decision 带 Bearer 与 command_id 打到 POST /decision-memories', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_create_decision', {
    project_id: PROJECT_ID,
    title: 'Center 单进程同时吃 HTTP 与 HTTPS',
    decision: '一个端口按首字节分流。',
    rationale: '少一份防火墙配置。',
    rejected: ['双端口'],
    evidence: ['center/src/http/connection-server.mjs'],
    command_id: 'cmd_decision_1',
  }));
  assert.equal(payload.tool, 'sap_create_decision');
  assert.equal(payload.http_status, 201);
  assert.equal(payload.result.decision_id, 'dmem_new');
  assert.equal(payload.result.created_by, ACTOR_ID);
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/decision-memories');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/decision-memories 请求');
  assert.equal(call.method, 'POST');
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(call.headers['x-sap-command-id'], 'cmd_decision_1');
  assert.deepEqual(call.body.rejected, ['双端口']);
  assert.deepEqual(call.body.evidence, ['center/src/http/connection-server.mjs']);
});

test('sap_create_decision 缺 decision / rationale 报参数错误且不访问 Center', async () => {
  const before = mock.requests.length;
  const payload = assertFailure(await callTool('sap_create_decision', {
    project_id: PROJECT_ID,
    title: '只给标题',
  }), { code: 'INVALID_ARGUMENT', httpStatus: 400 });
  assert.match(payload.error, /decision/);
  assert.equal(mock.requests.length, before, '缺必填参数时不得请求 Center');
});

test('sap_search_decisions 走 GET /decision-memories 且不带幂等键', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_search_decisions', {
    q: '首字节',
    project_id: PROJECT_ID,
    limit: 5,
  }));
  assert.equal(payload.items.length, 1);
  assert.equal(payload.items[0].decision_id, 'dmem_1');
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/decision-memories');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/decision-memories 请求');
  assert.equal(call.method, 'GET');
  assert.equal(call.query.q, '首字节');
  assert.equal(call.query.project_id, PROJECT_ID);
  assert.equal(call.query.limit, '5');
  assert.equal(call.headers['x-sap-command-id'], undefined, '只读工具不得带幂等键');
});

test('sap_search_decisions 的 include_superseded 透成字符串 true', async () => {
  const before = mock.requests.length;
  await callTool('sap_search_decisions', { project_id: PROJECT_ID, include_superseded: true });
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/decision-memories');
  assert.ok(call);
  assert.equal(call.query.include_superseded, 'true');
});

test('sap_update_decision 走 PATCH /decision-memories/:id 并带 superseded_by', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_update_decision', {
    decision_id: 'dmem_old',
    status: 'superseded',
    superseded_by: 'dmem_new',
    evidence: ['docs/迁移记录.md'],
    command_id: 'cmd_decision_2',
  }));
  assert.equal(payload.tool, 'sap_update_decision');
  assert.equal(payload.http_status, 200);
  assert.equal(payload.result.decision_id, 'dmem_old');
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/decision-memories/dmem_old');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/decision-memories/dmem_old 请求');
  assert.equal(call.method, 'PATCH');
  assert.equal(call.headers['x-sap-command-id'], 'cmd_decision_2');
  assert.equal(call.body.status, 'superseded');
  assert.equal(call.body.superseded_by, 'dmem_new');
  assert.deepEqual(call.body.evidence, ['docs/迁移记录.md']);
  assert.equal(call.body.actor, ACTOR_ID);
});

test('sap_update_decision 缺 decision_id 报参数错误', async () => {
  const before = mock.requests.length;
  const payload = assertFailure(await callTool('sap_update_decision', {}), {
    code: 'INVALID_ARGUMENT',
    httpStatus: 400,
  });
  assert.match(payload.error, /decision_id/);
  assert.equal(mock.requests.length, before, '缺必填参数时不得请求 Center');
});

test('sap_claim 带 Bearer 与 command_id 打到 /tasks/:id/claim', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_claim', { task_id: TASK_ID, command_id: 'cmd_claim_1' }));
  assert.equal(payload.tool, 'sap_claim');
  assert.equal(payload.http_status, 201);
  assert.equal(payload.result.claim_id, 'clm_1');
  const call = mock.requests.slice(before)
    .find((item) => item.path === `/sap-cloud/api/tasks/${TASK_ID}/claim`);
  assert.ok(call);
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(call.headers['x-sap-command-id'], 'cmd_claim_1');
  assert.equal(call.body.actor_id, ACTOR_ID);
});

test('sap_inbox 走 /inbox 并保留分段', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_inbox', { project_id: PROJECT_ID }));
  assert.equal(payload.unread_count, 1);
  assert.equal(payload.notifications.items.length, 1);
  assert.equal(payload.review_requests.items.length, 1);
  const call = mock.requests.slice(before).find((item) => item.path === '/sap-cloud/api/inbox');
  assert.ok(call);
  assert.equal(call.query.actor_id, ACTOR_ID);
  assert.equal(call.query.project_id, PROJECT_ID);
});

test('sap_command_result 走 /command-results/:id', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_command_result', { command_id: 'cmd_1' }));
  assert.equal(payload.command_id, 'cmd_1');
  assert.equal(payload.status_code, 201);
  const call = mock.requests.slice(before)
    .find((item) => item.path === '/sap-cloud/api/command-results/cmd_1');
  assert.ok(call);
});

test('sap_capabilities 不访问 Center 且列出工具', async () => {
  const before = mock.requests.length;
  const payload = toolJson(await callTool('sap_capabilities', {}));
  assert.equal(payload.tool, 'sap_capabilities');
  assert.ok(payload.tools.length >= 45);
  assert.ok(payload.tools.some((tool) => tool.name === 'sap_me'));
  assert.equal(mock.requests.length, before, 'sap_capabilities 不应访问 Center');
});

test('sap_memory_layers 返回 registry', async () => {
  const payload = toolJson(await callTool('sap_memory_layers', {}));
  assert.equal(payload.profile, 'default');
  assert.equal(payload.layers.length, 2);
});

test('sap_memory_health 返回缺口列表', async () => {
  const payload = toolJson(await callTool('sap_memory_health', { project_id: PROJECT_ID }));
  assert.equal(payload.project_id, PROJECT_ID);
  assert.equal(payload.gaps.length, 2);
  assert.equal(payload.gaps[0].issue, 'missing_rationale');
});

test('sap_project_context 汇总主干/需求/任务/约定', async () => {
  const payload = toolJson(await callTool('sap_project_context', { project_id: PROJECT_ID }));
  assert.equal(payload.project_id, PROJECT_ID);
  assert.equal(payload.trunk.total, 1);
  assert.equal(payload.trunk.items[0].statement, '零第三方依赖');
  assert.equal(payload.requirements.total, 1);
  assert.equal(payload.tasks.total, 1);
  assert.equal(payload.conventions.total, 1);
  assert.deepEqual(payload.degraded, []);
  const paths = mock.requests.map((item) => item.path);
  assert.ok(paths.includes('/sap-cloud/api/trunk-items'));
  assert.ok(paths.includes('/sap-cloud/api/convention-packs'));
});

test('sap_review_context 过滤 local_path 等敏感字段', async () => {
  const payload = toolJson(await callTool('sap_review_context', { submission_id: SUBMISSION_ID }));
  assert.equal(payload.submission.submission_id, SUBMISSION_ID);
  assert.equal(payload.checklist.length, 1);
  assert.equal(JSON.stringify(payload).includes('D:/secret/local'), false, '不得返回 local_path 明文');
  assert.equal(payload.artifacts[0].artifact_id, 'art_1');
});

test('sap_submission_patch 校验 sha 并返回 diff', async () => {
  const payload = toolJson(await callTool('sap_submission_patch', { submission_id: SUBMISSION_ID, sha: 'deadbeef' }));
  assert.equal(payload.sha, 'deadbeef');
  assert.match(payload.patch, /^diff --git/);
  const bad = assertFailure(await callTool('sap_submission_patch', { submission_id: SUBMISSION_ID, sha: 'zz' }), {
    code: 'INVALID_ARGUMENT',
    httpStatus: 400,
  });
  assert.match(bad.error, /sha 格式非法/);
});

test('sap_list_comments 返回评论', async () => {
  const payload = toolJson(await callTool('sap_list_comments', { submission_id: SUBMISSION_ID }));
  assert.equal(payload.total, 1);
  assert.equal(payload.items[0].comment_id, 'cmt_1');
});

test('sap_task_context 返回任务上下文', async () => {
  const payload = toolJson(await callTool('sap_task_context', { task_id: TASK_ID }));
  assert.equal(payload.task.task_id, TASK_ID);
  assert.equal(payload.degraded, false);
});

test('sap_health 调 /healthz', async () => {
  const payload = toolJson(await callTool('sap_health', {}));
  assert.equal(payload.ok, true);
  assert.ok(mock.requests.some((item) => item.path === '/sap-cloud/api/healthz'));
});

test('sap_list_feedback 返回分页与状态计数，超过 20 条时截断', async () => {
  const payload = toolJson(await callTool('sap_list_feedback', { project_id: 'prj_many_feedback' }));
  assert.equal(payload.total, 25);
  assert.equal(payload.items.length, 20);
  assert.equal(payload.limit, 20);
  assert.equal(payload.offset, 0);
  assert.equal(payload.truncated, true);
  assert.equal(payload.next_offset, 20);
  assert.equal(payload.counts.total, 25);
  assert.equal(payload.counts.new, 25);
  assert.equal(payload.items[0].feedback_id, 'fb_0');

  const call = mock.requests.find((item) => item.path === '/sap-cloud/api/feedback');
  assert.ok(call, 'Center 必须收到 /sap-cloud/api/feedback 请求');
  assert.equal(call.query.project_id, 'prj_many_feedback');
  assert.equal(call.query.limit, '20');
  assert.equal(call.headers['x-sap-command-id'], undefined, '只读工具不得带幂等键');
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
});

test('sap_list_feedback 透出筛选条件与偏移', async () => {
  const payload = toolJson(await callTool('sap_list_feedback', {
    project_id: PROJECT_ID,
    kind: 'bug',
    status: 'new',
    severity: 'normal',
    q: '分页',
    offset: 5,
  }));
  assert.equal(payload.offset, 5);
  assert.equal(payload.items.length, 1);
  assert.equal(payload.items[0].feedback_id, 'fb_1');
  const call = [...mock.requests].reverse().find((item) => item.path === '/sap-cloud/api/feedback');
  assert.equal(call.query.kind, 'bug');
  assert.equal(call.query.status, 'new');
  assert.equal(call.query.severity, 'normal');
  assert.equal(call.query.q, '分页');
  assert.equal(call.query.offset, '5');
});

test('写工具缺 SAP_AUTH_TOKEN 时返回 401 AUTH_REQUIRED', async () => {
  const session = spawnServer({ SAP_AUTH_TOKEN: '' });
  const before = mock.requests.length;
  try {
    const response = await callTool('sap_create_requirement', {
      project_id: PROJECT_ID,
      raw_text: '无凭据写入',
    }, session.client);
    const payload = assertFailure(response, { code: 'AUTH_REQUIRED', httpStatus: 401 });
    assert.match(payload.error, /SAP_AUTH_TOKEN/);
    const feedback = assertFailure(
      await callTool('sap_create_feedback', { kind: 'bug', title: '无凭据反馈' }, session.client),
      { code: 'AUTH_REQUIRED', httpStatus: 401 },
    );
    assert.match(feedback.error, /SAP_AUTH_TOKEN/);
    assert.equal(
      mock.requests.slice(before).some((item) => item.method === 'POST'),
      false,
      '缺凭据时不得发出写请求',
    );
  } finally {
    session.proc.kill();
    await new Promise((resolve) => session.proc.once('exit', resolve));
  }
});

test('环境变量没带 token 时从 SAP_AUTH_TOKEN_FILE 读', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-token-'));
  const file = path.join(dir, 'token');
  fs.writeFileSync(file, `${TOKEN}\n`, 'utf8');
  const session = spawnServer({ SAP_AUTH_TOKEN: '', SAP_TOKEN: '', SAP_AUTH_TOKEN_FILE: file });
  try {
    const response = await callTool('sap_create_requirement', {
      project_id: PROJECT_ID,
      raw_text: '文件通道写入',
      command_id: 'cmd_token_file',
    }, session.client);
    const payload = toolJson(response);
    // 拿到了身份，Center 才会真的发出 POST
    assert.notEqual(payload.code, 'AUTH_REQUIRED');
    assert.equal(payload.command_id, 'cmd_token_file');
  } finally {
    session.proc.kill();
    await new Promise((resolve) => session.proc.once('exit', resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('环境变量优先于 token 文件', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-token-'));
  const file = path.join(dir, 'token');
  // 文件里放一个明显不是当前 token 的值
  fs.writeFileSync(file, 'sap_wrong_token_from_file', 'utf8');
  const session = spawnServer({ SAP_AUTH_TOKEN_FILE: file });
  try {
    const response = await callTool('sap_create_requirement', {
      project_id: PROJECT_ID,
      raw_text: '环境变量优先',
    }, session.client);
    const payload = toolJson(response);
    assert.notEqual(payload.code, 'AUTH_REQUIRED');
    // 用的是环境变量里的 TOKEN，不是文件里的错值
    const sent = mock.requests.at(-1);
    assert.match(String(sent?.headers?.authorization || ''), new RegExp(TOKEN.slice(-8)));
  } finally {
    session.proc.kill();
    await new Promise((resolve) => session.proc.once('exit', resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('token 文件不存在时退回无凭据（只读仍可用，写入 401）', async () => {
  const session = spawnServer({
    SAP_AUTH_TOKEN: '',
    SAP_TOKEN: '',
    SAP_AUTH_TOKEN_FILE: path.join(os.tmpdir(), 'sap-definitely-not-here-token'),
  });
  try {
    const response = await callTool('sap_create_requirement', {
      project_id: PROJECT_ID,
      raw_text: '无文件也无环境变量',
    }, session.client);
    const payload = assertFailure(response, { code: 'AUTH_REQUIRED', httpStatus: 401 });
    assert.match(payload.error, /SAP_AUTH_TOKEN/);
  } finally {
    session.proc.kill();
    await new Promise((resolve) => session.proc.once('exit', resolve));
  }
});

test('sap_create_requirement 走 POST、带 command_id 并回传 body', async () => {
  const response = await callTool('sap_create_requirement', {
    project_id: PROJECT_ID,
    raw_text: '新增记忆面板',
    kind: 'feature',
    command_id: 'cmd_fixed_1',
  });
  const payload = toolJson(response);
  assert.equal(payload.command_id, 'cmd_fixed_1');
  assert.equal(payload.http_status, 201);
  assert.equal(payload.result.requirement_id, 'req_new');
  assert.equal(payload.result.status, 'submitted');
  const call = [...mock.requests].reverse().find((item) => item.method === 'POST' && item.path === '/sap-cloud/api/requirements');
  assert.ok(call, '必须发出 POST /sap-cloud/api/requirements');
  assert.equal(call.body.raw_text, '新增记忆面板');
  assert.equal(call.body.author, ACTOR_ID, 'author 缺省取 SAP_ACTOR_ID');
  assert.equal(call.headers['x-sap-command-id'], 'cmd_fixed_1');
});

test('sap_create_requirement 拒绝非 submitted 状态', async () => {
  const payload = assertFailure(
    await callTool('sap_create_requirement', { project_id: PROJECT_ID, raw_text: 'x', status: 'confirmed' }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(payload.error, /submitted/);
});

test('sap_create_task 校验 serves_item_ids 存在', async () => {
  const ok = await callTool('sap_create_task', {
    project_id: PROJECT_ID,
    purpose: '修登录跳转',
    done_when: ['回到上一页'],
    serves_item_ids: ['item_1'],
  });
  assert.equal(toolJson(ok).result.task_id, 'task_new');
  const call = [...mock.requests].reverse().find((item) => item.method === 'POST' && item.path === '/sap-cloud/api/tasks');
  assert.equal(call.body.purpose, '修登录跳转');
  assert.deepEqual(call.body.done_when, ['回到上一页']);
  assert.equal(call.body.created_by, ACTOR_ID);

  const bad = assertFailure(
    await callTool('sap_create_task', {
      project_id: PROJECT_ID,
      purpose: 'x',
      done_when: ['y'],
      serves_item_ids: ['item_missing'],
    }),
    { code: 'TRUNK_ITEM_NOT_FOUND', httpStatus: 404 },
  );
  assert.match(bad.error, /item_missing/);
});

test('sap_submit 走任务提交路由', async () => {
  const payload = toolJson(await callTool('sap_submit', {
    task_id: TASK_ID,
    claim_id: 'clm_1',
    commit_refs: ['deadbeef'],
    summary: '修好了',
  }));
  assert.equal(payload.result.submission_id, SUBMISSION_ID);
  const call = [...mock.requests].reverse().find((item) => item.path === '/sap-cloud/api/tasks/task_1/submissions');
  assert.ok(call, '提交必须打到 /tasks/:id/submissions');
  assert.equal(call.body.submitted_by, ACTOR_ID);
  assert.deepEqual(call.body.commit_refs, ['deadbeef']);
  assert.ok(call.headers['x-sap-command-id']);
});

test('sap_review 人员主体可写入', async () => {
  const payload = toolJson(await callTool('sap_review', {
    submission_id: SUBMISSION_ID,
    reviewer_id: 'act_reviewer',
    conclusion: 'confirm',
    criterion_results: [{ criterion: '回到上一页', result: 'pass', evidence: '测试通过' }],
  }));
  assert.equal(payload.result.review_id, 'rev_1');
  const call = [...mock.requests].reverse().find((item) => item.path === '/sap-cloud/api/submissions/sub_1/review');
  assert.ok(call, '评审必须打到 /submissions/:id/review');
  assert.equal(call.body.reviewer_id, 'act_reviewer');
  assert.equal(call.body.conclusion, 'confirm');
});

test('sap_review 对 agent 主体返回 403 HUMAN_ACTION_REQUIRED', async () => {
  const before = mock.requests.length;
  const payload = assertFailure(
    await callTool('sap_review', {
      submission_id: SUBMISSION_ID,
      reviewer_id: 'act_agent_1',
      conclusion: 'confirm',
      criterion_results: [{ criterion: '回到上一页', result: 'pass' }],
    }),
    { code: 'HUMAN_ACTION_REQUIRED', httpStatus: 403 },
  );
  assert.match(payload.error, /agent/);
  assert.equal(
    mock.requests.slice(before).some((item) => item.method === 'POST' && item.path.endsWith('/review')),
    false,
    'agent 评审不得发到 Center 写成确认',
  );
});

test('sap_add_comment 追加评论并校验长度', async () => {
  const payload = toolJson(await callTool('sap_add_comment', {
    submission_id: SUBMISSION_ID,
    body: '补一句证据',
  }));
  assert.equal(payload.result.comment.comment_id, 'cmt_new');
  const call = [...mock.requests].reverse().find((item) => item.path === '/sap-cloud/api/submissions/sub_1/comments');
  assert.equal(call.body.author_id, ACTOR_ID);
  assert.equal(call.body.body, '补一句证据');

  const tooLong = assertFailure(
    await callTool('sap_add_comment', { submission_id: SUBMISSION_ID, body: 'x'.repeat(4001) }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(tooLong.error, /4000/);
});

test('sap_quick_change 校验 kind 白名单', async () => {
  const payload = toolJson(await callTool('sap_quick_change', {
    project_id: PROJECT_ID,
    title: '修一下登录跳转',
    kind: 'bug',
    done_when: ['回到上一页'],
  }));
  assert.equal(payload.result.requirement.requirement_id, 'req_q');
  const call = [...mock.requests].reverse().find((item) => item.path === '/sap-cloud/api/quick-changes');
  assert.equal(call.body.kind, 'bug');
  assert.equal(call.body.actor_id, ACTOR_ID);

  const bad = assertFailure(
    await callTool('sap_quick_change', { project_id: PROJECT_ID, title: 'x', kind: ' refactor ', done_when: ['y'] }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(bad.error, /kind/);
});

test('sap_create_feedback 走 POST、带 Bearer 与 command_id', async () => {
  const response = await callTool('sap_create_feedback', {
    kind: 'bug',
    title: '加载更多后重复一行',
    project_id: PROJECT_ID,
    body: '第 2 页重复第 1 页最后一行',
    expected: '不重复',
    actual: '重复一行',
    steps: '1. 打开评审列表\n2. 点击加载更多',
    page_url: '/sap-cloud/project/prj_demo/reviews',
    browser: 'Chrome 131 / Windows 11',
    app_version: '0.1.0',
    severity: 'high',
    tags: ['review-list', 'pagination'],
    command_id: 'cmd_fb_1',
  });
  const payload = toolJson(response);
  assert.equal(payload.command_id, 'cmd_fb_1');
  assert.equal(payload.http_status, 201);
  assert.equal(payload.result.feedback_id, 'fb_new');
  assert.equal(payload.result.status, 'new');

  const call = [...mock.requests].reverse().find((item) => item.method === 'POST' && item.path === '/sap-cloud/api/feedback');
  assert.ok(call, '必须发出 POST /sap-cloud/api/feedback');
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(call.headers['x-sap-protocol-version'], '1');
  assert.equal(call.headers['x-sap-command-id'], 'cmd_fb_1');
  assert.equal(call.body.kind, 'bug');
  assert.equal(call.body.title, '加载更多后重复一行');
  assert.equal(call.body.project_id, PROJECT_ID);
  assert.equal(call.body.actor_id, ACTOR_ID, 'actor_id 缺省取 SAP_ACTOR_ID');
  assert.equal(call.body.severity, 'high');
  assert.equal(call.body.source, 'mcp', 'source 默认 mcp');
  assert.deepEqual(call.body.tags, ['review-list', 'pagination']);
});

test('sap_create_feedback 校验 kind / severity / 长度', async () => {
  const badKind = assertFailure(
    await callTool('sap_create_feedback', { kind: ' refactor ', title: 'x' }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(badKind.error, /kind/);

  const badSeverity = assertFailure(
    await callTool('sap_create_feedback', { kind: 'bug', title: 'x', severity: 'urgent' }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(badSeverity.error, /severity/);

  const tooLong = assertFailure(
    await callTool('sap_create_feedback', { kind: 'bug', title: 'x'.repeat(201) }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(tooLong.error, /200/);

  const noTitle = assertFailure(
    await callTool('sap_create_feedback', { kind: 'bug' }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(noTitle.error, /title/);
});

test('未知工具返回 isError + 中文提示', async () => {
  const payload = assertFailure(await callTool('sap_nope', {}), { code: 'TOOL_NOT_FOUND', httpStatus: 404 });
  assert.match(payload.error, /未知工具：sap_nope/);
  assert.match(payload.error, /sap_today/);
});

test('Center 错误映射为 isError + { code, error, http_status }', async () => {
  const payload = assertFailure(await callTool('sap_today', { project_id: 'prj_missing' }), {
    code: 'PROJECT_NOT_FOUND',
    httpStatus: 404,
  });
  assert.match(payload.error, /Center 返回错误（404 PROJECT_NOT_FOUND）/);
  assert.match(payload.error, /项目不存在：prj_missing/);
});

test('缺少必填参数返回 isError + 中文错误', async () => {
  const payload = assertFailure(await callTool('sap_search', {}), { code: 'INVALID_ARGUMENT', httpStatus: 400 });
  assert.match(payload.error, /缺少必填参数：q/);

  const task = assertFailure(
    await callTool('sap_create_task', { project_id: PROJECT_ID, purpose: 'x', done_when: [] }),
    { code: 'INVALID_ARGUMENT', httpStatus: 400 },
  );
  assert.match(task.error, /done_when/);
});

test('非法 JSON 返回 -32700', async () => {
  client.sendRaw('{not json');
  const response = await client.next();
  assert.equal(response.jsonrpc, '2.0');
  assert.equal(response.error.code, -32700);
  assert.match(response.error.message, /合法 JSON/);
});

test('未实现方法返回 -32601', async () => {
  const response = await request('resources/list');
  assert.equal(response.error.code, -32601);
  assert.match(response.error.message, /resources\/list/);
});

test('运行期 stderr 没有异常输出', async () => {
  assert.equal(client.stderrText(), '');
});
