// 设计规范 → L4 领域知识条目（纯函数，不碰数据库）。
//
// 规则条文按 web/AGENTS.md 原文提炼后固化为 DESIGN_RULE_ENTRIES（避免 Markdown 改词
// 导致条文漂移）；设计令牌清单实时解析 web/src/styles.css，跟着代码走。
// seed 脚本 center/bin/seed-design-knowledge.mjs 读文件 → 调这里生成条目 → 写 domain_knowledge。
// 测试直接调这里，不需要数据库。

import { extractTokenCatalog } from './extract.mjs';

/** 统一主题（topic）与可见范围（scope=team：跨项目只读，挂平台侧系统项目）。 */
export const DESIGN_TOPIC = '设计规范';
export const DESIGN_SCOPE = 'team';
export const DESIGN_ACTOR = 'seed-design';
export const DESIGN_SOURCE_AGENTS = 'web/AGENTS.md';
export const DESIGN_SOURCE_STYLES = 'web/src/styles.css';

/** AGENTS.md 里必须存在的锚点：缺了说明文件不对或条文已经漂移，seed 要报警。 */
const AGENTS_ANCHORS = ['设计令牌', '--sap-gap', 'data-theme'];

const RULE_ENTRIES = [
  {
    kind: 'standard',
    statement: '前端只有两套主题：paper（护眼，默认；暖色调、低饱和，长时间看不累）与 contrast（醒目；投影、强光环境、视力障碍用户），通过 <html data-theme="paper|contrast"> 切换。切换入口在顶栏（web/src/theme.js 的 toggleTheme，选择记 localStorage[\'sap.theme\']）。新增主题只能加在 web/src/styles.css 的主题变量块（:root / [data-theme]）与 theme.js 里，不允许在组件里另起一套颜色。',
    rationale: '依据 web/AGENTS.md §2「设计令牌」与 web/src/styles.css；主题只允许这两套，组件自带配色会让换肤漏掉。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2`, DESIGN_SOURCE_STYLES],
  },
  {
    kind: 'constraint',
    statement: '所有颜色、间距、字号、圆角必须来自 web/src/styles.css 的 CSS 变量，禁止在组件里写裸值（裸色值、裸间距、裸字号等）。组件统一引用 --sap-* 兼容层令牌（如 var(--sap-primary)、var(--sap-gap)、var(--sap-font-md)、var(--sap-radius)）；需要新令牌时先加到 :root，再在组件里引用。',
    rationale: '依据 web/AGENTS.md §2 与 §11「禁止事项」；裸值会让主题切换与一致性检查同时失效。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2`, `${DESIGN_SOURCE_AGENTS}#11`, DESIGN_SOURCE_STYLES],
  },
  {
    kind: 'standard',
    statement: '宣纸色系的层次靠「背景色差 + 间距」建立，边界线只兜底：四层背景色差为画布 --sap-bg-canvas → 侧栏/顶栏 --paper-low → 内容区 --paper-base → 卡片/浮层 --paper-lowest，明度差控制在 4%–8%。静态面板、卡片、表格不挂阴影；只有浮动层（下拉、弹窗、气泡、消息盒）挂柔和阴影 0 2px 8px rgba(46,42,36,.06)。输入类控件用凹陷底 --sap-bg-inset，聚焦用青瓷外发光 0 0 0 2px rgba(111,126,106,.2)，不靠边框变色。',
    rationale: '依据 web/AGENTS.md §2.3「层次靠背景色差，不靠边界线」；重边框或重阴影会把宣纸层次读成「浮在页面之上」。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2.3`, DESIGN_SOURCE_STYLES],
  },
  {
    kind: 'constraint',
    statement: '强调色克制：青瓷绿（--accent-celadon / --sap-primary）只给主操作、选中、聚焦；赭石（--accent-ochre / --sap-link）给次强调、链接；朱砂（--accent-cinnabar / --sap-danger）仅 logo 或极特殊状态，一个页面最多 1–2 处。',
    rationale: '依据 web/AGENTS.md §2.1、§2.3；点彩强调色过量会破坏低饱和的护眼基调。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2.1`, `${DESIGN_SOURCE_AGENTS}#2.3`],
  },
  {
    kind: 'constraint',
    statement: '间距统一 8px：两个 panel 之间、父子容器之间、卡片之间一律 gap: var(--sap-gap) 或 margin: var(--sap-gap)（--sap-gap = 8px），不写其他值。内边距（不是间距）分档：--sap-pad = 16px、--sap-pad-lg = 24px，不与间距混用。',
    rationale: '依据 web/AGENTS.md §2.4「间距：统一 8px」；间距节奏靠单一 8px 令牌维持，页面出现 12px / 10px 等档外间距即 off-scale。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2.4`, DESIGN_SOURCE_STYLES],
  },
  {
    kind: 'constraint',
    statement: '字号只用 5 档：--sap-font-xs = 12px、--sap-font-sm = 13px、--sap-font-md = 14px、--sap-font-lg = 16px、--sap-font-xl = 20px；不写 15px、17px 等档外值。',
    rationale: '依据 web/AGENTS.md §2.4；全站 var(--sap-font-*) 依赖这五档，缺一份或写档外值就破坏字号节奏。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2.4`, DESIGN_SOURCE_STYLES],
  },
  {
    kind: 'constraint',
    statement: '圆角与布局尺寸取自令牌：圆角 3 档 --sap-radius-sm = 4px、--sap-radius = 6px、--sap-radius-lg = 8px；侧栏 --sap-aside-width = 232px（折叠 --sap-aside-width-collapsed = 64px）、顶栏 --sap-header-height = 56px、内容区最大 --sap-content-max = 1600px，不写死。',
    rationale: '依据 web/AGENTS.md §2.4、§3；尺寸写死会导致窄屏与宽屏下布局变形。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#2.4`, `${DESIGN_SOURCE_AGENTS}#3`, DESIGN_SOURCE_STYLES],
  },
  {
    kind: 'standard',
    statement: '所有页面共用同一套布局骨架：左侧栏（232px，可折叠 64px）+ 顶栏（56px：项目选择 / 进入项目 / 主体 / 退出登录）+ 内容区 PageShell（标题与副标题、右侧操作区，内容最大 1600px 居中，内部依次是 FilterBar、Panel × N、分页）。内容区高度 = 视口高度 − 顶栏高度，滚动只发生在内容区内部，侧栏与顶栏固定；不允许整页出现一条从顶到底的长滚动条。',
    rationale: '依据 web/AGENTS.md §3「布局骨架」；各页自创布局会让导航与滚动行为不一致。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#3`],
  },
  {
    kind: 'constraint',
    statement: '带查询条件的列表必须分页查询：后端用 page / page_size，前端用 el-pagination；默认 page_size = 10，可选 10 / 20 / 50 / 100；筛选条件变化时重置到第一页；空结果、超时、无权限都要有明确提示。例外仅限明确的全量配置项且数量恒定很少（如模型列表、角色列表），并需在代码里注明原因。',
    rationale: '依据 web/AGENTS.md §4.4「查询列表必须分页」；一次性拉全量再前端过滤会拖垮列表页。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#4.4`],
  },
  {
    kind: 'constraint',
    statement: '禁止单页无限下滚：首屏看不完、页面有 2 个以上并列主题、或单个部分展开会把其他部分挤出视野时，用 el-tabs 切分；标签数 ≤ 5，当前标签写进 URL query（如 ?tab=detail），切换标签只切内容、按需加载，标签内部各自滚动。不用折叠面板代替标签页来「隐藏」并列内容。',
    rationale: '依据 web/AGENTS.md §4.5「禁止单页无限下滚」；一页 3000px 长滚动会让用户找不到并列内容。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#4.5`],
  },
  {
    kind: 'constraint',
    statement: '页面禁止重复表达：同一个信息只在一个地方出现。顶栏已显示项目名时，页面标题、面包屑、摘要卡不再重复；面包屑已写「项目 / 需求 / 详情」时，页面大标题不再写「需求详情」；同一状态不在列表行、详情页、标签页里各显示一次；筛选条件不在筛选栏与表格上方各复述一遍。',
    rationale: '依据 web/AGENTS.md §4.6「页面禁止重复表达」；重复信息会稀释页面重点。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#4.6`],
  },
  {
    kind: 'constraint',
    statement: '组件与命名规范：组件根元素不写 margin，外部间距由布局控制；组件内部只用令牌变量，不写裸值；一个组件只做一件事，超过 1000 行考虑拆。类名用 BEM：Block .kebab-case、Element .block__element（只允许一层 __）、状态 .is-* / .has-*；组件文件名 PascalCase，页面文件名与 URL 子域同名且用 kebab-case，JS 文件 camelCase；禁止 .left1、.box2、.red-button 这类位置/颜色/序号命名。',
    rationale: '依据 web/AGENTS.md §5、§8；组件与命名混乱会让样式覆盖和重构成本上升。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#5`, `${DESIGN_SOURCE_AGENTS}#8`],
  },
  {
    kind: 'constraint',
    statement: '页面只显示对人有意义的信息：禁止直接显示内部 ID（prj_xxx / task_xxx / act_xxx / req_xxx 及任何 UUID）与 commit hash（代码仓库、事件时间线、审计等技术页除外；调试模式 ?debug=1 可显示原始值）。错误信息必须带中文表述，格式「中文描述（错误码）」，错误码用于排查但不能是唯一信息。',
    rationale: '依据 web/AGENTS.md §10「页面是给人看的」；内部 ID 与错误码对业务用户没有意义。',
    source_refs: [`${DESIGN_SOURCE_AGENTS}#10`],
  },
];

function isScaleToken(name) {
  return /^--sap-(?:gap|pad|pad-lg|font-|radius|aside-width|header-height|content-max)/.test(name)
    || /^--sap-shadow/.test(name);
}

function tokenEntry(keyPrefix, items, rationale) {
  const list = items.map(([name, value]) => `${name}=${value}`).join('；');
  return {
    topic: DESIGN_TOPIC,
    kind: 'standard',
    keyPrefix,
    statement: `${keyPrefix}（共 ${items.length} 项，来源 ${DESIGN_SOURCE_STYLES}）：${list}`,
    rationale,
    scope: DESIGN_SCOPE,
    source_refs: [DESIGN_SOURCE_STYLES],
  };
}

const TOKEN_RATIONALE = '由 web/src/styles.css 的自定义属性实时解析生成；令牌值变化后重跑 seed 脚本会写入新条目并把旧的令牌清单标为 superseded。';

/**
 * 从规范文件内容生成 L4 领域知识条目（纯函数，不碰数据库）。
 * @param {object} input
 * @param {string} input.stylesCss web/src/styles.css 文本（必填；令牌清单实时解析）
 * @param {string} [input.agentsMd] web/AGENTS.md 文本（可选；传入时校验关键锚点，防止条文漂移）
 * @returns {{topic: string, kind: string, statement: string, rationale: string, scope: string, source_refs: string[], keyPrefix?: string}[]}
 */
export function buildDesignKnowledgeEntries({ stylesCss, agentsMd = '' } = {}) {
  if (!stylesCss || !String(stylesCss).trim()) {
    throw new Error('缺少 styles.css 内容：无法生成设计令牌清单（请检查 --styles 路径）');
  }
  if (agentsMd && !AGENTS_ANCHORS.every((anchor) => String(agentsMd).includes(anchor))) {
    throw new Error(
      'web/AGENTS.md 缺少预期的设计规范锚点（设计令牌 / --sap-gap / data-theme）：'
      + '请检查 --agents 路径，或同步 knowledge.mjs 里的 DESIGN_RULE_ENTRIES 条文',
    );
  }

  const catalog = extractTokenCatalog(stylesCss);
  const entries = RULE_ENTRIES.map((rule) => ({ topic: DESIGN_TOPIC, scope: DESIGN_SCOPE, ...rule }));

  const paperColors = Object.entries(catalog.paper).filter(([name]) => !isScaleToken(name));
  const contrastColors = Object.entries(catalog.contrast);
  const scaleTokens = Object.entries(catalog.paper).filter(([name]) => isScaleToken(name));
  const bridgeTokens = Object.entries(catalog.other);

  if (paperColors.length > 0) {
    entries.push(tokenEntry('设计令牌清单（护眼 paper）：颜色与语义色', paperColors, TOKEN_RATIONALE));
  }
  if (contrastColors.length > 0) {
    entries.push(tokenEntry('设计令牌清单（醒目 contrast）：颜色与语义色', contrastColors, TOKEN_RATIONALE));
  }
  if (scaleTokens.length > 0) {
    entries.push(tokenEntry('设计令牌清单（全局尺度）：间距 / 内边距 / 字号 / 圆角 / 布局 / 阴影', scaleTokens, TOKEN_RATIONALE));
  }
  if (bridgeTokens.length > 0) {
    entries.push(tokenEntry('设计令牌清单（组件桥接）：表格等组件级令牌', bridgeTokens, TOKEN_RATIONALE));
  }

  return entries;
}

/**
 * 按 statement 去重（幂等）：已有语句跳过，重复条目只保留第一次出现。
 * @param {{statement: string}[]} entries buildDesignKnowledgeEntries 的输出
 * @param {string[]} existingStatements 数据库里已有的 statement 列表
 * @returns {{toInsert: object[], skipped: number}}
 */
export function planDesignKnowledgeSeed(entries, existingStatements = []) {
  const seen = new Set((existingStatements ?? []).map((one) => String(one).trim()));
  const toInsert = [];
  for (const entry of entries ?? []) {
    const key = String(entry?.statement ?? '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    toInsert.push(entry);
  }
  return { toInsert, skipped: (entries ?? []).length - toInsert.length };
}
