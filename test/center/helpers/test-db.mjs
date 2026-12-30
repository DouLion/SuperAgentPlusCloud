// 测试用的数据库助手。
//
// 当前测试跑在 SQLite 临时文件上（ dialect 层仍保留 SQLite 实现）。
// 这里只提供一个统一的「开一个隔离测试库 + 用完清理」入口，
// 将来若只保留 PostgreSQL，改成 schema 隔离即可，测试文件不用动。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../../center/src/db/store.mjs';

/**
 * 开一个隔离的测试库。
 * @param {string} label 测试文件名，仅用于生成可读的临时文件名
 * @returns {Promise<{db: object, path: string, cleanup: () => Promise<void>}>}
 */
export async function createTestStore(label = 'test') {
  const safe = String(label).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) || 'test';
  const file = path.join(os.tmpdir(), `sap-${safe}-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
  const db = await openStoreAsync(file);
  let cleaned = false;
  return {
    db,
    path: file,
    cleanup: async () => {
      if (cleaned) return;
      cleaned = true;
      try { db.close(); } catch { /* 忽略 */ }
      try { fs.rmSync(file, { force: true }); } catch { /* 忽略 */ }
    },
  };
}