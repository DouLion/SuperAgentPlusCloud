// 授权策略（P1）：集中判定「谁能做什么」，避免权限判断散落在各路由。
// 兼容期：无 token 时按 legacy 放行（SAP_AUTH_MODE=optional），required 时写操作必须带 token。

import { authMode, roleEnforcement } from '../config.mjs';
import { activeDelegationFor, findActorByToken, getActor } from '../db/actors.mjs';
import { decodeJson, codedError } from '../db/json.mjs';

/** 只能由人员执行的动作：Agent 与服务账号一律拒绝。 */
export const HUMAN_ONLY = new Set([
  'decision.confirm',
  'review.record',
  'trunk_item.confirm',
  'trunk_item.retire',
  'convention_pack.activate',
  'artifact.publish',
  'trunk_change.confirm',
  'trunk_change.activate',
  'impact_item.resolve',
  'project.update',
  'project.member.manage',
]);

/** 从请求头取 Bearer token。 */
export function bearerToken(req) {
  const header = req?.headers?.authorization || req?.headers?.Authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

/**
 * 解析请求主体。
 * @returns {{actor: object, credential: object} | null} 无 token 或无效 token 返回 null
 */
export function resolveRequestActor(db, req) {
  const token = bearerToken(req);
  if (!token) return null;
  return findActorByToken(db, token);
}

/** 项目角色可执行的动作。owner 覆盖全部。 */
export const PROJECT_ROLE_ACTIONS = {
  owner: [
    'decision.confirm', 'review.record',
    'trunk_item.confirm', 'trunk_item.retire',
    'trunk_change.confirm', 'trunk_change.activate',
    'artifact.publish', 'impact_item.resolve',
    'project.update',
    'project.member.manage',
  ],
  direction: [
    'decision.confirm', 'trunk_item.confirm', 'trunk_item.retire',
    'trunk_change.confirm', 'trunk_change.activate',
    'project.update',
    'project.member.manage',
  ],
  reviewer: ['review.record'],
  publisher: ['artifact.publish'],
};

/** 某主体（人员，或 Agent 的人员责任人）在项目中的角色列表。 */
export function projectRoles(db, actorId, projectId) {
  if (!actorId || !projectId) return [];
  const row = db.prepare('SELECT roles FROM project_members WHERE project_id = ? AND actor_id = ?')
    .get(projectId, actorId);
  return row ? decodeJson(row.roles, []) : [];
}

/** 该角色集合是否覆盖某动作。 */
export function rolesAllow(roles, action) {
  return roles.some((role) => (PROJECT_ROLE_ACTIONS[role] || []).includes(action));
}

/**
 * 该主体当前可执行的动作清单，供身份接口下发（只做展示，不做二次判定）。
 * 判定仍然走 assertCan / assertProjectRole，这里只让客户端知道"我大概能干什么"。
 */
export function capabilitiesFor(db, actor, target = {}) {
  if (!actor) return [];
  if (actor.is_admin) {
    return ['read', 'write', 'assign', 'confirm', 'review', 'publish', 'manage'];
  }
  if (actor.type === 'agent') {
    const delegation = activeDelegationFor(db, actor.actor_id, target.project_id ?? null);
    if (!delegation) return ['read'];
    const allowed = delegation.allowed_actions || [];
    return ['read', ...(allowed.length > 0 ? allowed : ['write'])];
  }
  return ['read', 'write', ...HUMAN_ONLY];
}

/**
 * 计算动作对应的责任人：人员本人；Agent 取其委派的人员责任人。
 */
function accountableActorId(db, auth, target) {
  if (!auth.actor) return null;
  if (auth.actor.type === 'human') return auth.actor.actor_id;
  if (auth.actor.type === 'agent') {
    const delegation = auth.delegation
      ?? activeDelegationFor(db, auth.actor.actor_id, target.project_id ?? null);
    return delegation?.on_behalf_of ?? null;
  }
  return null;
}

/**
 * 断言当前请求可以执行某个动作。
 * @param {object} db
 * @param {object} req HTTP 请求（读取 Authorization）
 * @param {string} action 例如 decision.confirm
 * @param {object} [target] 目标对象，至少可含 project_id
 * @returns {{actor: object|null, actor_type: string, actor_id: string|null, delegation?: object,
 *   role_check: 'skipped'|'passed'}}
 * @throws 401 AUTH_REQUIRED / 401 AUTH_INVALID / 403 HUMAN_ACTION_REQUIRED /
 *   403 DELEGATION_REQUIRED / 403 PROJECT_ROLE_REQUIRED
 */
export function assertCan(db, req, action, target = {}) {
  const token = bearerToken(req);
  const resolved = token ? resolveRequestActor(db, req) : null;

  if (token && !resolved) {
    // 带了 token 却解析失败：已撤销、已过期或主体停用，必须拒绝，不能降级成 legacy。
    throw codedError('AUTH_INVALID', '凭据无效、已撤销或已过期', 401);
  }

  if (!resolved) {
    if (authMode() === 'required') {
      throw codedError('AUTH_REQUIRED', '此操作需要 Authorization: Bearer <token>', 401);
    }
    return { actor: null, actor_type: 'legacy', actor_id: null, role_check: 'skipped' };
  }

  const { actor } = resolved;
  const base = { actor, actor_type: actor.type, actor_id: actor.actor_id };

  if (HUMAN_ONLY.has(action)) {
    if (actor.type !== 'human') {
      throw codedError('HUMAN_ACTION_REQUIRED', `动作 ${action} 只能由人员执行，当前主体是 ${actor.type}`, 403);
    }
    return { ...base, role_check: 'skipped' };
  }

  if (actor.type === 'agent') {
    const delegation = activeDelegationFor(db, actor.actor_id, target.project_id ?? null);
    if (!delegation) {
      throw codedError('DELEGATION_REQUIRED', `Agent ${actor.actor_id} 在项目 ${target.project_id ?? '(全局)'} 上没有有效委派`, 403);
    }
    const allowed = delegation.allowed_actions || [];
    if (allowed.length > 0 && !allowed.includes(action)) {
      throw codedError('DELEGATION_REQUIRED', `委派未授予动作 ${action}`, 403);
    }
    return { ...base, delegation, role_check: 'skipped' };
  }

  return { ...base, role_check: 'skipped' };
}

/**
 * 在 assertCan 之后，按开关校验项目角色。
 * @returns {{role_check:'skipped'|'passed', roles:string[]}}
 */
export function assertProjectRole(db, auth, action, target = {}) {
  if (roleEnforcement() !== 'on') return { role_check: 'skipped', roles: [] };
  // 管理员拥有一切权限：不再按项目角色卡（负责人确认）。
  // 返回 owner 角色，让只看 roles 的调用方也拿到完整权限。
  if (auth?.actor?.is_admin) return { role_check: 'admin', roles: ['owner'] };
  const projectId = target.project_id ?? null;
  if (!projectId) return { role_check: 'skipped', roles: [] };
  const actorId = accountableActorId(db, auth, target);
  if (!actorId) {
    throw codedError('PROJECT_ROLE_REQUIRED', `动作 ${action} 需要项目角色，但无法确定责任人`, 403);
  }
  const roles = projectRoles(db, actorId, projectId);
  if (!rolesAllow(roles, action)) {
    const needed = Object.entries(PROJECT_ROLE_ACTIONS)
      .filter(([, actions]) => actions.includes(action))
      .map(([role]) => role);
    throw codedError(
      'PROJECT_ROLE_REQUIRED',
      `动作 ${action} 需要项目 ${projectId} 的 ${needed.join(' / ')} 角色，当前主体没有`,
      403,
    );
  }
  return { role_check: 'passed', roles };
}

/**
 * 项目成员门禁：非项目成员只能读，不能写。
 *
 * 规则（负责人确认）：
 * - 管理员把用户拉进项目后，才能参与该项目开发、提需求；
 * - 没被拉进项目，只能查看。
 *
 * 放行条件：
 * - role_enforcement != on：整条规则不生效（兼容旧部署）
 * - 管理员（is_admin）
 * - Agent / 服务账号（走委派，由 assertCan 处理）
 * - 匿名请求：返回 member:false，由各路由的 assertCan 决定是否要求登录
 *
 * @throws 403 PROJECT_MEMBER_REQUIRED
 */
export function assertProjectMember(db, req, projectId, action = 'project.write') {
  if (roleEnforcement() !== 'on') return { member: true, skipped: true, reason: 'disabled' };
  if (!projectId) return { member: true, skipped: true, reason: 'no_project' };

  const resolved = resolveRequestActor(db, req);
  if (!resolved) return { member: false, skipped: true, reason: 'anonymous' };

  const actor = resolved.actor;
  if (actor.is_admin) return { member: true, actor, reason: 'admin' };
  if (actor.type !== 'human') return { member: true, actor, reason: 'non_human' };

  const roles = projectRoles(db, actor.actor_id, projectId);
  if (roles.length === 0) {
    throw codedError(
      'PROJECT_MEMBER_REQUIRED',
      `你不是项目 ${projectId} 的成员，只能查看；需要管理员把你拉进项目后才能${action === 'project.write' ? '参与开发' : '操作'}`,
      403,
    );
  }
  return { member: true, actor, roles };
}

/**
 * 知识资产（项目术语表 / 项目模型清单）的写入门禁。
 *
 * 与 HUMAN_ONLY 的区别：这几个动作不在角色表里，也不发 command_id，
 * 所以不走 assertCan，而是「先过项目成员门禁，再要求主体必须是人员」。
 * 理由（docs/05_phase2b_规格.md §8 第 7 条）：术语与模型清单写错会污染所有 AI 判断，
 * 当前是「人写 AI 读」，等 Phase 4 有建议态再放开 agent 写。
 *
 * 无 token 的 legacy 请求按兼容期放行（与 assertCan 的 optional 模式一致）。
 * @returns {{actor: object|null, actor_id: string|null}}
 * @throws 403 PROJECT_MEMBER_REQUIRED / 403 HUMAN_ACTION_REQUIRED
 */
export function assertHumanProjectWriter(db, req, projectId, action = 'project.write') {
  assertProjectMember(db, req, projectId, action);
  const resolved = resolveRequestActor(db, req);
  if (!resolved) return { actor: null, actor_id: null };
  if (resolved.actor.type !== 'human') {
    throw codedError(
      'HUMAN_ACTION_REQUIRED',
      `知识资产写入只能由人员执行，当前主体是 ${resolved.actor.type}`,
      403,
    );
  }
  return { actor: resolved.actor, actor_id: resolved.actor.actor_id };
}

/** 签署快照列：表 → 列。白名单，避免动态拼接任意表名。 */
const STAMP_COLUMNS = new Map([
  ['decisions', 'confirmed_actor_type'],
  ['reviews', 'reviewer_actor_type'],
  ['trunk_items', 'confirmed_actor_type'],
  ['convention_packs', 'activated_actor_type'],
  ['artifacts', 'published_actor_type'],
  ['trunk_changes', 'confirmed_actor_type'],
]);

/**
 * 把本次操作的 actor_type 快照写入对应行。
 * @param {object} db
 * @param {string} table 白名单内表名
 * @param {string} idColumn 主键列名
 * @param {string} id 主键值
 * @param {string} actorType human / agent / service / legacy
 */
export function stampActorType(db, table, idColumn, id, actorType) {
  const column = STAMP_COLUMNS.get(table);
  if (!column || !id) return;
  db.prepare(`UPDATE ${table} SET ${column} = ? WHERE ${idColumn} = ?`).run(actorType, id);
}
