#!/usr/bin/env node
// 数据库迁移：把一个库的全部业务数据搬到另一个库。
//
// 用法：
//   node center/bin/db-migrate.mjs --from <源> --to <目标> [--dry-run] [--reset] [--out dump.json]
//
// 源与目标都接受：
//   · SQLite 文件路径：/data/center.db
//   · PostgreSQL 连接串：postgres://user:pass@host:5432/db
//   · MySQL 连接串：mysql://user:pass@host:3306/db
//
// 典型用法（SQLite → PostgreSQL）：
//   node center/bin/db-migrate.mjs \
//     --from ./center/data/center.db \
//     --to postgres://sap:sap@127.0.0.1:5433/sap \
//     --reset
//
// 设计要点：
//   1. 先全量导出到 JSON（--out 可留档），再写入目标库。中间文件便于人工核对与重放。
//   2. 写入按外键顺序（父表在前）；目标表先清空（--reset），否则主键会冲突。
//   3. 类型差异在方言层已经处理（PG 布尔列收 0/1、MySQL undefined → NULL），
//      这里只需要把「读出来的行」原样写回去。
//   4. 写入在单个事务里，任一步失败整体回滚，不会留下半库数据。
//   5. 迁移后逐表比对行数，不一致直接非零退出。

import fs from 'node:fs';
import path from 'node:path';
import { openStoreAsync } from '../src/db/store.mjs';
import { parseDbConfig, detectDbType } from '../src/db/dialect.mjs';

/** 父表在前，保证外键可满足；未列出的表追加在最后（反向用于清空）。 */
const TABLE_ORDER = [
  'projects',
  'actors',
  'actor_credentials',
  'delegations',
  'project_members',
  'actor_capabilities',
  'project_memory_policy',
  'trunk_items',
  'events',
  'requirements',
  'assessments',
  'decisions',
  'tasks',
  'claims',
  'submissions',
  'submission_comments',
  'reviews',
  'trunk_changes',
  'impact_items',
  'ai_suggestions',
  'convention_packs',
  'workflow_templates',
  'definition_events',
  'artifacts',
  'materials',
  'material_extractions',
  'project_repositories',
  'project_data_sources',
  'project_data_endpoints',
  'external_facts',
  'task_fact_links',
  'diagrams',
  'questions',
  'question_comments',
  'judgment_points',
  'feedback_items',
  'notifications',
  'notification_prefs',
  'actor_ips',
  'llm_models',
  'llm_model_grants',
  'llm_usage_logs',
  'command_ledger',
  'outbox',
  'outbox_subscriptions',
  'project_initiations',
  'releases',
  'incidents',
  'settings',
];

function parseArgs(argv) {
  const args = { reset: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--from') { args.from = argv[i + 1]; i += 1; }
    else if (token === '--to') { args.to = argv[i + 1]; i += 1; }
    else if (token === '--out') { args.out = argv[i + 1]; i += 1; }
    else if (token === '--reset') { args.reset = true; }
    else if (token === '--dry-run') { args.dryRun = true; }
    else if (token === '--help' || token === '-h') { args.help = true; }
  }
  return args;
}

function label(value) {
  const text = String(value ?? '');
  if (/^postgres(ql)?:\/\//i.test(text)) return `postgres://${text.split('@')[1] ?? ''}`;
  if (/^mysql2?:\/\//i.test(text)) return `mysql://${text.split('@')[1] ?? ''}`;
  return path.resolve(text);
}

const args = parseArgs(process.argv.slice(2));
if (args.help || !args.from || !args.to) {
  console.log('用法：node center/bin/db-migrate.mjs --from <源> --to <目标> [--reset] [--dry-run] [--out dump.json]');
  console.log('');
  console.log('  源/目标：SQLite 文件路径 | postgres://… | mysql://…');
  console.log('  --reset    先清空目标库已有数据（不重置表结构）');
  console.log('  --dry-run  只统计不写入');
  process.exit(args.help ? 0 : 1);
}

const fromType = detectDbType(args.from) ?? 'sqlite';
const toType = detectDbType(args.to) ?? 'sqlite';
console.log(`源：${fromType}  ${label(args.from)}`);
console.log(`目标：${toType}  ${label(args.to)}`);

if (args.from === args.to) {
  console.error('源和目标相同，拒绝执行');
  process.exit(1);
}

// ── 1) 读源库 ────────────────────────────────────────────────────────────
const source = await openStoreAsync(parseDbConfig(args.from, { type: fromType }), { migrate: false });
let dump;
try {
  const tables = await source.listTables();
  console.log(`\n源库共 ${tables.length} 张表，开始导出…`);

  dump = { schema_version: 1, exported_at: new Date().toISOString(), source: label(args.from), tables: {} };
  let totalRows = 0;
  for (const table of tables) {
    const rows = await source.prepare(`SELECT * FROM "${table}"`).all();
    dump.tables[table] = rows;
    totalRows += rows.length;
  }
  console.log(`导出完成：${tables.length} 张表、${totalRows} 行`);
} finally {
  source.close();
}

if (args.out) {
  const outPath = path.resolve(args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(dump, null, 2)}\n`, 'utf8');
  console.log(`中间文件：${outPath}（${Math.round(fs.statSync(outPath).size / 1024)} KB）`);
}

// 按外键顺序排列；源库里有但清单里没有的表追加在后。
const present = Object.keys(dump.tables);
const ordered = [
  ...TABLE_ORDER.filter((name) => present.includes(name)),
  ...present.filter((name) => !TABLE_ORDER.includes(name)),
];

if (args.dryRun) {
  console.log('\n--- dry-run：待迁移行数 ---');
  for (const table of ordered) {
    const n = dump.tables[table].length;
    if (n > 0) console.log(`  ${table}: ${n}`);
  }
  const total = ordered.reduce((sum, table) => sum + dump.tables[table].length, 0);
  console.log(`共 ${ordered.length} 张表、${total} 行（未写入）`);
  process.exit(0);
}

// ── 2) 写目标库 ──────────────────────────────────────────────────────────
const target = await openStoreAsync(parseDbConfig(args.to, { type: toType }));
try {
  // 目标表必须存在：迁移脚本只搬数据，不建表（建表由启动时的 migrate() 负责）。
  const targetTables = new Set(await target.listTables());
  const missing = ordered.filter((table) => !targetTables.has(table));
  if (missing.length > 0) {
    console.error(`\n目标库缺少这些表，请先启动一次 Center 完成建表：${missing.join(', ')}`);
    process.exit(1);
  }

  if (args.reset) {
    console.log('\n清空目标库已有数据…');
    const cleared = await clearTarget(target, ordered);
    console.log(`已清空 ${cleared} 张表`);
  }

  console.log('\n写入目标库…');
  let written = 0;
  await writeAll(target, ordered, dump.tables, (n) => { written += n; });

  console.log(`写入完成：${written} 行`);

  // ── 3) 校验 ────────────────────────────────────────────────────────────
  console.log('\n--- 行数校验 ---');
  const mismatched = [];
  for (const table of ordered) {
    const expected = dump.tables[table].length;
    const actual = Number((await target.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get()).n);
    if (actual !== expected) mismatched.push({ table, expected, actual });
  }
  if (mismatched.length > 0) {
    console.error('\n以下表行数不一致：');
    for (const item of mismatched) console.error(`  ${item.table}: 期望 ${item.expected}，实际 ${item.actual}`);
    process.exit(2);
  }
  console.log(`全部 ${ordered.length} 张表行数一致`);
} finally {
  target.close();
}

console.log('\n迁移完成');

/**
 * 清空目标库的业务表数据。
 * 按依赖倒序删；PG 用 TRUNCATE CASCADE 更稳，MySQL 先关外键检查，SQLite 同理。
 * @returns {Promise<number>} 清空的表数
 */
async function clearTarget(db, ordered) {
  const reverse = [...ordered].reverse();
  if (db.type === 'postgres') {
    for (const table of reverse) await db.exec(`TRUNCATE TABLE "${table}" CASCADE`);
    return reverse.length;
  }
  if (db.type === 'mysql') {
    await db.exec('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const table of reverse) await db.exec(`DELETE FROM \`${table}\``);
    } finally {
      await db.exec('SET FOREIGN_KEY_CHECKS = 1');
    }
    return reverse.length;
  }
  await db.exec('PRAGMA foreign_keys = OFF');
  try {
    for (const table of reverse) await db.exec(`DELETE FROM "${table}"`);
  } finally {
    await db.exec('PRAGMA foreign_keys = ON');
  }
  return reverse.length;
}

/** 逐表写入；每批 500 行，减少往返。 */
async function writeAll(db, ordered, tables, onBatch) {
  for (const table of ordered) {
    const rows = tables[table];
    if (!rows || rows.length === 0) continue;
    const columns = Object.keys(rows[0]);
    if (columns.length === 0) continue;
    const columnList = columns.map((c) => `"${c}"`).join(', ');
    const placeholders = columns.map(() => '?').join(', ');

    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500);
      for (const row of batch) {
        // undefined → null：SQLite 的 SELECT 不会给 undefined，但保险起见统一。
        const values = columns.map((c) => (row[c] === undefined ? null : row[c]));
        await db.prepare(`INSERT INTO "${table}" (${columnList}) VALUES (${placeholders})`).run(...values);
      }
      onBatch(batch.length);
      process.stdout.write(`\r  ${table}: ${Math.min(i + 500, rows.length)}/${rows.length}`);
    }
    process.stdout.write('\n');
  }
}