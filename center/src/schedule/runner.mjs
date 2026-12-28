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

/** 调度器默认轮询间隔：30 秒。 */
export const SCHEDULER_INTERVAL_MS = 30_000;
/** 一次 tick 最多拉起几个任务，防止积压时把 Center 压垮。 */
export const SCHEDULER_BATCH = 20;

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
  let timer = null;

  const tick = () => {
    if (busy) return null;
    busy = true;
    try {
      return tickAutomation(db, new Date());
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
  };
}
