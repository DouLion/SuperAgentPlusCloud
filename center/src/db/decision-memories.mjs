// L3 项目决策记忆：现在定下来了什么（结论 / 理由 / 被否方案 / 证据 / 适用范围）。
//
// 跟另外两处的分工：
//   decisions 表（requirements.mjs 在用）—— 需求级裁决，绑 requirement_id，
//     结论是 accepted / rejected / needs_info 这类流程态。这里不碰它。
//   L5 trunk_items(kind='architecture_decision') —— 权威记录，人或规则确认后
//     才写；这里只复制、不删除、不改变它的状态。
//   L6 experiences —— 「怎么摸清楚的」（过程、踩坑、被否方案）。
//   L3 是「现在定下来了什么」：结论、理由、适用边界。两者不能互相替代。
//
// scope 决定谁能看见：
//   project  —— 只属于当前项目（默认）
//   platform —— 平台侧资产，跨项目共享（这个项目就是平台本身）
//   team     —— 至少 2 个项目验证过
//   industry —— 行业通用
import { appendEvent } from './events.mjs';
import { getProject } from './projects.mjs';
import { codedError, newId, nowIso, pick } from './json.mjs';

const SCOPES = ['platform', 'team', 'industry', 'project'];
const STATUSES = ['active', 'superseded', 'retired'];

/** 标题归一化，用于去重：去空白、转小写、去掉标点。 */
function makeDedupKey(title) {
  return String(title ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[：:（）()·—…,，.。]/g, '');
}

function parseArray(raw) {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function parseRow(row) {
  if (!row) return null;
  const lastVerified = row.last_verified_at ?? row.created_at;
  const staleDays = Number(row.stale_after_days ?? 90);
  const ageDays = lastVerified ? (Date.now() - Date.parse(lastVerified)) / 86400000 : 0;
  return {
    decision_id: row.decision_id,
    project_id: row.project_id,
    title: row.title,
    decision: row.decision,
    rationale: row.rationale,
    rejected: parseArray(row.rejected),
    evidence: parseArray(row.evidence),
    scope: row.scope,
    status: row.status,
    superseded_by: row.superseded_by ?? null,
    source_ref: row.source_ref ?? null,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    // 记忆生命周期
    recall_count: Number(row.recall_count ?? 0),
    last_verified_at: lastVerified,
    stale_after_days: staleDays,
    is_stale: row.status === 'active' && ageDays > staleDays,
    age_days: Math.round(ageDays),
  };
}

function normalizeStrings(value, field) {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.map((one) => String(one).trim()).filter(Boolean);
  if (typeof value === 'string') {
    if (value.trim() === '') return [];
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map((one) => String(one).trim()).filter(Boolean);
    } catch {
      // 不是 JSON，按逗号或换行分隔
    }
    return value.split(/[,，\n]/).map((one) => one.trim()).filter(Boolean);
  }
  throw codedError('DECISION_FIELD_INVALID', `${field} 必须是数组或字符串`, 400);
}

function requireField(source, ...keys) {
  const value = pick(source, ...keys);
  if (value === undefined || String(value).trim() === '') {
    throw codedError('DECISION_FIELD_REQUIRED', `缺少必填字段：${keys[0]}`, 400);
  }
  return String(value).trim();
}

function requireProject(db, projectId) {
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
}

export function listDecisionMemories(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  const scope = pick(query, 'scope');
  const status = pick(query, 'status') ?? 'active';
  const includeSuperseded = pick(query, 'include_superseded', 'includeSuperseded');

  const clauses = [];
  const params = [];

  if (status === 'all' || includeSuperseded === true || includeSuperseded === 'true') {
    // 显式要历史时才放开，默认只给当前有效指导
  } else {
    clauses.push('status = ?');
    params.push(status);
  }
  if (projectId) {
    // 项目内：本项目 + platform 级共享
    clauses.push('(project_id = ? OR scope = ?)');
    params.push(projectId, 'platform');
  }
  if (scope) {
    clauses.push('scope = ?');
    params.push(scope);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(Number(pick(query, 'limit')) || 50, 100);
  const rows = db
    .prepare(`SELECT * FROM decision_memories ${where} ORDER BY created_at DESC LIMIT ?`)
    .all(...params, limit);
  return rows.map(parseRow);
}

export function getDecisionMemory(db, decisionId) {
  const row = db
    .prepare('SELECT * FROM decision_memories WHERE decision_id = ?')
    .get(String(decisionId));
  if (!row) throw codedError('DECISION_NOT_FOUND', `决策不存在：${decisionId}`, 404);
  return parseRow(row);
}

export function createDecisionMemory(db, input = {}) {
  const projectId = requireField(input, 'project_id', 'projectId');
  requireProject(db, projectId);
  const title = requireField(input, 'title');
  const decision = requireField(input, 'decision');
  const rationale = requireField(input, 'rationale');

  const scope = pick(input, 'scope') ?? 'project';
  if (!SCOPES.includes(scope)) {
    throw codedError('DECISION_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
  }

  // 去重：同项目下标题归一化后相同就算重复。
  // 不直接拒，返回已有那条的 ID，让调用方决定是补内容还是放弃。
  // 强制新建（allow_duplicate）时把 dedup_key 留空：部分唯一索引只约束非空值，
  // 这样既保住索引的并发兜底，又让显式强制的那条能落库。
  const dedupKey = makeDedupKey(title);
  const allowDuplicate = pick(input, 'allow_duplicate', 'allowDuplicate') === true
    || pick(input, 'allow_duplicate', 'allowDuplicate') === 'true';
  const existing = db
    .prepare(
      'SELECT decision_id FROM decision_memories WHERE project_id = ? AND dedup_key = ? LIMIT 1',
    )
    .get(projectId, dedupKey);
  if (existing && !allowDuplicate) {
    return {
      ...getDecisionMemory(db, existing.decision_id),
      duplicate_of: existing.decision_id,
      duplicate_note:
        '同项目下已有标题相同的决策。要补充内容请用 sap_update_decision，或传 allow_duplicate=true 强制新建。',
    };
  }

  const decisionId = pick(input, 'decision_id', 'decisionId') ?? newId('dmem');
  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  const createdBy = pick(input, 'created_by', 'createdBy') ?? null;
  const sourceRef = pick(input, 'source_ref', 'sourceRef') ?? null;

  db.prepare(
    `INSERT INTO decision_memories (
       decision_id, project_id, title, decision, rationale, rejected, evidence,
       scope, status, source_ref, created_by, created_at, updated_at,
       last_verified_at, dedup_key
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
  ).run(
    decisionId,
    projectId,
    title,
    decision,
    rationale,
    JSON.stringify(normalizeStrings(input.rejected, 'rejected')),
    JSON.stringify(normalizeStrings(input.evidence, 'evidence')),
    scope,
    sourceRef,
    createdBy,
    now,
    now,
    now,
    allowDuplicate ? null : dedupKey,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'decision_memory',
    object_id: decisionId,
    event_type: 'decision_memory.created',
    actor: createdBy ?? 'system',
    occurred_at: now,
    reason: title,
    refs: [scope],
  });

  return getDecisionMemory(db, decisionId);
}

export function updateDecisionMemory(db, decisionId, patch = {}) {
  const existing = getDecisionMemory(db, decisionId);
  const sets = [];
  const params = [];

  if (pick(patch, 'title') !== undefined) {
    const title = requireField(patch, 'title');
    const dedupKey = makeDedupKey(title);
    const clash = db
      .prepare(
        'SELECT decision_id FROM decision_memories WHERE project_id = ? AND dedup_key = ? AND decision_id <> ? LIMIT 1',
      )
      .get(existing.project_id, dedupKey, decisionId);
    if (clash) {
      throw codedError(
        'DECISION_TITLE_CONFLICT',
        `同项目下已有标题相同的决策：${clash.decision_id}`,
        409,
      );
    }
    sets.push('title = ?');
    params.push(title);
    sets.push('dedup_key = ?');
    params.push(dedupKey);
  }
  if (pick(patch, 'decision') !== undefined) {
    sets.push('decision = ?');
    params.push(requireField(patch, 'decision'));
  }
  if (pick(patch, 'rationale') !== undefined) {
    sets.push('rationale = ?');
    params.push(requireField(patch, 'rationale'));
  }
  if (pick(patch, 'scope') !== undefined) {
    const scope = pick(patch, 'scope');
    if (!SCOPES.includes(scope)) {
      throw codedError('DECISION_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
    }
    sets.push('scope = ?');
    params.push(scope);
  }
  if (pick(patch, 'rejected') !== undefined) {
    sets.push('rejected = ?');
    params.push(JSON.stringify(normalizeStrings(patch.rejected, 'rejected')));
  }
  if (pick(patch, 'evidence') !== undefined) {
    sets.push('evidence = ?');
    params.push(JSON.stringify(normalizeStrings(patch.evidence, 'evidence')));
  }

  let superseded = false;
  if (pick(patch, 'status') !== undefined) {
    const status = pick(patch, 'status');
    if (!STATUSES.includes(status)) {
      throw codedError('DECISION_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
    }
    sets.push('status = ?');
    params.push(status);
    superseded = status === 'superseded' && existing.status !== 'superseded';
  }
  if (pick(patch, 'superseded_by', 'supersededBy') !== undefined) {
    sets.push('superseded_by = ?');
    params.push(pick(patch, 'superseded_by', 'supersededBy') ?? null);
  }

  if (sets.length === 0) return existing;
  const now = nowIso();
  sets.push('updated_at = ?');
  params.push(now);
  params.push(decisionId);
  db.prepare(`UPDATE decision_memories SET ${sets.join(', ')} WHERE decision_id = ?`).run(...params);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'decision_memory',
    object_id: decisionId,
    event_type: superseded ? 'decision_memory.superseded' : 'decision_memory.updated',
    actor: pick(patch, 'actor') ?? 'system',
    occurred_at: now,
    reason: superseded
      ? `决策被替代：${existing.title}`
      : `更新决策：${existing.title}`,
    refs: pick(patch, 'superseded_by', 'supersededBy')
      ? [String(pick(patch, 'superseded_by', 'supersededBy'))]
      : [],
  });

  return getDecisionMemory(db, decisionId);
}

/**
 * 关键词检索：命中标题、决定、理由、被否方案、证据都算。
 * 命中的条目 recall_count +1（越常被想起来的越该排在前面）。
 */
export function searchDecisionMemories(db, query = {}) {
  const q = String(pick(query, 'q') ?? '').trim();
  const projectId = pick(query, 'project_id', 'projectId');
  const limit = Math.min(Number(pick(query, 'limit')) || 20, 50);
  if (!q) return listDecisionMemories(db, { project_id: projectId, limit });

  const like = `%${q}%`;
  const params = [like, like, like, like, like];
  let sql = `SELECT * FROM decision_memories
    WHERE status = 'active'
      AND (title LIKE ? OR decision LIKE ? OR rationale LIKE ?
           OR rejected LIKE ? OR evidence LIKE ?)`;
  if (projectId) {
    sql += ' AND (project_id = ? OR scope = ?)';
    params.push(projectId, 'platform');
  }
  sql += ' ORDER BY recall_count DESC, created_at DESC LIMIT ?';
  params.push(limit);
  const rows = db.prepare(sql).all(...params).map(parseRow);

  // 计数：命中的都算被回忆了一次
  if (rows.length > 0) {
    const ids = rows.map((one) => one.decision_id);
    const placeholders = ids.map(() => '?').join(',');
    db.prepare(
      `UPDATE decision_memories SET recall_count = recall_count + 1
       WHERE decision_id IN (${placeholders})`,
    ).run(...ids);
  }
  return rows;
}

/**
 * 确认这条决策还有效（刷新 last_verified_at，重置过期计时）。
 * 搜到之后如果内容仍然正确，调这个。
 */
export function verifyDecisionMemory(db, decisionId, actor = null) {
  const existing = getDecisionMemory(db, decisionId);
  const now = nowIso();
  db.prepare(
    'UPDATE decision_memories SET last_verified_at = ?, updated_at = ? WHERE decision_id = ?',
  ).run(now, now, decisionId);
  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'decision_memory',
    object_id: decisionId,
    event_type: 'decision_memory.verified',
    actor: actor ?? 'system',
    occurred_at: now,
    reason: `确认决策仍有效：${existing.title}`,
    refs: [],
  });
  return getDecisionMemory(db, decisionId);
}

/** 列出所有 stale 的决策（超过 stale_after_days 没被确认的）。 */
export function listStaleDecisionMemories(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  const limit = Math.min(Number(pick(query, 'limit')) || 50, 100);
  const params = [];
  let sql = `SELECT * FROM decision_memories WHERE status = 'active'`;
  if (projectId) {
    sql += ' AND (project_id = ? OR scope = ?)';
    params.push(projectId, 'platform');
  }
  sql += ' ORDER BY last_verified_at ASC LIMIT ?';
  params.push(limit);
  return db.prepare(sql).all(...params).map(parseRow).filter((one) => one.is_stale);
}

/**
 * 把 trunk_items(kind='architecture_decision') 复制进决策记忆。
 *
 * 只复制不删除：trunk_items 是 L5 权威记录，可能有别的代码依赖它。
 * 幂等：靠 (project_id, source_ref) 唯一索引 + 标题去重键双重跳过。
 * 返回 { imported, skipped, items }。
 */
export function importArchitectureDecisions(db, input = {}) {
  const projectId = pick(input, 'project_id', 'projectId');
  const limit = Math.min(Number(pick(input, 'limit')) || 200, 500);
  const now = nowIso();

  const clauses = ["kind = 'architecture_decision'"];
  const params = [];
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }

  const rows = db
    .prepare(
      `SELECT * FROM trunk_items WHERE ${clauses.join(' AND ')}
       ORDER BY created_at ASC LIMIT ?`,
    )
    .all(...params, limit);

  const imported = [];
  const skipped = [];

  for (const row of rows) {
    const title = String(row.statement ?? '').trim();
    if (!title) {
      skipped.push({ item_id: row.item_id, reason: '缺少 statement' });
      continue;
    }
    const already = db
      .prepare(
        'SELECT decision_id FROM decision_memories WHERE project_id = ? AND source_ref = ? LIMIT 1',
      )
      .get(row.project_id, row.item_id);
    if (already) {
      skipped.push({ item_id: row.item_id, reason: '已导入', decision_id: already.decision_id });
      continue;
    }

    const decisionId = newId('dmem');
    const status = row.status === 'superseded' || row.status === 'retired' ? row.status : 'active';
    const dedupKey = makeDedupKey(title);
    const duplicate = db
      .prepare(
        'SELECT decision_id FROM decision_memories WHERE project_id = ? AND dedup_key = ? LIMIT 1',
      )
      .get(row.project_id, dedupKey);
    if (duplicate) {
      skipped.push({ item_id: row.item_id, reason: '标题重复', decision_id: duplicate.decision_id });
      continue;
    }

    db.prepare(
      `INSERT INTO decision_memories (
         decision_id, project_id, title, decision, rationale, rejected, evidence,
         scope, status, superseded_by, source_ref, created_by, created_at, updated_at,
         last_verified_at, dedup_key
       ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      decisionId,
      row.project_id,
      title,
      title,
      String(row.rationale ?? '').trim() || '（迁移自 trunk_items，原文未写理由）',
      JSON.stringify(parseArray(row.source_refs)),
      row.scope ?? 'project',
      status,
      row.superseded_by ?? null,
      row.item_id,
      row.created_by ?? null,
      row.created_at,
      now,
      row.confirmed_at ?? row.created_at,
      dedupKey,
    );

    appendEvent(db, {
      project_id: row.project_id,
      object_type: 'decision_memory',
      object_id: decisionId,
      event_type: 'decision_memory.imported',
      actor: pick(input, 'actor') ?? 'system',
      occurred_at: now,
      reason: `从 trunk_items 迁入：${title}`,
      refs: [row.item_id],
    });

    imported.push({ item_id: row.item_id, decision_id: decisionId, title });
  }

  return { imported, skipped, total: rows.length };
}
