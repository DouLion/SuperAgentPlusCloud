// 功能清单：需求 → 功能点 → 操作手册 / 录屏。
//
// 为什么要这层：
//   · 需求回答「要什么」（requirements）
//   · 功能回答「有什么」（本表）
//   · 操作手册回答「怎么用」（documents，category=manual）
//   · 录屏回答「看起来什么样」（documents，category=demo_video）
//
// 没有这一层，需求做完就散了：新人问「这个功能在哪、怎么用」只能翻聊天记录。

import { appendEvent } from './events.mjs';
import { assertProjectExists } from './projects.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick, required } from './json.mjs';
import { getDocument } from './documents.mjs';

export const FEATURE_STATUSES = ['planned', 'building', 'online', 'deprecated'];

export function publicFeature(row) {
  if (!row) return null;
  return {
    feature_id: row.feature_id,
    project_id: row.project_id,
    requirement_id: row.requirement_id,
    name: row.name,
    description: row.description || '',
    frontend_route: row.frontend_route || '',
    operation_steps: decodeJson(row.operation_steps, []),
    manual_document_id: row.manual_document_id,
    demo_video_document_id: row.demo_video_document_id,
    status: row.status,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function getFeature(db, featureId) {
  return db.prepare('SELECT * FROM features WHERE feature_id = ?').get(String(featureId || '')) ?? null;
}

/**
 * 列功能。
 * @param {object} db
 * @param {{project_id?: string, requirement_id?: string, status?: string,
 *          q?: string, limit?: number}} [query]
 */
export function listFeatures(db, query = {}) {
  const where = [];
  const params = [];
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) { where.push('project_id = ?'); params.push(String(projectId)); }
  const requirementId = pick(query, 'requirement_id', 'requirementId');
  if (requirementId) { where.push('requirement_id = ?'); params.push(String(requirementId)); }
  const status = pick(query, 'status');
  if (status) {
    if (!FEATURE_STATUSES.includes(status)) {
      throw codedError('FEATURE_STATUS_INVALID', `非法的功能状态：${status}`, 400);
    }
    where.push('status = ?');
    params.push(status);
  }
  const q = String(pick(query, 'q') ?? '').trim();
  if (q) {
    where.push('(name LIKE ? OR description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const limit = Math.min(Number(pick(query, 'limit') ?? 200) || 200, 500);
  const sql = `SELECT * FROM features
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY created_at ASC, feature_id ASC
    LIMIT ?`;
  params.push(limit);
  return db.prepare(sql).all(...params).map(publicFeature);
}

/** 校验引用的文档存在（避免手册/录屏指向空气）。 */
function assertDocumentExists(db, documentId, label) {
  if (!documentId) return;
  if (!getDocument(db, documentId)) {
    throw codedError('FEATURE_DOCUMENT_NOT_FOUND', `${label}不存在：${documentId}`, 400);
  }
}

export function createFeature(db, input = {}) {
  const projectId = required(input, 'project_id', 'projectId');
  assertProjectExists(db, projectId);
  const name = required(input, 'name');
  const status = pick(input, 'status') ?? 'planned';
  if (!FEATURE_STATUSES.includes(status)) {
    throw codedError('FEATURE_STATUS_INVALID', `非法的功能状态：${status}`, 400);
  }
  const manualId = pick(input, 'manual_document_id', 'manualDocumentId') ?? null;
  const videoId = pick(input, 'demo_video_document_id', 'demoVideoDocumentId') ?? null;
  assertDocumentExists(db, manualId, '操作手册');
  assertDocumentExists(db, videoId, '录屏');

  const featureId = pick(input, 'feature_id', 'featureId') ?? newId('feat');
  const now = nowIso();
  db.prepare(`INSERT INTO features (
    feature_id, project_id, requirement_id, name, description, frontend_route,
    operation_steps, manual_document_id, demo_video_document_id, status,
    created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    featureId, projectId,
    pick(input, 'requirement_id', 'requirementId') ?? null,
    name,
    pick(input, 'description') ?? '',
    pick(input, 'frontend_route', 'frontendRoute') ?? '',
    encodeJson(pick(input, 'operation_steps', 'operationSteps') ?? []),
    manualId, videoId, status,
    pick(input, 'created_by', 'createdBy') ?? null,
    now, now,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'feature',
    object_id: featureId,
    event_type: 'feature.created',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: name,
    refs: manualId ? [manualId] : [],
  });

  return publicFeature(getFeature(db, featureId));
}

export function updateFeature(db, featureId, input = {}) {
  const row = getFeature(db, featureId);
  if (!row) throw codedError('FEATURE_NOT_FOUND', `功能不存在：${featureId}`, 404);

  const fields = [];
  const params = [];
  const set = (column, value) => { fields.push(`${column} = ?`); params.push(value); };

  if (pick(input, 'name') !== undefined) set('name', required(input, 'name'));
  if (pick(input, 'description') !== undefined) set('description', pick(input, 'description') ?? '');
  if (pick(input, 'frontend_route', 'frontendRoute') !== undefined) {
    set('frontend_route', pick(input, 'frontend_route', 'frontendRoute') ?? '');
  }
  if (pick(input, 'operation_steps', 'operationSteps') !== undefined) {
    set('operation_steps', encodeJson(pick(input, 'operation_steps', 'operationSteps') ?? []));
  }
  if (pick(input, 'requirement_id', 'requirementId') !== undefined) {
    set('requirement_id', pick(input, 'requirement_id', 'requirementId') ?? null);
  }
  if (pick(input, 'manual_document_id', 'manualDocumentId') !== undefined) {
    const manualId = pick(input, 'manual_document_id', 'manualDocumentId') ?? null;
    assertDocumentExists(db, manualId, '操作手册');
    set('manual_document_id', manualId);
  }
  if (pick(input, 'demo_video_document_id', 'demoVideoDocumentId') !== undefined) {
    const videoId = pick(input, 'demo_video_document_id', 'demoVideoDocumentId') ?? null;
    assertDocumentExists(db, videoId, '录屏');
    set('demo_video_document_id', videoId);
  }
  if (pick(input, 'status') !== undefined) {
    const status = pick(input, 'status');
    if (!FEATURE_STATUSES.includes(status)) {
      throw codedError('FEATURE_STATUS_INVALID', `非法的功能状态：${status}`, 400);
    }
    set('status', status);
  }

  if (fields.length === 0) return publicFeature(row);

  const now = nowIso();
  set('updated_at', now);
  params.push(featureId);
  db.prepare(`UPDATE features SET ${fields.join(', ')} WHERE feature_id = ?`).run(...params);

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'feature',
    object_id: featureId,
    event_type: 'feature.updated',
    actor: pick(input, 'updated_by', 'updatedBy') ?? 'system',
    occurred_at: now,
    reason: `更新功能：${pick(input, 'name') ?? row.name}`,
    refs: [],
  });

  return publicFeature(getFeature(db, featureId));
}

export function deleteFeature(db, featureId, input = {}) {
  const row = getFeature(db, featureId);
  if (!row) throw codedError('FEATURE_NOT_FOUND', `功能不存在：${featureId}`, 404);
  db.prepare('DELETE FROM features WHERE feature_id = ?').run(featureId);
  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'feature',
    object_id: featureId,
    event_type: 'feature.deleted',
    actor: pick(input, 'actor') ?? 'system',
    occurred_at: nowIso(),
    reason: `删除功能：${row.name}`,
    refs: [],
  });
  return true;
}