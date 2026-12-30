// L6 项目经验：踩过的坑、可复用的模式、被否掉的方案。
//
// 跟 L5（trunk_items）分开：
//   L5 是「现在有效的事实」（约定、契约、能力）
//   L6 是「怎么摸清楚的」（试过什么、碰了什么壁、为什么否掉）
//
// scope 决定谁能看见：
//   project  —— 只在这个项目里有用（默认）
//   platform —— 平台侧资产，跨项目共享（这个项目就是平台本身）
//   team     —— 至少 2 个项目验证过
//   industry —— 行业通用
import { codedError, newId, notFound } from './json.mjs';

const SCOPES = ['platform', 'team', 'industry', 'project'];
const CATEGORIES = ['pitfall', 'pattern', 'rejected', 'discovery', 'other'];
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
    experience_id: row.experience_id,
    project_id: row.project_id,
    scope: row.scope,
    category: row.category,
    title: row.title,
    exploration: row.exploration ?? '',
    lesson: row.lesson,
    rejected: parseArray(row.rejected),
    source_refs: parseArray(row.source_refs),
    tags: parseArray(row.tags),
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
      // 不是 JSON，按逗号或换行分隔
    }
    return value.split(/[,，\n]/).map((one) => one.trim()).filter(Boolean);
  }
  throw codedError('EXPERIENCE_FIELD_INVALID', `${field} 必须是数组或字符串`, 400);
}

export function listExperiences(db, query = {}) {
  const projectId = String(query.project_id ?? '').trim();
  const scope = String(query.scope ?? '').trim();
  const category = String(query.category ?? '').trim();
  const status = String(query.status ?? 'active');
  const tag = String(query.tag ?? '').trim();

  const clauses = ['status = ?'];
  const params = [status];
  if (projectId) {
    // 项目内：本项目 + platform 级共享
    clauses.push('(project_id = ? OR scope = ?)');
    params.push(projectId, 'platform');
  }
  if (scope) {
    clauses.push('scope = ?');
    params.push(scope);
  }
  if (category) {
    clauses.push('category = ?');
    params.push(category);
  }

  let sql = `SELECT * FROM experiences WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT ?`;
  params.push(Math.min(Number(query.limit) || 50, 100));

  const rows = db.prepare(sql).all(...params).map(parseRow);
  if (!tag) return rows;
  return rows.filter((one) => one.tags.includes(tag));
}

export function getExperience(db, experienceId) {
  const row = db.prepare('SELECT * FROM experiences WHERE experience_id = ?').get(String(experienceId));
  if (!row) throw notFound(`经验不存在：${experienceId}`);
  return parseRow(row);
}

export function createExperience(db, input = {}) {
  const projectId = String(input.project_id ?? '').trim();
  if (!projectId) throw codedError('EXPERIENCE_PROJECT_REQUIRED', '缺少必填字段：project_id', 400);

  const title = String(input.title ?? '').trim();
  if (!title) throw codedError('EXPERIENCE_TITLE_REQUIRED', '缺少必填字段：title', 400);

  const lesson = String(input.lesson ?? input.content ?? '').trim();
  if (!lesson) throw codedError('EXPERIENCE_LESSON_REQUIRED', '缺少必填字段：lesson（结论：下次该怎么做）', 400);

  const scope = String(input.scope ?? 'project');
  if (!SCOPES.includes(scope)) {
    throw codedError('EXPERIENCE_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
  }
  const category = String(input.category ?? 'pitfall');
  if (!CATEGORIES.includes(category)) {
    throw codedError('EXPERIENCE_CATEGORY_INVALID', `类别只能是 ${CATEGORIES.join(' / ')}`, 400);
  }

  const experienceId = input.experience_id || newId('exp');
  const now = new Date().toISOString();

  db.prepare(`INSERT INTO experiences (
    experience_id, project_id, scope, category, title, exploration, lesson,
    rejected, source_refs, tags, status, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`).run(
    experienceId,
    projectId,
    scope,
    category,
    title,
    String(input.exploration ?? '').trim(),
    lesson,
    JSON.stringify(normalizeStrings(input.rejected, 'rejected')),
    JSON.stringify(normalizeStrings(input.source_refs, 'source_refs')),
    JSON.stringify(normalizeStrings(input.tags, 'tags')),
    String(input.created_by ?? '').trim() || null,
    now,
    now,
  );
  return getExperience(db, experienceId);
}

export function updateExperience(db, experienceId, patch = {}) {
  const existing = getExperience(db, experienceId);
  const sets = [];
  const params = [];

  if (patch.title !== undefined) {
    const v = String(patch.title).trim();
    if (!v) throw codedError('EXPERIENCE_TITLE_REQUIRED', 'title 不能为空', 400);
    sets.push('title = ?');
    params.push(v);
  }
  if (patch.lesson !== undefined) {
    const v = String(patch.lesson).trim();
    if (!v) throw codedError('EXPERIENCE_LESSON_REQUIRED', 'lesson 不能为空', 400);
    sets.push('lesson = ?');
    params.push(v);
  }
  if (patch.exploration !== undefined) {
    sets.push('exploration = ?');
    params.push(String(patch.exploration).trim());
  }
  if (patch.scope !== undefined) {
    if (!SCOPES.includes(patch.scope)) {
      throw codedError('EXPERIENCE_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
    }
    sets.push('scope = ?');
    params.push(patch.scope);
  }
  if (patch.category !== undefined) {
    if (!CATEGORIES.includes(patch.category)) {
      throw codedError('EXPERIENCE_CATEGORY_INVALID', `类别只能是 ${CATEGORIES.join(' / ')}`, 400);
    }
    sets.push('category = ?');
    params.push(patch.category);
  }
  if (patch.rejected !== undefined) {
    sets.push('rejected = ?');
    params.push(JSON.stringify(normalizeStrings(patch.rejected, 'rejected')));
  }
  if (patch.source_refs !== undefined) {
    sets.push('source_refs = ?');
    params.push(JSON.stringify(normalizeStrings(patch.source_refs, 'source_refs')));
  }
  if (patch.tags !== undefined) {
    sets.push('tags = ?');
    params.push(JSON.stringify(normalizeStrings(patch.tags, 'tags')));
  }
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) {
      throw codedError('EXPERIENCE_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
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
  params.push(experienceId);
  db.prepare(`UPDATE experiences SET ${sets.join(', ')} WHERE experience_id = ?`).run(...params);
  return getExperience(db, experienceId);
}

export function deleteExperience(db, experienceId) {
  const existing = getExperience(db, experienceId);
  db.prepare('DELETE FROM experiences WHERE experience_id = ?').run(experienceId);
  return { deleted: existing.experience_id };
}

/**
 * 关键词检索：命中 title / lesson / exploration / tags 都算。
 * 用于「下次遇到同类问题时，AI 能翻到上次怎么摸清楚的」。
 */
export function searchExperiences(db, query = {}) {
  const q = String(query.q ?? '').trim();
  const projectId = String(query.project_id ?? '').trim();
  const limit = Math.min(Number(query.limit) || 20, 50);
  if (!q) return listExperiences(db, { project_id: projectId, limit });

  const like = `%${q}%`;
  const params = [like, like, like, like];
  let sql = `SELECT * FROM experiences
    WHERE status = 'active'
      AND (title LIKE ? OR lesson LIKE ? OR exploration LIKE ? OR tags LIKE ?)`;
  if (projectId) {
    sql += ' AND (project_id = ? OR scope = ?)';
    params.push(projectId, 'platform');
  }
  sql += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);
  return db.prepare(sql).all(...params).map(parseRow);
}
