// 数据资产登记：DEM、遥感影像、模型数据、图纸这类「大文件只记位置」。
//
// 设计原则（用户明确要求）：
//   · 大数据不可能存在 SAP 服务器上，所以库里只登记「在哪、多大、什么坐标系、找谁要」；
//   · location_kind=request 表示「没有现成位置，需要向 owner 申请」；
//   · 绝不把文件本体或下载链接的凭据写进这里（凭据走 environments / project_data_sources）。
//
// 与 project_data_sources 的区别：
//   · project_data_sources = 可以通过 HTTP 查询的服务（AI 能直接调）；
//   · data_assets        = 需要人去取的离线数据（AI 只能告诉你「在哪、找谁」）。

import { appendEvent } from './events.mjs';
import { assertProjectExists } from './projects.mjs';
import { codedError, encodeJson, newId, nowIso, pick, required } from './json.mjs';
import { SHARED_ASSET_SCOPE_FILTER, resolveAssetProjectId } from './platform-project.mjs';

export const DATA_ASSET_SCOPES = ['platform', 'team', 'industry', 'project'];
export const DATA_ASSET_KINDS = ['dem', 'remote_sensing', 'model', 'drawing', 'database', 'dataset', 'other'];
export const DATA_LOCATION_KINDS = ['path', 'share', 'nas', 'cloud', 'request'];

export function publicDataAsset(row) {
  if (!row) return null;
  return {
    asset_id: row.asset_id,
    scope: row.scope,
    project_id: row.project_id,
    name: row.name,
    kind: row.kind,
    location: row.location,
    location_kind: row.location_kind,
    size_hint: row.size_hint || '',
    format: row.format || '',
    crs: row.crs || '',
    owner: row.owner || '',
    contact: row.contact || '',
    license: row.license || '',
    note: row.note || '',
    enabled: Boolean(row.enabled),
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function getDataAsset(db, assetId) {
  return db.prepare('SELECT * FROM data_assets WHERE asset_id = ?').get(String(assetId || '')) ?? null;
}

/**
 * 列数据资产。
 * @param {object} db
 * @param {{scope?: string, project_id?: string, kind?: string,
 *          q?: string, enabled?: boolean, limit?: number}} [query]
 */
export function listDataAssets(db, query = {}) {
  const where = [];
  const params = [];
  const scope = pick(query, 'scope');
  if (scope) {
    if (!DATA_ASSET_SCOPES.includes(scope)) {
      throw codedError('DATA_ASSET_SCOPE_INVALID', `非法的数据范围：${scope}`, 400);
    }
    where.push('scope = ?');
    params.push(scope);
  }
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    // 归属之外还要看得到平台/团队/行业级共享数据资产（dmem_ec91c2f9）。
    where.push(`(project_id = ? OR ${SHARED_ASSET_SCOPE_FILTER})`);
    params.push(String(projectId));
  }
  const kind = pick(query, 'kind');
  if (kind) {
    if (!DATA_ASSET_KINDS.includes(kind)) {
      throw codedError('DATA_ASSET_KIND_INVALID', `非法的数据类型：${kind}`, 400);
    }
    where.push('kind = ?');
    params.push(kind);
  }
  if (pick(query, 'enabled') !== undefined) {
    where.push('enabled = ?');
    params.push(pick(query, 'enabled') ? 1 : 0);
  }
  const q = String(pick(query, 'q') ?? '').trim();
  if (q) {
    where.push('(name LIKE ? OR location LIKE ? OR note LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const limit = Math.min(Number(pick(query, 'limit') ?? 200) || 200, 500);
  const sql = `SELECT * FROM data_assets
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY kind ASC, name ASC
    LIMIT ?`;
  params.push(limit);
  return db.prepare(sql).all(...params).map(publicDataAsset);
}

function normalizeScope(input) {
  const scope = pick(input, 'scope') ?? 'project';
  if (!DATA_ASSET_SCOPES.includes(scope)) {
    throw codedError('DATA_ASSET_SCOPE_INVALID', `非法的数据范围：${scope}`, 400);
  }
  const projectId = pick(input, 'project_id', 'projectId') ?? null;
  if (scope === 'project' && !projectId) {
    throw codedError('DATA_ASSET_PROJECT_REQUIRED', '项目侧数据必须指定 project_id', 400);
  }
  return { scope, projectId };
}

export function createDataAsset(db, input = {}) {
  const { scope, projectId } = normalizeScope(input);
  // 平台/团队/行业级资产也要有归属项目（events 外键要求），默认挂系统项目。
  const ownerProjectId = resolveAssetProjectId(db, { scope, project_id: projectId });
  assertProjectExists(db, ownerProjectId);
  const kind = pick(input, 'kind') ?? 'other';
  if (!DATA_ASSET_KINDS.includes(kind)) {
    throw codedError('DATA_ASSET_KIND_INVALID', `非法的数据类型：${kind}`, 400);
  }
  const locationKind = pick(input, 'location_kind', 'locationKind') ?? 'path';
  if (!DATA_LOCATION_KINDS.includes(locationKind)) {
    throw codedError('DATA_LOCATION_KIND_INVALID', `非法的位置类型：${locationKind}`, 400);
  }
  const name = required(input, 'name');
  const location = String(pick(input, 'location') ?? '').trim();
  if (!location) {
    throw codedError('DATA_LOCATION_REQUIRED', '必须登记数据位置，或写明向谁申请', 400);
  }

  const assetId = pick(input, 'asset_id', 'assetId') ?? newId('data');
  const now = nowIso();
  db.prepare(`INSERT INTO data_assets (
    asset_id, scope, project_id, name, kind, location, location_kind,
    size_hint, format, crs, owner, contact, license, note,
    enabled, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    assetId, scope, ownerProjectId, name, kind, location, locationKind,
    pick(input, 'size_hint', 'sizeHint') ?? '',
    pick(input, 'format') ?? '',
    pick(input, 'crs') ?? '',
    pick(input, 'owner') ?? '',
    pick(input, 'contact') ?? '',
    pick(input, 'license') ?? '',
    pick(input, 'note') ?? '',
    pick(input, 'enabled') === false ? 0 : 1,
    pick(input, 'created_by', 'createdBy') ?? null,
    now, now,
  );

  appendEvent(db, {
    project_id: ownerProjectId,
    object_type: 'data_asset',
    object_id: assetId,
    event_type: 'data_asset.created',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: `${name}（${kind}）→ ${location}`,
    refs: [location],
  });

  return publicDataAsset(getDataAsset(db, assetId));
}

export function updateDataAsset(db, assetId, input = {}) {
  const row = getDataAsset(db, assetId);
  if (!row) throw codedError('DATA_ASSET_NOT_FOUND', `数据资产不存在：${assetId}`, 404);

  const fields = [];
  const params = [];
  const set = (column, value) => { fields.push(`${column} = ?`); params.push(value); };

  if (pick(input, 'name') !== undefined) set('name', required(input, 'name'));
  if (pick(input, 'kind') !== undefined) {
    const kind = pick(input, 'kind');
    if (!DATA_ASSET_KINDS.includes(kind)) {
      throw codedError('DATA_ASSET_KIND_INVALID', `非法的数据类型：${kind}`, 400);
    }
    set('kind', kind);
  }
  if (pick(input, 'location') !== undefined) {
    const location = String(pick(input, 'location') ?? '').trim();
    if (!location) throw codedError('DATA_LOCATION_REQUIRED', '必须登记数据位置', 400);
    set('location', location);
  }
  if (pick(input, 'location_kind', 'locationKind') !== undefined) {
    const locationKind = pick(input, 'location_kind', 'locationKind');
    if (!DATA_LOCATION_KINDS.includes(locationKind)) {
      throw codedError('DATA_LOCATION_KIND_INVALID', `非法的位置类型：${locationKind}`, 400);
    }
    set('location_kind', locationKind);
  }
  for (const [key, column] of [
    ['size_hint', 'size_hint'], ['sizeHint', 'size_hint'],
    ['format', 'format'], ['crs', 'crs'],
    ['owner', 'owner'], ['contact', 'contact'],
    ['license', 'license'], ['note', 'note'],
  ]) {
    if (pick(input, key) !== undefined) set(column, pick(input, key) ?? '');
  }
  if (pick(input, 'enabled') !== undefined) set('enabled', pick(input, 'enabled') ? 1 : 0);

  if (fields.length === 0) return publicDataAsset(row);

  const now = nowIso();
  set('updated_at', now);
  params.push(assetId);
  db.prepare(`UPDATE data_assets SET ${fields.join(', ')} WHERE asset_id = ?`).run(...params);

  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'data_asset',
    object_id: assetId,
    event_type: 'data_asset.updated',
    actor: pick(input, 'updated_by', 'updatedBy') ?? 'system',
    occurred_at: now,
    reason: `更新数据资产：${pick(input, 'name') ?? row.name}`,
    refs: [],
  });

  return publicDataAsset(getDataAsset(db, assetId));
}

export function deleteDataAsset(db, assetId, input = {}) {
  const row = getDataAsset(db, assetId);
  if (!row) throw codedError('DATA_ASSET_NOT_FOUND', `数据资产不存在：${assetId}`, 404);
  db.prepare('DELETE FROM data_assets WHERE asset_id = ?').run(assetId);
  appendEvent(db, {
    project_id: row.project_id,
    object_type: 'data_asset',
    object_id: assetId,
    event_type: 'data_asset.deleted',
    actor: pick(input, 'actor') ?? 'system',
    occurred_at: nowIso(),
    reason: `删除数据资产登记：${row.name}`,
    refs: [],
  });
  return true;
}
