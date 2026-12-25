// SQLite 方言实现：封装 node:sqlite，向上暴露与厂商无关的接口。
//
// 它是三个方言里的「源方言」：业务 SQL 就按 SQLite 习惯写，不需要重写；
// 另外两个方言（postgres / mysql）在 sql-rewrite.mjs 与 schema-translate.mjs 里做转换。
//
// 事务是同步的（node:sqlite 本身是同步 API），但回调允许是 async：
// 这样同一份调用代码在三个方言上都能用 `await db.transaction(...)`。

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { codedError } from '../json.mjs';
import { translateSchema } from '../schema-translate.mjs';

/** 事务嵌套深度计数：用于决定用 BEGIN 还是 SAVEPOINT。 */
const DEPTH = Symbol('depth');

function statementOf(raw) {
  return {
    get: (...params) => raw.get(...params),
    all: (...params) => raw.all(...params),
    run: (...params) => raw.run(...params),
  };
}

/**
 * 创建 SQLite 方言实例。
 * @param {{database: string, readOnly?: boolean}} options
 */
export function create(options = {}) {
  const database = options.database;
  if (!database) throw codedError('DB_PATH_REQUIRED', 'SQLite 需要提供 database 路径', 400);

  const resolved = path.resolve(database);
  if (!options.readOnly) {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }
  const raw = options.readOnly
    ? new DatabaseSync(resolved, { readOnly: true })
    : new DatabaseSync(resolved);
  if (!options.readOnly) raw.exec('PRAGMA foreign_keys = ON');

  const state = { [DEPTH]: 0 };

  const facade = {
    type: 'sqlite',
    dialect: null,
    path: resolved,
    raw,
    isReadOnly: Boolean(options.readOnly),

    placeholder: () => '?',
    jsonType: () => 'TEXT',
    nowExpression: () => 'CURRENT_TIMESTAMP',
    supportsReturning: false,
    state,

    /** SQLite 是源方言：SQL 原样执行。 */
    rewrite: (sql) => String(sql ?? ''),

    /** schema.sql 就是 SQLite 语法，直接返回。 */
    translateSchema: (schema) => translateSchema(schema, 'sqlite'),

    exec(sql) {
      return raw.exec(sql);
    },

    prepare(sql) {
      return statementOf(raw.prepare(sql));
    },

    /**
     * 事务；嵌套时内层使用 SAVEPOINT，内层回滚不影响外层。
     * 回调同步时本函数同步返回；回调是 async 时返回 Promise。
     * 两种用法都支持，因此 `await db.transaction(...)` 在同步实现上也不会出错。
     */
    transaction(fn) {
      const depth = state[DEPTH];
      const savepoint = `sp_${depth}`;
      if (depth === 0) raw.exec('BEGIN');
      else raw.exec(`SAVEPOINT ${savepoint}`);
      state[DEPTH] = depth + 1;

      const settle = () => {
        if (depth === 0) raw.exec('COMMIT');
        else raw.exec(`RELEASE ${savepoint}`);
      };
      const fail = () => {
        if (depth === 0) raw.exec('ROLLBACK');
        else raw.exec(`ROLLBACK TO ${savepoint}`);
      };

      let result;
      try {
        result = fn();
      } catch (error) {
        state[DEPTH] = depth;
        fail();
        throw error;
      }

      // 同步回调：直接收尾并返回结果。
      if (!result || typeof result.then !== 'function') {
        state[DEPTH] = depth;
        settle();
        return result;
      }

      // 异步回调：等回调结束后再收尾；失败则回滚并抛出原始错误。
      return result.then(
        (value) => {
          state[DEPTH] = depth;
          settle();
          return value;
        },
        (error) => {
          state[DEPTH] = depth;
          fail();
          throw error;
        },
      );
    },

    /**
     * 插入并返回落库行。SQLite 没有 RETURNING 依赖，先插入再按主键查询。
     * @param {string} table
     * @param {string[]} columns
     * @param {Array<any>} values
     * @param {string} [idColumn] 主键列名，默认 columns[0]
     */
    insertReturning(table, columns, values, idColumn = columns[0]) {
      const placeholders = columns.map(() => '?').join(', ');
      raw.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`)
        .run(...values);
      const index = columns.indexOf(idColumn);
      const id = index >= 0 ? values[index] : undefined;
      return id === undefined ? null : raw.prepare(`SELECT * FROM ${table} WHERE ${idColumn} = ?`).get(id);
    },

    /** 列出所有表名（导出与迁移用）。 */
    listTables() {
      return raw.prepare(`SELECT name FROM sqlite_master
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
        .all().map((row) => row.name);
    },

    /** 完整性检查：SQLite 用 PRAGMA integrity_check。 */
    checkIntegrity() {
      return raw.prepare('PRAGMA integrity_check').all().map((row) => row.integrity_check);
    },

    /** 建索引（幂等）：SQLite 原生支持 IF NOT EXISTS。 */
    defineIndex(statement) {
      const sql = String(statement).replace(
        /\bCREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS)/i,
        (match, unique) => `CREATE ${unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS `,
      );
      return raw.exec(sql);
    },

    /** 列名列表。 */
    listColumns(table) {
      return raw.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
    },

    /** 建表语句原文。 */
    getTableSql(table) {
      const row = raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(String(table));
      return row?.sql ?? null;
    },

    /**
     * 取某列上的 CHECK 约束名。SQLite 的列级 CHECK 通常没有名字，
     * 这里用「列名 + 取值列表」反推一个稳定名字，便于与另两个方言对齐。
     */
    findCheckConstraint(table, column) {
      const ddl = facade.getTableSql(table);
      if (!ddl) return null;
      const pattern = new RegExp(`\\bCHECK\\s*\\(\\s*${column}\\s+IN`, 'i');
      if (!pattern.test(ddl)) return null;
      return `${table}_${column}_check`;
    },

    /** 约束里是否已经包含全部给定取值。 */
    checkConstraintHas(table, column, values) {
      const ddl = facade.getTableSql(table);
      if (!ddl) return false;
      const pattern = new RegExp(`CHECK\\s*\\(\\s*${column}\\s+IN\\s*\\(([^)]*)\\)`, 'i');
      const match = pattern.exec(ddl);
      if (!match) return false;
      return values.every((value) => match[1].includes(`'${value}'`));
    },

    /**
     * 删除并重建 CHECK 约束。SQLite 不支持 ALTER TABLE DROP CONSTRAINT，
     * 只能重建表：建新表 → 复制数据 → 换名。外键检查在事务外关闭。
     * @param {string} table
     * @param {string} column
     * @param {string[]} values 新的取值列表
     */
    replaceCheckConstraint(table, column, values) {
      const ddl = facade.getTableSql(table);
      if (!ddl) return;
      const list = values.map((value) => `'${String(value).replace(/'/g, "''")}'`).join(', ');
      const nextDdl = ddl
        .replace(new RegExp(`CHECK\\s*\\(\\s*${column}\\s+IN\\s*\\([^)]*\\)`, 'i'), `CHECK (${column} IN (${list}))`)
        .replace(/^\s*CREATE TABLE\s+(IF NOT EXISTS\s+)?/i, 'CREATE TABLE ')
        .replace(new RegExp(`\\b${table}\\b`, 'i'), `${table}__rebuild`);
      if (nextDdl === ddl) throw codedError('CHECK_CONSTRAINT_NOT_FOUND', `${table}.${column} 上没有可替换的 CHECK 约束`, 500);
      facade.replaceTable(table, nextDdl);
    },

    /**
     * 重建表：用新的建表语句替换旧表，并按列名复制数据。
     * 用于 SQLite 上无法 ALTER 的改动（放宽 NOT NULL、改 CHECK 约束）。
     * 重建后会重放原表上的索引（SQLite 的索引随表一起被删掉）。
     * @param {string} table 表名
     * @param {string} createDdl 新表的建表语句（表名必须是 `${table}__rebuild`）
     * @param {string[]} [columns] 要复制的列；缺省取旧表与新表的交集
     * @param {Record<string, string>} [expressions] 指定列的取值表达式（用于补列时按原语义填值）
     */
    replaceTable(table, createDdl, columns = null, expressions = {}) {
      const existing = facade.listColumns(table);
      // 新表还没建，不能查 PRAGMA：直接从建表语句里解析列名。
      const nextColumns = parseColumnNames(createDdl);
      const copyColumns = (columns ?? existing).filter((one) => nextColumns.includes(one));

      // 目标列 = 原样复制的列 + 需要按表达式补值的列（旧表里没有这些列）。
      const targetColumns = [...copyColumns];
      const selectExpressions = [...copyColumns];
      for (const [name, expression] of Object.entries(expressions)) {
        const key = name.toLowerCase();
        if (!nextColumns.includes(key) || targetColumns.includes(key)) continue;
        targetColumns.push(key);
        selectExpressions.push(expression);
      }

      // 索引随表一起消失，重建后要补回来。
      const indexes = raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL")
        .all(table).map((row) => row.sql);

      raw.exec('PRAGMA foreign_keys = OFF');
      raw.exec('BEGIN');
      try {
        raw.exec(createDdl);
        if (targetColumns.length > 0) {
          raw.exec(`INSERT INTO ${table}__rebuild (${targetColumns.join(', ')})
            SELECT ${selectExpressions.join(', ')} FROM ${table}`);
        }
        raw.exec(`DROP TABLE ${table}`);
        raw.exec(`ALTER TABLE ${table}__rebuild RENAME TO ${table}`);
        for (const index of indexes) raw.exec(index);
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      } finally {
        raw.exec('PRAGMA foreign_keys = ON');
      }
    },

    /** 删除 CHECK 约束并换成新的取值列表（对齐另两个方言的接口）。 */
    dropCheckConstraint() {
      // SQLite 没有独立的 DROP CONSTRAINT；由 replaceCheckConstraint 一次完成。
    },

    addCheckConstraint() {
      // 同上：SQLite 的约束修改必须重建表。
    },

    /** 删除表。 */
    dropTable(table) {
      raw.exec(`DROP TABLE IF EXISTS ${table}`);
    },

    close() {
      raw.close();
    },
  };

  facade.dialect = facade;
  return facade;
}

/** 从建表语句里解析列名（跳过表级约束）。 */
function parseColumnNames(ddl) {
  const body = /\(([\s\S]*)\)/.exec(String(ddl))?.[1] ?? '';
  const names = [];
  for (const line of body.split('\n')) {
    const match = /^\s*([A-Za-z_]\w*)\s+/.exec(line);
    if (!match) continue;
    const name = match[1].toLowerCase();
    if (['primary', 'unique', 'foreign', 'check', 'constraint'].includes(name)) continue;
    names.push(name);
  }
  return names;
}
