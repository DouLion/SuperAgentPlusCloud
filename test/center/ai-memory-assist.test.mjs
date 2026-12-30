// Center AI 记忆协同测试：接手简报 + 按记忆找回需求。
// 用假 fetch 验证：只引用给出的记忆、真实缺失必须说未记录、建议留档、不改编业务状态。
// 运行：node --test test/center/ai-memory-assist.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  openStoreAsync,
  createProject,
  createRequirement,
  createTask,
  getRequirement,
  openTask,
  claimTask,
  createSubmission,
  createReview,
  listAiSuggestions,
} from '../../center/src/store.mjs';
import { createRepository } from '../../center/src/db/repositories.mjs';
import {
  briefRequirement,
  chatWithMemory,
  findRequirementsByMemory,
  gatherRequirementMemory,
} from '../../center/src/ai/memory-assist.mjs';
import { createToolRuntime } from '../../center/src/ai/tool-registry.mjs';
import { runToolLoop } from '../../center/src/ai/tool-loop.mjs';
import { createServer } from '../../center/src/server.mjs';
import { testSettings } from '../../test/center/setup-env.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const dbPath = path.join(os.tmpdir(), `sap-memory-assist-test-${process.pid}-${Date.now()}.db`);
const ENV_KEYS = ['SAP_LLM_BASE_URL', 'SAP_LLM_API_KEY', 'SAP_LLM_MODEL', 'SAP_LLM_TIMEOUT_MS'];
const originalEnv = {};
const originalFetch = globalThis.fetch;
const ISOLATED_CONFIG = path.join(os.tmpdir(), `sap-memory-assist-config-${process.pid}.json`);

let db;
let requirement;
let doneTask;
let doneSubmission;
let openTaskRow;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
  originalEnv.SAP_CONFIG_PATH = process.env.SAP_CONFIG_PATH;
  process.env.SAP_CONFIG_PATH = ISOLATED_CONFIG;
  fs.rmSync(ISOLATED_CONFIG, { force: true });

  const project = createProject(db, { name: 'AI 记忆协同项目' });
  requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '希望首页增加导出按钮 E2E-X9',
    author: null,
    claimed_level: 'L2',
  });

  doneTask = openTask(db, createTask(db, {
    project_id: project.project_id,
    requirement_id: requirement.requirement_id,
    purpose: '首页增加导出按钮',
    done_when: ['导出按钮出现在首页'],
    created_by: 'pm',
  }).task_id);
  claimTask(db, doneTask.task_id, 'dev_a');
  doneSubmission = createSubmission(db, {
    task_id: doneTask.task_id,
    commit_refs: ['repo@abc123'],
    summary: '已加导出按钮',
    self_test: '手点通过',
    submitted_by: 'dev_a',
  });
  createReview(db, {
    submission_id: doneSubmission.submission_id,
    reviewer_id: 'review_b',
    conclusion: 'confirm',
    criterion_results: [{ criterion: '导出按钮出现在首页', result: '通过', evidence: '截图' }],
  });

  openTaskRow = openTask(db, createTask(db, {
    project_id: project.project_id,
    requirement_id: requirement.requirement_id,
    purpose: '补充导出日志',
    done_when: ['导出日志记录操作人和时间'],
    created_by: 'pm',
  }).task_id);
});

test.after(async () => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  if (originalEnv.SAP_CONFIG_PATH === undefined) delete process.env.SAP_CONFIG_PATH;
  else process.env.SAP_CONFIG_PATH = originalEnv.SAP_CONFIG_PATH;
  fs.rmSync(ISOLATED_CONFIG, { force: true });
  globalThis.fetch = originalFetch;
  db.close();
  fs.rmSync(dbPath, { force: true });
});

test.afterEach(async () => {
  globalThis.fetch = originalFetch;
});

function configureModel() {
  testSettings['llm.base_url'] = 'https://llm.example';
  testSettings['llm.api_key'] = 'test-key';
  testSettings['llm.model'] = 'test-model';
}

function unconfigureModel() {
  testSettings['llm.base_url'] = '';
  testSettings['llm.api_key'] = '';
  testSettings['llm.model'] = 'deepseek-chat';
  testSettings['llm.timeout_ms'] = 30000;
}

function mockModel(handler) {
  globalThis.fetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    const result = handler({ url: String(url), body });
    return new Response(JSON.stringify(result.body ?? {}), {
      status: result.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };
}

function contentResponse(content) {
  return { body: { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] } };
}

test('记忆上下文：把需求/任务/认领/提交/评审按层串起来，未记录的提出人明说未记录', async () => {
  const { items } = gatherRequirementMemory(db, requirement.requirement_id);
  const refs = items.map((item) => item.ref);
  assert.ok(refs.includes(`authority:${requirement.requirement_id}`));
  assert.ok(refs.includes(`authority:${doneTask.task_id}`));
  assert.ok(refs.includes(`authority:${openTaskRow.task_id}`));
  assert.ok(refs.includes(`evidence:${doneSubmission.submission_id}`));
  assert.ok(refs.some((ref) => ref.startsWith('coordination:')));
  assert.ok(refs.some((ref) => ref.startsWith('evidence:rev_')));

  const self = items.find((item) => item.ref === `authority:${requirement.requirement_id}`);
  assert.ok(self.text.includes('提出人（author 字段）：未记录'));
  assert.ok(self.text.includes('来源（source_ref 字段）：未记录'));

  const layers = new Set(items.map((item) => item.layer));
  assert.ok(layers.has('authority'));
  assert.ok(layers.has('evidence'));
  assert.ok(layers.has('coordination'));
});

test('接手简报：模型输出带引用校验，落 ai_suggestions，不改变业务状态', async () => {
  configureModel();
  const before = getRequirement(db, requirement.requirement_id);
  let captured;

  mockModel((request) => {
    captured = request.body;
    return contentResponse({
      headline: '进行中：导出按钮已确认，导出日志还没做',
      completion: 'in_progress',
      answer: '这条需求要求首页增加导出按钮。提出人未记录。按钮已提交并评审通过，导出日志任务还没完成。',
      requestor: { name: '未记录', status: 'not_recorded', evidence_refs: [] },
      points: [
        { kind: 'asked', text: '首页要增加导出按钮', refs: [`authority:${requirement.requirement_id}`] },
        { kind: 'done', text: '导出按钮已提交、评审确认通过', refs: [`authority:${doneTask.task_id}`, `evidence:${doneSubmission.submission_id}`] },
        { kind: 'remaining', text: '补充导出日志任务尚未完成', refs: [`authority:${openTaskRow.task_id}`] },
      ],
      unknowns: [{
        question: '这个需求是谁提的？',
        why: '需求记录的 author 与 source_ref 都是未记录',
        check: '向项目负责人确认后在需求详情补录提出人',
      }],
      next_steps: [{ action: '继续完成「补充导出日志」任务', refs: [`authority:${openTaskRow.task_id}`] }],
    });
  });

  const { suggestion, brief } = await briefRequirement(db, requirement.requirement_id);

  const promptText = JSON.stringify(captured.messages);
  assert.ok(promptText.includes('希望首页增加导出按钮 E2E-X9'));
  assert.ok(promptText.includes('提出人（author 字段）：未记录'));
  assert.ok(promptText.includes(doneTask.purpose));

  assert.equal(suggestion.kind, 'memory_brief');
  assert.equal(suggestion.requirement_id, requirement.requirement_id);
  assert.equal(brief.completion, 'in_progress');
  assert.equal(brief.requestor.name, '未记录');
  assert.equal(brief.requestor.status, 'not_recorded');
  assert.ok(brief.sources.length >= 3);
  assert.ok(brief.sources.some((one) => one.ref === `authority:${doneTask.task_id}`));
  assert.ok(brief.context.layers.some((one) => one.id === 'authority'));

  // 建议只是建议：需求状态、任务状态都没变
  const after = getRequirement(db, requirement.requirement_id);
  assert.equal(after.status, before.status);
  assert.equal(after.final_level, before.final_level);
  assert.equal(listAiSuggestions(db, { requirement_id: requirement.requirement_id, kind: 'memory_brief' }).length, 1);
});

test('接手简报：编造引用被拒（AI_BAD_RESPONSE），原文留档，不污染业务状态', async () => {
  configureModel();
  mockModel(() => contentResponse({
    headline: '已全部实现',
    completion: 'done',
    answer: '都做完了。',
    requestor: { name: '张三', status: 'found', evidence_refs: [`authority:${requirement.requirement_id}`] },
    points: [
      { kind: 'asked', text: '首页增加导出按钮', refs: ['authority:task_not_in_context'] },
    ],
    unknowns: [],
    next_steps: [],
  }));

  await assert.rejects(
    () => briefRequirement(db, requirement.requirement_id),
    (error) => error.code === 'AI_BAD_RESPONSE' && /未提供的记忆/.test(error.message),
  );

  const archive = listAiSuggestions(db, { requirement_id: requirement.requirement_id, kind: 'memory_brief' })
    .filter((one) => one.payload && one.payload.error);
  assert.ok(archive.length >= 1);
  assert.ok(archive.at(-1).raw_response.includes('已全部实现'));
});

test('按记忆找回：自然语言 → 候选需求 + 模型判断 + 引用校验 + 留档', async () => {
  configureModel();
  let captured;
  mockModel((request) => {
    captured = request.body;
    return contentResponse({
      answer: '记忆里找到一条相关需求：「希望首页增加导出按钮 E2E-X9」。提出人未记录。按钮已完成，导出日志还没做。',
      matches: [{
        requirement_id: requirement.requirement_id,
        relation: 'in_progress',
        confidence: 'high',
        reason: '任务「首页增加导出按钮」已提交并评审通过，另有任务未完成',
        evidence_refs: [`authority:${doneTask.task_id}`, `evidence:${doneSubmission.submission_id}`],
      }],
      uncertainties: ['需求没有记录提出人'],
    });
  });

  const result = await findRequirementsByMemory(db, {
    project_id: requirement.project_id,
    q: '那个首页导出按钮的事是不是已经做过了',
  });

  assert.equal(result.ai_used, true);
  assert.ok(result.candidates.some((one) => one.requirement_id === requirement.requirement_id));
  assert.equal(result.result.matches[0].requirement_id, requirement.requirement_id);
  assert.equal(result.result.matches[0].relation, 'in_progress');
  assert.ok(result.result.matches[0].evidence_refs.includes(`authority:${doneTask.task_id}`));
  assert.ok(result.result.matches[0].href.includes(requirement.requirement_id));

  const promptText = JSON.stringify(captured.messages);
  assert.ok(promptText.includes('那个首页导出按钮的事是不是已经做过了'));
  assert.ok(promptText.includes(requirement.requirement_id));
  assert.ok(promptText.includes('提出人（author 字段）：未记录'));

  const saved = listAiSuggestions(db, { project_id: requirement.project_id, kind: 'memory_lookup' });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].payload.result.matches[0].requirement_id, requirement.requirement_id);
});

test('按记忆找回：找不到候选不调模型；未配置模型仍返回关键词候选', async () => {
  unconfigureModel();
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error('不应该调用模型');
  };

  const none = await findRequirementsByMemory(db, {
    project_id: requirement.project_id,
    q: '完全不存在的量子引擎需求 zzzqqq',
  });
  assert.equal(none.ai_used, false);
  assert.equal(none.candidates.length, 0);
  assert.equal(called, false);

  const configured = await findRequirementsByMemory(db, {
    project_id: requirement.project_id,
    q: '首页导出按钮是不是做过了',
  });
  assert.equal(configured.ai_used, false);
  assert.ok(configured.candidates.length > 0);
  assert.equal(configured.result, null);
  assert.match(configured.message, /未配置模型/);
  assert.equal(called, false);
});

test('HTTP：未配置模型时简报返回 503，找回缺描述返回 400', async () => {
  unconfigureModel();
  const server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const brief = await originalFetch(`${base}/requirements/${requirement.requirement_id}/memory-brief`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(brief.status, 503);
    assert.equal((await brief.json()).code, 'AI_NOT_CONFIGURED');

    const missing = await originalFetch(`${base}/memory/assist/find`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project_id: requirement.project_id, q: '' }),
    });
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).code, 'MEMORY_QUERY_REQUIRED');

    const found = await originalFetch(`${base}/memory/assist/find`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project_id: requirement.project_id, q: '首页导出按钮' }),
    });
    assert.equal(found.status, 200);
    const body = await found.json();
    assert.ok(body.candidates.length > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('记忆问答：多轮对话带历史，回答引用可核对，落 ai_suggestions', async () => {
  configureModel();
  let captured;
  mockModel((request) => {
    captured = request.body;
    return contentResponse({
      answer: '「补充导出日志」目前还没有负责人，任务状态是 open。需要有人在任务板认领后推进。',
      used_refs: [`authority:${openTaskRow.task_id}`],
    });
  });

  const result = await chatWithMemory(db, {
    project_id: requirement.project_id,
    messages: [
      { role: 'user', content: '首页导出按钮的需求做到哪了？' },
      { role: 'assistant', content: '导出按钮已完成，导出日志还没做。' },
      { role: 'user', content: '那导出日志现在是谁负责？' },
    ],
  });

  const promptText = JSON.stringify(captured.messages);
  assert.ok(promptText.includes('首页导出按钮的需求做到哪了？'));
  assert.ok(promptText.includes('那导出日志现在是谁负责？'));
  assert.ok(promptText.includes(openTaskRow.purpose));
  assert.ok(promptText.includes('【相关记忆材料'));

  assert.match(result.answer, /没有负责人/);
  assert.deepEqual(result.used_refs, [`authority:${openTaskRow.task_id}`]);
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].ref, `authority:${openTaskRow.task_id}`);
  assert.equal(result.context.scope, 'project');
  assert.equal(result.context.project.name, 'AI 记忆协同项目');
  assert.ok(result.context.memory.layers.some((one) => one.id === 'authority'));
  assert.equal(result.model, 'test-model');

  const saved = listAiSuggestions(db, { project_id: requirement.project_id, kind: 'memory_chat' });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].payload.used_refs[0], `authority:${openTaskRow.task_id}`);
});

test('记忆问答：编造引用被拒并留档；没有消息时 400；未配置模型时 503', async () => {
  configureModel();
  mockModel(() => contentResponse({
    answer: '我编了一个不存在的任务。',
    used_refs: ['authority:task_not_in_context'],
  }));
  await assert.rejects(
    () => chatWithMemory(db, {
      project_id: requirement.project_id,
      messages: [{ role: 'user', content: '首页导出按钮谁做的？' }],
    }),
    (error) => error.code === 'AI_BAD_RESPONSE' && /未提供的记忆/.test(error.message),
  );
  const archive = listAiSuggestions(db, { project_id: requirement.project_id, kind: 'memory_chat' })
    .filter((one) => one.payload && one.payload.error);
  assert.ok(archive.length >= 1);

  await assert.rejects(
    () => chatWithMemory(db, { project_id: requirement.project_id, messages: [] }),
    (error) => error.code === 'MEMORY_CHAT_MESSAGE_REQUIRED',
  );

  unconfigureModel();
  await assert.rejects(
    () => chatWithMemory(db, {
      project_id: requirement.project_id,
      messages: [{ role: 'user', content: '首页导出按钮谁做的？' }],
    }),
    (error) => error.code === 'AI_NOT_CONFIGURED',
  );
});

test('记忆问答：模型调用工具 → 工具结果回灌 → 用工具发现的真实对象引用回答', async () => {
  configureModel();
  const turns = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    turns.push(body);
    const message = turns.length === 1
      ? {
        role: 'assistant',
        content: '',
        tool_calls: [{
          id: 'call_1',
          type: 'function',
          function: { name: 'fake_lookup', arguments: JSON.stringify({ q: '卡住的事' }) },
        }],
      }
      : {
        role: 'assistant',
        content: JSON.stringify({
          answer: '查到了：首页导出按钮已经完成。',
          used_refs: [`authority:${doneTask.task_id}`],
        }),
      };
    return new Response(JSON.stringify({ choices: [{ message }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const seen = [];
  const runtime = {
    definitions: [{
      type: 'function',
      function: {
        name: 'fake_lookup',
        description: 'fake tool',
        parameters: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] },
      },
    }],
    notes: [],
    async execute(name, args) {
      seen.push({ name, args });
      return { ok: true, data: { items: [{ id: doneTask.task_id, purpose: doneTask.purpose }] } };
    },
    close() {},
  };

  const result = await chatWithMemory(db, {
    project_id: requirement.project_id,
    messages: [{ role: 'user', content: '现在有哪些事情卡住了？' }],
  }, { toolRuntime: runtime });

  assert.equal(turns.length, 2);
  assert.deepEqual(seen, [{ name: 'fake_lookup', args: { q: '卡住的事' } }]);
  assert.ok(turns[0].tools.some((tool) => tool.function.name === 'fake_lookup'));
  const toolMessage = turns[1].messages.find((message) => message.role === 'tool');
  assert.ok(toolMessage);
  assert.equal(toolMessage.tool_call_id, 'call_1');
  assert.ok(toolMessage.content.includes(doneTask.task_id));

  assert.match(result.answer, /首页导出按钮/);
  assert.deepEqual(result.used_refs, [`authority:${doneTask.task_id}`]);
  assert.equal(result.sources[0].ref, `authority:${doneTask.task_id}`);
  assert.equal(result.tool_steps.length, 1);
  assert.equal(result.tool_steps[0].name, 'fake_lookup');
  assert.equal(result.tool_steps[0].ok, true);
  assert.equal(result.tool_steps[0].summary, '1 条结果');

  const saved = listAiSuggestions(db, { project_id: requirement.project_id, kind: 'memory_chat' }).at(-1);
  assert.equal(saved.payload.tool_steps[0].name, 'fake_lookup');
  assert.equal(saved.payload.used_refs[0], `authority:${doneTask.task_id}`);
});

test('工具注册表：真实 MCP 只读工具可查 Center；git 工具可读仓库；写工具不暴露', {
  skip: !fs.existsSync(path.join(REPO_ROOT, '.git')),
}, async () => {
  unconfigureModel();
  createRepository(db, {
    project_id: requirement.project_id,
    name: 'self',
    url: `file://${REPO_ROOT}`,
    local_path: REPO_ROOT,
  });
  const server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let runtime;
  try {
    runtime = await createToolRuntime({
      db,
      projectId: requirement.project_id,
      centerUrl: base,
      actorId: 'legacy',
    });
    assert.deepEqual(runtime.notes, []);
    const names = runtime.definitions.map((one) => one.function.name);
    assert.ok(names.includes('sap_search'));
    assert.ok(names.includes('sap_project_context'));
    assert.ok(names.includes('repo_log'));
    assert.ok(!names.includes('sap_create_requirement'));
    assert.ok(!names.includes('sap_review'));

    // 模型传别的 project_id 也会被强制改回当前项目
    const search = await runtime.execute('sap_search', {
      q: '导出按钮',
      project_id: 'prj_other_project',
    });
    assert.equal(search.ok, true, search.error);
    assert.ok(JSON.stringify(search.data).includes(requirement.requirement_id));

    const repos = await runtime.execute('repo_list', {});
    const repository = repos.data.repositories.find((one) => one.name === 'self');
    assert.ok(repository);
    assert.equal(repository.local_available, true);
    assert.equal(Object.hasOwn(repository, 'local_path'), false);

    const log = await runtime.execute('repo_log', { repository_id: repository.repository_id, limit: 3 });
    assert.equal(log.ok, true, log.error);
    assert.ok(log.data.commits.length > 0);
    assert.ok(log.data.commits[0].sha);

    const file = await runtime.execute('repo_read_file', {
      repository_id: repository.repository_id,
      path: 'package.json',
    });
    assert.equal(file.ok, true, file.error);
    assert.ok(file.data.content.includes('superagentplus-cloud'));

    const grep = await runtime.execute('repo_search', {
      repository_id: repository.repository_id,
      q: 'center',
    });
    assert.equal(grep.ok, true, grep.error);
    assert.ok(grep.data.matches.length > 0);

    // 越权：别的项目仓库不存在时不能读取
    const forbidden = await runtime.execute('repo_log', { repository_id: 'repo_not_here' });
    assert.equal(forbidden.ok, false);
  } finally {
    runtime?.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('工具循环到上限后强制收尾（不 502），过程步骤仍保留', async () => {
  configureModel();
  let requests = 0;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    requests += 1;
    const message = body.tools && body.tools.length
      ? {
        role: 'assistant',
        content: '',
        tool_calls: [{
          id: `call_${requests}`,
          type: 'function',
          function: { name: 'ping', arguments: '{}' },
        }],
      }
      : { role: 'assistant', content: JSON.stringify({ answer: '至少查到了 ping 结果。', used_refs: [] }) };
    return new Response(JSON.stringify({ choices: [{ message }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  const result = await runToolLoop({
    messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'q' }],
    tools: [{
      type: 'function',
      function: { name: 'ping', description: 'p', parameters: { type: 'object', properties: {} } },
    }],
    executeTool: async () => ({ ok: true, data: { pong: 1 } }),
    maxRounds: 2,
    maxCalls: 5,
  });
  assert.equal(result.exhausted, true);
  assert.equal(result.steps.length, 2);
  assert.equal(requests, 3);
  assert.match(result.content, /至少查到了/);
});
