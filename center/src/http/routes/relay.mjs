// 模型中转站：OpenAI 兼容的 /v1/chat/completions 代理。
//
// 三道校验（任何一道不过都不转发）：
//   1. 凭据有效：Authorization: Bearer sap_xxx → 成员存在且 active
//   2. 模型授权：该成员被授权使用这个模型（管理员放行）
//   3. 来源管控：成员 IP 在白名单内（首次自动登记）
//
// 每次调用写 llm_usage_logs，供「令牌」页统计与滥用追溯。

import { getLlmModel, findLlmModelByName, listLlmModels } from '../../db/llm.mjs';
import { findActorByToken } from '../../db/actors.mjs';
import { assertModelAllowed } from '../../db/llm-grants.mjs';
import { detectIpAnomaly, recordUsage } from '../../db/actor-ips.mjs';
import { newId, nowIso } from '../../db/json.mjs';
import { Readable } from 'node:stream';

/** 从请求里取 bearer token；兼容 X-Api-Key 头（中转站客户端常用）。 */
function bearer(req) {
  const raw = req?.headers?.authorization || req?.headers?.Authorization || '';
  const match = String(raw).match(/^Bearer\s+(.+)$/i);
  if (match) return match[1].trim();
  const apiKey = req?.headers?.['x-api-key'] || req?.headers?.['X-Api-Key'] || '';
  return String(apiKey).trim();
}

/** 客户端真实 IP：优先 X-Forwarded-For，其次直连地址。 */
function clientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'] || req?.headers?.['X-Forwarded-For'];
  if (forwarded) {
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const first = String(raw).split(/[\s,]+/).filter(Boolean)[0] ?? '';
    if (first) return first;
  }
  const socketIp = req?.socket?.remoteAddress || '';
  return socketIp.replace(/^::ffff:/, '');
}

function fail(status, code, message) {
  return { status, body: { ok: false, code, error: message } };
}

/**
 * POST /v1/chat/completions
 * 请求体沿用 OpenAI 格式：{ model, messages, stream?, temperature?, max_tokens? }
 */
export async function proxyChatCompletions({ db, req, body }) {
  const startedAt = Date.now();
  const token = bearer(req);
  const ip = clientIp(req);
  const modelName = String(body?.model || '').trim();

  const baseLog = {
    actor_id: null,
    model_id: null,
    model: modelName,
    ip,
    prompt_tokens: 0,
    completion_tokens: 0,
    latency_ms: 0,
    status: 'error',
  };

  if (!token) {
    recordUsage(db, { ...baseLog, status: 'no_token' });
    return fail(401, 'RELAY_TOKEN_REQUIRED', '缺少凭据：请在 Authorization 头里带 Bearer sap_xxx');
  }

  const resolved = findActorByToken(db, token);
  if (!resolved) {
    recordUsage(db, { ...baseLog, status: 'bad_token' });
    return fail(401, 'RELAY_TOKEN_INVALID', '凭据无效、已撤销或已过期');
  }

  const { actor } = resolved;
  if (!modelName) {
    recordUsage(db, { ...baseLog, actor_id: actor.actor_id, status: 'no_model' });
    return fail(400, 'RELAY_MODEL_REQUIRED', '请求体缺少 model 字段');
  }

  // 转发需要真实 api_key，所以这里 reveal
  const model = getLlmModel(db, modelName, { reveal: true })
    || findLlmModelByName(db, modelName, { reveal: true });
  if (!model) {
    recordUsage(db, { ...baseLog, actor_id: actor.actor_id, status: 'model_not_found' });
    return fail(404, 'RELAY_MODEL_NOT_FOUND', `模型不存在：${modelName}`);
  }

  // 校验 2：模型授权
  try {
    assertModelAllowed(db, actor.actor_id, model.model_id);
  } catch (err) {
    recordUsage(db, { ...baseLog, actor_id: actor.actor_id, model_id: model.model_id, status: 'not_granted' });
    return fail(403, 'RELAY_MODEL_NOT_GRANTED', `该成员没有这个模型的使用权限：${modelName}`);
  }

  // 校验 3：来源管控
  const ipCheck = detectIpAnomaly(db, actor.actor_id, ip);
  if (!ipCheck.allowed) {
    recordUsage(db, { ...baseLog, actor_id: actor.actor_id, model_id: model.model_id, status: 'ip_blocked' });
    return fail(403, 'RELAY_IP_BLOCKED', ipCheck.reason || '来源 IP 不在白名单内');
  }

  const upstreamUrl = `${String(model.base_url || '').replace(/\/+$/, '')}/chat/completions`;
  const payload = {
    model: model.model,
    messages: body?.messages ?? [],
    stream: Boolean(body?.stream),
  };
  // 必须透传工具相关参数，否则模型收不到 tools 定义，只能输出伪工具调用文本
  for (const key of [
    'temperature', 'top_p', 'max_tokens', 'presence_penalty', 'frequency_penalty',
    'stop', 'response_format', 'tools', 'tool_choice', 'parallel_tool_calls',
    'reasoning_effort', 'seed', 'logprobs', 'top_logprobs',
  ]) {
    if (body?.[key] !== undefined) payload[key] = body[key];
  }

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${model.api_key || ''}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    recordUsage(db, {
      ...baseLog,
      actor_id: actor.actor_id,
      model_id: model.model_id,
      status: 'upstream_error',
      latency_ms: Date.now() - startedAt,
    });
    return fail(502, 'RELAY_UPSTREAM_ERROR', `上游模型不可达：${err.message}`);
  }

  const latency = Date.now() - startedAt;

  // 流式：透传 SSE，无法逐块统计 token，记 0 并标 stream
  if (payload.stream) {
    recordUsage(db, {
      ...baseLog,
      actor_id: actor.actor_id,
      model_id: model.model_id,
      status: upstream.ok ? 'ok' : 'upstream_error',
      latency_ms: latency,
    });
    return {
      status: upstream.status,
      // fetch 返回的是 Web Stream，要转成 Node Readable 才能 pipe
      stream: Readable.fromWeb(upstream.body),
      headers: { 'content-type': upstream.headers.get('content-type') || 'text/event-stream' },
    };
  }

  const text = await upstream.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  const usage = parsed?.usage ?? {};
  recordUsage(db, {
    ...baseLog,
    actor_id: actor.actor_id,
    model_id: model.model_id,
    prompt_tokens: Number(usage.prompt_tokens ?? 0),
    completion_tokens: Number(usage.completion_tokens ?? 0),
    latency_ms: latency,
    status: upstream.ok ? 'ok' : 'upstream_error',
  });

  if (!upstream.ok) {
    return {
      status: upstream.status,
      body: parsed ?? { ok: false, error: text.slice(0, 500) },
    };
  }

  return { status: 200, body: parsed ?? { ok: true, raw: text.slice(0, 2000) } };
}

/** GET /v1/models：列出该成员可用的模型（中转站客户端用来发现模型）。 */
export function listRelayModels({ db, req }) {
  const token = bearer(req);
  if (!token) return fail(401, 'RELAY_TOKEN_REQUIRED', '缺少凭据：请在 Authorization 头里带 Bearer sap_xxx');
  const resolved = findActorByToken(db, token);
  if (!resolved) return fail(401, 'RELAY_TOKEN_INVALID', '凭据无效、已撤销或已过期');

  const { actor } = resolved;
  const all = listLlmModels(db);
  const allowed = actor.is_admin
    ? all
    : all.filter((one) => {
      try {
        assertModelAllowed(db, actor.actor_id, one.model_id);
        return true;
      } catch {
        return false;
      }
    });

  return {
    status: 200,
    body: {
      object: 'list',
      data: allowed.map((one) => ({
        id: one.name,
        object: 'model',
        created: 0,
        owned_by: one.provider || 'sap',
      })),
    },
  };
}

export const RELAY_ROUTES = [
  {
    method: 'POST',
    pattern: '/v1/chat/completions',
    handler: async ({ db, req, body }) => proxyChatCompletions({ db, req, body }),
  },
  {
    method: 'GET',
    pattern: '/v1/models',
    handler: ({ db, req }) => listRelayModels({ db, req }),
  },
  // 兼容客户端把 base_url 填成 /sap-cloud/api（不带 /v1）的情况
  {
    method: 'POST',
    pattern: '/chat/completions',
    handler: async ({ db, req, body }) => proxyChatCompletions({ db, req, body }),
  },
  {
    method: 'GET',
    pattern: '/models',
    handler: ({ db, req }) => listRelayModels({ db, req }),
  },
];

export { newId, nowIso };
