#!/usr/bin/env node
// 数据库自检：确认配置能连上、schema 能建起来、关键迁移已生效。
//
// 用法：
//   npm run db:doctor
//   SAP_CENTER_DB=postgres://user:pass@host:5432/sap node center/bin/db-doctor.mjs
//
// 退出码：0 = 全部通过；1 = 有检查失败。用于部署前验证与容器健康检查。

import { openStoreAsync } from '../src/db/store.mjs';
import { config } from '../src/config.mjs';
import { SUPPORTED_DB_TYPES, parseDbConfig } from '../src/db/dialect.mjs';
import { findReservedWords } from '../src/db/schema-translate.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(HERE, '..', 'src', 'db', 'schema.sql');

const problems = [];
const notes = [];
const check = (ok, label, detail = '') => {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) problems.push(label);
};

console.log('Center 数据库自检');
console.log(`配置来源：SAP_CENTER_DB${process.env.SAP_CENTER_DB ? '（已设置）' : '（未设置，用默认值）'}`);

// 1) 配置解析
let parsed = null;
try {
  // config.db 已经解析过（含连接串）；这里只用于展示与保留字检查。
  parsed = { ...config.db, type: config.db.type };
  check(true, '配置解析', `${parsed.type}${parsed.database ? ` / ${parsed.database}` : ''}`);
} catch (error) {
  check(false, '配置解析', error.message);
}

if (parsed) {
  check(SUPPORTED_DB_TYPES.includes(parsed.type), '方言已实现', parsed.type);

  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  const reserved = findReservedWords(schema, parsed.type);
  check(reserved.length === 0, 'schema 无保留字冲突',
    reserved.length ? reserved.map((one) => `${one.token}@${one.line}`).join(', ') : '');
}

// 2) 连接 + 迁移 + 关键表
let db = null;
try {
  db = await openStoreAsync(config.db);
  check(true, '连接成功', `${db.type}`);

  const tables = await db.listTables();
  const required = [
    'projects', 'trunk_items', 'requirements', 'tasks', 'submissions', 'events', 'settings',
    'project_glossary', 'project_models',
  ];
  const missing = required.filter((table) => !tables.includes(table));
  check(missing.length === 0, '关键表存在', missing.length ? `缺少 ${missing.join(', ')}` : `${tables.length} 张表`);

  // 关键列（这些列由增量迁移补上，缺失说明迁移没跑完）
  const columnChecks = [
    ['actors', 'username'],
    ['actors', 'org'],
    ['tasks', 'assignee_id'],
    ['trunk_items', 'scope'],
    ['claims', 'lease_expires_at'],
  ];
  for (const [table, column] of columnChecks) {
    const columns = await db.listColumns(table);
    check(columns.includes(column), `列存在 ${table}.${column}`);
  }

  // 3) 基本读写
  const probe = `doctor_${Date.now()}`;
  await db.prepare('INSERT INTO settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)')
    .run(probe, '"ok"', 'db-doctor', new Date().toISOString());
  const row = await db.prepare('SELECT value FROM settings WHERE setting_key = ?').get(probe);
  check(row?.value === '"ok"', '读写往返', row?.value ?? '(空)');
  await db.prepare('DELETE FROM settings WHERE setting_key = ?').run(probe);

  // 4) 事务
  let txOk = false;
  try {
    await db.transaction(async () => {
      await db.prepare('INSERT INTO settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)')
        .run(`${probe}_tx`, '"tx"', 'db-doctor', new Date().toISOString());
      throw new Error('rollback-probe');
    });
  } catch {
    const leftover = await db.prepare('SELECT 1 AS hit FROM settings WHERE setting_key = ?').get(`${probe}_tx`);
    txOk = !leftover;
  }
  check(txOk, '事务回滚');

  if (db.migrationLog?.length) notes.push(...db.migrationLog);
} catch (error) {
  check(false, '连接与迁移', `${error.code ?? ''} ${error.message}`.trim());
} finally {
  // close() 在 SQLite 上是同步的、在 PG/MySQL 上安排异步断开，都不需要 await。
  try { db?.close(); } catch { /* 关闭失败不影响自检结论 */ }
}

if (notes.length) {
  console.log('\n本次迁移执行：');
  for (const note of notes) console.log(`  · ${note}`);
}

console.log(`\n${problems.length === 0 ? '全部通过' : `${problems.length} 项失败`}`);
process.exit(problems.length === 0 ? 0 : 1);
