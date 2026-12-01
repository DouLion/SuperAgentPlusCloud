// 判断点：方向性需求不整条通过，而是拆成若干可判断的主张，逐条裁决。
// 设计依据：用户明确提出「大方向需求里有部分合理、部分不合理，实际是在多人会议中逐条过的」。
// 判断点只记录裁决，不改变需求的评估与决定本身；决定环节读取汇总做门禁。

import { appendEvent } from './events.mjs';
import { JUDGMENT_VERDICTS } from './enums.mjs';
import { codedError, newId, nowIso, pick, required } from './json.mjs';

/** 只取需求的项目归属，避免与 requirements 模块互相引用。 */
function requirementProjectId(db, requirementId) {
  const row = db.prepare('SELECT project_id FROM requirements WHERE requirement_id = ?').get(requirementId);
  return row ? row.project_id : null;
}

function parseJudgment(row) {
  return row ? { ...row } : null;
}

export function getJudgment(db, judgmentId) {
  return parseJudgment(db.prepare('SELECT * FROM judgment_points WHERE judgment_id = ?').get(judgmentId));
}

export function listJudgments(db, requirementId) {
  return db.prepare(`SELECT * FROM judgment_points WHERE requirement_id = ?
    ORDER BY order_index ASC, created_at ASC, judgment_id ASC`).all(requirementId);
}

/** 汇总：总数、合理、不合理、未决。 */
export function judgmentSummary(db, requirementId) {
  const rows = listJudgments(db, requirementId);
  return {
    total: rows.length,
    reasonable: rows.filter((row) => row.verdict === 'reasonable').length,
    unreasonable: rows.filter((row) => row.verdict === 'unreasonable').length,
    undecided: rows.filter((row) => row.verdict === 'undecided').length,
  };
}

function nextOrderIndex(db, requirementId) {
  const row = db.prepare(
    'SELECT COALESCE(MAX(order_index), -1) AS last FROM judgment_points WHERE requirement_id = ?',
  ).get(requirementId);
  return Number(row?.last ?? -1) + 1;
}

/** 新增一条判断点；order_index 未给出时自动追加到末尾。 */
export function addJudgment(db, input = {}) {
  const requirementId = required(input, 'requirement_id', 'requirementId');
  const projectId = requirementProjectId(db, requirementId);
  if (!projectId) throw codedError('REQUIREMENT_NOT_FOUND', `需求不存在：${requirementId}`, 404);

  const text = String(required(input, 'text')).trim();
  if (!text) throw codedError('JUDGMENT_TEXT_REQUIRED', '判断点内容不能为空', 400);

  const duplicated = db.prepare(
    'SELECT judgment_id FROM judgment_points WHERE requirement_id = ? AND text = ?',
  ).get(requirementId, text);
  if (duplicated) {
    throw codedError('JUDGMENT_DUPLICATED', `同一需求下已有相同判断点：${text}`, 409);
  }

  const judgmentId = pick(input, 'judgment_id', 'judgmentId') ?? newId('jdg');
  const orderIndex = pick(input, 'order_index', 'orderIndex');
  const now = nowIso();
  const createdBy = pick(input, 'created_by', 'createdBy') ?? null;

  db.prepare(`INSERT INTO judgment_points (
    judgment_id, requirement_id, text, verdict, reason, judged_by, judged_at,
    order_index, created_by, created_at
  ) VALUES (?, ?, ?, 'undecided', NULL, NULL, NULL, ?, ?, ?)`).run(
    judgmentId,
    requirementId,
    text,
    orderIndex === undefined || orderIndex === null ? nextOrderIndex(db, requirementId) : Number(orderIndex),
    createdBy,
    now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'judgment_point',
    object_id: judgmentId,
    event_type: 'judgment.added',
    actor: createdBy,
    occurred_at: now,
    reason: text,
    refs: [requirementId],
  });

  return getJudgment(db, judgmentId);
}

/** 批量新增；任一条非法则整体失败（调用方负责事务）。 */
export function addJudgments(db, requirementId, items, meta = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw codedError('JUDGMENT_ITEMS_REQUIRED', 'items 必须是非空数组', 400);
  }
  return items.map((item) => addJudgment(db, {
    ...item,
    requirement_id: requirementId,
    created_by: pick(meta, 'created_by', 'createdBy') ?? pick(item, 'created_by', 'createdBy'),
  }));
}

/** 逐条裁决：合理 / 不合理，必须给理由。 */
export function judgePoint(db, judgmentId, input = {}) {
  const judgment = getJudgment(db, judgmentId);
  if (!judgment) throw codedError('JUDGMENT_NOT_FOUND', `判断点不存在：${judgmentId}`, 404);

  const verdict = required(input, 'verdict');
  if (!['reasonable', 'unreasonable'].includes(verdict)) {
    throw codedError(
      'JUDGMENT_VERDICT_INVALID',
      `裁决只能是 reasonable 或 unreasonable，收到：${verdict}`,
      400,
    );
  }
  const reason = String(pick(input, 'reason') ?? '').trim();
  if (!reason) {
    throw codedError('JUDGMENT_REASON_REQUIRED', '裁决必须说明理由', 400);
  }
  const judgedBy = pick(input, 'judged_by', 'judgedBy');
  if (!judgedBy) {
    throw codedError('JUDGMENT_JUDGE_REQUIRED', '裁决必须署名（judged_by）', 400);
  }

  const now = nowIso();
  db.prepare(`UPDATE judgment_points
    SET verdict = ?, reason = ?, judged_by = ?, judged_at = ?
    WHERE judgment_id = ?`).run(verdict, reason, judgedBy, now, judgmentId);

  const projectId = requirementProjectId(db, judgment.requirement_id);
  appendEvent(db, {
    project_id: projectId,
    object_type: 'judgment_point',
    object_id: judgmentId,
    event_type: 'judgment.judged',
    actor: judgedBy,
    occurred_at: now,
    reason,
    refs: [judgment.requirement_id],
  });

  return getJudgment(db, judgmentId);
}

export function deleteJudgment(db, judgmentId, input = {}) {
  const judgment = getJudgment(db, judgmentId);
  if (!judgment) throw codedError('JUDGMENT_NOT_FOUND', `判断点不存在：${judgmentId}`, 404);
  const projectId = requirementProjectId(db, judgment.requirement_id);
  const now = nowIso();
  db.prepare('DELETE FROM judgment_points WHERE judgment_id = ?').run(judgmentId);
  appendEvent(db, {
    project_id: projectId,
    object_type: 'judgment_point',
    object_id: judgmentId,
    event_type: 'judgment.deleted',
    actor: pick(input, 'actor') ?? 'system',
    occurred_at: now,
    reason: pick(input, 'reason') ?? judgment.text,
    refs: [judgment.requirement_id],
  });
  return { deleted: true, judgment_id: judgmentId };
}

/**
 * 方向性需求的表决门禁：必须已有判断点，且全部裁决完毕。
 * 非 direction 需求直接通过。
 */
export function assertDirectionJudged(db, requirement) {
  if (!requirement || requirement.kind !== 'direction') return;
  const summary = judgmentSummary(db, requirement.requirement_id);
  if (summary.total === 0) {
    throw codedError(
      'JUDGMENTS_REQUIRED',
      '方向性需求必须先拆成判断点，不能整条一句话通过',
      400,
    );
  }
  if (summary.undecided > 0) {
    const pending = listJudgments(db, requirement.requirement_id)
      .filter((row) => row.verdict === 'undecided')
      .map((row) => row.text);
    throw Object.assign(
      codedError(
        'JUDGMENTS_PENDING',
        `还有 ${summary.undecided} 条判断点未裁决`,
        400,
      ),
      { details: { pending } },
    );
  }
}

export { JUDGMENT_VERDICTS };
