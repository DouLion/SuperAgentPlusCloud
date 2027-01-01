// 自我改进第一版：工具失败 → 结构化反思 → 重试 → 沉淀。
// 全部用注入的假 chatTurn，不碰真实模型与网络；沉淀只测注入钩子与内存兜底（不连库）。
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { runToolLoop } from '../../center/src/ai/tool-loop.mjs';
import {
  classifyToolError,
  clearReflectionRecords,
  reflectionSuggestionKind,
  summarizeArgumentsForRecord,
  takeReflectionRecords,
} from '../../center/src/ai/tool-reflection.mjs';

const SYSTEM = { role: 'system', content: '你是助手' };
const USER = { role: 'user', content: '帮我查一下' };

function toolCall(id, name, args) {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } };
}

const DEF = (name) => ({
  type: 'function',
  function: { name, description: name, parameters: { type: 'object', properties: {} } },
});

/** 从最新消息往前找第一条 tool 消息（模型看到的那条）。 */
function lastToolMessage(messages) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'tool') return messages[index];
  }
  return null;
}

test('失败 → 模型看到结构化反思 → 改参数重试成功', async () => {
  const executed = [];
  const fedBack = [];
  let turn = 0;

  const chatTurn = async ({ messages }) => {
    turn += 1;
    if (turn === 1) {
      return { message: { role: 'assistant', content: '', tool_calls: [toolCall('c1', 'repo_read_file', { path: 'a.mjs' })] } };
    }
    if (turn === 2) {
      fedBack.push(String(lastToolMessage(messages)?.content ?? ''));
      return {
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [toolCall('c2', 'repo_read_file', { repository_id: 'r1', path: 'a.mjs' })],
        },
      };
    }
    return { message: { role: 'assistant', content: '{"answer":"读到 a.mjs"}' } };
  };

  const result = await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('repo_read_file')],
    executeTool: async (name, args) => {
      executed.push([name, args]);
      if (!args.repository_id) {
        return {
          ok: false,
          code: 'AI_TOOL_ARGUMENT_REQUIRED',
          error: 'repo_read_file 需要 repository_id（先用 repo_list 查）',
        };
      }
      return { ok: true, data: { path: args.path, bytes: 12 } };
    },
    chatTurn,
  });

  assert.equal(executed.length, 2, '失败一次 + 修正参数后再执行一次');
  assert.equal(turn, 3, '失败后重试成功，模型给出最终回答');
  assert.equal(result.content, '{"answer":"读到 a.mjs"}');

  assert.equal(result.steps.length, 2);
  assert.equal(result.steps[0].ok, false);
  assert.equal(result.steps[0].code, 'AI_TOOL_ARGUMENT_REQUIRED');
  assert.equal(result.steps[0].category, '参数错误');
  assert.match(result.steps[0].retry_hint, /修正参数/);
  assert.equal(result.steps[1].ok, true);
  assert.equal(result.steps[1].recovered, true, '失败过的工具这次成功 → 标记恢复');

  assert.match(fedBack[0], /结构化反思/);
  assert.match(fedBack[0], /参数错误/);
  assert.match(fedBack[0], /AI_TOOL_ARGUMENT_REQUIRED/);
  assert.match(fedBack[0], /next_step/);
  assert.doesNotMatch(result.content, /结构化反思/, '反思不进最终回答');

  assert.deepEqual(result.reflections, [], '恢复了、且同类失败只出现一次 → 默认不记');
});

test('第二次完全相同的 tool+args 被拦截，不再执行', async () => {
  const executed = [];
  let turn = 0;
  let toolMessages = [];

  const chatTurn = async ({ messages }) => {
    turn += 1;
    if (turn === 1 || turn === 2) {
      return { message: { role: 'assistant', content: '', tool_calls: [toolCall(`c${turn}`, 'sap_health', {})] } };
    }
    toolMessages = messages.filter((item) => item.role === 'tool').map((item) => String(item.content));
    return { message: { role: 'assistant', content: '收尾回答' } };
  };

  const result = await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('sap_health')],
    executeTool: async (name, args) => {
      executed.push([name, args]);
      return { ok: true, data: { status: 'ok' } };
    },
    chatTurn,
  });

  assert.equal(executed.length, 1, '第二次相同调用不得再执行');
  assert.equal(result.steps.length, 2);
  assert.equal(result.steps[1].ok, false);
  assert.equal(result.steps[1].blocked, 'duplicate_call');
  assert.match(result.steps[1].error, /拦截/);
  assert.ok(toolMessages.some((text) => text.includes('重复调用')), '回灌给模型的是「重复调用」反思');
  assert.equal(result.content, '收尾回答');
});

test('连续失败超过上限：停止重试并给出收尾回答（不抛异常）', async () => {
  const executed = [];
  let turn = 0;

  const chatTurn = async ({ messages, tools }) => {
    turn += 1;
    if (!tools || tools.length === 0) {
      return { message: { role: 'assistant', content: '（收尾）三次都查不到，建议先确认仓库是否已同步。' } };
    }
    return { message: { role: 'assistant', content: '', tool_calls: [toolCall(`c${turn}`, 'repo_log', { repository_id: `r${turn}` })] } };
  };

  const result = await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('repo_log')],
    executeTool: async (name, args) => {
      executed.push([name, args]);
      return { ok: false, code: 'REPOSITORY_NOT_FOUND', error: `仓库不存在：${args.repository_id}` };
    },
    chatTurn,
    maxRetries: 3,
  });

  assert.equal(executed.length, 3, '到上限就不再调用工具');
  assert.equal(result.aborted, true);
  assert.match(result.content, /收尾/);
  assert.equal(result.steps.length, 3);
  assert.equal(result.steps.every((step) => step.ok === false), true);

  assert.equal(result.reflections.length, 3, '三次未恢复的失败都沉淀');
  assert.equal(result.reflections.every((record) => record.status === 'unrecovered'), true);
  assert.equal(result.reflections.every((record) => record.category === 'not_found'), true);
  assert.equal(result.reflections[0].category_label, '未找到');
});

test('未恢复的失败沉淀一条记录（脱敏 + 注入钩子）', async () => {
  const captured = [];
  let turn = 0;

  const chatTurn = async () => {
    turn += 1;
    if (turn === 1) {
      return {
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [toolCall('c1', 'sap_db_query', { sql: 'select 1', token: 'sk-secret-123', endpoint: '' })],
        },
      };
    }
    return { message: { role: 'assistant', content: '{"answer":"没查到数据"}' } };
  };

  const result = await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('sap_db_query')],
    executeTool: async () => ({ ok: false, code: 'DATA_PARAM_REQUIRED', error: '缺少路径参数：endpoint' }),
    chatTurn,
    recordReflection: (record) => captured.push(record),
    reflectionContext: { session_id: 'ses_demo' },
  });

  assert.equal(result.content, '{"answer":"没查到数据"}');
  assert.equal(captured.length, 1);
  const [record] = captured;
  assert.equal(record.tool, 'sap_db_query');
  assert.equal(record.code, 'DATA_PARAM_REQUIRED');
  assert.equal(record.category, 'argument');
  assert.equal(record.status, 'unrecovered');
  assert.equal(record.source, 'tool_loop');
  assert.equal(record.session_id, 'ses_demo');
  assert.ok(record.created_at);
  assert.ok(record.suggestion, '记录里带建议的下一步');
  assert.match(record.args_summary, /\[已脱敏\]/, 'token 字段脱敏');
  assert.doesNotMatch(JSON.stringify(record), /sk-secret-123/, '不写明文密钥');
});

test('没有注入 sink 时失败记录进内存，可取走', async () => {
  clearReflectionRecords();
  let turn = 0;
  const chatTurn = async () => {
    turn += 1;
    if (turn === 1) {
      return { message: { role: 'assistant', content: '', tool_calls: [toolCall('c1', 'repo_log', {})] } };
    }
    return { message: { role: 'assistant', content: '没查到' } };
  };

  await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('repo_log')],
    executeTool: async () => ({ ok: false, error: '仓库列表读不到，连接被拒绝（ECONNREFUSED）' }),
    chatTurn,
  });

  const records = takeReflectionRecords();
  assert.equal(records.length, 1);
  assert.equal(records[0].tool, 'repo_log');
  assert.equal(records[0].category, 'connection', '连接类错误归类为 connection');
  assert.equal(records[0].status, 'unrecovered');
  assert.deepEqual(takeReflectionRecords(), [], '取走即清空');
});

test('正常成功调用行为不变（回归）', async () => {
  let turn = 0;
  let toolMessage = '';

  const result = await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('ping')],
    executeTool: async () => ({ ok: true, data: { items: [1, 2, 3] } }),
    chatTurn: async ({ messages }) => {
      turn += 1;
      if (turn === 1) {
        return { message: { role: 'assistant', content: '', tool_calls: [toolCall('c1', 'ping', {})] } };
      }
      toolMessage = String(lastToolMessage(messages)?.content ?? '');
      return { message: { role: 'assistant', content: '成功' } };
    },
  });

  assert.equal(result.content, '成功');
  assert.equal(result.steps.length, 1);
  const step = result.steps[0];
  assert.deepEqual(Object.keys(step).sort(), ['arguments', 'duration_ms', 'name', 'ok', 'summary'].sort());
  assert.equal(step.summary, '3 条结果');
  assert.equal(JSON.parse(toolMessage).items.length, 3, '成功时 tool 消息仍是纯结果 JSON');
  assert.deepEqual(result.reflections, []);
  assert.equal(result.aborted, undefined);
  assert.equal(result.exhausted, undefined);
});

test('错误归类的判定规则', () => {
  assert.equal(classifyToolError({ code: 'AI_TOOL_TARGET_FORBIDDEN' }).category, 'permission');
  assert.equal(classifyToolError({ code: 'AI_TOOL_ARGUMENT_REQUIRED' }).category, 'argument');
  assert.equal(classifyToolError({ code: 'REPOSITORY_NOT_FOUND' }).category, 'not_found');
  assert.equal(classifyToolError({ error: '模型请求超时（30000ms）' }).category, 'timeout');
  assert.equal(classifyToolError({ error: '模型服务返回 HTTP 502' }).category, 'connection');
  assert.equal(classifyToolError({ code: 'AI_TOOL_DUPLICATE_CALL' }).category, 'duplicate');
  assert.equal(classifyToolError({ error: '莫名其妙' }).category, 'other');
});

test('参数摘要脱敏且不丢形状', () => {
  const summary = summarizeArgumentsForRecord({
    project_id: 'prj_x',
    password: 'p@ss',
    api_key: 'k-123',
    nested: { token: 't-1', limit: 10 },
    list: [1, 2, 3],
  });
  assert.match(summary, /"project_id":"prj_x"/);
  assert.match(summary, /"limit":10/);
  assert.doesNotMatch(summary, /p@ss|k-123|t-1/);
  assert.match(summary, /\[已脱敏\]/);
});

/** 假 db：只认 ai_suggestions 的 INSERT / SELECT，并记下写入的列。 */
function fakeDb({ acceptKind }) {
  const inserted = [];
  return {
    inserted,
    prepare(sql) {
      if (sql.startsWith('INSERT INTO ai_suggestions')) {
        return {
          run: (...params) => {
            const kind = params[4];
            if (kind !== acceptKind) throw new Error('非法的 AI 建议类型');
            inserted.push(params);
            return { changes: 1 };
          },
        };
      }
      return {
        get: (id) => ({ suggestion_id: id, project_id: 'prj_platform', kind: acceptKind, payload: '{}' }),
      };
    },
  };
}

async function runOneFailure(extra = {}) {
  let turn = 0;
  return runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('repo_log')],
    executeTool: async () => ({ ok: false, code: 'REPOSITORY_NOT_FOUND', error: '仓库不存在：r9' }),
    chatTurn: async () => {
      turn += 1;
      if (turn === 1) {
        return { message: { role: 'assistant', content: '', tool_calls: [toolCall('c1', 'repo_log', { repository_id: 'r9' })] } };
      }
      return { message: { role: 'assistant', content: '没查到' } };
    },
    ...extra,
  });
}

test('传 db 时沉淀进 ai_suggestions（kind 按库支持情况取）', async () => {
  // 第一版不改 schema：库里还没有 tool_reflection 这个 kind，就退到 agent_draft，记录仍然落库
  assert.equal(reflectionSuggestionKind(), 'agent_draft');
  const legacy = fakeDb({ acceptKind: 'agent_draft' });
  const first = await runOneFailure({ db: legacy, model: 'fake-model' });
  assert.equal(first.content, '没查到');
  assert.equal(legacy.inserted.length, 1);
  assert.equal(legacy.inserted[0][1], 'prj_platform', '没给 projectId 时挂平台侧系统项目');
  assert.equal(legacy.inserted[0][4], reflectionSuggestionKind());
  assert.match(String(legacy.inserted[0][5]), /REPOSITORY_NOT_FOUND/);

  // 指定项目时按项目归属落库
  const modern = fakeDb({ acceptKind: 'agent_draft' });
  await runOneFailure({ db: modern, projectId: 'prj_demo' });
  assert.equal(modern.inserted.length, 1);
  assert.equal(modern.inserted[0][1], 'prj_demo');
});

test('沉淀写库失败不影响主流程', async () => {
  let turn = 0;
  const result = await runToolLoop({
    messages: [SYSTEM, USER],
    tools: [DEF('repo_log')],
    executeTool: async () => ({ ok: false, code: 'REPOSITORY_NOT_FOUND', error: '仓库不存在：r9' }),
    chatTurn: async () => {
      turn += 1;
      if (turn === 1) {
        return { message: { role: 'assistant', content: '', tool_calls: [toolCall('c1', 'repo_log', { repository_id: 'r9' })] } };
      }
      return { message: { role: 'assistant', content: '没查到' } };
    },
    db: {
      prepare() {
        return { run: () => { throw new Error('数据库写失败'); }, get: () => null };
      },
    },
  });
  assert.equal(result.content, '没查到');
  assert.equal(result.steps.length, 1);
});
