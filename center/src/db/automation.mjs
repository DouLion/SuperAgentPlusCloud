// 自动化任务存储：定时运行 / 临时手动运行，分平台侧与项目侧。
//
// 与既有 tasks（认领-评审-提交那条链）是两回事：这里是「到点由 Center 自己跑一次」的任务，
// 只有任务定义与运行记录，没有认领、租约和评审。

import { appendEvent } from './events.mjs';
import { assertProjectExists } from './projects.mjs';
import { PLATFORM_PROJECT_ID, ensurePlatformProject } from './platform-project.mjs';
import { paginate } from './pagination.mjs';
import { codedError, newId, nowIso, pick } from './json.mjs';
import { nextRun, parseSchedule } from '../schedule/rrule.mjs';

export const AUTOMATION_SCOPES = ['platform', 'project'];
export const AUTOMATION_MODES = ['scheduled', 'manual'];
/** 运行状态：与 automation_runs.status 的 CHECK 一致。 */
export const AUTOMATION_RUN_STATUSES = ['running', 'succeeded', 'failed', 'cancelled'];
/** 未显式给时区时用这个（与平台默认时区一致）。 */
export const AUTOMATION_DEFAULT_TIMEZONE = 'Asia/Shanghai';

const RUN_COLUMNS = `run_id, task_id, trigger_type, status, session_id, actor_id,
  started_at, finished_at, summary, error, created_at`;

/** 读取范围与归属：平台侧不带项目，项目侧必须有项目。 */
function normalizeScope(input) {
  const scope = String(pick(input, 'scope') ?? 'project').trim() || 'project';
  if (!AUTOMATION_SCOPES.includes(scope)) {
    throw codedError(
      'AUTOMATION_SCOPE_INVALID',
      `非法的任务范围：${scope}（可选 ${AUTOMATION_SCOPES.join(' / ')}）`,
      400,
    );
  }
  return scope;
}

function normalizeProjectId(db, scope, input) {
  const projectId = String(pick(input, 'project_id', 'projectId') ?? '').trim();
  if (scope === 'platform') {
    // 平台侧没有真实项目，但 events.project_id 是外键：挂到系统项目上（与平台资产同一口径）
    return ensurePlatformProject(db);
  }
  if (!projectId) {
    throw codedError('AUTOMATION_PROJECT_REQUIRED', '项目侧任务必须指定所属项目', 400);
  }
  return projectId;
}

function normalizeMode(input) {
  const value = String(pick(input, 'execution_mode', 'executionMode', 'mode') ?? '').trim();
  if (!value) return '';
  if (!AUTOMATION_MODES.includes(value)) {
    throw codedError(
      'AUTOMATION_MODE_INVALID',
      `非法的执行方式：${value}（可选 ${AUTOMATION_MODES.join(' / ')}）`,
      400,
    );
  }
  return value;
}

function normalizeTitle(input) {
  const title = String(pick(input, 'title') ?? '').trim();
  if (!title) throw codedError('AUTOMATION_TITLE_REQUIRED', '任务名称不能为空', 400);
  if (title.length > 120) throw codedError('AUTOMATION_TITLE_TOO_LONG', '任务名称最多 120 个字符', 400);
  return title;
}

function normalizePrompt(input) {
  const prompt = String(pick(input, 'prompt') ?? '').trim();
  if (!prompt) throw codedError('AUTOMATION_PROMPT_REQUIRED', '任务内容不能为空', 400);
  if (prompt.length > 20000) {
    throw codedError('AUTOMATION_PROMPT_TOO_LONG', '任务内容最多 20000 个字符', 400);
  }
  return prompt;
}

/**
 * 解析定时规则；返回 { rule, rrule, timezone, next_run_at }。
 * 手动任务没有规则，next_run_at 为空。
 */
function resolveSchedule(input, previous = null) {
  const mode = normalizeMode(input) || previous?.execution_mode || 'scheduled';
  if (mode === 'manual') {
    return { mode, rule: null, rrule: '', timezone: previous?.timezone || AUTOMATION_DEFAULT_TIMEZONE, next_run_at: null };
  }
  const rawRule = pick(input, 'rrule') ?? previous?.rrule ?? '';
  if (!String(rawRule).trim()) {
    throw codedError('AUTOMATION_RRULE_REQUIRED', '定时任务必须填写执行时间', 400);
  }
  const rule = parseSchedule(rawRule, {
    timezone: pick(input, 'timezone') ?? previous?.timezone ?? AUTOMATION_DEFAULT_TIMEZONE,
  });
  return {
    mode,
    rule,
    rrule: rule.text,
    timezone: rule.timezone,
    next_run_at: nextRun(rule, new Date())?.toISOString() ?? null,
  };
}

function rowToTask(row) {
  if (!row) return null;
  return {
    ...row,
    enabled: Number(row.enabled) === 1,
    scope: row.scope,
    execution_mode: row.execution_mode,
  };
}

function rowToRun(row) {
  if (!row) return null;
  return { ...row };
}

function insertEvent(db, task, eventType, actorId, reason) {
  try {
    appendEvent(db, {
      project_id: task.project_id,
      object_type: 'automation_task',
      object_id: task.task_id,
      event_type: eventType,
      actor: actorId || 'system',
      reason,
      refs: { title: task.title, execution_mode: task.execution_mode },
    });
  } catch {
    // 事件写不进去不影响任务本身（与既有任务模块一致的兜底）
  }
}

/** 新建自动化任务。 */
export function createAutomationTask(db, input = {}) {
  const scope = normalizeScope(input);
  const projectId = normalizeProjectId(db, scope, input);
  if (scope === 'project') assertProjectExists(db, projectId);

  const title = normalizeTitle(input);
  const prompt = normalizePrompt(input);
  const schedule = resolveSchedule(input);
  const now = nowIso();
  const taskId = newId('atk');
  const enabled = pick(input, 'enabled') === undefined ? 1 : (pick(input, 'enabled') ? 1 : 0);

  db.prepare(
    `INSERT INTO automation_tasks (
       task_id, scope, project_id, title, prompt, execution_mode, rrule, timezone,
       enabled, next_run_at, last_run_at, last_status, created_by, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
  ).run(
    taskId,
    scope,
    projectId || null,
    title,
    prompt,
    schedule.mode,
    schedule.rrule || null,
    schedule.timezone,
    enabled,
    schedule.next_run_at,
    pick(input, 'created_by', 'createdBy') ?? null,
    now,
    now,
  );

  const task = getAutomationTask(db, taskId);
  insertEvent(db, task, 'automation_task.created', pick(input, 'created_by', 'createdBy'), '创建自动化任务');
  return task;
}

/** 按 ID 取任务；不存在返回 null。 */
export function getAutomationTask(db, taskId) {
  const row = db.prepare('SELECT * FROM automation_tasks WHERE task_id = ?').get(String(taskId ?? ''));
  return rowToTask(row);
}

/**
 * 列出任务。scope / project_id / execution_mode / enabled / q 都可过滤；
 * 传了 page + page_size 才返回分页信封。
 */
export function listAutomationTasks(db, query = {}) {
  const clauses = [];
  const params = [];

  const scope = pick(query, 'scope');
  if (scope) {
    if (!AUTOMATION_SCOPES.includes(scope)) {
      throw codedError('AUTOMATION_SCOPE_INVALID', `非法的任务范围：${scope}`, 400);
    }
    clauses.push('scope = ?');
    params.push(scope);
  }
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const mode = pick(query, 'execution_mode', 'executionMode', 'mode');
  if (mode) {
    if (!AUTOMATION_MODES.includes(mode)) {
      throw codedError('AUTOMATION_MODE_INVALID', `非法的执行方式：${mode}`, 400);
    }
    clauses.push('execution_mode = ?');
    params.push(mode);
  }
  const enabled = pick(query, 'enabled');
  if (enabled !== undefined && enabled !== null && enabled !== '') {
    clauses.push('enabled = ?');
    params.push(String(enabled) === '1' || enabled === true ? 1 : 0);
  }
  const keyword = String(pick(query, 'q') ?? '').trim();
  if (keyword) {
    clauses.push('(title LIKE ? OR prompt LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return paginate(db, {
    query,
    listSql: `SELECT * FROM automation_tasks ${where} ORDER BY updated_at DESC, task_id DESC`,
    countSql: `SELECT COUNT(*) AS n FROM automation_tasks ${where}`,
    params,
    parse: rowToTask,
  });
}

/** 修改任务：标题 / 内容 / 执行方式 / 规则 / 时区 / 启停。 */
export function updateAutomationTask(db, taskId, input = {}) {
  const task = getAutomationTask(db, taskId);
  if (!task) throw codedError('AUTOMATION_TASK_NOT_FOUND', `自动化任务不存在：${taskId}`, 404);

  const title = pick(input, 'title') === undefined ? task.title : normalizeTitle(input);
  const prompt = pick(input, 'prompt') === undefined ? task.prompt : normalizePrompt(input);
  const schedule = resolveSchedule(input, task);
  const enabled = pick(input, 'enabled') === undefined
    ? Number(task.enabled)
    : (pick(input, 'enabled') ? 1 : 0);

  // 规则没变又还在启用中：保留原来的下次执行时间，避免每次编辑都把下次触发推后
  const scheduleChanged = schedule.rrule !== (task.rrule ?? '')
    || schedule.timezone !== task.timezone
    || schedule.mode !== task.execution_mode;
  const nextRunAt = schedule.mode === 'manual'
    ? null
    : (scheduleChanged || !task.next_run_at || enabled === 0
      ? schedule.next_run_at
      : task.next_run_at);

  db.prepare(
    `UPDATE automation_tasks SET
       title = ?, prompt = ?, execution_mode = ?, rrule = ?, timezone = ?,
       enabled = ?, next_run_at = ?, updated_at = ?
     WHERE task_id = ?`,
  ).run(
    title,
    prompt,
    schedule.mode,
    schedule.rrule || null,
    schedule.timezone,
    enabled,
    enabled === 1 ? nextRunAt : null,
    nowIso(),
    taskId,
  );

  const updated = getAutomationTask(db, taskId);
  insertEvent(db, updated, 'automation_task.updated', pick(input, 'actor_id', 'actorId'), '修改自动化任务');
  return updated;
}

/** 删除任务（连同运行记录）。 */
export function deleteAutomationTask(db, taskId) {
  const task = getAutomationTask(db, taskId);
  if (!task) throw codedError('AUTOMATION_TASK_NOT_FOUND', `自动化任务不存在：${taskId}`, 404);
  db.prepare('DELETE FROM automation_runs WHERE task_id = ?').run(taskId);
  db.prepare('DELETE FROM automation_tasks WHERE task_id = ?').run(taskId);
  insertEvent(db, task, 'automation_task.deleted', pick(task, 'created_by'), '删除自动化任务');
  return { ok: true, task_id: taskId };
}

/** 到点该跑的任务：启用、定时、下次执行时间已过。 */
export function listDueTasks(db, now = new Date(), limit = 20) {
  const nowText = now.toISOString();
  return db
    .prepare(
      `SELECT * FROM automation_tasks
       WHERE enabled = 1 AND execution_mode = 'scheduled'
         AND next_run_at IS NOT NULL AND next_run_at <= ?
       ORDER BY next_run_at ASC LIMIT ?`,
    )
    .all(nowText, limit)
    .map(rowToTask);
}

/** 把下次执行时间推到 now 之后；算不出来就停用，避免空转。 */
export function advanceTaskSchedule(db, task, now = new Date()) {
  if (!task?.rrule) return null;
  const rule = parseSchedule(task.rrule, { timezone: task.timezone });
  const upcoming = nextRun(rule, now);
  const nextRunAt = upcoming?.toISOString() ?? null;
  db.prepare('UPDATE automation_tasks SET next_run_at = ?, updated_at = ? WHERE task_id = ?')
    .run(nextRunAt, nowIso(), task.task_id);
  if (!nextRunAt) {
    db.prepare('UPDATE automation_tasks SET enabled = 0 WHERE task_id = ?').run(task.task_id);
  }
  return nextRunAt;
}

/** 某任务是否还有未结束的运行（避免上一轮没跑完又叠一轮）。 */
export function hasRunningRun(db, taskId) {
  const row = db
    .prepare(`SELECT COUNT(*) AS n FROM automation_runs WHERE task_id = ? AND status = 'running'`)
    .get(String(taskId ?? ''));
  return Number(row?.n ?? 0) > 0;
}

/** 记一条运行开始；返回运行行。 */
export function startAutomationRun(db, { taskId, triggerType, actorId = null, sessionId = null }) {
  const task = getAutomationTask(db, taskId);
  if (!task) throw codedError('AUTOMATION_TASK_NOT_FOUND', `自动化任务不存在：${taskId}`, 404);
  const trigger = triggerType === 'manual' ? 'manual' : 'schedule';
  const runId = newId('arun');
  const now = nowIso();
  db.prepare(
    `INSERT INTO automation_runs (${RUN_COLUMNS}) VALUES (?, ?, ?, 'running', ?, ?, ?, NULL, NULL, NULL, ?)`,
  ).run(runId, taskId, trigger, sessionId, actorId, now, now);
  db.prepare('UPDATE automation_tasks SET last_run_at = ?, last_status = ?, updated_at = ? WHERE task_id = ?')
    .run(now, 'running', now, taskId);
  return getAutomationRun(db, runId);
}

/** 结束一条运行：成功带摘要，失败带错误。 */
export function finishAutomationRun(db, runId, { status = 'succeeded', summary = null, error = null, sessionId = null } = {}) {
  const run = getAutomationRun(db, runId);
  if (!run) throw codedError('AUTOMATION_RUN_NOT_FOUND', `运行记录不存在：${runId}`, 404);
  if (!AUTOMATION_RUN_STATUSES.includes(status)) {
    throw codedError('AUTOMATION_RUN_STATUS_INVALID', `非法的运行状态：${status}`, 400);
  }
  const now = nowIso();
  db.prepare(
    `UPDATE automation_runs SET status = ?, summary = ?, error = ?, finished_at = ?,
       session_id = COALESCE(?, session_id) WHERE run_id = ?`,
  ).run(status, summary ? String(summary).slice(0, 4000) : null, error ? String(error).slice(0, 2000) : null, now, sessionId, runId);
  db.prepare('UPDATE automation_tasks SET last_status = ?, updated_at = ? WHERE task_id = ?')
    .run(status, now, run.task_id);
  return getAutomationRun(db, runId);
}

/** 按 ID 取运行记录。 */
export function getAutomationRun(db, runId) {
  const row = db.prepare('SELECT * FROM automation_runs WHERE run_id = ?').get(String(runId ?? ''));
  return rowToRun(row);
}

/** 列出运行记录（按开始时间倒序），可分页。 */
export function listAutomationRuns(db, query = {}) {
  const clauses = [];
  const params = [];
  const taskId = pick(query, 'task_id', 'taskId');
  if (taskId) {
    clauses.push('task_id = ?');
    params.push(taskId);
  }
  const status = pick(query, 'status');
  if (status) {
    if (!AUTOMATION_RUN_STATUSES.includes(status)) {
      throw codedError('AUTOMATION_RUN_STATUS_INVALID', `非法的运行状态：${status}`, 400);
    }
    clauses.push('status = ?');
    params.push(status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return paginate(db, {
    query,
    listSql: `SELECT * FROM automation_runs ${where} ORDER BY started_at DESC, run_id DESC`,
    countSql: `SELECT COUNT(*) AS n FROM automation_runs ${where}`,
    params,
    parse: rowToRun,
  });
}
