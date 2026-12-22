// Agent 控制台聚合（P3 §4）：主体在线、卡住任务、统计与可选 MPAC 摘要。
// 只读聚合：不写任何业务状态、不写 events；MPAC 只读摘要，不写 MPAC。
// 所有时间判断基于传入的 now（毫秒），便于测试注入。

import { actorStatus, stuckTasks } from '../observability/metrics.mjs';
import { getProject } from './projects.mjs';
import { codedError, pick } from './json.mjs';

/** 跨项目作用域标记。 */
export const AGENT_ALL_PROJECTS = 'all';

/** 卡住任务最多返回条数（P3 §4：复用 stuckTasks，最多 50 条）。 */
export const AGENT_STUCK_LIMIT = 50;

/** MPAC WebSocket 会话摘要默认超时（毫秒）。 */
export const MPAC_SUMMARY_TIMEOUT_MS = 1500;

/** 未配置 MPAC 时的固定原因文案（与 P3-brief 示例一致）。 */
export const MPAC_NOT_CONFIGURED_REASON = 'MPAC_SIDECAR_URL not set';

/** 解析 ISO 字符串为毫秒；非法或空值返回 null。 */
function parseMs(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/** 生成 SQL 占位符串。 */
function placeholders(values) {
  return values.map(() => '?').join(', ');
}

/** 统计任务数（按状态，可跨项目）。 */
function countTasks(db, projectId, status) {
  const row = projectId
    ? db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ? AND status = ?')
      .get(projectId, status)
    : db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE status = ?').get(status);
  return Number(row?.n ?? 0);
}

/** 把计数型字段统一成数字：数组取长度，对象取 total/count 或键数。 */
function countOf(value) {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.length;
  if (typeof value === 'object') {
    if (typeof value.total === 'number' && Number.isFinite(value.total)) return value.total;
    if (typeof value.count === 'number' && Number.isFinite(value.count)) return value.count;
    return Object.keys(value).length;
  }
  return 0;
}

/** 解析 WebSocket 文本帧为对象；非 JSON 或非对象返回 null。 */
function parseMessageData(data) {
  let text = null;
  if (typeof data === 'string') text = data;
  else if (data instanceof ArrayBuffer) text = Buffer.from(data).toString('utf8');
  else if (ArrayBuffer.isView(data)) {
    text = Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('utf8');
  }
  if (text === null || text.trim() === '') return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** 判断一条消息是否是 SESSION_SUMMARY 摘要。 */
function isSummaryMessage(message) {
  if (!message || typeof message !== 'object') return false;
  if (message.type === 'SESSION_SUMMARY' || message.event === 'SESSION_SUMMARY') return true;
  return 'participants' in message
    || 'conflicts' in message
    || (message.summary && typeof message.summary === 'object');
}

/** 从摘要消息里取参与者/冲突计数，兼容嵌套 summary 与数组/计数两种形态。 */
function normalizeSummary(message) {
  const source = message && typeof message.summary === 'object' && message.summary !== null
    ? message.summary
    : message;
  const sessionId = source.session_id ?? message.session_id ?? null;
  const out = {
    participants: countOf(source.participants ?? source.actors ?? source.principals),
    conflicts: countOf(source.conflicts ?? source.active_conflicts),
  };
  if (sessionId) out.session_id = sessionId;
  return out;
}

/**
 * 向 MPAC sidecar 请求一次 SESSION_SUMMARY 摘要（只读）。
 * 连接后发送 `{ type: 'SESSION_SUMMARY' }`，等待摘要帧；超时/报错/提前关闭都 reject。
 * @param {string} url WebSocket 地址
 * @param {object} [options] { WebSocket, timeoutMs, requestId }
 * @returns {Promise<object>} 摘要消息对象
 */
function requestMpacSummary(url, options = {}) {
  const WebSocketImpl = options.WebSocket ?? globalThis.WebSocket;
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : MPAC_SUMMARY_TIMEOUT_MS;
  const requestId = options.requestId ?? `sap-agents-overview-${Date.now()}`;

  return new Promise((resolve, reject) => {
    if (typeof WebSocketImpl !== 'function') {
      reject(new Error('当前运行时没有可用的 WebSocket'));
      return;
    }

    let settled = false;
    let socket = null;
    let timer = null;

    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        socket?.close();
      } catch {
        // 关闭失败不影响结果
      }
      settle(value);
    };

    try {
      socket = new WebSocketImpl(url);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    timer = setTimeout(() => {
      finish(reject, new Error(`MPAC 会话摘要超时（${timeoutMs}ms）`));
    }, timeoutMs);

    const on = (type, handler) => {
      if (typeof socket.addEventListener === 'function') socket.addEventListener(type, handler);
      else socket[`on${type}`] = handler;
    };

    on('open', () => {
      try {
        socket.send(JSON.stringify({ type: 'SESSION_SUMMARY', request_id: requestId }));
      } catch (err) {
        finish(reject, err instanceof Error ? err : new Error(String(err)));
      }
    });

    on('message', (event) => {
      const message = parseMessageData(event?.data);
      if (!message || !isSummaryMessage(message)) return;
      if (message.error || message.ok === false || message.available === false) {
        finish(reject, new Error(String(message.error || message.reason || 'MPAC 返回失败')));
        return;
      }
      finish(resolve, message);
    });

    on('error', (event) => {
      finish(reject, new Error(event?.message || event?.error?.message || 'MPAC WebSocket 连接失败'));
    });

    on('close', () => {
      finish(reject, new Error('MPAC WebSocket 在返回会话摘要前关闭'));
    });
  });
}

/**
 * MPAC 摘要（P3 §4）。
 * - 未设置 MPAC_SIDECAR_URL：{ configured:false, reason }
 * - 已设置但失败：{ configured:true, available:false, error }
 * - 成功：{ configured:true, available:true, participants, conflicts, session_id? }
 * @param {object} [options] { env, url, timeoutMs, WebSocket }
 */
export async function mpacOverview(options = {}) {
  const env = options.env ?? process.env;
  const raw = options.url ?? env?.MPAC_SIDECAR_URL;
  const url = typeof raw === 'string' ? raw.trim() : '';
  if (!url) return { configured: false, reason: MPAC_NOT_CONFIGURED_REASON };

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { configured: true, available: false, code: 'MPAC_URL_INVALID', error: 'MPAC_SIDECAR_URL 无效' };
  }
  const loopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  if (!loopback || !['ws:', 'wss:'].includes(parsed.protocol)) {
    return { configured: true, available: false, code: 'MPAC_URL_FORBIDDEN', error: 'MPAC_SIDECAR_URL 仅允许本机 ws/wss' };
  }

  try {
    const message = await requestMpacSummary(url, {
      WebSocket: options.WebSocket,
      timeoutMs: options.timeoutMs,
      requestId: options.requestId,
    });
    return { configured: true, available: true, ...normalizeSummary(message) };
  } catch (err) {
    return {
      configured: true,
      available: false,
      code: 'MPAC_UNAVAILABLE',
      error: 'MPAC 摘要不可用',
    };
  }
}

/** 卡住条件对应的参考时间（毫秒）：逾期看提交时间，租约/心跳看最后心跳。 */
function stuckReferenceMs(item, claimById) {
  if (item.kind === 'review_overdue') return parseMs(item.since);
  if (item.kind === 'heartbeat_stale') return parseMs(item.last_heartbeat_at);
  const claim = item.claim_id ? claimById.get(item.claim_id) : null;
  return parseMs(claim?.heartbeat_at) ?? parseMs(claim?.claimed_at);
}

/** 给卡住任务补上 purpose / status / reason / age_hours。 */
function decorateStuck(db, items, now) {
  if (items.length === 0) return [];

  const taskIds = items.map((item) => item.task_id);
  const taskRows = db
    .prepare(`SELECT task_id, purpose, status FROM tasks WHERE task_id IN (${placeholders(taskIds)})`)
    .all(...taskIds);
  const taskById = new Map(taskRows.map((row) => [row.task_id, row]));
  const projectRows = db.prepare('SELECT project_id, name FROM projects').all();
  const projectById = new Map(projectRows.map((row) => [row.project_id, row]));

  const claimIds = items.map((item) => item.claim_id).filter(Boolean);
  const claimById = new Map();
  if (claimIds.length > 0) {
    const claimRows = db
      .prepare(`SELECT claim_id, heartbeat_at, claimed_at FROM claims WHERE claim_id IN (${placeholders(claimIds)})`)
      .all(...claimIds);
    for (const row of claimRows) claimById.set(row.claim_id, row);
  }

  return items.map((item) => {
    const task = taskById.get(item.task_id) ?? {};
    const referenceMs = stuckReferenceMs(item, claimById);
    const ageHours = referenceMs === null
      ? null
      : Number((Math.max(0, now - referenceMs) / 3600000).toFixed(1));
    const ageSeconds = referenceMs === null ? null : Math.max(0, Math.floor((now - referenceMs) / 1000));
    return {
      task_id: item.task_id,
      project_id: item.project_id,
      project_name: projectById.get(item.project_id)?.name ?? null,
      purpose: task.purpose ?? null,
      status: task.status ?? null,
      reason: item.kind,
      age_hours: ageHours,
      age_seconds: ageSeconds,
      detail: item.detail ?? null,
    };
  });
}

/**
 * 构建 Agent 控制台聚合视图（P3 §4）。
 * 只读：不写 events、不改任务/认领状态。
 * @param {object} db 数据库连接
 * @param {object} [query] { project_id } —— `all` 或缺省为跨项目；单个项目只统计该项目
 * @param {object} [options] { now, env, url, timeoutMs, WebSocket } 测试注入
 * @returns {Promise<object>} Agent Overview
 */
export async function buildAgentOverview(db, query = {}, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const requested = pick(query, 'project_id', 'projectId');
  const scope = requested === undefined || requested === null || String(requested).trim() === ''
    ? AGENT_ALL_PROJECTS
    : String(requested).trim();

  let projectId = null;
  if (scope !== AGENT_ALL_PROJECTS) {
    const project = getProject(db, scope);
    if (!project) throw codedError('PROJECT_NOT_FOUND', `项目不存在：${scope}`, 404);
    projectId = scope;
  }

  // actors：只 active；在线口径复用 observability.actorStatus（最近凭据使用 15 分钟内）。
  const actors = actorStatus(db, now)
    .filter((row) => row.status === 'active')
    .map((row) => ({
      actor_id: row.actor_id,
      display_name: row.display_name,
      type: row.type,
      status: row.status,
      is_online: row.presence === 'online',
      last_seen: row.last_used_at ?? null,
    }));

  // stuck：复用 stuckTasks；列表最多 50 条，stats.stuck 为总数。
  const stuckItems = stuckTasks(db, now, projectId ? { project_id: projectId } : {});
  const stuck = decorateStuck(db, stuckItems.slice(0, AGENT_STUCK_LIMIT), now);

  const stats = {
    actors: actors.length,
    online: actors.filter((actor) => actor.is_online).length,
    stuck: stuckItems.length,
    open_tasks: countTasks(db, projectId, 'open'),
    submitted_tasks: countTasks(db, projectId, 'submitted'),
  };

  const mpac = await mpacOverview(options);

  return {
    generated_at: new Date(now).toISOString(),
    scope: projectId ? 'project' : 'all',
    project_id: projectId,
    actors,
    stuck,
    stats,
    mpac,
  };
}
