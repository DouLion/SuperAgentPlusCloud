// 设计规范知识化 + 设计 token 提取 / 一致性检查（纯函数测试，不连数据库）。
//
// 覆盖：
//   · extractTokens：颜色 / 字号 / 间距 / 圆角 / 阴影的提取与计数、注释剔除、var()/calc() 跳过
//   · buildBaselineFromCss：从 web/src/styles.css 构建基准（颜色板 + 8/16/24 间距 + 5 档字号 + 3 档圆角）
//   · checkConsistency：off-system 颜色 / off-scale 间距 / score / counts
//   · fetchHtml：注入 fetch 的成功 / HTTP 错误 / 超时 / 协议校验（不联网）
//   · buildDesignKnowledgeEntries / planDesignKnowledgeSeed：条目生成与幂等去重（不连数据库）

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildBaselineFromCss,
  checkAgainstCss,
  checkConsistency,
  extractTokenCatalog,
  extractTokens,
  fetchHtml,
  normalizeColor,
  normalizeLength,
  parseCssVariables,
  stripComments,
} from '../../center/src/design/extract.mjs';
import {
  DESIGN_SCOPE,
  DESIGN_TOPIC,
  buildDesignKnowledgeEntries,
  planDesignKnowledgeSeed,
} from '../../center/src/design/knowledge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STYLES_CSS = fs.readFileSync(path.join(ROOT, 'web/src/styles.css'), 'utf8');
const AGENTS_MD = fs.readFileSync(path.join(ROOT, 'web/AGENTS.md'), 'utf8');

const toMap = (list) => Object.fromEntries(list.map((item) => [item.value, item.count]));

const SAMPLE_HTML = `<!doctype html>
<html data-theme="paper">
<head>
<style>
  /* 注释里的颜色不算：#123456 */
  .card {
    background: #f5f1ea;
    color: var(--sap-text);
    margin: 12px;
    padding: 16px 24px;
    font-size: 15px;
    border-radius: 6px;
    box-shadow: 0 2px 8px rgba(46,42,36,.06);
  }
</style>
</head>
<body>
  <div class="card" style="color: #FF0000; gap: 8px">示例</div>
  <button style="background: white">按钮</button>
</body>
</html>`;

test('设计系统：颜色与长度归一化', () => {
  assert.equal(normalizeColor('#FFF'), '#ffffff');
  assert.equal(normalizeColor('#abcd'), '#aabbccdd');
  assert.equal(normalizeColor('rgba(46,42,36,.06)'), 'rgba(46, 42, 36, 0.06)');
  assert.equal(normalizeColor('white'), '#ffffff');
  assert.equal(normalizeColor('rgb(1, 2, 3)'), 'rgb(1, 2, 3)');

  assert.equal(normalizeLength('.5rem'), '0.5rem');
  assert.equal(normalizeLength('0'), '0px');
  assert.equal(normalizeLength('-8px'), '-8px');
  assert.equal(normalizeLength('var(--sap-gap)'), null);
  assert.equal(normalizeLength('calc(100% - 56px)'), null);
  assert.equal(normalizeLength('auto'), null);
});

test('设计系统：提取 token 并计数（颜色 / 字号 / 间距 / 圆角 / 阴影）', () => {
  const tokens = extractTokens(SAMPLE_HTML);
  assert.deepEqual(toMap(tokens.colors), {
    '#f5f1ea': 1,
    '#ff0000': 1,
    'rgba(46,42,36,.06)': 1,
    white: 1,
  });
  assert.deepEqual(toMap(tokens.spacing), { '12px': 1, '16px': 1, '24px': 1, '8px': 1 });
  assert.deepEqual(toMap(tokens.fontSizes), { '15px': 1 });
  assert.deepEqual(toMap(tokens.radii), { '6px': 1 });
  assert.equal(tokens.shadows.length, 1);
  assert.equal(tokens.shadows[0].value, '0 2px 8px rgba(46,42,36,.06)');
});

test('设计系统：提取时剔除注释、跳过 var()/calc()/auto、支持简写与内联样式', () => {
  const tokens = extractTokens(`
    <!-- 注释里的 #111111 不算 -->
    <style>
      /* #222222 也不算 */
      .a { color: #333; margin: 0 auto; padding: 8px 10px; gap: var(--sap-gap); margin-top: 12px !important; }
      .b { font-size: var(--sap-font-md); border-radius: 6px 6px 0 0; border-top-left-radius: 4px; }
      .c { width: calc(100% - 56px); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1); }
    </style>
  `);
  assert.deepEqual(toMap(tokens.colors), { '#333': 1, 'rgba(0, 0, 0, 0.1)': 1 });
  assert.deepEqual(toMap(tokens.spacing), { '0px': 1, '8px': 1, '10px': 1, '12px': 1 });
  assert.deepEqual(toMap(tokens.fontSizes), {});
  assert.deepEqual(toMap(tokens.radii), { '0px': 2, '6px': 2, '4px': 1 });
  assert.equal(tokens.shadows[0].value, '0 1px 2px rgba(0, 0, 0, 0.1)');

  const stripped = stripComments('a /* #fff */ <!-- #000 --> b');
  assert.equal(stripped.includes('#fff'), false);
  assert.equal(stripped.includes('#000'), false);
});

test('设计系统：从 web/src/styles.css 构建一致性基准', () => {
  const baseline = buildBaselineFromCss(STYLES_CSS);
  assert.ok(baseline.colors.includes('#f5f1ea'));
  assert.ok(baseline.colors.includes('#0033cc'));
  assert.ok(baseline.colors.includes('rgba(46, 42, 36, 0.06)'));
  assert.ok(baseline.colors.includes('rgba(111, 126, 106, 0.2)'));
  assert.deepEqual(baseline.spacing, ['16px', '24px', '8px']);
  assert.deepEqual(baseline.fontSizes, ['12px', '13px', '14px', '16px', '20px']);
  assert.deepEqual(baseline.radii, ['4px', '6px', '8px']);
  assert.ok(baseline.shadows.includes('0 3px 10px rgba(46, 42, 36, 0.07)'));
});

test('设计系统：一致性检查给出 off-system 颜色与 off-scale 间距', () => {
  const baseline = buildBaselineFromCss(STYLES_CSS);
  const report = checkConsistency(baseline, SAMPLE_HTML);

  assert.deepEqual(report.offSystemColors, [
    { value: '#ff0000', count: 1, message: 'color #ff0000 不在系统里' },
  ]);
  assert.deepEqual(report.offScaleSpacing, [
    { value: '12px', count: 1, message: 'spacing 12px 不在尺度里' },
  ]);
  assert.deepEqual(report.offScaleFontSizes, [
    { value: '15px', count: 1, message: 'font-size 15px 不在字号档位里' },
  ]);
  assert.deepEqual(report.offScaleRadii, []);

  assert.equal(report.counts.colors, 4);
  assert.equal(report.counts.colorRefs, 4);
  assert.equal(report.counts.spacing, 4);
  assert.equal(report.counts.spacingRefs, 4);
  assert.equal(report.counts.offSystemColors, 1);
  assert.equal(report.counts.offSystemColorRefs, 1);
  assert.equal(report.counts.offScaleSpacing, 1);
  assert.equal(report.counts.offScaleSpacingRefs, 1);
  assert.equal(report.score, 75);
});

test('设计系统：#FFF 与 #ffffff 等价；可用 extractTokens 输出当基准', () => {
  const report = checkAgainstCss(STYLES_CSS, '<style>.a{background:#FFF;margin:8px}</style>');
  assert.deepEqual(report.offSystemColors, []);
  assert.deepEqual(report.offScaleSpacing, []);
  assert.equal(report.score, 100);

  const ref = extractTokens('<style>.a{color:#6f7e6a;margin:8px}</style>');
  const same = checkConsistency(ref, '<style>.b{color:#6f7e6a;margin:8px}</style>');
  assert.deepEqual(same.offSystemColors, []);
  assert.deepEqual(same.offScaleSpacing, []);
  assert.equal(same.score, 100);

  const diff = checkConsistency(ref, '<style>.b{color:#ff0000;margin:12px}</style>');
  assert.equal(diff.offSystemColors[0].value, '#ff0000');
  assert.equal(diff.offScaleSpacing[0].value, '12px');
  assert.equal(diff.score, 0);

  // 基准缺某一类就不检查那一类
  const partial = checkConsistency({ spacing: ['8px'] }, '<style>.a{color:#ff0000;margin:8px}</style>');
  assert.deepEqual(partial.offSystemColors, []);
  assert.deepEqual(partial.offScaleSpacing, []);
});

test('设计系统：解析 CSS 自定义属性并按主题分组', () => {
  const catalog = extractTokenCatalog(`
    :root, [data-theme='paper'] { --sap-gap: 8px; --sap-primary: var(--accent-celadon); --accent-celadon: #6f7e6a; }
    [data-theme='contrast'] { --sap-primary: #0033cc; }
    .el-table { --el-table-border-color: var(--sap-border-soft); }
  `);
  assert.equal(catalog.paper['--sap-gap'], '8px');
  assert.equal(catalog.paper['--sap-primary'], 'var(--accent-celadon)');
  assert.equal(catalog.contrast['--sap-primary'], '#0033cc');
  assert.equal(catalog.other['--el-table-border-color'], 'var(--sap-border-soft)');

  const parsed = parseCssVariables('/* --x: #fff */ .a { --y: 1px; }');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, '--y');
});

test('设计系统：fetchHtml 可注入 fetch（不联网）', async () => {
  const calls = [];
  const html = await fetchHtml('https://example.test/page', {
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, text: async () => '<html>ok</html>' };
    },
  });
  assert.equal(html, '<html>ok</html>');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://example.test/page');
  assert.ok(calls[0].init.signal instanceof AbortSignal);

  await assert.rejects(
    () => fetchHtml('https://example.test/404', {
      fetchImpl: async () => ({ ok: false, status: 404, text: async () => '' }),
    }),
    /HTTP 404/,
  );
  await assert.rejects(
    () => fetchHtml('file:///etc/passwd', { fetchImpl: async () => ({ ok: true, text: async () => '' }) }),
    /只支持 http\/https/,
  );
  await assert.rejects(
    () => fetchHtml('https://example.test/slow', { timeoutMs: 30, fetchImpl: () => new Promise(() => {}) }),
    /超时/,
  );
  const truncated = await fetchHtml('https://example.test/big', {
    maxBytes: 5,
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => '0123456789' }),
  });
  assert.equal(truncated, '01234');
});

test('设计系统：从 AGENTS.md + styles.css 生成 L4 领域知识条目', () => {
  const entries = buildDesignKnowledgeEntries({ stylesCss: STYLES_CSS, agentsMd: AGENTS_MD });
  assert.ok(entries.length >= 15);
  for (const entry of entries) {
    assert.equal(entry.topic, DESIGN_TOPIC);
    assert.equal(entry.scope, DESIGN_SCOPE);
    assert.ok(['standard', 'constraint'].includes(entry.kind));
    assert.ok(entry.statement.length > 20);
    assert.ok(entry.rationale.length > 0);
    assert.ok(Array.isArray(entry.source_refs) && entry.source_refs.length > 0);
  }

  const rules = entries.filter((entry) => !entry.keyPrefix);
  assert.equal(rules.length, 13);
  const ruleText = rules.map((entry) => entry.statement).join('\n');
  const markers = [
    'paper', 'contrast', 'data-theme', '--sap-gap', '8px', '12px', '13px', '14px', '16px', '20px',
    '4px', '6px', '232px', '56px', '1600px', '--sap-font-xl', '--sap-radius', 'PageShell',
    'el-pagination', 'BEM',
  ];
  for (const marker of markers) {
    assert.ok(ruleText.includes(marker), `规则条文缺少：${marker}`);
  }
  assert.ok(rules.every((entry) => entry.source_refs.some((ref) => ref.startsWith('web/AGENTS.md'))));

  const tokens = entries.filter((entry) => entry.keyPrefix);
  assert.equal(tokens.length, 4);
  for (const entry of tokens) {
    assert.ok(entry.statement.startsWith(entry.keyPrefix));
    assert.deepEqual(entry.source_refs, ['web/src/styles.css']);
  }
  const byPrefix = (prefix) => tokens.find((entry) => entry.keyPrefix === prefix).statement;

  const paper = byPrefix('设计令牌清单（护眼 paper）：颜色与语义色');
  assert.ok(paper.includes('--paper-base=#f5f1ea'));
  assert.ok(paper.includes('--sap-primary=var(--accent-celadon)'));
  assert.ok(paper.includes('--el-color-primary=#6f7e6a'));
  assert.equal(paper.includes('--sap-gap=8px'), false);

  const contrast = byPrefix('设计令牌清单（醒目 contrast）：颜色与语义色');
  assert.ok(contrast.includes('--sap-primary=#0033cc'));
  assert.ok(contrast.includes('--accent-cinnabar=#cc0000'));
  assert.ok(contrast.includes('--el-color-primary-light-3=#4d75dd'));

  const scale = byPrefix('设计令牌清单（全局尺度）：间距 / 内边距 / 字号 / 圆角 / 布局 / 阴影');
  const scaleMarkers = [
    '--sap-gap=8px', '--sap-pad=16px', '--sap-pad-lg=24px',
    '--sap-font-xs=12px', '--sap-font-xl=20px',
    '--sap-radius-sm=4px', '--sap-radius=6px', '--sap-radius-lg=8px',
    '--sap-aside-width=232px', '--sap-header-height=56px', '--sap-content-max=1600px',
    '--sap-shadow-float=0 3px 10px rgba(46, 42, 36, 0.07)',
  ];
  for (const marker of scaleMarkers) {
    assert.ok(scale.includes(marker), `尺度令牌缺少：${marker}`);
  }

  const bridge = byPrefix('设计令牌清单（组件桥接）：表格等组件级令牌');
  assert.ok(bridge.includes('--el-table-border-color=var(--sap-border-soft)'));
});

test('设计系统：缺少 styles.css / AGENTS.md 锚点时报错，最小 CSS 也能生成条目', () => {
  assert.throws(() => buildDesignKnowledgeEntries({ stylesCss: '' }), /缺少 styles\.css/);
  assert.throws(
    () => buildDesignKnowledgeEntries({ stylesCss: STYLES_CSS, agentsMd: '# 前端规范' }),
    /锚点/,
  );

  const entries = buildDesignKnowledgeEntries({
    stylesCss: ":root { --sap-gap: 8px; --sap-primary: #6f7e6a; }\n[data-theme='contrast'] { --sap-primary: #0033cc; }",
  });
  assert.equal(entries.length, 13 + 3);
  const paper = entries.find((entry) => entry.keyPrefix?.startsWith('设计令牌清单（护眼 paper）'));
  assert.ok(paper.statement.includes('--sap-primary=#6f7e6a'));
  const contrast = entries.find((entry) => entry.keyPrefix?.startsWith('设计令牌清单（醒目 contrast）'));
  assert.ok(contrast.statement.includes('--sap-primary=#0033cc'));
  const scale = entries.find((entry) => entry.keyPrefix?.startsWith('设计令牌清单（全局尺度）'));
  assert.ok(scale.statement.includes('--sap-gap=8px'));
  assert.equal(entries.some((entry) => entry.keyPrefix?.includes('组件桥接')), false);
});

test('设计系统：seed 计划按 statement 幂等去重', () => {
  const entries = buildDesignKnowledgeEntries({ stylesCss: STYLES_CSS, agentsMd: AGENTS_MD });

  const first = planDesignKnowledgeSeed(entries, []);
  assert.equal(first.toInsert.length, entries.length);
  assert.equal(first.skipped, 0);

  const second = planDesignKnowledgeSeed(entries, entries.map((entry) => entry.statement));
  assert.equal(second.toInsert.length, 0);
  assert.equal(second.skipped, entries.length);

  const partial = planDesignKnowledgeSeed(entries, [entries[0].statement, entries[1].statement]);
  assert.equal(partial.toInsert.length, entries.length - 2);
  assert.equal(partial.skipped, 2);

  const dup = planDesignKnowledgeSeed([entries[0], entries[0]], []);
  assert.equal(dup.toInsert.length, 1);
  assert.equal(dup.skipped, 1);
});
