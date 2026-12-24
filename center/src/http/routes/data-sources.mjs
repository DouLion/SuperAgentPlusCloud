// 项目数据源路由：AI 助手能查哪些业务数据、怎么查。
//
// - 数据源（连接信息）只有人能改；模型只能看到脱敏后的动作列表。
// - 查询由 Center 服务端发起，只允许白名单里的 endpoint。

import { assertCan } from '../../auth/policy.mjs';
import {
  createDataEndpoint,
  createDataSource,
  deleteDataEndpoint,
  deleteDataSource,
  getDataEndpoint,
  listDataEndpoints,
  listDataSources,
  publicDataEndpoint,
  updateDataEndpoint,
  updateDataSource,
} from '../../db/data-sources.mjs';
import { describeDataEndpoints, executeDataQuery } from '../../ai/data-query.mjs';
import { listDbSourcesForMcp } from '../../db/data-sources.mjs';
import { mcpSecret } from '../../config.mjs';

function requireProjectId(value) {
  const projectId = String(value ?? '').trim();
  if (!projectId) {
    return { status: 400, body: { ok: false, code: 'PROJECT_REQUIRED', error: '缺少 project_id' } };
  }
  return projectId;
}

function guard(db, req, projectId) {
  return assertCan(db, req, 'project.update', { project_id: projectId });
}

function badRequest(code, error) {
  return { status: 400, body: { ok: false, code, error } };
}

export const ROUTES = [
  {
    // 内部接口：给 MCP 进程下发数据库连接信息（含密码），只有共享密钥能读。
    method: 'GET',
    pattern: '/ai/data/db-sources',
    handler: ({ url, db, req }) => {
      // 内部接口：只有带着共享密钥的 MCP 进程能读（普通前端拿不到密码）
      const presented = String(req?.headers?.['x-sap-mcp-secret'] || '').trim();
      if (!presented || presented !== mcpSecret()) {
        return { status: 403, body: { ok: false, code: 'MCP_SECRET_INVALID', error: '内部接口需要 MCP 共享密钥' } };
      }
      // project_id 可省略：只给 source_id 时按 ID 找（MCP 侧可能只记得 source_id）
      const projectId = String(
        url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? '',
      ).trim() || null;
      return { sources: listDbSourcesForMcp(db, projectId) };
    },
  },
  {
    // 这个项目能查什么（给人看，也给模型看）
    method: 'GET',
    pattern: '/ai/data/endpoints',
    handler: ({ url, db }) => {
      const projectId = requireProjectId(url.searchParams.get('project_id') ?? url.searchParams.get('projectId'));
      if (typeof projectId === 'object') return projectId;
      return {
        endpoints: describeDataEndpoints(db, projectId),
        sources: listDataSources(db, projectId),
      };
    },
  },
  {
    // 真正执行一次查询（服务端发起，模型只给动作名和参数）
    method: 'POST',
    pattern: '/ai/data/query',
    handler: async ({ body, db }) => {
      const projectId = requireProjectId(body?.project_id ?? body?.projectId);
      if (typeof projectId === 'object') return projectId;
      const endpoint = String(body?.endpoint ?? '').trim();
      if (!endpoint) return badRequest('DATA_ENDPOINT_REQUIRED', '请给 endpoint（先用 GET /ai/data/endpoints 看可用动作）');
      const result = await executeDataQuery(db, projectId, endpoint, body?.params ?? {});
      return { status: result.ok ? 200 : 502, body: result };
    },
  },
  {
    method: 'GET',
    pattern: '/ai/data/sources',
    handler: ({ url, db }) => {
      const projectId = requireProjectId(url.searchParams.get('project_id') ?? url.searchParams.get('projectId'));
      if (typeof projectId === 'object') return projectId;
      return { sources: listDataSources(db, projectId), endpoints: listDataEndpoints(db, projectId) };
    },
  },
  {
    method: 'POST',
    pattern: '/ai/data/sources',
    handler: ({ body, db, req }) => {
      const projectId = requireProjectId(body?.project_id ?? body?.projectId);
      if (typeof projectId === 'object') return projectId;
      guard(db, req, projectId);
      return { status: 201, body: createDataSource(db, { ...body, project_id: projectId }) };
    },
  },
  {
    method: 'PATCH',
    pattern: '/ai/data/sources/:id',
    handler: ({ params, body, db, req }) => {
      const row = db.prepare('SELECT project_id FROM project_data_sources WHERE source_id = ?').get(params.id);
      if (!row) return { status: 404, body: { ok: false, code: 'DATA_SOURCE_NOT_FOUND', error: `数据源不存在：${params.id}` } };
      guard(db, req, row.project_id);
      return updateDataSource(db, params.id, { ...body, actor: 'human' });
    },
  },
  {
    method: 'DELETE',
    pattern: '/ai/data/sources/:id',
    handler: ({ params, db, req }) => {
      const row = db.prepare('SELECT project_id FROM project_data_sources WHERE source_id = ?').get(params.id);
      if (!row) return { status: 404, body: { ok: false, code: 'DATA_SOURCE_NOT_FOUND', error: `数据源不存在：${params.id}` } };
      guard(db, req, row.project_id);
      return deleteDataSource(db, params.id);
    },
  },
  {
    method: 'POST',
    pattern: '/ai/data/sources/:id/endpoints',
    handler: ({ params, body, db, req }) => {
      const source = db.prepare('SELECT project_id FROM project_data_sources WHERE source_id = ?').get(params.id);
      if (!source) return { status: 404, body: { ok: false, code: 'DATA_SOURCE_NOT_FOUND', error: `数据源不存在：${params.id}` } };
      guard(db, req, source.project_id);
      return { status: 201, body: createDataEndpoint(db, { ...body, source_id: params.id }) };
    },
  },
  {
    method: 'PATCH',
    pattern: '/ai/data/endpoints/:id',
    handler: ({ params, body, db, req }) => {
      const row = getDataEndpoint(db, params.id);
      if (!row) return { status: 404, body: { ok: false, code: 'DATA_ENDPOINT_NOT_FOUND', error: `数据动作不存在：${params.id}` } };
      guard(db, req, row.project_id);
      return updateDataEndpoint(db, params.id, body ?? {});
    },
  },
  {
    method: 'DELETE',
    pattern: '/ai/data/endpoints/:id',
    handler: ({ params, db, req }) => {
      const row = getDataEndpoint(db, params.id);
      if (!row) return { status: 404, body: { ok: false, code: 'DATA_ENDPOINT_NOT_FOUND', error: `数据动作不存在：${params.id}` } };
      guard(db, req, row.project_id);
      return deleteDataEndpoint(db, params.id);
    },
  },
  {
    method: 'GET',
    pattern: '/ai/data/endpoints/:id',
    handler: ({ params, db }) => {
      const row = getDataEndpoint(db, params.id);
      if (!row) return { status: 404, body: { ok: false, code: 'DATA_ENDPOINT_NOT_FOUND', error: `数据动作不存在：${params.id}` } };
      return publicDataEndpoint(row);
    },
  },
];
