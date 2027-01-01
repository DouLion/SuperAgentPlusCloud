// 成员对话记录与画像：把「问问」的对话从会话文件里再落一份能按人按时间查的库。
//
// 为什么要落库：会话文件是「一个会话一个目录」，只能按会话读、删会话就没了；
// 每日分析要按 actor 聚合过去 24 小时的**所有**会话，没有一份能按人查的记录就做不了。
//
// 边界（都不许越）：
// - 只记成员的原话与 AI 的最终回答。思考过程、工具步骤、中间态一律不入库。
// - 成员的话原样保存，不裁剪不改写。
// - 落库失败不影响对话主流程：写库失败返回 ok:false，调用方也不得不兜底。
// - 历史会话不回填：只保证新消息进库。

import fs from 'node:fs';
import path from 'node:path';
import { codedError, decodeJson, encodeJson, newId, nowIso } from './json.mjs';

/** 允许入库的对话角色。 */
export const MEMBER_MESSAGE_ROLES = ['user', 'assistant'];
/** 画像注入上下文时的正文上限（字）：画像只该是几句要点，太长会挤占上下文。 */
export const PROFILE_BLOCK_MAX_CHARS = 800;
/** 每日分析任务的标记键（member_memory_jobs.job_key）。 */
export const MEMBER_PROFILE_JOB_KEY = 'daily_profile';
/** 北京时区偏移：固定 +08:00、无夏令时，自己算就够，不引时区库。 */
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 北京时间自然日（YYYY-MM-DD）：同一天重跑覆盖同一行画像。 */
export function beijingDateKey(now = new Date()) {
  return new Date(new Date(now).getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

/** 北京时间的当前小时（0-23）：判断「今天 04:00 之后了没有」。 */
export function beijingHour(now = new Date()) {
  return new Date(new Date(now).getTime() + BEIJING_OFFSET_MS).getUTCHours();
}

/**
 * 记一条对话消息。
 *
 * 幂等：同一条 message_id 重复写不会重复插入（主键 + ON CONFLICT DO NOTHING），
 * 重试与回调重入都不会写重。
 * @returns {{ ok: boolean, message_id?: string, reason?: string, error?: string }}
 */
export function recordMemberChatMessage(db, input = {}) {
  const role = String(input.role ?? '');
  if (!MEMBER_MESSAGE_ROLES.includes(role)) {
    throw codedError(
      'MEMBER_CHAT_ROLE_INVALID',
      `非法的对话角色：${role}（只能是 ${MEMBER_MESSAGE_ROLES.join(' / ')}）`,
      400,
    );
  }
  // 成员的话原样保存：不 trim、不截断；只有「整个是空串」才认为没有内容
  const content = typeof input.content === 'string' ? input.content : String(input.content ?? '');
  const actorId = String(input.actorId ?? input.actor_id ?? '').trim();
  const sessionId = String(input.sessionId ?? input.session_id ?? '').trim();
  if (!actorId || !sessionId || content === '') return { ok: false, reason: 'INCOMPLETE' };

  const messageId = String(input.messageId ?? input.message_id ?? '').trim() || newId('mcm');
  const scopeKey = String(input.scopeKey ?? input.scope_key ?? '').trim() || 'platform';
  const createdAt = String(input.createdAt ?? input.created_at ?? '').trim() || nowIso();
  try {
    db.prepare(
      `INSERT INTO member_chat_messages (
         message_id, actor_id, session_id, scope_key, role, content, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (message_id) DO NOTHING`,
    ).run(messageId, actorId, sessionId, scopeKey, role, content, createdAt);
    return { ok: true, message_id: messageId };
  } catch (error) {
    // 少一条记录而已，不能挡住对话本身
    return { ok: false, error: String(error?.message || error) };
  }
}

/** 取某段时间内的对话消息（时间升序），每日分析用。 */
export function listMemberChatMessages(db, { since = '', until = '', limit = 2000 } = {}) {
  const clauses = [];
  const params = [];
  if (since) {
    clauses.push('created_at >= ?');
    params.push(String(since));
  }
  if (until) {
    clauses.push('created_at <= ?');
    params.push(String(until));
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT message_id, actor_id, session_id, scope_key, role, content, created_at
       FROM member_chat_messages ${where}
       ORDER BY created_at ASC LIMIT ?`,
    )
    .all(...params, Number(limit) || 2000);
}

/**
 * 历史会话回填：把文件里的会话消息补进 member_chat_messages。
 *
 * 为什么需要：早期只保证「新消息进库」，历史会话一直躺在 data/agent-sessions 的
 * jsonl 里，画像分析看不到。这个函数只做补写，不动会话文件本身。
 *
 * 幂等：以 message_id 为主键，ON CONFLICT DO NOTHING（已存在的跳过）。
 * 只取 role 为 user / assistant 且有 message_id、有内容的行；其它（system / tool
 * 等）与空内容一律跳过，不猜。
 *
 * @param {object} db 数据库连接
 * @param {string[]} dirs 会话根目录列表（每个目录下是一个会话目录：meta.json + messages.jsonl）
 * @returns {{ scanned: number, inserted: number, skipped: number }}
 */
export function backfillMemberChatMessages(db, dirs = []) {
  const roots = (Array.isArray(dirs) ? dirs : [dirs])
    .map((one) => String(one ?? '').trim())
    .filter(Boolean);
  let scanned = 0;
  let inserted = 0;
  let skipped = 0;

  for (const root of roots) {
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      // 目录不存在就跳过：默认目录列表里两个根通常只有一个存在
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(root, entry.name);
      const meta = readSessionMeta(dir);
      const sessionDir = entry.name;
      const actorId = String(meta.actor_id ?? '').trim();
      const sessionId = String(meta.session_id ?? '').trim() || sessionDir;
      const scopeKey = String(meta.scope_key ?? '').trim() || 'platform';

      for (const line of readSessionMessages(path.join(dir, 'messages.jsonl'))) {
        scanned += 1;
        const role = String(line?.role ?? '');
        const messageId = String(line?.message_id ?? '').trim();
        // 非 user/assistant 的行（system / tool 等）与无 id、无内容的行都不入库
        const content = typeof line?.content === 'string' ? line.content : '';
        if (!MEMBER_MESSAGE_ROLES.includes(role) || !messageId || content === '' || !actorId) {
          skipped += 1;
          continue;
        }
        // 已存在的先跳过：recordMemberChatMessage 靠主键冲突忽略，分不出「新插」还是「撞了」，
        // 这里先查一次，inserted 才是「这次真写进去的条数」（重复跑应为 0）
        if (hasMemberChatMessage(db, messageId)) {
          skipped += 1;
          continue;
        }
        const result = recordMemberChatMessage(db, {
          messageId,
          actorId,
          sessionId,
          scopeKey,
          role,
          content,
          createdAt: String(line?.created_at ?? '').trim() || nowIso(),
        });
        if (result.ok) inserted += 1;
        else skipped += 1;
      }
    }
  }

  return { scanned, inserted, skipped };
}

/** 这条消息是否已经在库里（回填用它把「已存在」与「真插入」分开计数）。 */
function hasMemberChatMessage(db, messageId) {
  return Boolean(
    db.prepare('SELECT 1 AS hit FROM member_chat_messages WHERE message_id = ?').get(String(messageId)),
  );
}

/** 读会话 meta；坏了返回空对象（回填不因为一个坏目录停摆）。 */
function readSessionMeta(dir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** 逐行读 jsonl；损坏行跳过。 */
function readSessionMessages(file) {
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }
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
}

function rowToProfile(row) {
  if (!row) return null;
  return {
    profile_id: row.profile_id,
    actor_id: row.actor_id,
    profile_date: row.profile_date,
    profile: row.profile ?? '',
    preferences: decodeJson(row.preferences, []),
    ai_strengths: decodeJson(row.ai_strengths, []),
    ai_issues: decodeJson(row.ai_issues, []),
    source: decodeJson(row.source, []),
    message_count: Number(row.message_count ?? 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** 按成员 + 自然日取画像；没有返回 null。 */
export function getMemberProfileByDate(db, actorId, profileDate) {
  const row = db
    .prepare('SELECT * FROM member_profiles WHERE actor_id = ? AND profile_date = ?')
    .get(String(actorId ?? ''), String(profileDate ?? ''));
  return rowToProfile(row);
}

/** 取一位成员最近一份画像（注入用）。 */
export function getLatestMemberProfile(db, actorId) {
  const id = String(actorId ?? '').trim();
  if (!id) return null;
  const row = db
    .prepare(
      `SELECT * FROM member_profiles WHERE actor_id = ?
       ORDER BY profile_date DESC, updated_at DESC LIMIT 1`,
    )
    .get(id);
  return rowToProfile(row);
}

/**
 * 写入一份成员画像；同一成员同一自然日覆盖（同日重跑不堆行）。
 * @returns {object|null} 写入后的画像行
 */
export function upsertMemberProfile(db, input = {}) {
  const actorId = String(input.actorId ?? input.actor_id ?? '').trim();
  if (!actorId) throw codedError('MEMBER_PROFILE_ACTOR_REQUIRED', '成员画像必须指定 actor_id', 400);
  const profileDate = String(input.profileDate ?? input.profile_date ?? '').trim() || beijingDateKey();
  const now = nowIso();
  db.prepare(
    `INSERT INTO member_profiles (
       profile_id, actor_id, profile_date, profile, preferences, ai_strengths, ai_issues,
       source, message_count, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (actor_id, profile_date) DO UPDATE SET
       profile = excluded.profile,
       preferences = excluded.preferences,
       ai_strengths = excluded.ai_strengths,
       ai_issues = excluded.ai_issues,
       source = excluded.source,
       message_count = excluded.message_count,
       updated_at = excluded.updated_at`,
  ).run(
    String(input.profileId ?? input.profile_id ?? '').trim() || newId('mpr'),
    actorId,
    profileDate,
    String(input.profile ?? '').trim(),
    encodeJson(normalizeTextList(input.preferences ?? input.preferences_list ?? [])),
    encodeJson(normalizeTextList(input.aiStrengths ?? input.ai_strengths ?? [])),
    encodeJson(normalizeTextList(input.aiIssues ?? input.ai_issues ?? [])),
    encodeJson(Array.isArray(input.source) ? input.source : []),
    Number(input.messageCount ?? input.message_count ?? 0) || 0,
    now,
    now,
  );
  return getMemberProfileByDate(db, actorId, profileDate);
}

/** 数组归一化成字符串数组（模型可能给字符串或 {text} 对象）。 */
function normalizeTextList(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list
    .map((one) => {
      if (typeof one === 'string') return one.trim();
      if (one && typeof one === 'object') {
        return String(one.text ?? one.issue ?? one.point ?? one.strength ?? '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

/**
 * 把画像拼成一段注入上下文的 system 块；没有可用内容时返回空串（调用方不加这个块）。
 *
 * 为什么写在上下文里而不是系统提示词里：它是「学来的、可能过时的」东西，
 * 必须让用户看得见、并且明确压过它的是本人当轮的要求。
 */
export function memberProfileContextBlock(profile) {
  if (!profile) return '';
  const lines = [];
  if (String(profile.profile ?? '').trim()) lines.push(`- 画像：${String(profile.profile).trim()}`);
  for (const one of profile.preferences || []) lines.push(`- 偏好：${one}`);
  for (const one of profile.ai_issues || []) lines.push(`- 要改的地方：${one}`);
  for (const one of profile.ai_strengths || []) lines.push(`- 做得好的地方：${one}`);
  if (lines.length === 0) return '';

  const block = [
    '【该成员的行为偏好与思维习惯（系统自动学习所得，可能过时；与本人明确要求冲突时以本人要求为准）】',
    ...lines,
    '（以上是系统每天从这位成员的历史对话里自动总结的，可能不准确，也可能已经过时。',
    ' 这位成员这一轮明确提出的要求永远优先于上面每一条；他纠正其中某条时，按纠正后的来，不要辩解。）',
  ].join('\n');
  return block.length > PROFILE_BLOCK_MAX_CHARS
    ? `${block.slice(0, PROFILE_BLOCK_MAX_CHARS - 1)}…`
    : block;
}

/** 取每日分析的标记行；没有返回 null。 */
export function getMemberMemoryJob(db, jobKey = MEMBER_PROFILE_JOB_KEY) {
  return db
    .prepare('SELECT * FROM member_memory_jobs WHERE job_key = ?')
    .get(String(jobKey)) || null;
}

/**
 * 记一次每日分析的尝试（成败都记）。
 *
 * 为什么失败也记：模型服务故障时不该让调度器每 30 秒重跑一遍，把当天限流打满。
 */
export function saveMemberMemoryJob(db, {
  jobKey = MEMBER_PROFILE_JOB_KEY,
  dateKey = '',
  status = 'succeeded',
  summary = '',
} = {}) {
  const now = nowIso();
  db.prepare(
    `INSERT INTO member_memory_jobs (job_key, last_run_date, last_run_at, last_status, last_summary, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (job_key) DO UPDATE SET
       last_run_date = excluded.last_run_date,
       last_run_at = excluded.last_run_at,
       last_status = excluded.last_status,
       last_summary = excluded.last_summary,
       updated_at = excluded.updated_at`,
  ).run(
    String(jobKey),
    String(dateKey),
    now,
    String(status),
    String(summary).slice(0, 1000),
    now,
  );
  return getMemberMemoryJob(db, jobKey);
}
