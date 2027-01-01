// 「成员与 AI 的对话记录不完整」修复测试。
//
// 覆盖四件事：
// 1. 历史会话回填（backfillMemberChatMessages）：只补 user/assistant、字段与原话对得上、幂等。
// 2. 会话目录归一（sessionsRoot）：PG 连接串不被当成文件路径。
// 3. 会话落库（startSessionMessage）：用户原话不裁剪、AI 回答存全文、停止与出错的轮次也有 AI 侧记录。
// 4. 记忆问答入口（POST /memory/assist/chat）：对话同样落库。
//
// 不碰真实模型：模型一律用假 fetch 顶掉；会话目录用临时目录，不动生产数据。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/store.mjs';
import {
  backfillMemberChatMessages,
  listMemberChatMessages,
} from '../../center/src/db/member-memory.mjs';
import { chatWithMemory } from '../../center/src/ai/memory-assist.mjs';
import { createServer } from '../../center/src/server.mjs';
import { testSettings } from './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-chat-complete-${process.pid}-${Date.now()}.db`);
const realFetch = globalThis.fetch;
const ENV_KEYS = ['SAP_CENTER_DB', 'SAP_AGENT_SESSIONS_DIR'];

let db;
let agentSession;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  agentSession = await import('../../center/src/ai/agent-session.mjs');
});

test.after(async () => {
  globalThis.fetch = realFetch;
  db.close();
  await fs.promises.rm(dbPath, { force: true }).catch(() => {});
});

function resetMessages() {
  db.prepare('DELETE FROM member_chat_messages').run();
}

function rowsOf(sessionId) {
  return listMemberChatMessages(db, { limit: 200 }).filter((one) => one.session_id === sessionId);
}

/** 假模型：只顶掉模型调用；HTTP 请求仍走真实 fetch（调用方用 realFetch 发）。 */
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
  return {
    body: {
      choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }],
    },
  };
}

function configureModel() {
  testSettings['llm.base_url'] = 'https://llm.example';
  testSettings['llm.api_key'] = 'test-key';
  testSettings['llm.model'] = 'test-model';
}

/** 假工具运行时：平台侧默认会去连 MCP 服务，测试里不需要。 */
function fakeRuntime() {
  return { definitions: [], execute: async () => ({ ok: true, data: {} }), close() {} };
}

/** 轮询等后台那一轮写完库（会话是后台跑的）。 */
async function waitFor(fn, timeoutMs = 5000) {
  const started = Date.now();
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() - started > timeoutMs) throw new Error('等待超时');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** 读会话里的消息行（tests 用它跟库里的记录对账）。 */
function readMessageLines(sessionsDir, sessionId) {
  return fs.readFileSync(path.join(sessionsDir, sessionId, 'messages.jsonl'), 'utf8')
    .split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

function writeSession(root, { name, meta, messages }) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta), 'utf8');
  fs.writeFileSync(
    path.join(dir, 'messages.jsonl'),
    `${messages.map((one) => JSON.stringify(one)).join('\n')}\n`,
    'utf8',
  );
  return dir;
}

test('历史回填：只补 user/assistant，字段与原话对得上，重复跑不写重', () => {
  resetMessages();
  const stamp = `${process.pid}-${Date.now()}`;
  const rootA = path.join(os.tmpdir(), `sap-chat-backfill-a-${stamp}`);
  const rootB = path.join(os.tmpdir(), `sap-chat-backfill-b-${stamp}`);
  const missingRoot = path.join(os.tmpdir(), `sap-chat-backfill-none-${stamp}`);
  try {
    const sessionA = 'ses_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    writeSession(rootA, {
      name: sessionA,
      meta: { session_id: sessionA, actor_id: 'act_zhang', scope_key: 'prj_alpha' },
      messages: [
        {
          message_id: 'amsg_u1',
          role: 'user',
          content: '  原话第一行\n  第二行（不许裁剪）  ',
          created_at: '2026-12-01T01:00:00.000Z',
        },
        {
          message_id: 'amsg_a1',
          role: 'assistant',
          content: '回答一',
          payload: { tool_steps: [{ name: 'sap_search' }] },
          created_at: '2026-12-01T01:00:05.000Z',
        },
        {
          message_id: 'amsg_a2',
          role: 'assistant',
          content: '（已停止）',
          payload: null,
          created_at: '2026-12-01T01:00:09.000Z',
        },
        // 其它角色（system / tool）不属于对话双方，跳过
        {
          message_id: 'amsg_s1',
          role: 'system',
          content: '系统提示',
          created_at: '2026-12-01T01:00:10.000Z',
        },
        // 空内容的一律跳过
        { message_id: 'amsg_e1', role: 'assistant', content: '', created_at: '2026-12-01T01:00:11.000Z' },
      ],
    });

    // 第二个会话：meta 缺 session_id 与 scope_key → 用目录名与 platform 兜底
    const sessionB = 'ses_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    writeSession(rootB, {
      name: sessionB,
      meta: { actor_id: 'act_li' },
      messages: [
        {
          message_id: 'amsg_u2',
          role: 'user',
          content: 'B 会话的问题',
          created_at: '2026-12-02T02:00:00.000Z',
        },
        {
          message_id: 'amsg_a3',
          role: 'assistant',
          content: 'B 会话的回答',
          created_at: '2026-12-02T02:00:03.000Z',
        },
      ],
    });

    const first = backfillMemberChatMessages(db, [rootA, rootB, missingRoot]);
    assert.deepEqual(first, { scanned: 7, inserted: 5, skipped: 2 });

    const rows = listMemberChatMessages(db, { limit: 100 });
    assert.equal(rows.length, 5);
    const byId = new Map(rows.map((one) => [one.message_id, one]));

    const userRow = byId.get('amsg_u1');
    assert.equal(userRow.role, 'user');
    assert.equal(userRow.actor_id, 'act_zhang');
    assert.equal(userRow.session_id, sessionA);
    assert.equal(userRow.scope_key, 'prj_alpha');
    assert.equal(userRow.created_at, '2026-12-01T01:00:00.000Z');
    assert.equal(userRow.content, '  原话第一行\n  第二行（不许裁剪）  ');

    assert.equal(byId.get('amsg_a1').content, '回答一');
    assert.equal(byId.get('amsg_a2').content, '（已停止）');
    assert.equal(byId.has('amsg_s1'), false);
    assert.equal(byId.has('amsg_e1'), false);

    const bRow = byId.get('amsg_u2');
    assert.equal(bRow.session_id, sessionB);
    assert.equal(bRow.scope_key, 'platform');
    assert.equal(bRow.actor_id, 'act_li');

    // 幂等：再跑一遍一条都不该写进去
    const again = backfillMemberChatMessages(db, [rootA, rootB]);
    assert.deepEqual(again, { scanned: 7, inserted: 0, skipped: 7 });
    assert.equal(listMemberChatMessages(db, { limit: 100 }).length, 5);
  } finally {
    fs.rmSync(rootA, { recursive: true, force: true });
    fs.rmSync(rootB, { recursive: true, force: true });
  }
});

test('会话目录归一：PG 连接串不会被当成文件路径', () => {
  const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  try {
    process.env.SAP_AGENT_SESSIONS_DIR = '/tmp/sap-custom-sessions';
    assert.equal(agentSession.sessionsRoot(), '/tmp/sap-custom-sessions');

    delete process.env.SAP_AGENT_SESSIONS_DIR;
    process.env.SAP_CENTER_DB = 'postgres://sap:sap@postgres:5432/sap';
    const root = agentSession.sessionsRoot();
    // 连接串不是路径：不能出现 'postgres:' 这种被当目录名的东西
    assert.ok(!root.includes('postgres:'), `会话根目录仍是连接串形状：${root}`);
    const expected = fs.existsSync('/data')
      ? '/data/agent-sessions'
      : path.join(os.tmpdir(), 'agent-sessions');
    assert.equal(root, expected);
  } finally {
    for (const key of ENV_KEYS) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
});

test('会话落库：用户原话不裁剪，AI 回答落全文（answer_full）', async () => {
  resetMessages();
  configureModel();
  const sessionsDir = path.join(os.tmpdir(), `sap-chat-complete-sessions-${process.pid}-${Date.now()}`);
  process.env.SAP_AGENT_SESSIONS_DIR = sessionsDir;
  // 长回答：带换行、超过给前端的 4000 字上限，用来验证「落库是全文」
  const longAnswer = `第一段结论。\n\n${'补充说明文字。'.repeat(900)}`;
  mockModel(() => contentResponse({ answer: longAnswer, used_refs: [] }));
  try {
    // 1) chatWithMemory 自己：answer 仍按 4000 截断（前端/建议用），answer_full 是全文
    const direct = await chatWithMemory(db, {
      messages: [{ role: 'user', content: '说说看' }],
    }, { toolRuntime: fakeRuntime() });
    assert.equal(direct.answer.length, 4000);
    assert.equal(direct.answer_full, longAnswer);
    assert.ok(direct.answer_full.includes('\n'), '全文应保留换行，不塌成一行');

    // 2) 会话里发一条消息：用户原话原样入库，AI 那条存全文
    const session = agentSession.createSession({ actorId: 'act_zhang', projectId: '', title: '' });
    agentSession.startSessionMessage(db, session.session_id, { content: '  带空格的原话，要原样存  ' }, {
      toolRuntime: fakeRuntime(),
    });

    const rows = await waitFor(() => {
      const found = rowsOf(session.session_id);
      return found.length === 2 ? found : null;
    });
    const userRow = rows.find((one) => one.role === 'user');
    const assistantRow = rows.find((one) => one.role === 'assistant');
    assert.equal(userRow.content, '  带空格的原话，要原样存  ');
    assert.equal(userRow.actor_id, 'act_zhang');
    assert.equal(userRow.scope_key, 'platform');
    assert.equal(assistantRow.content, longAnswer);

    // 3) 库里那条与文件里那条必须完全对上（同 message_id、同正文、同时间戳）
    const lines = readMessageLines(sessionsDir, session.session_id);
    assert.equal(userRow.message_id, lines[0].message_id);
    assert.equal(userRow.content, lines[0].content);
    assert.equal(userRow.created_at, lines[0].created_at);
    assert.equal(assistantRow.message_id, lines[1].message_id);
    assert.equal(assistantRow.content, lines[1].content);
    assert.equal(assistantRow.created_at, lines[1].created_at);

    agentSession.stopSession(session.session_id);
  } finally {
    delete process.env.SAP_AGENT_SESSIONS_DIR;
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

test('会话落库：被停止的一轮也留 AI 侧记录（（已停止））', async () => {
  resetMessages();
  configureModel();
  const sessionsDir = path.join(os.tmpdir(), `sap-chat-stopped-${process.pid}-${Date.now()}`);
  process.env.SAP_AGENT_SESSIONS_DIR = sessionsDir;
  mockModel(() => contentResponse({ answer: '本来会给出的回答', used_refs: [] }));
  try {
    const session = agentSession.createSession({ actorId: 'act_zhang', projectId: '', title: '' });
    agentSession.startSessionMessage(db, session.session_id, { content: '问一句' }, {
      toolRuntime: fakeRuntime(),
    });
    agentSession.stopSession(session.session_id);

    const rows = await waitFor(() => {
      const found = rowsOf(session.session_id);
      return found.length === 2 ? found : null;
    });
    const assistantRow = rows.find((one) => one.role === 'assistant');
    assert.equal(assistantRow.content, '（已停止）');
    assert.equal(assistantRow.actor_id, 'act_zhang');
    // 库里那条与文件里那条是同一行（同 message_id、同时间戳）
    const fileLine = readMessageLines(sessionsDir, session.session_id).at(-1);
    assert.equal(assistantRow.message_id, fileLine.message_id);
    assert.equal(assistantRow.created_at, fileLine.created_at);
  } finally {
    delete process.env.SAP_AGENT_SESSIONS_DIR;
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

test('会话落库：模型没给出回答时留（本轮出错，未产生回答），meta.error 保留', async () => {
  resetMessages();
  configureModel();
  const sessionsDir = path.join(os.tmpdir(), `sap-chat-failed-${process.pid}-${Date.now()}`);
  process.env.SAP_AGENT_SESSIONS_DIR = sessionsDir;
  mockModel(() => contentResponse(''));
  try {
    const session = agentSession.createSession({ actorId: 'act_zhang', projectId: '', title: '' });
    agentSession.startSessionMessage(db, session.session_id, { content: '问一句' }, {
      toolRuntime: fakeRuntime(),
    });

    await waitFor(() => {
      const meta = JSON.parse(
        fs.readFileSync(path.join(sessionsDir, session.session_id, 'meta.json'), 'utf8'),
      );
      return meta.status === 'error' ? meta : null;
    });
    const meta = JSON.parse(
      fs.readFileSync(path.join(sessionsDir, session.session_id, 'meta.json'), 'utf8'),
    );
    assert.match(meta.error, /AI 没有返回回答内容/);

    const rows = rowsOf(session.session_id);
    assert.equal(rows.length, 2);
    const assistantRow = rows.find((one) => one.role === 'assistant');
    assert.equal(assistantRow.content, '（本轮出错，未产生回答）');
    // 库里的出错记录与文件里那条一致（同 message_id、同时间戳）
    const fileLine = readMessageLines(sessionsDir, session.session_id).at(-1);
    assert.equal(assistantRow.message_id, fileLine.message_id);
    assert.equal(assistantRow.created_at, fileLine.created_at);
  } finally {
    delete process.env.SAP_AGENT_SESSIONS_DIR;
    fs.rmSync(sessionsDir, { recursive: true, force: true });
  }
});

test('记忆问答入口：POST /memory/assist/chat 的对话也落库（原话 + 完整回答）', async () => {
  resetMessages();
  configureModel();
  const previousMcpUrl = process.env.SAP_MCP_CENTER_URL;
  // 平台侧（不选项目）才会避开数据源登记那条查询；MCP 指向一个没人监听的端口，
  // 让工具清单拿不到也不影响对话本身（灰度降级是既有行为）
  process.env.SAP_MCP_CENTER_URL = 'http://127.0.0.1:1';
  const longAnswer = `入口回答。\n\n${'入口补充说明。'.repeat(700)}`;
  mockModel(() => contentResponse({ answer: longAnswer, used_refs: [] }));

  const server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await realFetch(`${base}/memory/assist/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'user', content: '第一个问题' },
          { role: 'assistant', content: '上一条回答' },
          { role: 'user', content: '  最后一个问题，原样存  ' },
        ],
      }),
    });
    const body = await response.json();
    assert.equal(response.status, 201, `接口返回：${JSON.stringify(body)}`);
    assert.ok(body.answer_full, '返回里应带完整回答');
    assert.equal(body.answer_full, longAnswer);

    const rows = await waitFor(() => {
      const found = rowsOf('memory-chat');
      return found.length === 2 ? found : null;
    });
    const userRow = rows.find((one) => one.role === 'user');
    const assistantRow = rows.find((one) => one.role === 'assistant');
    assert.equal(userRow.content, '  最后一个问题，原样存  ');
    assert.equal(userRow.scope_key, 'platform');
    assert.equal(userRow.actor_id, 'legacy');
    assert.equal(assistantRow.content, longAnswer);
    assert.ok(assistantRow.content.includes('\n'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    globalThis.fetch = realFetch;
    if (previousMcpUrl === undefined) delete process.env.SAP_MCP_CENTER_URL;
    else process.env.SAP_MCP_CENTER_URL = previousMcpUrl;
  }
});
