// 设计 token 提取与一致性检查（纯函数、零依赖、不联网）。
//
// 背景：web/AGENTS.md + web/src/styles.css 是规则源，但页面是否「用令牌」无法靠肉眼保证。
// 这里把 HTML / CSS 里出现的颜色、字号、间距、圆角、阴影提取出来，与基准
// （styles.css 的 --sap-* / --paper-* / --ink-* 等令牌）比对，给出可量化指标：
//   · offSystemColors：不在系统色板里的颜色（带出现次数）
//   · offScaleSpacing：不在间距尺度里的硬编码间距
//   · score：0–100，按「在系统内的引用次数 / 全部字面量引用次数」计算
//
// 解析是尽力而为的正则：不引 puppeteer/playwright，不执行 CSS，不处理层叠与优先级。

/* ── 基础工具 ───────────────────────────────────────────────────────── */

/** 去掉 HTML 注释与 CSS 注释（注释里的示例色值不算数）。 */
export function stripComments(source) {
  return String(source ?? '')
    .replace(/<\!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

// 基本色名 → hex：页面写 `white` 与设计系统里的 `#ffffff` 视为同一个颜色。
const BASIC_NAMED_COLORS = {
  black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff',
  maroon: '#800000', red: '#ff0000', purple: '#800080', fuchsia: '#ff00ff', magenta: '#ff00ff',
  green: '#008000', lime: '#00ff00', olive: '#808000', yellow: '#ffff00', navy: '#000080',
  blue: '#0000ff', teal: '#008080', aqua: '#00ffff', cyan: '#00ffff', orange: '#ffa500',
};

/**
 * 颜色归一化（只用于比较；提取结果保留页面上的原始写法）：
 * `#FFF` → `#ffffff`，`#RGBA` → `#rrggbbaa`，`rgba(46,42,36,.06)` → `rgba(46, 42, 36, 0.06)`，
 * `white` → `#ffffff`。
 */
export function normalizeColor(value) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!raw) return '';
  if (BASIC_NAMED_COLORS[raw]) return BASIC_NAMED_COLORS[raw];
  if (raw.startsWith('#')) {
    const hex = raw.slice(1);
    if (hex.length === 3 || hex.length === 4) return `#${[...hex].map((c) => c + c).join('')}`;
    return raw;
  }
  const fn = raw.match(/^(rgba?|hsla?)\((.*)\)$/);
  if (!fn) return raw;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length !== 3 && parts.length !== 4) return raw;
  const name = fn[1].startsWith('hsl') ? (parts.length === 4 ? 'hsla' : 'hsl') : (parts.length === 4 ? 'rgba' : 'rgb');
  const nums = parts.map((part) => (Number.isFinite(Number(part)) ? String(Number(part)) : part));
  return `${name}(${nums.join(', ')})`;
}

const LENGTH_RE = /^(-?)(\d+\.?\d*|\.\d+)([a-z%]*)$/;

/**
 * 长度归一化：`.5rem` → `0.5rem`，`0` → `0px`；
 * `var(...)` / `calc(...)` / `auto` 等非字面量返回 null（它们本来就是「用令牌」）。
 */
export function normalizeLength(value) {
  const match = String(value ?? '').trim().toLowerCase().match(LENGTH_RE);
  if (!match) return null;
  const num = Number(match[1] + match[2]);
  if (num === 0) return '0px';
  return `${num}${match[3]}`;
}

function splitValue(value) {
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ').split(' ').filter(Boolean);
}

function tally(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
}

/* ── 提取 ───────────────────────────────────────────────────────────── */

const HEX_COLOR_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g;
const FUNC_COLOR_RE = /\b(?:rgba?|hsla?)\([^)]*\)/gi;
// 只在颜色类属性值里扫英文色名（white / red …），避免正文里的单词被算成颜色；
// transparent / currentcolor 不算色值，不在此列。
const NAMED_COLOR_RE = /\b(?:black|white|red|green|blue|yellow|orange|purple|pink|brown|gray|grey|silver|gold|navy|teal|cyan|magenta|lime|olive|maroon|violet|indigo|beige|ivory|khaki|salmon|tan|turquoise|plum|orchid|sienna|tomato|coral|crimson|darkred|darkblue|darkgreen|lightgray|lightgrey|lightblue|lightgreen|darkgray|darkgrey)\b/gi;

// CSS 声明（含 HTML 内联 style="..."）：属性: 值；值到 ; " ' { } 或换行为止。
const DECL_RE = /([a-zA-Z-][a-zA-Z0-9-]*)\s*:\s*([^;"'{}\n]+)/g;

function isSpacingProperty(prop) {
  return /^(?:margin|padding)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?$/.test(prop)
    || /^(?:row-|column-)?gap$/.test(prop)
    || /^grid-(?:row-|column-)?gap$/.test(prop)
    || /^inset(?:-(?:top|right|bottom|left))?$/.test(prop);
}

function isRadiusProperty(prop) {
  return prop === 'border-radius' || /^border-.+-radius$/.test(prop);
}

function isColorProperty(prop) {
  return /(?:^|-)color$/.test(prop)
    || /^(?:background|border|outline|fill|stroke|caret|accent|text-decoration|column-rule)(?:-|$)/.test(prop)
    || /shadow$/.test(prop);
}

function collectLengths(value, out) {
  for (const piece of splitValue(value)) {
    const length = normalizeLength(piece);
    if (length) out.push(length);
  }
}

/**
 * 从 HTML / CSS 源码提取设计 token（尽力而为）。
 * 扫描 <style>、内联 style="..." 与纯 CSS 文本；先剥注释。
 * @param {string} source HTML 或 CSS 文本
 * @returns {{
 *   colors: {value: string, count: number}[],
 *   fontSizes: {value: string, count: number}[],
 *   spacing: {value: string, count: number}[],
 *   radii: {value: string, count: number}[],
 *   shadows: {value: string, count: number}[],
 * }}
 */
export function extractTokens(source) {
  const text = stripComments(source);
  const colors = [];
  const fontSizes = [];
  const spacing = [];
  const radii = [];
  const shadows = [];

  for (const match of text.matchAll(HEX_COLOR_RE)) colors.push(match[0].toLowerCase());
  for (const match of text.matchAll(FUNC_COLOR_RE)) colors.push(match[0].replace(/\s+/g, ' ').toLowerCase());

  for (const match of text.matchAll(DECL_RE)) {
    const prop = match[1].toLowerCase();
    const value = match[2].trim();
    if (!value) continue;
    if (prop === 'font-size') {
      collectLengths(value, fontSizes);
    } else if (isRadiusProperty(prop)) {
      collectLengths(value, radii);
    } else if (isSpacingProperty(prop)) {
      collectLengths(value, spacing);
    } else if (prop === 'box-shadow' || prop === 'text-shadow') {
      shadows.push(value.replace(/\s+/g, ' ').toLowerCase());
    } else if (isColorProperty(prop)) {
      for (const named of value.matchAll(NAMED_COLOR_RE)) colors.push(named[0].toLowerCase());
    }
  }

  return {
    colors: tally(colors),
    fontSizes: tally(fontSizes),
    spacing: tally(spacing),
    radii: tally(radii),
    shadows: tally(shadows),
  };
}

/* ── 设计系统 CSS 解析 ──────────────────────────────────────────────── */

/**
 * 解析 CSS 文本里的自定义属性（--name: value）。
 * @param {string} cssText
 * @returns {{selector: string, theme: 'paper'|'contrast'|'other', name: string, value: string}[]}
 */
export function parseCssVariables(cssText) {
  const css = stripComments(cssText);
  const out = [];
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let block;
  while ((block = blockRe.exec(css)) !== null) {
    const selector = block[1].trim().replace(/\s+/g, ' ');
    if (!selector || selector.includes('@')) continue;
    const lowered = selector.toLowerCase();
    const theme = lowered.includes('contrast')
      ? 'contrast'
      : (lowered.includes('paper') || lowered.includes(':root') || lowered.includes('html') ? 'paper' : 'other');
    const declRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);?/g;
    let decl;
    while ((decl = declRe.exec(block[2])) !== null) {
      const value = decl[2].trim().replace(/\s+/g, ' ');
      if (value) out.push({ selector, theme, name: decl[1], value });
    }
  }
  return out;
}

/**
 * 按主题整理 CSS 自定义属性。
 * @param {string} cssText
 * @returns {{paper: Record<string,string>, contrast: Record<string,string>, other: Record<string,string>}}
 */
export function extractTokenCatalog(cssText) {
  const paper = {};
  const contrast = {};
  const other = {};
  for (const item of parseCssVariables(cssText)) {
    const target = item.theme === 'contrast' ? contrast : item.theme === 'paper' ? paper : other;
    target[item.name] = item.value;
  }
  return { paper, contrast, other };
}

const COLOR_VALUE_RE = /^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgba?|hsla?)\(.+\))$/i;

function resolveVar(value, vars, depth = 0) {
  if (depth > 10) return [];
  const match = String(value).trim().match(/^var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]*))?\)$/i);
  if (!match) return [value];
  const target = vars[match[1]] ?? match[2];
  if (!target) return [];
  return resolveVar(target, vars, depth + 1);
}

/**
 * 从设计系统 styles.css 文本构建一致性基准：
 *   · 颜色：所有主题自定义属性（--paper-* / --ink-* / --accent-* / --sap-* / --el-*）
 *     解析 var() 链后的颜色值，加上 styles.css 里实际出现的颜色字面量（阴影、聚焦光的 rgba 等）；
 *   · 间距：--sap-gap / --sap-pad / --sap-pad-lg（8 / 16 / 24px）；
 *   · 字号：--sap-font-*（12 / 13 / 14 / 16 / 20px）；
 *   · 圆角：--sap-radius*（4 / 6 / 8px）；
 *   · 阴影：--sap-shadow*。
 * @param {string} cssText web/src/styles.css 文本
 * @returns {{colors: string[], spacing: string[], fontSizes: string[], radii: string[], shadows: string[]}}
 */
export function buildBaselineFromCss(cssText) {
  const catalog = extractTokenCatalog(cssText);
  const vars = { ...catalog.other, ...catalog.paper, ...catalog.contrast };
  const colors = new Set();
  for (const theme of [catalog.other, catalog.paper, catalog.contrast]) {
    for (const value of Object.values(theme)) {
      for (const resolved of resolveVar(value, vars)) {
        if (COLOR_VALUE_RE.test(String(resolved).trim())) colors.add(normalizeColor(resolved));
      }
    }
  }
  for (const item of extractTokens(cssText).colors) colors.add(normalizeColor(item.value));

  const pickBy = (predicate, normalize) => {
    const set = new Set();
    for (const map of [catalog.other, catalog.paper, catalog.contrast]) {
      for (const [name, value] of Object.entries(map)) {
        if (!predicate(name)) continue;
        const normalized = normalize(value);
        if (normalized) set.add(normalized);
      }
    }
    return [...set].sort();
  };

  return {
    colors: [...colors].sort(),
    spacing: pickBy((name) => /^--sap-(?:gap|pad|pad-lg)$/.test(name), normalizeLength),
    fontSizes: pickBy((name) => /^--sap-font-/.test(name), normalizeLength),
    radii: pickBy((name) => /^--sap-radius/.test(name), normalizeLength),
    shadows: pickBy(
      (name) => /^--sap-shadow/.test(name),
      (value) => String(value).trim().replace(/\s+/g, ' ').toLowerCase(),
    ),
  };
}

/* ── 一致性检查 ─────────────────────────────────────────────────────── */

function toValueSet(list, normalize) {
  const set = new Set();
  if (!Array.isArray(list)) return set;
  for (const item of list) {
    const raw = typeof item === 'string' ? item : item?.value;
    if (raw === undefined || raw === null) continue;
    const normalized = normalize(raw);
    if (normalized) set.add(normalized);
  }
  return set;
}

const lowercaseTrim = (value) => String(value ?? '').trim().toLowerCase();
const spacingNormalize = (value) => normalizeLength(value) ?? lowercaseTrim(value);

function sumCounts(list) {
  return (list ?? []).reduce((total, item) => total + (Number(item?.count) || 0), 0);
}

/**
 * 一致性检查：把源码提取出的 tokens 与基准比对。
 * @param {object} baseline 基准：{ colors, spacing, fontSizes?, radii? }，
 *        列表元素可为字符串或 { value, count }（buildBaselineFromCss / extractTokens 的输出都行）；
 *        缺哪个键就不检查哪一类。
 * @param {string|object} source HTML/CSS 源码，或已 extractTokens 的结果
 * @returns {{
 *   offSystemColors: {value: string, count: number, message: string}[],
 *   offScaleSpacing: {value: string, count: number, message: string}[],
 *   offScaleFontSizes: {value: string, count: number, message: string}[],
 *   offScaleRadii: {value: string, count: number, message: string}[],
 *   counts: object,
 *   score: number,
 * }}
 */
export function checkConsistency(baseline = {}, source = '') {
  const tokens = typeof source === 'string' ? extractTokens(source) : (source ?? {});
  const colorItems = Array.isArray(tokens.colors) ? tokens.colors : [];
  const spacingItems = Array.isArray(tokens.spacing) ? tokens.spacing : [];
  const fontSizeItems = Array.isArray(tokens.fontSizes) ? tokens.fontSizes : [];
  const radiusItems = Array.isArray(tokens.radii) ? tokens.radii : [];
  const shadowItems = Array.isArray(tokens.shadows) ? tokens.shadows : [];

  const allowedColors = toValueSet(baseline.colors, normalizeColor);
  const allowedSpacing = toValueSet(baseline.spacing, spacingNormalize);
  const allowedFontSizes = toValueSet(baseline.fontSizes, spacingNormalize);
  const allowedRadii = toValueSet(baseline.radii, spacingNormalize);

  const offSystemColors = Array.isArray(baseline.colors)
    ? colorItems
      .filter((item) => !allowedColors.has(normalizeColor(item.value)))
      .map((item) => ({ value: item.value, count: item.count, message: `color ${item.value} 不在系统里` }))
    : [];
  const offScaleSpacing = Array.isArray(baseline.spacing)
    ? spacingItems
      .filter((item) => !allowedSpacing.has(spacingNormalize(item.value)))
      .map((item) => ({ value: item.value, count: item.count, message: `spacing ${item.value} 不在尺度里` }))
    : [];
  const offScaleFontSizes = Array.isArray(baseline.fontSizes)
    ? fontSizeItems
      .filter((item) => !allowedFontSizes.has(spacingNormalize(item.value)))
      .map((item) => ({ value: item.value, count: item.count, message: `font-size ${item.value} 不在字号档位里` }))
    : [];
  const offScaleRadii = Array.isArray(baseline.radii)
    ? radiusItems
      .filter((item) => !allowedRadii.has(spacingNormalize(item.value)))
      .map((item) => ({ value: item.value, count: item.count, message: `radius ${item.value} 不在圆角档位里` }))
    : [];

  const colorRefs = sumCounts(colorItems);
  const spacingRefs = sumCounts(spacingItems);
  const offColorRefs = sumCounts(offSystemColors);
  const offSpacingRefs = sumCounts(offScaleSpacing);
  const total = colorRefs + spacingRefs;
  const off = offColorRefs + offSpacingRefs;
  const score = total === 0 ? 100 : Math.max(0, Math.round(((total - off) / total) * 100));

  return {
    offSystemColors,
    offScaleSpacing,
    offScaleFontSizes,
    offScaleRadii,
    counts: {
      colors: colorItems.length,
      colorRefs,
      spacing: spacingItems.length,
      spacingRefs,
      fontSizes: fontSizeItems.length,
      fontSizeRefs: sumCounts(fontSizeItems),
      radii: radiusItems.length,
      radiusRefs: sumCounts(radiusItems),
      shadows: shadowItems.length,
      offSystemColors: offSystemColors.length,
      offSystemColorRefs: offColorRefs,
      offScaleSpacing: offScaleSpacing.length,
      offScaleSpacingRefs: offSpacingRefs,
      offScaleFontSizes: offScaleFontSizes.length,
      offScaleRadii: offScaleRadii.length,
    },
    score,
  };
}

/**
 * 便捷封装：直接用 styles.css 文本当基准做一致性检查。
 * @param {string} cssText web/src/styles.css 文本
 * @param {string|object} source HTML/CSS 源码或已提取的 tokens
 */
export function checkAgainstCss(cssText, source) {
  return checkConsistency(buildBaselineFromCss(cssText), source);
}

/* ── 可选：从 URL 抓取 HTML ─────────────────────────────────────────── */

/**
 * 抓取 URL 的 HTML（内置 fetch，带超时；测试可注入 fetchImpl，不联网）。
 * @param {string} url 只允许 http / https
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl] 注入的 fetch，默认全局 fetch
 * @param {number} [options.timeoutMs] 超时毫秒，默认 8000
 * @param {number} [options.maxBytes] 最大返回字符数，默认 2MB（超出截断）
 * @returns {Promise<string>}
 */
export async function fetchHtml(url, options = {}) {
  const { fetchImpl = globalThis.fetch, timeoutMs = 8000, maxBytes = 2 * 1024 * 1024 } = options;
  let parsed;
  try {
    parsed = new URL(String(url));
  } catch {
    throw new Error(`URL 不合法：${url}`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`只支持 http/https 地址：${url}`);
  }
  if (typeof fetchImpl !== 'function') throw new Error('当前环境没有可用的 fetch');

  const controller = new AbortController();
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`抓取超时（${timeoutMs}ms）：${url}`));
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      fetchImpl(parsed.href, {
        signal: controller.signal,
        headers: { accept: 'text/html,application/xhtml+xml' },
      }),
      timeout,
    ]);
    if (!response || !response.ok) {
      throw new Error(`抓取失败：HTTP ${response?.status ?? 'unknown'}（${url}）`);
    }
    const text = await response.text();
    return typeof text === 'string' && text.length > maxBytes ? text.slice(0, maxBytes) : text;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
