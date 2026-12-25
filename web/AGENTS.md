# 前端规范（Vue 3 + Element Plus）

> 本文件是 **目标规范**，不是现状记录。
> 重做 web 时以本文件为准；与现有代码冲突时，改代码，不改这里。
> 修改本文件需要负责人确认。

## 1. 技术栈

| 用途 | 选型 | 约束 |
|---|---|---|
| 框架 | Vue 3，`<script setup>` | JavaScript / TypeScript 自行按需选用 |
| 构建 | Vite 7 | 产物 `web/dist/`，由 Center 托管 |
| 路由 | vue-router 4，history 模式 | 集中注册，每页必须有 `meta.title` |
| UI | Element Plus 2 + `@element-plus/icons-vue` | 图标全局注册 |
| 状态 | 模块级 `reactive` + 组件内 `ref` | 需要全局状态时自行按需引入 Pinia，共享状态也可继续放 `actor.js` / `appState.js` |
| 请求 | 统一封装在 `api.js` | 用 `fetch` 还是 axios 自行按需选用；组件里不裸发请求 |

ECharts、Three.js、D3、地图/图表库、CSS 框架等第三方库自行按需引用。

## 2. 设计令牌

**只有两套主题**，通过 `<html data-theme="...">` 切换：

| 主题 | `data-theme` | 定位 |
|---|---|---|
| **护眼**（默认） | `paper` | 日常使用，暖色调、低饱和、长时间看不累 |
| **醒目** | `contrast` | 投影、强光环境、视力障碍用户 |

切换入口在**顶栏**（`web/src/theme.js` 的 `toggleTheme`，选择记 `localStorage['sap.theme']`）。
新增主题只能加在这里，不允许在组件里另起一套颜色。

所有颜色/间距/字号/圆角必须来自 `src/styles.css` 的变量，**禁止在组件里写裸值**。

### 2.1 护眼（默认）

```css
:root,
[data-theme="paper"] {
  /* 背景色阶：明度差 4%–8%，靠色差分层 */
  --paper-base: #f5f1ea;      /* 页面主背景 */
  --paper-low: #f4f4f0;       /* 侧栏、顶栏、次级面板 */
  --paper-lowest: #fdfbf6;    /* 卡片、浮层、右侧详情面板 */
  --paper-inset: #faf7f1;     /* 输入框、凹陷区 */
  --paper-hover: #f8f4ec;     /* 悬停态 */

  /* 墨色文字阶 */
  --ink-1: #2e2a24;           /* 主文字 */
  --ink-2: #5b5247;           /* 次要文字 */
  --ink-3: #8a8273;           /* 辅助 / 提示 */
  --ink-4: #b3aa9b;           /* 极弱（禁用态） */

  /* 点彩强调色：只用于交互反馈与关键状态 */
  --accent-celadon: #6f7e6a;  /* 青瓷绿：主操作、选中、聚焦 */
  --accent-celadon-hover: #5b6a56;
  --accent-celadon-bg: #e9eee5;
  --accent-ochre: #a07a5b;    /* 赭石：次强调、链接 */
  --accent-cinnabar: #a8412e; /* 朱砂：仅 logo 或极特殊状态 */

  /* 兼容层：--sap-* 映射到上面（组件统一用 --sap-*） */
  --sap-bg: var(--paper-low);
  --sap-bg-main: var(--paper-base);
  --sap-bg-card: var(--paper-lowest);
  --sap-bg-soft: #f0ece2;
  --sap-bg-inset: var(--paper-inset);
  --sap-bg-hover: var(--paper-hover);
  --sap-bg-canvas: #ece5d6;
  --sap-text: var(--ink-1);
  --sap-text-2: var(--ink-2);
  --sap-muted: var(--ink-3);
  --sap-text-3: var(--ink-3);
  --sap-text-4: var(--ink-4);
  --sap-border: #e8e2d4;
  --sap-border-soft: #f1ece2;
  --sap-primary: var(--accent-celadon);
  --sap-primary-hover: var(--accent-celadon-hover);
  --sap-primary-soft: var(--accent-celadon-bg);
  --sap-link: var(--accent-ochre);
  --sap-success: #6b7f5e;
  --sap-warning: var(--accent-ochre);
  --sap-danger: var(--accent-cinnabar);
}
```

### 2.2 醒目

```css
[data-theme="contrast"] {
  /* 背景色阶：全部拉白，靠明度与边框对比，不做低饱和点彩 */
  --paper-base: #ffffff;
  --paper-low: #ffffff;
  --paper-lowest: #ffffff;
  --paper-inset: #f0f0f0;
  --paper-hover: #f0f0f0;

  --ink-1: #000000;
  --ink-2: #1a1a1a;
  --ink-3: #333333;
  --ink-4: #4d4d4d;

  /* 强调色直接取主色，不玩点彩 */
  --accent-celadon: #0033cc;
  --accent-celadon-hover: #002299;
  --accent-celadon-bg: #e6ecff;
  --accent-ochre: #0033cc;
  --accent-cinnabar: #cc0000;

  --sap-bg: #ffffff;
  --sap-bg-card: #ffffff;
  --sap-bg-hover: #f0f0f0;
  --sap-bg-inset: #f0f0f0;

  /* 醒目模式不能有宣纸残留：这几个档位不跟着 --paper-* 走，必须显式覆盖 */
  --sap-bg-soft: #f0f0f0;
  --sap-bg-canvas: #e6e6e6;
  --sap-bg-main: #ffffff;

  --sap-text: #000000;
  --sap-text-2: #1a1a1a;
  --sap-text-3: #333333;
  --sap-text-4: #4d4d4d;

  --sap-border: #1a1a1a;
  --sap-border-soft: #4d4d4d;

  --sap-primary: #0033cc;
  --sap-primary-hover: #002299;
  --sap-primary-soft: #e6ecff;
  --sap-link: #0033cc;

  --sap-success: #006600;
  --sap-warning: #8a5a00;
  --sap-danger: #cc0000;
}
```

### 2.3 层次靠背景色差，不靠边界线

宣纸色系的层次由**背景色差 + 间距**建立，边界线只是兜底：

- **四层背景色差**：画布（面板缝隙）`--sap-bg-canvas` → 侧栏/顶栏 `--paper-low` → 内容区 `--paper-base` → 卡片/浮层 `--paper-lowest`。明度差控制在 4%–8%。
- **静态面板不挂阴影**：面板、卡片、表格用背景色差浮起，不用重边框、不用阴影。
- **只有浮动层挂柔和阴影**：下拉、弹窗、气泡、消息盒用 `0 2px 8px rgba(46,42,36,.06)`。
- **表格**：行线用 `--sap-border-soft`（最淡一档），表头软底 `--sap-bg-soft`，行悬停 `--paper-hover`，表体透明融进面板。
- **输入类**：凹陷底 `--sap-bg-inset`，聚焦用青瓷外发光 `0 0 0 2px rgba(111,126,106,.2)`，不靠边框变色。
- **强调色克制**：青瓷绿只给主操作/选中/聚焦，赭石给次强调/链接，朱砂一个页面最多 1–2 处。

### 2.4 间距：统一 8px

```css
:root {
  /* 区块间距、父子缝隙、panel 之间：全部 8px */
  --sap-gap: 8px;

  /* 内边距（不是间距，可以分档） */
  --sap-pad: 16px;
  --sap-pad-lg: 24px;

  /* 字号 */
  --sap-font-xs: 12px;
  --sap-font-sm: 13px;
  --sap-font-md: 14px;
  --sap-font-lg: 16px;
  --sap-font-xl: 20px;

  /* 圆角 */
  --sap-radius-sm: 4px;
  --sap-radius: 6px;
  --sap-radius-lg: 8px;

  /* 布局尺寸 */
  --sap-aside-width: 232px;
  --sap-aside-width-collapsed: 64px;
  --sap-header-height: 56px;
  --sap-content-max: 1600px;
}
```

规则：
- **两个 panel 之间、父子容器之间、卡片之间**，一律 `gap: var(--sap-gap)` 或 `margin: var(--sap-gap)`，不写其他值。
- 内边距用 `--sap-pad` / `--sap-pad-lg`，不与间距混用。
- 字号只用 5 档，不写 `15px` / `17px`。
- 需要新令牌时先加到 `:root`，再在组件里引用。

## 3. 布局骨架

所有页面共用同一套骨架，不允许各页自创布局：

```text
┌─ 侧栏 232px ──────┬─ 顶栏 56px ──────────────────────────┐
│ 域（icon + 文字）  │ 项目选择 | 进入项目 | 主体 | 退出登录 │
│  子域（文字）      ├───────────────────────────────────────┤
│                   │ PageShell                             │
│                   │   标题 + 副标题        [右侧操作区]    │
│                   │   ┌─ 内容区（最大 1600px，居中）────┐  │
│                   │   │ FilterBar（可选）              │  │
│                   │   │ Panel × N（表格/卡片/表单）     │  │
│                   │   │ 分页（可选）                   │  │
│                   │   └────────────────────────────────┘  │
└───────────────────┴───────────────────────────────────────┘
```

- 侧栏宽度、顶栏高度、内容区最大宽度都取自令牌，不写死。
- **区块之间、panel 之间、父子容器之间统一 `var(--sap-gap)`（8px）**，不写其他值。
- 内容区高度 = 视口高度 − 顶栏高度，**滚动只发生在内容区内部**，侧栏与顶栏固定。
- 不允许整页出现一条从顶到底的长滚动条。

## 4. 页面参考布局

下面三种是**常见形态的参考**，不是强制模板。页面该怎么搞就怎么搞，允许组合、变体、第四种形态；判断标准是「信息密度高、路径短、不啰嗦」，不是「长得像模板」。

### 4.1 列表页

```text
PageShell（标题 + 右侧「新增」）
  FilterBar（关键词 + 筛选 + 查询/重置）
  Panel（el-table + 行内操作）
  分页（el-pagination，右对齐）
```

用在：Tasks、Requirements、Members、Feedback、Repositories、Timeline…

### 4.2 详情页

```text
PageShell（标题 + 右侧主操作）
  摘要条（关键字段横排，不用 el-card）
  Panel × N（按区块分组，每块一个标题）
  底部操作区（主操作 + 次操作，右对齐）
```

用在：TaskDetail、RequirementDetail、Review、Dashboard…

### 4.3 表单页

```text
PageShell（标题 + 右侧「保存」）
  Panel（表单分组，每组一个标题）
  底部操作区（保存 / 取消）
```

用在：Settings、Setup、LlmModels、Login…

### 4.4 查询列表必须分页

只要页面是「带查询条件的列表」，**必须用分页查询**（后端 `page` / `page_size`，前端 `el-pagination`），不允许一次性拉全量再前端过滤。

- 默认 `page_size = 10`，可选 `10 / 20 / 50 / 100`。
- 筛选条件变化时重置到第一页。
- 空结果、超时、无权限都要有明确提示，不能只显示空表。
- 例外：明确是「全量配置项」且数量恒定很少（如模型列表、角色列表）时，可以不分页，但要在代码里注明原因。

### 4.5 禁止单页无限下滚

**一个页面不允许把所有内容堆成一长条往下滚。** 有多个并列部分时，按页面逻辑用 `el-tabs` 切分。

判断标准（满足任一条就要切）：
- 首屏看不完，需要滚动才能看到第二个部分
- 页面里有 2 个以上并列主题（如「详情 / 记录 / 配置」「列表 / 对比」「概览 / 明细」）
- 单个部分展开后会把其他部分挤出视野

用法：
- 标签页放在 `PageShell` 的内容区，标题栏与右侧操作区不动。
- 当前标签写进 URL query（如 `?tab=detail`），刷新、分享、前进后退都能保持。
- 切换标签只切内容，不重新请求整页数据；每个标签按需加载。
- 标签页内部各自滚动，不带着整页滚。
- 标签数量 ≤ 5；超过就合并语义或改成左侧子导航。

反例（不允许）：
- 一页 3000px 长，从头滚到尾才看到下一个部分
- 把「列表 + 详情 + 配置」全堆在一页，靠滚动切换
- 用折叠面板代替标签页来「隐藏」并列内容

### 4.6 页面禁止重复表达

**同一个信息只在一个地方出现。** 已经在全局位置显示的，页面内不再重复。

禁止：
- 顶栏已显示项目名，页面标题、面包屑、摘要卡里再写一遍项目名
- 面包屑已写「项目 / 需求 / 详情」，页面大标题再写「需求详情」
- 同一个状态（如「已归档」）在列表行、详情页、标签页里各显示一次
- 同一组筛选条件既显示在筛选栏，又在表格上方用文字复述一遍

允许：
- 页面标题写「任务详情」——顶栏只显示项目名，不显示当前对象，不构成重复
- 跨项目列表里显示项目名——这是该行数据的必要字段

判断方法：把页面从上往下读一遍，如果某句话在当前页面已经出现过，就是重复。

## 5. 组件

### 5.1 必备组件（重做时新建）

| 组件 | 职责 | 关键 props |
|---|---|---|
| `PageShell` | 页面壳：标题、副标题、右侧操作、内容区 | `title`、`subtitle` |
| `Panel` | 面板：标题、内容、可选右侧操作 | `title`、`extra` |
| `FilterBar` | 筛选栏：输入/选择 + 查询/重置 | 通过 slot 传筛选项 |

### 5.2 现有组件（保留并统一风格）

`ActorPicker`、`EmptyState`、`StatusTag`、`IdText`、`DiffViewer`、`ProjectMetrics`、`SuggestionCard`、`TrunkQuality`、`ActionQueue`、`FeedbackDialog`、`QuickChangeDialog`

规则：
- 组件根元素不写 `margin`，外部间距由布局控制。
- 组件内部只用令牌变量，不写裸值。
- 一个组件只做一件事；超过 1000 行考虑拆（不到 1000 行不必为了行数硬拆）。

## 6. 路由与 URL

### 6.1 URL 形态

```text
项目侧  /sap-cloud/project/<域>/<子域>?project_id=<项目ID>
平台侧  /sap-cloud/platform/<域>[/<子域>]
系统页  /sap-cloud/<页>          （login / setup）
```

- **不存在顶层业务页**。以前有 `/today`、`/inbox`、`/search` 等一批顶层页，地址既不成体系
  也说不清归属，已全部归位：`today` / `inbox` 进项目侧（需要 `project_id`），
  `search` / `agents` / `workload` / `reviews` / `feedback` 进平台侧。
  旧路径在 `router.js` 末尾的 redirect 表里保留，深链不会 404。
- 只有 `login` / `setup` 这类系统页留在顶层，因为它们不属于任何一侧。
- 两级结构，不造第三级；项目 ID 一律走 query，不进路径（切项目只换参数，URL 可分享、刷新不丢项目）。
- 项目侧与平台侧的 `<域>` / `<子域>` 一律 kebab-case 英文，与目录同名。
- 新增页面必须在 `router.js` 注册并写 `meta.title`。

### 6.2 目录与 URL 一一对应（硬规则）

页面文件位置由 URL 直接决定，看到 URL 就能找到文件：

```text
URL                                     文件
/project/<域>/<子域>          →  web/src/views/project/<域>/<子域>.vue
/platform/<域>                →  web/src/views/platform/<域>/Index.vue
/platform/<域>/<子域>         →  web/src/views/platform/<域>/<子域>.vue
/login、/setup、404 等        →  web/src/views/system/<页>.vue
```

**没有 `views/global/`**：所有业务页都属于平台侧或项目侧，不存在「两边都不属于」的页面。

三处必须同源，改一处就要改另外两处：

1. **URL**：`router.js` 的 `path`
2. **目录**：`web/src/views/<侧>/<域>/<子域>.vue`
3. **导航**：`nav.js` 里域与子域的 `path` 字段（`projectNavGroups()` / `globalNavGroups()`）

**域归属变动或拆分时，三处一并调整**：
- 页面换域 → 移动文件 + 改 `router.js` 的 `path` + 改 `nav.js` 的 `path`（路由 `name` 尽量不变，`go()` 与深链都按 name 走）。
- 一个域拆成两个 → 新增目录与路由（同一组件可用 `props` 区分，如 `Trunk.vue` 的 `scope`），`nav.js` 同步加子域。
- 旧路径必须保留重定向（`router.js` 末尾的 redirect 表），不允许旧链接直接 404。

当前项目侧域（`path`）：`overview`、`requirements`、`execution`、`goals-consensus`、`design`、`delivery`、`memory`、`members`。
当前平台侧域：`overview`、`timeline`、`consensus`、`members`、`llm`、`relay`、`memory`、`setting`、
`search`、`agents`、`reviews`、`feedback`。

### 6.3 记忆域的子域 = 记忆分层（两侧一致）

「记忆」域的子域按**记忆分层的层 id** 命名，不按「总览 / 分层」这类功能名：

```text
/project/memory/overview      记忆总览（统计 + 检索 + 缺口治理）
/project/memory/<layer>       单层：instruction / working / coordination / decision /
/platform/memory/overview     跨项目总览（统计 + 全局检索）
/platform/memory/<layer>      单层（跨项目视角）
```

- 层 id 只有 9 个，由 `center/src/db/memory-layers.json` 决定；**不要在代码里硬编码层数**，层定义一律读 `GET /memory/layers`。
- 单层页面是薄壳：`views/<侧>/memory/<layer>.vue` 只挂 `components/MemoryLayerPanel.vue`（传 `layer` + `scope`），逻辑不复制九份。
- 单层页要能回答三件事：这一层的**契约**（放什么/谁写/何时读/边界/失效）、这一层的**内容清单**（`GET /memory/layer-items`）、这一层的**检索**（`GET /memory/search?layer=`）。

## 7. 导航

| 层级 | 必须有 | 可选 |
|---|---|---|
| 域（分组标题） | **icon + 文字** | 项数徽标 |
| 子域（分组下的项） | **文字** | icon |

- 域没有 icon 不算完成。
- 分组折叠状态存 `localStorage.sap.nav.groupState`。
- 导航数据在 `nav.js`，不在 `App.vue` 里硬编码。

## 8. 命名

- 类名用 BEM：Block `.kebab-case`、Element `.block__element`（只允许一层 `__`）、状态 `.is-*` / `.has-*`。
- 组件文件名用 PascalCase（`PageShell.vue`）。
- **页面文件名与 URL 子域同名、用 kebab-case**（`task-detail.vue`、`queue.vue`），与所在目录拼出完整 URL（见 §6.2）。
- JS 文件用 camelCase（`api.js`、`nav.js`）。
- 禁止 `.left1`、`.box2`、`.red-button` 这类位置/颜色/序号命名。

## 9. 请求与鉴权

- 所有请求走 `api.js` 的 `request()`，自动加 `/sap-cloud/api` 前缀与 Bearer token。
- origin 来自 `import.meta.env.VITE_CENTER_URL`，默认空（同源），不写死地址。
- 本地存储键：`sap.token`、`sap.actorId`、`sap.identity`、`sap.projectId`、`sap.nav.groupState`、`sap.login.remember`、`sap.theme`。
- 登录后必须同时设 token 与当前主体（`setCurrentActor`）。
- 错误统一用 `errorMessage(err, 兜底文案)`。

## 10. 页面是给人看的

### 10.1 显示对人是有意义的信息

页面上的每个字段都要能回答「这对用户意味着什么」。答不上来的，就不该出现在页面上。

禁止直接显示：
- 内部 ID：`prj_xxx`、`task_xxx`、`act_xxx`、`req_xxx` 及任何 UUID
- commit hash（「代码仓库」「事件时间线」这类技术页面除外）

判断方法：把字段名遮住，只看值——如果看不出它在说什么，就是无意义信息。

### 10.2 错误信息必须说人话

替代做法：
- 错误必须带中文表述，不能只给错误码
- 格式：`中文描述（错误码）`，例如「你不是项目成员，只能查看（PROJECT_MEMBER_REQUIRED）」
- 错误码用于排查，可以显示，但不能是唯一信息
- 需要标识时用 `IdText` 组件：显示短 ID，悬浮看完整，点击复制

例外：
- 「代码仓库」「事件时间线」「审计」这类技术页面可以显示 hash / ID
- 调试模式（URL 带 `?debug=1`）可以显示原始值

## 11. 禁止事项

- 不新增顶层目录（`stores/`、`lib/`、`tokens/`、`composables/` 等）。
- 页面文件不允许堆在 `views/` 根下：必须按 `views/<侧>/<域>/<子域>.vue` 与 URL 对应（见 §6.2）。
- 不在组件里裸发请求：统一走 `api.js` 封装（用 `fetch` 还是 axios 由你按需选用）。
- 不改 `web/dist/`（构建产物）。
- 不在组件里写裸色值/裸间距。
- 不在页面重复表达同一信息。
- 不在页面显示内部 ID / UUID。
- 错误信息必须带中文表述，不能只给错误码。
- **改完自行提交并推送**：`gh auth setup-git` 配好鉴权后（一次性），用 `git add` + `git commit` + `git push`，不等负责人说。
- **改完自行 build**：改完代码直接 `npm --prefix web run build`，不等负责人说。

## 12. 验证

```powershell
# 唯一必需验证（仓库根执行）
npm --prefix web run build
```

- 改完必须重新 build：Center 托管 `dist/` 静态产物，不 build 页面还是旧的。
- 本地调试：`npm --prefix web run dev`（需 Center 同时在跑）。
- 不跑 `tsc` / `eslint` / `stylelint`（项目没有这些配置）。
- 一批改完构建一次，不每改一点构建一次。
