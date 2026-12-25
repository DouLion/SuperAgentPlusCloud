// MCP 直连数据库（只读）测试：SQL 守卫、SQLite 直连、表/列元数据、工具分发。
// 运行：node --test center/test/mcp-db.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DbGuardError,
  describeSqliteTable,
  guardSql,
  listSqliteTables,
  queryDatabase,
  querySqlite,
} from '../../mcp-center/db.mjs';
import { callTool } from '../../mcp-center/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-mcp-db-test-${process.pid}-${Date.now()}.db`);

test.before(async () => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE ST_STBPRP_B (STCD TEXT PRIMARY KEY, STNM TEXT, LGTD REAL, LTTD REAL);
    CREATE TABLE TZX_EVENT_B (ID TEXT PRIMARY KEY, EVENT_NM TEXT, BTM TEXT, ETM TEXT);
    INSERT INTO ST_STBPRP_B VALUES ('61535900', '测试站', 116.3, 39.9);
    INSERT INTO TZX_EVENT_B VALUES ('ev1', '20260701', '202607010800', '202607030800');
    INSERT INTO TZX_EVENT_B VALUES ('ev2', '20260715', '202607150800', '202607170800');
  `);
  db.close();
});

test.after(async () => {
  fs.rmSync(dbPath, { force: true });
});

const source = { source_id: 'dsrc_test', kind: 'sqlite', path: dbPath, enabled: true };

// ------------------------------------------------------------------ SQL 守卫

test('SQL 守卫：只读语句放行，没写 LIMIT 的 SELECT 自动补', async () => {
  assert.equal(guardSql('SELECT * FROM TZX_EVENT_B').limitInjected, true);
  assert.match(guardSql('SELECT * FROM TZX_EVENT_B').sql, /LIMIT 200$/);
  assert.equal(guardSql('SELECT * FROM TZX_EVENT_B LIMIT 5').limitInjected, false);
  assert.equal(guardSql('WITH t AS (SELECT 1 AS x) SELECT * FROM t').limitInjected, true);
  assert.equal(guardSql('DESC TZX_EVENT_B').sql, 'DESC TZX_EVENT_B');
  assert.equal(guardSql('PRAGMA table_info(TZX_EVENT_B)').sql, 'PRAGMA table_info(TZX_EVENT_B)');
  assert.equal(guardSql('SELECT 1;').sql, 'SELECT 1 LIMIT 200');
  assert.equal(guardSql('SELECT * FROM t', { maxRows: 5 }).sql, 'SELECT * FROM t LIMIT 5');
});

test('SQL 守卫：写操作 / 多语句 / INTO 全拒绝', async () => {
  for (const sql of [
    'DELETE FROM TZX_EVENT_B',
    'DROP TABLE TZX_EVENT_B',
    'UPDATE TZX_EVENT_B SET EVENT_NM = 1',
    'INSERT INTO TZX_EVENT_B VALUES (1,2,3,4)',
    'ALTER TABLE TZX_EVENT_B ADD COLUMN X TEXT',
    'CREATE TABLE X (a INT)',
    'ATTACH DATABASE "x.db" AS y',
    'PRAGMA journal_mode=WAL',
    'SELECT * FROM TZX_EVENT_B INTO OUTFILE "x"',
  ]) {
    assert.throws(() => guardSql(sql), DbGuardError, sql);
  }
  assert.throws(
    () => guardSql('SELECT 1; SELECT 2'),
    (error) => error.code === 'DB_SQL_MULTIPLE',
  );
  assert.throws(
    () => guardSql('DELETE FROM TZX_EVENT_B'),
    (error) => error.code === 'DB_SQL_NOT_READONLY',
  );
  assert.throws(
    () => guardSql('SELECT * FROM t INTO x'),
    (error) => error.code === 'DB_SQL_WRITE_BLOCKED',
  );
  assert.throws(
    () => guardSql('   '),
    (error) => error.code === 'DB_SQL_REQUIRED',
  );
});

test('SQL 守卫：字符串里的关键字不算写操作', async () => {
  const guarded = guardSql("SELECT * FROM TZX_EVENT_B WHERE EVENT_NM = 'delete from x'");
  assert.match(guarded.sql, /delete from x/);
});

// ------------------------------------------------------------------ SQLite 直连

test('SQLite 直连：返回对象数组、自动 LIMIT、行数上限生效', async () => {
  const result = await querySqlite({ path: dbPath, sql: 'SELECT STCD, STNM FROM ST_STBPRP_B' });
  assert.deepEqual(result.rows, [{ STCD: '61535900', STNM: '测试站' }]);
  assert.equal(result.row_count, 1);
  assert.equal(result.truncated, false);
  assert.equal(result.limit_injected, true);

  const capped = await querySqlite({ path: dbPath, sql: 'SELECT * FROM TZX_EVENT_B', maxRows: 1 });
  assert.equal(capped.row_count, 1);
  // LIMIT 已经下推到 SQL，数据库只返回 1 行，所以不算「结果被截断」
  assert.equal(capped.truncated, false);
  assert.equal(capped.limit_injected, true);
});

test('SQLite 直连：表清单与列定义', async () => {
  const tables = await listSqliteTables({ path: dbPath });
  const names = tables.rows.map((one) => one.table_name);
  assert.ok(names.includes('ST_STBPRP_B'));
  assert.ok(names.includes('TZX_EVENT_B'));
  assert.ok(!names.some((one) => one.startsWith('sqlite_')));

  const columns = await describeSqliteTable({ path: dbPath, table: 'TZX_EVENT_B' });
  assert.equal(columns.row_count, 4);
  assert.deepEqual(columns.rows[0], {
    cid: 0,
    column_name: 'ID',
    data_type: 'TEXT',
    not_null: 0,
    default_value: null,
    pk: 1,
  });
});

test('SQLite 直连：表名非法 / 文件不存在都给人话错误', async () => {
  await assert.rejects(
    () => describeSqliteTable({ path: dbPath, table: 'TZX_EVENT_B; DROP TABLE X' }),
    (error) => error.code === 'DB_TABLE_INVALID',
  );
  await assert.rejects(
    () => querySqlite({ path: `${dbPath}.missing`, sql: 'SELECT 1' }),
    (error) => error.code === 'DB_PATH_MISSING',
  );
});

test('分发：queryDatabase 按 kind 走 SQLite；未知类型拒绝', async () => {
  const result = await queryDatabase(source, 'SELECT COUNT(*) AS n FROM TZX_EVENT_B');
  assert.equal(result.rows[0].n, 2);

  await assert.rejects(
    () => queryDatabase({ kind: 'oracle' }, 'SELECT 1'),
    (error) => error.code === 'DB_KIND_UNSUPPORTED',
  );
  await assert.rejects(
    () => queryDatabase({ kind: 'sqlite', path: dbPath, enabled: false }, 'SELECT 1'),
    (error) => error.code === 'DB_SOURCE_DISABLED',
  );
});

// ------------------------------------------------------------------ 工具分发

const ENV = {
  SAP_DB_SOURCES: JSON.stringify([{ ...source, project_id: 'prj_test' }]),
};

test('工具：sap_db_sources / sap_db_tables / sap_db_schema / sap_db_query 全链路', async () => {
  const sources = await callTool('sap_db_sources', { project_id: 'prj_test' }, { env: ENV });
  assert.equal(sources.structuredContent.sources[0].source_id, 'dsrc_test');
  assert.equal(sources.structuredContent.sources[0].read_only, true);
  // 连接信息里的密码/路径细节不给模型看（只给 target）
  assert.equal(Object.hasOwn(sources.structuredContent.sources[0], 'password'), false);

  const tables = await callTool('sap_db_tables', { source_id: 'dsrc_test' }, { env: ENV });
  assert.ok(tables.structuredContent.rows.some((one) => one.table_name === 'TZX_EVENT_B'));

  const schema = await callTool('sap_db_schema', { source_id: 'dsrc_test', table: 'TZX_EVENT_B' }, { env: ENV });
  assert.equal(schema.structuredContent.row_count, 4);

  const query = await callTool(
    'sap_db_query',
    { source_id: 'dsrc_test', sql: 'SELECT EVENT_NM FROM TZX_EVENT_B' },
    { env: ENV },
  );
  assert.deepEqual(query.structuredContent.rows, [{ EVENT_NM: '20260701' }, { EVENT_NM: '20260715' }]);
});

test('工具：写 SQL 被拒绝，错误码是 DB_SQL_NOT_READONLY', async () => {
  const result = await callTool(
    'sap_db_query',
    { source_id: 'dsrc_test', sql: 'DELETE FROM TZX_EVENT_B' },
    { env: ENV },
  );
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.code, 'DB_SQL_NOT_READONLY');
});

test('工具：没有数据源时给可操作提示', async () => {
  // 列清单：空就是空，不算错误
  const sources = await callTool('sap_db_sources', { project_id: 'prj_empty' }, { env: ENV });
  assert.deepEqual(sources.structuredContent.sources, []);

  // 真要查：给可操作提示
  const query = await callTool(
    'sap_db_query',
    { project_id: 'prj_empty', sql: 'SELECT 1' },
    { env: ENV },
  );
  assert.equal(query.isError, true);
  assert.equal(query.structuredContent.code, 'DB_SOURCE_EMPTY');
  assert.match(query.structuredContent.error, /数据源/);
});

test('工具：数据库源不存在时报错而不是静默', async () => {
  const result = await callTool(
    'sap_db_query',
    { source_id: 'dsrc_missing', sql: 'SELECT 1' },
    { env: ENV },
  );
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.code, 'DB_SOURCE_NOT_FOUND');
});
