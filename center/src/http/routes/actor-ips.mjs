// 成员 IP 白名单与中转站调用统计路由。
// 登记 / 删除 / 统计为管理员专属；/llm/usage/check 供中转站代理在转发前调用，不做管理员限制。

import { assertCan } from '../../auth/policy.mjs';
import {
  addIp,
  detectIpAnomaly,
  listIps,
  removeIp,
  summarizeUsage,
} from '../../db/actor-ips.mjs';

/** 引导期：系统还没有签发过任何凭据时，放行初始配置动作。 */
function isBootstrapOpen(db) {
  return Number(db.prepare('SELECT COUNT(*) AS n FROM actor_credentials').get().n) === 0;
}

/**
 * IP 管理动作：当前主体必须是人员管理员。
 * @returns {{auth: object}|{error: object}}
 */
function requireAdmin(db, req, action = 'actor.manage') {
  if (isBootstrapOpen(db)) {
    return {
      auth: {
        actor: { actor_id: null, type: 'human', display_name: '引导期', is_admin: true },
        actor_type: 'human',
        legacy: true,
      },
    };
  }
  const auth = assertCan(db, req, action, {});
  if (auth.actor_type !== 'human') {
    return {
      error: {
        status: 403,
        body: { ok: false, code: 'HUMAN_ACTION_REQUIRED', error: `${action} 只能由人员执行` },
      },
    };
  }
  if (!auth.actor?.is_admin) {
    return {
      error: {
        status: 403,
        body: { ok: false, code: 'ADMIN_REQUIRED', error: `${action} 需要管理员主体` },
      },
    };
  }
  return { auth };
}

/** 统一把 codedError 映射成 HTTP 响应；非业务错误继续抛出。 */
function fail(err) {
  if (err && Number.isInteger(err.status)) {
    return { status: err.status, body: { ok: false, code: err.code ?? 'ERROR', error: err.message } };
  }
  throw err;
}

export const ROUTES = [
  {
    // IP 白名单列表：?actor_id= 只看某个成员。
    method: 'GET',
    pattern: '/actor-ips',
    handler: ({ db, url }) => {
      const items = listIps(db, Object.fromEntries(url.searchParams));
      return { items, total: items.length };
    },
  },
  {
    // 登记固定 IP：幂等；同一成员最多 2 个（ACTOR_IP_LIMIT）。
    method: 'POST',
    pattern: '/actor-ips',
    handler: ({ db, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      const auth = guard.auth;
      try {
        const ip = addIp(db, { ...body, added_by: auth.actor?.actor_id ?? null });
        return { status: ip.created ? 201 : 200, body: { ok: true, ip } };
      } catch (err) {
        return fail(err);
      }
    },
  },
  {
    // 删除一条 IP 登记。
    method: 'DELETE',
    pattern: '/actor-ips/:id',
    handler: ({ db, params, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      try {
        return { status: 200, body: removeIp(db, params.id) };
      } catch (err) {
        return fail(err);
      }
    },
  },
  {
    // 调用统计：按成员 / 模型聚合。?actor_id=&days=
    method: 'GET',
    pattern: '/llm/usage',
    handler: ({ db, url, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      return summarizeUsage(db, Object.fromEntries(url.searchParams));
    },
  },
  {
    // 中转站转发前核对来源 IP：未登记过的成员首次自动登记，之后非白名单拦截。
    method: 'POST',
    pattern: '/llm/usage/check',
    handler: ({ db, body }) => {
      const input = body ?? {};
      const result = detectIpAnomaly(db, input.actor_id, input.ip);
      return { status: 200, body: result };
    },
  },
];