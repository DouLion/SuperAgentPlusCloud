// SQL 重写层：把项目里统一的 SQLite 风格 SQL 改写成 PostgreSQL / MySQL 可执行的形态。
//
// 为什么要有这一层：
//   center/src/db/*.mjs 里的 SQL 全部按 SQLite 习惯书写（`?` 占位符、`ON CONFLICT`、
//   `INSERT OR IGNORE`、`GROUP_CONCAT`、`instr`、`datetime(x,'+N hours')` …）。
//   如果每个数据访问函数都写三份 SQL，业务代码会被方言细节淹没，加一种库就要改一遍。
//   所以约定：**业务侧只写一种 SQL（SQLite 风格）**，差异全部在这一层收口。
//
// 设计约束：
//   1. 纯函数，不做 I/O，不依赖方言实例 —— 可单测、可复用。
//   2. 只改「代码段」，不改字符串字面量与已加引号的标识符（`'...'` / `"..."` / `` `...` ``）。
//      这是全部安全性的来源：`LIKE '%?%'` 里的问号、`DEFAULT '[]'` 里的方括号都不会被误改。
//   3. 改写失败不抛异常，而是原样返回并在需要时由调用方记录 warning：
//      数据库侧报错比我们猜错更安全。
//
// 新增方言时：在这里加一组 rewriteXxx()，不要改业务 SQL。

/** 需要重写的方言（SQLite 是源方言，不需要重写）。 */
export const REWRITTEN_DIALECTS = ['postgres', 'postgresql', 'mysql'];

/**
 * 把 SQL 切成「代码段」与「字面量段」交替的数组。
 * 字面量段包括：'...'、"..."、`...`、-- 行注释、/* 块注释 *\/。
 * 返回 [{ code: true, text }, { code: false, text }, ...]，保证拼接后等于原 SQL。
 * @param {string} sql
 * @returns {Array<{code: boolean, text: string}>}
 */
export function splitSql(sql) {
  const text = String(sql ?? '');
  const parts = [];
  let buffer = '';
  let mode = 'code'; // code | single | double | backtick | line | block

  const flush = (next) => {
    if (buffer) parts.push({ code: mode === 'code', text: buffer });
    buffer = '';
    mode = next;
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (mode === 'code') {
      if (ch === "'") { flush('single'); buffer = ch; continue; }
      if (ch === '"') { flush('double'); buffer = ch; continue; }
      if (ch === '`') { flush('backtick'); buffer = ch; continue; }
      if (ch === '-' && next === '-') { flush('line'); buffer = ch + next; i += 1; continue; }
      if (ch === '/' && next === '*') { flush('block'); buffer = ch + next; i += 1; continue; }
      buffer += ch;
      continue;
    }

    buffer += ch;

    if (mode === 'single') {
      if (ch === "'" && next === "'") { buffer += next; i += 1; continue; }
      if (ch === "'") flush('code');
      continue;
    }
    if (mode === 'double') {
      if (ch === '"' && next === '"') { buffer += next; i += 1; continue; }
      if (ch === '"') flush('code');
      continue;
    }
    if (mode === 'backtick') {
      if (ch === '`' && next === '`') { buffer += next; i += 1; continue; }
      if (ch === '`') flush('code');
      continue;
    }
    if (mode === 'line') {
      if (ch === '\n') flush('code');
      continue;
    }
    if (mode === 'block') {
      if (ch === '*' && next === '/') { buffer += next; i += 1; flush('code'); }
    }
  }

  flush('code');
  return parts;
}

/** 只对代码段执行替换；fn(text) 必须返回替换后的文本。 */
function mapCode(sql, fn) {
  return splitSql(sql)
    .map((part) => (part.code ? { ...part, text: fn(part.text) } : part))
    .map((part) => part.text)
    .join('');
}

/**
 * 把 `?` 占位符改成 PostgreSQL 的 `$1..$n`。
 * 只改代码段；`?` 在字符串里（如 LIKE '%?%'）不参与编号，与参数顺序一致。
 */
function numberPlaceholders(sql) {
  let index = 0;
  return mapCode(sql, (code) => code.replace(/\?/g, () => {
    index += 1;
    return `$${index}`;
  }));
}

/**
 * 改写 UPSERT 子句。三个库的写法不同：
 *   SQLite / PostgreSQL : ON CONFLICT (cols) DO UPDATE SET x = excluded.x
 *   MySQL               : ON DUPLICATE KEY UPDATE x = VALUES(x)
 * PostgreSQL 认 `excluded.`（大小写不敏感），所以只统一大小写；MySQL 需要整体换写法。
 * @param {string} code
 * @param {'postgres'|'mysql'} dialect
 */
function rewriteConflictClause(code, dialect) {
  if (dialect === 'postgres') {
    // 只把 excluded 统一成 EXCLUDED；ON CONFLICT 语法原样保留。
    return code.replace(/\bexcluded\s*\./gi, 'EXCLUDED.');
  }
  return code
    // 1) 带冲突列的 DO UPDATE：excluded.col → VALUES(col)
    .replace(
      /\bON\s+CONFLICT\s*\(([^)]*)\)\s*DO\s+UPDATE\s+SET\s+([\s\S]*?)(?=\)|\bRETURNING\b|$)/gi,
      (match, target, assignments) => {
        const body = assignments.replace(/\bexcluded\s*\.\s*([A-Za-z_]\w*)/gi, 'VALUES($1)').trim();
        return `ON DUPLICATE KEY UPDATE ${body}`;
      },
    )
    // 2) DO NOTHING：MySQL 没有这个子句，靠 INSERT IGNORE 表达（见 rewriteSql 末尾）。
    .replace(/\bON\s+CONFLICT\s*(?:\([^)]*\))?\s*DO\s+NOTHING\b/gi, '');
}

/**
 * 改写 SQLite 专有的表达式函数。
 * @param {string} code 代码段
 * @param {'postgres'|'mysql'} dialect
 */
function rewriteFunctions(code, dialect) {
  let out = code;

  // GROUP_CONCAT(DISTINCT x) → PostgreSQL: string_agg(DISTINCT x, ',')；MySQL 原生支持。
  if (dialect === 'postgres') {
    out = out.replace(/\bGROUP_CONCAT\s*\(\s*(DISTINCT\s+)?([\s\S]*?)\s*\)/gi, (match, distinct, expr) => {
      const body = String(expr).replace(/\bSEPARATOR\s+'[^']*'/gi, '').trim();
      return `string_agg(${distinct ? 'DISTINCT ' : ''}${body}, ',')`;
    });
    // instr(haystack, needle) → strpos(haystack, needle)
    out = out.replace(/\binstr\s*\(/gi, 'strpos(');
    // substr(a,b,c) → SUBSTRING(a,b,c)（PostgreSQL 两者都认，统一成标准名）
    out = out.replace(/\bsubstr\s*\(/gi, 'SUBSTRING(');
    // SQLite 的 || 是字符串连接，PostgreSQL 同样支持，不需要改。
    // length(x) 在 PostgreSQL 里就是字符长度，与 SQLite 一致。
  } else if (dialect === 'mysql') {
    // instr / substr / GROUP_CONCAT 都是 MySQL 原生函数，保持不动。
    // length(x) 在 MySQL 里是字节长度，SQLite 是字符长度：统一成 CHAR_LENGTH。
    out = out.replace(/\blength\s*\(([^()]*)\)/gi, 'CHAR_LENGTH($1)');
  }

  return out;
}

/**
 * 改写 `datetime(col, '+N hours')` 这类 SQLite 日期算术。
 *
 * 要认三种第二个参数：
 *   datetime(col, '+48 hours')               —— 字面量常量
 *   datetime(col, '+' || (48) || ' hours')   —— 代码里拼接出来的常量
 *   datetime(col, '+' || (col) || ' hours')  —— 列/表达式（SLA 小时数来自项目配置）
 * 第一种和第二种能算出具体小时数，直接内联成 interval；
 * 第三种算不出来，改写成「按列值动态加小时」的形式。
 * @param {string} code
 * @param {'postgres'|'mysql'} dialect
 */
function rewriteDateTimeArithmetic(code, dialect) {
  const text = String(code ?? '');
  const out = [];
  let cursor = 0;
  const pattern = /\bdatetime\s*\(/gi;

  /** 从 open 位置（左括号）开始，按逗号切出两个顶层参数。 */
  const splitArgs = (open) => {
    let depth = 0;
    let close = -1;
    let comma = -1;
    for (let i = open; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === "'" || ch === '"' || ch === '`') {
        const quote = ch;
        i += 1;
        while (i < text.length) {
          if (text[i] === quote) {
            if (text[i + 1] === quote) { i += 1; continue; }
            break;
          }
          i += 1;
        }
        continue;
      }
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) { close = i; break; }
      } else if (ch === ',' && depth === 1 && comma < 0) {
        comma = i;
      }
    }
    if (close < 0 || comma < 0) return null;
    return { comma, close, first: text.slice(open + 1, comma), second: text.slice(comma + 1, close) };
  };

  for (;;) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(text);
    if (!match) break;
    const open = match.index + match[0].length - 1;
    const args = splitArgs(open);
    if (!args) break;
    out.push(text.slice(cursor, match.index));

    const base = args.first.trim();
    const second = args.second.trim();

    // 第二种：'+' || (N) || ' hours' —— 常量，直接内联。
    const concatenated = /^'\s*([+-])\s*'\s*\|\|\s*\(([^)]*)\)\s*\|\|\s*'\s*hours?\s*'$/i.exec(second);
    // 第一种：'+48 hours'
    const literalHours = /^'\s*([+-]?)\s*(\d+)\s+hours?\s*'$/i.exec(second);

    let sign = '+';
    let hours = null;
    if (concatenated) {
      sign = concatenated[1] || '+';
      const inner = concatenated[2].trim();
      // 括号里是纯数字才算常量；否则是列/表达式，必须动态计算。
      if (/^\d+$/.test(inner)) hours = inner;
    } else if (literalHours) {
      sign = literalHours[1] || '+';
      hours = literalHours[2];
    }

    if (dialect === 'postgres') {
      // 本项目所有时间列都是 TEXT 存 ISO 字符串（SQLite 惯例），
      // PostgreSQL 里 text + interval 不成立，必须显式转成 timestamptz。
      // 占位符同理：参数类型推断不出来，也要转。
      const baseExpr = `CAST(${base} AS timestamptz)`;
      if (hours !== null) {
        const value = sign === '-' ? `-${hours}` : hours;
        out.push(`${baseExpr} + interval '${value} hours'`);
      } else {
        // 动态小时数：second 形如 '+' || (col) || ' hours'，取出 col。
        const inner = concatenated ? concatenated[2].trim() : '0';
        const direction = sign === '-' ? -1 : 1;
        out.push(`${baseExpr} + make_interval(hours => (${direction} * (${inner})::int))`);
      }
    } else {
      // MySQL 的 DATE_ADD 对字符串日期也能隐式转换，但显式 cast 更稳（避免依赖 sql_mode）。
      const baseExpr = `CAST(${base} AS DATETIME)`;
      if (hours !== null) {
        const value = sign === '-' ? `-${hours}` : hours;
        out.push(`DATE_ADD(${baseExpr}, INTERVAL ${value} HOUR)`);
      } else {
        const inner = concatenated ? concatenated[2].trim() : '0';
        const direction = sign === '-' ? -1 : 1;
        out.push(`DATE_ADD(${baseExpr}, INTERVAL (${direction} * (${inner})) HOUR)`);
      }
    }
    cursor = args.close + 1;
  }

  return out.join('') + text.slice(cursor);
}

/**
 * 改写 SQLite 的 `julianday(a) - julianday(b)` 差值（单位：天）。
 * 项目里用它算「秒」：`(julianday(x) - julianday(y)) * 86400.0`。
 *   PostgreSQL : EXTRACT(EPOCH FROM (x - y))            —— 直接是秒
 *   MySQL      : TIMESTAMPDIFF(SECOND, y, x)            —— 直接是秒
 * 为了不改业务 SQL 的形状，这里把 `* 86400.0` 一起吃掉，输出「秒」表达式。
 * @param {string} code
 * @param {'postgres'|'mysql'} dialect
 */
function rewriteJulianDay(code, dialect) {
  // (julianday(A) - julianday(B)) * 86400.0
  // 参数可能是 ?（SQLite 风格，重写后才变成 $n / 保持 ?），
  // 两边都可能是占位符，所以允许 `?` 与 `$n` 两种形态。
  const pattern = /\(\s*julianday\s*\(\s*([^()]*?)\s*\)\s*-\s*julianday\s*\(\s*([^()]*?)\s*\)\s*\)\s*\*\s*86400(?:\.0+)?/gi;
  const asTimestamp = (expr, cast) => {
    const value = String(expr).trim();
    // 时间列在本项目里是 TEXT 存 ISO 字符串，减法前必须转成真正的时间类型；
    // 占位符同理（参数类型推断不出来）。
    return `CAST(${value} AS ${cast})`;
  };
  if (dialect === 'postgres') {
    return code.replace(pattern, (match, left, right) => (
      `EXTRACT(EPOCH FROM (${asTimestamp(left, 'timestamptz')} - ${asTimestamp(right, 'timestamptz')}))`
    ));
  }
  return code.replace(pattern, (match, left, right) => (
    `TIMESTAMPDIFF(SECOND, ${asTimestamp(right, 'DATETIME')}, ${asTimestamp(left, 'DATETIME')})`
  ));
}

/**
 * 把「标量取大值」的 MAX(a, b) 换成 GREATEST(a, b)。
 * SQLite 的 MAX 带多个参数时是标量函数；PostgreSQL / MySQL 里 MAX 只有聚合语义，
 * 多参数会报 function max(integer, integer) does not exist。
 * 只替换「多参数」形态：MAX(x) 是聚合，不能动。
 * 参数里可能有嵌套括号（如 CAST(...)），所以要按括号配对找结尾。
 * @param {string} code
 * @returns {string}
 */
function rewriteScalarMax(code) {
  const text = String(code ?? '');
  let out = '';
  let cursor = 0;
  const pattern = /\bMAX\s*\(/gi;

  for (;;) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(text);
    if (!match) break;

    // 从 MAX( 的左括号开始配对找右括号。
    const open = match.index + match[0].length - 1;
    let depth = 0;
    let close = -1;
    for (let i = open; i < text.length; i += 1) {
      if (text[i] === '(') depth += 1;
      else if (text[i] === ')') {
        depth -= 1;
        if (depth === 0) { close = i; break; }
      }
    }
    if (close < 0) break;

    const body = text.slice(open + 1, close);
    if (body.includes(',')) {
      out += `${text.slice(cursor, match.index)}GREATEST(${rewriteScalarMax(body)})`;
    } else {
      out += text.slice(cursor, close + 1);
    }
    cursor = close + 1;
  }

  return out + text.slice(cursor);
}

/**
 * 给没有别名的派生表补别名。
 * MySQL 要求 `FROM (SELECT ...) [AS] alias`，SQLite / PostgreSQL 允许省略；
 * 项目里 `FROM (${timed})` 这类写法在 MySQL 上会报
 * 「Every derived table must have its own alias」。
 * 只处理 FROM / JOIN 后面直接跟括号的形态，已有别名的不动。
 * @param {string} code
 * @returns {string}
 */
function addDerivedTableAliases(code) {
  const text = String(code ?? '');
  const keyword = /\b(FROM|JOIN)\s*\(/gi;
  const out = [];
  let cursor = 0;
  let counter = 0;

  for (;;) {
    keyword.lastIndex = cursor;
    const match = keyword.exec(text);
    if (!match) break;

    const open = match.index + match[0].length - 1;
    let depth = 0;
    let close = -1;
    for (let i = open; i < text.length; i += 1) {
      if (text[i] === '(') depth += 1;
      else if (text[i] === ')') {
        depth -= 1;
        if (depth === 0) { close = i; break; }
      }
    }
    if (close < 0) break;

    // 右括号后面紧跟 AS / 标识符，说明已有别名；
    // 紧跟 WHERE / GROUP / ORDER / 逗号 / 右括号 / 分号等，说明没有别名。
    const rest = text.slice(close + 1, close + 60);
    const nextToken = /^\s*([A-Za-z_][\w]*)/.exec(rest)?.[1]?.toUpperCase() ?? null;
    const CLAUSE_KEYWORDS = new Set([
      'WHERE', 'GROUP', 'ORDER', 'LIMIT', 'HAVING', 'UNION', 'ON', 'USING',
      'INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'JOIN', 'SET', 'VALUES',
      'RETURNING', 'WINDOW', 'OFFSET', 'FETCH', 'EXCEPT', 'INTERSECT',
    ]);
    const hasAlias = nextToken !== null && !CLAUSE_KEYWORDS.has(nextToken);
    out.push(text.slice(cursor, close + 1));
    if (!hasAlias) {
      counter += 1;
      out.push(` AS derived_table_${counter}`);
    }
    cursor = close + 1;
  }

  return out.join('') + text.slice(cursor);
}

/**
 * PostgreSQL 没有 `INSERT OR IGNORE`，改写成 `INSERT ... ON CONFLICT DO NOTHING`。
 * 只处理原本带 OR IGNORE 的语句：普通 INSERT 不能加，否则会改变语义。
 * 必须在切分代码段之前做，否则语句尾部不一定还在同一段里。
 * @param {string} sql
 * @returns {string}
 */
function rewriteInsertOrIgnore(sql) {
  const text = String(sql ?? '');
  if (!/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(text)) return text;
  const withoutOrIgnore = text.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO');
  if (/\bON\s+CONFLICT\b/i.test(withoutOrIgnore)) return withoutOrIgnore;
  return `${withoutOrIgnore.replace(/;\s*$/, '')} ON CONFLICT DO NOTHING`;
}

/**
 * 重写一条 SQL 到目标方言。
 * @param {string} sql SQLite 风格的 SQL
 * @param {string} dialect 目标方言：postgres / postgresql / mysql
 * @returns {string} 目标方言的 SQL
 */
export function rewriteSql(sql, dialect) {
  const target = String(dialect || '').toLowerCase();
  if (!REWRITTEN_DIALECTS.includes(target)) return String(sql ?? '');
  const normalized = target === 'postgresql' ? 'postgres' : target;

  // 第一步：整条 SQL 级别。
  //   · datetime(col, '...hours...') 的第二个参数是字符串字面量，必然被 splitSql 切开；
  //   · INSERT OR IGNORE 需要在语句末尾补 ON CONFLICT DO NOTHING，而语句中间有 `?`，
  //     切分后「语句尾部」不一定还在同一段代码里，所以也要在切分前处理。
  let out = rewriteDateTimeArithmetic(String(sql ?? ''), normalized);
  out = rewriteJulianDay(out, normalized);
  if (normalized === 'postgres') out = rewriteInsertOrIgnore(out);

  // 第二步：代码段级别。字符串字面量与已加引号的标识符原样保留。
  const steps = [
    (text) => rewriteConflictClause(text, normalized),
    (text) => rewriteFunctions(text, normalized),
    (text) => rewriteScalarMax(text),
  ];

  for (const step of steps) out = mapCode(out, step);

  // MySQL 的 INSERT OR IGNORE → INSERT IGNORE（先做，避免被后面的占位符规则影响）。
  if (normalized === 'mysql') {
    out = mapCode(out, (code) => code.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT IGNORE INTO'));
    // MySQL 没有 AS INTEGER 这种类型名（SQLite 专有），整数转换用 SIGNED。
    out = mapCode(out, (code) => code.replace(/\bAS\s+INTEGER\b/gi, 'AS SIGNED'));
    // MySQL 要求派生表有别名（SQLite / PostgreSQL 允许省略）。
    out = addDerivedTableAliases(out);
  }

  // 占位符最后处理：前面的替换可能引入新的 `?`，但那些都在字符串外。
  if (normalized === 'postgres') out = numberPlaceholders(out);

  // PostgreSQL 没有 last_insert_rowid()，用 LASTVAL()（同一会话最近一次 nextval）。
  if (normalized === 'postgres') {
    out = mapCode(out, (code) => code.replace(/\blast_insert_rowid\s*\(\s*\)/gi, 'LASTVAL()'));
  }

  return out;
}

/**
 * 判断一条 SQL 是否包含本层尚未覆盖的 SQLite 专有写法。
 * 用于启动自检与测试：命中说明该语句在 PG/MySQL 上可能跑不通，需要补规则。
 * @param {string} sql
 * @returns {string[]} 命中的可疑写法
 */
export function findUnrewritten(sql) {
  const text = String(sql ?? '');
  const code = splitSql(text).filter((part) => part.code).map((part) => part.text).join('\n');
  const suspects = [];
  const checks = [
    [/\bINSERT\s+OR\s+(?!IGNORE\b)\w+/gi, 'INSERT OR <非 IGNORE>'],
    [/\bREPLACE\s+INTO\b/gi, 'REPLACE INTO'],
    [/\bAUTOINCREMENT\b/gi, 'AUTOINCREMENT'],
    [/\bPRAGMA\b/gi, 'PRAGMA'],
    [/\bsqlite_master\b/gi, 'sqlite_master'],
    [/\bstrftime\s*\(/gi, 'strftime'],
    [/\bdate\s*\(\s*['"]now['"]/gi, 'date(\'now\')'],
    [/\blast_insert_rowid\s*\(/gi, 'last_insert_rowid'],
    [/\bRANDOM\s*\(\s*\)/gi, 'RANDOM()'],
    [/\bGLOB\b/gi, 'GLOB'],
    [/\bIS\s+NOT\s+DISTINCT\s+FROM\b/gi, 'IS NOT DISTINCT FROM'],
  ];
  for (const [pattern, label] of checks) {
    if (pattern.test(code)) suspects.push(label);
  }
  return suspects;
}
