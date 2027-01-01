// 自动化任务执行器：到点由 Center 自己跑一轮，复用 AI 助手会话（agent-session）。
//
// 为什么复用会话：一次任务就是「发一条消息给助手，等它答完」。会话文件里留着完整上下文，
// 页面能直接打开这次运行去看它做了什么，不必另造一套执行记录。

import { createSession, startSessionMessage } from '../ai/agent-session.mjs';
import {
  advanceTaskSchedule,
  finishAutomationRun,
  hasRunningRun,
  listDueTasks,
  startAutomationRun,
} from '../db/automation.mjs';
import {
  beijingDateKey,
  beijingHour,
  getMemberMemoryJob,
  listMemberChatMessages,
  saveMemberMemoryJob,
  upsertMemberProfile,
} from '../db/member-memory.mjs';
import { memberProfileSystemPrompt, memberProfileUserPrompt } from '../ai/prompts.mjs';
import { chatWithRaw, extractJson } from '../ai/provider.mjs';

/** 调度器默认轮询间隔：30 秒。 */
export const SCHEDULER_INTERVAL_MS = 30_000;
/** 一次 tick 最多拉起几个任务，防止积压时把 Center 压垮。 */
export const SCHEDULER_BATCH = 20;

/** 成员画像的每日分析时点：北京时间 04:00。 */
export const MEMBER_PROFILE_HOUR = 4;
/** 一次分析最多处理几个成员（防积压）。 */
export const MEMBER_PROFILE_MAX_MEMBERS = 20;
/** 每人最多喂多少条消息、每条最多多少字：画像只要要点，喂满一窗反而稀释重点。 */
export const MEMBER_PROFILE_MAX_MESSAGES = 60;
export const MEMBER_PROFILE_MAX_CHARS = 1500;
/** 解析失败时多试一次（模型偶尔会带 Markdown 或漏字段）。 */
export const MEMBER_PROFILE_RETRY = 1;

const PROFILE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** 把模型返回解析成画像结构；解析不出来返回 null（调用方重试一次或跳过该成员）。 */
export function parseMemberProfile(raw) {
  const value = typeof raw === 'string' ? extractJson(raw) : raw;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const text = (list) => {
    const items = Array.isArray(list) ? list : list ? [list] : [];
    return items
      .map((one) => {
        if (typeof one === 'string') return one.trim();
        if (one && typeof one === 'object') {
          return String(one.text ?? one.issue ?? one.point ?? one.strength ?? '').trim();
        }
        return '';
      })
      .filter(Boolean)
      .slice(0, 8);
  };

  const profile = typeof value.profile === 'string' ? value.profile.trim() : '';
  const result = {
    profile: profile.slice(0, 500),
    preferences: text(value.preferences),
    ai_strengths: text(value.ai_strengths),
    ai_issues: text(value.ai_issues),
  };
  // 全空说明模型没给出画像：宁可当失败重试，也不要把空壳写成一份画像
  if (!result.profile && !result.preferences.length && !result.ai_strengths.length && !result.ai_issues.length) {
    return null;
  }
  return result;
}

/**
 * 默认的模型调用：拿原始文本交给上层统一容错解析。
 *
 * 用 responseFormatJson 让服务按 json_object 返回，但解析失败时 provider 会把原文挂在
 * error.raw 上——这里把它捞回来，交给 extractJson 再试一次，而不是整轮判死。
 */
async function callProfileModel({ system, user }) {
  const { data } = await chatWithRaw({ system, user, responseFormatJson: true });
  if (typeof data === 'string') return data;
  return data === undefined || data === null ? '' : JSON.stringify(data);
}

/** 分析一位成员：组提示词 → 调模型 → 容错解析；失败重试一次，仍失败返回 error。 */
async function analyzeOneMember({ actorId, profileDate, messages, chat }) {
  const picked = messages
    .slice(-MEMBER_PROFILE_MAX_MESSAGES)
    .map((one) => ({
      role: one.role,
      created_at: one.created_at,
      content: String(one.content ?? '').slice(0, MEMBER_PROFILE_MAX_CHARS),
    }));
  const user = memberProfileUserPrompt({ actorId, profileDate, messages: picked });
  let lastError = 'AI 没有返回画像';
  for (let attempt = 0; attempt <= MEMBER_PROFILE_RETRY; attempt += 1) {
    try {
      const raw = await chat({ system: memberProfileSystemPrompt(), user });
      const parsed = parseMemberProfile(raw);
      if (parsed) return { profile: parsed, error: null };
      lastError = 'AI 返回的内容里没有可用的画像 JSON';
    } catch (error) {
      lastError = String(error?.message || error);
    }
  }
  return { profile: null, error: lastError };
}

/**
 * 分析过去 24 小时的对话，给每位成员写一份当日画像（同成员同日覆盖）。
 *
 * chat 可注入（测试用假数据，不碰真实模型）；24 小时没人说话时不产画像、不算错。
 * @returns {Promise<{ since: string, until: string, actors: number, written: number, failed: number, errors: Array<object> }>}
 */
export async function analyzeMemberProfiles(db, { now = new Date(), chat = null, maxMembers = MEMBER_PROFILE_MAX_MEMBERS } = {}) {
  const until = now.toISOString();
  const since = new Date(now.getTime() - PROFILE_WINDOW_MS).toISOString();
  const rows = listMemberChatMessages(db, { since, until });

  const groups = new Map();
  for (const row of rows) {
    const actorId = String(row.actor_id ?? '').trim();
    if (!actorId) continue;
    if (!groups.has(actorId)) groups.set(actorId, []);
    groups.get(actorId).push(row);
  }

  const result = { since, until, actors: groups.size, written: 0, failed: 0, errors: [] };
  if (groups.size === 0) return result;

  const profileDate = beijingDateKey(now);
  const call = chat ?? callProfileModel;
  let handled = 0;
  for (const [actorId, list] of groups) {
    if (handled >= maxMembers) break;
    handled += 1;
    const { profile, error } = await analyzeOneMember({ actorId, profileDate, messages: list, chat: call });
    if (!profile) {
      // 跳过该成员并记一笔，不让一个人的失败带走整轮分析
      result.failed += 1;
      result.errors.push({ actor_id: actorId, error });
      continue;
    }
    upsertMemberProfile(db, {
      actorId,
      profileDate,
      profile: profile.profile,
      preferences: profile.preferences,
      aiStrengths: profile.ai_strengths,
      aiIssues: profile.ai_issues,
      // 依据用真实的消息与会话 id（不按模型说的写，避免编造出处）
      source: list.slice(-200).map((one) => ({ message_id: one.message_id, session_id: one.session_id })),
      messageCount: list.length,
    });
    result.written += 1;
  }
  return result;
}

/**
 * 每天北京时间 04:00 之后跑一次画像分析；当天跑过就跳过。
 *
 * 标记写在 member_memory_jobs：成败都记，当天不重复跑（模型服务坏了不该每 30 秒打一次）。
 * Center 停机错过 04:00 时，启动后第一次 tick 会补跑。
 */
export async function tickMemberProfiles(db, now = new Date(), options = {}) {
  const dateKey = beijingDateKey(now);
  if (beijingHour(now) < MEMBER_PROFILE_HOUR) {
    return { ran: false, reason: 'before_0400', profile_date: dateKey };
  }
  const job = getMemberMemoryJob(db);
  if (job && job.last_run_date === dateKey) {
    return { ran: false, reason: 'already_run', profile_date: dateKey, status: job.last_status ?? null };
  }

  try {
    const result = await analyzeMemberProfiles(db, { ...options, now });
    const status = result.failed > 0 ? 'partial' : 'succeeded';
    const summary = result.actors === 0
      ? '过去 24 小时没有成员对话，未产画像'
      : `成员画像 ${result.written}/${result.actors} 份`;
    saveMemberMemoryJob(db, { dateKey, status, summary });
    return { ran: true, profile_date: dateKey, status, ...result };
  } catch (error) {
    saveMemberMemoryJob(db, { dateKey, status: 'failed', summary: String(error?.message || error) });
    throw error;
  }
}

/**
 * 跑一次任务：建会话 → 发消息 → 后台跑完回填运行记录。
 * @returns {{ run: object, session: object }}
 */
export function runAutomationTask(db, task, { triggerType = 'schedule', actorId = null } = {}) {
  const projectId = task.scope === 'project' ? task.project_id : '';
  const sessionActor = actorId || task.created_by || 'automation';
  const session = createSession({
    actorId: sessionActor,
    projectId,
    title: `[自动化] ${task.title}`,
  });

  const run = startAutomationRun(db, {
    taskId: task.task_id,
    triggerType,
    actorId: actorId || task.created_by || null,
    sessionId: session.session_id,
  });

  startSessionMessage(db, session.session_id, { content: task.prompt }, {
    onDone: (outcome) => {
      try {
        finishAutomationRun(db, run.run_id, {
          status: outcome.status === 'cancelled' ? 'cancelled' : 'succeeded',
          summary: outcome.answer,
          error: outcome.error,
        });
      } catch (error) {
        console.error(`自动化任务 ${task.task_id} 运行记录回填失败：${error.message}`);
      }
    },
  });

  return { run, session };
}

/**
 * 扫一遍到期任务并拉起。先推进下次执行时间再跑，
 * 这样即使这一轮跑失败，也不会在同一时刻被反复触发。
 * @param {object} db
 * @param {Date} [now]
 * @param {{ execute?: typeof runAutomationTask }} [options] 测试可替换执行器
 * @returns {{ due: number, started: number, skipped: number, failed: number }}
 */
export function tickAutomation(db, now = new Date(), options = {}) {
  const execute = options.execute ?? runAutomationTask;
  const due = listDueTasks(db, now, SCHEDULER_BATCH);
  const result = { due: due.length, started: 0, skipped: 0, failed: 0 };
  if (!due.length) return result;

  for (const task of due) {
    try {
      advanceTaskSchedule(db, task, now);
    } catch (error) {
      // 规则坏了（例如时区被改坏）：停用并记一笔，避免每个 tick 都报一遍
      db.prepare('UPDATE automation_tasks SET enabled = 0, next_run_at = NULL WHERE task_id = ?')
        .run(task.task_id);
      result.failed += 1;
      console.error(`自动化任务 ${task.task_id} 规则无法计算，已停用：${error.message}`);
      continue;
    }

    if (hasRunningRun(db, task.task_id)) {
      result.skipped += 1;
      continue;
    }

    try {
      execute(db, task, { triggerType: 'schedule' });
      result.started += 1;
    } catch (error) {
      result.failed += 1;
      console.error(`自动化任务 ${task.task_id} 触发失败：${error.message}`);
    }
  }
  return result;
}

/**
 * Center 重启后收拾上一轮没结束的运行：进程已经没了，这些运行不会再有回调。
 * @returns {number} 标记为失败的运行条数
 */
export function recoverInterruptedRuns(db) {
  const now = new Date().toISOString();
  const stale = db
    .prepare(`SELECT run_id, task_id FROM automation_runs WHERE status = 'running'`)
    .all();
  if (!stale.length) return 0;
  const update = db.prepare(
    `UPDATE automation_runs SET status = 'failed', error = ?, finished_at = ? WHERE run_id = ?`,
  );
  for (const row of stale) {
    update.run('Center 重启，这一轮运行中断', now, row.run_id);
    db.prepare(`UPDATE automation_tasks SET last_status = 'failed', updated_at = ? WHERE task_id = ?`)
      .run(now, row.task_id);
  }
  return stale.length;
}

/**
 * 启动调度循环。返回 stop() 供优雅退出；tick() 供测试手动触发。
 */
export function startScheduler(db, options = {}) {
  const intervalMs = Number(options.intervalMs ?? SCHEDULER_INTERVAL_MS);
  let busy = false;
  let profileBusy = false;
  let timer = null;

  // 成员画像分析与自动化任务是两条独立的链：画像跑 LLM、耗时长，
  // 不能被 30 秒一轮的 tick 卡住，也不能让上一轮没跑完就叠一轮。
  const tickProfiles = async (now = new Date()) => {
    if (profileBusy) return null;
    profileBusy = true;
    try {
      return await tickMemberProfiles(db, now);
    } catch (error) {
      console.error(`成员画像分析失败：${error.message}`);
      return null;
    } finally {
      profileBusy = false;
    }
  };

  const tick = () => {
    if (busy) return null;
    busy = true;
    try {
      const result = tickAutomation(db, new Date());
      // 画像分析不阻塞本轮 tick：它是异步的，跑多长都不影响自动化任务派发
      void tickProfiles();
      return result;
    } catch (error) {
      console.error(`自动化任务调度失败：${error.message}`);
      return null;
    } finally {
      busy = false;
    }
  };

  timer = setInterval(tick, intervalMs);
  timer.unref?.();
  // 启动先跑一次：Center 停机期间错过的任务在启动后立刻补上（只补一次，不会补一串）
  tick();

  return {
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    tick,
    tickProfiles,
  };
}
