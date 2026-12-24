// Center 全局搜索（P0 §3.3 / P0-spec §4.3）。
//
// 契约要点：
// - P0 用 SQL LIKE，不引入 FTS5；score 用固定权重，便于后续换 FTS 而不改契约；
// - 权重：需求 10 / 主干 8 / 任务 6 / 制品 5 / 事件 3；标题命中 +2；精确短语 +3；
// - 排序：(score DESC, type_weight DESC, updated_at DESC, id ASC)；
// - total 额外 COUNT，不受 limit 影响；支持 offset / has_more；
// - q 空白 400 SEARCH_QUERY_REQUIRED；长度 > 100 400 SEARCH_QUERY_TOO_LONG；
// - 转义 % _ \；事件只搜白名单类型，排除系统心跳噪声；
// - project_id 可空 = 全部项目；给了但不存在 404 PROJECT_NOT_FOUND；
// - actor_id 可选，给了则校验存在且 active（404 / 403）。

import { getActor } from './actors.mjs';
import { codedError, pick } from './json.mjs';
import { getProject } from './projects.mjs';

export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_MAX_LIMIT = 200;
export const SEARCH_MAX_OFFSET = 1000;
export const SEARCH_MAX_QUERY_LENGTH = 100;
export const SEARCH_QUERY_REQUIRED = 'SEARCH_QUERY_REQUIRED';
export const SEARCH_QUERY_TOO_LONG = 'SEARCH_QUERY_TOO_LONG';

/** 类型权重（P0-spec Q4）。 */
export const SEARCH_TYPE_WEIGHTS = {
  requirement: 10,
  trunk: 8,
  task: 6,
  artifact: 5,
  event: 3,
};

/** 标题命中 / 精确短语的加分。 */
export const SEARCH_TITLE_HIT_BONUS = 2;
export const SEARCH_EXACT_PHRASE_BONUS = 3;

/** 事件类型白名单：只搜业务事件，排除系统心跳与内部噪声。 */
export const SEARCH_EVENT_TYPE_PREFIXES = [
  'decision.',
  'trunk_item.',
  'quick_change.',
  'impact.',
  'task.',
];

const ESCAPE_CLAUSE = "ESCAPE '\\'";

/** 转义 LIKE 通配符：用户输入里的 % _ \ 按字面匹配。 */
function escapeLike(text) {
  return String(text).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function likePattern(term) {
  return `%${escapeLike(term)}%`;
}

function likeClause(column) {
  return `${column} LIKE ? ${ESCAPE_CLAUSE}`;
}

function normalizeLimit(value) {
  const raw = value === undefined || value === null || value === ''
    ? SEARCH_DEFAULT_LIMIT
    : Number(value);
  if (!Number.isFinite(raw)) return SEARCH_DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(raw), 1), SEARCH_MAX_LIMIT);
}

function normalizeOffset(value) {
  const raw = value === undefined || value === null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(raw)) return 0;
  return Math.min(Math.max(Math.trunc(raw), 0), SEARCH_MAX_OFFSET);
}

/**
 * 校验并归一化搜索词。
 * 空白 → SEARCH_QUERY_REQUIRED（400）；超过 100 字 → SEARCH_QUERY_TOO_LONG（400）。
 */
export function normalizeSearchQuery(value) {
  const raw = value === undefined || value === null ? '' : String(value);
  const text = raw.trim();
  if (text === '') {
    throw codedError(SEARCH_QUERY_REQUIRED, '缺少搜索关键词：q 不能为空', 400);
  }
  if (text.length > SEARCH_MAX_QUERY_LENGTH) {
    throw codedError(
      SEARCH_QUERY_TOO_LONG,
      `搜索关键词过长：最多 ${SEARCH_MAX_QUERY_LENGTH} 字`,
      400,
    );
  }
  return text;
}

function truncate(text, max = 80) {
  const value = text === undefined || text === null
    ? ''
    : String(text).replace(/\s+/g, ' ').trim();
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

/** 命中片段：以首次命中位置为中心，总长不超过 max。 */
export function makeSnippet(text, term, max = 80) {
  const value = text === undefined || text === null
    ? ''
    : String(text).replace(/\s+/g, ' ').trim();
  if (value === '') return '';
  const window = Math.max(max - 2, 8);
  const index = value.toLowerCase().indexOf(String(term).toLowerCase());
  if (index < 0) {
    return value.length <= window ? value : `${value.slice(0, window)}…`;
  }
  let start = Math.max(0, index - Math.floor(window / 2));
  let end = Math.min(value.length, start + window);
  start = Math.max(0, end - window);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < value.length ? '…' : '';
  return `${prefix}${value.slice(start, end)}${suffix}`;
}

function projectHref(projectId, tail) {
  return `/sap-cloud/project/${projectId}${tail}`;
}

function countSql(db, sql, params) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM (${sql})`).get(...params);
  return Number(row?.n ?? 0);
}

/** 项目名批量解析：一次查询，避免逐条 N+1。 */
function projectNameMap(db, projectIds) {
  const ids = [...new Set(projectIds.filter(Boolean))];
  if (ids.length === 0) return new Map();
  const placeholders = ids.map(() => '?').join(', ');
  const rows = db.prepare(
    `SELECT project_id, name FROM projects WHERE project_id IN (${placeholders})`,
  ).all(...ids);
  return new Map(rows.map((row) => [row.project_id, row.name]));
}

function eventTypeClause() {
  return `(${SEARCH_EVENT_TYPE_PREFIXES.map(() => `event_type LIKE ? ${ESCAPE_CLAUSE}`).join(' OR ')})`;
}

function eventTypeParams() {
  return SEARCH_EVENT_TYPE_PREFIXES.map((prefix) => `${escapeLike(prefix)}%`);
}

function searchRequirements(db, { pattern, term, projectId, window }) {
  const clauses = [likeClause('raw_text')];
  const params = [pattern, term, pattern];
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const where = clauses.join(' AND ');
  const total = countSql(
    db,
    `SELECT requirement_id FROM requirements WHERE ${where}`,
    projectId ? [pattern, projectId] : [pattern],
  );
  const rows = db.prepare(
    `SELECT requirement_id AS id, project_id, raw_text AS text, kind, status,
            created_at AS updated_at,
            (${SEARCH_TYPE_WEIGHTS.requirement}
             + (CASE WHEN raw_text LIKE ? ${ESCAPE_CLAUSE} THEN ${SEARCH_TITLE_HIT_BONUS} ELSE 0 END)
             + (CASE WHEN instr(raw_text, ?) > 0 THEN ${SEARCH_EXACT_PHRASE_BONUS} ELSE 0 END)) AS score
       FROM requirements
      WHERE ${where}
      ORDER BY score DESC, updated_at DESC, id ASC
      LIMIT ?`,
  ).all(...params, window);

  return {
    total,
    items: rows.map((row) => ({
      type: 'requirement',
      typeWeight: SEARCH_TYPE_WEIGHTS.requirement,
      id: row.id,
      project_id: row.project_id,
      title: truncate(row.text),
      statusLabel: `需求 · ${row.kind} · ${row.status}`,
      text: row.text,
      href: projectHref(row.project_id, `/requirements/${row.id}`),
      score: Number(row.score),
      updated_at: row.updated_at,
    })),
  };
}

function searchTasks(db, { pattern, term, projectId, window }) {
  const clauses = [likeClause('purpose')];
  const params = [pattern, term, pattern];
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const where = clauses.join(' AND ');
  const total = countSql(
    db,
    `SELECT task_id FROM tasks WHERE ${where}`,
    projectId ? [pattern, projectId] : [pattern],
  );
  const rows = db.prepare(
    `SELECT task_id AS id, project_id, purpose AS text, status, requirement_id,
            created_at AS updated_at,
            (${SEARCH_TYPE_WEIGHTS.task}
             + (CASE WHEN purpose LIKE ? ${ESCAPE_CLAUSE} THEN ${SEARCH_TITLE_HIT_BONUS} ELSE 0 END)
             + (CASE WHEN instr(purpose, ?) > 0 THEN ${SEARCH_EXACT_PHRASE_BONUS} ELSE 0 END)) AS score
       FROM tasks
      WHERE ${where}
      ORDER BY score DESC, updated_at DESC, id ASC
      LIMIT ?`,
  ).all(...params, window);

  return {
    total,
    items: rows.map((row) => ({
      type: 'task',
      typeWeight: SEARCH_TYPE_WEIGHTS.task,
      id: row.id,
      project_id: row.project_id,
      title: truncate(row.text ?? row.id),
      statusLabel: `任务 · ${row.status}${row.requirement_id ? ` · 需求 ${row.requirement_id}` : ''}`,
      text: row.text ?? row.id,
      href: projectHref(row.project_id, `/tasks/${row.id}`),
      score: Number(row.score),
      updated_at: row.updated_at,
    })),
  };
}

function searchTrunk(db, { pattern, term, projectId, window }) {
  const clauses = [`(statement LIKE ? ${ESCAPE_CLAUSE} OR rationale LIKE ? ${ESCAPE_CLAUSE})`];
  const params = [pattern, term, term, pattern, pattern];
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const where = clauses.join(' AND ');
  const total = countSql(
    db,
    `SELECT item_id FROM trunk_items WHERE ${where}`,
    projectId ? [pattern, pattern, projectId] : [pattern, pattern],
  );
  const rows = db.prepare(
    `SELECT item_id AS id, project_id, statement AS text, rationale, kind, status,
            scope, topic, granularity,
            created_at AS updated_at,
            (${SEARCH_TYPE_WEIGHTS.trunk}
             + (CASE WHEN statement LIKE ? ${ESCAPE_CLAUSE} THEN ${SEARCH_TITLE_HIT_BONUS} ELSE 0 END)
             + (CASE WHEN instr(statement, ?) > 0 OR instr(rationale, ?) > 0
                     THEN ${SEARCH_EXACT_PHRASE_BONUS} ELSE 0 END)) AS score
       FROM trunk_items
      WHERE ${where}
      ORDER BY score DESC, updated_at DESC, id ASC
      LIMIT ?`,
  ).all(...params, window);

  return {
    total,
    items: rows.map((row) => ({
      type: 'trunk',
      typeWeight: SEARCH_TYPE_WEIGHTS.trunk,
      id: row.id,
      project_id: row.project_id,
      // 范围与粒度：项目内 / 团队 / 行业标准；主题与条目粒度
      scope: row.scope,
      topic: row.topic,
      granularity: row.granularity,
      title: truncate(row.text),
      statusLabel: `主干 · ${row.kind} · ${row.status} · ${row.scope}${row.topic ? ` · ${row.topic}` : ''}${row.rationale ? ' · 含理由' : ''}`,
      text: row.text,
      href: projectHref(row.project_id, '/trunk'),
      score: Number(row.score),
      updated_at: row.updated_at,
    })),
  };
}

function searchArtifacts(db, { pattern, term, projectId, window }) {
  const clauses = [likeClause('name')];
  const params = [pattern, term, pattern];
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const where = clauses.join(' AND ');
  const total = countSql(
    db,
    `SELECT artifact_id FROM artifacts WHERE ${where}`,
    projectId ? [pattern, projectId] : [pattern],
  );
  const rows = db.prepare(
    `SELECT artifact_id AS id, project_id, name AS text, type, status,
            created_at AS updated_at,
            (${SEARCH_TYPE_WEIGHTS.artifact}
             + (CASE WHEN name LIKE ? ${ESCAPE_CLAUSE} THEN ${SEARCH_TITLE_HIT_BONUS} ELSE 0 END)
             + (CASE WHEN instr(name, ?) > 0 THEN ${SEARCH_EXACT_PHRASE_BONUS} ELSE 0 END)) AS score
       FROM artifacts
      WHERE ${where}
      ORDER BY score DESC, updated_at DESC, id ASC
      LIMIT ?`,
  ).all(...params, window);

  return {
    total,
    items: rows.map((row) => ({
      type: 'artifact',
      typeWeight: SEARCH_TYPE_WEIGHTS.artifact,
      id: row.id,
      project_id: row.project_id,
      title: truncate(row.text),
      statusLabel: `制品 · ${row.type} · ${row.status}`,
      text: row.text,
      href: projectHref(row.project_id, '/contracts'),
      score: Number(row.score),
      updated_at: row.updated_at,
    })),
  };
}

function searchEvents(db, { pattern, term, projectId, window }) {
  const clauses = [likeClause('reason'), eventTypeClause()];
  const params = [pattern, term, pattern, ...eventTypeParams()];
  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  const where = clauses.join(' AND ');
  const total = countSql(
    db,
    `SELECT event_id FROM events WHERE ${where}`,
    projectId ? [pattern, ...eventTypeParams(), projectId] : [pattern, ...eventTypeParams()],
  );
  const rows = db.prepare(
    `SELECT event_id AS id, project_id, reason AS text, event_type, object_type, object_id,
            actor, occurred_at AS updated_at,
            (${SEARCH_TYPE_WEIGHTS.event}
             + (CASE WHEN reason LIKE ? ${ESCAPE_CLAUSE} THEN ${SEARCH_TITLE_HIT_BONUS} ELSE 0 END)
             + (CASE WHEN instr(reason, ?) > 0 THEN ${SEARCH_EXACT_PHRASE_BONUS} ELSE 0 END)) AS score
       FROM events
      WHERE ${where}
      ORDER BY score DESC, updated_at DESC, id ASC
      LIMIT ?`,
  ).all(...params, window);

  return {
    total,
    items: rows.map((row) => ({
      type: 'event',
      typeWeight: SEARCH_TYPE_WEIGHTS.event,
      id: row.id,
      project_id: row.project_id,
      title: truncate(row.text ?? row.event_type),
      statusLabel: `事件 · ${row.event_type}${row.actor ? ` · ${row.actor}` : ''}`,
      text: row.text ?? row.event_type,
      href: projectHref(row.project_id, '/timeline'),
      score: Number(row.score),
      updated_at: row.updated_at,
    })),
  };
}

function compareItems(left, right) {
  if (right.score !== left.score) return right.score - left.score;
  if (right.typeWeight !== left.typeWeight) return right.typeWeight - left.typeWeight;
  const a = left.updated_at ? Date.parse(left.updated_at) : Number.NaN;
  const b = right.updated_at ? Date.parse(right.updated_at) : Number.NaN;
  if (Number.isNaN(a) && Number.isNaN(b)) return String(left.id).localeCompare(String(right.id));
  if (Number.isNaN(a)) return 1;
  if (Number.isNaN(b)) return -1;
  if (b !== a) return b - a;
  return String(left.id).localeCompare(String(right.id));
}

/**
 * 全局搜索。
 * @param {object} db 方言外观对象
 * @param {object} [query] { q, project_id, actor_id, limit, offset }
 * @returns {{query: string, total: number, limit: number, offset: number, has_more: boolean, items: Array<object>}}
 */
export function searchCenter(db, query = {}) {
  const term = normalizeSearchQuery(pick(query, 'q', 'query', 'keyword'));
  const projectId = pick(query, 'project_id', 'projectId') ?? null;
  const actorId = pick(query, 'actor_id', 'actorId') ?? null;
  const limit = normalizeLimit(pick(query, 'limit'));
  const offset = normalizeOffset(pick(query, 'offset'));

  if (projectId && !getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
  if (actorId) {
    const actor = getActor(db, actorId);
    if (!actor) throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
    if (actor.status !== 'active') throw codedError('ACTOR_INACTIVE', `主体未启用：${actorId}`, 403);
  }

  const pattern = likePattern(term);
  const window = offset + limit;
  const scope = { pattern, term, projectId, window };
  const groups = [
    searchRequirements(db, scope),
    searchTrunk(db, scope),
    searchTasks(db, scope),
    searchArtifacts(db, scope),
    searchEvents(db, scope),
  ];

  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const names = projectNameMap(db, groups.flatMap((group) => group.items.map((item) => item.project_id)));
  const items = groups
    .flatMap((group) => group.items)
    .sort(compareItems)
    .slice(offset, offset + limit)
    .map((item) => ({
      type: item.type,
      id: item.id,
      title: item.title,
      subtitle: `${names.get(item.project_id) ?? item.project_id} · ${item.statusLabel}`,
      project_id: item.project_id,
      href: item.href,
      score: item.score,
      snippet: makeSnippet(item.text, term),
      updated_at: item.updated_at,
    }));

  return {
    query: term,
    total,
    limit,
    offset,
    has_more: offset + items.length < total,
    items,
  };
}
