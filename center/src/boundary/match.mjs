// 模块边界：把 glob 与改动文件比对，判断这次提交有没有越过任务声明的范围。
// 只做判定与列名单，不阻断流程。

/** 把 glob 转成正则：`**` 跨目录，`*` 段内，`?` 单个字符。 */
function globToRegExp(pattern) {
  const source = String(pattern ?? '').trim();
  let out = '^';
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '*') {
      const next = source[index + 1];
      if (next === '*') {
        // `**/` 允许零层或多层目录。
        const after = source[index + 2];
        if (after === '/') {
          out += '(?:.*/)?';
          index += 2;
        } else {
          out += '.*';
          index += 1;
        }
        continue;
      }
      out += '[^/]*';
      continue;
    }
    if (char === '?') {
      out += '[^/]';
      continue;
    }
    out += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  out += '$';
  return new RegExp(out);
}

/** 单个路径是否匹配某个 glob。 */
export function matchGlob(pattern, filePath) {
  const normalized = String(filePath ?? '').trim().replace(/\\/g, '/');
  return globToRegExp(pattern).test(normalized);
}

/** 路径是否安全：非空、非绝对、不含 `..`。 */
export function isSafePath(value) {
  if (typeof value !== 'string') return false;
  const text = value.trim();
  if (!text) return false;
  if (text.includes('..')) return false;
  if (text.startsWith('/') || text.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(text)) return false;
  return true;
}

/** 归一化路径列表：去空白、去重，保持输入顺序。 */
export function normalizePaths(value) {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const path = item.trim().replace(/\\/g, '/');
    if (!path || seen.has(path)) continue;
    seen.add(path);
    out.push(path);
  }
  return out;
}

/**
 * 判定一次改动是否在边界内。
 * @param {{allowed?: string[], changed?: string[]}} input
 * @returns {{status: 'ok'|'outside'|'undeclared', allowed: string[], changed: string[], outside: string[]}}
 */
export function checkBoundary(input = {}) {
  const allowed = normalizePaths(input.allowed);
  const changed = normalizePaths(input.changed);
  if (allowed.length === 0) {
    return { status: 'undeclared', allowed, changed, outside: [] };
  }
  const outside = changed.filter((file) => !allowed.some((pattern) => matchGlob(pattern, file)));
  return {
    status: outside.length === 0 ? 'ok' : 'outside',
    allowed,
    changed,
    outside,
  };
}
