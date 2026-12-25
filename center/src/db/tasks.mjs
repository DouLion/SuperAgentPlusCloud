// Center 任务与认领存储（T7 归置）。

import { appendEvent } from './events.mjs';
import { notifyTaskAvailable } from '../notify/notifier.mjs';
import { TASK_STATUSES, TASK_CONCERNS, CORE_CONCERNS } from './enums.mjs';
import { assertProjectExists } from './projects.mjs';
import { assertQuestionInProject } from './questions.mjs';
import { getRequirement } from './requirements.mjs';
import { getActor } from './actors.mjs';
import { normalizeDoneWhen } from './checklist.mjs';
import { isSafePath } from '../boundary/match.mjs';
import { paginate } from './pagination.mjs';
import { projectRoles } from '../auth/policy.mjs';
import {
  camel,
  codedError,
  decodeJson,
  encodeJson,
  jsonField,
  newId,
  nowIso,
  pick,
  required,
} from './json.mjs';

const INSERT_TASK = `INSERT INTO tasks (
  task_id, project_id, requirement_id, serves_item_ids, related_question_id,
  purpose, scope, non_scope, done_when, acceptance_evidence, blocked_by,
  status, role_hint, concern, allowed_paths, assignee_id, assigned_by, assigned_at,
  assignment_source, is_simple, simple_change, created_by, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * 关注点校验（P13）：可选，缺省 other。
 * 旧枚举（data_source/processing/presentation/acceptance/integration）仍接受，用于兼容历史数据。
 */
export function normalizeConcern(value) {
  if (value === undefined || value === null || value === '') return 'other';
  if (!TASK_CONCERNS.includes(value) && value !== 'none') {
    throw codedError(
      'TASK_CONCERN_INVALID',
      `非法的关注点：${value}（可选 ${[...TASK_CONCERNS, 'none'].join(' / ')}，留空表示未分类）`,
      400,
    );
  }
  return value === 'none' ? 'other' : value;
}

/**
 * 校验任务声明的允许路径：非空、非绝对、不含 `..`。
 * 不填表示未声明边界（不是错误）。
 */
function normalizeAllowedPaths(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw codedError('ALLOWED_PATHS_INVALID', 'allowed_paths 必须是数组', 400);
  }
  const seen = new Set();
  const out = [];
  for (const [index, item] of value.entries()) {
    const position = `第 ${index + 1} 项`;
    if (!isSafePath(item)) {
      throw codedError(
        'ALLOWED_PATHS_INVALID',
        `allowed_paths ${position} 非法：不能为空、不能是绝对路径、不能包含 ..`,
        400,
      );
    }
    const path = String(item).trim().replace(/\\/g, '/');
    if (seen.has(path)) continue;
    seen.add(path);
    out.push(path);
  }
  return out;
}

function parseTask(row) {
  if (!row) return null;
  return {
    ...row,
    serves_item_ids: decodeJson(row.serves_item_ids, []),
    done_when: parseDoneWhen(row.done_when),
    acceptance_evidence: decodeJson(row.acceptance_evidence, []),
    blocked_by: decodeJson(row.blocked_by, []),
    allowed_paths: decodeJson(row.allowed_paths, []),
    is_simple: Boolean(row.is_simple),
    // 进度：0-100。旧库补列后默认 0，这里保证一定是数字。
    progress: Number(row.progress ?? 0),
  };
}

/** 旧数据里 done_when 存的是字符串数组；读出时统一补成 { text, check }。 */
function parseDoneWhen(raw) {
  const list = decodeJson(raw, []);
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    if (typeof item === 'string') return { text: item, check: { kind: 'manual' } };
    if (!item || typeof item !== 'object') return { text: String(item), check: { kind: 'manual' } };
    const check = item.check && typeof item.check === 'object' ? item.check : { kind: 'manual' };
    return {
      text: String(item.text ?? ''),
      check: check.kind === 'command'
        ? { kind: 'command', run: String(check.run ?? '') }
        : { kind: 'manual' },
    };
  });
}

/**
 * 新建任务。必填 project_id、purpose、done_when（非空数组）；
 * requirement_id / serves_item_ids / related_question_id / scope / non_scope /
 * acceptance_evidence / blocked_by / created_by 均可空。默认 status=draft。
 * @returns {object} 已解析 JSON 字段的完整任务行
 */
export function createTask(db, input = {}) {
  const taskId = pick(input, 'task_id', 'taskId') ?? newId('task');
  const projectId = required(input, 'project_id', 'projectId');
  const purpose = required(input, 'purpose');
  const doneWhen = normalizeDoneWhen(pick(input, 'done_when', 'doneWhen'));

  const status = pick(input, 'status') ?? 'draft';
  if (!TASK_STATUSES.includes(status)) {
    throw new Error(`非法的任务状态：${status}`);
  }

  // P14：主干降级为可选来源。任务只要挂在需求或直接挂项目即可，不再强制 serves_item_ids。

  assertProjectExists(db, projectId);

  const requirementId = pick(input, 'requirement_id', 'requirementId');
  if (requirementId !== undefined && requirementId !== null && !getRequirement(db, requirementId)) {
    throw new Error(`需求不存在：${requirementId}`);
  }

  // 待决问题必须是本项目里真实存在的问题，不能只填一个字符串。
  const questionId = pick(input, 'related_question_id', 'relatedQuestionId');
  if (questionId !== undefined && questionId !== null && String(questionId).trim() !== '') {
    assertQuestionInProject(db, questionId, projectId);
  }

  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  const createdBy = pick(input, 'created_by', 'createdBy');
  const assigneeId = pick(input, 'assignee_id', 'assigneeId') ?? null;
  if (assigneeId && !getActor(db, assigneeId)) {
    throw codedError('ASSIGNEE_NOT_FOUND', `负责人不存在：${assigneeId}`, 404);
  }
  const isSimple = pick(input, 'is_simple', 'isSimple') ? 1 : 0;
  const simpleChange = pick(input, 'simple_change', 'simpleChange') ?? null;

  db.prepare(INSERT_TASK).run(
    taskId,
    projectId,
    requirementId,
    jsonField(input, 'serves_item_ids'),
    pick(input, 'related_question_id', 'relatedQuestionId'),
    purpose,
    pick(input, 'scope'),
    pick(input, 'non_scope', 'nonScope'),
    encodeJson(doneWhen),
    jsonField(input, 'acceptance_evidence'),
    jsonField(input, 'blocked_by'),
    status,
    pick(input, 'role_hint', 'roleHint') ?? null,
    normalizeConcern(pick(input, 'concern')),
    encodeJson(normalizeAllowedPaths(pick(input, 'allowed_paths', 'allowedPaths'))),
    assigneeId,
    assigneeId ? createdBy : null,
    assigneeId ? now : null,
    assigneeId ? 'created' : null,
    isSimple,
    simpleChange,
    createdBy,
    now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'task',
    object_id: taskId,
    event_type: 'task.created',
    actor: createdBy,
    occurred_at: now,
    reason: purpose,
    refs: requirementId ? [requirementId] : [],
  });

  return getTask(db, taskId);
}

/** 按 ID 查询任务；不存在返回 null。 */
export function getTask(db, taskId) {
  const row = db.prepare(`SELECT t.*, a.display_name AS assignee_name,
      COALESCE(p.assignment_sla_hours, 24) AS assignment_sla_hours,
      (SELECT COUNT(*) FROM events e WHERE e.object_type = 'task' AND e.object_id = t.task_id
        AND e.event_type = 'task.reassigned') AS reassignment_count
    FROM tasks t
    LEFT JOIN actors a ON a.actor_id = t.assignee_id
    LEFT JOIN projects p ON p.project_id = t.project_id
    WHERE t.task_id = ?`).get(taskId);
  return decorateAssignment(parseTask(row));
}

/** 指派 SLA：已指派但仍在 open/rework 且超过项目阈值，视为指派超时。 */
function decorateAssignment(task, now = Date.now()) {
  if (!task) return task;
  const slaHours = Number(task.assignment_sla_hours ?? 24);
  const assignedMs = task.assigned_at ? Date.parse(task.assigned_at) : null;
  const dueMs = assignedMs === null || Number.isNaN(assignedMs)
    ? null
    : assignedMs + slaHours * 3600000;
  return {
    ...task,
    assignment_sla_hours: slaHours,
    assignment_due_at: dueMs === null ? null : new Date(dueMs).toISOString(),
    assignment_overdue: Boolean(
      task.assignee_id
      && dueMs !== null
      && ['open', 'rework'].includes(task.status)
      && dueMs < now,
    ),
  };
}

/** 列出任务，可按 project_id / status / requirement_id 过滤，按创建时间升序。 */
export function listTasks(db, query = {}) {
  const clauses = [];
  const params = [];

  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const status = pick(query, 'status');
  if (status) {
    if (!TASK_STATUSES.includes(status)) {
      throw new Error(`非法的任务状态：${status}`);
    }
    clauses.push('status = ?');
    params.push(status);
  }
  const requirementId = pick(query, 'requirement_id', 'requirementId');
  if (requirementId) {
    clauses.push('requirement_id = ?');
    params.push(requirementId);
  }
  const assigneeId = pick(query, 'assignee_id', 'assigneeId');
  if (assigneeId) {
    clauses.push('assignee_id = ?');
    params.push(assigneeId);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const from = `FROM tasks t
         LEFT JOIN actors a ON a.actor_id = t.assignee_id
         LEFT JOIN projects p ON p.project_id = t.project_id
         ${where.replace(/\b(project_id|status|requirement_id|assignee_id)\b/g, 't.$1')}`;
  return paginate(db, {
    query,
    params,
    listSql: `SELECT t.*, a.display_name AS assignee_name,
              COALESCE(p.assignment_sla_hours, 24) AS assignment_sla_hours,
              (SELECT COUNT(*) FROM events e WHERE e.object_type = 'task' AND e.object_id = t.task_id
                AND e.event_type = 'task.reassigned') AS reassignment_count
         ${from}
        ORDER BY t.created_at ASC, t.task_id ASC`,
    countSql: `SELECT COUNT(*) AS n ${from}`,
    parse: (row) => decorateAssignment(parseTask(row)),
  });
}

// -------------------------------------------------------------- 指派与归因

const ASSIGNMENT_SOURCES = ['manual', 'batch', 'attribution', 'created', 'reassign'];

function assertAssignee(db, actorId) {
  if (!actorId) throw codedError('ASSIGNEE_REQUIRED', '缺少必填字段：assignee_id', 400);
  const actor = getActor(db, actorId);
  if (!actor) throw codedError('ASSIGNEE_NOT_FOUND', `负责人不存在：${actorId}`, 404);
  return actor;
}

/**
 * 指派对象必须是「这个项目里的人」：
 * - 管理员可以（平台级身份）；
 * - Agent 必须绑定本项目（未绑定项目的平台 Agent 也允许）；
 * - 人员必须是该项目的成员（有角色），否则拒绝——不能把任务派给项目外的人。
 */
function assertAssignableActor(db, projectId, actorId) {
  const actor = assertAssignee(db, actorId);
  if (actor.is_admin) return actor;
  if (actor.type !== 'human') {
    if (actor.project_id && projectId && actor.project_id !== projectId) {
      throw codedError(
        'ASSIGNEE_NOT_IN_PROJECT',
        `指派对象属于其他项目，不能派给本项目任务：${actor.display_name ?? actorId}`,
        400,
      );
    }
    return actor;
  }
  const roles = projectRoles(db, actor.actor_id, projectId);
  if (roles.length === 0) {
    throw codedError(
      'ASSIGNEE_NOT_IN_PROJECT',
      `指派对象不是本项目成员，不能派任务：${actor.display_name ?? actorId}`,
      400,
    );
  }
  return actor;
}

/**
 * 指派任务负责人。指派不是认领：任务状态不变，负责人仍需自己认领。
 * @returns {object} 完整任务行
 */
export function assignTask(db, taskId, input = {}) {
  const task = getTask(db, taskId);
  if (!task) throw codedError('TASK_NOT_FOUND', `任务不存在：${taskId}`, 404);
  const assigneeId = pick(input, 'assignee_id', 'assigneeId');
  // 只能派给本项目成员（管理员与项目绑定的 Agent 除外）
  assertAssignableActor(db, task.project_id, assigneeId);
  const assignedBy = pick(input, 'assigned_by', 'assignedBy') ?? assigneeId;
  const source = pick(input, 'source') ?? 'manual';
  if (!ASSIGNMENT_SOURCES.includes(source)) {
    throw codedError('ASSIGNMENT_SOURCE_INVALID', `非法的指派来源：${source}`, 400);
  }
  const at = nowIso();
  const previousAssignee = task.assignee_id ?? null;
  const reassigned = Boolean(previousAssignee && previousAssignee !== assigneeId);
  db.prepare(`UPDATE tasks SET assignee_id = ?, assigned_by = ?, assigned_at = ?, assignment_source = ?
    WHERE task_id = ?`).run(assigneeId, assignedBy, at, source, taskId);
  appendEvent(db, {
    project_id: task.project_id,
    object_type: 'task',
    object_id: taskId,
    event_type: reassigned ? 'task.reassigned' : 'task.assigned',
    actor: assignedBy,
    occurred_at: at,
    reason: reassigned
      ? `改派：${previousAssignee} → ${assigneeId}（${source}）${pick(input, 'reason') ? `；${pick(input, 'reason')}` : ''}`
      : `指派给 ${assigneeId}（${source}）${pick(input, 'reason') ? `；${pick(input, 'reason')}` : ''}`,
    refs: [assigneeId],
  });
  return getTask(db, taskId);
}

/** 批量指派；单条失败不阻断其他任务，返回成功/失败明细。 */
export function batchAssignTasks(db, taskIds, input = {}) {
  const assignments = Array.isArray(input.assignments) && input.assignments.length > 0
    ? input.assignments
    : (Array.isArray(taskIds) ? taskIds.map((taskId) => ({ task_id: taskId, assignee_id: input.assignee_id })) : []);
  if (assignments.length === 0) {
    throw codedError('TASK_IDS_REQUIRED', 'task_ids 或 assignments 必须是非空数组', 400);
  }
  if (assignments.length > 100) {
    throw codedError('TASK_IDS_TOO_MANY', '一次最多指派 100 个任务', 400);
  }
  const items = [];
  for (const assignment of assignments) {
    const taskId = assignment.task_id ?? assignment.taskId;
    try {
      const task = assignTask(db, taskId, {
        ...input,
        assignee_id: assignment.assignee_id ?? assignment.assigneeId ?? input.assignee_id,
        source: assignment.source ?? input.source ?? 'batch',
      });
      items.push({ task_id: taskId, ok: true, task });
    } catch (err) {
      items.push({ task_id: taskId, ok: false, code: err.code ?? 'TASK_ASSIGN_FAILED', error: err.message });
    }
  }
  return {
    assigned: items.filter((item) => item.ok).length,
    failed: items.filter((item) => !item.ok).length,
    items,
  };
}

/**
 * 简单任务自行修改：简单任务允许负责人/创建人改目的、范围、完成条件与简单改动说明；
 * 非简单任务只允许创建人改。所有修改写 task.updated 事件。
 */
export function updateTaskSimple(db, taskId, input = {}) {
  const task = getTask(db, taskId);
  if (!task) throw codedError('TASK_NOT_FOUND', `任务不存在：${taskId}`, 404);
  const actorId = pick(input, 'actor_id', 'actorId');
  if (!actorId) throw codedError('ACTOR_REQUIRED', '缺少必填字段：actor_id', 400);
  if (!getActor(db, actorId)) throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  const isAssignee = task.assignee_id === actorId;
  const isCreator = task.created_by === actorId;
  if (!isCreator && !(task.is_simple && isAssignee)) {
    throw codedError('TASK_EDIT_FORBIDDEN', '只有创建人或简单任务的负责人可以自行修改', 403);
  }

  const sets = [];
  const params = [];
  const changes = [];
  const set = (column, value, label) => {
    sets.push(`${column} = ?`);
    params.push(value);
    changes.push(`${label}=${value === null || value === undefined ? 'null' : value}`);
  };

  if (Object.prototype.hasOwnProperty.call(input, 'purpose')) {
    const purpose = String(input.purpose ?? '').trim();
    if (!purpose) throw codedError('TASK_PURPOSE_REQUIRED', 'purpose 不能为空', 400);
    set('purpose', purpose, 'purpose');
  }
  for (const [column, label] of [['scope', 'scope'], ['non_scope', 'non_scope'], ['simple_change', 'simple_change']]) {
    if (Object.prototype.hasOwnProperty.call(input, column)) set(column, input[column] ?? null, label);
  }
  if (Object.prototype.hasOwnProperty.call(input, 'done_when')) {
    set('done_when', encodeJson(normalizeDoneWhen(input.done_when)), 'done_when');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'allowed_paths')) {
    set('allowed_paths', encodeJson(normalizeAllowedPaths(input.allowed_paths)), 'allowed_paths');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'concern')) {
    set('concern', normalizeConcern(input.concern), 'concern');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'is_simple')) {
    set('is_simple', input.is_simple ? 1 : 0, 'is_simple');
  }
  if (Object.prototype.hasOwnProperty.call(input, 'assignee_id')) {
    const assigneeId = input.assignee_id ?? null;
    if (assigneeId) assertAssignee(db, assigneeId);
    set('assignee_id', assigneeId, 'assignee_id');
    set('assigned_by', actorId, 'assigned_by');
    set('assigned_at', assigneeId ? nowIso() : null, 'assigned_at');
    set('assignment_source', assigneeId ? 'manual' : null, 'assignment_source');
  }

  if (sets.length === 0) return task;
  const at = nowIso();
  sets.push('updated_at = ?');
  params.push(at);
  db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE task_id = ?`).run(...params, taskId);
  appendEvent(db, {
    project_id: task.project_id,
    object_type: 'task',
    object_id: taskId,
    event_type: 'task.updated',
    actor: actorId,
    occurred_at: at,
    reason: `自行修改：${changes.join('；')}`,
    refs: [],
  });
  return getTask(db, taskId);
}

function addCandidate(map, actorId, score, reason, at) {
  if (!actorId) return;
  const current = map.get(actorId) ?? { actor_id: actorId, score: 0, reasons: [], last_at: null };
  current.score += score;
  if (!current.reasons.includes(reason)) current.reasons.push(reason);
  if (at && (!current.last_at || at > current.last_at)) current.last_at = at;
  map.set(actorId, current);
}

function submissionsForTasks(db, taskIds) {
  if (taskIds.length === 0) return [];
  const placeholders = taskIds.map(() => '?').join(', ');
  return db.prepare(`SELECT task_id, submitted_by, submitted_at FROM submissions
    WHERE task_id IN (${placeholders})`).all(...taskIds);
}

function claimsForTasks(db, taskIds) {
  if (taskIds.length === 0) return [];
  const placeholders = taskIds.map(() => '?').join(', ');
  return db.prepare(`SELECT task_id, worker_id, actor_id, claimed_at FROM claims
    WHERE task_id IN (${placeholders}) AND status IN ('active', 'completed')`).all(...taskIds);
}

/**
 * 归因建议：优先看本任务直接提交/认领，再看同需求、同主干、同关注点、同路径的历史贡献。
 * 只读；不写事件。
 */
export function getTaskAttribution(db, taskId) {
  const task = getTask(db, taskId);
  if (!task) throw codedError('TASK_NOT_FOUND', `任务不存在：${taskId}`, 404);
  const map = new Map();

  const directSubs = submissionsForTasks(db, [taskId]);
  for (const row of directSubs) addCandidate(map, row.submitted_by, 5, '本任务提交', row.submitted_at);
  const directClaims = claimsForTasks(db, [taskId]);
  for (const row of directClaims) addCandidate(map, row.actor_id || row.worker_id, 3, '本任务认领', row.claimed_at);

  const projectTasks = db.prepare('SELECT * FROM tasks WHERE project_id = ?').all(task.project_id).map(parseTask);
  const byId = new Map(projectTasks.map((row) => [row.task_id, row]));

  if (task.requirement_id) {
    const sameReq = projectTasks.filter((row) => row.task_id !== taskId && row.requirement_id === task.requirement_id);
    const subs = submissionsForTasks(db, sameReq.map((row) => row.task_id));
    for (const row of subs) addCandidate(map, row.submitted_by, 3, '同需求提交', row.submitted_at);
    const claims = claimsForTasks(db, sameReq.map((row) => row.task_id));
    for (const row of claims) addCandidate(map, row.actor_id || row.worker_id, 2, '同需求认领', row.claimed_at);
  }

  const serves = new Set(task.serves_item_ids || []);
  if (serves.size > 0) {
    const sameServes = projectTasks.filter((row) => row.task_id !== taskId
      && (row.serves_item_ids || []).some((id) => serves.has(id)));
    const subs = submissionsForTasks(db, sameServes.map((row) => row.task_id));
    for (const row of subs) addCandidate(map, row.submitted_by, 2, '同主干提交', row.submitted_at);
  }

  const sameConcern = projectTasks.filter((row) => row.task_id !== taskId && row.concern === task.concern);
  const concernSubs = submissionsForTasks(db, sameConcern.map((row) => row.task_id));
  for (const row of concernSubs) addCandidate(map, row.submitted_by, 1, '同关注点提交', row.submitted_at);

  const paths = (task.allowed_paths || []).map((path) => String(path).replace(/\\/g, '/').replace(/\/$/, ''));
  if (paths.length > 0) {
    const subs = db.prepare('SELECT submitted_by, submitted_at, changed_files FROM submissions WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)').all(task.project_id);
    for (const row of subs) {
      const files = decodeJson(row.changed_files, []);
      const hit = files.some((file) => paths.some((path) => String(file).replace(/\\/g, '/').startsWith(path)));
      if (hit) addCandidate(map, row.submitted_by, 2, '同路径提交', row.submitted_at);
    }
  }

  const candidates = [...map.values()]
    .map((candidate) => {
      const actor = getActor(db, candidate.actor_id);
      return {
        ...candidate,
        display_name: actor?.display_name ?? candidate.actor_id,
        type: actor?.type ?? null,
        status: actor?.status ?? null,
        task_id: byId.get(taskId)?.task_id ?? taskId,
      };
    })
    .filter((candidate) => candidate.status !== 'disabled')
    .sort((a, b) => (b.score - a.score) || String(b.last_at ?? '').localeCompare(String(a.last_at ?? '')))
    .slice(0, 8);

  return {
    task_id: taskId,
    project_id: task.project_id,
    current_assignee_id: task.assignee_id ?? null,
    candidates,
    suggested: candidates[0] ?? null,
  };
}

/** 批量归因；返回与 task_ids 同序的结果。 */
export function getTaskAttributions(db, taskIds) {
  if (!Array.isArray(taskIds)) throw codedError('TASK_IDS_REQUIRED', 'task_ids 必须是数组', 400);
  return taskIds.slice(0, 100).map((taskId) => {
    try {
      return getTaskAttribution(db, taskId);
    } catch (err) {
      return { task_id: taskId, error: err.code ?? 'TASK_ATTRIBUTION_FAILED', message: err.message, candidates: [], suggested: null };
    }
  });
}

/**
 * 开放任务：draft → open，使其可被认领。
 * 进入可认领状态前必须能指回主干：serves_item_ids 非空，或明确 related_question_id
 * （探索任务允许以待决问题为主）；两者都缺时抛 code=TASK_NOT_LINKED（400）。
 * 创建阶段（createTask）不强制，允许草稿阶段信息不足。
 * @param {object} [patch] 可附带 actor / reason 用于事件
 * @returns {object|null} 更新后的完整任务行
 */
export function openTask(db, taskId, patch = {}) {
  const existing = getTask(db, taskId);
  if (!existing) throw new Error(`任务不存在：${taskId}`);
  if (existing.status !== 'draft') {
    throw new Error(`任务当前状态不可开放：${existing.status}`);
  }

  const hasQuestion = existing.related_question_id !== null
    && existing.related_question_id !== undefined
    && String(existing.related_question_id).trim() !== '';
  if (hasQuestion) {
    assertQuestionInProject(db, existing.related_question_id, existing.project_id);
  }

  const now = nowIso();
  db.prepare(`UPDATE tasks SET status = 'open' WHERE task_id = ?`).run(taskId);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'task',
    object_id: taskId,
    event_type: 'task.updated',
    actor: pick(patch, 'actor', 'created_by', 'createdBy'),
    occurred_at: now,
    reason: pick(patch, 'reason') ?? '任务进入可认领状态',
    refs: [taskId],
  });

  const opened = getTask(db, taskId);
  // 通知失败不影响业务：通知只是提醒。
  try {
    notifyTaskAvailable(db, opened);
  } catch {
    // 忽略通知异常，避免因提醒失败阻断任务开放
  }
  return opened;
}

/**
 * 按关注点统计需求下的任务覆盖。
 * 需求影响面跨 2 个及以上模块时，data_source / processing / presentation 任一缺失都算缺口；
 * 单模块需求不强制，避免小改动被流程拖住。
 */
export function taskConcernCoverage(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw codedError('REQUIREMENT_NOT_FOUND', `需求不存在：${requirementId}`, 404);

  const tasks = db.prepare(
    'SELECT task_id, concern, status FROM tasks WHERE requirement_id = ? ORDER BY created_at ASC',
  ).all(requirementId);

  // 影响面来自最近一次评估的 impact_modules；没有评估时视为单模块。
  const assessment = db.prepare(
    'SELECT impact_modules FROM assessments WHERE requirement_id = ? ORDER BY created_at DESC LIMIT 1',
  ).get(requirementId);
  let impactModules = [];
  try {
    impactModules = JSON.parse(assessment?.impact_modules || '[]');
  } catch {
    impactModules = [];
  }
  const crossModule = Array.isArray(impactModules) && impactModules.length >= 2;

  const groups = TASK_CONCERNS.map((concern) => ({
    concern,
    tasks: tasks.filter((task) => (task.concern || 'other') === concern).map((task) => task.task_id),
    covered: tasks.some((task) => (task.concern || 'other') === concern),
  }));

  const missing = crossModule
    ? CORE_CONCERNS.filter((concern) => !groups.find((group) => group.concern === concern)?.covered)
    : [];

  return {
    requirement_id: requirementId,
    cross_module: crossModule,
    impact_modules: Array.isArray(impactModules) ? impactModules : [],
    concerns: groups.filter((group) => group.covered || CORE_CONCERNS.includes(group.concern)),
    missing,
  };
}

/* ── 任务进度 ────────────────────────────────────────────────────────────
 * status 是流程态（谁手里、到哪一步），progress 是完成度（做到什么程度）。
 * 两者正交：一个任务可以「已认领但 progress=0」（还没动手），
 * 也可以「submitted 但 progress=80」（提交的是阶段性成果）。
 * 只有 status 的话，这两种情况在界面上分不出来。
 */

/** 进度与状态的推荐对应关系；只用于提示，不做强制。 */
export const PROGRESS_BY_STATUS = {
  draft: 0,
  open: 0,
  claimed: 0,
  submitted: 100,
  accepted: 100,
  closed: 100,
  rework: 50,
  cancelled: 0,
};

/**
 * 更新任务进度。
 * @param {object} db
 * @param {string} taskId
 * @param {{progress: number, note?: string, actor?: string, reason?: string}} input
 * @returns {object} 更新后的完整任务行
 */
export function updateTaskProgress(db, taskId, input = {}) {
  const existing = getTask(db, taskId);
  if (!existing) throw codedError('TASK_NOT_FOUND', `任务不存在：${taskId}`, 404);

  const raw = Number(pick(input, 'progress'));
  if (!Number.isFinite(raw)) {
    throw codedError('TASK_PROGRESS_INVALID', 'progress 必须是 0-100 的数字', 400);
  }
  const progress = Math.max(0, Math.min(100, Math.round(raw)));
  const note = pick(input, 'note');
  const actor = pick(input, 'actor', 'updated_by', 'updatedBy') ?? 'system';
  const now = nowIso();

  const fields = ['progress = ?', 'progress_updated_at = ?', 'progress_updated_by = ?'];
  const params = [progress, now, actor];
  if (note !== undefined) {
    fields.push('progress_note = ?');
    params.push(String(note ?? ''));
  }
  params.push(taskId);

  db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE task_id = ?`).run(...params);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'task',
    object_id: taskId,
    event_type: 'task.progress_updated',
    actor,
    occurred_at: now,
    reason: pick(input, 'reason') ?? `进度 ${existing.progress ?? 0}% → ${progress}%${note ? `：${note}` : ''}`,
    refs: [taskId],
  });

  return getTask(db, taskId);
}

/**
 * 进度汇总：给「任务进度」看板与 MCP 用。
 * 按状态分组，同时给出整体平均进度与「进行中但进度为 0」的清单
 * （后者是最容易偷偷卡住的一类任务）。
 * @param {object} db
 * @param {{project_id?: string, actor_id?: string}} [query]
 */
export function taskProgressOverview(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId') ?? null;
  const actorId = pick(query, 'actor_id', 'actorId') ?? null;

  const where = [];
  const params = [];
  if (projectId) { where.push('t.project_id = ?'); params.push(String(projectId)); }
  if (actorId) { where.push('t.assignee_id = ?'); params.push(String(actorId)); }

  const rows = db.prepare(`SELECT t.task_id, t.project_id, t.purpose, t.status, t.progress,
      t.progress_note, t.progress_updated_at, t.assignee_id, a.display_name AS assignee_name,
      p.name AS project_name
    FROM tasks t
    LEFT JOIN actors a ON a.actor_id = t.assignee_id
    LEFT JOIN projects p ON p.project_id = t.project_id
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY t.progress ASC, t.created_at ASC`).all(...params);

  const byStatus = {};
  let progressSum = 0;
  let counted = 0;
  const stalled = [];

  for (const row of rows) {
    const status = row.status || 'draft';
    byStatus[status] = (byStatus[status] ?? 0) + 1;
    const progress = Number(row.progress ?? 0);
    if (!['cancelled', 'closed'].includes(status)) {
      progressSum += progress;
      counted += 1;
    }
    // 已认领/打回但进度仍是 0：很可能在偷偷卡着
    if (['claimed', 'rework'].includes(status) && progress === 0) {
      stalled.push({
        task_id: row.task_id,
        project_id: row.project_id,
        project_name: row.project_name,
        purpose: row.purpose,
        status,
        assignee_id: row.assignee_id,
        assignee_name: row.assignee_name,
        progress_updated_at: row.progress_updated_at,
      });
    }
  }

  return {
    project_id: projectId,
    actor_id: actorId,
    total: rows.length,
    by_status: byStatus,
    average_progress: counted === 0 ? null : Math.round(progressSum / counted),
    stalled,
    stalled_total: stalled.length,
    tasks: rows.map((row) => ({
      task_id: row.task_id,
      project_id: row.project_id,
      project_name: row.project_name,
      purpose: row.purpose,
      status: row.status,
      progress: Number(row.progress ?? 0),
      progress_note: row.progress_note || '',
      progress_updated_at: row.progress_updated_at,
      assignee_id: row.assignee_id,
      assignee_name: row.assignee_name,
    })),
  };
}
