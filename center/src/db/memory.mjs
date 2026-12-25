// 记忆分层与项目记忆健康（P1-brief §4 + P1-spec §4 / §6.1 F10、F11 / §6.4 G3）。
//
// 契约要点：
// - 只读：不写任何表，不调用 EntireContext / MPAC；只做权威记录（L4）的代理指标；
// - 只当前项目：不跨项目聚合（P1-spec PQ8 = A）；
// - 注册表：仓库根 docs/memory-layers.json，层数/名称/顺序不硬编码；
// - GET /memory/layers：返回 registry 原始内容（profile / layers / read_profiles / invariants）；
// - GET /memory/health：profile、layer_count、quality（8 项计数）、quality_definitions（每项中文口径）、
//   ratios（分母 0 返回 null）、gaps（≤ 50，按 issue ASC、id ASC）、gaps_total、gaps_truncated、
//   generated_at；
// - 8 个数字与 gaps 列表同源：quality 里的缺口类数字直接由 gaps 全量列表计数得出，
//   避免「数字与列表口径不一致」（P1-spec AC-MP-L1-4）；
// - 错误码：MEMORY_PROJECT_REQUIRED（400）、PROJECT_NOT_FOUND（404）、
//   MEMORY_REGISTRY_MISSING（503）、MEMORY_REGISTRY_INVALID（502）；
// - 注册表路径可用环境变量 SAP_MEMORY_REGISTRY 注入（测试与部署覆盖），相对路径按仓库根解析。
//
// gaps.issue 固定 7 值（P1-spec §6.1 F11），与 quality 的对应关系：
//   missing_rationale → quality.missing_rationale（trunk，缺 rationale）
//   missing_sources   → quality.missing_sources（trunk，source_refs 为空数组，PQ9 = A）
//   proposed_trunk    → quality.proposed_trunk（trunk 仍为建议态）
//   open_task         → quality.open_tasks（draft/open/claimed/rework）
//   submitted_task    → quality.submitted_tasks（submitted，待评审）
//   requirement_no_decision → 需求 submitted/needs_info 超过 14 天且无决定（PQ10 = A）
//   task_no_done_when → 任务 done_when 为空（含旧数据字符串数组以外的空值）
// active_trunk / active_conventions / published_artifacts 是存量指标，不产生缺口。
//
// ratios 分母（分母 0 返回 null，前端显示「—」）：
//   missing_rationale_ratio = missing_rationale / active_trunk
//   missing_sources_ratio   = missing_sources / active_trunk
//   proposed_trunk_ratio    = proposed_trunk / (active_trunk + proposed_trunk)
//   open_task_ratio         = open_tasks / task_total（task_total = 本项目非 cancelled 任务数）
//   submitted_task_ratio    = submitted_tasks / task_total

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { codedError, decodeJson, nowIso } from './json.mjs';
import { getProject } from './projects.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * registry 文件名：与本模块同目录（center/src/db/memory-layers.json）。
 *
 * 为什么放在代码里而不是 docs/ 或数据库：
 *   · 层 id 与代码强绑定（memory-assist.mjs 硬编码 authority / evidence / domain…），
 *     放进数据库会变成「看着能改、改了不生效」的假灵活性；
 *   · 放 docs/ 会让服务运行时依赖文档目录，容器漏挂 docs 就 503（真实踩过）。
 *   它和 schema.sql 同类：代码的一部分，随代码版本走。
 */
export const MEMORY_REGISTRY_FILE = 'memory-layers.json';
/** 默认 registry 绝对路径：center/src/db/memory-layers.json。 */
export const DEFAULT_MEMORY_REGISTRY_PATH = path.join(HERE, MEMORY_REGISTRY_FILE);
/** gaps 返回条数上限（P1-brief §4.2 / P1-spec §6.4 G3）。 */
export const MEMORY_GAP_LIMIT = 50;
/** 「开放任务」口径：草稿 / 可认领 / 已认领 / 打回。 */
export const MEMORY_OPEN_TASK_STATUSES = ['draft', 'open', 'claimed', 'rework'];
/** 需求无决定阈值（天）：submitted / needs_info 超过该天数且无决定即缺口（P1-spec PQ10 = A）。 */
export const REQUIREMENT_NO_DECISION_DAYS = 14;

/** gaps.issue 固定枚举（按 issue ASC 排列，即 gaps 的默认排序）。 */
export const MEMORY_ISSUES = [
  'missing_rationale',
  'missing_sources',
  'open_task',
  'proposed_trunk',
  'requirement_no_decision',
  'submitted_task',
  'task_no_done_when',
];

/** 8 个质量数字的中文口径；前端直接用作 title 提示（P1-spec AC-MP-L1-1）。 */
export const MEMORY_QUALITY_DEFINITIONS = {
  active_trunk: '本项目 status=active 的主干条目数（已生效的记忆骨架）',
  missing_rationale: 'active 主干条目中 rationale 为空的数量（缺口 issue=missing_rationale）',
  missing_sources: 'active 主干条目中 source_refs 为空数组的数量（缺口 issue=missing_sources）',
  proposed_trunk: '本项目 status=proposed 的主干条目数（建议态，尚未生效；缺口 issue=proposed_trunk）',
  active_conventions: '本项目 status=active 的约定包数量',
  published_artifacts: '本项目 status=published 的制品数量',
  open_tasks: '本项目 draft/open/claimed/rework 状态的任务数（缺口 issue=open_task）',
  submitted_tasks: '本项目 status=submitted 的任务数（缺口 issue=submitted_task）',
};

const TASK_STATUS_LABELS = {
  draft: '草稿',
  open: '可认领',
  claimed: '已认领',
  rework: '打回',
  submitted: '待评审',
};

/**
 * 解析 registry 路径：环境变量 SAP_MEMORY_REGISTRY 优先；相对路径按仓库根解析。
 * 每次调用都重新读取环境变量，便于测试注入。
 */
export function memoryRegistryPath(env = process.env) {
  const raw = env.SAP_MEMORY_REGISTRY || DEFAULT_MEMORY_REGISTRY_PATH;
  // 相对路径按 registry 所在目录（center/src/db）解析，不再依赖仓库根。
  return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(HERE, raw);
}

/**
 * 读取记忆分层注册表。
 * 与 today.mjs 的容错读取不同：这里缺失/损坏直接抛错，避免把「记忆分层看不见」
 * 静默降级成「层数正常」。
 * @returns {object} registry 原始对象
 */
export function readMemoryRegistry(registryPath = memoryRegistryPath()) {
  let text;
  try {
    text = fs.readFileSync(registryPath, 'utf8');
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR' || err.code === 'EISDIR')) {
      throw codedError('MEMORY_REGISTRY_MISSING', `记忆分层注册表缺失：${registryPath}`, 503);
    }
    throw err;
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('顶层必须是 JSON 对象');
    }
    return parsed;
  } catch (err) {
    throw codedError(
      'MEMORY_REGISTRY_INVALID',
      `记忆分层注册表不是合法 JSON 对象：${registryPath}（${err instanceof Error ? err.message : String(err)}）`,
      502,
    );
  }
}

/** rationale 是否为空白。 */
function isEmptyRationale(value) {
  return typeof value !== 'string' || value.trim() === '';
}

/** source_refs 是否为空数组（NULL / 空串 / '[]' / 非数组都算缺来源，P1-spec PQ9 = A）。 */
function isEmptySources(value) {
  const refs = decodeJson(value, []);
  return !Array.isArray(refs) || refs.length === 0;
}

/** done_when 是否为空（旧数据可能是字符串数组；空数组 / NULL / 非数组都算缺完成条件）。 */
function isEmptyDoneWhen(value) {
  const list = decodeJson(value, []);
  return !Array.isArray(list) || list.length === 0;
}

function countRows(db, sql, ...params) {
  const row = db.prepare(sql).get(...params);
  return Number(row?.total ?? 0);
}

/** 比例：分母 0 返回 null（前端显示「—」，不显示 0%）。 */
function ratio(numerator, denominator) {
  if (!denominator) return null;
  return Number((numerator / denominator).toFixed(4));
}

/** 截断展示文本，避免缺口标题过长。 */
function short(text, max = 40) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!value) return '';
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

/** 缺口深链：主干定位到条目，需求/任务跳详情页（P1-spec AC-MP-G1-1 / G2-1 / G3-1）。 */
function gapHref(projectId, kind, id) {
  if (kind === 'trunk') return `/sap-cloud/project/${projectId}/trunk?item=${id}&quality=gap`;
  if (kind === 'requirement') return `/sap-cloud/project/${projectId}/requirements/${id}?focus=decision`;
  if (kind === 'task') return `/sap-cloud/project/${projectId}/tasks/${id}?focus=done_when`;
  return `/sap-cloud/project/${projectId}/memory`;
}

/**
 * 项目记忆健康摘要（只读）。
 * @param {object} db 已打开的 Center 数据库
 * @param {object} [query] `{ project_id, registry_path? }`
 * @returns {object} Memory Panel health 响应体
 */
export function buildMemoryHealth(db, query = {}) {
  const projectId = query.project_id ?? query.projectId;
  if (!projectId) {
    throw codedError('MEMORY_PROJECT_REQUIRED', '缺少必填参数：project_id', 400);
  }
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }

  const registry = readMemoryRegistry(query.registry_path ?? query.registryPath ?? memoryRegistryPath());
  const layers = Array.isArray(registry.layers) ? registry.layers : [];

  const generatedAt = nowIso();
  const gaps = [];

  // ── 主干：active 缺理由 / 缺来源；proposed 未生效 ──────────────────────────
  const activeItems = db
    .prepare(
      `SELECT item_id, statement, rationale, source_refs FROM trunk_items
        WHERE project_id = ? AND status = 'active'
        ORDER BY item_id ASC`,
    )
    .all(projectId);
  for (const row of activeItems) {
    if (isEmptyRationale(row.rationale)) {
      gaps.push({
        kind: 'trunk',
        id: row.item_id,
        issue: 'missing_rationale',
        title: `主干条目缺理由：${short(row.statement)}`,
        project_id: projectId,
        detected_at: generatedAt,
        href: gapHref(projectId, 'trunk', row.item_id),
      });
    }
    if (isEmptySources(row.source_refs)) {
      gaps.push({
        kind: 'trunk',
        id: row.item_id,
        issue: 'missing_sources',
        title: `主干条目缺来源：${short(row.statement)}`,
        project_id: projectId,
        detected_at: generatedAt,
        href: gapHref(projectId, 'trunk', row.item_id),
      });
    }
  }

  const proposedItems = db
    .prepare(
      `SELECT item_id, statement FROM trunk_items
        WHERE project_id = ? AND status = 'proposed'
        ORDER BY item_id ASC`,
    )
    .all(projectId);
  for (const row of proposedItems) {
    gaps.push({
      kind: 'trunk',
      id: row.item_id,
      issue: 'proposed_trunk',
      title: `主干条目仍为建议态：${short(row.statement)}`,
      project_id: projectId,
      detected_at: generatedAt,
      href: gapHref(projectId, 'trunk', row.item_id),
    });
  }

  // ── 需求：submitted / needs_info 超过 14 天且无决定 ────────────────────────
  const cutoff = new Date(Date.now() - REQUIREMENT_NO_DECISION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const pendingRequirements = db
    .prepare(
      `SELECT r.requirement_id, r.raw_text, r.created_at
         FROM requirements r
        WHERE r.project_id = ?
          AND r.status IN ('submitted', 'needs_info')
          AND r.created_at < ?
          AND NOT EXISTS (SELECT 1 FROM decisions d WHERE d.requirement_id = r.requirement_id)
        ORDER BY r.requirement_id ASC`,
    )
    .all(projectId, cutoff);
  for (const row of pendingRequirements) {
    gaps.push({
      kind: 'requirement',
      id: row.requirement_id,
      issue: 'requirement_no_decision',
      title: `需求超过 ${REQUIREMENT_NO_DECISION_DAYS} 天无决定：${short(row.raw_text)}`,
      project_id: projectId,
      detected_at: generatedAt,
      href: gapHref(projectId, 'requirement', row.requirement_id),
    });
  }

  // ── 任务：开放 / 待评审 / 缺完成条件（cancelled 视为明确不做，不计入）────────
  const tasks = db
    .prepare(
      `SELECT task_id, purpose, status, done_when FROM tasks
        WHERE project_id = ? AND status <> 'cancelled'
        ORDER BY task_id ASC`,
    )
    .all(projectId);
  for (const row of tasks) {
    if (MEMORY_OPEN_TASK_STATUSES.includes(row.status)) {
      gaps.push({
        kind: 'task',
        id: row.task_id,
        issue: 'open_task',
        title: `任务待处理（${TASK_STATUS_LABELS[row.status] ?? row.status}）：${short(row.purpose)}`,
        project_id: projectId,
        detected_at: generatedAt,
        href: gapHref(projectId, 'task', row.task_id),
      });
    }
    if (row.status === 'submitted') {
      gaps.push({
        kind: 'task',
        id: row.task_id,
        issue: 'submitted_task',
        title: `提交待评审：${short(row.purpose)}`,
        project_id: projectId,
        detected_at: generatedAt,
        href: gapHref(projectId, 'task', row.task_id),
      });
    }
    if (isEmptyDoneWhen(row.done_when)) {
      gaps.push({
        kind: 'task',
        id: row.task_id,
        issue: 'task_no_done_when',
        title: `任务缺完成条件：${short(row.purpose)}`,
        project_id: projectId,
        detected_at: generatedAt,
        href: gapHref(projectId, 'task', row.task_id),
      });
    }
  }

  // 排序稳定：issue ASC，再 id ASC（P1-spec AC-MP-G4-2）。
  gaps.sort((left, right) => (
    left.issue.localeCompare(right.issue) || left.id.localeCompare(right.id)
  ));

  // 8 个数字与 gaps 同源：缺口类数字直接由全量 gaps 计数，保证口径一致。
  const countIssue = (issue) => gaps.reduce((total, gap) => total + (gap.issue === issue ? 1 : 0), 0);
  const activeConventions = countRows(
    db,
    "SELECT COUNT(*) AS total FROM convention_packs WHERE project_id = ? AND status = 'active'",
    projectId,
  );
  const publishedArtifacts = countRows(
    db,
    "SELECT COUNT(*) AS total FROM artifacts WHERE project_id = ? AND status = 'published'",
    projectId,
  );
  const taskTotal = tasks.length;

  const quality = {
    active_trunk: activeItems.length,
    missing_rationale: countIssue('missing_rationale'),
    missing_sources: countIssue('missing_sources'),
    proposed_trunk: countIssue('proposed_trunk'),
    active_conventions: activeConventions,
    published_artifacts: publishedArtifacts,
    open_tasks: countIssue('open_task'),
    submitted_tasks: countIssue('submitted_task'),
  };

  return {
    project_id: projectId,
    profile: typeof registry.profile === 'string' && registry.profile ? registry.profile : 'default',
    layer_count: layers.length,
    quality,
    quality_definitions: { ...MEMORY_QUALITY_DEFINITIONS },
    ratios: {
      missing_rationale_ratio: ratio(quality.missing_rationale, quality.active_trunk),
      missing_sources_ratio: ratio(quality.missing_sources, quality.active_trunk),
      proposed_trunk_ratio: ratio(quality.proposed_trunk, quality.active_trunk + quality.proposed_trunk),
      open_task_ratio: ratio(quality.open_tasks, taskTotal),
      submitted_task_ratio: ratio(quality.submitted_tasks, taskTotal),
    },
    gaps: gaps.slice(0, MEMORY_GAP_LIMIT),
    gaps_total: gaps.length,
    gaps_truncated: gaps.length > MEMORY_GAP_LIMIT,
    generated_at: generatedAt,
  };
}
