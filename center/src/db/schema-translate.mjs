// schema 翻译层：schema.sql 是唯一建表来源，这里把它翻译成 PostgreSQL / MySQL 的 DDL。
//
// 为什么要翻译而不是维护三份 schema：
//   三份 DDL 一定会漂移——加一张表、改一个字段，只改一份的情况迟早发生。
//   schema.sql 保持 SQLite 语法（项目的主库），翻译器负责差异：
//     · PRAGMA               → 丢弃（SQLite 专有）
//     · TEXT                 → PG: TEXT / MySQL: MEDIUMTEXT
//     · TEXT 上的 DEFAULT    → MySQL 不允许（8.0 只支持表达式默认值），改为去掉默认值、由应用层给值
//     · DEFAULT 1 / 0        → PG: true / false（INTEGER 布尔在 PG 里要显式转换）
//     · CREATE INDEX ... WHERE ...（部分索引）→ MySQL 不支持，去掉 WHERE（唯一性由应用层兜）
//     · AUTOINCREMENT        → 丢弃（本项目主键全部是应用生成的 TEXT ID，没有自增列）
//
// 刻意不做的事：
//   · 不改表名、列名、约束名。改名会让三库的数据无法互导，也会让历史库对不上。
//   · 不把 TEXT 改成 VARCHAR。VARCHAR 的长度限制会静默截断数据，MEDIUMTEXT 更接近原语义。
//
// 新增方言时：在 translateSchema 里加一个分支，并补上该方言的保留字表。

import { splitSql } from './sql-rewrite.mjs';

/** SQLite 专有的语句，翻译时整条丢弃（不要求出现在开头：前面可能有注释）。 */
const SQLITE_ONLY_STATEMENT = /\b(PRAGMA|ATTACH\s+DATABASE|DETACH\s+DATABASE)\b/i;

/** 部分索引：`CREATE [UNIQUE] INDEX ... WHERE ...`。 */
const PARTIAL_INDEX = /\bCREATE\s+(UNIQUE\s+)?INDEX\b([\s\S]*?)\bWHERE\b[\s\S]*$/i;

/**
 * 把 schema.sql 切成独立语句。
 * 用 splitSql 保证字符串里的分号不会被当成语句边界。
 * @param {string} schema
 * @returns {string[]}
 */
export function splitStatements(schema) {
  const parts = splitSql(schema);
  const statements = [];
  let current = '';
  for (const part of parts) {
    if (!part.code) { current += part.text; continue; }
    const pieces = part.text.split(';');
    for (let i = 0; i < pieces.length; i += 1) {
      current += pieces[i];
      if (i < pieces.length - 1) {
        if (current.trim()) statements.push(current.trim());
        current = '';
      }
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements.filter((one) => !/^--(\s|$)/.test(one) || /\b(CREATE|ALTER|INSERT|DROP)\b/i.test(one));
}

/** 去掉语句里的行注释与块注释（只处理代码段，字符串里的 `--` 不动）。 */
function stripComments(sql) {
  return splitSql(sql)
    .map((part) => (part.code
      ? part.text.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
      : part.text))
    .join('');
}

/**
 * 把 SQLite 的列类型与默认值翻译成目标方言。
 * @param {string} statement 单条 DDL
 * @param {'postgres'|'mysql'} dialect
 * @param {Map<string, Set<string>>} [indexedByTable] 被索引覆盖的列（MySQL 用）
 */
function translateColumnTypes(statement, dialect, indexedByTable = new Map()) {
  let out = statement;

  // 1) AUTOINCREMENT：本项目主键都是应用生成的 TEXT，直接丢弃。
  out = out.replace(/\bAUTOINCREMENT\b/gi, '');

  if (dialect === 'postgres') {
    // 2) 布尔列：SQLite 用 INTEGER 0/1 存布尔，PG 里写成 BOOLEAN 更贴合语义。
    //    只改「语义上是布尔」的列（is_* / has_* / can_* / enabled / self_review / built_in），
    //    数值列（revision / attempt_no / version / prompt_tokens …）保持 INTEGER，
    //    否则 DEFAULT 1 会被误转成 DEFAULT true，插入整数时报类型错误。
    out = out.replace(
      // 注意不能排除逗号：CHECK 约束里常有 `IN (0, 1)`。这里按整行匹配，行尾逗号不算列内容。
      /^(\s*)([A-Za-z_]\w*)\s+INTEGER([^\n]*?)(?=,\s*$|$)/gim,
      (match, indent, name, rest) => {
        if (!isBooleanColumn(name)) return match;
        const cleaned = rest
          .replace(/\s+DEFAULT\s+[01](?!\d)/gi, (d) => (d.trim().endsWith('1') ? ' DEFAULT true' : ' DEFAULT false'))
          .replace(/\s+CHECK\s*\(\s*[A-Za-z_]\w*\s+IN\s*\(\s*0\s*,\s*1\s*\)\s*\)/gi, '');
        return `${indent}${name} BOOLEAN${cleaned}`;
      },
    );
    return out;
  }

  // MySQL：TEXT 不能带 DEFAULT（8.0.13+ 只支持表达式默认值），也不能直接进索引。
  // 逐列处理：TEXT → MEDIUMTEXT（被索引覆盖的列 → VARCHAR(255)），并去掉该列的 DEFAULT 子句。
  const table = /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_]\w*)\s*\(/i.exec(statement)?.[1];
  const indexed = new Set([
    ...collectIndexedColumns(statement),
    ...(table ? (indexedByTable.get(String(table).toLowerCase()) ?? []) : []),
  ]);
  out = out.replace(
    /^(\s*)([A-Za-z_]\w*)(\s+)TEXT(\b[\s\S]*?)(?=,\s*$|$)/gim,
    (match, indent, name, space, rest) => {
      const cleaned = rest.replace(/\s+DEFAULT\s+(?:'[^']*'|\([^)]*\)|\d+)/gi, '');
      // 255 字符 × utf8mb4（4 字节）= 1020 字节，远在 InnoDB 索引上限之内。
      const type = indexed.has(name.toLowerCase()) ? 'VARCHAR(255)' : 'MEDIUMTEXT';
      return `${indent}${name}${space}${type}${cleaned}`;
    },
  );
  return out;
}

/**
 * 收集一条 CREATE TABLE 里被主键 / 唯一约束 / 唯一索引覆盖的列名（小写）。
 * MySQL 要求这些列在 utf8mb4 下不能超过 191 字符，所以它们不能用 MEDIUMTEXT。
 * @param {string} statement
 * @returns {Set<string>}
 */
function collectIndexedColumns(statement) {
  const names = new Set();
  const addList = (list) => {
    for (const piece of String(list).split(',')) {
      const name = piece.trim().replace(/[`"\[\]]/g, '').replace(/\s*\(\s*\d+\s*\)$/, '').toLowerCase();
      if (name) names.add(name);
    }
  };

  // 行内：`col TEXT PRIMARY KEY` / `col TEXT NOT NULL UNIQUE`
  const inline = /\b([A-Za-z_]\w*)\s+TEXT\b[^,;\n]*?\b(PRIMARY\s+KEY|UNIQUE)\b/gi;
  for (const match of statement.matchAll(inline)) names.add(match[1].toLowerCase());

  // 表级：`PRIMARY KEY (a, b)` / `UNIQUE (a)` / `UNIQUE KEY name (a)`
  const tableLevel = /\b(?:PRIMARY\s+KEY|UNIQUE(?:\s+KEY)?(?:\s+[A-Za-z_]\w*)?)\s*\(([^)]*)\)/gi;
  for (const match of statement.matchAll(tableLevel)) addList(match[1]);

  return names;
}

/**
 * 判断列名在语义上是不是布尔。
 * 只按命名约定判断，避免把 revision / attempt_no / version 这类数值列误当布尔。
 * @param {string} name
 * @returns {boolean}
 */
function isBooleanColumn(name) {
  return /^(is_|has_|can_|should_|enabled$|self_review$|built_in$)/i.test(String(name));
}

/**
 * 收集所有被索引覆盖的列（表名 → 列名集合，小写）。
 * 来源包括：表内 PRIMARY KEY / UNIQUE 约束，以及独立的 CREATE INDEX 语句。
 * MySQL 的 InnoDB 对索引列有字节长度上限（DYNAMIC 行格式 3072 字节），
 * TEXT / MEDIUMTEXT 不能直接进索引，必须先转成 VARCHAR。
 * @param {string[]} statements 已按分号切分的语句
 * @returns {Map<string, Set<string>>}
 */
function collectIndexedColumnsByTable(statements) {
  const byTable = new Map();
  const add = (table, columns) => {
    const key = String(table).toLowerCase();
    if (!byTable.has(key)) byTable.set(key, new Set());
    for (const column of columns) byTable.get(key).add(String(column).toLowerCase());
  };

  for (const statement of statements) {
    const text = stripComments(statement);

    // 独立索引：CREATE [UNIQUE] INDEX name ON table (a, b)
    for (const indexMatch of text.matchAll(
      /\bCREATE\s+(?:UNIQUE\s+)?INDEX\b[\s\S]*?\bON\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/gi,
    )) {
      add(indexMatch[1], indexMatch[2].split(',').map((one) => one.trim().split(/\s+/)[0]));
    }

    // 表内约束
    const tableMatch = /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_]\w*)\s*\(/i.exec(text);
    if (!tableMatch) continue;
    const table = tableMatch[1];
    for (const constraint of text.matchAll(
      /\b(?:PRIMARY\s+KEY|UNIQUE(?:\s+KEY)?(?:\s+[A-Za-z_]\w*)?)\s*\(([^)]*)\)/gi,
    )) {
      add(table, constraint[1].split(',').map((one) => one.trim().split(/\s+/)[0]));
    }
    // 行内：col TEXT PRIMARY KEY / col TEXT NOT NULL UNIQUE
    for (const inline of text.matchAll(/\b([A-Za-z_]\w*)\s+TEXT\b[^,;\n]*?\b(PRIMARY\s+KEY|UNIQUE)\b/gi)) {
      add(table, [inline[1]]);
    }
  }

  return byTable;
}

/**
 * 翻译一条 DDL。
 * @param {string} statement
 * @param {'postgres'|'mysql'} dialect
 * @param {Map<string, Set<string>>} [indexedByTable] 被索引覆盖的列（MySQL 用）
 * @returns {string|null} 返回 null 表示该语句在目标方言下无意义（如 PRAGMA）
 */
export function translateStatement(statement, dialect, indexedByTable = new Map()) {
  const raw = stripComments(statement).trim();
  if (!raw) return null;
  // 整条语句里出现 SQLite 专有指令就丢弃。
  // 注意不能只匹配开头：语句可能带着前导注释，或者一条语句里混了 PRAGMA。
  if (SQLITE_ONLY_STATEMENT.test(raw) || /\bPRAGMA\b/i.test(raw)) return null;

  let out = translateColumnTypes(raw, dialect, indexedByTable);

  if (dialect === 'mysql') {
    // 部分索引（CREATE ... INDEX ... WHERE ...）在 MySQL 里不存在：
    // 去掉 WHERE，只保留普通索引。唯一性约束若依赖 WHERE，由应用层保证（见 store.mjs 的说明）。
    out = out.replace(PARTIAL_INDEX, (match, unique, head) => (
      `CREATE ${unique ? 'UNIQUE ' : ''}INDEX${head.trimEnd()}`
    ));
    // MySQL 不支持 CREATE INDEX IF NOT EXISTS（8.0 也没有），
    // 幂等由方言的 defineIndex() 负责：先查 information_schema 再建。
    out = out.replace(/\bCREATE\s+(UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\s+/gi, (match, unique) => (
      `CREATE ${unique ? 'UNIQUE ' : ''}INDEX `
    ));
  }

  return out;
}

/**
 * 把整份 schema.sql 翻译成目标方言的 DDL。
 * @param {string} schema schema.sql 的内容
 * @param {string} dialect sqlite / postgres / postgresql / mysql
 * @returns {{sql: string, statements: string[], skipped: number}}
 */
export function translateSchema(schema, dialect) {
  const target = String(dialect || 'sqlite').toLowerCase() === 'postgresql'
    ? 'postgres'
    : String(dialect || 'sqlite').toLowerCase();

  if (target === 'sqlite') {
    const statements = splitStatements(schema);
    return { sql: String(schema ?? ''), statements, skipped: 0 };
  }

  const raw = splitStatements(schema);
  // MySQL 需要提前知道哪些列被索引覆盖（TEXT 不能直接进索引）。
  const indexedByTable = target === 'mysql' ? collectIndexedColumnsByTable(raw) : new Map();

  const statements = [];
  let skipped = 0;
  for (const statement of raw) {
    const translated = translateStatement(statement, target, indexedByTable);
    if (translated === null) { skipped += 1; continue; }
    statements.push(translated);
  }
  return { sql: `${statements.join(';\n')};\n`, statements, skipped };
}

/** 翻译后需要执行的语句列表（便于方言层逐条执行、逐条报错）。 */
export function schemaStatements(schema, dialect) {
  return translateSchema(schema, dialect).statements;
}

/**
 * 检查 schema.sql 里是否用了目标方言的保留字当标识符。
 * 命中说明建表会失败，必须在 schema.sql 里改名（不要靠引号绕，三库引号规则不同）。
 * @param {string} schema
 * @param {string} dialect
 * @returns {Array<{token: string, line: number, text: string}>}
 */
export function findReservedWords(schema, dialect) {
  const reserved = dialect === 'mysql' ? MYSQL_RESERVED : POSTGRES_RESERVED;
  if (!reserved.size) return [];
  const hits = [];
  const lines = String(schema ?? '').split('\n');
  lines.forEach((line, index) => {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s+(TEXT|INTEGER|REAL|BLOB|NUMERIC|BOOLEAN|JSON)\b/i.exec(line);
    if (!match) return;
    const token = match[1].toLowerCase();
    if (reserved.has(token)) hits.push({ token, line: index + 1, text: line.trim() });
  });
  return hits;
}

/** MySQL 保留字（只列本项目 schema 可能撞上的常用词，命中即在启动自检里报出来）。 */
const MYSQL_RESERVED = new Set([
  'key', 'rank', 'groups', 'system', 'condition', 'read', 'write', 'lines', 'usage',
  'leading', 'trailing', 'both', 'interval', 'match', 'release', 'schema', 'spatial',
  'sql', 'current_date', 'current_time', 'current_timestamp', 'database', 'databases',
  'desc', 'order', 'group', 'index', 'table', 'primary', 'references', 'check',
  'default', 'unique', 'constraint', 'foreign', 'localtime', 'localtimestamp',
]);

/** PostgreSQL 保留字（同上，只列可能撞上的）。 */
const POSTGRES_RESERVED = new Set([
  'user', 'order', 'group', 'table', 'index', 'primary', 'references', 'check',
  'default', 'unique', 'constraint', 'foreign', 'current_date', 'current_time',
  'current_timestamp', 'localtime', 'localtimestamp', 'session_user', 'system_user',
  'all', 'and', 'any', 'array', 'as', 'asc', 'both', 'case', 'cast', 'check',
  'collate', 'column', 'constraint', 'create', 'current_role', 'desc', 'do',
  'else', 'end', 'except', 'false', 'fetch', 'for', 'foreign', 'from', 'grant',
  'in', 'intersect', 'into', 'lateral', 'leading', 'limit', 'not', 'null', 'offset',
  'on', 'only', 'or', 'placement', 'primary', 'references', 'returning', 'select',
  'some', 'symmetric', 'table', 'then', 'to', 'trailing', 'true', 'union', 'unique',
  'user', 'using', 'variadic', 'when', 'where', 'window', 'with',
]);
