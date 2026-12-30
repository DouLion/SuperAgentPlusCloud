// Center 项目存储（T7 归置）。

import { appendEvent } from './events.mjs';
import {
  PROJECT_OWNER_KINDS,
  PROJECT_STATUSES,
  PROJECT_VISIBILITIES,
} from './enums.mjs';
import { camel, codedError, decodeJson, encodeJson, newId, nowIso, pick, required } from './json.mjs';

/** 评审 SLA 默认值（小时）；projects.review_sla_hours 为 NULL 时使用（与 reviews.mjs 的 REVIEW_SLA_HOURS 一致）。 */
export const PROJECT_DEFAULT_SLA_HOURS = 24;
export const PROJECT_DEFAULT_ASSIGNMENT_SLA_HOURS = 24;
export const PROJECT_DEFAULT_WORKLOAD_CAPACITY = 5;
export const PROJECT_WORKLOAD_CAPACITY_MIN = 1;
export const PROJECT_WORKLOAD_CAPACITY_MAX = 50;
export const PROJECT_ROLE_CAPACITY_MIN = 1;
export const PROJECT_ROLE_CAPACITY_MAX = 50;
/** 可配置容量的项目角色（与 actors.mjs 的 PROJECT_ROLES 保持一致）。 */
const ROLE_CAPACITY_ROLES = new Set([
  'owner', 'contributor', 'reviewer', 'direction', 'publisher', 'observer',
]);
/** 评审 SLA 允许区间（小时，含端点）。 */
export const PROJECT_SLA_MIN_HOURS = 1;
export const PROJECT_SLA_MAX_HOURS = 720;
/** PATCH 项目时可直接写入的文本字段（snake_case）。 */
const PROJECT_PATCH_TEXT_FIELDS = ['purpose', 'scope_summary', 'policy_ref'];

/** 可见性归一：缺省 public；非法值报 400（不静默落回默认，避免误以为已公开）。 */
function normalizeVisibility(raw) {
  const value = raw ?? 'public';
  if (!PROJECT_VISIBILITIES.includes(value)) {
    throw codedError(
      'PROJECT_VISIBILITY_INVALID',
      `非法的项目可见性：${String(raw)}（只能是 ${PROJECT_VISIBILITIES.join(' / ')}）`,
      400,
    );
  }
  return value;
}

/** 归属归一：缺省 personal（个人项目）。 */
function normalizeOwnerKind(raw) {
  const value = raw ?? 'personal';
  if (!PROJECT_OWNER_KINDS.includes(value)) {
    throw codedError(
      'PROJECT_OWNER_KIND_INVALID',
      `非法的项目归属：${String(raw)}（只能是 ${PROJECT_OWNER_KINDS.join(' / ')}）`,
      400,
    );
  }
  return value;
}

/** 状态归一：缺省 active。 */
function normalizeProjectStatus(raw) {
  const value = raw ?? 'active';
  if (!PROJECT_STATUSES.includes(value)) {
    throw codedError(
      'PROJECT_STATUS_INVALID',
      `非法的项目状态：${String(raw)}（只能是 ${PROJECT_STATUSES.join(' / ')}）`,
      400,
    );
  }
  return value;
}

/** patch 是否显式给出某字段（含 null / 空串）。 */
function hasField(source, ...keys) {
  return keys.some((key) => Object.prototype.hasOwnProperty.call(source ?? {}, key));
}

/**
 * 归一 review_sla_hours：null → null（恢复默认 24）；否则必须是 1–720 的整数。
 * 接受数字或可解析为整数的字符串，其余（小数、越界、布尔、对象等）抛 PROJECT_SLA_INVALID。
 * 调用方用 pick() 取值，因此空串与缺省一样视为「未给出值」，落回 null（恢复默认）。
 */
function normalizeSlaHours(raw) {
  if (raw === null) return null;
  const value = typeof raw === 'number'
    ? raw
    : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
  if (!Number.isInteger(value)
    || value < PROJECT_SLA_MIN_HOURS
    || value > PROJECT_SLA_MAX_HOURS) {
    throw codedError(
      'PROJECT_SLA_INVALID',
      `非法的评审 SLA：${String(raw)}（需为 ${PROJECT_SLA_MIN_HOURS}–${PROJECT_SLA_MAX_HOURS} 的整数，或 null 恢复默认 ${PROJECT_DEFAULT_SLA_HOURS}）`,
      400,
    );
  }
  return value;
}

/** 指派 SLA 与评审 SLA 同区间，但独立配置。 */
function normalizeAssignmentSlaHours(raw) {
  if (raw === null) return null;
  const value = typeof raw === 'number'
    ? raw
    : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
  if (!Number.isInteger(value)
    || value < PROJECT_SLA_MIN_HOURS
    || value > PROJECT_SLA_MAX_HOURS) {
    throw codedError(
      'PROJECT_ASSIGNMENT_SLA_INVALID',
      `非法的指派 SLA：${String(raw)}（需为 ${PROJECT_SLA_MIN_HOURS}–${PROJECT_SLA_MAX_HOURS} 的整数，或 null 恢复默认 ${PROJECT_DEFAULT_ASSIGNMENT_SLA_HOURS}）`,
      400,
    );
  }
  return value;
}

/** 工作负载容量：1–50 整数；null 恢复默认 5。 */
function normalizeWorkloadCapacity(raw) {
  if (raw === null) return null;
  const value = typeof raw === 'number'
    ? raw
    : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
  if (!Number.isInteger(value)
    || value < PROJECT_WORKLOAD_CAPACITY_MIN
    || value > PROJECT_WORKLOAD_CAPACITY_MAX) {
    throw codedError(
      'PROJECT_CAPACITY_INVALID',
      `非法的工作负载容量：${String(raw)}（需为 ${PROJECT_WORKLOAD_CAPACITY_MIN}–${PROJECT_WORKLOAD_CAPACITY_MAX} 的整数，或 null 恢复默认 ${PROJECT_DEFAULT_WORKLOAD_CAPACITY}）`,
      400,
    );
  }
  return value;
}

const INSERT_PROJECT = `INSERT INTO projects (
  project_id, name, purpose, scope_summary, status, policy_ref, review_sla_hours, assignment_sla_hours,
  workload_capacity, project_kind, visibility, owner_kind, created_at, created_by
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/**
 * 新建项目。project_id 缺省自动生成 `prj_` 前缀 ID。
 * @returns {object} 完整行
 */
export function createProject(db, input = {}) {
  const projectId = pick(input, 'project_id', 'projectId') ?? newId('prj');
  const name = required(input, 'name');
  const status = normalizeProjectStatus(pick(input, 'status'));
  const visibility = normalizeVisibility(pick(input, 'visibility'));
  const ownerKind = normalizeOwnerKind(pick(input, 'owner_kind', 'ownerKind'));
  const projectKind = pick(input, 'project_kind', 'projectKind') ?? 'normal';

  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  const createdBy = pick(input, 'created_by', 'createdBy');
  const slaHours = hasField(input, 'review_sla_hours', 'reviewSlaHours')
    ? normalizeSlaHours(pick(input, 'review_sla_hours', 'reviewSlaHours') ?? null)
    : null;
  const assignmentSlaHours = hasField(input, 'assignment_sla_hours', 'assignmentSlaHours')
    ? normalizeAssignmentSlaHours(pick(input, 'assignment_sla_hours', 'assignmentSlaHours') ?? null)
    : null;
  const workloadCapacity = hasField(input, 'workload_capacity', 'workloadCapacity')
    ? normalizeWorkloadCapacity(pick(input, 'workload_capacity', 'workloadCapacity') ?? null)
    : null;

  db.prepare(INSERT_PROJECT).run(
    projectId,
    name,
    pick(input, 'purpose'),
    pick(input, 'scope_summary', 'scopeSummary'),
    status,
    pick(input, 'policy_ref', 'policyRef'),
    slaHours,
    assignmentSlaHours,
    workloadCapacity,
    projectKind,
    visibility,
    ownerKind,
    now,
    createdBy,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'project',
    object_id: projectId,
    event_type: 'project.created',
    actor: createdBy,
    occurred_at: now,
    reason: pick(input, 'purpose'),
  });

  // 创建者自动成为项目 owner：否则「非成员只能看」的规则会让创建者自己也无法参与。
  // 项目 ID 是新生成的，成员关系必然为空，因此直接插入，不再先查「是否已存在」。
  // created_by 必须是真实 actor_id 才写成员关系；legacy 字符串身份跳过。
  const ownerActorId = pick(input, 'owner_actor_id', 'ownerActorId')
    ?? (typeof createdBy === 'string' && createdBy.startsWith('act_') ? createdBy : null);
  if (ownerActorId) {
    db.prepare(`INSERT INTO project_members (project_id, actor_id, roles, added_at)
      VALUES (?, ?, ?, ?)`).run(
      projectId, ownerActorId, encodeJson(['owner']), now,
    );
    appendEvent(db, {
      project_id: projectId,
      object_type: 'project_member',
      object_id: ownerActorId,
      event_type: 'project_member.added',
      actor: ownerActorId,
      occurred_at: now,
      reason: '创建项目时自动加入为负责人',
    });
  }

  return getProject(db, projectId);
}

/** 按 ID 查询项目；不存在返回 null。 */
export function getProject(db, projectId) {
  return db.prepare('SELECT * FROM projects WHERE project_id = ?').get(projectId) ?? null;
}

/**
 * 列出项目，可按 status / visibility / owner_kind 过滤，按创建时间升序。
 * 系统项目默认不展示；可见性过滤在 SQL 里一次完成（不读中间结果，避免方言差异）。
 *
 * 可见性规则：公开项目所有人可见；不公开项目只有成员（含创建者）可见。
 * 未带 viewer 的匿名请求只能看到公开项目。
 *
 * 成员身份标注（is_member / is_owner）由 HTTP 层按当前主体补，db 层只出数据行。
 */
export function listProjects(db, query = {}) {
  const status = pick(query, 'status');
  const visibility = pick(query, 'visibility');
  const ownerKind = pick(query, 'owner_kind', 'ownerKind');
  const viewerActorId = pick(query, 'viewer_actor_id', 'viewerActorId');
  // 系统项目（平台资产归属，见 platform-project.mjs）默认不展示；
  // 显式 include_system=true 时才带上。
  const rawInclude = pick(query, 'include_system', 'includeSystem');
  const includeSystem = rawInclude === true || rawInclude === 'true';
  const conditions = [];
  const params = [];
  if (status) { conditions.push('status = ?'); params.push(status); }
  if (visibility) { conditions.push('visibility = ?'); params.push(visibility); }
  if (ownerKind) { conditions.push('owner_kind = ?'); params.push(ownerKind); }
  if (!includeSystem) conditions.push("COALESCE(project_kind, 'normal') = 'normal'");
  if (viewerActorId) {
    conditions.push(`(COALESCE(visibility, 'public') = 'public'
      OR project_id IN (SELECT project_id FROM project_members WHERE actor_id = ?))`);
    params.push(viewerActorId);
  } else {
    conditions.push("COALESCE(visibility, 'public') = 'public'");
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return db
    .prepare(`SELECT * FROM projects ${where} ORDER BY created_at ASC, project_id ASC`)
    .all(...params);
}

/**
 * 某主体在若干项目上的成员角色，返回 Map<project_id, roles[]>。
 * 供 HTTP 层给项目列表补 is_member / is_owner 用。
 */
export function memberRolesByProject(db, actorId, projectIds = []) {
  if (!actorId || projectIds.length === 0) return new Map();
  const placeholders = projectIds.map(() => '?').join(', ');
  const rows = db.prepare(
    `SELECT project_id, roles FROM project_members
      WHERE actor_id = ? AND project_id IN (${placeholders})`,
  ).all(actorId, ...projectIds);
  return new Map(rows.map((row) => [row.project_id, decodeJson(row.roles, [])]));
}

/** 校验项目存在；不存在抛错。 */
export function assertProjectExists(db, projectId) {
  if (!getProject(db, projectId)) throw new Error(`项目不存在：${projectId}`);
}

/**
 * 更新项目（P3 §3）：评审 SLA（`review_sla_hours`，整数 1–720，null 恢复默认 24）
 * 与可选文本字段（`name` / `purpose` / `scope_summary` / `policy_ref`）。
 * 每次实际变更写一条 `project.updated` 事件，reason 列出变更字段；无变更时不写事件。
 * @returns {object} 完整项目行
 */
export function updateProject(db, projectId, patch = {}) {
  const existing = getProject(db, projectId);
  if (!existing) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }

  const sets = [];
  const params = [];
  const changes = [];

  if (hasField(patch, 'review_sla_hours', 'reviewSlaHours')) {
    const slaHours = normalizeSlaHours(
      pick(patch, 'review_sla_hours', 'reviewSlaHours') ?? null,
    );
    sets.push('review_sla_hours = ?');
    params.push(slaHours);
    changes.push(slaHours === null
      ? `review_sla_hours=null（恢复默认 ${PROJECT_DEFAULT_SLA_HOURS}h）`
      : `review_sla_hours=${slaHours}`);
  }
  if (hasField(patch, 'assignment_sla_hours', 'assignmentSlaHours')) {
    const assignmentSlaHours = normalizeAssignmentSlaHours(
      pick(patch, 'assignment_sla_hours', 'assignmentSlaHours') ?? null,
    );
    sets.push('assignment_sla_hours = ?');
    params.push(assignmentSlaHours);
    changes.push(assignmentSlaHours === null
      ? `assignment_sla_hours=null（恢复默认 ${PROJECT_DEFAULT_ASSIGNMENT_SLA_HOURS}h）`
      : `assignment_sla_hours=${assignmentSlaHours}`);
  }
  if (hasField(patch, 'workload_capacity', 'workloadCapacity')) {
    const workloadCapacity = normalizeWorkloadCapacity(
      pick(patch, 'workload_capacity', 'workloadCapacity') ?? null,
    );
    sets.push('workload_capacity = ?');
    params.push(workloadCapacity);
    changes.push(workloadCapacity === null
      ? `workload_capacity=null（恢复默认 ${PROJECT_DEFAULT_WORKLOAD_CAPACITY}）`
      : `workload_capacity=${workloadCapacity}`);
  }

  if (hasField(patch, 'status')) {
    const status = normalizeProjectStatus(pick(patch, 'status'));
    sets.push('status = ?');
    params.push(status);
    changes.push(`status=${status}`);
  }
  if (hasField(patch, 'visibility')) {
    const visibility = normalizeVisibility(pick(patch, 'visibility'));
    sets.push('visibility = ?');
    params.push(visibility);
    changes.push(`visibility=${visibility}`);
  }
  if (hasField(patch, 'owner_kind', 'ownerKind')) {
    const ownerKind = normalizeOwnerKind(pick(patch, 'owner_kind', 'ownerKind'));
    sets.push('owner_kind = ?');
    params.push(ownerKind);
    changes.push(`owner_kind=${ownerKind}`);
  }

  const name = pick(patch, 'name');
  if (name !== undefined) {
    sets.push('name = ?');
    params.push(name);
    changes.push(`name=${name}`);
  }

  for (const field of PROJECT_PATCH_TEXT_FIELDS) {
    if (!hasField(patch, field, camel(field))) continue;
    const value = pick(patch, field, camel(field)) ?? null;
    sets.push(`${field} = ?`);
    params.push(value === '' ? null : value);
    changes.push(`${field}=${value === null || value === '' ? 'null' : value}`);
  }

  if (sets.length === 0) return existing;

  const at = nowIso();
  db.prepare(`UPDATE projects SET ${sets.join(', ')} WHERE project_id = ?`)
    .run(...params, projectId);

  appendEvent(db, {
    project_id: projectId,
    object_type: 'project',
    object_id: projectId,
    event_type: 'project.updated',
    actor: pick(patch, 'actor') ?? 'system',
    occurred_at: at,
    reason: `更新项目字段：${changes.join('；')}`,
    refs: [],
  });

  return getProject(db, projectId);
}

/** 读项目角色容量；只返回已配置的角色。 */
export function getRoleCapacities(db, projectId) {
  const rows = db.prepare(`SELECT role, capacity FROM project_role_capacities
    WHERE project_id = ? ORDER BY role`).all(projectId);
  return Object.fromEntries(rows.map((row) => [row.role, Number(row.capacity)]));
}

/**
 * 写项目角色容量（P10）。null 删除该角色配置；未出现的角色保持不变。
 * @returns {object} 更新后的角色容量映射
 */
export function updateRoleCapacities(db, projectId, capacities = {}, actor = 'system') {
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
  if (capacities === null || typeof capacities !== 'object' || Array.isArray(capacities)) {
    throw codedError('ROLE_CAPACITY_INVALID', 'role_capacities 必须是对象', 400);
  }

  const now = nowIso();
  const changes = [];
  for (const [role, raw] of Object.entries(capacities)) {
    if (!ROLE_CAPACITY_ROLES.has(role)) {
      throw codedError('ROLE_CAPACITY_ROLE_INVALID', `非法的项目角色：${role}`, 400);
    }
    if (raw === null) {
      db.prepare('DELETE FROM project_role_capacities WHERE project_id = ? AND role = ?')
        .run(projectId, role);
      changes.push(`${role}=null`);
      continue;
    }
    const value = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isInteger(value)
      || value < PROJECT_ROLE_CAPACITY_MIN
      || value > PROJECT_ROLE_CAPACITY_MAX) {
      throw codedError(
        'ROLE_CAPACITY_INVALID',
        `非法的角色容量：${String(raw)}（需为 ${PROJECT_ROLE_CAPACITY_MIN}–${PROJECT_ROLE_CAPACITY_MAX} 的整数，或 null 删除）`,
        400,
      );
    }
    db.prepare(`INSERT INTO project_role_capacities (project_id, role, capacity, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (project_id, role) DO UPDATE SET
        capacity = excluded.capacity, updated_at = excluded.updated_at`)
      .run(projectId, role, value, now);
    changes.push(`${role}=${value}`);
  }

  if (changes.length > 0) {
    appendEvent(db, {
      project_id: projectId,
      object_type: 'project',
      object_id: projectId,
      event_type: 'project.updated',
      actor,
      occurred_at: now,
      reason: `更新角色容量：${changes.join('；')}`,
      refs: [],
    });
  }

  return getRoleCapacities(db, projectId);
}

/** 删除前必须为空的核心业务表：有内容时拒绝物理删除。 */
export const PROJECT_DELETE_BLOCKING_TABLES = ['requirements', 'tasks', 'trunk_items'];

/**
 * 删除项目时按 project_id 一并清理的从属表。
 * 只列结构性与记录性数据，不含被 PROJECT_DELETE_BLOCKING_TABLES 挡住的表
 * （它们在这里「必须已为空」，仍要删是因为 CHECK 后可能有残留空行）。
 */
export const PROJECT_DELETE_CHILD_TABLES = [
  'trunk_items', 'requirements', 'tasks', 'trunk_changes', 'events', 'ai_suggestions',
  'convention_packs', 'workflow_templates', 'definition_events', 'artifacts',
  'project_memory_policy', 'delegations', 'project_members', 'project_role_capacities',
  'materials', 'notifications', 'project_repositories', 'project_data_sources',
  'project_data_endpoints', 'external_facts', 'diagrams', 'questions', 'feedback_items',
  'project_initiations', 'releases', 'incidents', 'documents', 'data_assets', 'environments',
  'features', 'project_glossary', 'project_models', 'automation_tasks', 'ai_behaviors',
  'experiences', 'decision_memories', 'domain_knowledge', 'task_intents',
];

/**
 * 级联删除：先删「不挂 project_id、靠别的记录间接属于本项目」的表。
 * 顺序自底向上（submission → task → requirement），每条语句只带一个 projectId 参数。
 * 按 project_id 直达的表在 PROJECT_DELETE_CHILD_TABLES 里统一删。
 */
export const PROJECT_CASCADE_SQL = [
  // submission 这一层：reviews / 评论 / 制品都指向它，必须先清。
  `DELETE FROM reviews WHERE submission_id IN (
     SELECT submission_id FROM submissions WHERE task_id IN (
       SELECT task_id FROM tasks WHERE project_id = ?))`,
  `DELETE FROM submission_comments WHERE submission_id IN (
     SELECT submission_id FROM submissions WHERE task_id IN (
       SELECT task_id FROM tasks WHERE project_id = ?))`,
  // artifacts 的列名是 source_task_id / source_submission_id，不是 task_id / submission_id。
  'DELETE FROM artifacts WHERE source_task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)',
  `DELETE FROM artifacts WHERE source_submission_id IN (
     SELECT submission_id FROM submissions WHERE task_id IN (
       SELECT task_id FROM tasks WHERE project_id = ?))`,
  // submissions.claim_id 指回 claims，所以 submissions 要先删，claims 才能删。
  `DELETE FROM submissions WHERE task_id IN (
     SELECT task_id FROM tasks WHERE project_id = ?)`,
  'DELETE FROM claims WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)',
  'DELETE FROM task_fact_links WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)',
  // requirement 这一层：评估 / 决定 / 判断点
  `DELETE FROM assessments WHERE requirement_id IN (
     SELECT requirement_id FROM requirements WHERE project_id = ?)`,
  `DELETE FROM decisions WHERE requirement_id IN (
     SELECT requirement_id FROM requirements WHERE project_id = ?)`,
  `DELETE FROM judgment_points WHERE requirement_id IN (
     SELECT requirement_id FROM requirements WHERE project_id = ?)`,
];

/**
 * 删除前统计项目里还剩什么：既用于 409 的提示，也用于前端「连带删除」时列清代价。
 * decisions / assessments 挂在 requirement 上，没有 project_id，用子查询数。
 */
export const PROJECT_DELETE_COUNTS = [
  ['requirements', 'SELECT COUNT(*) AS n FROM requirements WHERE project_id = ?'],
  ['tasks', 'SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?'],
  ['trunk_items', 'SELECT COUNT(*) AS n FROM trunk_items WHERE project_id = ?'],
  ['decisions', `SELECT COUNT(*) AS n FROM decisions WHERE requirement_id IN (
    SELECT requirement_id FROM requirements WHERE project_id = ?)`],
  ['assessments', `SELECT COUNT(*) AS n FROM assessments WHERE requirement_id IN (
    SELECT requirement_id FROM requirements WHERE project_id = ?)`],
];

/** 数出项目里的各类记录数；表为空时值为 0。 */
export function countProjectRecords(db, projectId) {
  const counts = {};
  for (const [key, sql] of PROJECT_DELETE_COUNTS) {
    const row = db.prepare(sql).get(projectId);
    counts[key] = Number(row?.n ?? 0);
  }
  return counts;
}

/**
 * 删除项目（物理删除）。
 *
 * 默认只删「刚建好还没用起来」的项目：有需求 / 任务 / 主干条目时返回 409
 * PROJECT_NOT_EMPTY，并在 details 里带上各类记录的条数，让调用方知道删掉要付出什么。
 *
 * `options.force = true` 时连带清掉这些记录（含它们的评估、决定、评审与提交评论）——
 * 历史会被真正抹掉且不可恢复，所以只允许调用方在**明确二次确认**后使用；
 * 项目「废弃」（status=archived）才是可逆的默认选择。
 *
 * @returns {{project_id: string, deleted: true, removed: string[], forced: boolean,
 *   counts: Record<string, number>}}
 */
export function deleteProject(db, projectId, actor = 'system', options = {}) {
  const existing = getProject(db, projectId);
  if (!existing) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }

  const counts = countProjectRecords(db, projectId);
  const blocking = PROJECT_DELETE_BLOCKING_TABLES.filter((table) => counts[table] > 0);
  const force = options.force === true;
  if (blocking.length > 0 && !force) {
    const error = codedError(
      'PROJECT_NOT_EMPTY',
      `项目 ${projectId} 还有内容（${blocking.join('、')}），不能直接删除；先「废弃」项目，或确认连带删除`,
      409,
    );
    error.details = { blocking, counts };
    throw error;
  }

  const removed = [];
  db.transaction(() => {
    const run = (sql, ...params) => {
      const result = db.prepare(sql).run(...params);
      if (result?.changes) {
        const table = /^DELETE FROM (\w+)/i.exec(sql)?.[1] ?? 'table';
        removed.push(`${table}:${result.changes}`);
      }
    };
    if (force) {
      for (const sql of PROJECT_CASCADE_SQL) run(sql, projectId);
    }
    for (const table of PROJECT_DELETE_CHILD_TABLES) {
      run(`DELETE FROM ${table} WHERE project_id = ?`, projectId);
    }
    db.prepare('DELETE FROM projects WHERE project_id = ?').run(projectId);
  });

  return { project_id: projectId, deleted: true, removed, forced: force, counts, actor };
}
