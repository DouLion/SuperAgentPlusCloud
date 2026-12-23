# P5 需求与 UX 规格

> 状态：P5 实现基线（真实使用反馈闭环）。
> 依据：`docs/p5/P5-brief.md`、`docs/p4/P4-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`、`center/AGENTS.md`、`center/src/db/schema.sql`、`center/src/db/feedback.mjs`、`center/src/http/routes/feedback.mjs`、`center/src/auth/policy.mjs`、`mcp-center/server.mjs`、`client/src/commands/feedback.mjs`、`web/src/api.js`、`web/src/nav.js`、`web/src/router.js`。
> 范围：反馈提交、分诊、转需求、统计、浮标/页面/详情抽屉、CLI/MCP。除 `feedback_items` 外不新增领域对象；不改 Center 核心状态机；不改 `docs/memory-layers.json` 的层结构。
> 阅读方式：第 1–4 节是“谁用、长什么样、怎么走”，第 5 节是线框与状态，第 6 节是“接口还缺什么”，第 7 节是“怎么验收”，第 8 节是“需要谁拍板”，第 9–10 节是“和现有代码的差异”与“验收对照”。

---

## 0. 结论摘要

P5-brief 的方向正确（低摩擦入口、带上下文、可分诊、可转需求、可统计），但契约存在 **18 类缺口**。不补齐会让后端、CLI、MCP、前端各自猜测，最严重的是：**所有反馈端点没有鉴权**，任何人可以伪造 actor、改任意状态、把任意反馈转成需求；**项目为空时事件写不进去**；**列表 `total`/`has_more` 在 status 过滤下算错**；**转需求可重复创建、可把已拒绝反馈转成需求**；**统计的 `counts`/`by_*` 是全量而 `trend` 是 14 天**，同一页数字对不上。

1. **反馈端点无鉴权/无主体解析**：`routes/feedback.mjs` 没有 `assertCan`/`resolveRequestActor`，匿名可读全量、可改任意状态、可转需求。**P0**
2. **PATCH 的 `actor_id` 来自 body**：事件 actor 可伪造，与 P3/P4 已拍板的“事件 actor 取认证主体”冲突。**P0**
3. **POST 接受客户端 `status`/`linked_*`/`triaged_*`/`created_at`/`feedback_id`**：可伪造分诊态、回填链接、倒签时间、ID 冲突。**P0**
4. **项目为空时事件写不进去**：`events.project_id` 是 `NOT NULL`，无项目反馈没有时间线。**P0**
5. **列表 `total`/`has_more` 用未按 status 过滤的 `counts.total`**：status 过滤后 `total` 偏大、`has_more` 永远 true。**P0**
6. **转需求无幂等、无 `source_ref` 去重、无状态前置**：重复转换建多条需求；已拒绝反馈也能转。**P0**
7. **转需求 `actor_id` 回退到反馈提交人**：需求作者错位；无权限也能转。**P0**
8. **`linked_requirement_id`/`linked_task_id` 不校验存在与同项目**：悬空链接、跨项目泄漏。**P0**
9. **统计口径**：`counts`/`by_*` 全量、`trend` 窗口；时区按 UTC 分组。**P0/P1**
10. **状态机未定义**：`triaged`/`accepted`/`implemented`/`closed` 语义、允许转换未定义。**P0**
11. **严重度无判定标准**：提交人可自封 `critical`。**P0**
12. **重复反馈无 `duplicate_of`**：无法指向原反馈。P1
13. **附件无 schema/无上传端点/无大小与类型限制**：UI 无法实现。**P0/P1**
14. **隐私边界未定义**：`page_url`/`body`/`attachments` 的可见范围、保留期未定义。**P0**
15. **Agent 代提无 `on_behalf_of`**：归属不清。**P0**
16. **无幂等键/限流**：重试产生重复、可刷接口。P1
17. **错误码缺失**：前端无法分类处理。**P0**
18. **CLI/MCP 与 HTTP 契约不一致**：`source` 默认值、`actor_id` 来源、分页上限。P1

以下逐节给出可执行定义。

## 0.1 实现状态（当前）

- Web/CLI/MCP 反馈提交、反馈与迭代页、分诊、转需求、统计趋势、洞察反馈指标已落地。
- 反馈后端定向测试 19 项通过；全量 `npm test` 560 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：POST /feedback 201、GET /feedback 200、PATCH 200、convert 201、重复 convert 幂等、stats 200、insights.feedback 200。
- 未完成：附件上传、client_token 幂等、多状态筛选、浏览器端 e2e、无项目反馈的事件时间线。
- 本规格以 `P5-brief.md` 为准；§6 标注的“现状”来自当前工作区代码，实施时以本规格修正为准。
- 未完成：鉴权、状态机、幂等、统计口径、Web UI、测试。

---

## 1. 反馈提交用户故事

### 1.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **U 使用者** | 任意人员 actor（项目成员或非成员） | 用面板时遇到 bug、想提建议 | 30 秒内提完，不用填一堆字段 | 分诊流程 |
| **O 负责人** | 项目 `owner`/`direction` | 收集团队反馈，决定哪些转需求 | 1 分钟分诊，2 分钟转需求 | 提反馈的表单细节 |
| **M 项目维护者** | 项目 `owner`/`direction` 或系统管理员 | 跨项目维护反馈、处理重复与越权 | 能看全局、能软删除、能审计 | 单个页面的表单细节 |
| **V 评审者** | 项目 `reviewer` | 评审提交时发现需求/缺陷 | 在评审页顺手提反馈，能关联对象 | 全局统计 |
| **A Agent** | `actors.type='agent'` | 代表人执行时发现工具/流程问题 | 用 MCP/CLI 代提，带上下文 | 分诊/转需求 |
| **S 系统** | Center 服务 | 记录、事件、统计 | 不丢数据、可追溯 | UI |

> 治理边界：提交反馈允许 Agent（需委派）；分诊/转需求是治理动作，必须人员执行（`HUMAN_ONLY`）。

### 1.1 U 使用者

#### US-F-U1｜30 秒提一条反馈
**故事**：我在任意页面点右下角“反馈”，只填类型和标题就能提交，其余字段可后补。

**验收标准**
- AC-F-U1-1：浮标常驻右下角，距视口右/下 24px，`z-index` 高于内容、低于全局对话框；任何路由可见，包括 `/setup`。
- AC-F-U1-2：点击打开“提交反馈”对话框；`类型`（5 选 1，默认 `bug`）与 `标题`（1–200 字）为必填，其余字段可空。
- AC-F-U1-3：只填类型+标题时 `[提交]` 可用；标题空时按钮禁用并显示“请填写标题”。
- AC-F-U1-4：提交只发 1 个请求 `POST /sap-cloud/api/feedback`，body 含 `kind/title` + 自动上下文；不发空字符串字段。
- AC-F-U1-5：成功后对话框关闭，`ElMessage.success('反馈已提交 fb_xxxxxxxx')`；不需要刷新页面。
- AC-F-U1-6：从打开对话框到提交成功 ≤ 30 秒（含 1 次失败重试）。
- AC-F-U1-7：连续点击 `[提交]` 时按钮 loading 并禁用；网络重试复用同一 `client_token`（幂等键），不产生重复反馈。
- AC-F-U1-8：标题最多 200 字，输入框 `show-word-limit`；正文 8000、复现步骤 4000 同样限制。

#### US-F-U2｜自动带入上下文
**故事**：我不想手工填项目、页面、浏览器，系统自动带。

**验收标准**
- AC-F-U2-1：对话框打开时自动填 `project_id`（当前选中项目；无则空）、`actor_id`（当前主体）、`page_url`（`location.pathname + location.search`，去掉 hash）、`browser`（`navigator.userAgent` 精简为 `Chrome 131 / Windows 11`）、`app_version`（面板版本，取 `import.meta.env.VITE_APP_VERSION` 或 `window.__SAP_VERSION__`，缺省 `unknown`）。
- AC-F-U2-2：自动字段在表单中只读展示，可点“清除页面 URL”；`project_id` 可改为“无项目”。
- AC-F-U2-3：`page_url` 提交前做隐私处理：去掉 `token/access_token/api_key/password/secret` 等敏感 query 参数，长度截断 500 字符；保留 path 与其余 query。
- AC-F-U2-4：`browser` 不包含 IP、Cookie、完整 UA 之外的系统信息；`app_version` 只取版本号。
- AC-F-U2-5：无当前主体时 `actor_id` 为空，表单顶部提示“未选择主体，反馈将匿名提交”；匿名反馈仍允许提交（`optional` 模式）或提示登录（`required` 模式）。

#### US-F-U3｜失败保留输入
**故事**：网络断了或 Center 500，我填的内容不能丢。

**验收标准**
- AC-F-U3-1：提交失败时对话框不关闭，所有字段原样保留，顶部显示错误条：`错误码 + 中文说明 + [重试]`。
- AC-F-U3-2：`400` 类错误（标题超长、类型非法）在对应字段下方标红，不弹全局错误。
- AC-F-U3-3：`401/403` 显示“需要登录/无权提交”，提供 `[选择主体]`；`404 PROJECT_NOT_FOUND` 提供 `[改为无项目]`。
- AC-F-U3-4：关闭对话框时若有未提交内容，二次确认“放弃未提交的反馈？”；确认后清空。
- AC-F-U3-5：草稿写入 `localStorage['sap.feedback.draft']`（仅 kind/title/body/expected/actual/steps/tags，不含 page_url/browser），下次打开自动恢复；提交成功后清除。

#### US-F-U4｜查看我的反馈
**故事**：我提完想知道处理到哪一步。

**验收标准**
- AC-F-U4-1：反馈页有 `[我的反馈]` 快捷筛选（`actor_id=当前主体`），默认隐藏。
- AC-F-U4-2：列表行显示状态标签、类型、标题、提交时间、关联需求（若有）。
- AC-F-U4-3：详情抽屉显示处理说明、分诊人、时间、事件时间线；`rejected/duplicate` 必须显示原因。
- AC-F-U4-4：提交人只能看到自己的反馈详情，除非他是项目成员/负责人（见 §6.8）。
- AC-F-U4-5：状态变化不主动推送；页面重新进入时刷新，避免轮询。

### 1.2 O 负责人

#### US-F-O1｜看到待分诊队列
**故事**：我打开反馈页就知道有多少新反馈、哪些最紧急。

**验收标准**
- AC-F-O1-1：顶部统计卡显示 `新反馈/待分诊/已接受/已实现/已关闭` 与 `按类型` 计数；数字来自 `GET /feedback` 的 `counts`，同一响应。
- AC-F-O1-2：默认筛选 `status=new`，按 `severity DESC, created_at ASC` 排序（critical 优先、最早优先）。
- AC-F-O1-3：`critical` 行左侧红色竖条 + `严重` 标签；不只靠颜色，有文字。
- AC-F-O1-4：列表每页 20，`[加载更多]`；超过 1000 条提示用筛选缩小范围。
- AC-F-O1-5：负责人可在列表行直接 `[分诊]`，打开详情抽屉并聚焦分诊表单。
- AC-F-O1-6：无新反馈时显示空态“暂无新反馈，团队可以随手提”；不显示 0 卡片误导。

#### US-F-O2｜critical 反馈提醒
**故事**：严重问题不能淹没在列表里。

**验收标准**
- AC-F-O2-1：提交 `severity=critical` 时，反馈页顶部出现可关闭提示条“有 N 条严重反馈待处理”。
- AC-F-O2-2：`critical` 反馈在列表默认排前；分诊后仍未处理（status=new/triaged）持续提示。
- AC-F-O2-3：不发送邮件/IM 通知（P5 不引入通知渠道）；只做面板内提示。
- AC-F-O2-4：提示条可一键筛选 `severity=critical&status=new,triaged`（后端需支持多状态，见 §6.2）。

### 1.3 V 评审者

#### US-F-V1｜在评审页提反馈
**故事**：评审提交时发现“这个交互反人员”，我顺手提一条，不用离开评审页。

**验收标准**
- AC-F-V1-1：评审工作台（`/project/:id/review/:submissionId`）右上角有 `[反馈]` 按钮，打开同一提交对话框。
- AC-F-V1-2：自动带入 `page_url=/sap-cloud/project/:id/review/:submissionId`、`project_id`、`actor_id`；`tags` 自动加 `review` 与 `submission:<sub_id>`。
- AC-F-V1-3：提交后停留在评审页，不跳转；提示“反馈已提交，可在反馈与迭代页跟踪”。
- AC-F-V1-4：评审者可以提 `bug/feature/improvement/question/praise` 全部类型；不因角色限制类型。
- AC-F-V1-5：反馈与评审对象通过 `tags`/`page_url` 关联，不新增外键；详情抽屉显示“来自评审 sub_xxxxxxxx”。

#### US-F-V2｜反馈不影响评审结论
**故事**：提反馈不是打回提交，评审结论仍由评审表单决定。

**验收标准**
- AC-F-V2-1：提交反馈不改变 submission/review 状态，不写 review 事件。
- AC-F-V2-2：反馈详情不显示“评审结论”；两者只在 `page_url`/`tags` 上关联。
- AC-F-V2-3：同一评审页可提多条反馈；不合并、不去重（除非用户手动标重复）。

### 1.4 A Agent

#### US-F-A1｜代提反馈
**故事**：Agent 执行任务时发现工具/流程问题，用 MCP/CLI 代提，标明是谁的 Agent。

**验收标准**
- AC-F-A1-1：MCP `sap_create_feedback` 必填 `kind/title`，可选 `actor_id`（人员责任人）、`on_behalf_of`（Agent actor_id）、`source=mcp`；缺 Bearer 或 `command_id` 返回 `COMMAND_REQUIRED`。
- AC-F-A1-2：CLI `sap feedback --source cli --actor-id <human> --on-behalf-of <agent>`；缺 actor 时用 `SAP_ACTOR_ID`。
- AC-F-A1-3：反馈行显示“提交人 张三（Agent 审查）”；详情显示 `on_behalf_of`。
- AC-F-A1-4：Agent 提交不需要项目角色，但需要有效委派（`assertCan('feedback.submit')` 对 Agent 走 delegation）。
- AC-F-A1-5：Agent 不能调用 PATCH/convert；返回 403 `HUMAN_ACTION_REQUIRED`。
- AC-F-A1-6：Agent 提交的 `severity` 默认 `normal`；自报 `critical` 时标记 `severity_source='agent'`，需人员分诊确认。

#### US-F-A2｜只读自己的反馈
**故事**：Agent 想知道它提的反馈处理得怎样。

**验收标准**
- AC-F-A2-1：`sap_list_feedback` 支持 `actor_id`/`on_behalf_of` 过滤；只读，最多 20 条。
- AC-F-A2-2：Agent 不能读其他主体提交的反馈（除非项目成员且项目可见）。
- AC-F-A2-3：Agent 读取返回 `degraded` 标记（MCP 约定），不把失败当空。

### 1.5 非功能

#### US-F-N1｜隐私与脱敏
- AC-F-N1-1：`page_url` 去掉敏感 query；`body/steps` 提交前前端提示“请勿粘贴密钥/Token/个人信息”。
- AC-F-N1-2：详情页对 `body/steps` 中的疑似密钥（`sk-`、`Bearer `、长 hex）做掩码显示，原文只对负责人可见（见 §8 PQ7）。
- AC-F-N1-3：附件默认仅项目成员可见；跨项目读取需管理员。
- AC-F-N1-4：反馈保留期默认 2 年（与项目周期一致）；删除需管理员，删除写 `feedback.deleted` 事件（软删除 `deleted_at`，不物理删）。

#### US-F-N2｜限流与防刷
- AC-F-N2-1：同一 actor 60 秒内最多 10 次提交；超出 429 `RATE_LIMITED`。
- AC-F-N2-2：同一 `client_token` 24 小时内只创建一条；重复返回首次结果（幂等）。
- AC-F-N2-3：匿名提交同一 IP 60 秒 5 次（可选，见 §8 PQ14）。

#### US-F-N3｜窄屏与可访问性
- AC-F-N3-1：<768px 浮标缩小为 48px 圆形，只显示“反馈”图标+文字；不遮挡底部操作栏。
- AC-F-N3-2：对话框全屏（`width:100%`），字段单列；`[提交]` 固定在底部。
- AC-F-N3-3：键盘：`Esc` 关闭、`Tab` 焦点循环、`Enter` 提交（textarea 内 `Ctrl+Enter`）；浮标可 `Tab` 聚焦，`aria-label="提交反馈"`。
- AC-F-N3-4：状态/严重度不只靠颜色，有文字标签。

#### US-F-N4｜事件与审计
- AC-F-N4-1：`feedback.created` 记录提交人、类型、标题、来源、页面；`feedback.updated` 记录字段变化；`feedback.converted` 记录需求 ID。
- AC-F-N4-2：事件 actor 取认证主体，不取 body；Agent 提交时 actor=Agent，`on_behalf_of` 进 refs。
- AC-F-N4-3：项目为空时事件写入全局时间线（需 `events.project_id` 可空，见 §6.12）。
- AC-F-N4-4：事件按 `occurred_at DESC` 展示，详情抽屉显示“提交/分诊/转需求”三段。

---

## 2. 反馈分诊用户故事

### 2.0 角色与权限

| 动作 | 允许 | 拒绝 |
|---|---|---|
| 读单项目反馈 | 项目成员（owner/direction/reviewer/contributor/observer）；提交人本人 | 非成员、匿名（`required` 模式） |
| 读跨项目反馈 | 系统管理员、`observability.read` | 普通成员、Agent |
| 分诊（status/severity/note） | 项目 `owner`/`direction`；`reviewer` 只读 | 提交人、Agent、非成员 |
| 关联需求/任务 | 同上 | 同上 |
| 转需求 | 项目 `owner`/`direction` | `reviewer`、Agent、非成员 |
| 删除（软删） | 系统管理员 | 所有人（P5 不做 UI） |

> 说明：分诊是治理动作，必须人员；`HUMAN_ONLY` 增加 `feedback.triage`、`feedback.convert`。

### 2.1 状态机

| 当前 \ 目标 | new | triaged | accepted | rejected | duplicate | implemented | closed |
|---|---|---|---|---|---|---|---|
| new | — | ✓ | ✓（需 note） | ✓（需 note） | ✓（需 duplicate_of） | ✗ | ✓（需 note） |
| triaged | ✗ | — | ✓ | ✓（需 note） | ✓ | ✗ | ✓ |
| accepted | ✗ | ✗ | — | ✗ | ✗ | ✓（需 linked_task 或 note） | ✓ |
| rejected | ✓（重新打开，需 note） | ✗ | ✗ | — | ✗ | ✗ | ✓ |
| duplicate | ✗ | ✗ | ✓（改为接受，需 note） | ✗ | — | ✗ | ✓ |
| implemented | ✗ | ✗ | ✗ | ✗ | ✗ | — | ✓ |
| closed | ✓（重新打开，需 note，仅 owner） | ✗ | ✗ | ✗ | ✗ | ✗ | — |

规则：
- 所有转换写 `feedback.updated`，reason 含 `status=old→new` 与 note。
- `rejected/duplicate/closed` 必须 `resolution_note` 非空（1–2000）。
- `implemented` 建议 `linked_task_id` 非空或 note 说明“已随任务 task_x 完成”。
- `accepted` 不要求立刻有需求；可以只是“确认要做”。
- 非法转换返回 409 `FEEDBACK_STATUS_TRANSITION_INVALID`。
- 并发：`PATCH` 带 `expected_updated_at`，不匹配 409 `FEEDBACK_CONFLICT`（P5 可先记录，P6 强制）。

### 2.2 严重度定义

| 级别 | 判定 | 示例 | 响应目标 |
|---|---|---|---|
| `critical` | 核心流程不可用、数据丢失/错乱、权限越权、面板完全打不开 | 评审确认后状态回滚；反馈转需求创建到错误项目；未授权可改他人反馈 | 1 个工作日内分诊 |
| `high` | 主要功能明显受损、有绕过但很痛 | 评审列表分页重复；洞察数字与今日页不一致；转需求失败 | 3 个工作日内分诊 |
| `normal` | 一般缺陷/建议 | 文案错别字；加载更多体验差；想要导出 | 下个迭代 |
| `low` | 外观/文案/边缘体验 | 颜色不统一；提示语生硬 | 有空再做 |

规则：
- 提交人自报 `severity`，默认 `normal`；分诊可改，改动写事件。
- `critical` 只能由负责人/管理员确认；提交人自报 `critical` 时标记 `severity_source='reporter'`，分诊后改 `severity_source='triager'`。
- 严重度不改状态；`critical` 不自动 `accepted`。

### 2.3 US-TR1｜1 分钟分诊
**故事**：我打开一条新反馈，30 秒内判类型/严重度，60 秒内给出状态。

**验收标准**
- AC-TR1-1：详情抽屉顶部显示：类型、严重度、状态、提交人、时间、页面、来源、标签；正文/期望/实际/步骤完整。
- AC-TR1-2：分诊表单固定 4 项：`状态`（7 选 1）、`严重度`（4 选 1）、`处理说明`（1–2000，拒绝/重复/关闭必填）、`关联需求/任务`（搜索选择，可空）。
- AC-TR1-3：默认值：状态=`triaged`，严重度=当前值，说明空，关联空；负责人只需点 `[保存分诊]` 即完成“看过并分级”。
- AC-TR1-4：保存发 1 个 `PATCH /feedback/:id`，body 只含变更字段（不含 `actor_id`，见 §6.4）；成功后抽屉标题旁状态标签立即更新。
- AC-TR1-5：从打开抽屉到保存成功 ≤ 60 秒（含 1 次校验失败）。
- AC-TR1-6：保存失败保留表单，错误条显示 `code + message`；`409` 提示“已被他人更新，已刷新最新内容”并重新拉详情。
- AC-TR1-7：`[保存并下一条]`：保存后自动打开队列下一条 `new`，不返回列表。
- AC-TR1-8：分诊不改变 `created_at`；`triaged_by/triaged_at` 取认证主体与服务器时间。

### 2.4 US-TR2｜标记重复
**故事**：这条反馈别人已经提过，我标重复并指向原反馈。

**验收标准**
- AC-TR2-1：状态选 `duplicate` 时，出现必填 `重复于` 搜索（`GET /feedback?q=&project_id=`），选择目标 `fb_id`。
- AC-TR2-2：不能选择自己；不能形成环（A→B→A）；校验失败 400 `FEEDBACK_DUPLICATE_INVALID`。
- AC-TR2-3：保存后 `duplicate_of` 字段写入，`resolution_note` 自动追加“重复于 fb_xxxxxxxx”。
- AC-TR2-4：列表行显示“重复于 fb_xxxxxxxx”；详情显示原反馈标题与状态。
- AC-TR2-5：原反馈被删除时，重复关系保留（软删除），显示“原反馈已删除”。

### 2.5 US-TR3｜关联需求/任务
**故事**：这条反馈对应一个已有需求/任务，我关联起来，避免重复转。

**验收标准**
- AC-TR3-1：关联选择器调用 `GET /requirements?project_id=` 与 `GET /tasks?project_id=`；显示 ID + 标题 + 状态。
- AC-TR3-2：只能关联同项目对象；跨项目 400 `FEEDBACK_LINK_SCOPE_INVALID`。
- AC-TR3-3：对象不存在 404 `FEEDBACK_LINK_NOT_FOUND`。
- AC-TR3-4：关联后详情显示需求/任务卡片（ID、标题、状态、深链）；列表行显示“→ req_xxxxxxxx”。
- AC-TR3-5：解除关联清空字段，写事件 `feedback.updated`（`linked_requirement_id=null`）。
- AC-TR3-6：关联需求不改变反馈状态；关联任务不改变任务状态。

### 2.6 US-TR4｜拒绝/关闭必须写原因
**故事**：我不能无声地拒绝一条反馈。

**验收标准**
- AC-TR4-1：状态选 `rejected/closed` 时，`处理说明` 必填，未填时 `[保存]` 禁用并提示。
- AC-TR4-2：说明最多 2000 字；保存后列表行显示“拒绝：<前 40 字>”。
- AC-TR4-3：`closed` 与 `rejected` 的区别在 UI 文案：`rejected`=“不打算做”，`closed`=“已处理/无需处理”；两者都算终态。
- AC-TR4-4：`rejected` 后可重新打开为 `new`（需 owner，说明必填）；`closed` 同理。

### 2.7 US-TR5｜重新打开
**故事**：后来发现拒绝错了，我可以重新打开。

**验收标准**
- AC-TR5-1：`rejected/closed/duplicate` 行有 `[重新打开]`，仅 owner/direction 可见。
- AC-TR5-2：打开确认弹窗，必填说明；确认后 `status=new`，保留原 `resolution_note` 到事件 reason。
- AC-TR5-3：重新打开写 `feedback.updated`，reason 含 `reopened: old→new`。
- AC-TR5-4：`implemented` 不能重新打开；如需返工，新建反馈或评论（P5 不做评论）。

### 2.8 US-TR6｜跨项目维护
**故事**：项目维护者要处理重复、越权、垃圾反馈，但不想进每个项目。

**验收标准**
- AC-TR6-1：系统管理员/维护者在反馈页可切“全部项目”，看到跨项目列表与统计。
- AC-TR6-2：跨项目列表显示项目名；可按项目分组。
- AC-TR6-3：维护者可软删除垃圾反馈（`[删除]` 二次确认 + 必填原因），写 `feedback.deleted`。
- AC-TR6-4：维护者不能代替项目负责人做“接受/转需求”的业务判断；只能处理治理问题（重复、垃圾、越权）。
- AC-TR6-5：跨项目读需 `observability.read` 或管理员；普通成员 403。

### 2.9 分诊队列与排序
- 默认：`status=new`，`severity` 权重 `critical=4, high=3, normal=2, low=1` 降序，再 `created_at ASC`。
- 支持 `[只看我的项目]`、`[全部项目]`（管理员）。
- 支持按 `source`、`page_url`、`tags` 筛选（P5 列表接口需补 `source`/`tag` 参数，见 §6.2）。
- 队列不引入 SLA 计时（P5 不做反馈 SLA）；只做严重度排序。

### 2.10 非功能
- 并发分诊：最后写入胜出，但事件保留两次变更；建议 `expected_updated_at` 乐观锁（P5 可先记录，P6 强制）。
- 分诊动作不写 EntireContext；只写 Center `events`。
- 分诊不触发通知（P5 不做）。

---

## 3. 反馈转需求用户故事

### 3.0 边界原则
- 转需求是**用户动作**，不是自动流程；AI 只能生成建议文本，不能调用 convert。
- 转需求创建的是**需求草稿**（`status='submitted'`），不自动评估、不自动确认、不自动建任务。
- 来源必须保留：`source_ref='feedback:fb_x'` + `source_snapshot`（见 §3.2）。
- 证据必须保留：反馈原文、上下文、提交人、时间、严重度、页面、标签、附件引用。
- 转换必须幂等：同一反馈最多转一次；重复调用返回首次结果或 409。

### 3.1 US-C1｜2 分钟转需求
**故事**：我确认这条反馈值得做，点一下转成需求，不用重新抄一遍。

**验收标准**
- AC-C1-1：详情抽屉底部有 `[转为需求]` 主按钮；仅 owner/direction 可见；`rejected/duplicate` 状态禁用并提示“先重新打开或改为接受”。
- AC-C1-2：点击打开确认弹窗，预填：`项目`（反馈项目；无项目则必选）、`类型`（按映射：bug→bug、feature→feature、improvement→optimization、question→other、praise→other）、`原始文本`（标题+正文，可编辑）、`来源`（只读“反馈 fb_xxxxxxxx”）。
- AC-C1-3：弹窗顶部固定提示“转需求只创建需求草稿（submitted），不会自动确认；确认仍需走需求评估流程”。
- AC-C1-4：确认只发 1 个 `POST /feedback/:id/convert`，body 含 `project_id/kind/raw_text`；成功后弹窗显示“已创建需求 req_xxxxxxxx” + `[查看需求]` + `[关闭]`。
- AC-C1-5：反馈行 `linked_requirement_id` 立即回填，状态从 `new/triaged` 变 `accepted`；列表无需刷新。
- AC-C1-6：从点击到需求创建成功 ≤ 120 秒（含编辑原文与 1 次失败重试）。
- AC-C1-7：连续点击时按钮 loading 并禁用；网络重试复用 `client_token`，不创建第二条需求。
- AC-C1-8：创建失败（项目不存在/类型非法）保留弹窗输入，错误条显示 `code + message`。

### 3.2 US-C2｜来源保留
**故事**：需求里必须能看到它来自哪条反馈，原文不能丢。

**验收标准**
- AC-C2-1：需求 `source_ref` 固定 `feedback:<feedback_id>`；同一反馈重复转换时先查 `source_ref`，已存在则返回已有需求（200）而不是新建。
- AC-C2-2：需求 `source_snapshot`（新增 TEXT JSON，见 §6.5）保存转换瞬间的：`feedback_id/title/body/expected/actual/steps/page_url/browser/app_version/severity/status/source/tags/attachments/actor_id/created_at`。
- AC-C2-3：需求详情“来源”区显示：反馈 ID（深链）、提交人、提交时间、页面、严重度、标签；点击可打开反馈详情抽屉（同源）。
- AC-C2-4：反馈后续被编辑/分诊，不改变已创建需求的 `source_snapshot`；需求保留转换时原文。
- AC-C2-5：需求 `raw_text` 可编辑，但编辑不覆盖 `source_snapshot`；`source_snapshot` 只读。
- AC-C2-6：CLI/MCP 转需求同样写 `source_ref` 与 `source_snapshot`；不允许只写 `source_ref`。

### 3.3 US-C3｜证据保留
**故事**：转需求时，反馈的上下文和附件要一起带过去。

**验收标准**
- AC-C3-1：转换时把 `attachments` 复制到需求 `attachments`（引用同一附件 ID，不复制文件）。
- AC-C3-2：需求详情显示“来自反馈的附件 N 个”；点击可预览/下载（需权限）。
- AC-C3-3：`page_url` 与 `browser` 写入 `source_snapshot`，需求详情可展开“环境信息”。
- AC-C3-4：`events` 写 `feedback.converted`，`refs=[requirement_id]`；需求时间线显示“来自反馈 fb_xxxxxxxx”。
- AC-C3-5：不把反馈正文复制进需求 `raw_text` 之外的字段（避免双份维护）；`raw_text` 是给用户看的草稿，`snapshot` 是证据。

### 3.4 US-C4｜确认边界
**故事**：转需求不等于确认需求，更不能自动建任务。

**验收标准**
- AC-C4-1：转换创建的需求 `status='submitted'`；`final_level` 为空；不写 `assessments`/`decisions`。
- AC-C4-2：需求列表显示“来源：反馈”标签；评估/确认仍走正常需求流程。
- AC-C4-3：转换不自动创建任务；`linked_task_id` 只能由分诊手动关联。
- AC-C4-4：Agent 调用 convert 返回 403 `HUMAN_ACTION_REQUIRED`；CLI 以人员 token 调用才允许。
- AC-C4-5：转换不改变反馈的 `severity`；反馈状态最多到 `accepted`，不会自动 `implemented`。
- AC-C4-6：已 `implemented/closed` 的反馈不能转换（409 `FEEDBACK_STATE_FORBIDS_CONVERT`），除非先重新打开。

### 3.5 US-C5｜双向链接
**故事**：从需求能回到反馈，从反馈能到需求。

**验收标准**
- AC-C5-1：反馈详情显示 `linked_requirement` 卡片（ID、标题、状态、深链）。
- AC-C5-2：需求详情显示“来源反馈”卡片（ID、标题、状态、提交人、深链）。
- AC-C5-3：列表行显示 `→ req_xxxxxxxx`；需求列表显示“来源：fb_xxxxxxxx”。
- AC-C5-4：深链在刷新后可用；跨项目时显示项目名。
- AC-C5-5：解除反馈关联需求（PATCH `linked_requirement_id=null`）不删除需求；需求 `source_ref` 保留，显示“来源反馈已解除关联”。

### 3.6 US-C6｜转换失败处理
**故事**：转换失败不能留下半条需求。

**验收标准**
- AC-C6-1：项目不存在 404 `PROJECT_NOT_FOUND`；类型非法 400 `REQUIREMENT_KIND_INVALID`；反馈不存在 404 `FEEDBACK_NOT_FOUND`。
- AC-C6-2：需求创建与反馈更新在同一事务；失败回滚，不出现“需求已建但反馈未回填”。
- AC-C6-3：重复转换返回 200 + 已有需求（幂等），或 409 `FEEDBACK_ALREADY_CONVERTED`（二选一，推荐 200 幂等）。
- AC-C6-4：`project_id` 为空且反馈无项目 → 400 `PROJECT_REQUIRED`；弹窗要求选择项目。
- AC-C6-5：`actor_id` 缺失 → 400 `ACTOR_REQUIRED`；不允许回退到反馈提交人。

### 3.7 非功能
- 转换事务：`BEGIN IMMEDIATE`；先查 `source_ref`，再建需求，再更新反馈，再写事件。
- 转换不写 EntireContext；需求是 Center 业务记录。
- 转换后反馈 `updated_at` 更新；`triaged_by/triaged_at` 若为空则填转换人/时间。

---

## 4. 反馈统计用户故事

### 4.0 口径总则
- **时间窗**：`days` 默认 14，最大 90；只影响 `trend`；`counts/by_kind/by_severity/by_source/by_page` 默认**全量**，除非显式 `window=days`（见 §8 PQ4）。
- **时区**：所有日期按**服务器本地时区**（`Asia/Shanghai`，由 `TZ` 环境变量固定）分组；`created_at` 存 UTC ISO，展示按本地时区转换。
- **去重**：按 `feedback_id` 计数；软删除不计入。
- **空值**：计数 0；比率/均值 null；空数组 `[]`。
- **快照**：同一响应内所有数字同一 `generated_at`；不保证跨请求一致。
- **范围**：`project_id=all` 或省略 = 跨项目；单项目只该项目；项目不存在 404。

### 4.1 US-ST1｜30 秒看懂趋势
**故事**：我打开反馈页，一眼看出最近两周反馈是变多还是变少、哪天最多。

**验收标准**
- AC-ST1-1：反馈页顶部显示 14 天柱状图（CSS 柱，不用图表库）；每根柱上方 hover 显示 `日期 + 条数`；今天高亮。
- AC-ST1-2：图上方一行摘要：“近 14 天 12 条，日均 0.9 条，峰值 12-18（3 条）”；与 `trend` 数据一致。
- AC-ST1-3：柱状图下方显示 `按类型` 与 `按来源` 两个横向条形（CSS），各 5 项以内；点击某类型筛选列表。
- AC-ST1-4：空数据时显示“近 14 天暂无反馈”，柱高为 0 但不显示 0 标签。
- AC-ST1-5：切换 `days`（7/14/30/90）只发 1 个 `GET /feedback/stats?days=`，URL 同步 `?days=30`；刷新保持。
- AC-ST1-6：从打开页面到看懂趋势 ≤ 30 秒；1366×768 首屏可见摘要 + 柱状图 + 两个分布。
- AC-ST1-7：趋势图不引入 ECharts/Chart.js；只用 CSS `height` 百分比 + `title` 属性。

### 4.2 US-ST2｜按类型/状态/严重度
**故事**：我想知道反馈主要是 bug 还是建议，严重的多不多。

**验收标准**
- AC-ST2-1：`按类型` 显示 5 类计数与占比；`按状态` 显示 7 类计数；`按严重度` 显示 4 级计数。
- AC-ST2-2：占比 = 该类计数 / `counts.total`；`total=0` 时显示 `—`，不显示 0%。
- AC-ST2-3：点击某类/某状态/某严重度，列表筛选对应值；URL 同步 `kind=/status=/severity=`。
- AC-ST2-4：`counts` 与 `by_kind` 的总数必须一致（同一筛选范围）；不一致时页面显示“数据不一致，请刷新”（防御性）。
- AC-ST2-5：`critical` 数量 > 0 时，严重度条用红色 + 文字“严重 N”；不只靠颜色。
- AC-ST2-6：类型/状态/严重度的中文文案：缺陷/新需求/改进/疑问/表扬；新反馈/已分诊/已接受/已拒绝/重复/已实现/已关闭；低/中/高/严重。

### 4.3 US-ST3｜按页面/来源
**故事**：我想知道哪个页面反馈最多，大家从哪提的。

**验收标准**
- AC-ST3-1：`按页面 Top 5` 显示页面路径（去掉 query 噪声，见 §6.6）与计数；点击筛选该页面。
- AC-ST3-2：`按来源` 显示 web/cli/mcp/api 四类计数；点击筛选。
- AC-ST3-3：页面路径过长时中间省略，hover 显示完整路径；不换行。
- AC-ST3-4：`page_url` 为空的反馈归入“未记录页面”；不丢计数。
- AC-ST3-5：来源为空的旧数据显示“未知”；不显示 0。
- AC-ST3-6：Top 5 之外显示“其他 N 条”；不截断总数。

### 4.4 US-ST4｜下钻到列表
**故事**：看到某个数字异常，我想直接看是哪些反馈。

**验收标准**
- AC-ST4-1：所有统计块可点击，跳转到 `/feedback?kind=&status=&severity=&source=&page_url=&days=`；列表保留筛选。
- AC-ST4-2：列表顶部显示“筛选自统计：类型=缺陷，近 14 天”；提供 `[清除筛选]`。
- AC-ST4-3：下钻不重新计算统计；列表 `counts` 仍按当前筛选范围。
- AC-ST4-4：深链刷新可用；跨项目时显示项目筛选。
- AC-ST4-5：统计与列表数字不一致时，以列表 `counts` 为准，并在页面提示“统计快照生成于 HH:mm”。

### 4.5 指标定义表

| 字段 | 定义 | 范围 | 空值 | 备注 |
|---|---|---|---|---|
| `counts.new` | status=new 的条数 | 全量（或 project） | 0 | 不含软删除 |
| `counts.total` | 所有状态条数 | 同上 | 0 | 与 by_kind 总和一致 |
| `by_kind.*` | 按 kind 分组 | 同上 | 0 | 5 类齐全 |
| `by_severity.*` | 按 severity 分组 | 同上 | 0 | 4 级齐全 |
| `by_source.*` | 按 source 分组 | 同上 | 0 | 4 类齐全 |
| `by_page[]` | 按 page_url 分组 Top 20 | 同上 | [] | 去掉敏感 query；空归“未记录页面” |
| `trend[]` | 按本地日期分组，最近 days 天 | days 窗口 | 每天 0 | 含今天；时区固定 |
| `generated_at` | 响应时间 | — | 必有 | 同一响应一致 |

### 4.6 非功能
- 统计查询单次 ≤ 200ms（1 万条内）；`by_page`/`trend` 走索引或预聚合。
- 不引入缓存（P5）；`generated_at` 让前端知道快照时点。
- 统计只读，不写 events。
- 跨项目统计需管理员；普通成员只能看自己项目。

---

## 5. 线框

### 5.1 反馈页（≥1200px）

```text
┌─ /sap-cloud/feedback?project_id=all&status=new ──────────────────────────────────────────────┐
│ 反馈与迭代   新反馈 3   待分诊 2   已接受 4   已实现 1   已关闭 1         [我的反馈] [导出]   │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 近 14 天 12 条 · 日均 0.9 · 峰值 12-18（3）                     [7 天][14 天][30 天][90 天]  │
│ ▁▂▃▅▂▁▃▅▄▂▁▃▅  （CSS 柱状，hover 显示日期+条数）                                              │
│ 按类型：缺陷 6 ▓▓▓▓▓▓  新需求 3 ▓▓▓  改进 2 ▓▓  疑问 1 ▓  表扬 0                              │
│ 按来源：web 9 ▓▓▓▓▓▓▓▓▓  cli 2 ▓▓  mcp 1 ▓  api 0                                            │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 项目 [全部 ▾] 类型 [全部 ▾] 状态 [新反馈 ▾] 严重度 [全部 ▾] 来源 [全部 ▾] [关键词 🔍] [重置] │
├────┬──────────────────────┬────────┬────────┬──────────┬──────────┬──────────┬───────────────┤
│    │ 标题                  │ 类型   │ 状态   │ 严重度   │ 项目     │ 提交人   │ 时间 / 关联    │
├────┼──────────────────────┼────────┼────────┼──────────┼──────────┼──────────┼───────────────┤
│ ●  │ 评审列表加载更多重复  │ 缺陷   │ 新反馈 │ 高       │ 项目A    │ 张三     │ 12-22 09:10   │
│    │                      │        │        │          │          │          │ → req_ab12cd34 │
├────┼──────────────────────┼────────┼────────┼──────────┼──────────┼──────────┼───────────────┤
│    │ 洞察数字和今日页不一致│ 缺陷   │ 已分诊 │ 严重 ⚠   │ 项目A    │ 李四     │ 12-21 18:40   │
│    │                      │        │        │          │          │          │ 重复于 fb_…    │
├────┼──────────────────────┼────────┼────────┼──────────┼──────────┼──────────┼───────────────┤
│    │ 想要导出反馈 CSV      │ 新需求 │ 已接受 │ 中       │ 项目B    │ 王五     │ 12-20 10:02   │
└────┴──────────────────────┴────────┴────────┴──────────┴──────────┴──────────┴───────────────┘
│ 已加载 20 / 128 条                                                         [加载更多]        │
│ 提示：分页最多 1000 条；超过请用筛选缩小范围。                                                  │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 浮标 + 提交对话框

```text
                        任意页面右下角
                        ┌──────────┐
                        │ 💬 反馈  │  ← 24px from right/bottom, z-index 2000
                        └──────────┘

┌─ 提交反馈 ───────────────────────────────────────────────────────────────┐
│ 类型  [缺陷 ▾]      严重度 [中 ▾]                                         │
│ 标题  [评审列表加载更多后重复一行                              ] 0/200     │
│ 详细描述 [                                                              ] │
│          [                                                              ] │
│ 期望     [                                                              ] │
│ 实际     [                                                              ] │
│ 复现步骤 [1. 打开评审列表                                               ] │
│          [2. 点击加载更多                                               ] │
│ 标签     [review-list] [pagination] [+ 添加]                              │
│ 上下文   项目：项目A   页面：/sap-cloud/project/prj_x/reviews   [清除]     │
│          主体：张三   浏览器：Chrome 131 / Windows 11   版本：0.1.0        │
│ 提示：请勿粘贴密钥、Token 或个人信息；页面 URL 会自动去掉敏感参数。        │
│                                                    [取消]  [提交反馈]     │
└──────────────────────────────────────────────────────────────────────────┘
```

### 5.3 详情抽屉（右侧 560px）

```text
┌─ 反馈 fb_ab12cd34 ───────────────────────────────────── [×] ─────────────┐
│ 缺陷 · 高 · 新反馈        提交人 张三 · 12-22 09:10 · 来源 web           │
│ 项目 项目A   页面 /sap-cloud/project/prj_x/reviews                       │
├──────────────────────────────────────────────────────────────────────────┤
│ 标题：评审列表加载更多后重复一行                                          │
│ 详细描述：点击加载更多后第 2 页出现第 1 页最后一行                        │
│ 期望：不重复    实际：重复一行                                            │
│ 复现步骤：1. 打开评审列表 2. 点击加载更多                                 │
│ 标签：review-list  pagination                                             │
│ 环境：Chrome 131 / Windows 11 · 0.1.0                                     │
├──────────────────────────────────────────────────────────────────────────┤
│ 分诊                                                                     │
│ 状态 [已分诊 ▾]  严重度 [高 ▾]                                            │
│ 处理说明 [确认是分页 offset 边界问题                                     ] │
│ 关联需求 [req_ab12cd34 评审列表分页修复 ▾]  关联任务 [—]                  │
│                                                    [保存分诊] [保存并下一条]│
├──────────────────────────────────────────────────────────────────────────┤
│ 事件                                                                     │
│ ● 12-22 09:10  张三 提交反馈（web）                                      │
│ ● 12-22 09:32  李四 分诊：status=new→triaged；severity=normal→high       │
│ ● 12-22 10:05  李四 转为需求 req_ab12cd34                                │
├──────────────────────────────────────────────────────────────────────────┤
│                                                    [转为需求] [关闭]      │
└──────────────────────────────────────────────────────────────────────────┘
```

### 5.4 转需求确认弹窗

```text
┌─ 转为需求 ───────────────────────────────────────────────────────────────┐
│ 将创建需求草稿（submitted），不会自动确认；确认仍需走需求评估流程。        │
│ 项目   [项目A ▾]                                                         │
│ 类型   [缺陷 ▾]                                                          │
│ 原始文本 [评审列表加载更多后重复一行                                      ]│
│          [点击加载更多后第 2 页出现第 1 页最后一行                        ]│
│ 来源   反馈 fb_ab12cd34（只读）                                          │
│ 附件   2 个（截图、日志）                                                │
│                                                    [取消]  [创建需求]     │
└──────────────────────────────────────────────────────────────────────────┘
成功：已创建需求 req_ab12cd34   [查看需求] [关闭]
```

### 5.5 窄屏（<768px）

```text
┌─ 反馈与迭代 ─────────────┐
│ 新 3  待分诊 2  已接受 4 │  ← 横向滚动统计卡
│ 近 14 天 12 条  [14 天▾] │
│ ▁▂▃▅▂▁▃▅▄▂▁▃▅            │
│ [筛选 ▾]                 │
│ ┌──────────────────────┐ │
│ │ 评审列表加载更多重复  │ │
│ │ 缺陷 · 高 · 新反馈    │ │
│ │ 项目A · 张三 · 09:10 │ │
│ └──────────────────────┘ │
│ …                        │
└──────────────────────────┘
浮标：48px 圆形，右下角 16px
```

### 5.6 页面状态矩阵

| 页面 | 加载 | 空 | 失败 | 无权限/状态不允许 |
|---|---|---|---|---|
| 反馈页 | 统计卡 `—` + 列表骨架 8 行 | 四种空态：无反馈/无新反馈/筛选无结果/无项目 | 顶部错误条 + `code` + `[重试]`，保留筛选 | 只读视图 + “只有负责人可分诊/转需求” |
| 提交对话框 | 上下文加载中 `—` | 无项目时项目显示“无项目” | 字段错误标红；全局错误条 | 未登录提示 `[选择主体]` |
| 详情抽屉 | 骨架 6 行 | 不适用 | 错误条 + `[重试]` | 只读；分诊表单隐藏 |
| 转需求弹窗 | 按钮 loading | 不适用 | 保留输入 + 错误条 | 无项目时项目必选 |

---

## 6. API 契约评审

### 6.0 总体问题清单

| 编号 | 端点/对象 | 问题 | 影响 | 优先级 |
|---|---|---|---|---|
| FB1 | 所有 `/feedback*` | 无 `assertCan`/无主体解析 | 任何人可读全量、可改任意状态、可转需求 | **P0** |
| FB2 | `PATCH /feedback/:id` | `actor_id` 来自 body，事件 actor 可伪造 | 审计失真，与 P3/P4 决定冲突 | **P0** |
| FB3 | `POST /feedback` | 接受客户端 `status/linked_*/triaged_by/triaged_at/created_at/feedback_id` | 可伪造分诊态、回填链接、倒签时间、ID 冲突 | **P0** |
| FB4 | `feedback.created` | `events.project_id NOT NULL`，无项目反馈不写事件 | 匿名/无项目反馈无时间线 | **P0** |
| FB5 | `GET /feedback` | `total/has_more` 用未按 status 过滤的 `counts.total` | status 过滤后 `total` 偏大、`has_more` 永远 true | **P0** |
| FB6 | `POST /feedback/:id/convert` | 无幂等、无 `source_ref` 去重、无状态前置 | 重复转换建多条需求；已拒绝反馈也能转 | **P0** |
| FB7 | `convert` | `actor_id` 回退到反馈提交人 | 需求作者错位；无权限也能转 | **P0** |
| FB8 | `PATCH` | `linked_requirement_id/linked_task_id` 不校验存在/同项目 | 悬空链接、跨项目泄漏 | **P0** |
| FB9 | `GET /feedback/stats` | `counts/by_*` 全量，`trend` 窗口；时区 UTC | 同一页数字口径不一致；跨时区日期错 | **P0** |
| FB10 | 状态机 | 无允许转换表；`triaged/accepted/implemented/closed` 语义未定义 | 前端各自猜；可 closed→new | **P0** |
| FB11 | `severity` | 无判定标准；提交人可自封 critical | 分诊优先级失真 | **P0** |
| FB12 | `duplicate` | 无 `duplicate_of` 字段 | 无法指向原反馈 | P1 |
| FB13 | `attachments` | 无 schema、无上传端点、无大小/类型限制 | UI 无法实现；可存任意字符串 | **P0** |
| FB14 | 隐私 | `page_url/body/attachments` 可见范围、保留期未定义 | 越权读、敏感信息泄漏 | **P0** |
| FB15 | Agent | 无 `on_behalf_of`；`actor_id` 归属不清 | Agent 代提无法追溯责任人 | **P0** |
| FB16 | 幂等/限流 | HTTP POST 无 `client_token`；无限流 | 重试重复、刷接口 | P1 |
| FB17 | 错误码 | 无 `FEEDBACK_*`/`AUTH_*`/`FORBIDDEN` 清单 | 前端无法分类处理 | **P0** |
| FB18 | CLI/MCP | `source` 默认值、`actor_id` 来源、分页上限与 HTTP 不一致 | 三端行为不一致 | P1 |

### 6.1 提交 `POST /feedback`

**现状（代码事实）**
```text
POST /sap-cloud/api/feedback
→ createFeedback(db, body)
→ kind/title 必填；project_id/actor_id 可空但存在性校验
→ 接受客户端 status（默认 new）、linked_requirement_id、linked_task_id、
  triaged_by、triaged_at、resolution_note、created_at、feedback_id
→ 写 feedback.created（仅当 project_id 非空）
→ 返回完整行
```

**建议契约**
```http
POST /sap-cloud/api/feedback
Authorization: Bearer <token>        # optional 模式可省；required 模式必填
Content-Type: application/json

{
  "client_token": "uuid-v4",
  "kind": "bug",
  "title": "评审列表加载更多后重复一行",
  "body": "...",
  "expected": "...",
  "actual": "...",
  "steps": "...",
  "project_id": "prj_x",
  "actor_id": "act_x",
  "on_behalf_of": "act_agent",
  "page_url": "/sap-cloud/project/prj_x/reviews",
  "browser": "Chrome 131 / Windows 11",
  "app_version": "0.1.0",
  "severity": "normal",
  "source": "web",
  "tags": ["review-list"],
  "attachments": []
}
```

规则：
- 服务端强制 `status='new'`；拒绝客户端传入的 `status/linked_*/triaged_*/resolution_note/created_at/feedback_id`，返回 400 `FEEDBACK_FIELD_FORBIDDEN`（避免静默忽略）。
- `actor_id` 必须等于认证主体；Agent 提交时 `actor_id=Agent`、`on_behalf_of=人员责任人`；人员传 `on_behalf_of` 400。
- `client_token` 必填（HTTP 也要求）；24 小时内同一 token 返回首次结果，不重复写。
- `source` 由服务端按入口推断（web/cli/mcp/api），客户端传值与入口不符时 400 `FEEDBACK_SOURCE_MISMATCH`（或忽略，见 §8）。
- `tags` 最多 10 个，每个 1–40 字；`attachments` 见 §6.13。
- 写 `feedback.created`；无项目时写全局事件（需 FB4 修复）。
- 返回 201 + 完整行；重复 `client_token` 返回 200 + 已有行 + `deduplicated=true`。

### 6.2 列表 `GET /feedback`

**现状**
```text
GET /feedback?project_id=&kind=&status=&severity=&actor_id=&q=&limit=&offset=
→ total = counts.total（未按 status 过滤）
→ has_more = offset + items.length < counts.total
→ items 按 created_at DESC, feedback_id DESC
```

**建议契约**
```http
GET /sap-cloud/api/feedback?project_id=all&kind=bug&status=new&severity=high
  &source=web&tag=review&page_url=/sap-cloud/project/prj_x/reviews
  &q=分页&limit=20&offset=0
```
返回：
```json
{
  "total": 3,
  "filtered_total": 3,
  "limit": 20,
  "offset": 0,
  "has_more": false,
  "truncated": false,
  "counts": { "new": 3, "triaged": 2, "accepted": 4, "rejected": 1, "duplicate": 0, "implemented": 1, "closed": 1, "total": 12 },
  "items": [ { "feedback_id": "fb_x", "kind": "bug", "title": "...", "status": "new", "severity": "high", "project_name": "项目A", "actor_name": "张三", "created_at": "ISO", "linked_requirement_id": null } ]
}
```
规则：
- `total` = 当前**全部筛选（含 status）**的条数；`filtered_total` 与 `total` 同值（保留字段兼容）。
- `counts` 不受 `status` 影响，受其他筛选影响（与 brief 一致）；`counts.total` 是未按 status 的总数。
- `has_more = offset + items.length < total`；`truncated = total > 1000`。
- 新增 `source`、`tag`、`page_url`、`on_behalf_of` 过滤；`status` 支持逗号分隔多值（`new,triaged`）。
- `limit` 默认 20、最大 50；`offset` 最大 1000；`offset>1000` 400 `FEEDBACK_OFFSET_OUT_OF_RANGE`。
- 列表项只返回摘要字段（不含 `body/steps/expected/actual`），减少 payload；详情再取。
- 排序：`created_at DESC, feedback_id DESC`；分诊队列用 `severity_rank DESC, created_at ASC`（新增 `sort=severity`）。
- 跨项目读需权限（§6.8）；项目不存在 404。

### 6.3 详情 `GET /feedback/:id`

**现状**：返回完整行 + events + project_name + actor_name + linked_requirement + linked_task。

**建议**：
- 增加 `can_triage`、`can_convert`、`can_reopen` 布尔（按 viewer 权限），前端不用自己算。
- `linked_requirement` 只返回摘要（ID/标题/状态/项目），不返回整行，避免跨项目泄漏。
- `events` 按 `occurred_at DESC`；无项目反馈也能返回全局事件。
- 提交人本人可读自己的反馈；非成员读他人反馈 403 `FEEDBACK_FORBIDDEN`。
- 增加 `duplicate_of`、`on_behalf_of`、`severity_source`、`source_snapshot`（转换后）。

### 6.4 分诊 `PATCH /feedback/:id`

**现状**
```text
PATCH /feedback/:id
→ actor_id 必填（body）
→ status/severity 枚举校验
→ 允许任意状态转换
→ 写 feedback.updated
```

**建议契约**
```http
PATCH /sap-cloud/api/feedback/:id
Authorization: Bearer <token>

{
  "status": "triaged",
  "severity": "high",
  "resolution_note": "确认是分页 offset 边界问题",
  "linked_requirement_id": "req_x",
  "linked_task_id": "task_x",
  "duplicate_of": "fb_y",
  "expected_updated_at": "2026-12-22T01:10:00.000Z"
}
```
规则：
- **删除 body 的 `actor_id`**；actor 从 `assertCan(db, req, 'feedback.triage', { project_id })` 取；Agent 403 `HUMAN_ACTION_REQUIRED`。
- 状态转换按 §2.1 表校验；非法 409 `FEEDBACK_STATUS_TRANSITION_INVALID`。
- `rejected/duplicate/closed` 要求 `resolution_note` 非空；`duplicate` 要求 `duplicate_of`。
- `linked_*` 必须存在且同项目；否则 404/400。
- `expected_updated_at` 不匹配 409 `FEEDBACK_CONFLICT`。
- 空 body 或无任何变更字段：返回 200 原行，不写事件、不更新 `triaged_at`。
- 写 `feedback.updated`，reason 含 `status=old→new；severity=old→new；...`。
- 返回完整行 + `can_*`。

### 6.5 转需求 `POST /feedback/:id/convert`

**现状**
```text
POST /feedback/:id/convert
→ project_id 默认反馈项目；actor_id 默认反馈提交人
→ 建需求（source_ref=feedback:fb_x）
→ 反馈 status=accepted（若 new/triaged）
→ 写 feedback.converted
```

**建议契约**
```http
POST /sap-cloud/api/feedback/:id/convert
Authorization: Bearer <token>

{
  "client_token": "uuid-v4",
  "project_id": "prj_x",
  "kind": "bug",
  "raw_text": "评审列表加载更多后重复一行\n..."
}
```
规则：
- actor 从认证主体取；Agent 403；缺主体 401。
- 前置：反馈存在；状态 ∈ {new, triaged, accepted}；`rejected/duplicate/implemented/closed` 409 `FEEDBACK_STATE_FORBIDS_CONVERT`。
- 幂等：先查 `requirements.source_ref='feedback:<id>'`；存在则返回 200 `{feedback, requirement, deduplicated:true}`，不新建。
- 事务：建需求（`status='submitted'`）+ 回填 `linked_requirement_id` + 状态 `accepted`（若 new/triaged）+ 写 `feedback.converted`；任一步失败回滚。
- 需求写 `source_snapshot`（新增字段，见 §6.12）；`attachments` 复制引用。
- `actor_id` 缺失 400 `ACTOR_REQUIRED`；不允许回退。
- 返回 201（首次）/200（幂等）+ `{feedback, requirement}`。

### 6.6 统计 `GET /feedback/stats`

**现状**：`counts/by_*` 全量；`trend` 按 UTC 日期；`by_page` Top 20；`days` 默认 14 最大 90。

**建议**：
- 增加 `window` 参数：`all`（默认）/`days`；`window=days` 时 `counts/by_*` 也按 `days` 过滤；`window=all` 时 `trend` 仍按 `days` 显示最近窗口（或 `trend_days` 单独参数）。
- 时区：按 `TZ` 本地时区分组；`created_at` 转本地日期后再 `GROUP BY`；`trend` 的 `date` 是本地日期。
- `by_page`：去掉 query 中的 `taskId/submissionId/feedback_id` 等噪声，保留 path；空归“未记录页面”；Top 20。
- `counts.total` 与 `by_kind` 总和必须一致；不一致时返回 `inconsistent:true` 并在 UI 提示。
- `days` 非数字/≤0/>90：400 `FEEDBACK_DAYS_INVALID`（或 clamp，见 §8）。
- 增加 `by_actor` Top 10（可选，负责人想知道谁在提）。
- 增加 `by_status_trend`（可选，看 accepted 趋势）。
- 只读，不写 events。

### 6.7 错误码

| 编号 | 错误码 | 状态码 | 触发条件 | 优先级 |
|---|---|---|---|---|
| E1 | `AUTH_REQUIRED` | 401 | `required` 模式无 token | 已有 |
| E2 | `AUTH_INVALID` | 401 | token 无效/撤销/过期 | 已有 |
| E3 | `FEEDBACK_FORBIDDEN` | 403 | 无权读/改/转该反馈 | **P0** |
| E4 | `HUMAN_ACTION_REQUIRED` | 403 | Agent 调分诊/转需求 | **P0** |
| E5 | `PROJECT_ROLE_REQUIRED` | 403 | 非 owner/direction 分诊/转需求 | **P0** |
| E6 | `FEEDBACK_NOT_FOUND` | 404 | 反馈不存在 | 已有 |
| E7 | `PROJECT_NOT_FOUND` | 404 | 项目不存在 | 已有 |
| E8 | `ACTOR_NOT_FOUND` | 404 | 主体不存在 | 已有 |
| E9 | `ACTOR_REQUIRED` | 400 | 分诊/转需求缺主体 | 已有 |
| E10 | `PROJECT_REQUIRED` | 400 | 转需求无项目 | 已有 |
| E11 | `FEEDBACK_KIND_INVALID` | 400 | kind 非法 | 已有 |
| E12 | `FEEDBACK_STATUS_INVALID` | 400 | status 非法 | 已有 |
| E13 | `FEEDBACK_SEVERITY_INVALID` | 400 | severity 非法 | 已有 |
| E14 | `FEEDBACK_SOURCE_INVALID` | 400 | source 非法 | 已有 |
| E15 | `FEEDBACK_TITLE_REQUIRED` | 400 | 标题空 | 已有 |
| E16 | `FEEDBACK_TITLE_INVALID` | 400 | 标题 >200 | 已有 |
| E17 | `FEEDBACK_BODY_INVALID` | 400 | 正文 >8000 | 已有 |
| E18 | `FEEDBACK_STEPS_INVALID` | 400 | 步骤 >4000 | 已有 |
| E19 | `FEEDBACK_FIELD_FORBIDDEN` | 400 | 客户端传只读字段 | **P0** |
| E20 | `FEEDBACK_SOURCE_MISMATCH` | 400 | source 与入口不符 | P1 |
| E21 | `FEEDBACK_STATUS_TRANSITION_INVALID` | 409 | 非法状态转换 | **P0** |
| E22 | `FEEDBACK_CONFLICT` | 409 | `expected_updated_at` 不匹配 | P1 |
| E23 | `FEEDBACK_DUPLICATE_INVALID` | 400 | 重复指向自己/成环/不存在 | P1 |
| E24 | `FEEDBACK_LINK_NOT_FOUND` | 404 | 关联需求/任务不存在 | **P0** |
| E25 | `FEEDBACK_LINK_SCOPE_INVALID` | 400 | 关联跨项目对象 | **P0** |
| E26 | `FEEDBACK_STATE_FORBIDS_CONVERT` | 409 | 状态不允许转换 | **P0** |
| E27 | `FEEDBACK_ALREADY_CONVERTED` | 409 | 已转换（若不用幂等 200） | P1 |
| E28 | `FEEDBACK_ATTACHMENTS_INVALID` | 400 | 附件 schema/大小/类型非法 | **P0** |
| E29 | `FEEDBACK_OFFSET_OUT_OF_RANGE` | 400 | offset >1000 | P1 |
| E30 | `FEEDBACK_LIMIT_INVALID` | 400 | limit 非 1–50 | P1 |
| E31 | `FEEDBACK_DAYS_INVALID` | 400 | days 非 1–90 | P1 |
| E32 | `RATE_LIMITED` | 429 | 提交频率超限 | P1 |
| E33 | `COMMAND_REQUIRED` | 400 | MCP 写工具缺 command_id | 已有 |
| E34 | `COMMAND_CONFLICT` | 409 | command_id 复用但参数不同 | 已有 |

### 6.8 权限

| 编号 | 动作 | 允许 | 拒绝 | 优先级 |
|---|---|---|---|---|
| P1 | 提交反馈 | 任意人员（可选匿名）；Agent 需委派 | `required` 模式无 token | **P0** |
| P2 | 读单项目反馈 | 项目成员；提交人本人 | 非成员、匿名 | **P0** |
| P3 | 读跨项目反馈 | 系统管理员 / `observability.read` | 普通成员、Agent | **P0** |
| P4 | 读详情 | 同 P2；提交人本人 | 非成员 | **P0** |
| P5 | 分诊 | 项目 `owner`/`direction`；人员 | `reviewer`/提交人/Agent/非成员 | **P0** |
| P6 | 关联需求/任务 | 同 P5 | 同上 | **P0** |
| P7 | 转需求 | 项目 `owner`/`direction`；人员 | `reviewer`/Agent/非成员 | **P0** |
| P8 | 重新打开 | 项目 `owner`/`direction` | 其他人 | P1 |
| P9 | 删除（软删） | 系统管理员 | 所有人 | P2 |
| P10 | 读统计 | 单项目：项目成员；跨项目：管理员 | 非成员 | **P0** |

### 6.9 分页与上限

| 编号 | 端点 | 现状 | 建议 | 优先级 |
|---|---|---|---|---|
| G1 | `GET /feedback` | limit 20/50；offset 1000 | 保持；`offset>1000` 400 | P1 |
| G2 | `GET /feedback` | `total` 未按 status 过滤 | 改为 filtered total；`has_more` 用 filtered total | **P0** |
| G3 | `GET /feedback` | 无 `truncated` | 增加 `truncated`（total>1000） | P1 |
| G4 | `GET /feedback` | 列表返回整行 | 只返回摘要字段 | P1 |
| G5 | `GET /feedback/stats` | `by_page` 20 | 保持；增加 `by_page_total` | P2 |
| G6 | `GET /feedback/stats` | 无分页 | 统计不分页；`by_actor` Top 10 | P2 |

### 6.10 统计口径冲突（必须拍板）

| 编号 | 指标 | brief 写法 | 现状 | 冲突 | 建议 | 优先级 |
|---|---|---|---|---|---|---|
| M1 | `counts/by_*` 范围 | 未说明 | 全量 | 与 `trend` 窗口不一致 | 默认全量；`window=days` 时全部按窗口 | **P0** |
| M2 | `trend` 时区 | 未说明 | UTC | 跨时区日期错 | 按 `TZ` 本地时区 | **P0** |
| M3 | `by_page` 归一化 | 未说明 | 原始 page_url | query 噪声导致碎片 | 去 query 噪声，保留 path | **P0** |
| M4 | 空值 | 0/空数组 | 0/[] | 比率/均值未定义 | 计数 0；比率/均值 null | P1 |
| M5 | `counts.total` | 全量 | 全量 | 与列表 filtered total 混淆 | 列表 `total` 用 filtered；`counts.total` 保留全量 | **P0** |
| M6 | 软删除 | 未定义 | 无 | 删除后统计是否变化 | 软删除不计入；保留事件 | P1 |
| M7 | 重复反馈 | 未定义 | 无 | duplicate 是否计入趋势 | 计入（保留原始信号）；可加 `exclude_duplicates` | P1 |

### 6.11 隐私边界

| 编号 | 数据 | 风险 | 建议 | 优先级 |
|---|---|---|---|---|
| PR1 | `page_url` | 含 token/query 敏感参数 | 前端+服务端双层去掉敏感参数；长度 500 | **P0** |
| PR2 | `body/steps` | 粘贴密钥/个人信息 | 提交前提示；详情掩码；负责人可见原文 | **P0** |
| PR3 | `attachments` | 截图含敏感信息 | 仅项目成员可见；类型/大小限制；保留期 | **P0** |
| PR4 | `actor_id` | 匿名反馈仍可关联主体 | 匿名提交不写 actor；不存 IP | **P0** |
| PR5 | 跨项目读 | 越权看别项目反馈 | 管理员/observability 限定 | **P0** |
| PR6 | 保留期 | 长期累积 | 默认 2 年；软删除；审计保留事件 | P1 |
| PR7 | 导出 | 批量泄漏 | P5 不做导出；如需，管理员+审计 | P2 |

### 6.12 事件与审计

- `events.project_id` 当前 `NOT NULL`；无项目反馈无法写事件。建议改为可空，并增加 `scope='global'|'project'` 或允许 `project_id IS NULL`；全局时间线单独查询。
- `feedback.created`：actor=认证主体；Agent 时 `refs=[{on_behalf_of}]`。
- `feedback.updated`：reason 含字段变化；不写空变更。
- `feedback.converted`：refs=[requirement_id]；reason 含需求 ID。
- `feedback.deleted`（软删）：管理员；reason 必填。
- 事件不写 EntireContext；反馈不进入公共记忆。
- 事件保留期与反馈一致；软删除后事件仍可读（审计）。

### 6.13 附件与标签

- `attachments` schema：`[{ "id": "att_x", "name": "截图.png", "mime": "image/png", "size": 123456, "url": "/sap-cloud/api/feedback/attachments/att_x" }]`；P5 可先只存引用（`{id,name,mime,size}`），上传端点 P5 不做（见 §8 PQ6）。
- 限制：最多 5 个；单个 ≤ 5MB；类型 `image/png,image/jpeg,image/webp,text/plain,application/json`。
- `tags`：最多 10 个；每个 1–40 字；只允许 `[a-z0-9_-]`；重复去重。
- `page_url`：≤500 字；只保留 path+query；去掉 `token/access_token/api_key/password/secret`。
- `browser`：≤200 字；`app_version`：≤40 字。
- `resolution_note`：≤2000 字。

### 6.14 CLI / MCP 契约

| 项 | CLI | MCP | HTTP | 建议 |
|---|---|---|---|---|
| 提交 | `sap feedback --kind --title ...` | `sap_create_feedback` | `POST /feedback` | 统一必填 kind/title；`client_token` 三端都支持 |
| source 默认 | cli | mcp | web | 服务端按入口校验；不允许客户端伪造 |
| actor 来源 | `--actor-id` / `SAP_ACTOR_ID` | `actor_id` / `SAP_ACTOR_ID` | 认证主体 | 人员提交 actor=认证主体；Agent 提交 actor=Agent + on_behalf_of |
| 分页 | limit 20/50；offset 1000 | limit ≤20 | limit 20/50 | 统一 20/50；MCP 20 是工具上限 |
| 分诊 | 无 | 无 | PATCH | P5 不提供 CLI/MCP 分诊（治理动作走 UI） |
| 转需求 | `sap feedback convert` | 无 | POST convert | 统一幂等 + source_snapshot |
| 错误输出 | `错误码：message` | `{ok:false,error,code}` | `{ok:false,error,code}` | 统一 code 字段 |

---

## 7. 可用性检查清单

| 目标 | 检查项 | 判定方法 | 不通过处理 |
|---|---|---|---|
| **提反馈 30 秒完成** | 任意页 → 点浮标 → 只填类型+标题 → 提交 ≤ 30s | 计时 | 减少必填/默认类型 |
| **提反馈 30 秒完成** | 提交只发 1 个请求，body 无空字段 | 抓包 | 清理 payload |
| **提反馈 30 秒完成** | 成功后不刷新，提示含短 ID | 实测 | 补响应/提示 |
| **提反馈 30 秒完成** | 失败保留全部输入，可重试 | 断网实测 | 补草稿/错误条 |
| **提反馈 30 秒完成** | 重试不产生重复反馈 | 连点/重试 | 补 client_token |
| **提反馈 30 秒完成** | 标题 200 字限制可见 | 输入超限 | 补 maxlength |
| **提反馈 30 秒完成** | 匿名/未选主体有提示 | 清空主体 | 补提示 |
| **分诊 1 分钟完成** | 打开列表 → 打开抽屉 → 保存 ≤ 60s | 计时 | 合并字段/默认值 |
| **分诊 1 分钟完成** | 分诊只发 1 个 PATCH，body 无 actor_id | 抓包 | 改认证主体 |
| **分诊 1 分钟完成** | 保存后状态标签立即更新 | 实测 | 补响应/刷新 |
| **分诊 1 分钟完成** | 拒绝/重复/关闭必须填说明 | 构造空说明 | 前端禁用+后端 400 |
| **分诊 1 分钟完成** | 非法状态转换被拦截 | 构造 closed→new | 补状态机 |
| **分诊 1 分钟完成** | `[保存并下一条]` 可用 | 实测 | 补队列 |
| **转需求 2 分钟完成** | 打开抽屉 → 转需求 → 确认 ≤ 120s | 计时 | 预填/减少字段 |
| **转需求 2 分钟完成** | 只发 1 个 convert，需求 status=submitted | 抓包/查库 | 改默认状态 |
| **转需求 2 分钟完成** | 反馈 linked_requirement_id 立即回填 | 实测 | 补响应 |
| **转需求 2 分钟完成** | 重复转换不建第二条需求 | 连点/重试 | 补幂等 |
| **转需求 2 分钟完成** | 来源快照可读，原文不丢 | 查详情 | 补 source_snapshot |
| **转需求 2 分钟完成** | Agent 转换被 403 | 构造 Agent token | 补 HUMAN_ONLY |
| **趋势 30 秒看懂** | 1366×768 首屏可见摘要+柱状+分布 | 截图 | 调布局 |
| **趋势 30 秒看懂** | 摘要数字与 trend 一致 | 数据核对 | 补口径 |
| **趋势 30 秒看懂** | 切换 days 只发 1 个请求，URL 同步 | 抓包 | 补参数 |
| **趋势 30 秒看懂** | 空数据显示“暂无反馈”，不显示 0% | 构造空项目 | 补空态 |
| **趋势 30 秒看懂** | 点击统计块可下钻，深链刷新可用 | 逐块点击 | 补 href |
| **趋势 30 秒看懂** | 统计与列表数字不一致有提示 | 构造数据 | 补一致性检查 |
| **趋势 30 秒看懂** | 不引入图表库 | 查 package.json | 移除依赖 |

---

## 8. 开放问题（按优先级）

| 编号 | 优先级 | 问题 | 影响 | 选项 | 推荐 | 决策人 |
|---|---|---|---|---|---|---|
| PQ1 | **P0** | 反馈端点鉴权模型？ | 越权读写 | A 提交可选匿名、读按项目成员、分诊/转需求 owner/direction；B 全部登录；C 全部公开 | **A** | 负责人 |
| PQ2 | **P0** | 分诊/转需求是否 HUMAN_ONLY？ | Agent 越权治理 | A 是；B 允许 Agent 只读；C 允许 Agent 分诊 | **A** | 负责人 |
| PQ3 | **P0** | 无项目反馈是否写事件？ | 匿名反馈无时间线 | A `events.project_id` 可空 + 全局时间线；B 不写事件；C 强制项目 | **A** | 负责人 |
| PQ4 | **P0** | 统计默认范围？ | 数字口径 | A 全量 + `window=days` 可切；B 默认 14 天；C 只全量 | **A** | 负责人 |
| PQ5 | **P0** | 时区？ | 趋势日期 | A 服务器 `TZ`（Asia/Shanghai）；B UTC；C 浏览器时区 | **A** | 负责人 |
| PQ6 | **P0** | 附件是否 P5 实现？ | UI 完整性 | A P5 只做引用，上传 P6；B P5 做上传；C 不做附件 | **A**（先引用，上传后续） | 负责人 |
| PQ7 | **P0** | 隐私掩码是否默认开启？ | 敏感信息 | A 详情默认掩码，负责人可展开；B 不掩码；C 只前端提示 | **A** | 负责人 |
| PQ8 | **P0** | 状态机是否强制？ | 数据一致性 | A 强制 §2.1 表；B 仅 UI 建议；C 只限制终态 | **A** | 负责人 |
| PQ9 | **P0** | `severity=critical` 谁可设？ | 优先级失真 | A 仅 owner/direction/管理员；B 任何人；C 任何人但标记来源 | **C**（允许自报+标记，分诊确认） | 负责人 |
| PQ10 | **P0** | 转需求幂等策略？ | 重复需求 | A 200 返回已有；B 409；C 允许重复 | **A** | 负责人 |
| PQ11 | P1 | 列表是否返回整行？ | payload | A 只摘要；B 整行；C 可 `fields=` 选择 | **A** | 负责人 |
| PQ12 | P1 | 是否加 `duplicate_of`？ | 重复管理 | A 加；B 只写 note；C 不加 | **A** | 负责人 |
| PQ13 | P1 | 是否加乐观锁 `expected_updated_at`？ | 并发覆盖 | A 加；B 不加；C 只后端日志 | **A**（P5 可先记录，P6 强制） | 负责人 |
| PQ14 | P1 | 是否加限流？ | 刷接口 | A 60s/10 次；B 不限；C 仅匿名限 | **A** | 负责人 |
| PQ15 | P1 | 是否加 `by_actor`/`by_status_trend`？ | 分析深度 | A 加 Top 10；B 不加；C 只 by_actor | **C** | 负责人 |
| PQ16 | P1 | 是否软删除？ | 数据保留 | A 软删除 + 管理员；B 物理删；C 不删 | **A** | 负责人 |
| PQ17 | P2 | 是否加反馈评论/订阅？ | 闭环体验 | A P5 不做；B 做评论；C 做订阅 | **A**（P5 不做） | 负责人 |
| PQ18 | P2 | 是否加导出 CSV？ | 分析 | A P5 不做；B 管理员导出；C 任意成员 | **A** | 负责人 |
| PQ19 | P2 | 是否加反馈 SLA？ | 响应时效 | A 不做；B 按严重度计时；C 只做提醒 | **A** | 负责人 |
| PQ20 | P2 | 是否加 Web 端 e2e？ | 回归 | A 加浮标+提交+分诊+转需求；B 只加提交；C 不加 | **A** | 负责人 |

---

## 9. 与现有代码/文档的差异清单（供同步）

| 来源 | 差异 | 建议动作 |
|---|---|---|
| `center/src/db/schema.sql:748-783` | `feedback_items` 已建；无 `duplicate_of/on_behalf_of/severity_source/source_snapshot/deleted_at` | 增加字段与索引；`events.project_id` 改可空 |
| `center/src/db/feedback.mjs:123-207` | 接受客户端 status/linked_*/triaged_*/created_at/feedback_id | 白名单只读字段；强制 new；client_token 幂等 |
| `center/src/db/feedback.mjs:341-348` | `total/has_more` 用 counts.total | 改用 filtered total；补 truncated |
| `center/src/db/feedback.mjs:390-453` | `actor_id` 来自 body；无状态机；无 linked 校验 | actor 从认证主体；状态机；linked 校验；空变更不写事件 |
| `center/src/db/feedback.mjs:461-516` | 无幂等/无状态前置；actor 回退提交人 | 幂等查 source_ref；状态前置；actor 必填；事务；source_snapshot |
| `center/src/db/feedback.mjs:532-589` | counts 全量、trend UTC、by_page 原始 | window 参数；本地时区；page 归一化；一致性检查 |
| `center/src/http/routes/feedback.mjs:29-65` | 无鉴权/无主体解析；stats 依赖注册顺序 | 加 assertCan/resolveRequestActor；静态路由优先 |
| `center/src/auth/policy.mjs:9-21` | 无 feedback.* 动作 | 增加 `feedback.submit/triage/convert`；分诊/转需求进 HUMAN_ONLY |
| `center/src/auth/policy.mjs:42-59` | PROJECT_ROLE_ACTIONS 无 feedback | owner/direction 加 triage/convert；reviewer 只读 |
| `mcp-center/server.mjs:686-727,965-1010` | 18 工具；create 有 command_id；list ≤20 | 增加 `on_behalf_of`；source 服务端校验；错误码统一 |
| `client/src/commands/feedback.mjs` | 支持 source/actor/tag；无 client_token | 增加 `--client-token`；错误输出统一 code |
| `web/src/router.js` | 无 `/feedback` 路由 | 增加 `Feedback.vue` 路由 + 全局导航 |
| `web/src/nav.js:118-138` | 全局导航无“反馈与迭代” | 增加分组/条目 |
| `web/src/api.js` | 无 feedback 方法 | 增加 list/get/create/update/convert/stats |
| `web/src/App.vue` | 无浮标/对话框挂载点 | 全局挂载 `FeedbackFab.vue` |
| `docs/08_面板产品设计与URL契约.md §3` | 未登记 `/feedback` | 增补路由 |
| `center/AGENTS.md` ID 前缀 | 无 `fb_` | 增加 `fb_` 反馈 |
| `docs/p5/P5-brief.md §3.4` | PATCH 要求 body actor_id | 改为认证主体（本规格 §6.4） |
| `docs/p5/P5-brief.md §2` | 无 duplicate_of/on_behalf_of/source_snapshot | 按 §6 增补 |

---

## 10. 验收对照（P5-brief §7）

| P5-brief 验收项 | 本规格对应 | 补充 |
|---|---|---|
| `npm test` 全量通过 | §6 每个错误码至少 1 条测试 | 覆盖鉴权、状态机、幂等、统计口径、无项目事件 |
| `npm run e2e` 通过 | §1–§4 主流程 | 补“提反馈→分诊→转需求→看趋势” |
| `npm --prefix web run build` 通过 | §1–§5 | 不新增前端依赖 |
| `npm run memory:check` 通过 | 不涉及 | 不改 registry 层结构 |
| 反馈后端/CLI/MCP 有新测试 | §6.1–§6.14 | 每端点：成功、404、空态、越界、权限、幂等 |
| 真实服务冒烟：POST 201、GET 200、PATCH 200、convert 201、stats 200 | §6 | 另加 GET /:id 200、越权 403、非法转换 409、重复 convert 200/409 |
| 不创建 git commit | — | 由主 Agent 统一处理 |
