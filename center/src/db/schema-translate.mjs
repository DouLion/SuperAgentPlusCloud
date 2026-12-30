// schema 翻译层：schema.sql 是唯一建表来源，这里把它翻译成 PostgreSQL 的 DDL。
//
// 为什么翻译而不是维护两份 schema：
//   两份 DDL 一定会漂移——加一张表、改一个字段，只改一份的情况迟早发生。
//   schema.sql 保持 SQLite 语法（业务侧唯一书写的方言），翻译器负责差异：
//     · PRAGMA               → 丢弃（SQLite 专有）
//     · TEXT                 → TEXT（PG 原生）
//     · DEFAULT 1 / 0        → true / false（INTEGER 布尔在 PG 里要显式转换）
//     · AUTOINCREMENT        → 丢弃（本项目主键全部是应用生成的 TEXT ID，没有自增列）
//
// 刻意不做的事：
//   · 不改表名、列名、约束名。改名会让数据无法互导，也会让历史库对不上。
//   · 不把 TEXT 改成 VARCHAR。VARCHAR 的长度限制会静默截断数据。
//
// 部署只跑 PostgreSQL（见 decision dmem_450ce83c）；SQLite 仍是「源语法」与本地/测试载体。
// MySQL 方言已下线，相关分支一并删除。

import { splitSql } from './sql-rewrite.mjs';

/** SQLite 专有的语句，翻译时整条丢弃（不要求出现在开头：前面可能有注释）。 */
const SQLITE_ONLY_STATEMENT = /\b(PRAGMA|ATTACH\s+DATABASE|DETACH\s+DATABASE)\b/i;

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
 * 把 SQLite 的列类型与默认值翻译成 PostgreSQL。
 * @param {string} statement 单条 DDL
 */
function translateColumnTypes(statement) {
  let out = statement;

  // 1) AUTOINCREMENT：本项目主键都是应用生成的 TEXT，直接丢弃。
  out = out.replace(/\bAUTOINCREMENT\b/gi, '');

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
 * 翻译一条 DDL。
 * @param {string} statement
 * @param {string} [dialect] 目标方言（只支持 postgres，保留参数兼容旧调用）
 * @returns {string|null} 返回 null 表示该语句在目标方言下无意义（如 PRAGMA）
 */
export function translateStatement(statement, dialect = 'postgres') {
  const raw = stripComments(statement).trim();
  if (!raw) return null;
  const target = String(dialect || 'postgres').toLowerCase();
  // SQLite 是源方言：原样返回，不翻译（本地库与测试仍用它）。
  if (target === 'sqlite') return raw;
  // 整条语句里出现 SQLite 专有指令就丢弃。
  // 注意不能只匹配开头：语句可能带着前导注释，或者一条语句里混了 PRAGMA。
  if (SQLITE_ONLY_STATEMENT.test(raw) || /\bPRAGMA\b/i.test(raw)) return null;

  if (target !== 'postgres' && target !== 'postgresql') {
    throw new Error(`schema 翻译只支持 postgres，收到：${dialect}`);
  }

  return translateColumnTypes(raw);
}

/**
 * 把整份 schema.sql 翻译成 PostgreSQL 的 DDL。
 * @param {string} schema schema.sql 的内容
 * @param {string} [dialect] 目标方言（只支持 postgres）
 * @returns {{sql: string, statements: string[], skipped: number}}
 */
export function translateSchema(schema, dialect = 'postgres') {
  const target = String(dialect || 'postgres').toLowerCase();
  if (target === 'sqlite') {
    const statements = splitStatements(schema);
    return { sql: String(schema ?? ''), statements, skipped: 0 };
  }

  const raw = splitStatements(schema);

  const statements = [];
  let skipped = 0;
  for (const statement of raw) {
    const translated = translateStatement(statement, dialect);
    if (translated === null) { skipped += 1; continue; }
    statements.push(translated);
  }
  return { sql: `${statements.join(';\n')};\n`, statements, skipped };
}

/** 翻译后需要执行的语句列表（便于方言层逐条执行、逐条报错）。 */
export function schemaStatements(schema, dialect = 'postgres') {
  return translateSchema(schema, dialect).statements;
}

/**
 * 检查 schema.sql 里是否用了 PostgreSQL 保留字当标识符。
 * 命中说明建表会失败，必须在 schema.sql 里改名（不要靠引号绕）。
 * @param {string} schema
 * @param {string} [dialect]
 * @returns {Array<{token: string, line: number, text: string}>}
 */
export function findReservedWords(schema, dialect = 'postgres') {
  const reserved = POSTGRES_RESERVED;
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

/** PostgreSQL 保留字（只列本项目 schema 可能撞上的）。 */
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
