// 能力包：声明「这个活儿怎么做」，由服务端或客户端执行。
//
// 跟 L6 经验的区别：
//   L6 经验 = 「上次怎么摸清楚的」（参考）
//   能力    = 「这个活儿怎么做」（可执行）
//
// execution 分两种：
//   server —— 服务端执行。操作 Center 数据的活儿（写需求、改任务、建经验），
//             实际对应现有的 sap_* 工具，steps 里写的是「用哪个工具、传什么参数」。
//   client —— 服务端只声明，客户端自己执行。清理本地 .tmp、读客户端本地文件、
//             跑客户端自己的命令。服务端在容器里看不到宿主机，这类活儿只能客户端干。
//
// 为什么需要它（用户的场景）：每个项目会积攒自己的能力，项目成员都要用。
// 存 L7（跨项目共享）就能让任何项目的人搜到、照着做。
//
// 注意：不要跟同目录的 capabilities.mjs 混淆——
// 那个是「Agent 能力等级」（basic/standard/expert），用于推荐匹配，跟这里无关。
import { codedError, newId, notFound } from './json.mjs';

const EXECUTIONS = ['server', 'client'];
const SCOPES = ['platform', 'team', 'industry', 'project'];
const STATUSES = ['active', 'superseded', 'retired'];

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
  return {
    capability_id: row.capability_id,
    project_id: row.project_id,
    name: row.name,
    description: row.description ?? '',
    execution: row.execution,
    trigger_when: row.trigger_when ?? '',
    steps: parseArray(row.steps),
    verify: row.verify ?? '',
    params: parseArray(row.params),
    on_failure: row.on_failure ?? '',
    scope: row.scope,
    status: row.status,
    superseded_by: row.superseded_by ?? null,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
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
      // 按行/分号拆
    }
    return value.split(/\n|；/).map((one) => one.trim()).filter(Boolean);
  }
  throw codedError('CAPABILITY_FIELD_INVALID', `${field} 必须是数组或字符串`, 400);
}

/** 名称归一化，用于去重。 */
function makeDedupKey(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[：:（）()·—…,，.。]/g, '');
}

export function listCapabilityPacks(db, query = {}) {
  const projectId = String(query.project_id ?? '').trim();
  const execution = String(query.execution ?? '').trim();
  const scope = String(query.scope ?? '').trim();
  const status = String(query.status ?? 'active');
  const limit = Math.min(Number(query.limit) || 50, 100);

  const clauses = ['status = ?'];
  const params = [status];
  if (projectId) {
    // 项目内：本项目 + platform 级共享
    clauses.push('(project_id = ? OR scope = ?)');
    params.push(projectId, 'platform');
  }
  if (execution) { clauses.push('execution = ?'); params.push(execution); }
  if (scope) { clauses.push('scope = ?'); params.push(scope); }

  return db.prepare(
    `SELECT * FROM capabilities WHERE ${clauses.join(' AND ')}
     ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END, created_at DESC
     LIMIT ?`,
  ).all(...params, limit).map(parseRow);
}

export function getCapabilityPack(db, capabilityId) {
  const row = db.prepare('SELECT * FROM capabilities WHERE capability_id = ?').get(String(capabilityId));
  if (!row) throw notFound(`能力不存在：${capabilityId}`);
  return parseRow(row);
}

export function createCapabilityPack(db, input = {}) {
  const projectId = String(input.project_id ?? '').trim();
  if (!projectId) throw codedError('CAPABILITY_PROJECT_REQUIRED', '缺少必填字段：project_id', 400);

  const name = String(input.name ?? '').trim();
  if (!name) throw codedError('CAPABILITY_NAME_REQUIRED', '缺少必填字段：name', 400);

  const execution = String(input.execution ?? 'client');
  if (!EXECUTIONS.includes(execution)) {
    throw codedError('CAPABILITY_EXECUTION_INVALID', `执行位置只能是 ${EXECUTIONS.join(' / ')}`, 400);
  }

  const scope = String(input.scope ?? 'project');
  if (!SCOPES.includes(scope)) {
    throw codedError('CAPABILITY_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
  }

  const steps = normalizeStrings(input.steps, 'steps');

  // 去重：同项目下同名能力返回已有的
  const dedupKey = makeDedupKey(name);
  const all = db.prepare(
    `SELECT * FROM capabilities WHERE project_id = ? AND status = 'active'`,
  ).all(projectId);
  const existing = all.find((one) => makeDedupKey(one.name) === dedupKey);
  if (existing && !input.allow_duplicate) {
    return {
      ...parseRow(existing),
      duplicate_of: existing.capability_id,
      duplicate_note: '同项目下已有同名能力。要改内容请用 sap_update_capability。',
    };
  }

  const capabilityId = input.capability_id || newId('cap');
  const now = new Date().toISOString();

  db.prepare(`INSERT INTO capabilities (
    capability_id, project_id, name, description, execution, trigger_when,
    steps, verify, params, on_failure, scope, status, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`).run(
    capabilityId,
    projectId,
    name,
    String(input.description ?? '').trim(),
    execution,
    String(input.trigger_when ?? '').trim(),
    JSON.stringify(steps),
    String(input.verify ?? '').trim(),
    JSON.stringify(normalizeStrings(input.params, 'params')),
    String(input.on_failure ?? '').trim(),
    scope,
    String(input.created_by ?? '').trim() || null,
    now,
    now,
  );
  return getCapabilityPack(db, capabilityId);
}

export function updateCapabilityPack(db, capabilityId, patch = {}) {
  const existing = getCapabilityPack(db, capabilityId);
  const sets = [];
  const params = [];

  for (const field of ['name', 'description', 'trigger_when', 'verify', 'on_failure']) {
    if (patch[field] === undefined) continue;
    sets.push(`${field} = ?`);
    params.push(String(patch[field]).trim());
  }
  if (patch.execution !== undefined) {
    if (!EXECUTIONS.includes(patch.execution)) {
      throw codedError('CAPABILITY_EXECUTION_INVALID', `执行位置只能是 ${EXECUTIONS.join(' / ')}`, 400);
    }
    sets.push('execution = ?');
    params.push(patch.execution);
  }
  if (patch.scope !== undefined) {
    if (!SCOPES.includes(patch.scope)) {
      throw codedError('CAPABILITY_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
    }
    sets.push('scope = ?');
    params.push(patch.scope);
  }
  if (patch.steps !== undefined) {
    sets.push('steps = ?');
    params.push(JSON.stringify(normalizeStrings(patch.steps, 'steps')));
  }
  if (patch.params !== undefined) {
    sets.push('params = ?');
    params.push(JSON.stringify(normalizeStrings(patch.params, 'params')));
  }
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) {
      throw codedError('CAPABILITY_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
    }
    sets.push('status = ?');
    params.push(patch.status);
  }
  if (patch.superseded_by !== undefined) {
    sets.push('superseded_by = ?');
    params.push(String(patch.superseded_by).trim() || null);
  }

  if (sets.length === 0) return existing;
  sets.push('updated_at = ?');
  params.push(new Date().toISOString());
  params.push(capabilityId);
  db.prepare(`UPDATE capabilities SET ${sets.join(', ')} WHERE capability_id = ?`).run(...params);
  return getCapabilityPack(db, capabilityId);
}

export function deleteCapabilityPack(db, capabilityId) {
  const existing = getCapabilityPack(db, capabilityId);
  db.prepare('DELETE FROM capabilities WHERE capability_id = ?').run(capabilityId);
  return { deleted: existing.capability_id };
}

/** 检索：命中名称、描述、步骤、触发时机都算。 */
export function searchCapabilityPacks(db, query = {}) {
  const q = String(query.q ?? '').trim();
  const projectId = String(query.project_id ?? '').trim();
  const limit = Math.min(Number(query.limit) || 20, 50);
  if (!q) return listCapabilityPacks(db, { project_id: projectId, limit });

  const like = `%${q}%`;
  const params = [like, like, like, like];
  let sql = `SELECT * FROM capabilities
    WHERE status = 'active'
      AND (name LIKE ? OR description LIKE ? OR steps LIKE ? OR trigger_when LIKE ?)`;
  if (projectId) {
    sql += ' AND (project_id = ? OR scope = ?)';
    params.push(projectId, 'platform');
  }
  sql += ` ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                  created_at DESC LIMIT ?`;
  params.push(limit);
  return db.prepare(sql).all(...params).map(parseRow);
}
