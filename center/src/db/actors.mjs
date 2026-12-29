// 身份与授权存储（P1）：主体、凭据、委派、项目成员。
// 只存 token 哈希；明文仅在签发时返回一次。所有变更写事件。

import crypto from 'node:crypto';
import { appendDefinitionEvent } from './definition-events.mjs';
import { appendEvent } from './events.mjs';
import { releaseClaim } from './claims.mjs';
import { assertProjectExists, getProject } from './projects.mjs';
import { paginate } from './pagination.mjs';
import {
  codedError,
  decodeJson,
  encodeJson,
  newId,
  nowIso,
  pick,
  required,
} from './json.mjs';

/** 入参里是否显式给了某个字段（camelCase / snake_case 都认）。 */
function hasField(source, ...keys) {
  return keys.some((key) => source != null && Object.prototype.hasOwnProperty.call(source, key));
}

export const ACTOR_TYPES = ['human', 'agent', 'service'];
export const ACTOR_STATUSES = ['active', 'disabled'];

/** 登录签发凭据的有效期（小时）。短期 token 配合前端静默续期，不签发永久凭据。 */
export const LOGIN_CREDENTIAL_TTL_HOURS = 24;
/** 过期后仍允许续期的宽限期（小时）：睡着/合盖一天回来还能用，超期必须重新拿授权码登录。 */
export const REFRESH_GRACE_HOURS = 24 * 7;

// ------------------------------------------------------------------ 密码

/** scrypt 哈希；格式 `salt:hash`，salt 随机 16 字节。 */
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

/** 校验密码；格式不合法或长度不匹配一律 false（不抛错，避免泄露信息）。 */
export function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  let expected;
  try {
    expected = Buffer.from(hash, 'hex');
  } catch {
    return false;
  }
  const computed = crypto.scryptSync(String(password), salt, expected.length || 32);
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

/** 按用户名查主体（含密码哈希）；不存在返回 null。 */
export function findActorByUsername(db, username) {
  if (!username) return null;
  return db.prepare('SELECT * FROM actors WHERE username = ?').get(String(username).trim()) ?? null;
}

/**
 * 修改主体资料。姓名随时可改；账号可改但必须唯一。
 * @throws {Error} code=ACTOR_USERNAME_TAKEN 账号已被别人占用
 */
export function updateActor(db, actorId, patch = {}) {
  const existing = getActor(db, actorId);
  if (!existing) throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);

  const nextName = hasField(patch, 'display_name', 'displayName')
    ? required(patch, 'display_name', 'displayName')
    : existing.display_name;

  let nextUsername = existing.username ?? null;
  if (hasField(patch, 'username')) {
    const raw = String(pick(patch, 'username') ?? '').trim();
    if (raw && raw !== existing.username) {
      const taken = findActorByUsername(db, raw);
      if (taken && taken.actor_id !== actorId) {
        throw codedError('ACTOR_USERNAME_TAKEN', `账号 ${raw} 已被占用`, 409);
      }
    }
    nextUsername = raw || null;
  }

  const nextOrg = hasField(patch, 'org')
    ? (String(pick(patch, 'org') ?? '').trim() || null)
    : (existing.org ?? null);

  // 密码可选：传了就重算哈希；传空字符串表示清空（普通成员不允许有密码）
  const passwordRaw = pick(patch, 'password');
  let nextPasswordHash = existing.password_hash ?? null;
  if (passwordRaw !== undefined && passwordRaw !== null) {
    nextPasswordHash = passwordRaw === '' ? null : hashPassword(passwordRaw);
  }

  db.prepare('UPDATE actors SET display_name = ?, username = ?, org = ?, password_hash = ? WHERE actor_id = ?').run(
    nextName, nextUsername, nextOrg, nextPasswordHash, actorId,
  );
  return getActor(db, actorId);
}

/**
 * 彻底删除主体：先清成员关系与凭证，再删主体行。
 * 任务/评审等历史记录保留（created_by 只是文本，不做级联）。
 */
export function deleteActor(db, actorId) {
  const existing = getActor(db, actorId);
  if (!existing) throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  // 先清所有引用 actors 的表，否则 FOREIGN KEY constraint failed
  db.prepare('DELETE FROM actor_credentials WHERE actor_id = ?').run(actorId);
  db.prepare('DELETE FROM actor_capabilities WHERE actor_id = ?').run(actorId);
  db.prepare('DELETE FROM notifications WHERE actor_id = ?').run(actorId);
  db.prepare('DELETE FROM notification_prefs WHERE actor_id = ?').run(actorId);
  db.prepare('DELETE FROM delegations WHERE agent_actor_id = ? OR on_behalf_of = ?').run(actorId, actorId);
  db.prepare('DELETE FROM project_members WHERE actor_id = ?').run(actorId);
  db.prepare('DELETE FROM actors WHERE actor_id = ?').run(actorId);
  return { deleted: true, actor_id: actorId };
}

/**
 * 账号密码登录；成功返回 { actor, token, credential }，失败返回 null。
 * 不区分「用户名不存在」和「密码错误」，都返回 null。
 */
export function loginByPassword(db, input = {}) {
  const username = String(pick(input, 'username') ?? '').trim();
  const password = pick(input, 'password');
  if (!username || password === undefined || password === null || password === '') return null;
  const actor = findActorByUsername(db, username);
  if (!actor) return null;
  // 只有管理员能用密码登录；其他成员统一用授权码（sap_ 开头）。
  if (!actor.is_admin) {
    throw codedError('PASSWORD_LOGIN_DISABLED', '该账号不使用密码登录，请用管理员发的授权码', 403);
  }
  if (!actor.password_hash) return null;
  if (!verifyPassword(password, actor.password_hash)) return null;
  if (actor.status !== 'active') return null;
  const issued = issueCredential(db, actor.actor_id, {
    label: `登录 ${username}`,
    expires_at: addHours(LOGIN_CREDENTIAL_TTL_HOURS),
  });
  return { actor, ...issued };
}

/**
 * 授权码登录：用管理员发的授权码（sap_ 开头）换一个短期登录凭据。
 * 授权码本身长期有效且可反复使用，返回的 token 是 24 小时短期凭据，两者不是同一个东西。
 * 失败返回 null（授权码不存在、已撤销、已过期、主体停用）。
 */
export function loginByToken(db, token) {
  const resolved = findActorByToken(db, token);
  if (!resolved) return null;
  const { actor, credential } = resolved;
  const issued = issueCredential(db, actor.actor_id, {
    label: `授权码登录（${credential.label || actor.display_name}）`,
    expires_at: addHours(LOGIN_CREDENTIAL_TTL_HOURS),
  });
  return { actor, ...issued };
}

/**
 * 静默续期：拿当前（可能已过期但仍在宽限期内）的凭据换一个新的短期凭据。
 * 授权码（无 expires_at）走这里同样有效——它本来就是主凭据，能换出短期凭据不额外扩大权限。
 * @throws 各种不合法情况抛 401 codedError，路由层直接透传。
 */
export function refreshCredential(db, token) {
  const credential = db.prepare('SELECT * FROM actor_credentials WHERE token_hash = ?')
    .get(hashToken(String(token ?? '')));
  if (!credential) throw codedError('CREDENTIAL_NOT_FOUND', '凭据不存在或已失效，请重新登录', 401);
  if (credential.revoked_at) throw codedError('CREDENTIAL_REVOKED', '凭据已被撤销，请重新登录', 401);

  const actor = getActor(db, credential.actor_id);
  if (!actor || actor.status !== 'active') {
    throw codedError('ACTOR_DISABLED', '主体已停用，请联系管理员', 401);
  }

  if (credential.expires_at && credential.expires_at <= nowIso()) {
    const expiredAt = Date.parse(credential.expires_at);
    const elapsed = Number.isFinite(expiredAt) ? Date.now() - expiredAt : Number.POSITIVE_INFINITY;
    if (elapsed > REFRESH_GRACE_HOURS * 60 * 60 * 1000) {
      throw codedError('CREDENTIAL_EXPIRED', '登录已过期超过 7 天，请用授权码重新登录', 401);
    }
  }

  const issued = issueCredential(db, actor.actor_id, {
    label: `续期（原 ${credential.label || credential.credential_id}）`,
    expires_at: addHours(LOGIN_CREDENTIAL_TTL_HOURS),
  });
  return { actor, ...issued };
}

/**
 * 测试阶段引导：确保存在一个可登录的管理员账号。
 * 已存在同名 username 时不动；默认 admin / 123。
 */
export function ensureBootstrapAdmin(db, input = {}) {
  const username = pick(input, 'username') ?? 'admin';
  const password = pick(input, 'password') ?? '123';
  const existing = findActorByUsername(db, username);
  if (existing) return existing;
  const now = nowIso();
  const actorId = pick(input, 'actor_id', 'actorId') ?? newId('act');
  db.prepare(`INSERT INTO actors (
    actor_id, type, display_name, username, password_hash, status, is_admin, created_at, created_by
  ) VALUES (?, 'human', ?, ?, ?, 'active', 1, ?, 'bootstrap')`).run(
    actorId, username, username, hashPassword(password), now,
  );
  appendDefinitionEvent(db, {
    object_type: 'actor', object_id: actorId, event_type: 'actor.created',
    actor: 'bootstrap', reason: `引导管理员账号：${username}`, refs: [], occurred_at: now,
  });
  return getActor(db, actorId);
}

/** 项目成员角色；只决定可被指派到哪些动作，不直接等于权限。 */
export const PROJECT_ROLES = ['owner', 'contributor', 'reviewer', 'direction', 'publisher', 'observer'];

export const PROJECT_ROLE_LABELS = {
  owner: '负责人',
  contributor: '执行者',
  reviewer: '评审者',
  direction: '方向负责人',
  publisher: '发布者',
  observer: '观察者',
};

/** Agent 委派的默认有效期（天）。 */
export const DEFAULT_DELEGATION_DAYS = 90;

function parseActor(row) {
  if (!row) return null;
  // 密码哈希只用于校验，任何对外返回都不带它。
  const { password_hash: _ignored, ...rest } = row;
  return rest;
}

function parseDelegation(row) {
  if (!row) return null;
  return { ...row, allowed_actions: decodeJson(row.allowed_actions, []) };
}

function parseMember(row) {
  if (!row) return null;
  return { ...row, roles: decodeJson(row.roles, []) };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function addDays(days) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString();
}

function addHours(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

/** 取主体；不存在返回 null。 */
export function getActor(db, actorId) {
  return parseActor(db.prepare('SELECT * FROM actors WHERE actor_id = ?').get(actorId));
}

/** 列出主体，可按 type / status 过滤。 */
export function listActors(db, query = {}) {
  const clauses = [];
  const params = [];
  for (const [key, column] of [['type', 'type'], ['status', 'status']]) {
    const value = pick(query, key);
    if (value !== undefined) {
      clauses.push(`${column} = ?`);
      params.push(value);
    }
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return paginate(db, {
    query,
    params,
    listSql: `SELECT * FROM actors ${where} ORDER BY created_at ASC, actor_id ASC`,
    countSql: `SELECT COUNT(*) AS n FROM actors ${where}`,
  });
}

/**
 * 成员管理分页查询：关键词 / 状态 / 类型 / 角色 / 项目 / 是否有有效授权码。
 * 每行附带当前有效凭证与项目角色，避免前端再逐个查。
 */
export function listMembersPaged(db, query = {}, options = {}) {
  const page = Math.max(1, Number(pick(query, 'page') ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(pick(query, 'page_size', 'pageSize') ?? 20) || 20));
  const keyword = String(pick(query, 'keyword', 'q') ?? '').trim();
  const status = pick(query, 'status');
  const type = pick(query, 'type');
  const role = pick(query, 'role');
  const projectId = pick(query, 'project_id', 'projectId');
  const credential = String(pick(query, 'credential') ?? '').toLowerCase();

  const clauses = [];
  const params = [];
  if (keyword) {
    clauses.push('(a.display_name LIKE ? OR a.username LIKE ? OR a.actor_id LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like, like);
  }
  if (status) {
    clauses.push('a.status = ?');
    params.push(status);
  }
  if (type) {
    clauses.push('a.type = ?');
    params.push(type);
  }
  if (role || projectId) {
    const parts = ['pm.actor_id = a.actor_id'];
    if (projectId) {
      parts.push('pm.project_id = ?');
      params.push(projectId);
    }
    if (role) {
      parts.push('pm.roles LIKE ?');
      params.push(`%${role}%`);
    }
    clauses.push(`EXISTS (SELECT 1 FROM project_members pm WHERE ${parts.join(' AND ')})`);
  }
  if (credential === 'active') {
    clauses.push('EXISTS (SELECT 1 FROM actor_credentials c WHERE c.actor_id = a.actor_id AND c.revoked_at IS NULL)');
  } else if (credential === 'none') {
    clauses.push('NOT EXISTS (SELECT 1 FROM actor_credentials c WHERE c.actor_id = a.actor_id AND c.revoked_at IS NULL)');
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM actors a ${where}`).get(...params).n);
  const rows = db.prepare(`SELECT a.* FROM actors a ${where}
    ORDER BY a.created_at DESC, a.actor_id ASC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize);

  const items = rows.map((row) => {
    const actor = parseActor(row);
    const credentialRow = db.prepare(`SELECT credential_id, token_plain, label, last_used_at, created_at
      FROM actor_credentials WHERE actor_id = ? AND revoked_at IS NULL
      ORDER BY created_at DESC LIMIT 1`).get(row.actor_id);
    const memberships = db.prepare(`SELECT pm.project_id, pm.roles, p.name AS project_name
      FROM project_members pm JOIN projects p ON p.project_id = pm.project_id
      WHERE pm.actor_id = ? ORDER BY pm.added_at ASC`).all(row.actor_id);
    return {
      ...actor,
      // 只有管理员能看到明文授权码，其他调用方拿不到 token_plain
      credential: credentialRow
        ? (options.reveal
          ? credentialRow
          : { ...credentialRow, token_plain: undefined })
        : null,
      projects: memberships.map((item) => ({
        project_id: item.project_id,
        project_name: item.project_name,
        roles: decodeJson(item.roles, []),
      })),
    };
  });

  return {
    items,
    total,
    page,
    page_size: pageSize,
    total_pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/**
 * 新建主体。
 * - human / service：直接创建。
 * - agent：必须同时给出 on_behalf_of（人员责任人），事务内一并建立委派；缺失则 AGENT_OWNER_REQUIRED。
 */
export function createActor(db, input = {}) {
  const type = required(input, 'type');
  if (!ACTOR_TYPES.includes(type)) throw new Error(`非法的主体类型：${type}`);
  const displayName = required(input, 'display_name', 'displayName');
  // 账号密码（可选）：username 全局唯一；给了 password 才写哈希。
  const usernameRaw = pick(input, 'username');
  const username = usernameRaw === undefined || usernameRaw === null || usernameRaw === ''
    ? null
    : String(usernameRaw).trim();
  if (username) {
    const duplicated = findActorByUsername(db, username);
    if (duplicated) throw codedError('ACTOR_USERNAME_DUPLICATED', `用户名已存在：${username}`, 409);
  }
  const passwordRaw = pick(input, 'password');
  const passwordHash = passwordRaw === undefined || passwordRaw === null || passwordRaw === ''
    ? null
    : hashPassword(passwordRaw);
  // 初始状态可选，默认 active；非法值直接拒绝。
  const statusRaw = pick(input, 'status');
  const initialStatus = statusRaw === undefined || statusRaw === null || statusRaw === ''
    ? 'active'
    : String(statusRaw);
  if (!ACTOR_STATUSES.includes(initialStatus)) {
    throw codedError('ACTOR_STATUS_INVALID', `非法的主体状态：${initialStatus}`, 400);
  }
  const actorId = pick(input, 'actor_id', 'actorId') ?? newId('act');
  const createdBy = pick(input, 'created_by', 'createdBy');
  const now = nowIso();
  // 管理员判定：显式指定，或系统里还没有任何主体时首个主体自动成为管理员。
  const explicitAdmin = pick(input, 'is_admin', 'isAdmin');
  const envAdmin = process.env.SAP_ADMIN_ACTOR_ID;
  const isAdmin = explicitAdmin !== undefined
    ? (explicitAdmin ? 1 : 0)
    : ((envAdmin && envAdmin === actorId)
      || Number(db.prepare('SELECT COUNT(*) AS n FROM actors').get().n) === 0 ? 1 : 0);

  if (type === 'agent') {
    const ownerId = pick(input, 'on_behalf_of', 'onBehalfOf');
    if (!ownerId) {
      throw codedError('AGENT_OWNER_REQUIRED', 'Agent 必须绑定人员责任人：请提供 on_behalf_of', 400);
    }
    const owner = getActor(db, ownerId);
    if (!owner) throw codedError('AGENT_OWNER_REQUIRED', `人员责任人不存在：${ownerId}`, 400);
    if (owner.type !== 'human') {
      throw codedError('AGENT_OWNER_REQUIRED', `责任人必须是 human：${ownerId}`, 400);
    }

    db.exec('BEGIN');
    try {
      db.prepare(`INSERT INTO actors (actor_id, type, display_name, status, is_admin, created_at, created_by)
        VALUES (?, ?, ?, 'active', 0, ?, ?)`).run(actorId, type, displayName, now, createdBy ?? ownerId);
      appendDefinitionEvent(db, {
        object_type: 'actor', object_id: actorId, event_type: 'actor.created',
        actor: createdBy ?? ownerId, reason: `创建 Agent：${displayName}`,
        refs: [ownerId], occurred_at: now,
      });
      createDelegationCore(db, {
        agent_actor_id: actorId,
        on_behalf_of: ownerId,
        project_id: pick(input, 'project_id', 'projectId'),
        allowed_actions: pick(input, 'allowed_actions', 'allowedActions') ?? [],
        valid_until: pick(input, 'valid_until', 'validUntil'),
        created_by: createdBy ?? ownerId,
      });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return getActor(db, actorId);
  }

  db.prepare(`INSERT INTO actors (
    actor_id, type, display_name, username, password_hash, org, status, is_admin, created_at, created_by
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    actorId, type, displayName, username, passwordHash,
    pick(input, 'org') ?? null, initialStatus, isAdmin, now, createdBy,
  );
  appendDefinitionEvent(db, {
    object_type: 'actor', object_id: actorId, event_type: 'actor.created',
    actor: createdBy ?? actorId, reason: `创建主体：${displayName}`,
    refs: isAdmin ? ['admin'] : [], occurred_at: now,
  });
  return getActor(db, actorId);
}

/**
 * 设置/取消管理员。
 * @returns {object} 更新后的主体
 */
export function setActorAdmin(db, actorId, isAdmin, patch = {}) {
  const actor = getActor(db, actorId);
  if (!actor) throw Object.assign(new Error(`主体不存在：${actorId}`), { status: 404 });
  if (actor.type !== 'human' && isAdmin) {
    throw codedError('ADMIN_MUST_BE_HUMAN', '管理员必须是人员主体', 400);
  }
  const now = nowIso();
  db.prepare('UPDATE actors SET is_admin = ? WHERE actor_id = ?').run(isAdmin ? 1 : 0, actorId);
  appendDefinitionEvent(db, {
    object_type: 'actor', object_id: actorId,
    event_type: isAdmin ? 'actor.promoted' : 'actor.demoted',
    actor: pick(patch, 'actor') ?? 'system',
    reason: pick(patch, 'reason') ?? (isAdmin ? '授予管理员' : '取消管理员'),
    occurred_at: now,
  });
  return getActor(db, actorId);
}

/** 启用/停用主体；停用后其凭据立即失效，并释放其进行中的认领。 */
export function setActorStatus(db, actorId, status, patch = {}) {
  if (!ACTOR_STATUSES.includes(status)) throw new Error(`非法的主体状态：${status}`);
  const actor = getActor(db, actorId);
  if (!actor) throw Object.assign(new Error(`主体不存在：${actorId}`), { status: 404 });
  const actorName = pick(patch, 'actor') ?? 'system';
  const now = nowIso();
  db.prepare('UPDATE actors SET status = ? WHERE actor_id = ?').run(status, actorId);

  let released = 0;
  if (status === 'disabled') {
    const active = db.prepare(`SELECT claim_id FROM claims
      WHERE status = 'active' AND (actor_id = ? OR worker_id = ?)`).all(actorId, actorId);
    for (const row of active) {
      // 逐个释放：复用 claims 模块的事务与事件语义，保持任务回到 open。
      releaseClaim(db, row.claim_id, actorId, { reason: '主体被停用' });
      released += 1;
    }
  }

  appendDefinitionEvent(db, {
    object_type: 'actor', object_id: actorId,
    event_type: status === 'disabled' ? 'actor.disabled' : 'actor.enabled',
    actor: actorName,
    reason: pick(patch, 'reason') ?? `主体状态改为 ${status}`,
    refs: released ? [`released_claims:${released}`] : [],
    occurred_at: now,
  });
  return { ...getActor(db, actorId), released_claims: released };
}

/** 列出某主体的凭据（不含哈希）。 */
export function listCredentials(db, actorId) {
  const actor = getActor(db, actorId);
  if (!actor) throw Object.assign(new Error(`主体不存在：${actorId}`), { status: 404 });
  const rows = db.prepare(`SELECT credential_id, actor_id, label, expires_at, revoked_at, last_used_at, created_at
    FROM actor_credentials WHERE actor_id = ? ORDER BY created_at DESC`).all(actorId);
  return rows;
}

// ------------------------------------------------------------------ 凭据

/** 签发凭据；返回 { credential, token }，token 明文只出现这一次。 */
export function issueCredential(db, actorId, input = {}) {
  const actor = getActor(db, actorId);
  if (!actor) throw Object.assign(new Error(`主体不存在：${actorId}`), { status: 404 });
  if (actor.status !== 'active') throw codedError('ACTOR_DISABLED', '主体已停用，不能签发凭据', 409);

  // 授权码内部 ID 与明文 token 统一 sap_ 前缀，对外不再有 cred_ 这个概念。
  const credentialId = newId('sap');
  const token = `sap_${crypto.randomBytes(24).toString('hex')}`;
  const now = nowIso();
  db.prepare(`INSERT INTO actor_credentials (
    credential_id, actor_id, token_hash, token_plain, label, expires_at, revoked_at, last_used_at, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)`).run(
    credentialId, actorId, hashToken(token), token, pick(input, 'label'),
    pick(input, 'expires_at', 'expiresAt'), now,
  );
  appendDefinitionEvent(db, {
    object_type: 'credential', object_id: credentialId, event_type: 'credential.issued',
    actor: actorId, reason: `为 ${actor.display_name} 签发凭据`, refs: [actorId], occurred_at: now,
  });
  const credential = db.prepare('SELECT * FROM actor_credentials WHERE credential_id = ?').get(credentialId);
  return { credential: { ...credential, token_hash: undefined }, token };
}

/** 撤销凭据；已撤销的再次撤销保持幂等。 */
export function revokeCredential(db, credentialId, patch = {}) {
  const credential = db.prepare('SELECT * FROM actor_credentials WHERE credential_id = ?').get(credentialId);
  if (!credential) throw Object.assign(new Error(`凭据不存在：${credentialId}`), { status: 404 });
  if (credential.revoked_at) return { ...credential, token_hash: undefined };
  const now = nowIso();
  db.prepare('UPDATE actor_credentials SET revoked_at = ? WHERE credential_id = ?').run(now, credentialId);
  appendDefinitionEvent(db, {
    object_type: 'credential', object_id: credentialId, event_type: 'credential.revoked',
    actor: pick(patch, 'actor') ?? credential.actor_id,
    reason: pick(patch, 'reason') ?? '撤销凭据', refs: [credential.actor_id], occurred_at: now,
  });
  return { ...db.prepare('SELECT * FROM actor_credentials WHERE credential_id = ?').get(credentialId), token_hash: undefined };
}

/**
 * 换码：让该主体所有未撤销凭据立即失效，再签发一个新凭据。
 * 用于「管理员更新授权码，旧码失效」；返回 { revoked, credential, token }。
 */
export function rotateCredentials(db, actorId, input = {}) {
  const actor = getActor(db, actorId);
  if (!actor) throw Object.assign(new Error(`主体不存在：${actorId}`), { status: 404 });
  if (actor.status !== 'active') throw codedError('ACTOR_DISABLED', '主体已停用，不能换码', 409);

  const now = nowIso();
  const active = db.prepare(
    'SELECT credential_id FROM actor_credentials WHERE actor_id = ? AND revoked_at IS NULL',
  ).all(actorId);
  for (const row of active) {
    db.prepare('UPDATE actor_credentials SET revoked_at = ? WHERE credential_id = ?').run(now, row.credential_id);
    appendDefinitionEvent(db, {
      object_type: 'credential', object_id: row.credential_id, event_type: 'credential.revoked',
      actor: pick(input, 'actor') ?? actorId, reason: '换码：旧凭证立即失效', refs: [actorId], occurred_at: now,
    });
  }

  const issued = issueCredential(db, actorId, input);
  return { revoked: active.map((row) => row.credential_id), ...issued };
}

/** 当前身份：主体 + 凭证摘要 + 项目角色。 */
export function describeIdentity(db, actorId, credential = null) {
  const actor = getActor(db, actorId);
  if (!actor) return null;
  const memberships = db.prepare(`SELECT pm.project_id, pm.roles, p.name AS project_name
    FROM project_members pm JOIN projects p ON p.project_id = pm.project_id
    WHERE pm.actor_id = ? ORDER BY pm.added_at ASC`).all(actorId);
  return {
    actor,
    credential: credential ? {
      credential_id: credential.credential_id,
      label: credential.label ?? null,
      last_used_at: credential.last_used_at ?? null,
      created_at: credential.created_at,
    } : null,
    is_admin: Boolean(actor.is_admin),
    projects: memberships.map((row) => ({
      project_id: row.project_id,
      project_name: row.project_name,
      roles: decodeJson(row.roles, []),
    })),
  };
}

/**
 * 用 token 解析主体；校验撤销、过期、主体停用。
 * 成功时更新 last_used_at，并返回 { actor, credential }；失败返回 null。
 */
export function findActorByToken(db, token) {
  if (!token || typeof token !== 'string') return null;
  const credential = db.prepare('SELECT * FROM actor_credentials WHERE token_hash = ?').get(hashToken(token));
  if (!credential) return null;
  if (credential.revoked_at) return null;
  if (credential.expires_at && credential.expires_at <= nowIso()) return null;
  const actor = getActor(db, credential.actor_id);
  if (!actor || actor.status !== 'active') return null;
  db.prepare('UPDATE actor_credentials SET last_used_at = ? WHERE credential_id = ?')
    .run(nowIso(), credential.credential_id);
  return { actor, credential: { ...credential, token_hash: undefined } };
}

// ------------------------------------------------------------------ 委派

function createDelegationCore(db, input = {}) {
  const agentId = required(input, 'agent_actor_id', 'agentActorId');
  const ownerId = required(input, 'on_behalf_of', 'onBehalfOf');
  const agent = getActor(db, agentId);
  if (!agent) throw new Error(`Agent 不存在：${agentId}`);
  if (agent.type !== 'agent') throw new Error(`委派主体必须是 agent：${agentId}`);
  const owner = getActor(db, ownerId);
  if (!owner) throw new Error(`责任人不存在：${ownerId}`);
  if (owner.type !== 'human') throw new Error(`责任人必须是 human：${ownerId}`);

  const projectId = pick(input, 'project_id', 'projectId');
  if (projectId) assertProjectExists(db, projectId);
  const actions = pick(input, 'allowed_actions', 'allowedActions');
  const allowed = Array.isArray(actions)
    ? actions.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
    : [];
  const now = nowIso();
  const delegationId = newId('dlg');
  db.prepare(`INSERT INTO delegations (
    delegation_id, agent_actor_id, on_behalf_of, project_id, allowed_actions,
    valid_from, valid_until, revoked_at, created_by, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).run(
    delegationId, agentId, ownerId, projectId ?? null, encodeJson(allowed),
    pick(input, 'valid_from', 'validFrom') ?? now,
    pick(input, 'valid_until', 'validUntil') ?? addDays(DEFAULT_DELEGATION_DAYS),
    pick(input, 'created_by', 'createdBy') ?? ownerId, now,
  );
  appendDefinitionEvent(db, {
    object_type: 'delegation', object_id: delegationId, event_type: 'delegation.created',
    actor: pick(input, 'created_by', 'createdBy') ?? ownerId,
    reason: `委派 ${agentId} 代表 ${ownerId}`,
    refs: [agentId, ownerId, projectId].filter(Boolean), occurred_at: now,
  });
  return getDelegation(db, delegationId);
}

/** 新建委派（Agent 代表人员）。 */
export function createDelegation(db, input = {}) {
  return createDelegationCore(db, input);
}

export function getDelegation(db, delegationId) {
  return parseDelegation(db.prepare('SELECT * FROM delegations WHERE delegation_id = ?').get(delegationId));
}

/** 撤销委派；已撤销保持幂等。 */
export function revokeDelegation(db, delegationId, patch = {}) {
  const delegation = getDelegation(db, delegationId);
  if (!delegation) throw Object.assign(new Error(`委派不存在：${delegationId}`), { status: 404 });
  if (delegation.revoked_at) return delegation;
  const now = nowIso();
  db.prepare('UPDATE delegations SET revoked_at = ? WHERE delegation_id = ?').run(now, delegationId);
  appendDefinitionEvent(db, {
    object_type: 'delegation', object_id: delegationId, event_type: 'delegation.revoked',
    actor: pick(patch, 'actor') ?? delegation.on_behalf_of,
    reason: pick(patch, 'reason') ?? '撤销委派',
    refs: [delegation.agent_actor_id, delegation.on_behalf_of].filter(Boolean), occurred_at: now,
  });
  return getDelegation(db, delegationId);
}

/** 列出委派，可按 agent_actor_id / project_id 过滤。 */
export function listDelegations(db, query = {}) {
  const clauses = [];
  const params = [];
  for (const [key, column] of [['agent_actor_id', 'agent_actor_id'], ['project_id', 'project_id']]) {
    const value = pick(query, key, key === 'agent_actor_id' ? 'agentActorId' : key);
    if (value !== undefined) {
      clauses.push(`${column} = ?`);
      params.push(value);
    }
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM delegations ${where} ORDER BY created_at ASC, delegation_id ASC`)
    .all(...params).map(parseDelegation);
}

/**
 * 取该 Agent 在指定项目上当前有效的委派：
 * 未撤销、在有效期内，且 project_id 为空（全项目）或等于目标项目。
 * 项目级委派优先于全项目委派。
 */
export function activeDelegationFor(db, agentId, projectId) {
  const now = nowIso();
  const rows = db.prepare(`SELECT * FROM delegations
    WHERE agent_actor_id = ? AND revoked_at IS NULL
      AND valid_from <= ? AND valid_until >= ?
      AND (project_id IS NULL OR project_id = ?)
    ORDER BY (project_id IS NULL) ASC, valid_until DESC`)
    .all(agentId, now, now, projectId ?? null);
  return rows.length ? parseDelegation(rows[0]) : null;
}

// -------------------------------------------------------------- 项目成员

/** 添加或更新项目成员角色。 */
export function addMember(db, projectId, input = {}) {
  assertProjectExists(db, projectId);
  const actorId = required(input, 'actor_id', 'actorId');
  const actor = getActor(db, actorId);
  if (!actor) throw codedError('ACTOR_NOT_FOUND', `主体不存在：${actorId}`, 404);
  const roles = pick(input, 'roles');
  const list = Array.isArray(roles) ? roles : [];
  if (list.length === 0) throw codedError('MEMBER_ROLES_INVALID', 'roles 必须是非空数组', 400);
  for (const role of list) {
    if (!PROJECT_ROLES.includes(role)) {
      throw codedError('MEMBER_ROLE_INVALID', `非法的项目角色：${role}`, 400);
    }
  }
  const now = nowIso();
  db.prepare(`INSERT INTO project_members (project_id, actor_id, roles, added_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (project_id, actor_id) DO UPDATE SET roles = excluded.roles`)
    .run(projectId, actorId, encodeJson(list), now);
  appendEvent(db, {
    project_id: projectId, object_type: 'project_member', object_id: actorId,
    event_type: 'member.added', actor: pick(input, 'created_by', 'createdBy') ?? actorId,
    occurred_at: now, reason: `角色：${list.join(', ')}`, refs: [actorId],
  });
  return getMember(db, projectId, actorId);
}

export function getMember(db, projectId, actorId) {
  return parseMember(db.prepare('SELECT * FROM project_members WHERE project_id = ? AND actor_id = ?')
    .get(projectId, actorId));
}

export function listMembers(db, projectId) {
  const project = getProject(db, projectId);
  if (!project) throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  const rows = db.prepare(`SELECT m.*, a.display_name, a.type, a.status, a.is_admin
    FROM project_members m LEFT JOIN actors a ON a.actor_id = m.actor_id
    WHERE m.project_id = ? ORDER BY m.added_at ASC, m.actor_id ASC`).all(projectId);
  return rows.map((row) => {
    const member = parseMember(row);
    return {
      ...member,
      display_name: row.display_name ?? member.actor_id,
      type: row.type ?? null,
      status: row.status ?? null,
      is_admin: Boolean(row.is_admin),
      role_labels: (member.roles || []).map((role) => PROJECT_ROLE_LABELS[role] ?? role),
    };
  });
}

/**
 * 移除项目成员（P4 §3）：只删除成员关系，不删除 actor、任务与评审历史。
 * - 项目不存在 404 PROJECT_NOT_FOUND；成员不存在 404 MEMBER_NOT_FOUND。
 * @returns {{removed: true, project_id: string, actor_id: string}}
 */
export function removeMember(db, projectId, actorId, patch = {}) {
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
  const member = getMember(db, projectId, actorId);
  if (!member) {
    throw codedError('MEMBER_NOT_FOUND', `项目成员不存在：${projectId} / ${actorId}`, 404);
  }
  if ((member.roles || []).includes('owner')) {
    const owners = db.prepare(`SELECT COUNT(*) AS n FROM project_members
      WHERE project_id = ? AND roles LIKE '%"owner"%'`).get(projectId);
    if (Number(owners?.n ?? 0) <= 1) {
      throw codedError('LAST_OWNER_REQUIRED', '项目至少需要保留一位负责人', 409);
    }
  }
  db.prepare('DELETE FROM project_members WHERE project_id = ? AND actor_id = ?')
    .run(projectId, actorId);
  appendEvent(db, {
    project_id: projectId, object_type: 'project_member', object_id: actorId,
    event_type: 'project_member.removed',
    actor: pick(patch, 'actor') ?? actorId,
    occurred_at: nowIso(), reason: pick(patch, 'reason') ?? '移除项目成员',
    refs: [actorId],
  });
  return { removed: true, project_id: projectId, actor_id: actorId };
}
