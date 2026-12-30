// 方言层测试：接口形状、事务与嵌套回滚、方言选择、SQL 重写与 schema 翻译。
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { openStore, openStoreAsync } from '../../center/src/db/store.mjs';
import { createDialect, createDialectAsync, parseDbConfig, detectDbType } from '../../center/src/db/dialect.mjs';
import { rewriteSql, splitSql, findUnrewritten } from '../../center/src/db/sql-rewrite.mjs';
import { translateSchema, findReservedWords } from '../../center/src/db/schema-translate.mjs';

function tmpFile(name) {
  return path.join(os.tmpdir(), `${name}-${process.pid}-${Date.now()}.db`);
}

test('方言接口：type / prepare / exec / transaction 可用', () => {
  const file = tmpFile('dialect-shape');
  const db = openStore(file);
  try {
    assert.equal(db.type, 'sqlite');
    assert.equal(db.dialect, db);
    assert.equal(typeof db.placeholder, 'function');
    assert.equal(db.placeholder(1), '?');
    assert.equal(db.jsonType(), 'TEXT');
    assert.equal(db.supportsReturning, false);

    db.exec('CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT)');
    db.prepare('INSERT INTO t (name) VALUES (?)').run('a');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM t').get().n, 1);
    assert.deepEqual(db.prepare('SELECT name FROM t').all().map((r) => r.name), ['a']);
    assert.deepEqual(db.listTables().includes('t'), true);
    assert.deepEqual(db.listColumns('t'), ['id', 'name']);
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
});

test('transaction：成功提交，抛错回滚', () => {
  const file = tmpFile('dialect-tx');
  const db = openStore(file);
  try {
    db.exec('CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT)');
    db.transaction(() => {
      db.prepare('INSERT INTO t (name) VALUES (?)').run('ok');
    });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM t').get().n, 1);

    assert.throws(() => {
      db.transaction(() => {
        db.prepare('INSERT INTO t (name) VALUES (?)').run('bad');
        throw new Error('boom');
      });
    }, /boom/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM t').get().n, 1);
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
});

test('transaction：嵌套用保存点，内层回滚不影响外层', () => {
  const file = tmpFile('dialect-nested');
  const db = openStore(file);
  try {
    db.exec('CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT)');
    db.transaction(() => {
      db.prepare('INSERT INTO t (name) VALUES (?)').run('outer');
      assert.throws(() => {
        db.transaction(() => {
          db.prepare('INSERT INTO t (name) VALUES (?)').run('inner');
          throw new Error('inner-fail');
        });
      }, /inner-fail/);
      db.prepare('INSERT INTO t (name) VALUES (?)').run('after');
    });
    const names = db.prepare('SELECT name FROM t ORDER BY id').all().map((r) => r.name);
    assert.deepEqual(names, ['outer', 'after']);
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
});

test('transaction：async 回调也能正确提交/回滚', async () => {
  const file = tmpFile('dialect-async-tx');
  const db = openStore(file);
  try {
    db.exec('CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, name TEXT)');
    await db.transaction(async () => {
      db.prepare('INSERT INTO t (name) VALUES (?)').run('a');
    });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM t').get().n, 1);

    await assert.rejects(() => db.transaction(async () => {
      db.prepare('INSERT INTO t (name) VALUES (?)').run('b');
      throw new Error('async-boom');
    }), /async-boom/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM t').get().n, 1);
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
});

test('方言选择：同步入口只放行 sqlite，异步入口覆盖两种类型', async () => {
  // 同步入口：sqlite 正常，postgres 给出「请用异步」的明确指引。
  assert.equal(createDialect({ type: 'sqlite', database: tmpFile('sync-sqlite') }).type, 'sqlite');
  assert.throws(
    () => createDialect({ type: 'postgres', database: 'ignored' }),
    (error) => error.code === 'DB_DIALECT_ASYNC_REQUIRED',
  );
  // 已下线的方言（mysql）与未实现的类型一样明确拒绝，不再有隐藏的第三条路径。
  assert.throws(
    () => createDialect({ type: 'mysql', database: 'ignored' }),
    (error) => error.code === 'UNSUPPORTED_DB_TYPE',
  );
  // 未实现的类型仍然明确拒绝。
  assert.throws(
    () => createDialect({ type: 'dm', database: 'ignored' }),
    (error) => error.code === 'UNSUPPORTED_DB_TYPE',
  );
  assert.throws(
    () => createDialect({ type: 'oracle', database: 'ignored' }),
    (error) => error.code === 'UNSUPPORTED_DB_TYPE',
  );

  // 异步入口：驱动缺失时给出可执行提示（而不是模块加载就崩）。
  try {
    await createDialectAsync({ type: 'postgres', connectionString: 'postgres://u:p@127.0.0.1:1/none' });
  } catch (error) {
    assert.ok(['DB_CONNECT_FAILED', 'DB_DRIVER_MISSING'].includes(error.code), `unexpected: ${error.code}`);
  }
});

test('连接串解析：文件路径 / postgres', () => {
  assert.equal(parseDbConfig('/data/center.db').type, 'sqlite');
  assert.equal(parseDbConfig('center/data/center.db').database, 'center/data/center.db');

  const pg = parseDbConfig('postgres://alice:secret@db.local:5433/sap?sslmode=require');
  assert.equal(pg.type, 'postgres');
  assert.equal(pg.host, 'db.local');
  assert.equal(pg.port, 5433);
  assert.equal(pg.database, 'sap');
  assert.equal(pg.user, 'alice');
  assert.equal(pg.password, 'secret');
  assert.deepEqual(pg.ssl, { rejectUnauthorized: false });

  // 已下线的协议不再当文件路径：必须明确报错，否则会建出名为 `mysql:` 的文件。
  assert.throws(
    () => parseDbConfig('mysql://bob@db.local/sap'),
    (error) => error.code === 'DB_CONFIG_INVALID' && /无法识别的连接串协议/.test(error.message),
  );
  assert.throws(
    () => parseDbConfig('mariadb://bob@db.local/sap'),
    (error) => error.code === 'DB_CONFIG_INVALID',
  );

  assert.equal(detectDbType('postgresql://x'), 'postgres');
  assert.equal(detectDbType('/tmp/a.db'), null);

  // 非 sqlite 类型必须给连接串。
  assert.throws(
    () => parseDbConfig('/data/center.db', { type: 'postgres' }),
    (error) => error.code === 'DB_CONFIG_INVALID',
  );
});

test('SQL 重写：占位符 / UPSERT / 日期算术 / 函数名', () => {
  // 字符串字面量里的 ? 不参与编号。
  assert.equal(
    rewriteSql("SELECT * FROM t WHERE a LIKE '%?%' AND b = ? AND c = ?", 'postgres'),
    "SELECT * FROM t WHERE a LIKE '%?%' AND b = $1 AND c = $2",
  );
  // ON CONFLICT：PG 保留语法只统一 EXCLUDED；MySQL 换 ON DUPLICATE KEY UPDATE。
  const upsert = 'INSERT INTO t (a, b) VALUES (?, ?) ON CONFLICT (a) DO UPDATE SET b = excluded.b';
  assert.equal(
    rewriteSql(upsert, 'postgres'),
    'INSERT INTO t (a, b) VALUES ($1, $2) ON CONFLICT (a) DO UPDATE SET b = EXCLUDED.b',
  );
  assert.equal(
    rewriteSql(upsert, 'mysql'),
    'INSERT INTO t (a, b) VALUES (?, ?) ON DUPLICATE KEY UPDATE b = VALUES(b)',
  );
  // INSERT OR IGNORE。
  assert.equal(
    rewriteSql('INSERT OR IGNORE INTO t (a) VALUES (?)', 'mysql'),
    'INSERT IGNORE INTO t (a) VALUES (?)',
  );
  assert.equal(
    rewriteSql('INSERT OR IGNORE INTO t (a) VALUES (?)', 'postgres'),
    'INSERT INTO t (a) VALUES ($1) ON CONFLICT DO NOTHING',
  );
  // 日期算术：常量与拼接两种写法。
  assert.equal(
    rewriteSql("SELECT datetime(s.t, '+' || (48) || ' hours') FROM s", 'postgres'),
    // 时间列在本项目里是 TEXT 存 ISO 字符串，PG 里必须显式转 timestamptz。
    "SELECT CAST(s.t AS timestamptz) + interval '48 hours' FROM s",
  );
  assert.equal(
    rewriteSql("SELECT datetime(s.t, '-2 hours') FROM s", 'mysql'),
    'SELECT DATE_ADD(CAST(s.t AS DATETIME), INTERVAL -2 HOUR) FROM s',
  );
  // 动态小时数（SLA 来自项目配置）：不能内联，要按列值计算。
  assert.equal(
    rewriteSql("SELECT datetime(s.t, '+' || (p.sla) || ' hours') FROM s", 'postgres'),
    'SELECT CAST(s.t AS timestamptz) + make_interval(hours => (1 * (p.sla)::int)) FROM s',
  );
  // 函数名。
  assert.equal(
    rewriteSql('SELECT GROUP_CONCAT(DISTINCT ip) FROM t', 'postgres'),
    "SELECT string_agg(DISTINCT ip, ',') FROM t",
  );
  assert.equal(
    rewriteSql('SELECT instr(a, ?) FROM t', 'postgres'),
    'SELECT strpos(a, $1) FROM t',
  );
  assert.equal(
    rewriteSql('SELECT length(a) FROM t', 'mysql'),
    'SELECT CHAR_LENGTH(a) FROM t',
  );
  // 标量 MAX(a, b)：SQLite 是多参数标量函数，PG/MySQL 只有聚合语义，要换成 GREATEST。
  assert.equal(
    rewriteSql('SELECT MAX(0, COUNT(*)) FROM t', 'postgres'),
    'SELECT GREATEST(0, COUNT(*)) FROM t',
  );
  assert.equal(
    rewriteSql('SELECT MAX(created_at) FROM t', 'postgres'),
    'SELECT MAX(created_at) FROM t',
    '单参数 MAX 是聚合，不能被改写',
  );
  // SQLite 自身不做改写。
  assert.equal(rewriteSql('SELECT ?', 'sqlite'), 'SELECT ?');
});

test('SQL 重写：字符串与注释里的关键字不被改动', () => {
  const sql = "SELECT 'ON CONFLICT (a) DO UPDATE' AS note, a FROM t -- ON CONFLICT\nWHERE b = ?";
  assert.equal(rewriteSql(sql, 'mysql'), "SELECT 'ON CONFLICT (a) DO UPDATE' AS note, a FROM t -- ON CONFLICT\nWHERE b = ?");
  // splitSql 往返一致。
  assert.equal(splitSql(sql).map((part) => part.text).join(''), sql);
  // 未覆盖的 SQLite 专有写法能被检测出来。
  assert.deepEqual(findUnrewritten('SELECT 1'), []);
  assert.deepEqual(findUnrewritten('INSERT OR REPLACE INTO t VALUES (?)'), ['INSERT OR <非 IGNORE>', 'REPLACE INTO']);
});

test('schema 翻译：三库 DDL 差异', () => {
  const schema = fs.readFileSync(new URL('../../center/src/db/schema.sql', import.meta.url), 'utf8');

  const pg = translateSchema(schema, 'postgres');
  const my = translateSchema(schema, 'mysql');
  assert.equal(pg.statements.length, my.statements.length);

  // PostgreSQL：TEXT 保留，布尔默认值转成 true/false。
  const pgProjects = pg.statements.find((one) => one.includes('CREATE TABLE IF NOT EXISTS projects'));
  assert.match(pgProjects, /project_id\s+TEXT PRIMARY KEY/);
  assert.doesNotMatch(pgProjects, /DEFAULT 1/);

  // MySQL：TEXT → MEDIUMTEXT；被索引的列 → VARCHAR(255)；TEXT 不带 DEFAULT；部分索引去掉 WHERE。
  const myProjects = my.statements.find((one) => one.includes('CREATE TABLE IF NOT EXISTS projects'));
  assert.match(myProjects, /project_id\s+VARCHAR\(255\) PRIMARY KEY/);
  assert.match(myProjects, /name\s+MEDIUMTEXT NOT NULL/);
  assert.doesNotMatch(myProjects, /MEDIUMTEXT[^,;]*DEFAULT/);

  const myClaims = my.statements.find((one) => one.includes('CREATE UNIQUE INDEX') && one.includes('claims'));
  assert.equal(myClaims, undefined, 'MySQL 不应保留部分唯一索引');

  // MySQL：TEXT 不能直接进索引，被索引的 status 必须提升为 VARCHAR。
  assert.match(myProjects, /status\s+VARCHAR\(255\) NOT NULL/);
  // 布尔列在 PG 里是 BOOLEAN，在 MySQL 里保持 INTEGER（项目约定布尔存 0/1）。
  const pgTasks = pg.statements.find((one) => one.includes('CREATE TABLE IF NOT EXISTS tasks'));
  const myTasks = my.statements.find((one) => one.includes('CREATE TABLE IF NOT EXISTS tasks'));
  assert.match(pgTasks, /is_simple\s+BOOLEAN NOT NULL DEFAULT false/);
  assert.match(pgTasks, /revision\s+INTEGER NOT NULL DEFAULT 1/, '数值列不能被当成布尔');
  assert.match(myTasks, /is_simple\s+INTEGER NOT NULL DEFAULT 0/);
  // MySQL 不支持 CREATE INDEX IF NOT EXISTS，幂等由方言的 defineIndex 负责。
  assert.equal(my.statements.some((one) => /CREATE INDEX IF NOT EXISTS/i.test(one)), false);

  // 保留字自检：当前 schema 不撞 PG/MySQL 保留字。
  assert.deepEqual(findReservedWords(schema, 'postgres'), []);
  assert.deepEqual(findReservedWords(schema, 'mysql'), []);
});

test('openStoreAsync：SQLite 路径与 openStore 一致', async () => {
  const file = tmpFile('async-sqlite');
  const db = await openStoreAsync(file);
  try {
    assert.equal(db.type, 'sqlite');
    const tables = await db.listTables();
    assert.ok(tables.includes('projects'));
    assert.ok(tables.includes('settings'));
    db.prepare('INSERT INTO settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)')
      .run('probe', '"1"', 'test', new Date().toISOString());
    assert.equal(db.prepare('SELECT value FROM settings WHERE setting_key = ?').get('probe').value, '"1"');
  } finally {
    db.close();
    fs.rmSync(file, { force: true });
  }
});
