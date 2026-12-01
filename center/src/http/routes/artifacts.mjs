// 项目制品 HTTP 路由（T13）：版本、发布、校验与同源文档。

import {
  artifactReferences,
  createArtifact,
  getArtifact,
  listArtifacts,
  publishArtifact,
  retireArtifact,
} from '../../db/artifacts.mjs';
import { activeConventionRules, renderOpenApiHtml, validateOpenApi } from '../../contracts/openapi.mjs';
import { addImpact, countPendingImpacts, listImpacts } from '../../db/impacts.mjs';
import { assertCan, assertProjectRole, stampActorType } from '../../auth/policy.mjs';

function requireArtifact(db, id) {
  const artifact = getArtifact(db, id);
  if (!artifact) return { status: 404, body: { error: `制品不存在：${id}` } };
  return artifact;
}

function validateContract(db, artifact) {
  if (artifact.type !== 'api_contract') {
    return {
      valid: true, meaning: 'format_only',
      counts: { must: 0, should: 0, preference: 0 }, violations: [], operations: [],
    };
  }
  // meaning=format_only：只证明「格式合规、未违反团队约定」，不证明「下游真的需要这些字段」。
  return {
    ...validateOpenApi(artifact.content, activeConventionRules(db, artifact.project_id)),
    meaning: 'format_only',
  };
}

export const ROUTES = [
  {
    method: 'GET', pattern: '/artifacts',
    handler: ({ db, url }) => listArtifacts(db, Object.fromEntries(url.searchParams)),
  },
  {
    method: 'POST', pattern: '/artifacts',
    handler: ({ db, body }) => ({ status: 201, body: createArtifact(db, body) }),
  },
  {
    method: 'GET', pattern: '/artifacts/:id',
    handler: ({ db, params }) => requireArtifact(db, params.id),
  },
  {
    method: 'GET', pattern: '/artifacts/:id/references',
    handler: ({ db, params }) => artifactReferences(db, params.id),
  },
  {
    method: 'GET', pattern: '/artifacts/:id/validate',
    handler: ({ db, params }) => {
      const artifact = getArtifact(db, params.id);
      if (!artifact) return { status: 404, body: { error: `制品不存在：${params.id}` } };
      return validateContract(db, artifact);
    },
  },
  {
    method: 'POST', pattern: '/artifacts/:id/publish',
    handler: ({ db, params, body, req }) => {
      const artifact = getArtifact(db, params.id);
      if (!artifact) return { status: 404, body: { error: `制品不存在：${params.id}` } };
      const auth = assertCan(db, req, 'artifact.publish', { project_id: artifact.project_id });
      assertProjectRole(db, auth, 'artifact.publish', { project_id: artifact.project_id });
      const validation = validateContract(db, artifact);
      if (!validation.valid) {
        return {
          status: 422,
          body: {
            error: `契约存在 ${validation.counts.must} 条 must 违规，不能发布`,
            code: 'CONTRACT_VALIDATION_FAILED',
            validation,
          },
        };
      }
      const payload = { ...body };
      if (!payload.published_by && !payload.publishedBy && auth.actor) {
        payload.published_by = auth.actor.display_name;
      }
      if (!payload.reason) payload.reason = '发布制品';
      const published = publishArtifact(db, params.id, payload);
      stampActorType(db, 'artifacts', 'artifact_id', params.id, auth.actor_type);
      const impactsCreated = countPendingImpacts(db, 'artifact', params.id);
      return {
        status: 200,
        body: {
          artifact: { ...published, published_actor_type: auth.actor_type },
          validation,
          impacts_created: impactsCreated,
        },
      };
    },
  },
  {
    method: 'GET', pattern: '/artifacts/:id/impacts',
    handler: ({ db, params, url }) => {
      const artifact = getArtifact(db, params.id);
      if (!artifact) return { status: 404, body: { error: `制品不存在：${params.id}` } };
      const query = { source_type: 'artifact', source_id: params.id };
      for (const key of ['assessment_status', 'target_type']) {
        const value = url.searchParams.get(key);
        if (value) query[key] = value;
      }
      return listImpacts(db, query);
    },
  },
  {
    method: 'POST', pattern: '/artifacts/:id/impacts',
    handler: ({ db, params, body }) => {
      const artifact = getArtifact(db, params.id);
      if (!artifact) return { status: 404, body: { error: `制品不存在：${params.id}` } };
      return {
        status: 201,
        body: addImpact(db, { ...body, source_type: 'artifact', source_id: params.id }),
      };
    },
  },
  {
    method: 'POST', pattern: '/artifacts/:id/retire',
    handler: ({ db, params, body }) => ({ status: 200, body: retireArtifact(db, params.id, body) }),
  },
  {
    method: 'GET', pattern: '/artifacts/:id/document',
    handler: ({ db, params }) => {
      const artifact = getArtifact(db, params.id);
      if (!artifact) return { status: 404, body: { error: `制品不存在：${params.id}` } };
      if (artifact.type !== 'api_contract') {
        return { status: 400, body: { error: '只有 api_contract 可渲染接口文档' } };
      }
      const validation = validateContract(db, artifact);
      return {
        status: 200,
        raw: renderOpenApiHtml(artifact.content, validation),
        content_type: 'text/html; charset=utf-8',
        headers: { 'cache-control': 'no-cache' },
      };
    },
  },
];
