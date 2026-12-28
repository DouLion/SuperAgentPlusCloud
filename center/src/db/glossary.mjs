// 项目术语表（docs/05_phase2b_规格.md §1.2）：回答「这个词在本项目里指什么」。
//
// 与 trunk_items 的分工：trunk_items 存「陈述」（目标 / 范围 / 规则），
// 这里只存「词 → 定义」的对照，供新人和 AI 做术语消歧。
// 唯一约束是 (project_id, term)：同一项目里同一个词只能有一条定义，避免 AI 拿到两个互相矛盾的解释。

import { appendEvent } from './events.mjs';
import { getProject } from './projects.mjs';
import { PROJECT_GLOSSARY_SCOPES, PROJECT_GLOSSARY_STATUSES } from './enums.mjs';
import { codedError, newId, nowIso, pick } from './json.mjs';

/** 对外暴露的术语对象（与 GET /glossary 的 items 同形）。 */
export function publicGlossaryTerm(row) {
  if (!row) return null;
  return {
    term_id: row.term_id,
    project_id: row.project_id,
    scope: row.scope,
    topic: row.topic ?? null,
    term: row.term,
    definition: row.definition,
    source: row.source ?? null,
    status: row.status,
  };
}

/** 取必填字段；缺失时抛 400 INVALID_ARGUMENT（HTTP 层原样映射 code）。 */
function requireField(source, ...keys) {
  const value = pick(source, ...keys);
  if (value === undefined || String(value).trim() === '') {
    throw codedError('INVALID_ARGUMENT', `缺少必填字段：${keys[0]}`, 400);
  }
  return String(value).trim();
}

/** 项目必须存在：不存在抛 404 PROJECT_NOT_FOUND。 */
function requireProject(db, projectId) {
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
}

export function getGlossaryTerm(db, termId) {
  return db.prepare('SELECT * FROM project_glossary WHERE term_id = ?').get(String(termId || '')) ?? null;
}

/**
 * 列项目术语。
 *
 * @param {object} db
 * @param {object} [query]
 * @param {string} query.project_id 必填
 * @param {string} [query.scope] project / team / industry
 * @param {string} [query.topic] 主题
 * @param {string} [query.q] 关键词，匹配 term / definition
 * @param {number} [query.limit] 上限；内部多取一条用于判截断
 * @returns {object[]} 原始行（含 limit+1 条以内的结果，由调用方 slice）
 */
export function listGlossaryTerms(db, query = {}) {
  const projectId = requireField(query, 'project_id', 'projectId');
  requireProject(db, projectId);

  const clauses = ['project_id = ?'];
  const params = [projectId];

  const scope = pick(query, 'scope');
  if (scope) {
    if (!PROJECT_GLOSSARY_SCOPES.includes(scope)) {
      throw codedError('GLOSSARY_SCOPE_INVALID', `非法的术语范围：${scope}`, 400);
    }
    clauses.push('scope = ?');
    params.push(scope);
  }

  const topic = pick(query, 'topic');
  if (topic) {
    clauses.push('topic = ?');
    params.push(topic);
  }

  const keyword = String(pick(query, 'q') ?? '').trim();
  if (keyword) {
    // 用户输入里的 LIKE 通配符按字面匹配，避免 `%` 把整库都搜出来。
    const like = `%${keyword.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    clauses.push("(term LIKE ? ESCAPE '\\' OR definition LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }

  const limit = Number(pick(query, 'limit'));
  // 多取一条用于判断是否截断，避免额外发一次 COUNT。
  const fetch = Number.isInteger(limit) && limit > 0 ? limit + 1 : undefined;
  const rows = db
    .prepare(
      `SELECT * FROM project_glossary
       WHERE ${clauses.join(' AND ')}
       ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                term ASC
       ${fetch ? 'LIMIT ?' : ''}`,
    )
    .all(...(fetch ? [...params, fetch] : params));
  return rows;
}

export function createGlossaryTerm(db, input = {}) {
  const projectId = requireField(input, 'project_id', 'projectId');
  requireProject(db, projectId);
  const term = requireField(input, 'term');
  const definition = requireField(input, 'definition');

  const scope = pick(input, 'scope') ?? 'project';
  if (!PROJECT_GLOSSARY_SCOPES.includes(scope)) {
    throw codedError('GLOSSARY_SCOPE_INVALID', `非法的术语范围：${scope}`, 400);
  }

  // 唯一索引 uq_project_glossary_term 是最终兜底，这里先查一次给出可读错误。
  const existing = db
    .prepare('SELECT term_id FROM project_glossary WHERE project_id = ? AND term = ?')
    .get(projectId, term);
  if (existing) {
    throw codedError('GLOSSARY_TERM_CONFLICT', `项目 ${projectId} 已登记术语：${term}`, 409);
  }

  const termId = pick(input, 'term_id', 'termId') ?? newId('trm');
  const createdBy = pick(input, 'created_by', 'createdBy') ?? null;
  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  db.prepare(`INSERT INTO project_glossary (
    term_id, project_id, scope, topic, term, definition, source,
    status, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`).run(
    termId, projectId, scope,
    pick(input, 'topic') ?? null,
    term, definition,
    pick(input, 'source') ?? null,
    createdBy, now, now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'project_glossary',
    object_id: termId,
    event_type: 'project_glossary.created',
    actor: createdBy ?? 'system',
    occurred_at: now,
    reason: term,
    refs: scope === 'project' ? [] : [scope],
  });

  return publicGlossaryTerm(getGlossaryTerm(db, termId));
}

export function updateGlossaryTerm(db, termId, patch = {}) {
  const row = getGlossaryTerm(db, termId);
  if (!row) throw codedError('GLOSSARY_TERM_NOT_FOUND', `术语不存在：${termId}`, 404);

  const fields = [];
  const params = [];
  const set = (column, value) => { fields.push(`${column} = ?`); params.push(value); };

  if (pick(patch, 'definition') !== undefined) set('definition', requireField(patch, 'definition'));
  if (pick(patch, 'topic') !== undefined) set('topic', pick(patch, 'topic') ?? null);
  if (pick(patch, 'source') !== undefined) set('source', pick(patch, 'source') ?? null);

  let scopeChanged = false;
  if (pick(patch, 'scope') !== undefined) {
    const scope = pick(patch, 'scope');
    if (!PROJECT_GLOSSARY_SCOPES.includes(scope)) {
      throw codedError('GLOSSARY_SCOPE_INVALID', `非法的术语范围：${scope}`, 400);
    }
    set('scope', scope);
    scopeChanged = scope !== row.scope;
  }

  let retired = false;
  if (pick(patch, 'status') !== undefined) {
    const status = pick(patch, 'status');
    if (!PROJECT_GLOSSARY_STATUSES.includes(status)) {
      throw codedError('GLOSSARY_STATUS_INVALID', `非法的术语状态：${status}`, 400);
    }
    set('status', status);
    retired = status === 'retired' && row.status !== 'retired';
  }

  if (fields.length === 0) return publicGlossaryTerm(row);

  const now = nowIso();
  set('updated_at', now);
  params.push(termId);
  db.prepare(`UPDATE project_glossary SET ${fields.join(', ')} WHERE term_id = ?`).run(...params);

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'project_glossary',
    object_id: termId,
    event_type: retired ? 'project_glossary.retired' : 'project_glossary.updated',
    actor: pick(patch, 'actor') ?? 'system',
    occurred_at: now,
    reason: retired ? `术语退役：${row.term}` : `更新术语：${row.term}`,
    refs: scopeChanged ? [pick(patch, 'scope')] : [],
  });

  return publicGlossaryTerm(getGlossaryTerm(db, termId));
}
