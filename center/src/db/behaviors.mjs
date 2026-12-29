// AI 行为习惯：用对话迭代出来的「思考约束」，按阶段注入到 AI 上下文。
//
// 为什么需要它：同一个模型，思考方式不对，给出的东西看着完整但是硬的。
// 例：回答「会议录制怎么探索」时直接给「两个层面三个要点」，
// 缺的是「不清楚就说不清楚、先试再答、碰壁记下来」这类思考约束。
//
// 这些约束由人在页面上跟一个干净的 AI 对话迭代出来（不带项目知识、不带既有习惯），
// 存下来之后，工作区的 AI 调用时按阶段注入到上下文。
import { codedError, newId, notFound } from './json.mjs';

const APPLIES_TO = ['all', 'requirement', 'design', 'development', 'review', 'exploration'];
const SCOPES = ['platform', 'project'];
const STATUSES = ['draft', 'active', 'retired'];

/** 归一化约束数组：每条是 { text, note? }；空数组表示「还没写约束」。 */
function normalizeConstraints(value) {
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value);
    } catch {
      throw codedError('BEHAVIOR_CONSTRAINTS_INVALID', '思考约束必须是数组或 JSON 字符串', 400);
    }
  }
  if (!Array.isArray(list)) {
    throw codedError('BEHAVIOR_CONSTRAINTS_INVALID', '思考约束必须是数组', 400);
  }
  return list
    .map((item) => {
      if (typeof item === 'string') return { text: item.trim(), note: '' };
      const text = String(item?.text ?? item?.constraint ?? '').trim();
      const note = String(item?.note ?? item?.why ?? '').trim();
      return { text, note };
    })
    .filter((one) => one.text !== '');
}

function parseRow(row) {
  if (!row) return null;
  let constraints = [];
  try {
    constraints = JSON.parse(row.constraints || '[]');
  } catch {
    constraints = [];
  }
  return {
    behavior_id: row.behavior_id,
    scope: row.scope,
    project_id: row.project_id ?? null,
    name: row.name,
    description: row.description ?? '',
    constraints,
    applies_to: row.applies_to,
    is_default: row.is_default === 1 || row.is_default === true,
    status: row.status,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listBehaviors(db, query = {}) {
  const scope = String(query.scope ?? 'platform');
  const projectId = String(query.project_id ?? '').trim();
  const status = String(query.status ?? 'active');
  const params = [scope, status];
  let sql = `SELECT * FROM ai_behaviors WHERE scope = ? AND status = ?`;
  if (scope === 'project') {
    sql += ' AND project_id = ?';
    params.push(projectId);
  }
  sql += ' ORDER BY is_default DESC, updated_at DESC';
  return db.prepare(sql).all(...params).map(parseRow);
}

export function getBehavior(db, behaviorId) {
  const row = db.prepare('SELECT * FROM ai_behaviors WHERE behavior_id = ?').get(String(behaviorId));
  if (!row) throw notFound(`行为习惯不存在：${behaviorId}`);
  return parseRow(row);
}

export function createBehavior(db, input = {}) {
  const scope = String(input.scope ?? 'platform');
  if (!SCOPES.includes(scope)) throw codedError('BEHAVIOR_SCOPE_INVALID', `非法的范围：${scope}`, 400);
  const name = String(input.name ?? '').trim();
  if (!name) throw codedError('BEHAVIOR_NAME_REQUIRED', '缺少必填字段：name', 400);
  const appliesTo = String(input.applies_to ?? 'all');
  if (!APPLIES_TO.includes(appliesTo)) {
    throw codedError('BEHAVIOR_APPLIES_INVALID', `适用阶段只能是 ${APPLIES_TO.join(' / ')}`, 400);
  }
  const constraints = normalizeConstraints(input.constraints ?? []);
  const now = new Date().toISOString();
  const behaviorId = input.behavior_id || newId('beh');
  const isDefault = input.is_default ? 1 : 0;

  db.exec('BEGIN');
  try {
    // 同一 scope 下只允许一个默认
    if (isDefault) {
      const target = scope === 'project'
        ? 'UPDATE ai_behaviors SET is_default = 0 WHERE scope = ? AND project_id = ?'
        : 'UPDATE ai_behaviors SET is_default = 0 WHERE scope = ?';
      const params = scope === 'project' ? [scope, String(input.project_id ?? '')] : [scope];
      db.prepare(target).run(...params);
    }
    db.prepare(`INSERT INTO ai_behaviors (
      behavior_id, scope, project_id, name, description, constraints,
      applies_to, is_default, status, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      behaviorId,
      scope,
      scope === 'project' ? String(input.project_id ?? '') : null,
      name,
      String(input.description ?? '').trim(),
      JSON.stringify(constraints),
      appliesTo,
      isDefault,
      String(input.status ?? 'active'),
      String(input.created_by ?? '').trim() || null,
      now,
      now,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getBehavior(db, behaviorId);
}

export function updateBehavior(db, behaviorId, patch = {}) {
  const existing = getBehavior(db, behaviorId);
  const sets = [];
  const params = [];

  if (patch.name !== undefined) {
    const name = String(patch.name).trim();
    if (!name) throw codedError('BEHAVIOR_NAME_REQUIRED', 'name 不能为空', 400);
    sets.push('name = ?');
    params.push(name);
  }
  if (patch.description !== undefined) {
    sets.push('description = ?');
    params.push(String(patch.description).trim());
  }
  if (patch.constraints !== undefined) {
    sets.push('constraints = ?');
    params.push(JSON.stringify(normalizeConstraints(patch.constraints)));
  }
  if (patch.applies_to !== undefined) {
    if (!APPLIES_TO.includes(patch.applies_to)) {
      throw codedError('BEHAVIOR_APPLIES_INVALID', `适用阶段只能是 ${APPLIES_TO.join(' / ')}`, 400);
    }
    sets.push('applies_to = ?');
    params.push(patch.applies_to);
  }
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) {
      throw codedError('BEHAVIOR_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
    }
    sets.push('status = ?');
    params.push(patch.status);
  }
  if (patch.is_default !== undefined) {
    if (patch.is_default) {
      const target = existing.scope === 'project'
        ? 'UPDATE ai_behaviors SET is_default = 0 WHERE scope = ? AND project_id = ?'
        : 'UPDATE ai_behaviors SET is_default = 0 WHERE scope = ?';
      const params2 = existing.scope === 'project'
        ? [existing.scope, existing.project_id ?? '']
        : [existing.scope];
      db.prepare(target).run(...params2);
    }
    sets.push('is_default = ?');
    params.push(patch.is_default ? 1 : 0);
  }

  if (sets.length === 0) return existing;
  sets.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(behaviorId);
  db.prepare(`UPDATE ai_behaviors SET ${sets.join(', ')} WHERE behavior_id = ?`).run(...params);
  return getBehavior(db, behaviorId);
}

export function deleteBehavior(db, behaviorId) {
  const existing = getBehavior(db, behaviorId);
  db.prepare('DELETE FROM ai_behaviors WHERE behavior_id = ?').run(behaviorId);
  return { deleted: existing.behavior_id };
}

/**
 * 取当前阶段该注入的行为习惯。
 *
 * 选择顺序：显式指定 → 该阶段 + 默认 → 该阶段任意一条 → 全局默认 → 空
 * 返回 { behavior, constraints }；没有匹配时 behavior 为 null，调用方不注入
 */
export function resolveBehaviorFor(db, { scope = 'platform', projectId = '', phase = 'all', explicitId = '' } = {}) {
  if (explicitId) {
    try {
      const one = getBehavior(db, explicitId);
      return { behavior: one, constraints: one.constraints };
    } catch {
      // 显式指定但不存在：继续往下找，不硬失败
    }
  }

  const all = listBehaviors(db, { scope, project_id: projectId, status: 'active' });
  if (all.length === 0) return { behavior: null, constraints: [] };

  const forPhase = all.filter((one) => one.applies_to === phase || one.applies_to === 'all');
  const pool = forPhase.length > 0 ? forPhase : all;
  const chosen = pool.find((one) => one.is_default) || pool[0];
  return { behavior: chosen, constraints: chosen.constraints };
}

/** 把约束拼成一段注入到上下文的文本（不是 system prompt，是上下文里的显式提醒）。 */
export function behaviorContextBlock(constraints) {
  if (!Array.isArray(constraints) || constraints.length === 0) return '';
  const lines = constraints.map((one, i) => {
    const text = typeof one === 'string' ? one : one?.text ?? '';
    const note = typeof one === 'string' ? '' : one?.note ?? '';
    return note ? `${i + 1}. ${text}（${note}）` : `${i + 1}. ${text}`;
  });
  return [
    '【本轮思考约束】',
    '以下是当前阶段要求你遵守的思考方式。它不是角色扮演，是行为约束：',
    ...lines,
    '',
  ].join('\n');
}
