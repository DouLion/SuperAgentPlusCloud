// 成员对话记录 + 每日画像分析 + 偏好注入 测试。
//
// 覆盖：消息落库（原样保存 / 幂等 / 角色校验）、按时间窗取消息、
// 画像 JSON 容错解析、按成员分组分析（含解析失败重试与跳过）、
// 每天北京时间 04:00 的调度闸门（未到点不跑 / 当天只跑一次 / 无消息不报错）、
// 以及注入用的画像文本（无画像为空、超长截断、标注「自动学习、可能过时」）。
//
// 不碰真实模型：分析一律注入假 chat。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/store.mjs';
import {
  PROFILE_BLOCK_MAX_CHARS,
  beijingDateKey,
  beijingHour,
  getLatestMemberProfile,
  getMemberMemoryJob,
  getMemberProfileByDate,
  listMemberChatMessages,
  memberProfileContextBlock,
  recordMemberChatMessage,
  saveMemberMemoryJob,
  upsertMemberProfile,
} from '../../center/src/db/member-memory.mjs';
import {
  analyzeMemberProfiles,
  parseMemberProfile,
  tickMemberProfiles,
} from '../../center/src/schedule/runner.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-member-memory-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
});

test.after(async () => {
  db.close();
  await fs.promises.rm(dbPath, { force: true }).catch(() => {});
});

function countMessages() {
  return Number(db.prepare('SELECT COUNT(*) AS n FROM member_chat_messages').get().n);
}

/** 清空三张表，让「按成员分组」「几个成员」这类断言只受本用例自己写的数据影响。 */
function resetMemberMemory() {
  db.prepare('DELETE FROM member_chat_messages').run();
  db.prepare('DELETE FROM member_profiles').run();
  db.prepare('DELETE FROM member_memory_jobs').run();
}

/** 假模型：返回一段画像 JSON（可注入调用记录，断言「有没有真的打模型」）。 */
function fakeChat(payload, { calls = [] } = {}) {
  return async ({ system, user }) => {
    calls.push({ system, user });
    return typeof payload === 'string' ? payload : JSON.stringify(payload);
  };
}

test('成员对话记录：成员的话原样入库，角色与时间戳齐全', () => {
  const result = recordMemberChatMessage(db, {
    messageId: 'amsg_original_whitespace',
    actorId: 'act_zhang',
    sessionId: 'ses_11111111111111111111111111111111',
    scopeKey: 'platform',
    role: 'user',
    content: '  第一行\n  第二行（含空格与换行，不许裁剪）  ',
    createdAt: '2020-01-01T10:00:00.000Z',
  });
  assert.equal(result.ok, true);

  const row = db.prepare('SELECT * FROM member_chat_messages WHERE message_id = ?')
    .get('amsg_original_whitespace');
  assert.equal(row.content, '  第一行\n  第二行（含空格与换行，不许裁剪）  ');
  assert.equal(row.role, 'user');
  assert.equal(row.actor_id, 'act_zhang');
  assert.equal(row.session_id, 'ses_11111111111111111111111111111111');
  assert.equal(row.scope_key, 'platform');
  assert.equal(row.created_at, '2020-01-01T10:00:00.000Z');
});

test('成员对话记录：同一 message_id 重复写不重复插入', () => {
  const before = countMessages();
  const payload = {
    messageId: 'amsg_idempotent',
    actorId: 'act_zhang',
    sessionId: 'ses_11111111111111111111111111111111',
    role: 'user',
    content: '同一条消息写两遍',
    createdAt: '2020-01-02T00:00:00.000Z',
  };
  assert.equal(recordMemberChatMessage(db, payload).ok, true);
  assert.equal(recordMemberChatMessage(db, payload).ok, true);
  assert.equal(countMessages(), before + 1);
});

test('成员对话记录：非法角色报错，缺内容不写库', () => {
  assert.throws(
    () => recordMemberChatMessage(db, { role: 'system', actorId: 'a', sessionId: 's', content: 'x' }),
    (error) => error.code === 'MEMBER_CHAT_ROLE_INVALID',
  );
  const before = countMessages();
  assert.equal(recordMemberChatMessage(db, { role: 'user', actorId: '', sessionId: '', content: '' }).ok, false);
  assert.equal(countMessages(), before);
});

test('取消息：按时间窗过滤，时间升序', () => {
  recordMemberChatMessage(db, {
    messageId: 'amsg_window_old',
    actorId: 'act_window',
    sessionId: 'ses_window',
    role: 'user',
    content: '窗口之前的话',
    createdAt: '2025-06-01T00:00:00.000Z',
  });
  recordMemberChatMessage(db, {
    messageId: 'amsg_window_new',
    actorId: 'act_window',
    sessionId: 'ses_window',
    role: 'assistant',
    content: '窗口之内的话',
    createdAt: '2025-06-02T00:00:00.000Z',
  });
  const rows = listMemberChatMessages(db, {
    since: '2025-06-01T12:00:00.000Z',
    until: '2025-06-03T00:00:00.000Z',
  });
  assert.deepEqual(rows.map((one) => one.message_id), ['amsg_window_new']);
});

test('画像解析：严格 JSON 与带围栏/带废话的输出都能取到，解析不出返回 null', () => {
  const good = parseMemberProfile('{"profile":"要结论先行","preferences":["别反问"],"ai_strengths":["先给方案"],"ai_issues":["重复问已知信息"]}');
  assert.equal(good.profile, '要结论先行');
  assert.deepEqual(good.preferences, ['别反问']);
  assert.deepEqual(good.ai_issues, ['重复问已知信息']);

  const fenced = parseMemberProfile('好的，这是结果：\n```json\n{"profile":"关注数据准确性","preferences":[],"ai_strengths":[],"ai_issues":[]}\n```');
  assert.equal(fenced.profile, '关注数据准确性');

  assert.equal(parseMemberProfile('模型今天心情不好，不想输出 JSON'), null);
  assert.equal(parseMemberProfile('{}'), null);
  assert.equal(parseMemberProfile(null), null);
});

test('每日分析：按成员分组写画像，source 用真实消息 id，同日重跑覆盖', async () => {
  resetMemberMemory();
  const now = new Date('2027-01-01T20:10:00.000Z'); // 北京时间 04:10
  const sessionId = 'ses_22222222222222222222222222222222';
  recordMemberChatMessage(db, {
    messageId: 'amsg_a1', actorId: 'act_li', sessionId, role: 'user',
    content: '我要的是结论，不要过程。', createdAt: '2027-01-01T12:00:00.000Z',
  });
  recordMemberChatMessage(db, {
    messageId: 'amsg_a2', actorId: 'act_li', sessionId, role: 'assistant',
    content: '结论：按期可交付。', createdAt: '2027-01-01T12:00:05.000Z',
  });

  const calls = [];
  const first = await analyzeMemberProfiles(db, {
    now,
    chat: fakeChat({
      profile: '说话直接，只要结论',
      preferences: ['结论先行'],
      ai_strengths: ['直接给结果'],
      ai_issues: ['先讲了一堆过程'],
    }, { calls }),
  });
  assert.equal(first.actors, 1);
  assert.equal(first.written, 1);
  assert.equal(first.failed, 0);
  // 一位成员一次模型调用；提示词里带着这一轮的真实对话
  assert.equal(calls.length, 1);
  assert.match(calls[0].user, /我要的是结论，不要过程。/);
  assert.match(calls[0].system, /只输出一个 JSON 对象/);

  const profile = getMemberProfileByDate(db, 'act_li', beijingDateKey(now));
  assert.equal(profile.profile, '说话直接，只要结论');
  assert.deepEqual(profile.preferences, ['结论先行']);
  assert.deepEqual(profile.ai_strengths, ['直接给结果']);
  assert.deepEqual(profile.ai_issues, ['先讲了一堆过程']);
  assert.equal(profile.message_count, 2);
  assert.deepEqual(profile.source.map((one) => one.message_id), ['amsg_a1', 'amsg_a2']);

  // 同一天重跑：覆盖同一行，不新增
  const again = await analyzeMemberProfiles(db, {
    now: new Date('2027-01-01T21:10:00.000Z'),
    chat: fakeChat({ profile: '说话直接，只要结论；在意交付日期', preferences: [], ai_strengths: [], ai_issues: [] }),
  });
  assert.equal(again.written, 1);
  const rows = db.prepare('SELECT * FROM member_profiles WHERE actor_id = ?').all('act_li');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].profile, '说话直接，只要结论；在意交付日期');
});

test('每日分析：解析失败重试一次后跳过该成员，不落画像、不把原始文本当画像', async () => {
  resetMemberMemory();
  const now = new Date('2027-01-03T20:10:00.000Z');
  recordMemberChatMessage(db, {
    messageId: 'amsg_bad1', actorId: 'act_bad', sessionId: 'ses_bad', role: 'user',
    content: '这条成员的画像模型一直给不出 JSON', createdAt: '2027-01-03T12:00:00.000Z',
  });
  const calls = [];
  const result = await analyzeMemberProfiles(db, {
    now,
    chat: fakeChat('这不是 JSON，是模型的牢骚', { calls }),
  });
  assert.equal(result.failed, 1);
  assert.equal(result.written, 0);
  assert.equal(calls.length, 2, '解析失败应重试一次');
  assert.equal(getLatestMemberProfile(db, 'act_bad'), null);
  assert.equal(db.prepare('SELECT * FROM member_profiles WHERE actor_id = ?').all('act_bad').length, 0);
});

test('每日分析：一位成员失败不影响另一位', async () => {
  resetMemberMemory();
  const now = new Date('2027-01-04T20:10:00.000Z');
  recordMemberChatMessage(db, {
    messageId: 'amsg_mix_ok', actorId: 'act_ok', sessionId: 'ses_mix', role: 'user',
    content: '正常成员', createdAt: '2027-01-04T12:00:00.000Z',
  });
  recordMemberChatMessage(db, {
    messageId: 'amsg_mix_bad', actorId: 'act_mixbad', sessionId: 'ses_mix', role: 'user',
    content: '另一位的对话', createdAt: '2027-01-04T12:01:00.000Z',
  });
  const result = await analyzeMemberProfiles(db, {
    now,
    chat: async ({ user }) => (
      user.includes('正常成员')
        ? '{"profile":"要短答案","preferences":[],"ai_strengths":[],"ai_issues":[]}'
        : '模型炸了'
    ),
  });
  assert.equal(result.actors, 2);
  assert.equal(result.written, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.errors[0].actor_id, 'act_mixbad');
  assert.equal(getLatestMemberProfile(db, 'act_ok').profile, '要短答案');
});

test('每日分析：24 小时没人说话时不产画像、不报错', async () => {
  resetMemberMemory();
  let called = 0;
  const result = await analyzeMemberProfiles(db, {
    now: new Date('2027-02-01T20:10:00.000Z'),
    chat: async () => {
      called += 1;
      return '{}';
    },
  });
  assert.equal(result.actors, 0);
  assert.equal(result.written, 0);
  assert.equal(result.failed, 0);
  assert.equal(called, 0, '没有对话就不该打模型');
  assert.equal(Number(db.prepare('SELECT COUNT(*) AS n FROM member_profiles').get().n), 0);
});

test('每天 04:00：北京时间没到点不跑，到了跑一次，当天不再跑', async () => {
  resetMemberMemory();
  const early = new Date('2026-12-31T19:00:00.000Z'); // 北京时间 03:00
  assert.equal(beijingHour(early), 3);
  const beforeRun = await tickMemberProfiles(db, early, { chat: fakeChat('{}') });
  assert.equal(beforeRun.ran, false);
  assert.equal(beforeRun.reason, 'before_0400');
  assert.equal(getMemberMemoryJob(db), null, '没到点不该写标记');

  recordMemberChatMessage(db, {
    messageId: 'amsg_tick', actorId: 'act_tick', sessionId: 'ses_tick', role: 'user',
    content: '04:00 之后应该有画像',
    createdAt: '2026-12-31T20:00:00.000Z', // 北京时间 04:00，在 24 小时窗口内
  });

  const atFour = new Date('2026-12-31T20:05:00.000Z'); // 北京时间 2027-01-01 04:05
  assert.equal(beijingHour(atFour), 4);
  const ran = await tickMemberProfiles(db, atFour, {
    chat: fakeChat({ profile: '04:00 学到的画像', preferences: [], ai_strengths: [], ai_issues: [] }),
  });
  assert.equal(ran.ran, true);
  assert.equal(ran.written, 1);
  assert.equal(ran.profile_date, '2027-01-01');
  const job = getMemberMemoryJob(db);
  assert.equal(job.last_run_date, '2027-01-01');
  assert.equal(job.last_status, 'succeeded');

  let called = 0;
  const second = await tickMemberProfiles(db, new Date('2027-01-01T02:00:00.000Z'), { // 北京时间 10:00
    chat: async () => {
      called += 1;
      return '{}';
    },
  });
  assert.equal(second.ran, false);
  assert.equal(second.reason, 'already_run');
  assert.equal(called, 0, '当天已跑过就不该再打模型');
  assert.equal(getLatestMemberProfile(db, 'act_tick').profile, '04:00 学到的画像');
});

test('每天 04:00：分析失败也记标记，不会每个 tick 重跑', async () => {
  resetMemberMemory();
  const now = new Date('2027-03-01T20:10:00.000Z'); // 北京时间 04:10
  recordMemberChatMessage(db, {
    messageId: 'amsg_tick_fail', actorId: 'act_tickfail', sessionId: 'ses_tickfail', role: 'user',
    content: '模型服务挂了',
    createdAt: '2027-03-01T12:00:00.000Z',
  });
  const ran = await tickMemberProfiles(db, now, { chat: fakeChat('非 JSON') });
  assert.equal(ran.ran, true);
  assert.equal(ran.status, 'partial');
  const job = getMemberMemoryJob(db);
  assert.equal(job.last_run_date, beijingDateKey(now));
  assert.equal(job.last_status, 'partial');

  const second = await tickMemberProfiles(db, now, {
    chat: async () => {
      throw new Error('不该被调用');
    },
  });
  assert.equal(second.ran, false);
  assert.equal(second.reason, 'already_run');
});

test('画像注入：没有画像返回空串，有画像时标注「自动学习、可能过时」且不超过上限', () => {
  assert.equal(memberProfileContextBlock(null), '');
  assert.equal(memberProfileContextBlock({ profile: '', preferences: [], ai_strengths: [], ai_issues: [] }), '');

  const block = memberProfileContextBlock({
    profile: '结论先行，别铺垫',
    preferences: ['要带数据来源'],
    ai_issues: ['重复问已经说过的信息'],
    ai_strengths: ['先给方案'],
  });
  assert.match(block, /系统自动学习所得，可能过时/);
  assert.match(block, /与本人明确要求冲突时以本人要求为准/);
  assert.match(block, /结论先行，别铺垫/);
  assert.ok(block.length <= PROFILE_BLOCK_MAX_CHARS, `注入文本超长：${block.length}`);

  const long = memberProfileContextBlock({ profile: '长'.repeat(2000), preferences: [], ai_strengths: [], ai_issues: [] });
  assert.ok(long.length <= PROFILE_BLOCK_MAX_CHARS, `超长画像应被截断：${long.length}`);
  assert.ok(long.endsWith('…'));
});

test('画像注入：按成员取最近一份，平台侧与项目侧同一条路径', () => {
  upsertMemberProfile(db, {
    actorId: 'act_inject',
    profileDate: '2027-01-05',
    profile: '旧画像',
    preferences: [],
    aiStrengths: [],
    aiIssues: [],
  });
  upsertMemberProfile(db, {
    actorId: 'act_inject',
    profileDate: '2027-01-06',
    profile: '新画像',
    preferences: ['要数字'],
    aiStrengths: [],
    aiIssues: [],
  });
  const latest = getLatestMemberProfile(db, 'act_inject');
  assert.equal(latest.profile, '新画像');
  assert.deepEqual(latest.preferences, ['要数字']);
  assert.equal(getLatestMemberProfile(db, ''), null);
  assert.equal(getLatestMemberProfile(db, 'act_不存在'), null);
});

test('画像写入：缺 actor_id 报错，缺日期按北京时间当天算', () => {
  assert.throws(
    () => upsertMemberProfile(db, { profile: 'x' }),
    (error) => error.code === 'MEMBER_PROFILE_ACTOR_REQUIRED',
  );
  const row = upsertMemberProfile(db, { actorId: 'act_nodate', profile: '没给日期' });
  assert.equal(row.profile_date, beijingDateKey());
  assert.equal(row.message_count, 0);
});

test('任务标记：upsert 只保留一行', () => {
  saveMemberMemoryJob(db, { dateKey: '2027-01-07', status: 'succeeded', summary: '第一次' });
  saveMemberMemoryJob(db, { dateKey: '2027-01-08', status: 'failed', summary: '第二次' });
  const rows = db.prepare("SELECT * FROM member_memory_jobs WHERE job_key = 'daily_profile'").all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].last_run_date, '2027-01-08');
  assert.equal(rows[0].last_status, 'failed');
});

test('对话记录：会话里的新消息真的落库，且与 messages.jsonl 里那条一致', async () => {
  const sessionsDir = path.join(os.tmpdir(), `sap-member-memory-sessions-${process.pid}-${Date.now()}`);
  process.env.SAP_AGENT_SESSIONS_DIR = sessionsDir;
  try {
    const { createSession, startSessionMessage, stopSession } = await import('../../center/src/ai/agent-session.mjs');
    const session = createSession({ actorId: 'act_session', projectId: '', title: '落库测试' });
    const before = countMessages();
    startSessionMessage(db, session.session_id, { content: '  带空格的原话，要原样存  ' });
    assert.equal(countMessages(), before + 1);

    const row = db.prepare("SELECT * FROM member_chat_messages WHERE session_id = ? AND role = 'user'")
      .get(session.session_id);
    assert.equal(row.actor_id, 'act_session');
    assert.equal(row.scope_key, 'platform');
    assert.match(row.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    // 落库的那条与文件里的那条必须完全对上（同 message_id、同正文、同时间戳），
    // 这样两边随时能对账；正文的 trim 是会话层既有行为，这里跟着走，不另做一套。
    const lines = fs.readFileSync(path.join(sessionsDir, session.session_id, 'messages.jsonl'), 'utf8')
      .split(/\r?\n/).filter(Boolean);
    const fileRow = JSON.parse(lines[0]);
    assert.equal(row.message_id, fileRow.message_id);
    assert.equal(row.content, fileRow.content);
    assert.equal(row.created_at, fileRow.created_at);

    // 后台那一轮没人应答（测试环境没配模型）：标记取消，别让它在收尾时继续跑
    stopSession(session.session_id);
  } finally {
    delete process.env.SAP_AGENT_SESSIONS_DIR;
    await fs.promises.rm(sessionsDir, { recursive: true, force: true }).catch(() => {});
  }
});
