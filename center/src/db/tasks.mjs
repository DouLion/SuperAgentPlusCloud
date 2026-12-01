// Center 任务与认领存储（T7 归置）。

import { appendEvent } from './events.mjs';
import { notifyTaskAvailable } from '../notify/notifier.mjs';
import { TASK_STATUSES, TASK_CONCERNS, CORE_CONCERNS } from './enums.mjs';
import { assertProjectExists } from './projects.mjs';
import { assertQuestionInProject } from './questions.mjs';
import { getRequirement } from './requirements.mjs';
import { normalizeDoneWhen } from './checklist.mjs';
import { isSafePath } from '../boundary/match.mjs';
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
  status, role_hint, concern, allowed_paths, created_by, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/** 关注点校验：非法值直接拒绝，缺省为 other。 */
export function normalizeConcern(value) {
  if (value === undefined || value === null || value === '') return 'other';
  if (!TASK_CONCERNS.includes(value)) {
    throw codedError(
      'TASK_CONCERN_INVALID',
      `非法的关注点：${value}（可选 ${TASK_CONCERNS.join(' / ')}）`,
      400,
    );
  }
  return value;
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

  // 草稿阶段允许信息不足；一旦直接创建为可认领或更后状态，必须已能指回主干，
  // 否则会绕过 openTask 的关联校验。
  if (status !== 'draft') {
    const serves = pick(input, 'serves_item_ids', 'servesItemIds');
    const question = pick(input, 'related_question_id', 'relatedQuestionId');
    const linked = (Array.isArray(serves) && serves.length > 0) || (question !== undefined && question !== null && question !== '');
    if (!linked) {
      throw codedError(
        'TASK_NOT_LINKED',
        '任务进入可认领状态前，必须关联主干条目（serves_item_ids）或明确待决问题（related_question_id）',
        400,
      );
    }
  }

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
  return parseTask(db.prepare('SELECT * FROM tasks WHERE task_id = ?').get(taskId));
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

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT * FROM tasks ${where} ORDER BY created_at ASC, task_id ASC`,
    )
    .all(...params);
  return rows.map(parseTask);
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

  const servesItemIds = Array.isArray(existing.serves_item_ids) ? existing.serves_item_ids : [];
  const hasQuestion = existing.related_question_id !== null
    && existing.related_question_id !== undefined
    && String(existing.related_question_id).trim() !== '';
  if (servesItemIds.length === 0 && !hasQuestion) {
    throw codedError(
      'TASK_NOT_LINKED',
      '任务进入可认领状态前，必须关联主干条目（serves_item_ids）或明确待决问题（related_question_id）',
      400,
    );
  }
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

