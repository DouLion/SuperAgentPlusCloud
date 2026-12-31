// 工作区事实快照（L2 协作记忆的「事实」那一半）。
//
// task_intents 记的是「谁声明打算改什么」，那是声明；不公告的人查不到。
// 本表记的是「这个工作区当时实际处于什么状态」，那是事实（git status 的输出）。
// check_overlap 把两者合起来，才能指出「被改了、但没有任何意图覆盖」的文件。
//
// 由能跑 git 的客户端采集上报：Center 通常部署在容器里，看不到宿主的工作树，
// 所以 Center 不自己跑 git，只存客户端报上来的事实。上报的是 git 原始输出，
// 不是客户端自己的判断。

import { codedError, decodeJson, encodeJson, newId, nowIso, pick } from './json.mjs';

/** 非负整数；非法值一律按 0（拿不到就报 0，不猜）。 */
function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 快照超过这个时间算过期：客户端应该在开工前重新采一次。 */
export const SNAPSHOT_FRESH_MS = 10 * 60 * 1000;

/** 每个工作区保留的快照条数，避免无限增长。 */
const KEEP_PER_WORKSPACE = 50;

/**
 * 归一化 dirty_files：既接受字符串数组，也接受 {path, status} 数组。
 * git status --porcelain 的输出由客户端解析后传进来。
 */
function normalizeDirtyFiles(value) {
  if (value === undefined || value === null) return [];
  const list = typeof value === 'string' ? decodeJson(value, null) : value;
  if (!Array.isArray(list)) {
    throw codedError('WORKSPACE_SNAPSHOT_INVALID', 'dirty_files 必须是数组', 400);
  }
  const out = [];
  for (const item of list) {
    if (typeof item === 'string') {
      const filePath = item.trim();
      if (filePath) out.push({ path: filePath, status: '' });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const filePath = String(item.path ?? item.file ?? '').trim();
    if (!filePath) continue;
    out.push({ path: filePath, status: String(item.status ?? '').trim() });
  }
  return out;
}

function parseRow(row) {
  if (!row) return null;
  return {
    snapshot_id: row.snapshot_id,
    project_id: row.project_id ?? null,
    workspace_dir: row.workspace_dir,
    captured_by: row.captured_by ?? null,
    branch: row.branch ?? null,
    head: row.head ?? null,
    behind_count: Number(row.behind_count ?? 0),
    ahead_count: Number(row.ahead_count ?? 0),
    dirty_files: decodeJson(row.dirty_files, []),
    captured_at: row.captured_at,
  };
}

/** 上报一条工作区快照。 */
export function saveWorkspaceSnapshot(db, input = {}) {
  const workspaceDir = String(pick(input, 'workspace_dir', 'workspaceDir') ?? '').trim();
  if (!workspaceDir) {
    throw codedError('WORKSPACE_SNAPSHOT_FIELD_REQUIRED', '缺少必填字段：workspace_dir', 400);
  }
  const files = normalizeDirtyFiles(pick(input, 'dirty_files', 'dirtyFiles'));
  const snapshotId = pick(input, 'snapshot_id', 'snapshotId') ?? newId('wss');
  const capturedAt = pick(input, 'captured_at', 'capturedAt') ?? nowIso();

  db.prepare(
    `INSERT INTO workspace_snapshots (
       snapshot_id, project_id, workspace_dir, captured_by, branch, head,
       behind_count, ahead_count, dirty_files, captured_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    snapshotId,
    pick(input, 'project_id', 'projectId') ?? null,
    workspaceDir,
    pick(input, 'captured_by', 'capturedBy') ?? null,
    pick(input, 'branch') ?? null,
    pick(input, 'head') ?? null,
    toCount(pick(input, 'behind_count', 'behindCount')),
    toCount(pick(input, 'ahead_count', 'aheadCount')),
    encodeJson(files),
    capturedAt,
  );

  // 只留最近 N 条：快照是过程数据，历史价值低于它占的空间。
  db.prepare(
    `DELETE FROM workspace_snapshots
     WHERE workspace_dir = ? AND snapshot_id NOT IN (
       SELECT snapshot_id FROM workspace_snapshots
       WHERE workspace_dir = ? ORDER BY captured_at DESC LIMIT ?
     )`,
  ).run(workspaceDir, workspaceDir, KEEP_PER_WORKSPACE);

  return getWorkspaceSnapshot(db, snapshotId);
}

export function getWorkspaceSnapshot(db, snapshotId) {
  const row = db.prepare('SELECT * FROM workspace_snapshots WHERE snapshot_id = ?')
    .get(String(snapshotId ?? ''));
  if (!row) throw codedError('WORKSPACE_SNAPSHOT_NOT_FOUND', `快照不存在：${snapshotId}`, 404);
  return parseRow(row);
}

/** 某个工作区最近的一次快照；没有返回 null。 */
export function latestWorkspaceSnapshot(db, workspaceDir) {
  const dir = String(workspaceDir ?? '').trim();
  if (!dir) return null;
  const row = db.prepare(
    `SELECT * FROM workspace_snapshots
     WHERE workspace_dir = ? ORDER BY captured_at DESC LIMIT 1`,
  ).get(dir);
  return parseRow(row);
}

/**
 * 计算「被改了但没人认领」的文件。
 * @param {Array<{path: string, status?: string}>} dirtyFiles 快照里的未提交文件
 * @param {Array<{intent_id: string, actor_id: string, file_scope: string[]}>} intents 活跃意图
 * @returns {{unclaimed: Array, claimed: Array}} 未认领 / 已认领（带认领者）
 */
export function splitDirtyByClaims(dirtyFiles = [], intents = []) {
  const owners = new Map();
  for (const intent of intents) {
    for (const file of intent.file_scope ?? []) {
      if (!owners.has(file)) owners.set(file, []);
      owners.get(file).push(intent.intent_id);
    }
  }
  const unclaimed = [];
  const claimed = [];
  for (const file of dirtyFiles) {
    const by = owners.get(file.path) ?? [];
    if (by.length === 0) unclaimed.push(file);
    else claimed.push({ ...file, intent_ids: by });
  }
  return { unclaimed, claimed };
}

/** 快照是否过期。 */
export function isSnapshotStale(snapshot, now = Date.now()) {
  if (!snapshot) return true;
  const at = Date.parse(snapshot.captured_at);
  if (!Number.isFinite(at)) return true;
  return now - at > SNAPSHOT_FRESH_MS;
}
