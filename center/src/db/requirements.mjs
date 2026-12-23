// Center 需求、评估与决定存储（T7 归置）。

import { listEvents, appendEvent } from './events.mjs';
import { enqueueFromEvent } from '../protocol/outbox.mjs';
import { notifyDecisionRequired } from '../notify/notifier.mjs';
import {
  ASSESSMENT_LEVELS,
  ASSESSOR_TYPES,
  CONFIDENCE_LEVELS,
  DECISION_CONCLUSIONS,
  DECISION_STATUS_MAP,
  LEGACY_REQUIREMENT_KIND_MAP,
  LEVELS,
  PROPOSED_ACTIONS,
  REQUIREMENT_KINDS,
  REQUIREMENT_STATUSES,
} from './enums.mjs';
import { assertProjectExists } from './projects.mjs';
import { assertDirectionJudged } from './judgments.mjs';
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

const INSERT_REQUIREMENT = `INSERT INTO requirements (
  requirement_id, project_id, author, source_ref, raw_text, attachments, kind,
  claimed_level, claimed_reason, related_item_ids, status, final_level, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * 需求类型校验（P13）：接受新枚举；旧枚举自动映射到新枚举，保证旧数据与旧客户端可读可写。
 */
export function normalizeRequirementKind(value, fallback = 'issue') {
  if (value === undefined || value === null || value === '') return fallback;
  if (Object.prototype.hasOwnProperty.call(LEGACY_REQUIREMENT_KIND_MAP, value)) {
    return LEGACY_REQUIREMENT_KIND_MAP[value];
  }
  if (!REQUIREMENT_KINDS.includes(value)) {
    throw codedError('REQUIREMENT_KIND_INVALID', `非法的需求类型：${value}`, 400);
  }
  return value;
}

function parseRequirement(row) {
  if (!row) return null;
  return {
    ...row,
    attachments: decodeJson(row.attachments, []),
    related_item_ids: decodeJson(row.related_item_ids, []),
  };
}

/**
 * 提交需求。必填 project_id、raw_text；claimed_level 可空；默认 status=submitted。
 * @returns {object} 已解析 JSON 字段的完整行
 */
export function createRequirement(db, input = {}) {
  const requirementId = pick(input, 'requirement_id', 'requirementId') ?? newId('req');
  const projectId = required(input, 'project_id', 'projectId');
  const rawText = required(input, 'raw_text', 'rawText');
  const status = pick(input, 'status') ?? 'submitted';

  if (!REQUIREMENT_STATUSES.includes(status)) {
    throw new Error(`非法的需求状态：${status}`);
  }
  assertProjectExists(db, projectId);

  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  const relatedItemIds = pick(input, 'related_item_ids', 'relatedItemIds');
  const kind = normalizeRequirementKind(pick(input, 'kind'));

  db.prepare(INSERT_REQUIREMENT).run(
    requirementId,
    projectId,
    pick(input, 'author'),
    pick(input, 'source_ref', 'sourceRef'),
    rawText,
    jsonField(input, 'attachments'),
    kind,
    pick(input, 'claimed_level', 'claimedLevel'),
    pick(input, 'claimed_reason', 'claimedReason'),
    encodeJson(relatedItemIds === undefined ? [] : relatedItemIds),
    status,
    pick(input, 'final_level', 'finalLevel'),
    now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'requirement',
    object_id: requirementId,
    event_type: 'requirement.submitted',
    actor: pick(input, 'author'),
    occurred_at: now,
    reason: pick(input, 'claimed_reason', 'claimedReason'),
    refs: relatedItemIds === undefined ? [] : [...relatedItemIds],
  });

  const created = getRequirement(db, requirementId);
  try {
    notifyDecisionRequired(db, created);
  } catch {
    // 忽略通知异常
  }
  return created;
}

/** 按 ID 查询需求；不存在返回 null。 */
export function getRequirement(db, requirementId) {
  return parseRequirement(
    db.prepare('SELECT * FROM requirements WHERE requirement_id = ?').get(requirementId),
  );
}

/** 列出需求，可按 project_id / status 过滤，按创建时间升序。 */
export function listRequirements(db, query = {}) {
  const clauses = [];
  const params = [];

  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const status = pick(query, 'status');
  if (status) {
    // 支持逗号分隔的多状态：工作台按分组取数（已结束 = rejected,cancelled）。
    const statuses = String(status)
      .split(',')
      .map((one) => one.trim())
      .filter(Boolean);
    for (const one of statuses) {
      if (!REQUIREMENT_STATUSES.includes(one)) {
        throw new Error(`非法的需求状态：${one}`);
      }
    }
    if (statuses.length === 1) {
      clauses.push('status = ?');
      params.push(statuses[0]);
    } else if (statuses.length > 1) {
      clauses.push(`status IN (${statuses.map(() => '?').join(', ')})`);
      params.push(...statuses);
    }
  }
  const kind = pick(query, 'kind');
  if (kind) {
    if (!REQUIREMENT_KINDS.includes(kind)) {
      throw codedError('REQUIREMENT_KIND_INVALID', `非法的需求类型：${kind}`, 400);
    }
    clauses.push('kind = ?');
    params.push(kind);
  }
  // 关键词：原文或标识命中即可（列表筛选）。
  const keyword = pick(query, 'q');
  if (keyword) {
    clauses.push('(raw_text LIKE ? OR requirement_id LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  // 提出人：模糊匹配，老数据可能空着。
  const author = pick(query, 'author');
  if (author) {
    clauses.push('author LIKE ?');
    params.push(`%${author}%`);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  // 分组计数：一次返回各状态条数，工作台的分组标签不用逐组拉列表。
  if (pick(query, 'summary')) {
    const counted = db
      .prepare(`SELECT status, COUNT(*) AS n FROM requirements ${where} GROUP BY status`)
      .all(...params);
    const byStatus = {};
    let total = 0;
    for (const row of counted) {
      byStatus[row.status] = Number(row.n);
      total += Number(row.n);
    }
    return { total, by_status: byStatus };
  }

  // 分页：page 从 1 开始；给了 page_size 才返回 { items, total, page, page_size }，
  // 没给就保持原来的数组返回，旧调用方不受影响。
  const page = Number(pick(query, 'page') || 0);
  const pageSize = Number(pick(query, 'page_size') || 0);
  if (page > 0 && pageSize > 0) {
    const total = Number(
      db.prepare(`SELECT COUNT(*) AS n FROM requirements ${where}`).get(...params)?.n ?? 0,
    );
    const rows = db
      .prepare(
        `SELECT * FROM requirements ${where}
         ORDER BY created_at ASC, requirement_id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize);
    return { items: rows.map(parseRequirement), total, page, page_size: pageSize };
  }

  const rows = db
    .prepare(
      `SELECT * FROM requirements ${where}
       ORDER BY created_at ASC, requirement_id ASC`,
    )
    .all(...params);
  return rows.map(parseRequirement);
}

const REQUIREMENT_SCALAR_PATCH = {
  claimed_level: 'claimed_level',
  claimed_reason: 'claimed_reason',
  source_ref: 'source_ref',
  author: 'author',
  final_level: 'final_level',
};
const REQUIREMENT_JSON_PATCH = {
  attachments: 'attachments',
  related_item_ids: 'related_item_ids',
};

/**
 * 更新需求状态，可附带更新自报等级、来源、关联条目、最终等级等。
 * @param {object} [patch] 允许的附加字段；actor / reason 用于事件
 * @returns {object|null} 更新后的完整行
 */
export function updateRequirementStatus(db, requirementId, status, patch = {}) {
  if (!REQUIREMENT_STATUSES.includes(status)) {
    throw new Error(`非法的需求状态：${status}`);
  }
  const existing = getRequirement(db, requirementId);
  if (!existing) throw new Error(`需求不存在：${requirementId}`);

  const assignments = ['status = ?'];
  const params = [status];

  for (const [key, column] of Object.entries(REQUIREMENT_SCALAR_PATCH)) {
    if (patch[key] !== undefined || patch[camel(key)] !== undefined) {
      assignments.push(`${column} = ?`);
      params.push(pick(patch, key, camel(key)));
    }
  }
  for (const [key, column] of Object.entries(REQUIREMENT_JSON_PATCH)) {
    if (patch[key] !== undefined || patch[camel(key)] !== undefined) {
      assignments.push(`${column} = ?`);
      params.push(encodeJson(pick(patch, key, camel(key))));
    }
  }
  if (patch.kind !== undefined) {
    assignments.push('kind = ?');
    params.push(normalizeRequirementKind(patch.kind));
  }

  params.push(requirementId);
  db.prepare(
    `UPDATE requirements SET ${assignments.join(', ')} WHERE requirement_id = ?`,
  ).run(...params);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'requirement',
    object_id: requirementId,
    event_type: 'requirement.updated',
    actor: pick(patch, 'actor', 'updated_by', 'updatedBy'),
    reason: pick(patch, 'reason'),
    refs: [requirementId],
  });

  return getRequirement(db, requirementId);
}

// -------------------------------------------------------------------- 评估

const INSERT_ASSESSMENT = `INSERT INTO assessments (
  assessment_id, requirement_id, assessed_level, related_item_ids, impact_summary,
  uncertainties, proposed_action, assessor_type, assessor_id, created_at, source_refs,
  kind_confirmed, impact_modules, options, risks, confidence, needs_people
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function parseAssessment(row) {
  if (!row) return null;
  return {
    ...row,
    related_item_ids: decodeJson(row.related_item_ids, []),
    uncertainties: decodeJson(row.uncertainties, []),
    source_refs: decodeJson(row.source_refs, []),
    impact_modules: decodeJson(row.impact_modules, []),
    options: decodeJson(row.options, []),
    risks: decodeJson(row.risks, []),
    needs_people: decodeJson(row.needs_people, []),
  };
}

/** 方案列表：至少两项，每项有 name 与 tradeoff，且必须包含「不做」。 */
function normalizeOptions(value) {
  // P13：方案可选。为空表示「暂无备选」，不再强制包含「不做」。
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw codedError('ASSESSMENT_OPTIONS_INVALID', 'options 必须是数组', 400);
  }
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw codedError('ASSESSMENT_OPTIONS_INVALID', `第 ${index + 1} 个方案必须是对象`, 400);
    }
    const name = pick(item, 'name');
    if (!name || String(name).trim() === '') {
      throw codedError('ASSESSMENT_OPTIONS_INVALID', `第 ${index + 1} 个方案缺少 name`, 400);
    }
    const tradeoff = pick(item, 'tradeoff');
    return {
      name: String(name).trim(),
      tradeoff: tradeoff ? String(tradeoff).trim() : '',
      recommended: item.recommended === true,
    };
  });
}

/** 风险列表：每项有 text，level 可选但必须是 low/medium/high。 */
function normalizeRisks(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw codedError('ASSESSMENT_RISKS_INVALID', 'risks 必须是数组', 400);
  }
  const levels = ['low', 'medium', 'high'];
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw codedError('ASSESSMENT_RISKS_INVALID', `第 ${index + 1} 个风险必须是对象`, 400);
    }
    const text = pick(item, 'text');
    if (!text || String(text).trim() === '') {
      throw codedError('ASSESSMENT_RISKS_INVALID', `第 ${index + 1} 个风险缺少 text`, 400);
    }
    const level = pick(item, 'level');
    if (level !== undefined && !levels.includes(level)) {
      throw codedError('ASSESSMENT_RISKS_INVALID', `风险等级非法：${level}`, 400);
    }
    return { text: String(text).trim(), level: level ?? 'medium' };
  });
}

/** 影响面：模块 / 契约 / 主干条目。 */
function normalizeImpactModules(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw codedError('ASSESSMENT_IMPACT_INVALID', 'impact_modules 必须是数组', 400);
  }
  const types = ['module', 'contract', 'trunk'];
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw codedError('ASSESSMENT_IMPACT_INVALID', `第 ${index + 1} 个影响面必须是对象`, 400);
    }
    const type = pick(item, 'type');
    if (!types.includes(type)) {
      throw codedError('ASSESSMENT_IMPACT_INVALID', `影响面类型非法：${type}`, 400);
    }
    const ref = pick(item, 'ref');
    if (!ref || String(ref).trim() === '') {
      throw codedError('ASSESSMENT_IMPACT_INVALID', `第 ${index + 1} 个影响面缺少 ref`, 400);
    }
    return { type, ref: String(ref).trim(), note: pick(item, 'note') ?? '' };
  });
}

/**
 * 新建评估。必填 requirement_id；assessed_level 允许 L0..L4 或 undecided（缺省 undecided）；
 * proposed_action 允许 accept/relevel/ask/reject/investigate；assessor_type 缺省 AI。
 * 关联规则（P14）：主干条目改为可选来源，评估不再强制引用；信息不足时仍建议
 * assessed_level=undecided，但不再作为门禁。
 * 若需求当前为 submitted，自动置为 assessed。
 * @returns {object} 已解析 JSON 字段的完整评估行
 */
export function createAssessment(db, input = {}) {
  const assessmentId = pick(input, 'assessment_id', 'assessmentId') ?? newId('asm');
  const requirementId = required(input, 'requirement_id', 'requirementId');

  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw new Error(`需求不存在：${requirementId}`);

  const assessedLevel = pick(input, 'assessed_level', 'assessedLevel') ?? 'undecided';
  if (!ASSESSMENT_LEVELS.includes(assessedLevel)) {
    throw new Error(`非法的评估等级：${assessedLevel}`);
  }

  const relatedItemIds = pick(input, 'related_item_ids', 'relatedItemIds');

  const proposedAction = pick(input, 'proposed_action', 'proposedAction');
  if (proposedAction !== undefined && !PROPOSED_ACTIONS.includes(proposedAction)) {
    throw new Error(`非法的建议动作：${proposedAction}`);
  }

  const assessorType = pick(input, 'assessor_type', 'assessorType') ?? 'AI';
  if (!ASSESSOR_TYPES.includes(assessorType)) {
    throw new Error(`非法的评估者类型：${assessorType}`);
  }

  // 固定评估格式：方案（必须含「不做」）、风险、影响面、置信、需要谁参与。
  const options = normalizeOptions(pick(input, 'options'));
  const risks = normalizeRisks(pick(input, 'risks'));
  const impactModules = normalizeImpactModules(pick(input, 'impact_modules', 'impactModules'));
  const confidence = pick(input, 'confidence');
  if (confidence !== undefined && confidence !== null && confidence !== ''
    && !CONFIDENCE_LEVELS.includes(confidence)) {
    throw codedError('ASSESSMENT_CONFIDENCE_INVALID', `非法的置信度：${confidence}`, 400);
  }
  const needsPeople = pick(input, 'needs_people', 'needsPeople');
  if (needsPeople !== undefined && !Array.isArray(needsPeople)) {
    throw codedError('ASSESSMENT_NEEDS_PEOPLE_INVALID', 'needs_people 必须是数组', 400);
  }

  // 需求类型：评估时可确认；P13 起不再强制（类型不明也能评估）。
  const kindConfirmedRaw = pick(input, 'kind_confirmed', 'kindConfirmed');
  const kindConfirmed = kindConfirmedRaw === undefined
    ? undefined
    : normalizeRequirementKind(kindConfirmedRaw);

  const assessorId = pick(input, 'assessor_id', 'assessorId');
  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();

  db.prepare(INSERT_ASSESSMENT).run(
    assessmentId,
    requirementId,
    assessedLevel,
    jsonField(input, 'related_item_ids'),
    pick(input, 'impact_summary', 'impactSummary'),
    jsonField(input, 'uncertainties'),
    proposedAction,
    assessorType,
    assessorId,
    now,
    jsonField(input, 'source_refs'),
    kindConfirmed ?? null,
    encodeJson(impactModules),
    encodeJson(options),
    encodeJson(risks),
    confidence ?? null,
    encodeJson(needsPeople === undefined ? [] : needsPeople),
  );

  // 需求仍是默认类型且评估确认了类型：同步到需求上。
  if (requirement.kind === 'issue' && kindConfirmed) {
    updateRequirementStatus(db, requirementId, requirement.status, {
      kind: kindConfirmed,
      actor: assessorId ?? assessorType,
      reason: `评估确认需求类型：${kindConfirmed}`,
    });
  }

  // 评估完成后，submitted → assessed（仅在尚未进入后续状态时）。
  if (requirement.status === 'submitted') {
    updateRequirementStatus(db, requirementId, 'assessed', {
      actor: assessorId ?? assessorType,
      reason: `评估完成：${proposedAction ?? 'undecided'}`,
    });
  }

  appendEvent(db, {
    project_id: requirement.project_id,
    object_type: 'assessment',
    object_id: assessmentId,
    event_type: 'assessment.created',
    actor: assessorId ?? assessorType,
    occurred_at: now,
    reason: pick(input, 'impact_summary', 'impactSummary'),
    refs: [requirementId],
  });

  return getAssessment(db, assessmentId);
}

/** 按 ID 查询评估；不存在返回 null。 */
export function getAssessment(db, assessmentId) {
  return parseAssessment(
    db.prepare('SELECT * FROM assessments WHERE assessment_id = ?').get(assessmentId),
  );
}

/** 列出某需求的全部评估（旧评估保留，按创建时间升序）。 */
export function listAssessments(db, requirementId) {
  const rows = db
    .prepare(
      `SELECT * FROM assessments WHERE requirement_id = ?
       ORDER BY created_at ASC, assessment_id ASC`,
    )
    .all(requirementId);
  return rows.map(parseAssessment);
}

// -------------------------------------------------------------------- 决定

const INSERT_DECISION = `INSERT INTO decisions (
  decision_id, requirement_id, conclusion, final_level, reason, confirmed_by,
  confirmed_at, policy_ref, assessment_ref, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * 记录人员确认的决定，并按结论同步需求状态。
 * 规则：accepted/relevelled 必须有 final_level（L0..L4）；relevelled 必须有 reason。
 * @returns {object} 完整决定行
 */
export function createDecision(db, input = {}) {
  const decisionId = pick(input, 'decision_id', 'decisionId') ?? newId('dec');
  const requirementId = required(input, 'requirement_id', 'requirementId');
  const conclusion = required(input, 'conclusion');
  const confirmedBy = required(input, 'confirmed_by', 'confirmedBy');

  if (!DECISION_CONCLUSIONS.includes(conclusion)) {
    throw new Error(`非法的决定结论：${conclusion}`);
  }

  const finalLevel = pick(input, 'final_level', 'finalLevel');
  if (conclusion === 'accepted' || conclusion === 'relevelled') {
    if (!finalLevel) {
      throw new Error(`结论为 ${conclusion} 时必须提供 final_level（L0..L4）`);
    }
    if (!LEVELS.includes(finalLevel)) {
      throw new Error(`非法的等级：${finalLevel}`);
    }
  }
  if (conclusion === 'relevelled' && !pick(input, 'reason')) {
    throw new Error('结论为 relevelled 时必须提供 reason');
  }

  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw new Error(`需求不存在：${requirementId}`);

  // P13：新类型不再按 kind 强制门禁；只要建了判断点，仍要求全部裁决。
  // 旧数据（kind=direction）继续沿用历史门禁，保证行为不变。
  if (conclusion === 'accepted' || conclusion === 'relevelled') {
    if (requirement.kind === 'direction') {
      assertDirectionJudged(db, requirement);
    } else {
      const hasJudgments = db.prepare(
        'SELECT COUNT(*) AS n FROM judgment_points WHERE requirement_id = ?',
      ).get(requirementId);
      if (Number(hasJudgments?.n ?? 0) > 0) assertDirectionJudged(db, requirement);
    }
  }

  const now = pick(input, 'confirmed_at', 'confirmedAt') ?? nowIso();

  db.prepare(INSERT_DECISION).run(
    decisionId,
    requirementId,
    conclusion,
    finalLevel,
    pick(input, 'reason'),
    confirmedBy,
    now,
    pick(input, 'policy_ref', 'policyRef'),
    pick(input, 'assessment_ref', 'assessmentRef'),
    now,
  );

  // 决定写入后同步需求状态；状态确实变化或最终等级更新时才写 requirement.updated。
  const nextStatus = DECISION_STATUS_MAP[conclusion];
  if (requirement.status !== nextStatus || (finalLevel && requirement.final_level !== finalLevel)) {
    updateRequirementStatus(db, requirementId, nextStatus, {
      final_level: finalLevel,
      actor: confirmedBy,
      reason: pick(input, 'reason'),
    });
  }

  const decidedEvent = appendEvent(db, {
    project_id: requirement.project_id,
    object_type: 'decision',
    object_id: decisionId,
    event_type: 'decision.confirmed',
    actor: confirmedBy,
    occurred_at: now,
    reason: pick(input, 'reason'),
    refs: [requirementId],
  });
  enqueueFromEvent(db, decidedEvent);

  return db.prepare('SELECT * FROM decisions WHERE decision_id = ?').get(decisionId);
}

/** 列出某需求的全部决定（历史保留，按确认时间升序）。 */
export function listDecisions(db, requirementId) {
  return db
    .prepare(
      `SELECT * FROM decisions WHERE requirement_id = ?
       ORDER BY confirmed_at ASC, decision_id ASC`,
    )
    .all(requirementId);
}

/**
 * 需求时间线：本需求自身的事件，以及评估/决定等引用了本需求的事件，按发生时间升序。
 * @returns {object[]} 事件列表
 */
export function listRequirementTimeline(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw new Error(`需求不存在：${requirementId}`);

  const events = listEvents(db, { projectId: requirement.project_id, limit: 1000 });
  return events
    .filter(
      (event) =>
        event.object_id === requirementId ||
        (Array.isArray(event.refs) && event.refs.includes(requirementId)),
    )
    .sort((a, b) => {
      if (a.occurred_at !== b.occurred_at) {
        return a.occurred_at < b.occurred_at ? -1 : 1;
      }
      return a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0;
    });
}
