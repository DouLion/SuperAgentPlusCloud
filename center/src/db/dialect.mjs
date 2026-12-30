// 数据库方言层：让 db/*.mjs 不直接依赖任何具体数据库的行为。
//
// 架构分三层，扩展新库时只动第三层：
//
//   ┌─ 业务层   center/src/db/*.mjs        只写一种 SQL（SQLite 风格），只调 prepare/exec/transaction
//   ├─ 适配层   center/src/db/dialect.mjs   按配置选方言；解析连接串；暴露统一外观
//   │           ├─ sql-rewrite.mjs          SQL 语法差异（占位符、UPSERT、日期算术、函数名）
//   │           └─ schema-translate.mjs     schema.sql → 各库 DDL（类型、默认值、部分索引）
//   └─ 驱动层   center/src/db/dialects/*.mjs 每个库一个：连接、类型解析、事务、元数据查询
//
// 新增一种数据库（例如国产库）需要做的：
//   1. 新建 db/dialects/<name>.mjs，实现 dialect.mjs 里声明的契约；
//   2. 在 sql-rewrite.mjs 里补该库的 SQL 差异（如果它不兼容 SQLite 语法）；
//   3. 在 schema-translate.mjs 里补类型/默认值/索引的翻译；
//   4. 在 DB_TYPE_ALIASES 里登记类型别名，并在 config.mjs 的 DB_TYPES 里放行。
//   业务代码（db/*.mjs）一行都不用改。

import { codedError } from './json.mjs';
import * as sqlite from './dialects/sqlite.mjs';

/** 方言实现模块的延迟加载表：只有真正选到该方言时才 import 对应驱动。 */
const DIALECT_MODULES = {
  postgres: () => import('./dialects/postgres.mjs'),
};

/** 已实现的方言。只用 PostgreSQL（PG 能支撑后续 RAG 向量检索）。 */
export const SUPPORTED_DB_TYPES = ['sqlite', 'postgres', 'postgresql'];
/** 已声明、尚未实现的方言（国产库预留）。 */
export const PLANNED_DB_TYPES = ['dm', 'dameng', 'kingbase', 'goldendb', 'opengauss', 'oscar', 'tidb'];

/** 类型别名归一：postgresql → postgres，dameng → dm … */
const DB_TYPE_ALIASES = {
  sqlite: 'sqlite',
  sqlite3: 'sqlite',
  postgres: 'postgres',
  postgresql: 'postgres',
  pg: 'postgres',
  dm: 'dm',
  dameng: 'dm',
  kingbase: 'kingbase',
  goldendb: 'goldendb',
  opengauss: 'opengauss',
  oscar: 'oscar',
  tidb: 'tidb',
};

/** 连接串 scheme → 方言名。 */
const URI_SCHEMES = {
  sqlite: 'sqlite',
  file: 'sqlite',
  postgres: 'postgres',
  postgresql: 'postgres',
  'postgres+ssl': 'postgres',
};

/**
 * 方言契约（所有实现必须满足）：
 *   type                 方言名
 *   placeholder(n)       第 n 个占位符（从 1 开始）
 *   rewrite(sql)         把业务 SQL（SQLite 风格）改写成该库语法
 *   translateSchema(sql) 把 schema.sql 翻译成该库 DDL
 *   exec(sql)            执行无返回语句（含建表脚本；返回 Promise 或值）
 *   prepare(sql)         语句外观 { get, all, run }
 *   transaction(fn)      事务；支持嵌套（内层用保存点）
 *   listTables()         表名列表
 *   listColumns(table)   列名列表
 *   checkIntegrity()     完整性检查；返回字符串数组，'ok' 表示通过
 *   findCheckConstraint(table, column)     该列上的 CHECK 约束名
 *   checkConstraintHas(table, column, values) 约束是否已含全部取值
 *   replaceCheckConstraint(table, column, values) 重建约束（SQLite 用重建表实现）
 *   dropTable(table)     删表
 *   close()              关闭连接
 */

/**
 * 从连接串推断方言类型。
 * @param {string} value
 * @returns {string|null}
 */
export function detectDbType(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const scheme = /^([a-z0-9+.-]+):/i.exec(raw)?.[1]?.toLowerCase();
  if (scheme && URI_SCHEMES[scheme]) return URI_SCHEMES[scheme];
  return null;
}

/** 归一化类型名；未知返回原值的小写形式。 */
export function normalizeDbType(type) {
  const raw = String(type || 'sqlite').trim().toLowerCase();
  return DB_TYPE_ALIASES[raw] ?? raw;
}

/**
 * 解析数据库配置。
 *
 * 支持两种写法：
 *   · 文件路径（SQLite）：`/data/center.db`、`center/data/center.db`
 *   · 连接串：`postgres://user:pass@host:5432/dbname`、`mysql://user:pass@host:3306/dbname`
 *
 * 连接串里的参数会覆盖显式传入的 host/port/database：
 *   postgres: sslmode=require → ssl: { rejectUnauthorized: false }
 *   mysql:    charset=utf8mb4
 *
 * @param {string} [value] SAP_CENTER_DB 的值
 * @param {{type?: string}} [options] 显式指定的类型（优先于连接串推断）
 * @returns {{type: string, database?: string, connectionString?: string, host?: string,
 *            port?: number, user?: string, password?: string, ssl?: boolean|object,
 *            charset?: string}}
 */
export function parseDbConfig(value, options = {}) {
  const raw = String(value ?? '').trim();
  const explicitType = options.type ? normalizeDbType(options.type) : null;
  const detected = detectDbType(raw);
  const type = explicitType ?? detected ?? 'sqlite';

  // 形如 `scheme://` 但协议不认识时，必须报错而不是当成本地文件路径：
  // 否则 `mysql://...` 会静默变成 SQLite，在项目目录下建出一个名为 `mysql:` 的文件。
  if (!explicitType && !detected && /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    const scheme = raw.slice(0, raw.indexOf(':'));
    throw codedError(
      'DB_CONFIG_INVALID',
      `无法识别的连接串协议「${scheme}://」：支持 postgres:// 与 sqlite 文件路径`,
      400,
    );
  }

  if (type === 'sqlite') {
    // SQLite 的 database 是文件路径；连接串形式（sqlite:///abs/path）也接受。
    const filePath = detected === 'sqlite' && /^[a-z0-9+.-]+:\/\//i.test(raw)
      ? raw.replace(/^[a-z0-9+.-]+:\/\//i, '').replace(/^\/(\?|#)/, '')
      : raw;
    return { type, database: filePath || undefined };
  }

  if (!/^postgres(ql)?:\/\//i.test(raw)) {
    throw codedError(
      'DB_CONFIG_INVALID',
      `${type} 需要连接串，例如 postgres://user:pass@host:5432/dbname；收到：${raw || '(空)'}`,
      400,
    );
  }

  const url = new URL(raw);
  const config = {
    type,
    connectionString: raw,
    host: url.hostname || undefined,
    port: url.port ? Number(url.port) : undefined,
    database: url.pathname.replace(/^\//, '') || undefined,
    user: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
  };

  if (type === 'postgres') {
    const sslmode = url.searchParams.get('sslmode');
    if (sslmode === 'require' || sslmode === 'prefer' || sslmode === 'verify-ca') {
      config.ssl = { rejectUnauthorized: sslmode !== 'require' };
    } else if (sslmode === 'disable') {
      config.ssl = false;
    }
  } else if (type === 'mysql') {
    config.charset = url.searchParams.get('charset') || 'utf8mb4';
  }

  return config;
}

/** 该类型是否可以直接运行（而非仅有规划）。 */
export function isRunnableDbType(type) {
  return SUPPORTED_DB_TYPES.includes(normalizeDbType(type));
}

/**
 * 按类型创建方言实例（同步）。
 * 只有 SQLite 能同步创建：它的驱动是 Node 内置、同步 API。
 * PostgreSQL / MySQL 要动态 import 第三方驱动，请用 createDialectAsync()。
 *
 * @param {object} options parseDbConfig() 的返回值，或直接给 { type, database }
 * @returns {object} 方言实例
 */
export function createDialect(options = {}) {
  const type = normalizeDbType(options.type);

  if (type === 'sqlite') return sqlite.create({ database: options.database, readOnly: options.readOnly });

  if (DIALECT_MODULES[type]) {
    throw codedError(
      'DB_DIALECT_ASYNC_REQUIRED',
      `${type} 方言需要异步加载驱动，请使用 createDialectAsync() / await openStoreAsync()。`,
      500,
    );
  }
  if (PLANNED_DB_TYPES.includes(type)) {
    throw codedError(
      'UNSUPPORTED_DB_TYPE',
      `尚未实现 ${type} 方言：请新增 db/dialects/${type}.mjs。当前支持 sqlite / postgres / mysql。`,
      501,
    );
  }
  throw codedError('UNSUPPORTED_DB_TYPE', `未知的数据库类型：${type}`, 400);
}

/**
 * 按类型创建方言实例（异步）。
 * 驱动是可选依赖：只有选到对应方言时才 import；缺失时给出可执行的提示。
 * 服务启动走这里：`const db = await openStoreAsync(...)`。
 *
 * @param {object} options parseDbConfig() 的返回值，或直接给 { type, database }
 * @returns {Promise<object>} 方言实例
 */
export async function createDialectAsync(options = {}) {
  const type = normalizeDbType(options.type);
  if (type === 'sqlite') return createDialect(options);

  if (PLANNED_DB_TYPES.includes(type)) {
    throw codedError(
      'UNSUPPORTED_DB_TYPE',
      `尚未实现 ${type} 方言：请新增 db/dialects/${type}.mjs。当前支持 sqlite / postgres / mysql。`,
      501,
    );
  }

  const load = DIALECT_MODULES[type];
  if (!load) throw codedError('UNSUPPORTED_DB_TYPE', `未知的数据库类型：${type}`, 400);

  try {
    const module = await load();
    return module.create(options);
  } catch (error) {
    if (error?.code === 'DB_CONFIG_REQUIRED' || error?.code === 'DB_CONFIG_INVALID') throw error;
    throw codedError(
      'DB_DRIVER_MISSING',
      `加载 ${type} 方言失败：请确认已安装驱动（npm install pg）并使用带驱动的镜像。${error.message}`,
      500,
    );
  }
}

/**
 * 按类型创建「同步外观」的方言实例。
 *
 * SQLite 直接返回同步实现；PostgreSQL / MySQL 通过工作线程桥接
 * （见 dialects/sync-bridge.mjs），让 db/*.mjs 的同步写法在三种库上都能用。
 *
 * 与 createDialectAsync 的区别：
 *   · 本函数返回的实例，prepare().get/all/run 与 transaction 都是同步的；
 *   · createDialectAsync 返回的实例，这些方法是异步的（给显式 async 调用方用）。
 *
 * @param {object} options parseDbConfig() 的返回值，或直接给 { type, database }
 * @returns {object} 同步外观的方言实例
 */
export async function createSyncDialect(options = {}) {
  const type = normalizeDbType(options.type);
  if (type === 'sqlite') return createDialect(options);
  if (DIALECT_MODULES[type]) {
    const { createSyncBridge } = await import('./dialects/sync-bridge.mjs');
    return createSyncBridge({ ...options, type });
  }
  return createDialect(options);
}
