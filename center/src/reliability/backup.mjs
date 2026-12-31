// 运行可靠性（E 枝）：备份、备份校验与运行健康检查。
// 备份是运维动作，不改变业务状态；校验只读备份产物。

import fs from 'node:fs';
import path from 'node:path';
import { codedError } from '../db/json.mjs';

/** 健康检查关注的核心表；顺序即输出顺序。 */
const HEALTH_TABLES = [
  'projects',
  'trunk_items',
  'requirements',
  'tasks',
  'claims',
  'submissions',
  'reviews',
  'artifacts',
  'actors',
  'notifications',
  'events',
  'outbox',
];

/**
 * 生成数据库快照（JSON：`{ dialect, created_at, tables: { 表名: 行数组 } }`）。
 *
 * 不调用 pg_dump：备份在进程内完成（HTTP 接口与测试都直接同步调用），
 * 也不能假设宿主或容器里有 pg_dump。需要异地归档时仍建议用 pg_dump 自定义格式。
 *
 * @param {object} db 同步外观的方言实例（PostgreSQL 走 sync-bridge）
 * @param {{target?: string, path?: string}} input 目标文件路径
 * @returns {{target: string, bytes: number}}
 */
export function createBackup(db, input = {}) {
  const target = input.target ?? input.path;
  if (!target || typeof target !== 'string') {
    throw codedError('BACKUP_TARGET_REQUIRED', '需要提供备份目标路径 target', 400);
  }
  const resolved = path.resolve(target);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  if (fs.existsSync(resolved)) {
    throw codedError('BACKUP_TARGET_EXISTS', `备份目标已存在：${resolved}`, 409);
  }

  const dump = { dialect: 'postgres', created_at: new Date().toISOString(), tables: {} };
  try {
    for (const table of db.listTables()) {
      dump.tables[table] = db.prepare(`SELECT * FROM "${table}"`).all();
    }
  } catch (error) {
    throw codedError(
      'BACKUP_FAILED',
      `备份失败：${error instanceof Error ? error.message : String(error)}`,
      500,
    );
  }

  fs.writeFileSync(resolved, JSON.stringify(dump));
  const stat = fs.statSync(resolved);
  return { target: resolved, bytes: stat.size };
}

/**
 * 校验备份文件：能读、是合法 JSON、且带表数据。
 * @param {string} filePath
 * @returns {{ok: boolean, integrity: string[], tables: Record<string, number>, bytes: number, file: string}}
 */
export function verifyBackup(filePath) {
  if (!filePath) throw codedError('BACKUP_PATH_REQUIRED', '需要提供备份文件路径 path', 400);
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw codedError('BACKUP_NOT_FOUND', `备份文件不存在：${resolved}`, 404);
  }

  let dump;
  try {
    dump = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch (error) {
    throw codedError(
      'BACKUP_UNREADABLE',
      `备份文件无法解析：${error instanceof Error ? error.message : String(error)}`,
      400,
    );
  }
  if (!dump || typeof dump !== 'object' || !dump.tables || typeof dump.tables !== 'object') {
    throw codedError('BACKUP_INVALID', `备份文件结构不对（缺少 tables）：${resolved}`, 400);
  }

  const tables = {};
  for (const [name, rows] of Object.entries(dump.tables)) {
    tables[name] = Array.isArray(rows) ? rows.length : 0;
  }
  return {
    ok: true,
    integrity: ['ok'],
    tables,
    bytes: fs.statSync(resolved).size,
    file: resolved,
  };
}

/**
 * 运行健康：完整性、关键表行数、outbox 积压、过期未回收租约。
 * 「过期未回收」不等于数据损坏，但意味着读路径还没触发回收。
 * 异步：方言语句返回 Promise，await 即可。
 */
export async function healthReport(db, now = new Date().toISOString()) {
  // 完整性检查走方言接口（PG 查系统目录做在线探测）。
  const integrity = await db.checkIntegrity();
  const tables = {};
  for (const table of HEALTH_TABLES) {
    try {
      const row = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get();
      tables[table] = Number(row.n);
    } catch {
      tables[table] = -1;
    }
  }

  const outbox = await db.prepare(`SELECT COUNT(*) AS pending,
      MIN(available_at) AS oldest FROM outbox WHERE delivered_at IS NULL`).get();
  const expiredLeases = await db.prepare(`SELECT COUNT(*) AS n FROM claims
    WHERE status = 'active' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?`).get(now);

  return {
    ok: integrity.length === 1 && integrity[0] === 'ok',
    generated_at: now,
    integrity,
    tables,
    outbox: { pending: Number(outbox?.pending ?? 0), oldest_pending_at: outbox?.oldest ?? null },
    expired_leases: Number(expiredLeases?.n ?? 0),
    errors_24h: 0, // 暂无错误采集，先显式返回 0 而不是编造数字
  };
}
