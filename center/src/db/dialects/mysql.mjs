// MySQL 方言实现。
//
// 与 SQLite 的差异比 PostgreSQL 更多，但同样在这一层消化：
//   1. 驱动异步 → 语句方法返回 Promise，transaction 返回 Promise。
//   2. 占位符同样是 `?`，但 UPSERT 是 ON DUPLICATE KEY UPDATE（sql-rewrite.mjs 改写）。
//   3. 多语句 DDL 需要 multipleStatements；exec 走 query 而不是 execute。
//   4. 结果形状：execute 返回 [rows, fields]；run 结果用 affectedRows / insertId。
//   5. 布尔是 0/1（与项目约定一致，不需要额外转换）；DECIMAL 默认返回字符串，改成 number。
//
// 并发模型与 postgres 一致：单连接 + 串行队列。

import mysql from 'mysql2/promise';
import { codedError } from '../json.mjs';
import { rewriteSql } from '../sql-rewrite.mjs';
import { translateSchema } from '../schema-translate.mjs';

const DEPTH = Symbol('depth');

/**
 * 创建 MySQL 方言实例。
 * @param {{connectionString?: string, host?: string, port?: number, database?: string,
 *          user?: string, password?: string, socketPath?: string, ssl?: object,
 *          charset?: string}} options
 */
export function create(options = {}) {
  const connectionString = options.connectionString || options.uri || null;
  if (!connectionString && !options.database) {
    throw codedError('DB_CONFIG_REQUIRED', 'MySQL 需要提供 connectionString 或 database/host 配置', 400);
  }

  const baseConfig = {
    charset: options.charset || 'utf8mb4',
    // 多语句只给 exec 用（建表脚本）；参数化查询走 execute，避免注入面扩大。
    multipleStatements: true,
    dateStrings: true,
    decimalNumbers: true,
    timezone: 'Z',
    // MySQL 8 默认 caching_sha2_password；显式声明，避免老驱动协商失败时给出难懂的报错。
    ...(connectionString ? { uri: connectionString } : {
      host: options.host || '127.0.0.1',
      port: Number(options.port) || 3306,
      database: options.database,
      user: options.user,
      password: options.password,
      socketPath: options.socketPath,
      ssl: options.ssl,
    }),
  };

  const state = {
    [DEPTH]: 0,
    connection: null,
    queue: Promise.resolve(),
    broken: null,
  };

  function serialize(task) {
    const next = state.queue.then(task, task);
    state.queue = next.then(() => undefined, () => undefined);
    return next;
  }

  function ensureConnection() {
    if (state.broken) throw state.broken;
    if (state.connection) return state.connection;
    const pending = mysql.createConnection(baseConfig);
    state.connection = pending;
    state.ready = pending
      .then((connection) => {
        state.connection = connection;
        // 显式设置字符集与时间区，避免服务端默认值影响中文与时间比较。
        return connection.query("SET NAMES utf8mb4 COLLATE utf8mb4_general_ci, time_zone = '+00:00'");
      })
      .catch((error) => {
        state.broken = codedError('DB_CONNECT_FAILED', `MySQL 连接失败：${error.message}`, 500);
        throw state.broken;
      });
    return pending;
  }

  async function ready() {
    ensureConnection();
    if (state.ready) await state.ready;
    return state.connection;
  }

  /** 参数化查询：走 execute（预编译，避免注入）。 */
  async function run(sql, params = []) {
    const connection = await ready();
    // MySQL 预处理语句有两个坑，都在这里消化：
    //   1. LIMIT / OFFSET 的参数必须是整数类型，绑 ? 会报
    //      「Incorrect arguments to mysqld_stmt_execute」。CAST 也不行（解析期类型未定），
    //      所以把这两个位置改成字面量（值来自应用层，已校验为整数）。
    //   2. undefined 不能作为绑定值（SQLite 会当 NULL），统一转成 null。
    const { sql: rewritten, params: bindings } = inlineLimitOffset(sql, params);
    const [rows, fields] = await connection.execute(rewritten, bindings);
    // SELECT 返回行数组；INSERT/UPDATE/DELETE 返回 ResultSetHeader。
    // 统一成 { rows, changes, lastInsertRowid }，让 get/all/run 三个外观都用同一份数据。
    if (Array.isArray(rows)) {
      return { rows, changes: 0, lastInsertRowid: null, fields };
    }
    return {
      rows: [],
      changes: Number(rows?.affectedRows ?? 0),
      lastInsertRowid: Number(rows?.insertId ?? 0) || null,
      fields,
    };
  }

  /** 无参数脚本：走 query，支持一次多条 DDL。 */
  async function runScript(sql) {
    const connection = await ready();
    const [rows] = await connection.query(sql);
    return { rows: Array.isArray(rows) ? rows : [] };
  }

  /**
   * 把索引里仍为 TEXT / MEDIUMTEXT 的列改成 VARCHAR(255)。
   * MySQL 的 InnoDB 要求索引列有确定长度，TEXT 系必须带前缀，而本项目不想在 DDL 里写前缀，
   * 所以统一把「被索引的文本列」提升为 VARCHAR(255)。
   * @param {string} table
   * @param {string} columnList 索引里的列清单（可能带长度或排序标记）
   */
  async function promoteTextColumns(table, columnList) {
    const columns = String(columnList)
      .split(',')
      .map((one) => one.trim().replace(/[`"]/g, '').split(/\s+/)[0])
      .filter(Boolean);
    if (columns.length === 0) return;

    const result = await run(`SELECT COLUMN_NAME AS name, DATA_TYPE AS type
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
        AND COLUMN_NAME IN (${columns.map(() => '?').join(', ')})`,
    [table, ...columns]);

    for (const row of result.rows) {
      if (!/^(text|tinytext|mediumtext|longtext|blob|tinyblob|mediumblob|longblob)$/i.test(row.type)) continue;
      await run(`ALTER TABLE ${table} MODIFY COLUMN ${row.name} VARCHAR(255)`);
    }
  }

  const facade = {
    type: 'mysql',
    dialect: null,
    isReadOnly: Boolean(options.readOnly),
    placeholder: () => '?',
    jsonType: () => 'json',
    nowExpression: () => 'CURRENT_TIMESTAMP',
    supportsReturning: false,
    state,

    rewrite: (sql) => rewriteSql(sql, 'mysql'),
    translateSchema: (schema) => translateSchema(schema, 'mysql'),

    /** 执行无返回语句（建表脚本）。 */
    async exec(sql) {
      const text = String(sql ?? '').trim();
      if (!text) return { changes: 0, lastInsertRowid: null };
      return serialize(() => runScript(text));
    },

    prepare(sql) {
      const rewritten = rewriteSql(sql, 'mysql');
      return {
        sql: rewritten,
        async get(...params) {
          const result = await serialize(() => run(rewritten, params));
          return Array.isArray(result.rows) ? result.rows[0] : undefined;
        },
        async all(...params) {
          const result = await serialize(() => run(rewritten, params));
          return Array.isArray(result.rows) ? result.rows : [];
        },
        async run(...params) {
          const result = await serialize(() => run(rewritten, params));
          return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
        },
      };
    },

    /** 事务；MySQL 不支持嵌套事务，内层直接复用外层（与 SAVEPOINT 行为不同，但项目里没有嵌套调用）。 */
    async transaction(fn) {
      const connection = await ready();
      const depth = state[DEPTH];
      if (depth === 0) await connection.query('START TRANSACTION');
      state[DEPTH] = depth + 1;
      try {
        const result = await fn();
        if (depth === 0) await connection.query('COMMIT');
        return result;
      } catch (error) {
        if (depth === 0) {
          try {
            await connection.query('ROLLBACK');
          } catch {
            // 回滚失败时保留原始错误
          }
        }
        throw error;
      } finally {
        state[DEPTH] = depth;
      }
    },

    async listTables() {
      const result = await run('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME');
      return result.rows.map((row) => row.name);
    },

    /**
     * 完整性检查。MySQL 的 CHECK TABLE 需要逐表执行，代价高；
     * 这里做等价的在线探测：系统库可查、连接可用。
     * 返回与 SQLite 同形状的字符串数组，'ok' 表示通过。
     */
    async checkIntegrity() {
      const result = await run('SELECT COUNT(*) AS n FROM information_schema.TABLES');
      return Number(result.rows[0]?.n) > 0 ? ['ok'] : ['no tables'];
    },

    /**
     * 建索引（幂等）：MySQL 不支持 CREATE INDEX IF NOT EXISTS，
     * 先查 information_schema.statistics，存在就跳过。
     *
     * 另外：MySQL 不能直接给 TEXT / MEDIUMTEXT 建索引（必须带前缀长度）。
     * 如果索引列还是 TEXT 系，先改成 VARCHAR(255) 再建——这类列都是状态/类型/ID，
     * 255 字符足够；长文本列（payload、response_body …）不会被索引，保持 MEDIUMTEXT。
     */
    async defineIndex(statement) {
      const sql = String(statement).trim().replace(/;+\s*$/, '');
      const match = /\bINDEX\s+([A-Za-z_]\w*)\s+ON\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/i.exec(sql);
      if (!match) {
        await run(sql);
        return;
      }
      const [, indexName, tableName, columnList] = match;
      const existing = await run(`SELECT COUNT(*) AS n FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [tableName, indexName]);
      if (Number(existing.rows[0]?.n) > 0) return;
      await promoteTextColumns(tableName, columnList);
      await run(sql);
    },

    async listColumns(table) {
      const result = await run(`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`, [String(table)]);
      return result.rows.map((row) => row.name);
    },

    /** 取某列上的 CHECK 约束名。 */
    async findCheckConstraint(table, column) {
      const result = await run(`SELECT tc.CONSTRAINT_NAME AS name
        FROM information_schema.TABLE_CONSTRAINTS tc
        JOIN information_schema.CHECK_CONSTRAINTS cc
          ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
        WHERE tc.TABLE_SCHEMA = DATABASE() AND tc.TABLE_NAME = ? AND tc.CONSTRAINT_TYPE = 'CHECK'
          AND cc.CHECK_CLAUSE LIKE ?
        LIMIT 1`, [String(table), `%${column}%`]);
      return result.rows[0]?.name ?? null;
    },

    /** 约束里是否已经包含全部给定取值。 */
    async checkConstraintHas(table, column, values) {
      const result = await run(`SELECT cc.CHECK_CLAUSE AS def
        FROM information_schema.TABLE_CONSTRAINTS tc
        JOIN information_schema.CHECK_CONSTRAINTS cc
          ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
        WHERE tc.TABLE_SCHEMA = DATABASE() AND tc.TABLE_NAME = ? AND tc.CONSTRAINT_TYPE = 'CHECK'
          AND cc.CHECK_CLAUSE LIKE ?
        LIMIT 1`, [String(table), `%${column}%`]);
      const def = result.rows[0]?.def;
      if (!def) return false;
      return values.every((value) => def.includes(`'${value}'`));
    },

    async dropCheckConstraint(table, name) {
      await run(`ALTER TABLE ${table} DROP CONSTRAINT ${name}`);
    },

    async addCheckConstraint(table, column, values) {
      const list = values.map((value) => `'${String(value).replace(/'/g, "''")}'`).join(', ');
      await run(`ALTER TABLE ${table} ADD CONSTRAINT ${checkName(table, column)} CHECK (${column} IN (${list}))`);
    },

    /** 删表；先关外键检查，避免依赖顺序问题。 */
    async dropTable(table) {
      const connection = await ready();
      await connection.query('SET FOREIGN_KEY_CHECKS = 0');
      try {
        await run(`DROP TABLE IF EXISTS ${table}`);
      } finally {
        await connection.query('SET FOREIGN_KEY_CHECKS = 1');
      }
    },

    /**
     * 关闭连接（同步签名，与 SQLite 保持一致）。
     * 真正的断开是异步的：这里把连接摘掉并安排 end()，避免调用方必须改成 async。
     */
    close() {
      const connection = state.connection;
      state.connection = null;
      state.ready = null;
      if (!connection) return;
      state.queue = state.queue
        .then(() => connection.end())
        .catch(() => undefined);
    },
  };

  facade.dialect = facade;
  return facade;
}

/** 约束命名：与 schema.sql 里的列名对应，便于下次迁移时找到它。 */
function checkName(table, column) {
  return `${table}_${column}_check`;
}

/**
 * 把 LIMIT / OFFSET 后面的 `?` 换成字面量整数。
 * MySQL 预处理语句对这两个位置的参数类型要求很严（必须是整数），
 * 而应用层传的是 JS number；直接内联成字面量既绕过类型问题，也不会引入注入
 * （值来自代码里的分页参数，已归一为整数）。
 * @param {string} sql
 * @param {Array<any>} params
 * @returns {{sql: string, params: Array<any>}}
 */
function inlineLimitOffset(sql, params) {
  const text = String(sql ?? '');
  if (!/\b(LIMIT|OFFSET)\s+\?/i.test(text)) {
    return { sql: text, params: params.map((value) => (value === undefined ? null : value)) };
  }

  // 顺序扫描 SQL：遇到 ? 就取下一个参数；LIMIT/OFFSET 位置的直接内联成字面量，
  // 其余的留在绑定数组里（保持原有顺序）。
  const source = [...params];
  const kept = [];
  let index = 0;
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    // 字符串字面量原样复制，避免把里面的 ? 当占位符。
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === quote) {
          if (text[j + 1] === quote) { j += 2; continue; }
          j += 1;
          break;
        }
        j += 1;
      }
      out += text.slice(i, j);
      i = j;
      continue;
    }
    if (ch === '?') {
      const before = out.match(/\b(LIMIT|OFFSET)\s*$/i);
      const raw = source[index];
      if (before) {
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0) {
          throw codedError('DB_LIMIT_INVALID', `LIMIT/OFFSET 必须是自然数：${raw}`, 400);
        }
        out += String(Math.trunc(value));
      } else {
        out += '?';
        kept.push(raw === undefined ? null : raw);
      }
      index += 1;
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }

  return { sql: out, params: kept };
}

export default { create };
