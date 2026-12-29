// 身份与授权 HTTP 路由（P1 基础 + D 枝：管理员、生命周期、凭据列表）。
// 管理动作：引导期放行；此后仅人员管理员可执行。

import {
  addMember,
  createActor,
  createDelegation,
  describeIdentity,
  getActor,
  issueCredential,
  loginByPassword,
  loginByToken,
  listActors,
  listCredentials,
  listDelegations,
  listMembersPaged,
  listMembers,
  refreshCredential,
  updateActor,
  deleteActor,
  removeMember,
  revokeCredential,
  revokeDelegation,
  rotateCredentials,
  setActorAdmin,
  setActorStatus,
} from '../../db/actors.mjs';
import { PROJECT_ROLE_ACTIONS, projectRoles, resolveRequestActor, rolesAllow } from '../../auth/policy.mjs';
import { assertCan, capabilitiesFor } from '../../auth/policy.mjs';
import { roleEnforcement } from '../../config.mjs';

function requireActor(db, id) {
  const actor = getActor(db, id);
  if (!actor) return { status: 404, body: { ok: false, error: `主体不存在：${id}` } };
  return actor;
}

/** 系统里还没有任何主体时，允许完成首次引导创建。 */
function isBootstrap(db) {
  return Number(db.prepare('SELECT COUNT(*) AS n FROM actors').get().n) === 0;
}

/** 是否已存在任何凭据；用于允许首位主体领取首个 token。 */
function hasAnyCredential(db) {
  return Number(db.prepare('SELECT COUNT(*) AS n FROM actor_credentials').get().n) > 0;
}

/**
 * 引导期：系统还没有任何主体，或还没有签发过任何凭据。
 * 期间允许匿名完成初始身份配置（负责人 + Agent + 能力），一旦签发凭据即关闭。
 */
function isBootstrapOpen(db) {
  return !hasAnyCredential(db);
}

/**
 * 身份管理动作：当前主体必须是人员管理员。
 * @returns {{error: object}|{auth: object}}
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

const ROLE_TEMPLATES = [
  { key: 'owner', label: '负责人', roles: ['owner', 'direction'], description: '项目最终负责人，可管理成员与 SLA' },
  { key: 'reviewer', label: '评审者', roles: ['reviewer'], description: '记录评审结论，不能管理成员' },
  { key: 'contributor', label: '执行者', roles: ['contributor'], description: '认领任务、提交成果' },
  { key: 'observer', label: '观察者', roles: ['observer'], description: '只读查看项目' },
];

function effectiveActions(roles) {
  const actions = new Set();
  for (const role of roles || []) {
    for (const action of PROJECT_ROLE_ACTIONS[role] || []) actions.add(action);
  }
  return [...actions].sort();
}

/** 项目成员管理：系统管理员或项目 owner/direction；Agent/服务账号拒绝。 */
function memberManageGuard(db, req, projectId) {
  const resolved = resolveRequestActor(db, req);
  if (!resolved) {
    return { status: 403, body: { ok: false, code: 'AUTH_REQUIRED', error: '需要登录后才能管理项目成员' } };
  }
  const viewer = resolved.actor;
  if (viewer.type !== 'human') {
    return { status: 403, body: { ok: false, code: 'HUMAN_ACTION_REQUIRED', error: '项目成员管理只能由人员执行' } };
  }
  if (viewer.is_admin) return { auth: resolved };
  const roles = projectRoles(db, viewer.actor_id, projectId);
  if (!rolesAllow(roles, 'project.member.manage')) {
    return { status: 403, body: { ok: false, code: 'PROJECT_ROLE_REQUIRED', error: '需要项目 owner/direction 角色' } };
  }
  return { auth: resolved };
}

export const ROUTES = [
  {
    // 成员管理分页列表：关键词 / 状态 / 类型 / 角色 / 项目 / 授权码状态。
    method: 'GET',
    pattern: '/members',
    handler: ({ db, url, req }) => {
      // 管理员能看到明文授权码（随时查看/复制给成员）；其他人只拿脱敏视图
      const resolved = resolveRequestActor(db, req);
      const reveal = Boolean(resolved?.actor?.is_admin);
      return listMembersPaged(db, Object.fromEntries(url.searchParams), { reveal });
    },
  },
  {
    method: 'POST',
    pattern: '/actors',
    handler: ({ db, body, req }) => {
      if (!isBootstrapOpen(db)) {
        const guard = requireAdmin(db, req);
        if (guard.error) return guard.error;
      }
      return { status: 201, body: createActor(db, body) };
    },
  },
  {
    method: 'GET',
    pattern: '/actors',
    handler: ({ db, url }) => listActors(db, Object.fromEntries(url.searchParams)),
  },
  {
    method: 'GET',
    pattern: '/actors/:id',
    handler: ({ db, params }) => requireActor(db, params.id),
  },
  {
    // 修改成员资料：姓名可改；账号唯一，改了要跟别人不重复。
    method: 'PATCH',
    pattern: '/actors/:id',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      if (!getActor(db, params.id)) {
        return { status: 404, body: { ok: false, error: `主体不存在：${params.id}` } };
      }
      try {
        return { status: 200, body: updateActor(db, params.id, body) };
      } catch (err) {
        if (err.code === 'ACTOR_USERNAME_TAKEN') {
          return { status: 409, body: { ok: false, code: err.code, error: err.message } };
        }
        throw err;
      }
    },
  },
  {
    // 彻底删除成员：先清成员关系与凭证，再删主体。管理员专属。
    method: 'DELETE',
    pattern: '/actors/:id',
    handler: ({ db, params, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      if (!getActor(db, params.id)) {
        return { status: 404, body: { ok: false, error: `主体不存在：${params.id}` } };
      }
      return { status: 200, body: deleteActor(db, params.id) };
    },
  },
  {
    method: 'POST',
    pattern: '/actors/:id/disable',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      if (!getActor(db, params.id)) {
        return { status: 404, body: { ok: false, error: `主体不存在：${params.id}` } };
      }
      return { status: 200, body: setActorStatus(db, params.id, 'disabled', body) };
    },
  },
  {
    method: 'POST',
    pattern: '/actors/:id/enable',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      if (!getActor(db, params.id)) {
        return { status: 404, body: { ok: false, error: `主体不存在：${params.id}` } };
      }
      return { status: 200, body: setActorStatus(db, params.id, 'active', body) };
    },
  },
  {
    method: 'POST',
    pattern: '/actors/:id/promote',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      return { status: 200, body: setActorAdmin(db, params.id, true, body) };
    },
  },
  {
    method: 'POST',
    pattern: '/actors/:id/demote',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      return { status: 200, body: setActorAdmin(db, params.id, false, body) };
    },
  },
  {
    method: 'GET',
    pattern: '/actors/:id/credentials',
    handler: ({ db, params }) => listCredentials(db, params.id),
  },
  {
    method: 'POST',
    pattern: '/actors/:id/credentials',
    handler: ({ db, params, body, req }) => {
      const actor = getActor(db, params.id);
      if (!actor) return { status: 404, body: { ok: false, error: `主体不存在：${params.id}` } };
      // 引导期：系统还没有任何凭据时，允许为首个主体领取首个 token。
      if (hasAnyCredential(db)) {
        const guard = requireAdmin(db, req);
        if (guard.error) return guard.error;
      }
      return { status: 201, body: issueCredential(db, params.id, body) };
    },
  },
  {
    method: 'DELETE',
    pattern: '/credentials/:id',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      return { status: 200, body: revokeCredential(db, params.id, body) };
    },
  },
  {
    // 换码：旧凭证全部失效，签发新码。管理员更新授权码用这个。
    method: 'POST',
    pattern: '/actors/:id/credentials/rotate',
    handler: ({ db, params, body, req }) => {
      const actor = getActor(db, params.id);
      if (!actor) return { status: 404, body: { ok: false, error: `主体不存在：${params.id}` } };
      if (hasAnyCredential(db)) {
        const guard = requireAdmin(db, req);
        if (guard.error) return guard.error;
      }
      return { status: 200, body: rotateCredentials(db, params.id, body) };
    },
  },
  {
    // 当前身份：返回主体、凭证摘要与项目角色；未认证返回 401。
    method: 'GET',
    pattern: '/auth/me',
    handler: ({ db, req }) => {
      const resolved = resolveRequestActor(db, req);
      if (!resolved) {
        return { status: 401, body: { ok: false, code: 'AUTH_REQUIRED', error: '未认证：请带 Authorization: Bearer <授权码>' } };
      }
      const identity = describeIdentity(db, resolved.actor.actor_id, resolved.credential);
      if (!identity) {
        return { status: 401, body: { ok: false, code: 'AUTH_INVALID', error: '凭据对应的主体不存在' } };
      }
      // 能力清单随身份一起下发：客户端不用自己推断"我能不能写"。
      return { ...identity, capabilities: capabilitiesFor(db, resolved.actor) };
    },
  },
  {
    // 登录：管理员走账号密码，成员走管理员发的授权码（sap_ 开头）。
    // 两条路都签发 24 小时短期凭据，返回体一致：{ actor, token, credential }。
    method: 'POST',
    pattern: '/auth/login',
    handler: ({ db, body }) => {
      const input = body ?? {};
      // 兼容前端两种传法：显式 token/code，或沿用 username 字段（授权码仍以 sap_ 开头）。
      const credential = String(input.token ?? input.code ?? input.username ?? '').trim();
      if (credential.startsWith('sap_')) {
        const result = loginByToken(db, credential);
        if (!result) {
          return {
            status: 401,
            body: { ok: false, code: 'AUTH_INVALID', error: '授权码无效或已失效，请联系管理员重新发放' },
          };
        }
        return { status: 200, body: result };
      }

      let result = null;
      try {
        result = loginByPassword(db, input);
      } catch (err) {
        // 普通成员不允许密码登录，明确提示改用授权码
        if (err.code === 'PASSWORD_LOGIN_DISABLED') {
          return { status: 403, body: { ok: false, code: err.code, error: err.message } };
        }
        throw err;
      }
      if (!result) {
        return { status: 401, body: { ok: false, code: 'AUTH_INVALID', error: '用户名或密码错误' } };
      }
      return { status: 200, body: result };
    },
  },
  {
    // 静默续期：前端发现剩余有效期不足 1 小时时自动换新，用户无感。
    // 过期后 7 天内允许续；超过 7 天或已撤销一律 401，回登录页重拿授权码。
    method: 'POST',
    pattern: '/auth/refresh',
    handler: ({ db, body }) => {
      const token = String((body ?? {}).token ?? '').trim();
      if (!token) {
        return {
          status: 401,
          body: { ok: false, code: 'AUTH_REQUIRED', error: '缺少 token，请重新登录' },
        };
      }
      return { status: 200, body: refreshCredential(db, token) };
    },
  },
  {
    method: 'POST',
    pattern: '/delegations',
    handler: ({ db, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      return { status: 201, body: createDelegation(db, body) };
    },
  },
  {
    method: 'GET',
    pattern: '/delegations',
    handler: ({ db, url }) => listDelegations(db, Object.fromEntries(url.searchParams)),
  },
  {
    method: 'POST',
    pattern: '/delegations/:id/revoke',
    handler: ({ db, params, body, req }) => {
      const guard = requireAdmin(db, req);
      if (guard.error) return guard.error;
      return { status: 200, body: revokeDelegation(db, params.id, body) };
    },
  },
  {
    method: 'GET',
    pattern: '/projects/:id/members',
    handler: ({ db, params, req }) => {
      const members = listMembers(db, params.id);
      const viewer = resolveRequestActor(db, req)?.actor ?? null;
      const viewerRoles = viewer ? projectRoles(db, viewer.actor_id, params.id) : [];
      const canManage = viewer?.type === 'human' && (viewer.is_admin || rolesAllow(viewerRoles, 'project.member.manage'));
      return {
        project_id: params.id,
        members: members.map((member) => ({
          ...member,
          is_self: viewer?.actor_id === member.actor_id,
          can_manage: canManage,
          permissions: { effective_actions: effectiveActions(member.roles) },
        })),
        total: members.length,
        can_manage: canManage,
        role_enforcement: roleEnforcement(),
        role_templates: ROLE_TEMPLATES,
        permissions: { effective_actions: effectiveActions(viewerRoles) },
      };
    },
  },
  {
    method: 'POST',
    pattern: '/projects/:id/members',
    handler: ({ db, params, body, req }) => {
      const guard = memberManageGuard(db, req, params.id);
      if (guard?.error) return guard.error;
      if (guard?.status) return guard;
      const actor = guard?.auth?.actor;
      return { status: 201, body: addMember(db, params.id, { ...body, created_by: actor?.actor_id ?? body.created_by }) };
    },
  },
  {
    method: 'DELETE',
    pattern: '/projects/:id/members/:actorId',
    handler: ({ db, params, body, req }) => {
      const guard = memberManageGuard(db, req, params.id);
      if (guard?.error) return guard.error;
      if (guard?.status) return guard;
      const actor = guard?.auth?.actor;
      return { status: 200, body: removeMember(db, params.id, params.actorId, { ...body, actor: actor?.actor_id ?? body.actor }) };
    },
  },
];
