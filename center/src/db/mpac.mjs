// L2 协作记忆（MPAC）：任务意图、文件范围、冲突检测、当前参与者。
//
// 解决的问题：两个人同时改一个文件，谁都不知道对方在改。
// 流程：begin_task 公告意图 → check_overlap 查冲突 → 干活 → submit_change 提交 → yield_task 释放
//
// 跟 L6（经验）的区别：
//   L6 是「做完之后记住怎么做的」
//   L2 是「现在谁在做什、占了哪些文件」
import { codedError, newId, notFound } from './json.mjs';
import { isSnapshotStale, latestWorkspaceSnapshot, splitDirtyByClaims } from './workspace-snapshots.mjs';

/** 租约默认 30 分钟，跟 claims 表保持一致。 */
const DEFAULT_LEASE_MS = 30 * 60 * 1000;

function parseArray(raw) {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function parseRow(row) {
  if (!row) return null;
  const now = Date.now();
  const leaseExpired = row.lease_expires_at
    ? Date.parse(row.lease_expires_at) <= now
    : false;
  return {
    intent_id: row.intent_id,
    project_id: row.project_id,
    task_id: row.task_id ?? null,
    actor_id: row.actor_id,
    workspace_dir: row.workspace_dir,
    goal: row.goal,
    file_scope: parseArray(row.file_scope),
    status: leaseExpired && row.status === 'active' ? 'expired' : row.status,
    begun_at: row.begun_at,
    yielded_at: row.yielded_at ?? null,
    yield_reason: row.yield_reason ?? null,
    lease_expires_at: row.lease_expires_at ?? null,
    lease_expired: leaseExpired,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** 列出当前活跃的任务意图（按开始时间倒序）。 */
export function listTaskIntents(db, query = {}) {
  const projectId = String(query.project_id ?? '').trim();
  const workspaceDir = String(query.workspace_dir ?? '').trim();
  const actorId = String(query.actor_id ?? '').trim();
  const status = String(query.status ?? 'active');
  const limit = Math.min(Number(query.limit) || 50, 100);

  const clauses = [];
  const params = [];
  if (projectId) { clauses.push('project_id = ?'); params.push(projectId); }
  if (workspaceDir) { clauses.push('workspace_dir = ?'); params.push(workspaceDir); }
  if (actorId) { clauses.push('actor_id = ?'); params.push(actorId); }
  if (status) { clauses.push('status = ?'); params.push(status); }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(
    `SELECT * FROM task_intents ${where} ORDER BY begun_at DESC LIMIT ?`,
  ).all(...params, limit).map(parseRow);
}

export function getTaskIntent(db, intentId) {
  const row = db.prepare('SELECT * FROM task_intents WHERE intent_id = ?').get(String(intentId));
  if (!row) throw notFound(`任务意图不存在：${intentId}`);
  return parseRow(row);
}

/**
 * 公告任务意图（MPAC begin_task）。
 * 同一 workspace 下同一 actor 只能有一条 active 意图，重复调用会先释放旧的。
 */
export function beginTaskIntent(db, input = {}) {
  const projectId = String(input.project_id ?? '').trim();
  if (!projectId) throw codedError('INTENT_PROJECT_REQUIRED', '缺少必填字段：project_id', 400);

  const actorId = String(input.actor_id ?? '').trim();
  if (!actorId) throw codedError('INTENT_ACTOR_REQUIRED', '缺少必填字段：actor_id', 400);

  const workspaceDir = String(input.workspace_dir ?? '').trim();
  if (!workspaceDir) throw codedError('INTENT_WORKSPACE_REQUIRED', '缺少必填字段：workspace_dir', 400);

  const goal = String(input.goal ?? '').trim();
  if (!goal) throw codedError('INTENT_GOAL_REQUIRED', '缺少必填字段：goal', 400);

  const fileScope = Array.isArray(input.file_scope)
    ? input.file_scope.map((one) => String(one).trim()).filter(Boolean)
    : [];

  const now = new Date().toISOString();
  const leaseMs = Number(input.lease_ms) > 0 ? Number(input.lease_ms) : DEFAULT_LEASE_MS;
  const intentId = input.intent_id || newId('int');

  db.exec('BEGIN');
  try {
    // 同一 workspace 下同一 actor 的旧意图先释放，避免堆一堆 active
    const stale = db.prepare(
      `SELECT intent_id FROM task_intents
       WHERE actor_id = ? AND workspace_dir = ? AND status = 'active'`,
    ).all(actorId, workspaceDir);
    for (const one of stale) {
      db.prepare(
        `UPDATE task_intents SET status = 'yielded', yielded_at = ?, yield_reason = ? WHERE intent_id = ?`,
      ).run(now, '被新的 begin_task 取代', one.intent_id);
    }

    db.prepare(`INSERT INTO task_intents (
      intent_id, project_id, task_id, actor_id, workspace_dir, goal, file_scope,
      status, begun_at, lease_expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`).run(
      intentId,
      projectId,
      String(input.task_id ?? '').trim() || null,
      actorId,
      workspaceDir,
      goal,
      JSON.stringify(fileScope),
      now,
      new Date(Date.now() + leaseMs).toISOString(),
      now,
      now,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getTaskIntent(db, intentId);
}

/**
 * 工作区事实：最近一次上报的 git 快照 + 活跃意图覆盖情况。
 *
 * 回答的是「不公告就改文件」这类问题：`unclaimed` 里是工作区里有改动、
 * 但没有任何活跃意图覆盖的文件 —— 要么是别人偷偷改的，要么是历史遗留。
 */
export function workspaceState(db, workspaceDir) {
  const dir = String(workspaceDir ?? '').trim();
  if (!dir) return null;

  const snapshot = latestWorkspaceSnapshot(db, dir);
  const intents = db.prepare(
    `SELECT intent_id, actor_id, file_scope FROM task_intents
     WHERE workspace_dir = ? AND status = 'active'`,
  ).all(dir).map((row) => ({
    intent_id: row.intent_id,
    actor_id: row.actor_id,
    file_scope: parseArray(row.file_scope),
  }));

  const dirty = snapshot?.dirty_files ?? [];
  const { unclaimed, claimed } = splitDirtyByClaims(dirty, intents);
  const ageMs = snapshot ? Date.now() - Date.parse(snapshot.captured_at) : null;

  return {
    workspace_dir: dir,
    has_snapshot: Boolean(snapshot),
    captured_at: snapshot?.captured_at ?? null,
    captured_by: snapshot?.captured_by ?? null,
    branch: snapshot?.branch ?? null,
    head: snapshot?.head ?? null,
    behind_count: snapshot?.behind_count ?? 0,
    ahead_count: snapshot?.ahead_count ?? 0,
    needs_pull: (snapshot?.behind_count ?? 0) > 0,
    age_seconds: Number.isFinite(ageMs) ? Math.max(0, Math.round(ageMs / 1000)) : null,
    stale: isSnapshotStale(snapshot),
    dirty_count: dirty.length,
    unclaimed_count: unclaimed.length,
    unclaimed,
    claimed_count: claimed.length,
    active_intents: intents.length,
  };
}

/**
 * 检查文件范围冲突（MPAC check_overlap）。
 *
 * 返回同一 workspace 下其他 active 意图里跟给定文件列表有交集的，
 * 并附带工作区事实（快照 + 未被任何意图认领的脏文件）。
 *
 * file_scope 可以为空 —— 为空时只返回工作区事实，
 * 这正是「先看看这地方有没有人在动」的用法。
 */
export function checkOverlap(db, input = {}) {
  const workspaceDir = String(input.workspace_dir ?? '').trim();
  if (!workspaceDir) throw codedError('OVERLAP_WORKSPACE_REQUIRED', '缺少必填字段：workspace_dir', 400);

  const files = Array.isArray(input.file_scope)
    ? input.file_scope.map((one) => String(one).trim()).filter(Boolean)
    : [];

  const excludeIntent = String(input.exclude_intent ?? '').trim();
  const rows = db.prepare(
    `SELECT * FROM task_intents
     WHERE workspace_dir = ? AND status = 'active'
       AND (? = '' OR intent_id != ?)`,
  ).all(workspaceDir, excludeIntent, excludeIntent).map(parseRow);

  const overlaps = [];
  for (const row of rows) {
    if (files.length === 0) break;
    const hit = row.file_scope.filter((one) => files.includes(one));
    if (hit.length > 0) {
      overlaps.push({
        intent_id: row.intent_id,
        actor_id: row.actor_id,
        goal: row.goal,
        files: hit,
        begun_at: row.begun_at,
      });
    }
  }
  return { overlaps, checked: rows.length, workspace: workspaceState(db, workspaceDir) };
}

/** 续租（心跳）。 */
export function heartbeatTaskIntent(db, intentId, input = {}) {
  const existing = getTaskIntent(db, intentId);
  if (existing.status !== 'active') {
    throw codedError('INTENT_NOT_ACTIVE', `任务意图不是 active（当前 ${existing.status}），不能续租`, 409);
  }
  const leaseMs = Number(input.lease_ms) > 0 ? Number(input.lease_ms) : DEFAULT_LEASE_MS;
  const now = new Date().toISOString();
  db.prepare('UPDATE task_intents SET lease_expires_at = ?, updated_at = ? WHERE intent_id = ?')
    .run(new Date(Date.now() + leaseMs).toISOString(), now, intentId);
  return getTaskIntent(db, intentId);
}

/** 释放任务意图（MPAC yield_task）。 */
export function yieldTaskIntent(db, intentId, input = {}) {
  const existing = getTaskIntent(db, intentId);
  if (existing.status !== 'active') {
    return existing; // 幂等
  }
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE task_intents SET status = 'yielded', yielded_at = ?, yield_reason = ?, updated_at = ?
     WHERE intent_id = ?`,
  ).run(now, String(input.reason ?? '主动释放').trim(), now, intentId);
  return getTaskIntent(db, intentId);
}

/** 清理过期意图（租约到期自动标 expired）。 */
export function expireTaskIntents(db) {
  const now = new Date().toISOString();
  const result = db.prepare(
    `UPDATE task_intents SET status = 'expired', updated_at = ?
     WHERE status = 'active' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?`,
  ).run(now, now);
  return { expired: result.changes ?? 0 };
}
