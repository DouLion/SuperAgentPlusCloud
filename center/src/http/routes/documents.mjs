// Center HTTP 路由：文档库（平台侧 / 项目侧）。
//
// GET    /documents                列文档（scope / project_id / category / status / q / tag）
// POST   /documents                登记文档
// GET    /documents/:id            单个文档
// PATCH  /documents/:id            更新元数据
// POST   /documents/:id/publish    发布新版本（旧版 superseded）
// DELETE /documents/:id            删除草稿（已发布的要 retire）
//
// 路由注册由 server.mjs 统一完成。

import {
  createDocument,
  deleteDocument,
  getDocument,
  listDocuments,
  publicDocument,
  publishDocumentVersion,
  updateDocument,
} from '../../db/documents.mjs';
import {
  mimeFromName,
  readDocumentFile,
  removeDocumentFile,
  saveDocumentFile,
} from '../../db/document-files.mjs';
import { resolveRequestActor } from '../../auth/policy.mjs';

function withActor(db, req, body) {
  const payload = { ...(body ?? {}) };
  const auth = resolveRequestActor(db, req);
  if (auth?.actor && !payload.created_by && !payload.createdBy) {
    payload.created_by = auth.actor.actor_id;
  }
  if (auth?.actor && !payload.updated_by && !payload.updatedBy) {
    payload.updated_by = auth.actor.actor_id;
  }
  return payload;
}

function queryOf(url) {
  const get = (key) => url.searchParams.get(key) ?? undefined;
  return {
    scope: get('scope'),
    project_id: get('project_id'),
    category: get('category'),
    status: get('status'),
    q: get('q'),
    tag: get('tag'),
    limit: get('limit') ? Number(get('limit')) : undefined,
  };
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/documents',
    handler: ({ url, db }) => ({ documents: listDocuments(db, queryOf(url)) }),
  },
  {
    method: 'POST',
    pattern: '/documents',
    handler: ({ body, db, req }) => createDocument(db, withActor(db, req, body)),
  },
  {
    method: 'GET',
    pattern: '/documents/:id',
    handler: ({ params, db }) => {
      const row = getDocument(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `文档不存在：${params.id}`, code: 'DOCUMENT_NOT_FOUND' } };
      }
      return publicDocument(row);
    },
  },
  {
    method: 'PATCH',
    pattern: '/documents/:id',
    handler: ({ params, body, db, req }) => updateDocument(db, params.id, withActor(db, req, body)),
  },
  {
    method: 'POST',
    pattern: '/documents/:id/publish',
    handler: ({ params, body, db, req }) => publishDocumentVersion(db, params.id, withActor(db, req, body)),
  },
  {
    method: 'DELETE',
    pattern: '/documents/:id',
    handler: ({ params, body, db, req }) => {
      const payload = { ...(body ?? {}) };
      const auth = resolveRequestActor(db, req);
      if (auth?.actor && !payload.actor) payload.actor = auth.actor.actor_id;
      return { ok: deleteDocument(db, params.id, payload) };
    },
  },
  {
    // 上传文件：body 里的 content_base64（见 db/document-files.mjs 的说明）。
    // 保存后自动把 file_path / file_name / file_size / mime / digest 写回文档记录。
    method: 'POST',
    pattern: '/documents/:id/file',
    handler: async ({ params, body, db, req }) => {
      const row = getDocument(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `文档不存在：${params.id}`, code: 'DOCUMENT_NOT_FOUND' } };
      }
      const encoded = body?.content_base64 ?? body?.contentBase64;
      if (typeof encoded !== 'string' || encoded.trim() === '') {
        return {
          status: 400,
          body: { ok: false, error: '缺少 content_base64', code: 'DOCUMENT_FILE_REQUIRED' },
        };
      }
      const buffer = Buffer.from(encoded, 'base64');
      const fileName = body?.file_name ?? body?.fileName ?? row.file_name ?? `document-${row.document_id}.bin`;
      const saved = await saveDocumentFile({
        scope: row.scope,
        project_id: row.project_id,
        document_id: row.document_id,
        version: row.version,
        file_name: fileName,
        buffer,
      });

      const auth = resolveRequestActor(db, req);
      const updated = updateDocument(db, row.document_id, {
        file_path: saved.file_path,
        file_name: saved.file_name,
        file_size: saved.file_size,
        mime: saved.mime,
        digest: saved.digest,
        updated_by: auth?.actor?.actor_id,
      });
      return { ...updated, file_saved: true };
    },
  },
  {
    // 下载文件：直接返回原始字节。
    method: 'GET',
    pattern: '/documents/:id/file',
    handler: async ({ params, db }) => {
      const row = getDocument(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `文档不存在：${params.id}`, code: 'DOCUMENT_NOT_FOUND' } };
      }
      if (!row.file_path) {
        return {
          status: 404,
          body: { ok: false, error: '该文档没有本地文件（可能只有来源链接）', code: 'DOCUMENT_FILE_MISSING' },
        };
      }
      const { buffer } = await readDocumentFile(row.file_path);
      return {
        raw: buffer,
        headers: {
          'content-type': row.mime || mimeFromName(row.file_name || row.file_path),
          'content-length': String(buffer.length),
          'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(row.file_name || 'document')}`,
        },
      };
    },
  },
  {
    // 删除文件（只删磁盘文件，文档记录保留）。
    method: 'DELETE',
    pattern: '/documents/:id/file',
    handler: async ({ params, db }) => {
      const row = getDocument(db, params.id);
      if (!row) {
        return { status: 404, body: { ok: false, error: `文档不存在：${params.id}`, code: 'DOCUMENT_NOT_FOUND' } };
      }
      const removed = await removeDocumentFile(row.file_path);
      return { ok: removed };
    },
  },
];
