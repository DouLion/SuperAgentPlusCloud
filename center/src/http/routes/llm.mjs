// LLM 多模型管理路由：配置多个模型，切换当前使用哪一个。

import { setActiveLlmModel } from '../../config.mjs';
import {
  activateLlmModel,
  createLlmModel,
  deleteLlmModel,
  getDefaultLlmModel,
  getDefaultLlmModelWithSecret,
  getLlmModel,
  listLlmModels,
  updateLlmModel,
} from '../../db/llm.mjs';

/** 切换当前模型后同步到运行时，后续 AI 调用立即生效。 */
function syncActive(db) {
  const secret = getDefaultLlmModelWithSecret(db);
  setActiveLlmModel(secret
    ? {
      base_url: secret.base_url,
      api_key: secret.api_key,
      model: secret.model,
      model_id: secret.model_id,
      name: secret.name,
      timeout_ms: 30000,
    }
    : null);
  // 对外只返回脱敏版本
  return getDefaultLlmModel(db);
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/llm/models',
    handler: ({ db, url }) => ({
      items: listLlmModels(db, Object.fromEntries(url.searchParams)),
      active: getDefaultLlmModel(db),
    }),
  },
  {
    method: 'POST',
    pattern: '/llm/models',
    handler: ({ db, body, req }) => {
      const created = createLlmModel(db, { ...body, actor: req?.actor_id });
      const active = created.is_default ? syncActive(db) : getDefaultLlmModel(db);
      return { status: 201, body: { model: created, active } };
    },
  },
  {
    method: 'PATCH',
    pattern: '/llm/models/:id',
    handler: ({ db, params, body }) => {
      const updated = updateLlmModel(db, params.id, body ?? {});
      const active = updated.is_default ? syncActive(db) : getDefaultLlmModel(db);
      return { status: 200, body: { model: updated, active } };
    },
  },
  {
    method: 'POST',
    pattern: '/llm/models/:id/activate',
    handler: ({ db, params, body }) => {
      const model = activateLlmModel(db, params.id, body ?? {});
      const active = syncActive(db);
      return { status: 200, body: { model, active } };
    },
  },
  {
    method: 'DELETE',
    pattern: '/llm/models/:id',
    handler: ({ db, params, body }) => {
      const result = deleteLlmModel(db, params.id, body ?? {});
      const active = syncActive(db);
      return { status: 200, body: { ...result, active } };
    },
  },
  {
    method: 'GET',
    pattern: '/llm/active',
    handler: ({ db }) => {
      const active = getDefaultLlmModel(db);
      return { active, configured: Boolean(active) };
    },
  },
  {
    method: 'GET',
    pattern: '/llm/models/:id',
    handler: ({ db, params }) => getLlmModel(db, params.id),
  },
];
