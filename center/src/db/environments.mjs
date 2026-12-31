// 部署环境：项目部署到客户服务器后的访问信息（地址、账号、远程方式）。
//
// 安全边界：
//   · 凭据（用户名密码 / 密钥路径）用 AES-256-GCM 加密存 credential_enc；
//   · 向日葵号、VPN 配置同样加密存 remote_config_enc；
//   · 界面与 MCP 只看到 credential_hint / remote_hint（脱敏），拿不到真值；
//   · 只有服务端需要真正去连的时候才解密（getEnvironmentSecrets）。
//
// is_current：一个项目同一时刻只有一个「当前生效」环境，新增时自动把同项目的其它环境置 0。

import { appendEvent } from './events.mjs';
import { assertProjectExists } from './projects.mjs';
import { codedError, newId, nowIso, pick, required } from './json.mjs';
import { credentialHint, maskSecret, openSecret, sealSecret } from './secrets.mjs';
import { SHARED_ASSET_SCOPE_FILTER, resolveAssetProjectId } from './platform-project.mjs';

export const ENVIRONMENT_SCOPES = ['platform', 'team', 'industry', 'project'];
export const ENVIRONMENT_AUTH_MODES = ['none', 'password', 'key', 'sso'];
export const ENVIRONMENT_REMOTE_TOOLS = ['sunflower', 'vpn', 'rdp', 'ssh', 'other'];

/** 脱敏视图（给前端 / MCP）。永远不含密码与远程配置明文。 */
export function publicEnvironment(row) {
  if (!row) return null;
  return {
    env_id: row.env_id,
    scope: row.scope,
    project_id: row.project_id,
    name: row.name,
    url: row.url || '',
    host: row.host || '',
    port: row.port ?? null,
    auth_mode: row.auth_mode,
    credential_hint: row.credential_hint || '',
    has_credential: Boolean(row.credential_enc),
    remote_tool: row.remote_tool || null,
    remote_hint: row.remote_hint || '',
    has_remote_config: Boolean(row.remote_config_enc),
    is_current: Boolean(row.is_current),
    deployed_version: row.deployed_version || '',
    note: row.note || '',
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** 内部视图：带解密后的凭据（只在服务端真正要连接时使用）。 */
export function getEnvironmentSecrets(db, envId) {
  const row = db.prepare('SELECT * FROM environments WHERE env_id = ?').get(String(envId || '')) ?? null;
  if (!row) return null;
  return {
    ...publicEnvironment(row),
    credential: openSecret(row.credential_enc, db, { json: true }),
    remote_config: openSecret(row.remote_config_enc, db, { json: true }),
  };
}

export function getEnvironment(db, envId) {
  return db.prepare('SELECT * FROM environments WHERE env_id = ?').get(String(envId || '')) ?? null;
}

/**
 * 列部署环境。
 * @param {object} db
 * @param {{scope?: string, project_id?: string, is_current?: boolean, q?: string}} [query]
 */
export function listEnvironments(db, query = {}) {
  const where = [];
  const params = [];
  const scope = pick(query, 'scope');
  if (scope) {
    if (!ENVIRONMENT_SCOPES.includes(scope)) {
      throw codedError('ENVIRONMENT_SCOPE_INVALID', `非法的环境范围：${scope}`, 400);
    }
    where.push('scope = ?');
    params.push(scope);
  }
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    // 归属之外还要看得到平台/团队/行业级共享环境（dmem_ec91c2f9）。
    where.push(`(project_id = ? OR ${SHARED_ASSET_SCOPE_FILTER})`);
    params.push(String(projectId));
  }
  if (pick(query, 'is_current') !== undefined) {
    where.push('is_current = ?');
    params.push(pick(query, 'is_current') ? 1 : 0);
  }
  const sql = `SELECT * FROM environments
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY is_current DESC, created_at ASC`;
  return db.prepare(sql).all(...params).map(publicEnvironment);
}

function normalizeScope(input) {
  const scope = pick(input, 'scope') ?? 'project';
  if (!ENVIRONMENT_SCOPES.includes(scope)) {
    throw codedError('ENVIRONMENT_SCOPE_INVALID', `非法的环境范围：${scope}`, 400);
  }
  const projectId = pick(input, 'project_id', 'projectId') ?? null;
  if (scope === 'project' && !projectId) {
    throw codedError('ENVIRONMENT_PROJECT_REQUIRED', '项目侧环境必须指定 project_id', 400);
  }
  return { scope, projectId };
}

/** 校验远程方式。 */
function normalizeRemoteTool(value) {
  if (value === undefined || value === null || value === '') return null;
  const tool = String(value);
  if (!ENVIRONMENT_REMOTE_TOOLS.includes(tool)) {
    throw codedError('ENVIRONMENT_REMOTE_TOOL_INVALID', `非法的远程方式：${tool}`, 400);
  }
  return tool;
}

/** 凭据 → 加密负载 + 脱敏提示。 */
function packCredential(db, input) {
  const credential = {
    username: pick(input, 'username') ?? '',
    password: pick(input, 'password') ?? '',
    key_path: pick(input, 'key_path', 'keyPath') ?? '',
  };
  const hasAny = credential.username || credential.password || credential.key_path;
  if (!hasAny) return { enc: null, hint: '' };
  return {
    enc: sealSecret(credential, db),
    hint: credentialHint(credential),
  };
}

/** 远程配置 → 加密负载 + 脱敏提示。 */
function packRemoteConfig(db, input, tool) {
  if (!tool) return { enc: null, hint: '' };
  const config = {
    id: pick(input, 'remote_id', 'remoteId') ?? '',
    password: pick(input, 'remote_password', 'remotePassword') ?? '',
    vpn_name: pick(input, 'vpn_name', 'vpnName') ?? '',
    vpn_address: pick(input, 'vpn_address', 'vpnAddress') ?? '',
    note: pick(input, 'remote_note', 'remoteNote') ?? '',
  };
  const hasAny = Object.values(config).some(Boolean);
  if (!hasAny) return { enc: null, hint: '' };
  // 提示只暴露非敏感部分（如向日葵号后四位、VPN 名称）
  const hintParts = [];
  if (config.id) hintParts.push(`${tool} ${maskSecret(config.id)}`);
  if (config.vpn_name) hintParts.push(`VPN ${config.vpn_name}`);
  if (config.vpn_address) hintParts.push(config.vpn_address);
  return {
    enc: sealSecret(config, db),
    hint: hintParts.join(' / '),
  };
}

export function createEnvironment(db, input = {}) {
  const { scope, projectId } = normalizeScope(input);
  // 平台/团队/行业级环境也要有归属项目（events 外键要求），默认挂系统项目。
  const ownerProjectId = resolveAssetProjectId(db, { scope, project_id: projectId });
  assertProjectExists(db, ownerProjectId);
  const name = required(input, 'name');
  const authMode = pick(input, 'auth_mode', 'authMode') ?? 'none';
  if (!ENVIRONMENT_AUTH_MODES.includes(authMode)) {
    throw codedError('ENVIRONMENT_AUTH_INVALID', `非法的认证方式：${authMode}`, 400);
  }
  const remoteTool = normalizeRemoteTool(pick(input, 'remote_tool', 'remoteTool'));
  const { enc: credentialEnc, hint: credentialHintText } = packCredential(db, input);
  const { enc: remoteEnc, hint: remoteHint } = packRemoteConfig(db, input, remoteTool);

  const envId = pick(input, 'env_id', 'envId') ?? newId('env');
  const now = nowIso();
  const isCurrent = pick(input, 'is_current', 'isCurrent') !== false ? 1 : 0;

  // 同一项目只保留一个当前生效环境。
  if (isCurrent && projectId) {
    db.prepare('UPDATE environments SET is_current = 0 WHERE project_id = ?').run(ownerProjectId);
  }

  db.prepare(`INSERT INTO environments (
    env_id, scope, project_id, name, url, host, port,
    auth_mode, credential_enc, credential_hint,
    remote_tool, remote_config_enc, remote_hint,
    is_current, deployed_version, note,
    created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    envId, scope, ownerProjectId, name,
    pick(input, 'url') ?? '',
    pick(input, 'host') ?? '',
    Number.isFinite(Number(pick(input, 'port'))) ? Number(pick(input, 'port')) : null,
    authMode, credentialEnc, credentialHintText,
    remoteTool, remoteEnc, remoteHint,
    isCurrent,
    pick(input, 'deployed_version', 'deployedVersion') ?? '',
    pick(input, 'note') ?? '',
    pick(input, 'created_by', 'createdBy') ?? null,
    now, now,
  );

  appendEvent(db, {
    project_id: ownerProjectId,
    object_type: 'environment',
    object_id: envId,
    event_type: 'environment.created',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: `${name}${pick(input, 'url') ? ` → ${pick(input, 'url')}` : ''}`,
    refs: [],
  });

  return publicEnvironment(getEnvironment(db, envId));
}

export function updateEnvironment(db, envId, input = {}) {
  const row = getEnvironment(db, envId);
  if (!row) throw codedError('ENVIRONMENT_NOT_FOUND', `部署环境不存在：${envId}`, 404);

  const fields = [];
  const params = [];
  const set = (column, value) => { fields.push(`${column} = ?`); params.push(value); };

  if (pick(input, 'name') !== undefined) set('name', required(input, 'name'));
  if (pick(input, 'url') !== undefined) set('url', pick(input, 'url') ?? '');
  if (pick(input, 'host') !== undefined) set('host', pick(input, 'host') ?? '');
  if (pick(input, 'port') !== undefined) {
    const port = Number(pick(input, 'port'));
    set('port', Number.isFinite(port) ? port : null);
  }
  if (pick(input, 'auth_mode', 'authMode') !== undefined) {
    const authMode = pick(input, 'auth_mode', 'authMode');
    if (!ENVIRONMENT_AUTH_MODES.includes(authMode)) {
      throw codedError('ENVIRONMENT_AUTH_INVALID', `非法的认证方式：${authMode}`, 400);
    }
    set('auth_mode', authMode);
  }
  if (pick(input, 'deployed_version', 'deployedVersion') !== undefined) {
    set('deployed_version', pick(input, 'deployed_version', 'deployedVersion') ?? '');
  }
  if (pick(input, 'note') !== undefined) set('note', pick(input, 'note') ?? '');

  // 凭据与远程配置：只在显式传了才更新（不传表示「保持原样」）。
  const hasCredentialInput = ['username', 'password', 'key_path', 'keyPath']
    .some((key) => pick(input, key) !== undefined);
  if (hasCredentialInput) {
    const { enc, hint } = packCredential(db, input);
    set('credential_enc', enc);
    set('credential_hint', hint);
  }

  const remoteTool = pick(input, 'remote_tool', 'remoteTool') !== undefined
    ? normalizeRemoteTool(pick(input, 'remote_tool', 'remoteTool'))
    : row.remote_tool;
  if (pick(input, 'remote_tool', 'remoteTool') !== undefined) set('remote_tool', remoteTool);
  const hasRemoteInput = ['remote_id', 'remoteId', 'remote_password', 'remotePassword',
    'vpn_name', 'vpnName', 'vpn_address', 'vpnAddress', 'remote_note', 'remoteNote']
    .some((key) => pick(input, key) !== undefined);
  if (hasRemoteInput) {
    const { enc, hint } = packRemoteConfig(db, input, remoteTool);
    set('remote_config_enc', enc);
    set('remote_hint', hint);
  }

  if (pick(input, 'is_current', 'isCurrent') !== undefined) {
    const isCurrent = pick(input, 'is_current', 'isCurrent') ? 1 : 0;
    if (isCurrent && row.project_id) {
      db.prepare('UPDATE environments SET is_current = 0 WHERE project_id = ?').run(row.project_id);
    }
    set('is_current', isCurrent);
  }

  if (fields.length === 0) return publicEnvironment(row);

  const now = nowIso();
  set('updated_at', now);
  params.push(envId);
  db.prepare(`UPDATE environments SET ${fields.join(', ')} WHERE env_id = ?`).run(...params);

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'environment',
    object_id: envId,
    event_type: 'environment.updated',
    actor: pick(input, 'updated_by', 'updatedBy') ?? 'system',
    occurred_at: now,
    reason: `更新部署环境：${pick(input, 'name') ?? row.name}`,
    refs: [],
  });

  return publicEnvironment(getEnvironment(db, envId));
}

export function deleteEnvironment(db, envId, input = {}) {
  const row = getEnvironment(db, envId);
  if (!row) throw codedError('ENVIRONMENT_NOT_FOUND', `部署环境不存在：${envId}`, 404);
  db.prepare('DELETE FROM environments WHERE env_id = ?').run(envId);
  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'environment',
    object_id: envId,
    event_type: 'environment.deleted',
    actor: pick(input, 'actor') ?? 'system',
    occurred_at: nowIso(),
    reason: `删除部署环境：${row.name}`,
    refs: [],
  });
  return true;
}
