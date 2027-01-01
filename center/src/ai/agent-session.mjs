// AI 助手的服务端会话：**文件存储，不走 SQLite**。
//
// 为什么用文件：会话是「追加写 + 高频轮询」的场景，写放大很重；一个会话一个目录
// （meta.json + messages.jsonl + steps.jsonl），谁的会话谁的就是谁的目录——
// 多人同时问互不干扰，也不会给 Center 的 SQLite 添堵。
//
// 借鉴 OpenClaw 的 agent loop：发消息立刻返回 runId，运行在后台按会话串行执行；
// 借鉴 DeepSeek Harness：会话日志是模型上下文的唯一来源，轮次在「不再欠工作」时关闭。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { codedError } from '../db/json.mjs';
import { recordMemberChatMessage } from '../db/member-memory.mjs';
import { chatWithMemory } from './memory-assist.mjs';
import { ROUTES as ALL_ROUTES } from '../http/server.mjs';
import { resolveConfig } from '../config.mjs';

/** 正在跑的会话：sessionId -> { cancelled: boolean }。同一会话串行，不打架。 */
const active = new Map();

/**
 * 把一条消息集中入库（成员画像的数据源）。
 *
 * 为什么单独包一层：会话文件是对话的权威记录，库只是「给分析用的一份副本」，
 * 副本写不进去时绝不能挡住对话本身——失败打一行日志就够。
 */
function recordChatMessage(db, payload) {
  try {
    recordMemberChatMessage(db, payload);
  } catch (error) {
    console.error(`成员对话记录落库失败：${error.message}`);
  }
}

export function scopeKeyOf(projectId) {
  const id = String(projectId ?? '').trim();
  return id || 'platform';
}

function nowIso() {
  return new Date().toISOString();
}

/**
 * 会话根目录：环境变量优先；否则跟 Center 的数据库放一起（<db 目录>/agent-sessions）。
 *
 * 为什么先判形状：PostgreSQL 模式下 resolveConfig().db.path 存的是**连接串**
 * （postgres://user:pass@host:5432/db），不是文件路径。直接 dirname 会得到
 * `postgres:/sap:sap@postgres:5432` 这种目录，会话被写进容器可写层，容器一重建就丢。
 * 所以连接串形态下用容器挂载的 /data（compose 里 ./data:/data），没有挂载就退回
 * 系统临时目录；只有 db.path 真的是文件路径时才跟库文件放一起。
 */
export function sessionsRoot() {
  if (process.env.SAP_AGENT_SESSIONS_DIR) return process.env.SAP_AGENT_SESSIONS_DIR;
  let dbPath = '';
  try {
    const dbSetting = resolveConfig().db;
    dbPath = typeof dbSetting === 'string'
      ? dbSetting
      : String(dbSetting?.path ?? '');
  } catch {
    dbPath = '';
  }
  if (dbPath.includes('://')) {
    return fs.existsSync('/data') ? '/data/agent-sessions' : path.join(os.tmpdir(), 'agent-sessions');
  }
  return path.join(dbPath ? path.dirname(dbPath) : os.tmpdir(), 'agent-sessions');
}

function sessionDir(id) {
  const value = String(id || '');
  if (!/^ses_[0-9a-f]{32}$/.test(value)) {
    throw codedError('AGENT_SESSION_NOT_FOUND', `会话不存在：${id}`, 404);
  }
  return path.join(sessionsRoot(), value);
}

function readJsonl(file) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        out.push(JSON.parse(line));
      } catch {
        // 跳过损坏行
      }
    }
    return out;
  } catch {
    return [];
  }
}

function appendJsonl(dir, name, value) {
  fs.appendFileSync(path.join(dir, name), `${JSON.stringify(value)}\n`, 'utf8');
}

function newId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, '')}`;
}

function readMeta(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  } catch {
    throw codedError('AGENT_SESSION_NOT_FOUND', '会话不存在或已删除', 404);
  }
}

function writeMeta(dir, meta) {
  const file = path.join(dir, 'meta.json');
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(meta), 'utf8');
  fs.renameSync(tmp, file);
}

/** 消息从 jsonl 读出来后把 payload 摊平到顶层（前端用 used_refs / sources / tool_steps）。 */
function flattenMessage(row) {
  const { payload, ...rest } = row;
  return { ...rest, ...(payload && typeof payload === 'object' ? payload : {}) };
}

/** 列出某个人在某个范围（平台侧 / 某个项目）下的会话，按更新时间倒序。 */
export function listSessions({ actorId = 'legacy', projectId = '' } = {}) {
  const scopeKey = scopeKeyOf(projectId);
  const root = sessionsRoot();
  let names = [];
  try {
    names = fs.readdirSync(root, { withFileTypes: true })
      .filter((one) => one.isDirectory() && /^ses_[0-9a-f]{32}$/.test(one.name))
      .map((one) => one.name);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    const dir = path.join(root, name);
    try {
      const meta = readMeta(dir);
      if (String(meta.actor_id || 'legacy') !== String(actorId)) continue;
      if (meta.scope_key !== scopeKey) continue;
      out.push({ ...meta, message_count: readJsonl(path.join(dir, 'messages.jsonl')).length });
    } catch {
      // 坏目录跳过
    }
  }
  return out.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 50);
}

/** 新建一个会话。 */
export function createSession({ actorId = 'legacy', projectId = '', title = '' } = {}) {
  const id = newId('ses');
  const dir = path.join(sessionsRoot(), id);
  fs.mkdirSync(dir, { recursive: true });
  const now = nowIso();
  const meta = {
    session_id: id,
    actor_id: String(actorId ?? 'legacy'),
    scope_key: scopeKeyOf(projectId),
    title: String(title ?? '').slice(0, 80),
    status: 'idle',
    run_id: null,
    error: null,
    created_at: now,
    updated_at: now,
  };
  writeMeta(dir, meta);
  fs.writeFileSync(path.join(dir, 'messages.jsonl'), '');
  fs.writeFileSync(path.join(dir, 'steps.jsonl'), '');
  return meta;
}

/** 读一个会话：meta + 消息 + 当前运行步骤。actorId 给了就校验归属。 */
export function getSession(id, { actorId } = {}) {
  const dir = sessionDir(id);
  const meta = readMeta(dir);
  if (actorId !== undefined && String(meta.actor_id || 'legacy') !== String(actorId)) {
    throw codedError('AGENT_SESSION_FORBIDDEN', '这个会话不是你的', 403);
  }
  const messages = readJsonl(path.join(dir, 'messages.jsonl')).map(flattenMessage);
  const steps = readJsonl(path.join(dir, 'steps.jsonl'));
  return { ...meta, messages, steps };
}

/** 停止正在运行的一轮：设个标记，循环在下一个检查点退出。 */
export function stopSession(id) {
  const state = active.get(String(id));
  if (!state) return { ok: true, stopped: false, message: '这个会话现在没在跑' };
  state.cancelled = true;
  return { ok: true, stopped: true };
}

/** 删除一个会话（目录整个删掉）。 */
export function deleteSession(id, { actorId } = {}) {
  const dir = sessionDir(id);
  const meta = readMeta(dir);
  if (actorId !== undefined && String(meta.actor_id || 'legacy') !== String(actorId)) {
    throw codedError('AGENT_SESSION_FORBIDDEN', '这个会话不是你的', 403);
  }
  if (active.has(String(id))) {
    const state = active.get(String(id));
    state.cancelled = true;
    active.delete(String(id));
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return { ok: true };
}

export function isRunning(id) {
  return active.has(String(id));
}

/** 服务启动时扫一遍：上次还在 running 的会话已经没有后台循环了，标记为中断。 */
export function markInterruptedSessions() {
  const root = sessionsRoot();
  let names = [];
  try {
    names = fs.readdirSync(root, { withFileTypes: true })
      .filter((one) => one.isDirectory() && /^ses_[0-9a-f]{32}$/.test(one.name))
      .map((one) => one.name);
  } catch {
    return 0;
  }
  let changed = 0;
  for (const name of names) {
    const dir = path.join(root, name);
    try {
      const meta = readMeta(dir);
      if (meta.status !== 'running') continue;
      meta.status = 'error';
      meta.error = 'Center 重启，上一轮运行中断；再发一条消息可以继续。';
      meta.updated_at = nowIso();
      writeMeta(dir, meta);
      changed += 1;
    } catch {
      // 跳过坏目录
    }
  }
  return changed;
}

/**
 * 往会话里发一条消息：立刻返回 runId，后台执行模型循环。
 * 完成后把助手回复写回会话文件；失败把错误写进会话 meta（消息不丢，可重试）。
 */
export function startSessionMessage(db, id, input = {}, options = {}) {
  const dir = sessionDir(id);
  const meta = readMeta(dir);
  if (active.has(String(id))) {
    throw codedError('AGENT_SESSION_BUSY', '这个会话还在跑上一条消息，等它跑完或点停止', 409);
  }
  const content = String(input.content ?? '').trim();
  if (!content) throw codedError('AGENT_SESSION_MESSAGE_REQUIRED', '缺少消息内容', 400);
  // 落库用原话（不 trim）：判空与写文件可以用 trim 后的，成员原话必须一字不改地留下
  const rawContent = typeof input.content === 'string' ? input.content : String(input.content ?? '');

  const attached = Array.isArray(input.files) ? input.files : [];
  // 页面上下文：用户当前在看哪条需求/任务。没有它，模型只能从项目记忆里猜，
  // 实测会把「最新一条」当成「当前这条」，答错对象且语气笃定。
  const pageContext = input.page_context && typeof input.page_context === 'object'
    ? input.page_context
    : null;
  // 先定好 message_id 与时间戳：入库要与文件里那条完全对上（同一 id 才能对账、去重）
  const userMessageId = newId('amsg');
  const userCreatedAt = nowIso();
  appendJsonl(dir, 'messages.jsonl', {
    message_id: userMessageId,
    role: 'user',
    // 会话文件与库里的这一条必须一字不差（对账靠同 message_id + 同正文），
    // 所以两边都存原话；trim 只用于判空与取标题
    content: rawContent,
    payload: {
      ...(attached.length ? { attachments: attached.map((one) => one?.name || '附件') } : {}),
      ...(pageContext ? { page_context: pageContext } : {}),
    },
    created_at: userCreatedAt,
  });
  // 成员原话原样入库（供每日画像分析）；思考过程、附件清单都不落库
  recordChatMessage(db, {
    messageId: userMessageId,
    actorId: meta.actor_id,
    sessionId: String(id),
    scopeKey: meta.scope_key,
    role: 'user',
    content: rawContent,
    createdAt: userCreatedAt,
  });

  const runId = newId('run');
  meta.status = 'running';
  meta.error = null;
  meta.run_id = runId;
  meta.updated_at = nowIso();
  if (!meta.title) meta.title = content.slice(0, 40);
  writeMeta(dir, meta);
  fs.writeFileSync(path.join(dir, 'steps.jsonl'), '');

  const state = { cancelled: false };
  active.set(String(id), state);
  const projectId = meta.scope_key === 'platform' ? '' : meta.scope_key;
  // onDone 给后台任务用（自动化任务要等这一轮结束才知道成败）；不往下传给模型循环。
  const { onDone, ...chatOptions } = options ?? {};

  // 后台跑：HTTP 立刻返回，浏览器关了也继续
  void (async () => {
    const outcome = { status: 'failed', answer: '', error: null };
    try {
      const history = readJsonl(path.join(dir, 'messages.jsonl'))
        .map((one) => ({ role: one.role, content: one.content }));

      const result = await chatWithMemory(db, {
        project_id: projectId,
        messages: history,
        files: attached,
        page_context: pageContext,
        // 行为习惯按阶段注入：前端从路由推断 phase 传上来，
        // 没传就按 'all' 找默认那条。
        phase: String(input.phase ?? pageContext?.phase ?? 'all'),
        behavior_id: String(input.behavior_id ?? ''),
      }, {
        ...chatOptions,
        // 页面清单：让 AI 知道当前页面能干什么、系统里还有哪些页面
        routes: ALL_ROUTES,
        isCancelled: () => state.cancelled,
        onStep: (step) => {
          try {
            appendJsonl(dir, 'steps.jsonl', step);
          } catch {
            // 进度写不进去不影响运行
          }
        },
      });

      if (state.cancelled || result.cancelled) {
        // 被停掉的一轮也要留 AI 侧记录：画像分析要能看出「这一轮没答完」
        const stoppedMessageId = newId('amsg');
        const stoppedCreatedAt = nowIso();
        appendJsonl(dir, 'messages.jsonl', {
          message_id: stoppedMessageId,
          role: 'assistant',
          content: '（已停止）',
          payload: null,
          created_at: stoppedCreatedAt,
        });
        recordChatMessage(db, {
          messageId: stoppedMessageId,
          actorId: meta.actor_id,
          sessionId: String(id),
          scopeKey: meta.scope_key,
          role: 'assistant',
          content: '（已停止）',
          createdAt: stoppedCreatedAt,
        });
        meta.status = 'idle';
        meta.error = null;
        outcome.status = 'cancelled';
        outcome.answer = '（已停止）';
      } else {
        // 只记最终回答：思考过程、工具步骤、中间态都在 payload 里，一律不入库。
        // answer_full 是未截断全文（超出前端上限的部分也在库和会话文件里留着）
        const answerMessageId = newId('amsg');
        const answerCreatedAt = nowIso();
        const answerText = String(result.answer_full ?? result.answer ?? '');
        appendJsonl(dir, 'messages.jsonl', {
          message_id: answerMessageId,
          role: 'assistant',
          content: answerText,
          payload: {
            used_refs: result.used_refs || [],
            sources: result.sources || [],
            context: result.context || null,
            tool_steps: result.tool_steps || [],
            tool_notes: result.tool_notes || [],
          },
          created_at: answerCreatedAt,
        });
        recordChatMessage(db, {
          messageId: answerMessageId,
          actorId: meta.actor_id,
          sessionId: String(id),
          scopeKey: meta.scope_key,
          role: 'assistant',
          content: answerText,
          createdAt: answerCreatedAt,
        });
        meta.status = 'idle';
        meta.error = null;
        outcome.status = 'succeeded';
        outcome.answer = result.answer;
      }
    } catch (error) {
      meta.status = 'error';
      meta.error = String(error?.message || error).slice(0, 1000);
      // 出错的一轮同样要有 AI 侧记录：否则画像里只会看到「问了没答」，像是人自己问了一半
      const failedMessageId = newId('amsg');
      const failedCreatedAt = nowIso();
      appendJsonl(dir, 'messages.jsonl', {
        message_id: failedMessageId,
        role: 'assistant',
        content: '（本轮出错，未产生回答）',
        payload: { error: meta.error },
        created_at: failedCreatedAt,
      });
      recordChatMessage(db, {
        messageId: failedMessageId,
        actorId: meta.actor_id,
        sessionId: String(id),
        scopeKey: meta.scope_key,
        role: 'assistant',
        content: '（本轮出错，未产生回答）',
        createdAt: failedCreatedAt,
      });
      outcome.status = 'failed';
      outcome.error = meta.error;
    } finally {
      meta.updated_at = nowIso();
      try {
        writeMeta(dir, meta);
      } catch {
        // 忽略
      }
      active.delete(String(id));
      try {
        onDone?.(outcome);
      } catch {
        // 回调出错不能影响会话收尾
      }
    }
  })();

  return { ok: true, run_id: runId, status: 'running', session_id: String(id) };
}