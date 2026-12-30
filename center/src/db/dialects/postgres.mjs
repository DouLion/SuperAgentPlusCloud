// PostgreSQL 方言实现。
//
// 向上暴露与 SQLite 相同的外观：prepare / exec / transaction / close / type / listTables，
// 因此 db/*.mjs 不需要知道底层是哪个数据库。
//
// 与 SQLite 的三个本质差异，都在这里消化：
//   1. 驱动是异步的 → 语句对象的方法返回 Promise；`transaction` 返回 Promise。
//   2. 占位符是 $1..$n → 由 sql-rewrite.mjs 在 prepare 时改写。
//   3. 驱动类型解析与 SQLite 不同 → 在连接上重设 type parser：
//      bool → 0/1（项目里布尔存 INTEGER）、int8 → number、numeric → number。
//
// 并发模型：单连接 + 串行队列。
// 选单连接而不是连接池，是因为本项目的事务里会连续发多条语句，连接池必须固定借出连接，
// 一旦某处忘了释放就会把连接钉死；串行队列的代价是并发度，对一个内网自用工作台足够。
// 将来要提升吞吐，改这里即可，db/*.mjs 不用动。

import pg from 'pg';
import { codedError } from '../json.mjs';
import { rewriteSql } from '../sql-rewrite.mjs';
import { translateSchema } from '../schema-translate.mjs';

const { Client, types } = pg;

/** 事务嵌套深度：PG 用 SAVEPOINT 支持嵌套。 */
const DEPTH = Symbol('depth');

/** 把驱动的 bool / int8 / numeric 解析成项目惯用的 JS 类型。 */
function installTypeParsers() {
  // bool → 0/1（SQLite 里布尔就是 INTEGER，读出来要保持一致）
  types.setTypeParser(16, (value) => (value === 't' || value === 'true' ? 1 : 0));
  // int8 → number（COUNT(*) 等；超过 2^53 的计数在本项目里不可能出现）
  types.setTypeParser(20, (value) => (value === null ? null : Number(value)));
  // numeric/decimal → number
  types.setTypeParser(1700, (value) => (value === null ? null : Number(value)));
  // oid → number
  types.setTypeParser(26, (value) => (value === null ? null : Number(value)));
}

installTypeParsers();

/**
 * 把 PG 的 Result 归一成 { rows, changes, lastInsertRowid }。
 * @param {import('pg').QueryResult} result
 */
function normalizeResult(result) {
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  return {
    rows,
    changes: Number(result?.rowCount ?? 0),
    lastInsertRowid: null,
  };
}

/** 语义上是布尔的列（与 schema-translate.mjs 的判定保持一致）。 */
const BOOLEAN_COLUMN = /^(is_|has_|can_|should_|enabled$|self_review$|built_in$)/i;

/**
 * 把 INTEGER 0/1 转成 BOOLEAN，供布尔列使用。
 *
 * 项目约定「布尔存 INTEGER 0/1」（SQLite 没有布尔类型），业务代码里到处是 `is_admin: 1`、
 * `enabled: 0` 这样的写法，既有绑定参数，也有直接写死在 SQL 里的字面量。
 * PostgreSQL 是强类型，整数不能直接写进 boolean 列，所以在这里按「目标列类型」做转换：
 * 先查表结构，再把对应位置的值转成 true/false（参数）或改写 SQL 字面量。
 * 这样业务代码一行都不用改。
 * @param {string} sql 已改写成 $n 的 SQL
 * @param {Array<any>} params
 * @param {(table: string) => Promise<string[]>} listColumns
 * @param {Map<string, Set<string>>} cache 表名 → 布尔列名
 * @param {Set<string>} [globalBooleans] 全库布尔列名（用于比较/赋值改写）
 * @returns {Promise<{sql: string, params: Array<any>}>}
 */
async function coerceBooleanValues(sql, params, listColumns, cache, globalBooleans = new Set()) {
  const booleans = globalBooleans ?? new Set();
  const insert = /\bINSERT\s+INTO\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/i.exec(sql);
  const update = /\bUPDATE\s+([A-Za-z_]\w*)\s+SET\s+([\s\S]*?)(?:\bWHERE\b|$)/i.exec(sql);
  if (!insert && !update) {
    // 非 INSERT/UPDATE：仍要处理 WHERE 里的布尔比较（enabled = 1 / is_default = 0）。
    return rewriteBooleanComparisons(sql, params, booleans);
  }

  const booleanColumns = async (table) => {
    const key = String(table).toLowerCase();
    if (!cache.has(key)) {
      const columns = await listColumns(key);
      cache.set(key, new Set(columns.filter((one) => BOOLEAN_COLUMN.test(one))));
    }
    return cache.get(key);
  };

  const next = [...params];
  /** 0/1 字面量 → true/false；其它原样返回。 */
  const literal = (value) => {
    if (value === '1') return 'true';
    if (value === '0') return 'false';
    return value;
  };

  if (insert) {
    const [, table, columnList, valueList] = insert;
    const columns = columnList.split(',').map((one) => one.trim().toLowerCase());
    const values = valueList.split(',').map((one) => one.trim());
    const tableBooleans = await booleanColumns(table);
    const nextValues = [...values];
    let changed = false;
    columns.forEach((column, index) => {
      if (!tableBooleans.has(column)) return;
      const placeholder = values[index] ?? '';
      if (/^\$\d+$/.test(placeholder)) {
        const paramIndex = Number(placeholder.slice(1)) - 1;
        if (paramIndex >= 0 && paramIndex < next.length) {
          next[paramIndex] = next[paramIndex] ? true : false;
        }
        return;
      }
      if (placeholder === '0' || placeholder === '1') {
        nextValues[index] = literal(placeholder);
        changed = true;
      }
    });
    if (!changed) return { sql, params: next };
    // 按列位置重建 VALUES 列表，避免用正则去「猜」哪个 1 属于布尔列。
    const rebuilt = sql.replace(
      /\bINSERT\s+INTO\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)/i,
      (match, name, cols) => match.replace(valueList, nextValues.join(', ')),
    );
    return rewriteBooleanComparisons(rebuilt, next, booleans);
  }

  const [, table, setClause] = update;
  const tableBooleans = await booleanColumns(table);
  let rewritten = sql;
  for (const assignment of setClause.split(',')) {
    const [column, value] = assignment.split('=').map((one) => one?.trim());
    if (!column || !value || !tableBooleans.has(column.toLowerCase())) continue;
    if (/^\$\d+$/.test(value)) {
      const paramIndex = Number(value.slice(1)) - 1;
      if (paramIndex >= 0 && paramIndex < next.length) {
        next[paramIndex] = next[paramIndex] ? true : false;
      }
      continue;
    }
    if (value === '0' || value === '1') {
      rewritten = rewritten.replace(
        new RegExp(`(\\b${column}\\b\\s*=\\s*)${value}\\b`, 'i'),
        `$1${literal(value)}`,
      );
    }
  }
  return rewriteBooleanComparisons(rewritten, next, booleans);
}

/**
 * 把布尔列上的「比较 / 赋值」从 0/1 改成 true/false。
 * 业务 SQL 里大量存在 `enabled = 1`、`is_default = 0`、`SET is_admin = ?` 这类写法，
 * PostgreSQL 里 boolean 不能和 integer 比较，必须改。
 * @param {string} text
 * @param {Array<any>} params
 * @param {Set<string>} booleans 布尔列名
 * @returns {{sql: string, params: Array<any>}}
 */
function rewriteBooleanComparisons(text, params, booleans) {
  if (!booleans || booleans.size === 0) return { sql: text, params };
  const next = [...params];
  const names = [...booleans].map((one) => one.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  let out = String(text);
  // 1) 字面量比较/赋值：col = 1 / col = 0
  out = out.replace(
    new RegExp(`\\b(${names})\\b(\\s*=\\s*)([01])\\b`, 'gi'),
    (match, column, eq, value) => `${column}${eq}${value === '1' ? 'true' : 'false'}`,
  );
  // 2) 参数比较/赋值：col = $n → 该参数转成布尔
  out = out.replace(
    new RegExp(`\\b(${names})\\b(\\s*=\\s*)\\$(\\d+)(?!\\d)`, 'gi'),
    (match, column, eq, index) => {
      const paramIndex = Number(index) - 1;
      if (paramIndex >= 0 && paramIndex < next.length) {
        next[paramIndex] = next[paramIndex] ? true : false;
      }
      return match;
    },
  );
  return { sql: out, params: next };
}

/**
 * 给「类型无法推断」的参数补上显式转换。
 *
 * 典型场景：`WHERE (? IS NULL OR actor_id = ?)` —— PostgreSQL 看到 `$1 IS NULL`
 * 无法确定 $1 是什么类型，直接报 42P18。项目里这类「可选过滤条件」写法不止一处，
 * 统一在这里补 `CAST($n AS text)`，业务 SQL 不用改。
 * 只处理紧跟 IS [NOT] NULL 的参数，避免影响 LIMIT 等需要整数类型的场景。
 * @param {string} sql
 * @returns {string}
 */
function annotateUnknownParams(sql) {
  return String(sql ?? '').replace(
    /\$\d+(?!\d)(?=\s+IS\s+(?:NOT\s+)?NULL)/gi,
    (match) => `CAST(${match} AS text)`,
  );
}

/**
 * 创建 PostgreSQL 方言实例。
 * @param {{connectionString?: string, host?: string, port?: number, database?: string,
 *          user?: string, password?: string, ssl?: boolean|object, schema?: string,
 *          max?: number, idleTimeoutMillis?: number}} options
 */
export function create(options = {}) {
  const connectionString = options.connectionString || options.uri || null;
  if (!connectionString && !options.database) {
    throw codedError('DB_CONFIG_REQUIRED', 'PostgreSQL 需要提供 connectionString 或 database/host 配置', 400);
  }

  const clientConfig = connectionString
    ? { connectionString }
    : {
        host: options.host || '127.0.0.1',
        port: Number(options.port) || 5432,
        database: options.database,
        user: options.user,
        password: options.password,
        ssl: options.ssl,
      };

  const state = {
    [DEPTH]: 0,
    client: null,
    queue: Promise.resolve(),
    broken: null,
  };

  /** 串行执行：所有语句排在一条链上，保证事务期间的语句不会被别人的语句插进来。 */
  function serialize(task) {
    const next = state.queue.then(task, task);
    // 队列本身不因为单次失败而断掉。
    state.queue = next.then(() => undefined, () => undefined);
    return next;
  }

  /** 惰性连接：第一次真正用到数据库时才连，避免模块加载阶段就要求库可用。 */
  function ensureClient() {
    if (state.broken) throw state.broken;
    if (state.client) return state.client;
    const client = new Client(clientConfig);
    state.client = client;
    state.ready = client.connect().catch((error) => {
      state.broken = codedError('DB_CONNECT_FAILED', `PostgreSQL 连接失败：${error.message}`, 500);
      throw state.broken;
    });
    return client;
  }

  /** 等待连接就绪；连接失败时抛出带 code 的错误。 */
  async function ready() {
    const client = ensureClient();
    if (state.ready) await state.ready;
    return client;
  }

  /** 列名缓存与布尔列缓存：给布尔参数转换用，避免每条语句都查元数据。 */
  const columnCache = new Map();
  const booleanColumnCache = new Map();

  async function client_queryColumns(table) {
    const client = await ready();
    const result = await client.query(`SELECT column_name AS name
      FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = $1
      ORDER BY ordinal_position`, [String(table)]);
    return result.rows.map((row) => row.name);
  }

  async function fetchColumns(table) {
    if (!columnCache.has(table)) {
      columnCache.set(table, await client_queryColumns(table));
    }
    return columnCache.get(table);
  }

  /** 全库布尔列名集合（跨表共享：enabled / is_default 这类列名在多张表里都是布尔）。 */
  let booleanColumnsGlobal = null;

  /** 扫描整库，收集语义上是布尔的列名。 */
  async function collectBooleanColumns() {
    if (booleanColumnsGlobal) return booleanColumnsGlobal;
    const client = await ready();
    const result = await client.query(`SELECT DISTINCT column_name AS name
      FROM information_schema.columns
      WHERE table_schema = current_schema()`);
    booleanColumnsGlobal = new Set(
      result.rows.map((row) => row.name).filter((name) => BOOLEAN_COLUMN.test(name)),
    );
    return booleanColumnsGlobal;
  }

  /**
   * 执行一条语句（已改写成 PG 语法）。
   *
   * 执行前做两件与类型有关的事（业务 SQL 不用管）：
   *   1. 布尔列上的 0/1（参数或字面量）转成 true/false；
   *   2. `? IS NULL` 这类参数补 CAST，避免 42P18。
   */
  async function run(sql, params = []) {
    const client = await ready();
    const booleans = await collectBooleanColumns();
    const { sql: rewritten, params: bindings } = await coerceBooleanValues(
      sql, params, fetchColumns, booleanColumnCache, booleans,
    );
    const result = await client.query(rewritten, bindings);
    return normalizeResult(result);
  }

  /**
   * 找某列上的 CHECK 约束名。
   *
   * 不能直接用 `pg_get_constraintdef LIKE '%<列名>%'`：别的约束的枚举值里可能
   * 恰好含同名字符串（trunk_items.kind 的取值里就有 'scope'），会把 kind 的约束
   * 当成 scope 的，于是误判「约束缺失」并重复 ADD，报
   * `constraint "trunk_items_scope_check" already exists` —— 空库首次迁移必现。
   *
   * 改为：先按约定名（`<table>_<column>_check`）精确匹配；再退回「约束定义以该列开头」
   * 的前缀匹配，兼容历史库自定义过约束名的情况。
   */
  async function findCheckConstraint(table, column) {
    const byName = await run(`SELECT con.conname AS name
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
      WHERE nsp.nspname = current_schema()
        AND rel.relname = $1 AND con.contype = 'c' AND con.conname = $2
      LIMIT 1`, [String(table), checkName(table, column)]);
    if (byName.rows[0]) return byName.rows[0].name;

    const byPrefix = await run(`SELECT con.conname AS name
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
      WHERE nsp.nspname = current_schema()
        AND rel.relname = $1 AND con.contype = 'c'
        AND (pg_get_constraintdef(con.oid) LIKE $2
          OR pg_get_constraintdef(con.oid) LIKE $3)
      LIMIT 1`, [String(table), `CHECK ((${column} %`, `CHECK (((${column})%`]);
    return byPrefix.rows[0]?.name ?? null;
  }

  /** 约束里是否已经包含全部给定取值（用于幂等迁移判断）。 */
  async function checkConstraintHas(table, column, values) {
    const name = await findCheckConstraint(table, column);
    if (!name) return false;
    const result = await run(`SELECT pg_get_constraintdef(con.oid) AS def
      FROM pg_constraint con
      WHERE con.conname = $1 AND con.contype = 'c'
      LIMIT 1`, [name]);
    const def = result.rows[0]?.def;
    if (!def) return false;
    return values.every((value) => def.includes(`'${value}'`));
  }

  const facade = {
    type: 'postgres',
    dialect: null,
    isReadOnly: Boolean(options.readOnly),
    placeholder: (n) => `$${n}`,
    jsonType: () => 'jsonb',
    nowExpression: () => 'now()',
    supportsReturning: true,
    state,

    /** 把 SQLite 风格 SQL 改写成 PG 语法（占位符 $n、EXCLUDED、日期算术…）。 */
    rewrite: (sql) => rewriteSql(sql, 'postgres'),

    /** 把 schema.sql 翻译成 PG 的 DDL。 */
    translateSchema: (schema) => translateSchema(schema, 'postgres'),

    /**
     * 执行无返回语句。支持一次传多条 DDL（PG 的简单查询协议）。
     * 注意：多语句在 PG 里是一个隐式事务，任一条失败会整体回滚。
     *
     * 带 `?` 的语句（业务层偶尔直接用 exec 跑 DML）先做方言改写：
     * PG 不认 `?` 占位符，必须换成 $n，否则会报 syntax error。
     */
    async exec(sql) {
      const text = String(sql ?? '').trim();
      if (!text) return { rows: [], changes: 0, lastInsertRowid: null };
      // 只对 DML 改写：DDL 里可能出现 `?`（如 CHECK 里的模式串），不能动。
      const looksLikeDml = /^\s*(INSERT|UPDATE|DELETE|WITH)\b/i.test(text);
      const rewritten = looksLikeDml && text.includes('?') ? rewriteSql(text, 'postgres') : text;
      return serialize(() => run(rewritten, []));
    },

    /** 预编译语句外观：get / all / run 都返回 Promise。 */
    prepare(sql) {
      const rewritten = annotateUnknownParams(rewriteSql(sql, 'postgres'));
      return {
        sql: rewritten,
        async get(...params) {
          const result = await serialize(() => run(rewritten, params));
          return result.rows[0];
        },
        async all(...params) {
          const result = await serialize(() => run(rewritten, params));
          return result.rows;
        },
        async run(...params) {
          const result = await serialize(() => run(rewritten, params));
          return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
        },
      };
    },

    /**
     * 事务；嵌套时用 SAVEPOINT。回调可以是 async。
     * @param {() => any|Promise<any>} fn
     */
    async transaction(fn) {
      const client = await ready();
      const depth = state[DEPTH];
      const savepoint = `sp_${depth}`;
      const begin = depth === 0 ? 'BEGIN' : `SAVEPOINT ${savepoint}`;
      await client.query(begin);
      state[DEPTH] = depth + 1;
      try {
        const result = await fn();
        await client.query(depth === 0 ? 'COMMIT' : `RELEASE SAVEPOINT ${savepoint}`);
        return result;
      } catch (error) {
        try {
          await client.query(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${savepoint}`);
        } catch {
          // 回滚本身失败时保留原始错误
        }
        throw error;
      } finally {
        state[DEPTH] = depth;
      }
    },

    /** 表名列表（排除系统表）。 */
    async listTables() {
      const result = await run(`SELECT tablename AS name FROM pg_catalog.pg_tables
        WHERE schemaname = current_schema() ORDER BY tablename`);
      return result.rows.map((row) => row.name);
    },

    /**
     * 完整性检查。PostgreSQL 没有 SQLite 那种离线 integrity_check，
     * 这里做等价的在线探测：能查询系统目录、关键系统视图可读、连接可用。
     * 返回与 SQLite 同形状的字符串数组，'ok' 表示通过。
     */
    async checkIntegrity() {
      const result = await run(`SELECT count(*) AS n FROM pg_catalog.pg_class`);
      return Number(result.rows[0]?.n) > 0 ? ['ok'] : ['no system catalogs'];
    },

    /** 建索引（幂等）：PostgreSQL 原生支持 IF NOT EXISTS。 */
    async defineIndex(statement) {
      const sql = String(statement).replace(
        /\bCREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS)/i,
        (match, unique) => `CREATE ${unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS `,
      );
      await run(sql);
    },

    /** 列名列表。 */
    async listColumns(table) {
      const result = await run(`SELECT column_name AS name
        FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1
        ORDER BY ordinal_position`, [String(table)]);
      return result.rows.map((row) => row.name);
    },

    /**
     * 取某列上的 CHECK 约束名（没有则 null）。
     * 只用于「旧库要不要补约束」的判断，不用于重建表。
     */
    /**
     * 找某列上的 CHECK 约束名。
     *
     * 不能直接用 `pg_get_constraintdef LIKE '%<列名>%'`：别的约束的枚举值里可能
     * 恰好含同名字符串（trunk_items.kind 的取值里就有 'scope'），会把 kind 的
     * 约束当成 scope 的，于是判断「约束缺失」并重复 ADD，报
     * `constraint "trunk_items_scope_check" already exists`（空库首次迁移必现）。
     *
     * 改为：先按约定名（`<table>_<column>_check`）精确匹配，再退回「定义以该列开头」
     * 的前缀匹配，兼容历史库自定义过约束名的情况。
     */
    // 约束查询见 create 作用域内的 findCheckConstraint / checkConstraintHas。
    findCheckConstraint,
    checkConstraintHas,

    /** 删除 CHECK 约束。 */
    async dropCheckConstraint(table, name) {
      await run(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${name}`);
    },

    /** 新增 CHECK 约束。 */
    async addCheckConstraint(table, column, values) {
      const list = values.map((value) => `'${String(value).replace(/'/g, "''")}'`).join(', ');
      await run(`ALTER TABLE ${table} ADD CONSTRAINT ${checkName(table, column)}
        CHECK (${column} IN (${list}))`);
    },

    /** 删除表；PG 用 CASCADE 处理依赖。 */
    async dropTable(table) {
      await run(`DROP TABLE IF EXISTS ${table} CASCADE`);
    },

    /**
     * 关闭连接（同步签名，与 SQLite 保持一致）。
     * 真正的断开是异步的：这里把连接摘掉并安排 end()，避免调用方必须改成 async。
     * 进程退出时未完成的 end() 由操作系统收尾，不会留下孤儿连接。
     */
    close() {
      const client = state.client;
      state.client = null;
      state.ready = null;
      if (!client) return;
      state.queue = state.queue
        .then(() => client.end())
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

export default { create };
