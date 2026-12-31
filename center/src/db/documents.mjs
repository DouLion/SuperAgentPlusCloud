// 文档库：平台侧 / 项目侧的文档元数据。
//
// 边界（重要）：
//   · 文件本体存在 SAP 服务器的 documents 根目录下，库里只存相对路径与元数据；
//   · 数据库不存文件内容，所以备份、迁移都不会被大文件拖慢；
//   · 但「有哪些文档、谁写的、哪版生效、存在哪、关联哪条主干知识」必须可查。
//
// scope 决定归属：
//   platform  平台侧（国家规范、通用规范、平台手册）
//   team      团队级（至少 2 个项目验证过）
//   industry  行业知识
//   project   项目侧（实施方案、原型、论文、录屏）
//
// 版本：同一份文档更新时 version + 1，旧版 status 变 superseded，历史保留。

import { appendEvent } from './events.mjs';
import { assertProjectExists, getProject } from './projects.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick, required } from './json.mjs';
import { SHARED_ASSET_SCOPE_FILTER, resolveAssetProjectId } from './platform-project.mjs';

export const DOCUMENT_SCOPES = ['platform', 'team', 'industry', 'project'];
export const DOCUMENT_CATEGORIES = [
  'guidance',       // 国家/行业下发的指导文档、规范
  'implementation', // 实施方案
  'prototype',      // 原型设计手稿
  'diagram',        // 流程图、架构图
  'paper',          // 公开论文
  'manual',         // 操作手册
  'demo_video',     // 功能录屏
  'schema',         // 数据库表结构说明
  'other',
];
export const DOCUMENT_STATUSES = ['draft', 'published', 'superseded', 'retired'];

/** 需要 project_id 的 scope。 */
function requiresProject(scope) {
  return scope === 'project';
}

/** 校验 scope 与 project_id 的搭配。 */
function normalizeScope(input) {
  const scope = pick(input, 'scope') ?? 'project';
  if (!DOCUMENT_SCOPES.includes(scope)) {
    throw codedError('DOCUMENT_SCOPE_INVALID', `非法的文档范围：${scope}`, 400);
  }
  const projectId = pick(input, 'project_id', 'projectId') ?? null;
  if (requiresProject(scope) && !projectId) {
    throw codedError('DOCUMENT_PROJECT_REQUIRED', '项目侧文档必须指定 project_id', 400);
  }
  if (!requiresProject(scope) && projectId) {
    // 平台侧文档允许挂一个「来源项目」便于追溯，但不强制。
    return { scope, projectId };
  }
  return { scope, projectId };
}

/** 对外视图：JSON 字段解开，布尔转好。 */
export function publicDocument(row) {
  if (!row) return null;
  return {
    document_id: row.document_id,
    scope: row.scope,
    project_id: row.project_id,
    category: row.category,
    title: row.title,
    summary: row.summary || '',
    file_path: row.file_path || null,
    file_name: row.file_name || null,
    file_size: row.file_size ?? null,
    mime: row.mime || null,
    digest: row.digest || null,
    source_url: row.source_url || null,
    version: row.version,
    status: row.status,
    tags: decodeJson(row.tags, []),
    related_item_ids: decodeJson(row.related_item_ids, []),
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    published_at: row.published_at,
    supersedes: row.supersedes,
  };
}

export function getDocument(db, documentId) {
  return db.prepare('SELECT * FROM documents WHERE document_id = ?').get(String(documentId || '')) ?? null;
}

/**
 * 列文档。
 * @param {object} db
 * @param {{scope?: string, project_id?: string, category?: string, status?: string,
 *          q?: string, tag?: string, limit?: number}} [query]
 */
export function listDocuments(db, query = {}) {
  const where = [];
  const params = [];
  const scope = pick(query, 'scope');
  if (scope) {
    if (!DOCUMENT_SCOPES.includes(scope)) {
      throw codedError('DOCUMENT_SCOPE_INVALID', `非法的文档范围：${scope}`, 400);
    }
    where.push('scope = ?');
    params.push(scope);
  }
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    // 归属之外还要看得到平台/团队/行业级共享文档（dmem_ec91c2f9）。
    where.push(`(project_id = ? OR ${SHARED_ASSET_SCOPE_FILTER})`);
    params.push(String(projectId));
  }
  const category = pick(query, 'category');
  if (category) {
    if (!DOCUMENT_CATEGORIES.includes(category)) {
      throw codedError('DOCUMENT_CATEGORY_INVALID', `非法的文档分类：${category}`, 400);
    }
    where.push('category = ?');
    params.push(category);
  }
  const status = pick(query, 'status');
  if (status) { where.push('status = ?'); params.push(String(status)); }
  const q = String(pick(query, 'q') ?? '').trim();
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const tag = String(pick(query, 'tag') ?? '').trim();
  if (tag) {
    // tags 是 JSON 文本，用 LIKE 做粗筛，结果再在内存里精确过滤。
    where.push('tags LIKE ?');
    params.push(`%"${tag}"%`);
  }

  const limit = Math.min(Number(pick(query, 'limit') ?? 100) || 100, 500);
  const sql = `SELECT * FROM documents
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY updated_at DESC, document_id DESC
    LIMIT ?`;
  params.push(limit);

  let rows = db.prepare(sql).all(...params).map(publicDocument);
  if (tag) rows = rows.filter((row) => row.tags.includes(tag));
  return rows;
}

/** 统计：给概览页用。 */
export function countDocuments(db, scope = null) {
  const row = scope
    ? db.prepare('SELECT COUNT(*) AS n FROM documents WHERE scope = ?').get(scope)
    : db.prepare('SELECT COUNT(*) AS n FROM documents').get();
  return Number(row?.n ?? 0);
}

/** 校验文件路径：不能跳出 documents 根目录。 */
export function validateDocumentPath(filePath) {
  const value = String(filePath ?? '').trim().replace(/\\/g, '/');
  if (!value) return null;
  if (value.startsWith('/') || /^[a-z]:/i.test(value)) {
    throw codedError('DOCUMENT_PATH_INVALID', '文档路径必须是相对路径（相对 documents 根目录）', 400);
  }
  const parts = value.split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part === '.')) {
    throw codedError('DOCUMENT_PATH_INVALID', '文档路径不能包含 . 或 ..', 400);
  }
  return parts.join('/');
}

export function createDocument(db, input = {}) {
  const { scope, projectId } = normalizeScope(input);
  // 平台/团队/行业级资产也要有归属项目（events 外键要求），默认挂系统项目。
  const ownerProjectId = resolveAssetProjectId(db, { scope, project_id: projectId });
  assertProjectExists(db, ownerProjectId);
  const category = pick(input, 'category') ?? 'other';
  if (!DOCUMENT_CATEGORIES.includes(category)) {
    throw codedError('DOCUMENT_CATEGORY_INVALID', `非法的文档分类：${category}`, 400);
  }
  const title = required(input, 'title');
  const filePath = validateDocumentPath(pick(input, 'file_path', 'filePath'));
  const sourceUrl = pick(input, 'source_url', 'sourceUrl') ?? null;
  if (!filePath && !sourceUrl) {
    throw codedError('DOCUMENT_SOURCE_REQUIRED', '文档必须有文件路径或来源链接', 400);
  }

  const documentId = pick(input, 'document_id', 'documentId') ?? newId('doc');
  const now = nowIso();
  const status = pick(input, 'status') ?? 'draft';
  if (!DOCUMENT_STATUSES.includes(status)) {
    throw codedError('DOCUMENT_STATUS_INVALID', `非法的文档状态：${status}`, 400);
  }

  db.prepare(`INSERT INTO documents (
    document_id, scope, project_id, category, title, summary,
    file_path, file_name, file_size, mime, digest, source_url,
    version, status, tags, related_item_ids,
    created_by, created_at, updated_at, published_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    documentId, scope, ownerProjectId, category, title,
    pick(input, 'summary') ?? '',
    filePath, pick(input, 'file_name', 'fileName') ?? (filePath ? filePath.split('/').pop() : null),
    Number.isFinite(Number(pick(input, 'file_size', 'fileSize'))) ? Number(pick(input, 'file_size', 'fileSize')) : null,
    pick(input, 'mime') ?? null,
    pick(input, 'digest') ?? null,
    sourceUrl,
    1, status,
    encodeJson(pick(input, 'tags') ?? []),
    encodeJson(pick(input, 'related_item_ids', 'relatedItemIds') ?? []),
    pick(input, 'created_by', 'createdBy') ?? null,
    now, now,
    status === 'published' ? now : null,
  );

  appendEvent(db, {
    project_id: ownerProjectId,
    object_type: 'document',
    object_id: documentId,
    event_type: 'document.created',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: `${title}（${scope}/${category}）`,
    refs: filePath ? [filePath] : (sourceUrl ? [sourceUrl] : []),
  });

  return publicDocument(getDocument(db, documentId));
}

export function updateDocument(db, documentId, input = {}) {
  const row = getDocument(db, documentId);
  if (!row) throw codedError('DOCUMENT_NOT_FOUND', `文档不存在：${documentId}`, 404);

  const fields = [];
  const params = [];
  const set = (column, value) => { fields.push(`${column} = ?`); params.push(value); };

  if (pick(input, 'title') !== undefined) set('title', required(input, 'title'));
  if (pick(input, 'summary') !== undefined) set('summary', pick(input, 'summary') ?? '');
  if (pick(input, 'category') !== undefined) {
    const category = pick(input, 'category');
    if (!DOCUMENT_CATEGORIES.includes(category)) {
      throw codedError('DOCUMENT_CATEGORY_INVALID', `非法的文档分类：${category}`, 400);
    }
    set('category', category);
  }
  if (pick(input, 'file_path', 'filePath') !== undefined) {
    set('file_path', validateDocumentPath(pick(input, 'file_path', 'filePath')));
  }
  if (pick(input, 'file_name', 'fileName') !== undefined) set('file_name', pick(input, 'file_name', 'fileName'));
  if (pick(input, 'file_size', 'fileSize') !== undefined) {
    const size = Number(pick(input, 'file_size', 'fileSize'));
    set('file_size', Number.isFinite(size) ? size : null);
  }
  if (pick(input, 'mime') !== undefined) set('mime', pick(input, 'mime'));
  if (pick(input, 'digest') !== undefined) set('digest', pick(input, 'digest'));
  if (pick(input, 'source_url', 'sourceUrl') !== undefined) set('source_url', pick(input, 'source_url', 'sourceUrl'));
  if (pick(input, 'tags') !== undefined) set('tags', encodeJson(pick(input, 'tags') ?? []));
  if (pick(input, 'related_item_ids', 'relatedItemIds') !== undefined) {
    set('related_item_ids', encodeJson(pick(input, 'related_item_ids', 'relatedItemIds') ?? []));
  }

  if (pick(input, 'status') !== undefined) {
    const status = pick(input, 'status');
    if (!DOCUMENT_STATUSES.includes(status)) {
      throw codedError('DOCUMENT_STATUS_INVALID', `非法的文档状态：${status}`, 400);
    }
    set('status', status);
    if (status === 'published') set('published_at', nowIso());
  }

  if (fields.length === 0) return publicDocument(row);

  const now = nowIso();
  set('updated_at', now);
  params.push(documentId);
  db.prepare(`UPDATE documents SET ${fields.join(', ')} WHERE document_id = ?`).run(...params);

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'document',
    object_id: documentId,
    event_type: 'document.updated',
    actor: pick(input, 'updated_by', 'updatedBy') ?? 'system',
    occurred_at: now,
    reason: `更新文档：${pick(input, 'title') ?? row.title}`,
    refs: [],
  });

  return publicDocument(getDocument(db, documentId));
}

/**
 * 发布新版本：旧版 superseded，新版 published。
 * 文档版本不覆盖历史（与「禁止静默覆盖历史」的约定一致）。
 */
export function publishDocumentVersion(db, documentId, input = {}) {
  const row = getDocument(db, documentId);
  if (!row) throw codedError('DOCUMENT_NOT_FOUND', `文档不存在：${documentId}`, 404);
  if (row.status === 'retired') {
    throw codedError('DOCUMENT_RETIRED', '已归档的文档不能再发新版本', 409);
  }

  const now = nowIso();
  const nextId = pick(input, 'document_id', 'documentId') ?? newId('doc');
  const filePath = pick(input, 'file_path', 'filePath') !== undefined
    ? validateDocumentPath(pick(input, 'file_path', 'filePath'))
    : row.file_path;

  db.prepare('UPDATE documents SET status = ?, updated_at = ? WHERE document_id = ?')
    .run('superseded', now, documentId);

  db.prepare(`INSERT INTO documents (
    document_id, scope, project_id, category, title, summary,
    file_path, file_name, file_size, mime, digest, source_url,
    version, status, tags, related_item_ids,
    created_by, created_at, updated_at, published_at, supersedes
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    nextId, row.scope, row.project_id,
    pick(input, 'category') ?? row.category,
    pick(input, 'title') ?? row.title,
    pick(input, 'summary') ?? row.summary,
    filePath,
    pick(input, 'file_name', 'fileName') ?? row.file_name,
    pick(input, 'file_size', 'fileSize') ?? row.file_size,
    pick(input, 'mime') ?? row.mime,
    pick(input, 'digest') ?? row.digest,
    pick(input, 'source_url', 'sourceUrl') ?? row.source_url,
    Number(row.version) + 1,
    'published',
    encodeJson(pick(input, 'tags') ?? decodeJson(row.tags, [])),
    encodeJson(pick(input, 'related_item_ids', 'relatedItemIds') ?? decodeJson(row.related_item_ids, [])),
    pick(input, 'created_by', 'createdBy') ?? row.created_by,
    now, now, now, documentId,
  );

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'document',
    object_id: nextId,
    event_type: 'document.published',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: `${pick(input, 'title') ?? row.title} v${Number(row.version) + 1}`,
    refs: [documentId],
  });

  return publicDocument(getDocument(db, nextId));
}

/** 删除：只允许删 draft，已发布的要 retire 而不是删（保留历史）。 */
export function deleteDocument(db, documentId, input = {}) {
  const row = getDocument(db, documentId);
  if (!row) throw codedError('DOCUMENT_NOT_FOUND', `文档不存在：${documentId}`, 404);
  if (row.status !== 'draft') {
    throw codedError('DOCUMENT_NOT_DELETABLE', '只有草稿可以删除；已发布的文档请改为 retired', 409);
  }
  db.prepare('DELETE FROM documents WHERE document_id = ?').run(documentId);
  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'document',
    object_id: documentId,
    event_type: 'document.deleted',
    actor: pick(input, 'actor') ?? 'system',
    occurred_at: nowIso(),
    reason: `删除草稿文档：${row.title}`,
    refs: [],
  });
  return true;
}
