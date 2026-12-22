// 快速改动（P0 §3.4 / P0-spec §4.4）：低影响改动一条命令走完「需求 → 评估 → 决定 → 任务」。
// 不绕过权威：决定写 `快速改动：<title>`，事件写 quick_change.created，refs=[task_id, decision_id]。
// 限制（P0）：类型白名单 bug/optimization/feature/other；direction/constraint 返回 422；
// 固定 L4（局部影响最低）；P0 只校验 actor 存在且 active，Agent 委派校验错误码预留。

import { appendEvent } from './events.mjs';
import { createRequirement, createAssessment, createDecision, getRequirement } from './requirements.mjs';
import { createTask } from './tasks.mjs';
import { getActor } from './actors.mjs';
import { getProject } from './projects.mjs';
import { getTrunkItem } from './trunk.mjs';
import { normalizeDoneWhen } from './checklist.mjs';
import { codedError, pick } from './json.mjs';

/** 快速改动允许的需求类型（Q5）。 */
export const QUICK_CHANGE_KINDS = ['bug', 'optimization', 'feature', 'other'];

/** 明确禁止走快速通道的高影响类型：返回 422 QUICK_CHANGE_LEVEL_FORBIDDEN。 */
export const QUICK_CHANGE_FORBIDDEN_KINDS = ['direction', 'constraint'];

/** 快速改动固定的影响等级：L4 = 局部影响最低。 */
export const QUICK_CHANGE_LEVEL = 'L4';

/** 快速改动决定理由前缀；完整理由为 `快速改动：<title>`。 */
export const QUICK_CHANGE_REASON_PREFIX = '快速改动';

/** 快速改动事件的来源标记。 */
export const QUICK_CHANGE_SOURCE = 'quick change';

/** 预留：Agent 写操作需要有效委派（P0 只校验 actor，错误码先预留）。 */
export const QUICK_CHANGE_DELEGATION_REQUIRED = 'DELEGATION_REQUIRED';

const TITLE_MAX = 120;
const DONE_WHEN_ITEM_MAX = 200;
const SCOPE_MAX = 500;

/** 取非空字符串；缺失或空白抛 400。 */
function nonEmptyString(value, code, label) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw codedError(code, `缺少必填字段：${label}`, 400);
  return text;
}

/** 校验标题：1–120 字符。 */
function normalizeTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > TITLE_MAX) {
    throw codedError(
      'QUICK_CHANGE_TITLE_REQUIRED',
      `标题必填且不超过 ${TITLE_MAX} 字符`,
      400,
    );
  }
  return title;
}

/** 校验类型：白名单放行；direction/constraint 422；其余 422 KIND_INVALID。 */
export function normalizeQuickChangeKind(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw codedError('QUICK_CHANGE_KIND_INVALID', '缺少必填字段：kind', 422);
  }
  const kind = value.trim();
  if (QUICK_CHANGE_FORBIDDEN_KINDS.includes(kind)) {
    throw codedError(
      'QUICK_CHANGE_LEVEL_FORBIDDEN',
      `${kind} 属于高影响类型，禁止走快速通道；请走正式评估流程`,
      422,
    );
  }
  if (!QUICK_CHANGE_KINDS.includes(kind)) {
    throw codedError(
      'QUICK_CHANGE_KIND_INVALID',
      `类型不在白名单（${QUICK_CHANGE_KINDS.join(' / ')}）：${kind}`,
      422,
    );
  }
  return kind;
}

/** 校验完成条件：数组 ≥1，每项 1–200 字符；空字符串视为空。 */
function normalizeQuickChangeDoneWhen(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw codedError('QUICK_CHANGE_DONE_WHEN_REQUIRED', '完成条件必填（数组 ≥1）', 422);
  }
  value.forEach((item, index) => {
    const text = typeof item === 'string'
      ? item.trim()
      : (item && typeof item === 'object' ? String(item.text ?? '').trim() : '');
    if (!text || text.length > DONE_WHEN_ITEM_MAX) {
      throw codedError(
        'QUICK_CHANGE_DONE_WHEN_REQUIRED',
        `第 ${index + 1} 条完成条件必须为 1–${DONE_WHEN_ITEM_MAX} 字符`,
        422,
      );
    }
  });
  return value;
}

/** 校验 serves_item_ids：每项必须属于该项目且 status='active'。 */
function normalizeServesItemIds(db, projectId, value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw codedError(
      'QUICK_CHANGE_SERVES_ITEM_INVALID',
      '服务主干必填：serves_item_ids 必须是非空数组',
      422,
    );
  }
  const seen = new Set();
  const out = [];
  for (const raw of value) {
    const itemId = typeof raw === 'string' ? raw.trim() : '';
    const item = itemId ? getTrunkItem(db, itemId) : null;
    if (!item || item.project_id !== projectId || item.status !== 'active') {
      throw codedError(
        'QUICK_CHANGE_SERVES_ITEM_INVALID',
        `主干条目不存在、不属于本项目或非 active：${itemId || '(空)'}`,
        422,
      );
    }
    if (seen.has(itemId)) continue;
    seen.add(itemId);
    out.push(itemId);
  }
  return out;
}

/** 校验范围/非范围长度上限。 */
function normalizeScope(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  const text = String(value).trim();
  if (text.length > SCOPE_MAX) {
    throw codedError('QUICK_CHANGE_SCOPE_TOO_LONG', `${label}不超过 ${SCOPE_MAX} 字符`, 400);
  }
  return text || undefined;
}

/**
 * 创建一次快速改动：事务内建需求 → 评估（含「不做」方案）→ 决定 → 开放任务 → 事件。
 * 任一步失败整体回滚。返回 { requirement, assessment, decision, task }。
 *
 * @param {object} db
 * @param {object} input { project_id, title, description, kind, actor_id, serves_item_ids, done_when, scope, non_scope }
 * @returns {{requirement:object, assessment:object, decision:object, task:object}}
 */
export function createQuickChange(db, input = {}) {
  const projectId = nonEmptyString(
    pick(input, 'project_id', 'projectId'),
    'QUICK_CHANGE_PROJECT_REQUIRED',
    'project_id',
  );
  const actorId = nonEmptyString(pick(input, 'actor_id', 'actorId'), 'ACTOR_NOT_FOUND', 'actor_id');
  const title = normalizeTitle(pick(input, 'title'));
  const kind = normalizeQuickChangeKind(pick(input, 'kind'));

  // 高影响不得走快速通道：显式给出等级时必须是 L4。
  const level = pick(input, 'level', 'claimed_level');
  if (level !== undefined && level !== QUICK_CHANGE_LEVEL) {
    throw codedError(
      'QUICK_CHANGE_LEVEL_FORBIDDEN',
      `快速改动只接受 ${QUICK_CHANGE_LEVEL}（局部影响最低）；${level} 请走正式评估流程`,
      422,
    );
  }

  const description = pick(input, 'description');
  const scope = normalizeScope(pick(input, 'scope'), '范围');
  const nonScope = normalizeScope(pick(input, 'non_scope', 'nonScope'), '非范围');

  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
  const actor = getActor(db, actorId);
  if (!actor) {
    throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  }
  if (actor.status !== 'active') {
    throw codedError('ACTOR_INACTIVE', `主体已停用：${actorId}`, 403);
  }
  // P0 只校验 actor；Agent 写操作需有效委派，错误码 DELEGATION_REQUIRED 预留。

  const servesItemIds = normalizeServesItemIds(db, projectId, pick(input, 'serves_item_ids', 'servesItemIds'));
  const doneWhenInput = normalizeQuickChangeDoneWhen(pick(input, 'done_when', 'doneWhen'));

  const rawText = [title, typeof description === 'string' ? description.trim() : '']
    .filter(Boolean)
    .join('\n\n');
  const reason = `${QUICK_CHANGE_REASON_PREFIX}：${title}`;

  // 评估方案：必须含「不做」；Center 现有 normalizeOptions 只保留 name/tradeoff/recommended。
  const options = [
    { name: '不做', key: 'do_nothing', label: '不做', tradeoff: '问题保持现状，由需求方承担后果' },
    { name: '按快速改动实施', tradeoff: '低影响局部修复，可快速回退', recommended: true },
  ];
  if (!options.some((option) => option.name === '不做')) {
    throw codedError('QUICK_CHANGE_OPTIONS_REQUIRED', '评估必须包含「不做」方案', 422);
  }

  db.exec('BEGIN');
  try {
    const requirement = createRequirement(db, {
      project_id: projectId,
      raw_text: rawText,
      kind,
      status: 'submitted',
      author: actorId,
      source_ref: QUICK_CHANGE_SOURCE,
      related_item_ids: servesItemIds,
    });

    const assessment = createAssessment(db, {
      requirement_id: requirement.requirement_id,
      assessed_level: QUICK_CHANGE_LEVEL,
      related_item_ids: servesItemIds,
      proposed_action: 'accept',
      assessor_type: 'human',
      assessor_id: actorId,
      kind_confirmed: kind,
      impact_summary: `快速改动（低影响）：${title}`,
      confidence: 'high',
      options,
    });

    const decision = createDecision(db, {
      requirement_id: requirement.requirement_id,
      conclusion: 'accepted',
      final_level: QUICK_CHANGE_LEVEL,
      reason,
      confirmed_by: actorId,
      assessment_ref: assessment.assessment_id,
    });

    // 完整归一化 done_when：不合法会在此抛错并触发整体回滚。
    const doneWhen = normalizeDoneWhen(doneWhenInput);
    const task = createTask(db, {
      project_id: projectId,
      requirement_id: requirement.requirement_id,
      purpose: title,
      done_when: doneWhen,
      scope,
      non_scope: nonScope,
      serves_item_ids: servesItemIds,
      status: 'open',
      created_by: actorId,
      assignee_id: pick(input, 'assignee_id', 'assigneeId') ?? null,
      is_simple: pick(input, 'is_simple', 'isSimple') ? 1 : 0,
      simple_change: pick(input, 'simple_change', 'simpleChange') ?? null,
    });

    appendEvent(db, {
      project_id: projectId,
      object_type: 'requirement',
      object_id: requirement.requirement_id,
      event_type: 'quick_change.created',
      actor: actorId,
      reason,
      refs: [task.task_id, decision.decision_id],
    });

    db.exec('COMMIT');
    // 需求状态已被评估与决定推进，返回重读后的最新行。
    return {
      requirement: getRequirement(db, requirement.requirement_id),
      assessment,
      decision,
      task,
    };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
