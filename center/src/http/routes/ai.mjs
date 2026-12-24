// Center HTTP 路由：AI 建议（T8/T14）。
// 所有 AI 调用先生成建议；T14 编排须具名人工采纳后才创建 draft Artifact 与 open Tasks。

import { aiConfigured, llmConfig } from '../../config.mjs';
import { getRequirement } from '../../db/requirements.mjs';
import { getTrunkChange } from '../../db/changes.mjs';
import { listAiSuggestions } from '../../db/ai.mjs';
import {
  proposeTasks,
  suggestAssessment,
  suggestImpacts,
} from '../../ai/advisor.mjs';
import {
  adoptContractOrchestration,
  suggestContractOrchestration,
} from '../../ai/contract-orchestration.mjs';
import { adoptJudgments, suggestJudgments } from '../../ai/judgments.mjs';
import {
  briefRequirement,
  chatWithMemory,
  findRequirementsByMemory,
} from '../../ai/memory-assist.mjs';
import {
  adoptAgentDraft,
  listAgentDrafts,
} from '../../ai/agent-tools.mjs';
import { bearerToken } from '../../auth/policy.mjs';
import { actorIdForRequest } from '../../protocol/idempotency.mjs';

/** 构造 404 响应。 */
function notFound(label, id) {
  return { status: 404, body: { ok: false, error: `${label}不存在：${id}` } };
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/ai/health',
    handler: () => {
      const { base_url: baseUrl, model } = llmConfig();
      return { configured: aiConfigured(), model, base_url: baseUrl };
    },
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/advice',
    handler: async ({ params, db }) => {
      if (!getRequirement(db, params.id)) return notFound('需求', params.id);
      return { status: 201, body: await suggestAssessment(db, params.id) };
    },
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/plan',
    handler: async ({ params, db }) => {
      if (!getRequirement(db, params.id)) return notFound('需求', params.id);
      return { status: 201, body: await proposeTasks(db, params.id) };
    },
  },
  {
    method: 'POST',
    pattern: '/trunk-changes/:id/advice',
    handler: async ({ params, db }) => {
      if (!getTrunkChange(db, params.id)) return notFound('主干变更', params.id);
      return { status: 201, body: await suggestImpacts(db, params.id) };
    },
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/orchestrate',
    handler: async ({ params, body, db }) => {
      if (!getRequirement(db, params.id)) return notFound('需求', params.id);
      return { status: 201, body: await suggestContractOrchestration(db, params.id, body) };
    },
  },
  {
    method: 'POST',
    pattern: '/ai/suggestions/:id/adopt-orchestration',
    handler: ({ params, body, db }) => ({
      status: 201,
      body: adoptContractOrchestration(db, params.id, body),
    }),
  },
  {
    method: 'POST',
    pattern: '/requirements/:id/judgment-drafts',
    handler: async ({ params, db }) => {
      if (!getRequirement(db, params.id)) return notFound('需求', params.id);
      return { status: 201, body: await suggestJudgments(db, params.id) };
    },
  },
  {
    method: 'POST',
    pattern: '/ai/suggestions/:id/adopt-judgments',
    handler: ({ params, body, db }) => ({
      status: 201,
      body: adoptJudgments(db, params.id, body ?? {}),
    }),
  },
  {
    // 记忆协同：新接手的人一键拿到带出处的接手简报（谁提的/做了什么/还缺什么）。
    method: 'POST',
    pattern: '/requirements/:id/memory-brief',
    handler: async ({ params, db }) => {
      if (!getRequirement(db, params.id)) return notFound('需求', params.id);
      return { status: 201, body: await briefRequirement(db, params.id) };
    },
  },
  {
    // 记忆协同：用自然语言找回已存在的需求。候选检索不依赖模型；模型判断后落建议。
    method: 'POST',
    pattern: '/memory/assist/find',
    handler: async ({ body, db }) => {
      const result = await findRequirementsByMemory(db, body ?? {});
      return { status: result.ai_used ? 201 : 200, body: result };
    },
  },
  {
    // 记忆协同：多轮对话（与配置的模型交互），只基于相关记忆回答并给引用，不改业务状态。
    method: 'POST',
    pattern: '/memory/assist/chat',
    handler: async ({ body, db, req }) => {
      // 把当前请求的身份透传给 MCP 工具服务：工具按当前用户的权限读取
      const token = bearerToken(req);
      const actorId = actorIdForRequest(db, req);
      return {
        status: 201,
        body: await chatWithMemory(db, body ?? {}, { token: token || undefined, actorId }),
      };
    },
  },
  {
    // AI 助手待确认草稿：操作手册 / 需求草稿。只列当前项目，最多 50 条。
    method: 'GET',
    pattern: '/ai/agent/drafts',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id')
        ?? url.searchParams.get('projectId')
        ?? '';
      return { drafts: listAgentDrafts(db, projectId) };
    },
  },
  {
    // 采纳草稿：人确认后才写制品 / 建需求。
    method: 'POST',
    pattern: '/ai/agent/drafts/:id/adopt',
    handler: ({ params, body, db, req }) => {
      const projectId = String(body?.project_id ?? body?.projectId ?? '').trim();
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'PROJECT_REQUIRED', error: '缺少 project_id' } };
      }
      const actorId = actorIdForRequest(db, req);
      return {
        status: 201,
        body: adoptAgentDraft(db, projectId, params.id, actorId === 'legacy' ? null : actorId),
      };
    },
  },
  {
    method: 'GET',
    pattern: '/ai/suggestions',
    handler: ({ url, db }) => {
      const query = {};
      for (const key of ['project_id', 'requirement_id', 'change_id', 'kind']) {
        const value = url.searchParams.get(key);
        if (value) query[key] = value;
      }
      return listAiSuggestions(db, query);
    },
  },
];
