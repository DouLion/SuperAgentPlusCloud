// Center Today 聚合（P0 §3.1 / P0-spec §4.1）。
//
// 契约要点：
// - project_id / actor_id 必填：缺失 400 TODAY_PROJECT_REQUIRED / TODAY_ACTOR_REQUIRED；
// - 项目不存在 404 PROJECT_NOT_FOUND；actor 不存在 404 ACTOR_NOT_FOUND；actor 非 active 403 ACTOR_INACTIVE；
// - P0 只做单项目；P2 §4 起支持 project_id=all：聚合所有 active 项目，附 scope/projects[] 摘要；
// - 每段返回 { total, limit, offset, has_more, items }，counts 与 items.total 同源；
// - limit 默认 5、最大 20；offset 默认 0；
// - 元素 meta 统一 { label, value }[]；href 是前端路由（不含 /sap-cloud/api）；
// - 每段独立 try/catch：失败段返回 { error }，HTTP 仍 200；
// - 只读 Center 表，不调用 MPAC / EntireContext；依赖解析一次性批量取回，避免 N+1。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getActor } from './actors.mjs';
import { SATISFIED_STATUSES } from './dependencies.mjs';
import { codedError, decodeJson, pick } from './json.mjs';
import { getProject, listProjects } from './projects.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// 记忆分层注册表与本模块同目录（见 memory.mjs 的说明）。
const DEFAULT_REGISTRY_PATH = path.join(HERE, 'memory-layers.json');

export const TODAY_DEFAULT_LIMIT = 5;
export const TODAY_MAX_LIMIT = 20;
export const TODAY_MAX_OFFSET = 1000;
/** 决定超过该天数未复核视为「陈旧」（P0-spec Q13 推荐 90 天）。 */
export const STALE_DECISION_DAYS = 90;
/** 与 observability/metrics.mjs 的在线窗口一致：最近使用 15 分钟内视为 online。 */
export const ONLINE_WINDOW_MS = 15 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
const REQUIREMENT_PENDING = "status IN ('submitted', 'needs_info')";
const TASK_REWORK = "status = 'rework'";
const CHANGE_OPEN = "status = 'proposed'";

const REQUIREMENT_KIND_LABELS = {
  issue: '问题',
  improvement: '改进',
  change: '变更',
  bug: '缺陷',
  optimization: '优化',
  feature: '新功能',
  direction: '方向性提案',
  constraint: '约束变更',
  other: '其他',
};

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function truncate(text, max = 80) {
  const value = text === undefined || text === null
    ? ''
    : String(text).replace(/\s+/g, ' ').trim();
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

function projectHref(projectId, tail) {
  return `/sap-cloud/project/${projectId}${tail}`;
}

/** 事件对象 → 前端深链；未知类型回落到项目时间线。 */
function objectHref(projectId, objectType, objectId) {
  switch (objectType) {
    case 'requirement':
      return projectHref(projectId, `/requirements/${objectId}`);
    case 'task':
      return projectHref(projectId, `/tasks/${objectId}`);
    case 'submission':
    case 'review':
      return projectHref(projectId, '/tasks');
    case 'trunk_item':
      return projectHref(projectId, '/trunk');
    case 'trunk_change':
    case 'impact_item':
      return projectHref(projectId, '/changes');
    case 'artifact':
      return projectHref(projectId, '/contracts');
    default:
      return projectHref(projectId, '/timeline');
  }
}

function normalizeLimit(value) {
  const raw = value === undefined || value === null || value === ''
    ? TODAY_DEFAULT_LIMIT
    : Number(value);
  if (!Number.isFinite(raw)) return TODAY_DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(raw), 1), TODAY_MAX_LIMIT);
}

function normalizeOffset(value) {
  const raw = value === undefined || value === null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(raw)) return 0;
  return Math.min(Math.max(Math.trunc(raw), 0), TODAY_MAX_OFFSET);
}

function page(items, total, limit, offset) {
  return {
    total,
    limit,
    offset,
    has_more: offset + items.length < total,
    items,
  };
}

function emptyPage(limit, offset) {
  return page([], 0, limit, offset);
}

function countWhere(db, table, where, params) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get(...params);
  return Number(row?.n ?? 0);
}

function countSql(db, sql, params) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM (${sql})`).get(...params);
  return Number(row?.n ?? 0);
}

/**
 * 影响项 + 所属项目：主干变更取 change.project_id，契约制品取 artifact.project_id。
 * 两种来源共用 impact_items，P0 都算「待检查影响」。
 */
const IMPACT_SCOPE_SQL = `SELECT i.impact_item_id, i.source_type, i.source_id, i.change_id,
        i.target_type, i.target_id, i.assessment_status, i.resolution, i.owner_id, i.created_at,
        COALESCE(tc.project_id, ar.project_id) AS scope_project_id
   FROM impact_items i
   LEFT JOIN trunk_changes tc
          ON i.source_type = 'trunk_change' AND tc.change_id = i.source_id
   LEFT JOIN artifacts ar
          ON i.source_type = 'artifact' AND ar.artifact_id = i.source_id`;

/** P2 §4：project_id=all 表示聚合所有 active 项目。 */
export const TODAY_ALL_PROJECTS = 'all';
/** P2 §4 F25：projects[] 返回上限，超出置 projects_truncated。 */
export const TODAY_MAX_PROJECTS = 100;
/** 无归属项目的显示名（F22：scope_project_id 为 NULL 时归入未归属）。 */
export const UNASSIGNED_PROJECT_NAME = '[未归属]';

/**
 * 解析项目范围：单项目或全部 active 项目。
 * 项目列表一次取回，同时承担存在性校验、project_name 与 projects[] 摘要，避免 N+1。
 */
function buildProjectScope(db, projectId) {
  const isAll = projectId === TODAY_ALL_PROJECTS;
  const projects = isAll
    ? listProjects(db, { status: 'active' })
    : [getProject(db, projectId) ?? null];
  if (!isAll && projects[0] === null) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
  return {
    scope: isAll ? 'all' : 'project',
    projectId: isAll ? null : projects[0].project_id,
    projectIds: projects.map((row) => row.project_id),
    names: new Map(projects.map((row) => [row.project_id, row.name])),
    projects,
  };
}

/** 项目过滤子句；projectIds 为空时恒假，避免依赖方言对 `IN ()` 的处理。 */
function scopeFilter(scope, column = 'project_id') {
  if (scope.projectIds.length === 0) {
    return { clause: '1 = 0', params: [] };
  }
  const placeholders = scope.projectIds.map(() => '?').join(', ');
  return { clause: `${column} IN (${placeholders})`, params: [...scope.projectIds] };
}

function projectName(scope, projectId) {
  if (projectId === null || projectId === undefined) return UNASSIGNED_PROJECT_NAME;
  return scope.names.get(projectId) ?? null;
}

/** 单项目直接按项目归集；all 用调用方给出的分组结果。 */
function byProject(scope, grouped, total) {
  if (scope.scope !== 'all') return { [scope.projectId]: total };
  return Object.fromEntries(grouped);
}

/** 分组计数查询 → Map(project_id -> n)。 */
function groupCount(db, sql, params) {
  const map = new Map();
  for (const row of db.prepare(sql).all(...params)) {
    const key = row.project_id ?? null;
    map.set(key, (map.get(key) ?? 0) + Number(row.n ?? 0));
  }
  return map;
}

function addGrouped(target, source) {
  for (const [projectId, count] of source) {
    target.set(projectId, (target.get(projectId) ?? 0) + count);
  }
}

function countOf(section, projectId) {
  return Number(section?.by_project?.[projectId] ?? 0);
}

function countPendingImpacts(db, scope) {
  const filter = scopeFilter(scope, 'scope_project_id');
  return countSql(
    db,
    // 必须再包一层：scope_project_id 是 IMPACT_SCOPE_SQL 的 SELECT 别名，
    // 在定义它的同一层 WHERE 里引用不合法（PostgreSQL 报 column does not exist，
    // SQLite 恰好允许，所以测试没暴露出来）。
    `SELECT * FROM (${IMPACT_SCOPE_SQL}) WHERE assessment_status = 'to_check' AND ${filter.clause}`,
    filter.params,
  );
}

function listPendingImpacts(db, scope, limit, offset) {
  const filter = scopeFilter(scope, 'scope_project_id');
  return db.prepare(
    `SELECT * FROM (${IMPACT_SCOPE_SQL})
      WHERE assessment_status = 'to_check' AND ${filter.clause}
      ORDER BY created_at DESC, impact_item_id DESC
      LIMIT ? OFFSET ?`,
  ).all(...filter.params, limit, offset);
}

/** 待检查影响按项目分组（仅 all 范围需要，单项目由 byProject 直接归集）。 */
function groupPendingImpacts(db, scope) {
  if (scope.scope !== 'all') return new Map();
  return groupCount(
    db,
    `SELECT scope_project_id AS project_id, COUNT(*) AS n
       FROM (${IMPACT_SCOPE_SQL})
      WHERE assessment_status = 'to_check'
      GROUP BY scope_project_id`,
    [],
  );
}

/** 按 updated_at 倒序；缺失时间排最后，保证结果稳定。 */
function sortByUpdated(items) {
  return [...items].sort((left, right) => {
    const a = left.updated_at ? Date.parse(left.updated_at) : Number.NaN;
    const b = right.updated_at ? Date.parse(right.updated_at) : Number.NaN;
    if (Number.isNaN(a) && Number.isNaN(b)) return String(left.id).localeCompare(String(right.id));
    if (Number.isNaN(a)) return 1;
    if (Number.isNaN(b)) return -1;
    if (b !== a) return b - a;
    return String(left.id).localeCompare(String(right.id));
  });
}

/** 读取记忆分层注册表；缺失或损坏时回落到默认值，不阻断 Today。 */
export function readMemoryRegistry(registryPath = process.env.SAP_MEMORY_REGISTRY ?? DEFAULT_REGISTRY_PATH) {
  try {
    const raw = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    const layers = Array.isArray(raw.layers) ? raw.layers : [];
    return {
      registry_profile: raw.profile ?? 'default',
      layer_count: layers.length > 0 ? layers.length : 7,
    };
  } catch {
    return { registry_profile: 'default', layer_count: 7 };
  }
}

/**
 * 记忆健康摘要。
 * Center 不直连 EntireContext，用权威记录做代理指标：
 * - stale_decisions：决定确认超过 STALE_DECISION_DAYS 天未复核；
 * - missing_rationale：active 主干条目 rationale 为空 + 决定缺少理由的数量；
 * - memory_health：上述问题项之和，与 counts.memory_health 同源。
 */
function memoryHealth(db, { scope, now, registryPath }) {
  const { registry_profile, layer_count } = readMemoryRegistry(registryPath);
  const cutoff = now - STALE_DECISION_DAYS * DAY_MS;

  const decisionFilter = scopeFilter(scope, 'r.project_id');
  const decisions = db.prepare(
    `SELECT d.reason, d.confirmed_at, d.created_at, r.project_id
       FROM decisions d
       JOIN requirements r ON r.requirement_id = d.requirement_id
      WHERE ${decisionFilter.clause}`,
  ).all(...decisionFilter.params);

  let stale = 0;
  let missingDecisionReason = 0;
  const decisionStats = new Map();
  for (const row of decisions) {
    const entry = decisionStats.get(row.project_id) ?? { stale: 0, missing: 0 };
    if (String(row.reason ?? '').trim() === '') {
      missingDecisionReason += 1;
      entry.missing += 1;
    }
    const at = Date.parse(row.confirmed_at ?? row.created_at ?? '');
    if (Number.isNaN(at) || at < cutoff) {
      stale += 1;
      entry.stale += 1;
    }
    decisionStats.set(row.project_id, entry);
  }

  const trunkFilter = scopeFilter(scope);
  const trunkRows = db.prepare(
    `SELECT project_id,
            COUNT(*) AS total,
            SUM(CASE WHEN rationale IS NULL OR TRIM(rationale) = '' THEN 1 ELSE 0 END) AS missing
       FROM trunk_items
      WHERE status = 'active' AND ${trunkFilter.clause}
      GROUP BY project_id`,
  ).all(...trunkFilter.params);
  let activeTrunk = 0;
  let missingTrunkRationale = 0;
  const trunkStats = new Map();
  for (const row of trunkRows) {
    const total = Number(row.total ?? 0);
    const missing = Number(row.missing ?? 0);
    activeTrunk += total;
    missingTrunkRationale += missing;
    trunkStats.set(row.project_id, { total, missing });
  }
  const missingRationale = missingTrunkRationale + missingDecisionReason;
  const missingRatio = activeTrunk > 0
    ? Number((missingTrunkRationale / activeTrunk).toFixed(4))
    : 0;

  // F23：按项目聚合记忆健康，all 模式覆盖全部 active 项目，单项目即该项目。
  const projects = scope.projectIds.map((projectId) => {
    const decision = decisionStats.get(projectId);
    const trunk = trunkStats.get(projectId);
    const staleDecisions = decision?.stale ?? 0;
    const missingRationale = (decision?.missing ?? 0) + (trunk?.missing ?? 0);
    return {
      project_id: projectId,
      name: projectName(scope, projectId),
      stale_decisions: staleDecisions,
      missing_rationale: missingRationale,
      memory_health: staleDecisions + missingRationale,
    };
  });

  return {
    registry_profile,
    layer_count,
    stale_decisions: stale,
    missing_rationale: missingRationale,
    missing_rationale_ratio: missingRatio,
    total_decisions: decisions.length,
    active_trunk_items: activeTrunk,
    memory_health: stale + missingRationale,
    definitions: {
      stale_decisions: `超过 ${STALE_DECISION_DAYS} 天未复核且无 outcome 的决定`,
      missing_rationale: 'active 主干条目 rationale 为空的数量 + 决定缺少理由的数量',
      memory_health: 'stale_decisions + missing_rationale，记忆健康问题项数',
    },
    projects,
    href: scope.scope === 'all'
      ? '/sap-cloud/today'
      : projectHref(scope.projectId, '/trunk?quality=gap'),
  };
}

/** 需要我处理：待评估/待决定需求、待评审任务、待检查影响、开放变更。 */
function buildNeedsYou(db, { scope, actorId, limit, offset }) {
  const window = offset + limit;
  const filter = scopeFilter(scope);
  const items = [];
  const grouped = new Map();
  let total = 0;

  // 仅 all 范围需要分组计数；单项目直接按项目归集，省掉多余查询。
  const addCount = (build) => {
    if (scope.scope !== 'all') return;
    addGrouped(grouped, build());
  };

  total += countWhere(db, 'requirements', `${REQUIREMENT_PENDING} AND ${filter.clause}`, filter.params);
  addCount(() => groupCount(
    db,
    `SELECT project_id, COUNT(*) AS n FROM requirements
      WHERE ${REQUIREMENT_PENDING} AND ${filter.clause}
      GROUP BY project_id`,
    filter.params,
  ));
  const requirements = db.prepare(
    `SELECT requirement_id, project_id, raw_text, kind, status, author, created_at
       FROM requirements
      WHERE ${REQUIREMENT_PENDING} AND ${filter.clause}
      ORDER BY created_at DESC, requirement_id DESC
      LIMIT ?`,
  ).all(...filter.params, window);

  total += countWhere(db, 'tasks', `status = 'submitted' AND ${filter.clause}`, filter.params);
  addCount(() => groupCount(
    db,
    `SELECT project_id, COUNT(*) AS n FROM tasks
      WHERE status = 'submitted' AND ${filter.clause}
      GROUP BY project_id`,
    filter.params,
  ));
  const reviewTasks = db.prepare(
    `SELECT task_id, project_id, purpose, status, requirement_id, created_by, created_at
       FROM tasks
      WHERE status = 'submitted' AND ${filter.clause}
      ORDER BY created_at DESC, task_id DESC
      LIMIT ?`,
  ).all(...filter.params, window);

  // 待评审任务的认领人：一次批量查询，避免逐任务查认领。
  const claimOwners = new Map();
  if (reviewTasks.length > 0) {
    const ids = reviewTasks.map((row) => row.task_id);
    const placeholders = ids.map(() => '?').join(', ');
    const rows = db.prepare(
      `SELECT task_id, COALESCE(actor_id, worker_id) AS actor
         FROM claims
        WHERE status = 'active' AND task_id IN (${placeholders})`,
    ).all(...ids);
    for (const row of rows) claimOwners.set(row.task_id, row.actor);
  }

  total += countPendingImpacts(db, scope);
  addCount(() => groupPendingImpacts(db, scope));
  const impacts = listPendingImpacts(db, scope, window, 0);

  total += countWhere(db, 'trunk_changes', `${CHANGE_OPEN} AND ${filter.clause}`, filter.params);
  addCount(() => groupCount(
    db,
    `SELECT project_id, COUNT(*) AS n FROM trunk_changes
      WHERE ${CHANGE_OPEN} AND ${filter.clause}
      GROUP BY project_id`,
    filter.params,
  ));
  const changes = db.prepare(
    `SELECT change_id, project_id, status, reason, trigger_requirement_id, confirmed_by, created_at
       FROM trunk_changes
      WHERE ${CHANGE_OPEN} AND ${filter.clause}
      ORDER BY created_at DESC, change_id DESC
      LIMIT ?`,
  ).all(...filter.params, window);

  for (const row of requirements) {
    items.push({
      kind: 'requirement',
      id: row.requirement_id,
      title: truncate(row.raw_text),
      status: row.status,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '类型', value: REQUIREMENT_KIND_LABELS[row.kind] ?? row.kind },
        { label: '状态', value: row.status === 'needs_info' ? '待决定' : '待评估' },
      ],
      href: objectHref(row.project_id, 'requirement', row.requirement_id),
      updated_at: row.created_at,
      mine: row.author === actorId,
    });
  }

  for (const row of reviewTasks) {
    items.push({
      kind: 'task',
      id: row.task_id,
      title: truncate(row.purpose ?? row.task_id),
      status: row.status,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '状态', value: '待评审' },
        { label: '需求', value: row.requirement_id ?? '—' },
      ],
      href: objectHref(row.project_id, 'task', row.task_id),
      updated_at: row.created_at,
      mine: row.created_by === actorId || claimOwners.get(row.task_id) === actorId,
    });
  }

  for (const row of impacts) {
    items.push({
      kind: 'impact',
      id: row.impact_item_id,
      title: truncate(`影响对象 ${row.target_type}:${row.target_id ?? '未指定'}`),
      status: row.assessment_status,
      project_id: row.scope_project_id,
      project_name: projectName(scope, row.scope_project_id),
      meta: [
        { label: '对象', value: `${row.target_type}:${row.target_id ?? '未指定'}` },
        { label: '来源', value: row.source_type },
      ],
      href: objectHref(row.scope_project_id, 'impact_item', row.source_id),
      updated_at: row.created_at,
      mine: row.owner_id === actorId,
    });
  }

  for (const row of changes) {
    items.push({
      kind: 'change',
      id: row.change_id,
      title: truncate(row.reason ?? `主干变更 ${row.change_id}`),
      status: row.status,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '状态', value: '待确认' },
        { label: '触发需求', value: row.trigger_requirement_id ?? '—' },
      ],
      href: objectHref(row.project_id, 'trunk_change', row.change_id),
      updated_at: row.created_at,
      mine: row.confirmed_by === actorId,
    });
  }

  const sorted = sortByUpdated(items);
  return {
    ...page(sorted.slice(offset, offset + limit), total, limit, offset),
    by_project: byProject(scope, grouped, total),
  };
}

/** 受阻：rework 打回 + 依赖未满足。依赖状态一次性批量解析。 */
function buildBlocked(db, { scope, limit, offset }) {
  const filter = scopeFilter(scope);
  const rework = db.prepare(
    `SELECT task_id, project_id, purpose, status, blocked_by, requirement_id, created_at
       FROM tasks
      WHERE ${TASK_REWORK} AND ${filter.clause}
      ORDER BY created_at DESC, task_id DESC`,
  ).all(...filter.params);

  const candidates = db.prepare(
    `SELECT task_id, project_id, purpose, status, blocked_by, requirement_id, created_at
       FROM tasks
      WHERE blocked_by IS NOT NULL AND blocked_by NOT IN ('[]', '')
        AND status NOT IN ('accepted', 'closed', 'cancelled')
        AND ${filter.clause}
      ORDER BY created_at DESC, task_id DESC`,
  ).all(...filter.params);

  const dependencyIds = [
    ...new Set(candidates.flatMap((row) => decodeJson(row.blocked_by, []))),
  ].filter((id) => typeof id === 'string' && id !== '');
  const dependencyStatus = new Map();
  if (dependencyIds.length > 0) {
    const placeholders = dependencyIds.map(() => '?').join(', ');
    const rows = db.prepare(
      `SELECT task_id, status FROM tasks WHERE task_id IN (${placeholders})`,
    ).all(...dependencyIds);
    for (const row of rows) dependencyStatus.set(row.task_id, row.status);
  }

  const items = [];
  const seen = new Set();

  for (const row of rework) {
    seen.add(row.task_id);
    items.push({
      kind: 'task',
      id: row.task_id,
      title: truncate(row.purpose ?? row.task_id),
      status: row.status,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '受阻原因', value: '被打回（rework）' },
        { label: '依赖未完成', value: '0' },
      ],
      href: objectHref(row.project_id, 'task', row.task_id),
      updated_at: row.created_at,
      reason: 'rework',
      blocked_by_pending: [],
    });
  }

  for (const row of candidates) {
    if (seen.has(row.task_id)) continue;
    const blockedBy = decodeJson(row.blocked_by, []);
    const pending = blockedBy.filter((id) => {
      const status = dependencyStatus.get(id);
      return status === undefined || !SATISFIED_STATUSES.includes(status);
    });
    if (pending.length === 0) continue;
    items.push({
      kind: 'task',
      id: row.task_id,
      title: truncate(row.purpose ?? row.task_id),
      status: row.status,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '受阻原因', value: '依赖未满足' },
        { label: '依赖未完成', value: String(pending.length) },
      ],
      href: objectHref(row.project_id, 'task', row.task_id),
      updated_at: row.created_at,
      reason: 'dependency',
      blocked_by_pending: pending,
    });
  }

  const sorted = sortByUpdated(items);
  const grouped = new Map();
  for (const item of sorted) {
    grouped.set(item.project_id, (grouped.get(item.project_id) ?? 0) + 1);
  }
  return {
    ...page(sorted.slice(offset, offset + limit), sorted.length, limit, offset),
    by_project: byProject(scope, grouped, sorted.length),
  };
}

/** 待检查影响项（独立分区，便于前端单独计数）。 */
function buildImpactsToCheck(db, { scope, limit, offset }) {
  const total = countPendingImpacts(db, scope);
  const rows = listPendingImpacts(db, scope, limit, offset);

  const items = rows.map((row) => ({
    kind: 'impact',
    id: row.impact_item_id,
    title: truncate(`影响对象 ${row.target_type}:${row.target_id ?? '未指定'}`),
    status: row.assessment_status,
    project_id: row.scope_project_id,
    project_name: projectName(scope, row.scope_project_id),
    change_id: row.change_id,
    target_type: row.target_type,
    target_id: row.target_id,
    meta: [
      { label: '来源', value: row.source_type },
      { label: '处置', value: row.resolution },
    ],
    href: objectHref(row.scope_project_id, 'impact_item', row.source_id),
    updated_at: row.created_at,
    owner_id: row.owner_id,
  }));

  return {
    ...page(items, total, limit, offset),
    by_project: byProject(scope, groupPendingImpacts(db, scope), total),
  };
}

/** Agent 活动：最近认领 + Agent 主体事件；不调用 MPAC。 */
function buildAgentActivity(db, { scope, limit, offset }) {
  const claimFilter = scopeFilter(scope, 't.project_id');
  const claimTotal = countWhere(
    db,
    'claims c JOIN tasks t ON t.task_id = c.task_id',
    claimFilter.clause,
    claimFilter.params,
  );
  const claims = db.prepare(
    `SELECT c.claim_id, c.task_id, c.actor_id, c.worker_id, c.role, c.status,
            c.claimed_at, c.lease_expires_at,
            t.project_id, t.purpose,
            a.display_name AS actor_name
       FROM claims c
       JOIN tasks t ON t.task_id = c.task_id
       LEFT JOIN actors a ON a.actor_id = COALESCE(c.actor_id, c.worker_id)
      WHERE ${claimFilter.clause}
      ORDER BY c.claimed_at DESC, c.claim_id DESC
      LIMIT ? OFFSET ?`,
  ).all(...claimFilter.params, limit, offset);

  const eventFilter = scopeFilter(scope, 'e.project_id');
  const eventTotal = countWhere(
    db,
    'events e JOIN actors a ON a.actor_id = e.actor',
    `${eventFilter.clause} AND a.type = 'agent'`,
    eventFilter.params,
  );
  const events = db.prepare(
    `SELECT e.event_id, e.event_type, e.object_type, e.object_id, e.actor,
            e.occurred_at, e.reason, e.project_id,
            a.display_name AS actor_name
       FROM events e
       JOIN actors a ON a.actor_id = e.actor
      WHERE ${eventFilter.clause} AND a.type = 'agent'
      ORDER BY e.occurred_at DESC, e.event_id DESC
      LIMIT ? OFFSET ?`,
  ).all(...eventFilter.params, limit, offset);

  const items = [
    ...claims.map((row) => ({
      kind: 'activity',
      id: row.claim_id,
      actor_id: row.actor_id ?? row.worker_id ?? null,
      actor_name: row.actor_name ?? row.actor_id ?? row.worker_id ?? '未知主体',
      action: 'claim',
      object_type: 'task',
      object_id: row.task_id,
      title: truncate(row.purpose ?? row.task_id),
      status: row.status,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '动作', value: '认领任务' },
        { label: '角色', value: row.role },
      ],
      href: objectHref(row.project_id, 'task', row.task_id),
      occurred_at: row.claimed_at,
      updated_at: row.claimed_at,
      lease_expires_at: row.lease_expires_at,
    })),
    ...events.map((row) => ({
      kind: 'activity',
      id: row.event_id,
      actor_id: row.actor,
      actor_name: row.actor_name ?? row.actor ?? '未知主体',
      action: row.event_type,
      object_type: row.object_type,
      object_id: row.object_id,
      title: truncate(row.reason ?? row.event_type),
      status: row.event_type,
      project_id: row.project_id,
      project_name: projectName(scope, row.project_id),
      meta: [
        { label: '动作', value: row.event_type },
        { label: '对象', value: `${row.object_type ?? 'event'}:${row.object_id ?? '—'}` },
      ],
      href: objectHref(row.project_id, row.object_type, row.object_id),
      occurred_at: row.occurred_at,
      updated_at: row.occurred_at,
    })),
  ];

  const total = claimTotal + eventTotal;
  const sorted = sortByUpdated(items);
  return page(sorted.slice(0, limit), total, limit, offset);
}

/** 最近事件（项目内）。 */
function buildRecentEvents(db, { scope, limit, offset }) {
  const filter = scopeFilter(scope);
  const total = countWhere(db, 'events', filter.clause, filter.params);
  const rows = db.prepare(
    `SELECT event_id, project_id, object_type, object_id, event_type, actor,
            occurred_at, reason
       FROM events
      WHERE ${filter.clause}
      ORDER BY occurred_at DESC, event_id DESC
      LIMIT ? OFFSET ?`,
  ).all(...filter.params, limit, offset);

  const items = rows.map((row) => ({
    kind: 'event',
    id: row.event_id,
    event_type: row.event_type,
    object_type: row.object_type,
    object_id: row.object_id,
    actor: row.actor,
    title: truncate(row.reason ?? row.event_type),
    status: row.event_type,
    project_id: row.project_id,
    project_name: projectName(scope, row.project_id),
    meta: [
      { label: '事件', value: row.event_type },
      { label: '对象', value: `${row.object_type ?? 'event'}:${row.object_id ?? '—'}` },
    ],
    href: objectHref(row.project_id, row.object_type, row.object_id),
    occurred_at: row.occurred_at,
    updated_at: row.occurred_at,
    reason: row.reason,
  }));

  return page(items, total, limit, offset);
}

/** 每段独立降级：失败段返回 { error }，不影响其他段与 HTTP 状态。 */
function safeSection(run, fallback) {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    return { ok: false, error: errorMessage(error), value: fallback };
  }
}

function withError(result) {
  return result.ok ? result.value : { ...result.value, error: result.error };
}

/**
 * 构建 Today 摘要。
 * @param {object} db 方言外观对象
 * @param {object} [query] { project_id, actor_id, limit, offset }
 * @param {object} [options] { now, registry_path } 便于测试注入
 * @returns {object} Today 摘要
 */
export function buildToday(db, query = {}, options = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  if (!projectId) {
    throw codedError('TODAY_PROJECT_REQUIRED', '需要 project_id', 400);
  }
  const actorId = pick(query, 'actor_id', 'actorId');
  if (!actorId) {
    throw codedError('TODAY_ACTOR_REQUIRED', '需要 actor_id', 400);
  }

  const limit = normalizeLimit(pick(query, 'limit'));
  const offset = normalizeOffset(pick(query, 'offset'));
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const registryPath = options.registry_path
    ?? process.env.SAP_MEMORY_REGISTRY
    ?? DEFAULT_REGISTRY_PATH;

  const projectScope = buildProjectScope(db, projectId);
  const actor = getActor(db, actorId);
  if (!actor) {
    throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  }
  if (actor.status !== 'active') {
    throw codedError('ACTOR_INACTIVE', `主体未启用：${actorId}`, 403);
  }

  const section = { scope: projectScope, actorId, limit, offset, now, registryPath };
  const needsYou = safeSection(() => buildNeedsYou(db, section), emptyPage(limit, offset));
  const blocked = safeSection(() => buildBlocked(db, section), emptyPage(limit, offset));
  const impactsToCheck = safeSection(() => buildImpactsToCheck(db, section), emptyPage(limit, offset));
  const agentActivity = safeSection(() => buildAgentActivity(db, section), emptyPage(limit, offset));
  const recentEvents = safeSection(() => buildRecentEvents(db, section), emptyPage(limit, offset));
  const memory = safeSection(() => memoryHealth(db, section), {
    registry_profile: 'default',
    layer_count: 7,
    stale_decisions: 0,
    missing_rationale: 0,
    memory_health: 0,
    definitions: {},
    projects: [],
    href: projectScope.scope === 'all'
      ? '/sap-cloud/today'
      : projectHref(projectScope.projectId, '/trunk?quality=gap'),
  });

  const memoryValue = memory.ok ? memory.value : { ...memory.value, error: memory.error };
  const isAll = projectScope.scope === 'all';
  const memoryByProject = new Map(
    (Array.isArray(memoryValue.projects) ? memoryValue.projects : [])
      .map((row) => [row.project_id, Number(row.memory_health ?? 0)]),
  );
  // F25：按 needs_you 降序；上限 100，超出置 projects_truncated。
  const projectSummaries = isAll
    ? projectScope.projects
      .map((row) => ({
      project_id: row.project_id,
      name: row.name,
      counts: {
        needs_you: countOf(needsYou.value, row.project_id),
        blocked: countOf(blocked.value, row.project_id),
        impacts_to_check: countOf(impactsToCheck.value, row.project_id),
        memory_health: memoryByProject.get(row.project_id) ?? 0,
      },
      }))
      .sort((left, right) =>
        right.counts.needs_you - left.counts.needs_you
        || String(left.project_id).localeCompare(String(right.project_id)))
      .slice(0, TODAY_MAX_PROJECTS)
    : null;
  const projectsTruncated = isAll && projectScope.projects.length > TODAY_MAX_PROJECTS;

  return {
    generated_at: new Date(now).toISOString(),
    scope: projectScope.scope,
    project: isAll
      ? null
      : { project_id: projectScope.projectId, name: projectScope.names.get(projectScope.projectId) },
    ...(isAll ? { projects: projectSummaries, projects_truncated: projectsTruncated } : {}),
    actor: { actor_id: actor.actor_id, display_name: actor.display_name, type: actor.type },
    counts: {
      needs_you: needsYou.value.total,
      blocked: blocked.value.total,
      impacts_to_check: impactsToCheck.value.total,
      memory_health: memory.ok ? memory.value.memory_health : 0,
    },
    needs_you: withError(needsYou),
    blocked: withError(blocked),
    impacts_to_check: withError(impactsToCheck),
    agent_activity: withError(agentActivity),
    recent_events: withError(recentEvents),
    memory: memoryValue,
  };
}
