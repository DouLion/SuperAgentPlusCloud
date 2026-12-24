// MCP 直连数据库（只读）：不再绕 Center 的 HTTP 接口。
//
// 设计要点：
// - **只读是硬约束**：SQL 先过守卫，只放行 SELECT / WITH / SHOW / DESC / EXPLAIN / PRAGMA 元数据；
//   写关键字（insert/update/delete/drop/alter/create/attach/load…）一律拒绝，多语句也拒绝。
// - **不打包驱动**：SQLite 用 Node 内置 node:sqlite（零依赖）；MySQL / SQL Server / 达梦走外部客户端命令
//   （用户环境里已有的 mysql / disql），没有客户端就明确报错，不静默失败。
// - **结果受限**：自动补 LIMIT、最多返回 maxRows 行、单元格截断，避免把整库灌进模型上下文。
// - 连接信息由 Center 下发（内部接口 + 共享密钥），MCP 进程只用它建连接，不回显密码。

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

const require = createRequire(import.meta.url);

const run = promisify(execFile);

const MAX_ROWS = 200;
const MAX_CELL_CHARS = 400;
const MAX_SQL_CHARS = 4000;
const COMMAND_TIMEOUT_MS = 20000;

const FORBIDDEN = /\b(insert|update|delete|drop|alter|create|replace|truncate|attach|detach|load|vacuum|reindex|grant|revoke|call|exec|execute|merge|upsert)\b/i;
const ALLOWED_HEAD = /^(select|with|show|desc|describe|explain)\b/i;
const ALLOWED_PRAGMA = /^pragma\s+(table_info|table_list|index_list|index_info|database_list|foreign_key_list)\b/i;

export class DbGuardError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** 去掉字符串字面量与注释，只留关键字可判断的部分。 */
function stripLiterals(sql) {
  return String(sql)
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""')
    .replace(/`[^`]*`/g, '``')
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * 只读校验。通过则返回可执行的 SQL（必要时补 LIMIT）。
 * @param {string} sql
 * @param {{maxRows?: number}} [options]
 */
export function guardSql(sql, options = {}) {
  const raw = String(sql ?? '').trim();
  if (!raw) throw new DbGuardError('DB_SQL_REQUIRED', '请给要执行的 SQL');
  if (raw.length > MAX_SQL_CHARS) {
    throw new DbGuardError('DB_SQL_TOO_LONG', `SQL 太长（最多 ${MAX_SQL_CHARS} 字符）`);
  }
  // 多语句：分号只允许出现在结尾
  const withoutTrailing = raw.replace(/;\s*$/, '');
  if (withoutTrailing.includes(';')) {
    throw new DbGuardError('DB_SQL_MULTIPLE', '一次只能执行一条 SQL（不允许分号分隔多条语句）');
  }

  const bare = stripLiterals(withoutTrailing).trim();
  if (!ALLOWED_HEAD.test(bare) && !ALLOWED_PRAGMA.test(bare)) {
    throw new DbGuardError(
      'DB_SQL_NOT_READONLY',
      '只允许只读查询（SELECT / WITH / SHOW / DESC / EXPLAIN / PRAGMA 元数据）',
    );
  }
  if (FORBIDDEN.test(bare)) {
    throw new DbGuardError('DB_SQL_WRITE_BLOCKED', '检测到写操作关键字，已拒绝（MCP 只读）');
  }
  if (/\binto\b/i.test(bare) && /^\s*select\b/i.test(bare)) {
    throw new DbGuardError('DB_SQL_WRITE_BLOCKED', 'SELECT … INTO 会写文件/表，已拒绝');
  }

  const maxRows = Math.min(Math.max(Number(options.maxRows) || MAX_ROWS, 1), MAX_ROWS);
  const dialect = options.dialect || 'mysql';
  // SQL Server 不认 LIMIT，要写成 SELECT TOP n
  if (dialect === 'sqlserver') {
    const needsTop = /^\s*(select|with)\b/i.test(bare) && !/\btop\s+\d+/i.test(bare);
    if (!needsTop) return { sql: withoutTrailing, limitInjected: false, maxRows };
    if (/^\s*select\b/i.test(bare)) {
      return {
        sql: withoutTrailing.replace(/^\s*select\b/i, (head) => `${head} TOP ${maxRows}`),
        limitInjected: true,
        maxRows,
      };
    }
    // WITH … SELECT：LIMIT/TOP 注入位置不固定，交给调用方自己写
    return { sql: withoutTrailing, limitInjected: false, maxRows };
  }
  const needsLimit = /^\s*(select|with)\b/i.test(bare) && !/\blimit\b/i.test(bare);
  return {
    sql: needsLimit ? `${withoutTrailing} LIMIT ${maxRows}` : withoutTrailing,
    limitInjected: needsLimit,
    maxRows,
  };
}

function clipCell(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const text = String(value);
  return text.length > MAX_CELL_CHARS ? `${text.slice(0, MAX_CELL_CHARS)}…` : text;
}

function shapeRows(columns, rows, maxRows) {
  // node:sqlite 的 all() 返回对象数组（列名 → 值）；外部客户端返回数组。
  // 统一成对象，模型拿到的形状一致。
  const capped = rows.slice(0, maxRows).map((row) => {
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      const out = {};
      for (const [key, value] of Object.entries(row)) out[key] = clipCell(value);
      return out;
    }
    const out = {};
    columns.forEach((column, index) => {
      out[column] = clipCell(row[index]);
    });
    return out;
  });
  return {
    columns,
    rows: capped,
    row_count: capped.length,
    truncated: rows.length > capped.length,
  };
}

// ------------------------------------------------------------------ SQLite

let sqliteModule = null;
function loadSqlite() {
  if (sqliteModule) return sqliteModule;
  try {
    // Node 22.5+ 内置；Node 26 稳定
    sqliteModule = require('node:sqlite');
  } catch (error) {
    throw new DbGuardError('DB_SQLITE_UNAVAILABLE', `当前 Node 不支持 node:sqlite：${error.message}`);
  }
  return sqliteModule;
}

/** SQLite 直连（只读打开）。 */
export async function querySqlite({ path: dbPath, sql, maxRows = MAX_ROWS }) {
  if (!dbPath) throw new DbGuardError('DB_PATH_REQUIRED', 'SQLite 数据源缺少 path');
  if (!fs.existsSync(dbPath)) throw new DbGuardError('DB_PATH_MISSING', `数据库文件不存在：${dbPath}`);
  const guarded = guardSql(sql, { maxRows });
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const stmt = db.prepare(guarded.sql);
    const columns = (stmt.columns?.() || []).map((column) => column.name);
    const rows = stmt.all();
    return {
      ...shapeRows(columns, rows, guarded.maxRows),
      limit_injected: guarded.limitInjected,
    };
  } finally {
    db.close();
  }
}

/** 列出 SQLite 的表与视图。 */
export async function listSqliteTables({ path: dbPath, limit = 200 } = {}) {
  return querySqlite({
    path: dbPath,
    maxRows: limit,
    sql: `SELECT name AS table_name, type AS object_type
          FROM sqlite_master
          WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%'
          ORDER BY type, name`,
  });
}

/** 看一张表的列定义。 */
export async function describeSqliteTable({ path: dbPath, table, maxRows = 200 } = {}) {
  const name = String(table ?? '').trim();
  if (!name) throw new DbGuardError('DB_TABLE_REQUIRED', '请给表名');
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new DbGuardError('DB_TABLE_INVALID', `表名不合法：${name}`);
  }
  return querySqlite({
    path: dbPath,
    maxRows,
    sql: `SELECT cid, name AS column_name, type AS data_type,
                 "notnull" AS not_null, dflt_value AS default_value, pk
          FROM pragma_table_info('${name}')`,
  });
}

// ------------------------------------------------------------------ 外部客户端（MySQL / SQL Server / 达梦）

function commandFor(source) {
  if (source.command) return source.command;
  if (source.kind === 'dm') return 'disql';
  if (source.kind === 'sqlserver') return 'sqlcmd';
  return 'mysql';
}

const CLIENT_LABEL = { mysql: 'MySQL', sqlserver: 'SQL Server', dm: '达梦' };

/**
 * 通过外部客户端执行只读查询。
 * - mysql：`mysql -h HOST -P PORT -u USER -D SCHEMA -N -B -e SQL`，密码走 MYSQL_PWD 环境变量
 * - sqlserver：`sqlcmd -S HOST,PORT -U USER -P PASS -d SCHEMA -Q SQL -s "|" -W -C`
 * - dm：`disql USER/PASSWORD@HOST:PORT`（脚本方式，见 README）
 */
export async function queryViaCommand({ source, sql, maxRows = MAX_ROWS }) {
  const guarded = guardSql(sql, { maxRows });
  const command = commandFor(source);
  const env = { ...process.env };
  let args;

  if (source.kind === 'dm') {
    if (!source.command_script) {
      throw new DbGuardError(
        'DB_CLIENT_MISSING',
        '达梦数据源需要在数据源里配置 command_script（disql 脚本路径）',
      );
    }
    args = [source.command_script, guarded.sql];
  } else if (source.kind === 'sqlserver') {
    if (!source.host) throw new DbGuardError('DB_HOST_REQUIRED', 'SQL Server 数据源缺少 host');
    args = [
      '-S', `${source.host}${source.port ? `,${source.port}` : ''}`,
      '-U', source.user || 'sa',
      '-P', source.password || '',
      ...(source.schema ? ['-d', source.schema] : []),
      '-Q', guarded.sql,
      '-s', '|', '-W', '-C',
      '-l', '10',
    ];
  } else {
    if (!source.host) throw new DbGuardError('DB_HOST_REQUIRED', 'MySQL 数据源缺少 host');
    if (source.password) env.MYSQL_PWD = source.password;
    args = [
      '-h', source.host,
      '-P', String(source.port || 3306),
      '-u', source.user || 'root',
      ...(source.schema ? ['-D', source.schema] : []),
      '--connect-timeout=10',
      '-N', '-B', '--raw',
      '-e', guarded.sql,
    ];
  }

  let stdout;
  try {
    ({ stdout } = await run(command, args, {
      env,
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 32 * 1024 * 1024,
      windowsHide: true,
    }));
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new DbGuardError(
        'DB_CLIENT_MISSING',
        `${CLIENT_LABEL[source.kind] || source.kind} 客户端未安装（${command} 不在 PATH），无法直连。请安装客户端或改用 HTTP 数据源。`,
      );
    }
    if (error?.killed || error?.signal) {
      throw new DbGuardError('DB_TIMEOUT', `查询超时（${COMMAND_TIMEOUT_MS}ms）`);
    }
    const detail = String(error?.stderr || error?.message || '').trim().slice(0, 400);
    throw new DbGuardError('DB_QUERY_FAILED', `数据库返回错误：${detail}`);
  }

  const lines = String(stdout || '').split(/\r?\n/).filter((line) => line !== '');
  if (lines.length === 0) return { columns: [], rows: [], row_count: 0, truncated: false };

  // sqlcmd 默认输出「表头 / 虚线 / 数据」三段，表头与虚线要单独处理。
  if (source.kind === 'sqlserver') {
    const header = lines[0].split('|').map((one) => one.trim());
    const body = lines.slice(1).filter((line) => !/^[\s|-]+$/.test(line));
    const rows = body.map((line) => line.split('|').map((one) => one.trim()));
    return { ...shapeRows(header, rows, guarded.maxRows), limit_injected: guarded.limitInjected };
  }

  const columns = lines[0].split('\t');
  const rows = lines.slice(1).map((line) => line.split('\t'));
  return {
    ...shapeRows(columns, rows, guarded.maxRows),
    limit_injected: guarded.limitInjected,
  };
}

// ------------------------------------------------------------------ 分发

/** 按数据源类型执行只读查询。 */
export async function queryDatabase(source, sql, options = {}) {
  if (!source) throw new DbGuardError('DB_SOURCE_REQUIRED', '缺少数据源');
  if (source.enabled === false) throw new DbGuardError('DB_SOURCE_DISABLED', '该数据源已停用');
  switch (source.kind) {
    case 'sqlite':
      return querySqlite({ path: source.path || source.base_url, sql, maxRows: options.maxRows });
    case 'mysql':
    case 'dm':
      return queryViaCommand({ source, sql, maxRows: options.maxRows });
    case 'sqlserver':
      // SQL Server 走 Python 驱动（pymssql），不依赖 sqlcmd 客户端
      return querySqlServer({ source, sql, maxRows: options.maxRows });
    default:
      throw new DbGuardError('DB_KIND_UNSUPPORTED', `不支持的数据库类型：${source.kind}`);
  }
}

/**
 * SQL Server：用 Python + pymssql 查（容器里预装了驱动，不依赖 sqlcmd 客户端）。
 * 结果以 JSON 打在最后一行，Node 侧解析。
 */
export async function querySqlServer({ source, sql, maxRows = MAX_ROWS }) {
  const guarded = guardSql(sql, { maxRows, dialect: 'sqlserver' });
  if (!source.host) throw new DbGuardError('DB_HOST_REQUIRED', 'SQL Server 数据源缺少 host');

  const script = [
    'import json, sys',
    'try:',
    '    import pymssql',
    'except ImportError:',
    '    print(json.dumps({"error": "pymssql 未安装，用 server_exec 跑: pip3 install pymssql"})); sys.exit(0)',
    'try:',
    `    conn = pymssql.connect(server=${JSON.stringify(source.host)}, port=${Number(source.port) || 1433},`,
    `                         user=${JSON.stringify(source.user || 'sa')}, password=${JSON.stringify(source.password || '')},`,
    `                         database=${JSON.stringify(source.schema || '')} or None, login_timeout=10, timeout=120)`,
    '    cur = conn.cursor()',
    `    cur.execute(${JSON.stringify(guarded.sql)})`,
    '    cols = [d[0] for d in cur.description] if cur.description else []',
    '    rows = cur.fetchall() if cur.description else []',
    '    out = {"columns": cols, "rows": [[str(v) if v is not None else None for v in r] for r in rows]}',
    '    conn.close()',
    'except Exception as e:',
    '    out = {"error": f"{type(e).__name__}: {e}"}',
    'print(json.dumps(out, ensure_ascii=False))',
  ].join('\n');

  const os = await import('node:os');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const dir = path.join(os.tmpdir(), 'sap-mcp-db');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `sqlserver-${Date.now()}.py`);
  fs.writeFileSync(file, script, 'utf8');

  let stdout;
  try {
    ({ stdout } = await run('python3', [file], {
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 32 * 1024 * 1024,
      windowsHide: true,
    }));
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new DbGuardError('DB_CLIENT_MISSING', '容器里没有 python3，无法查 SQL Server');
    }
    throw new DbGuardError('DB_QUERY_FAILED', `查询失败：${String(error?.stderr || error?.message || '').slice(0, 300)}`);
  } finally {
    fs.rmSync(file, { force: true });
  }

  const line = String(stdout || '').trim().split(/\r?\n/).filter(Boolean).pop();
  if (!line) throw new DbGuardError('DB_QUERY_FAILED', 'SQL Server 没有返回结果');
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    throw new DbGuardError('DB_QUERY_FAILED', `结果解析失败：${line.slice(0, 200)}`);
  }
  if (parsed.error) throw new DbGuardError('DB_QUERY_FAILED', `SQL Server 返回错误：${parsed.error}`);

  return {
    ...shapeRows(parsed.columns || [], parsed.rows || [], guarded.maxRows),
    limit_injected: guarded.limitInjected,
  };
}

export async function listTables(source, options = {}) {
  if (source.kind === 'sqlite') {
    return listSqliteTables({ path: source.path || source.base_url, limit: options.maxRows });
  }
  if (source.kind === 'sqlserver') {
    return querySqlServer({
      source,
      sql: "SELECT TABLE_SCHEMA + '.' + TABLE_NAME AS table_name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
      maxRows: options.maxRows,
    });
  }
  return queryViaCommand({
    source,
    sql: source.kind === 'dm'
      ? "SELECT TABLE_NAME AS table_name FROM USER_TABLES ORDER BY TABLE_NAME"
      : 'SHOW TABLES',
    maxRows: options.maxRows,
  });
}

export async function describeTable(source, table, options = {}) {
  if (source.kind === 'sqlite') {
    return describeSqliteTable({ path: source.path || source.base_url, table, maxRows: options.maxRows });
  }
  const name = String(table ?? '').trim();
  if (!/^[A-Za-z0-9_$.]+$/.test(name)) {
    throw new DbGuardError('DB_TABLE_INVALID', `表名不合法：${name}`);
  }
  if (source.kind === 'sqlserver') {
    return querySqlServer({
      source,
      sql: `SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, IS_NULLABLE AS nullable, CHARACTER_MAXIMUM_LENGTH AS max_length FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '${name.replace(/'/g, "''")}' ORDER BY ORDINAL_POSITION`,
      maxRows: options.maxRows,
    });
  }
  return queryViaCommand({
    source,
    sql: source.kind === 'dm'
      ? `SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, NULLABLE AS nullable FROM USER_TAB_COLUMNS WHERE TABLE_NAME = '${name}' ORDER BY COLUMN_ID`
      : `SHOW COLUMNS FROM \`${name}\``,
    maxRows: options.maxRows,
  });
}

export { MAX_ROWS };
