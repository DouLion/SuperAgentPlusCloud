# P2 需求与 UX 规格

> 状态：P2 实现基线（已按 `P2-brief.md §1.1` 的决策落地；后续变更走新决定）。
> 依据：`docs/p2/P2-brief.md`、`docs/p1/P1-spec.md`、`docs/p0/P0-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`、`center/src/db/schema.sql`、`center/src/db/today.mjs`、`center/src/db/inbox.mjs`、`center/src/db/review-context.mjs`、`center/src/db/submissions.mjs`、`center/src/http/routes/*.mjs`、`web/src/router.js`、`web/src/nav.js`。
> 范围：只定义 P2 的产品表面、交互规则、信息架构与契约缺口。不改代码，不改其他文档。
> 阅读方式：第 1–3 节是“谁用、长什么样、怎么走”，第 4–5 节是线框，第 6 节是“接口还缺什么”，第 7 节是“怎么验收”，第 8 节是“需要谁拍板”，第 9 节是“和现有代码的差异”，第 10 节是“验收对照”。

---

## 0. 结论摘要

P2-brief 的方向正确（列表 + 跨项目 + 深链），但契约存在 **8 类缺口**。不补齐会让前端各自猜测、列表行数对不上、跨项目数据串项目、深链点进去找不到目标：

1. **Review List 的“行”是提交还是任务，没定死**：brief 用 `submission_id` 作主键，但筛选条件写的是“任务 `submitted`”。任务状态在评审确认后会推进到 `accepted`/`rework`，届时该提交**整行消失**，`status=confirmed` 永远查不到数据。必须改成“提交维度 + 行状态由最新 review 决定”。
2. **SLA 口径只有一句 24 小时**：没有阈值来源（项目级配置？）、没有剩余时间、没有排序键、没有“已评审但超时”的历史指标；`age_hours` 是浮点，跨时区与时钟偏移下不可比。
3. **分页不完整**：有 `limit`/`offset`/`has_more`，但没有 `limit` 上限、`offset` 上限、`total` 口径；与 P0 的 `TODAY_MAX_LIMIT=20`、`INBOX_MAX_LIMIT=100`/`INBOX_MAX_OFFSET=480` 不一致。
4. **权限模型空白**：`GET /reviews` 没有 `actor_id`、没有成员过滤、没有“all 模式可见哪些项目”的定义；`submitter` 参数是 `actor_id` 还是显示名也没说。
5. **`status` 与 `review_conclusion` 枚举不同名**：`status` 用 `confirmed`，`review_conclusion` 用 `confirm`，前端必须维护一张映射表，容易错。
6. **Today `project_id=all` 与现有实现冲突**：`buildToday` 要求项目存在（`all` 会 404），且每段 SQL 都硬编码 `project_id = ?`；items 只有 `project_id` 没有 `project_name`；`memory` 段没有 all 语义；`projects[]` 没有分页与上限。
7. **Inbox 的待评审/影响两组现有实现完全没有 project 过滤**：`buildReviewRequests` / `buildImpactsToCheck` 既不按 `project_id` 也不按 actor 过滤，`total` 是全局值；且 `scope_project_id` 来自 `LEFT JOIN`，可能为 `NULL`，违反“每项必须带 `project_id`”。
8. **Memory Deep Links 的枚举与组合规则缺失**：`?item=` 未登记进 `docs/08 §3`；`?focus=` 只有两个例子，枚举集合、非法值、大小写、与 `quality=gap` 的组合、重复点击同一链接、目标被删除、跨项目缺口全未定义。

以下逐节给出可执行定义。

## 0.1 实现状态

- Review List / 跨项目 Today / 跨项目 Inbox / Memory 缺口深链已落地。
- P2 后端定向测试 50 项通过；全量 `npm test` 486 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：`reviews?project_id=all` 200、`today?project_id=all` 200、`inbox?project_id=all` 200、memory gap href 带 focus。
- 未完成：Review List 的 `include_history` UI、跨项目分页“加载更多”、评论 @ 通知、MCP resources/list。

## 0.1 实现状态（写这份规格时的代码事实）

| 能力 | 现状 | 证据 |
|---|---|---|
| Review List 后端 | **不存在**。无 `GET /api/reviews`，`center/src/http/routes/review.mjs` 只有 `review-context` / `patch` / `comments` | `center/src/http/routes/review.mjs:39` |
| Review List 前端 | **不存在**。路由表无 `/project/:id/reviews` | `web/src/router.js:27-126` |
| 单项目 Today | 已实现，`project_id` 必填且项目必须存在 | `center/src/db/today.mjs:607-634` |
| 跨项目 Today | **未实现**。每段 SQL 硬编码 `project_id = ?`；`impacts_to_check` 直接回填请求的 `projectId` | `center/src/db/today.mjs:243,247,252,256,277,281,449` |
| Today items 项目名 | **缺失**。items 只有 `project_id` | `center/src/db/today.mjs:292,309,326,343` |
| 单项目 Inbox | 已实现，三组各自分页，`unread` 只作用于通知 | `center/src/db/inbox.mjs:228-261` |
| Inbox 项目过滤 | **未实现**。`buildReviewRequests` / `buildImpactsToCheck` 无 project 条件、无 actor 条件 | `center/src/db/inbox.mjs:140-175,178-189` |
| Inbox 影响项项目归属 | 来自 `COALESCE(tc.project_id, ar.project_id)`，**可能为 NULL** | `center/src/db/inbox.mjs:27-34` |
| “最新提交”口径 | 已有可复用写法：`ORDER BY submitted_at DESC, submission_id DESC LIMIT 1` | `center/src/db/inbox.mjs:146-151` |
| Trunk 深链 | `?item=` 已被 P0 定义，但 `docs/08 §3` 未登记；`?quality=gap` 已实现 | `docs/p0/P0-spec.md:229`、`docs/p1/P1-spec.md:289` |
| Requirement/Task 深链 | `?focus=` **未实现** | `web/src/views/RequirementDetail.vue`、`TaskDetail.vue` |

---

## 1. Review List 用户故事

### 1.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **V 评审者** | 项目 `reviewer` / `owner` 角色的人类 actor | 每天固定两次清空待评审队列 | 10 秒内知道“最该先看哪一条”，点开就进评审工作台 | 项目配置、历史趋势 |
| **O 负责人** | 项目 `owner` / `direction` 角色 | 周会前看“评审积压在哪、谁超时” | 按项目/提交人看积压与超时，能下钻 | 单条 diff 细节 |
| **S 提交者** | `submissions.submitted_by` 对应的 actor（人或 Agent） | 提交后想知道“评审到哪一步了” | 只看自己的提交，知道下一步该做什么 | 别人的提交 |
| **A Agent** | `actors.type='agent'` | 返工前读自己提交的结论 | 只读列表 + 深链到工作台 | 列表排版 |

> 说明：列表**只做读**。任何评审结论写入都在 Review Workspace 完成（复用 P1 的结论阻断规则），避免列表成为绕过校验的第二入口。

### 1.1 V 评审者

#### US-RL-V1｜10 秒内找到最该看的一条
**故事**：进入评审工作台，默认就按“最该先看”排序，第一条就是超时或等待最久的待评审。

**验收标准**
- AC-RL-V1-1：默认 `sort=sla`，排序键 `(sla_breached DESC, sla_remaining_minutes ASC, submitted_at ASC, submission_id ASC)`；超时行恒在顶部。
- AC-RL-V1-2：默认筛选 `status=awaiting`，不默认显示已评审行。
- AC-RL-V1-3：1366×768 首屏（不含浏览器 chrome）可见 ≥ 8 行，不需要滚动即可看到第一条。
- AC-RL-V1-4：本地 SQLite、1k 提交量级下，进入页面到首屏可交互 ≤ 1s。
- AC-RL-V1-5：顶部固定显示三个计数：`待评审 N`、`已超时 M`、`共 K 条`；`M` 来自 `counts.sla_breached`，不是前端数出来的。

#### US-RL-V2｜筛选与深链
**故事**：我按“提交人 李四 + 待评审”筛，把链接发给负责人，他打开看到同样的列表。

**验收标准**
- AC-RL-V2-1：筛选维度：`status`（待评审/已确认/已打回/需补充信息）、`submitter`、`sort`；跨项目模式额外有 `project`。
- AC-RL-V2-2：所有筛选写 URL query：`?status=awaiting&submitter=act_x&sort=sla`；刷新、分享、后退后一致。
- AC-RL-V2-3：`submitter` 下拉多选，选项来自该项目实际出现过的提交人（含 `author_type` 徽标：人/Agent），不硬编码。
- AC-RL-V2-4：`[重置]` 按钮清空全部筛选并回到默认排序；重置后 URL 只剩 `?status=awaiting`。
- AC-RL-V2-5：筛选结果为空时显示“没有符合筛选的提交”+ `[重置筛选]`，不显示“暂无数据”。

#### US-RL-V3｜SLA 一眼可读
**故事**：我不需要算时间，表格直接告诉我“还剩 20.5 小时”或“已超时 1.2 小时”。

**验收标准**
- AC-RL-V3-1：`等待时长` 列显示 `age_seconds` 的人类可读形式（`<1h` 显示分钟，`≥1h` 显示 `X.X 小时`，`≥48h` 显示 `X 天`）。
- AC-RL-V3-2：`SLA` 列显示三态：`正常 剩 20.5h` / `已超时 +1.2h` / `—`（非 awaiting 行）。
- AC-RL-V3-3：超时行左侧有 `⚠` 图标 + 文字“已超时”，**不只靠颜色**（灰度截图仍可辨）。
- AC-RL-V3-4：`SLA` 列的 tooltip 显示阈值来源：“阈值 24 小时（项目默认）”或“阈值 48 小时（项目配置）”。
- AC-RL-V3-5：`counts.sla_breached` 与列表 `sort=sla` 下 `sla_breached=true` 的行数一致；不一致视为缺陷。

#### US-RL-V4｜一行足够判断
**故事**：不看详情也能判断这条值不值得现在看。

**验收标准**
- AC-RL-V4-1：每行显示：任务短 ID + `purpose`、需求短 ID、提交人（`display_name` + 类型徽标）、提交时间（本地时区）、等待时长、SLA、状态、操作。
- AC-RL-V4-2：`purpose` 为空时回退显示任务短 ID，不留空白单元格。
- AC-RL-V4-3：需求为 `null`（探索任务）时显示“无关联需求”，不显示空。
- AC-RL-V4-4：操作列只有 `[去评审]`（awaiting/needs_info/rejected）或 `[查看结论]`（confirmed），点击进 `/project/:id/review/:submissionId`。
- AC-RL-V4-5：操作列提供 `[复制深链]`，复制 `/sap-cloud/project/:id/review/:submissionId`，不含 token。
- AC-RL-V4-6：列表内**不提供**“确认通过/打回”快捷按钮（结论写入只在工作台，复用 P1 的 `criterion_results` 阻断）。

### 1.2 O 负责人

#### US-RL-O1｜看全项目的评审积压
**故事**：我切到“全部项目”，一眼看到哪个项目评审积压最多、谁超时。

**验收标准**
- AC-RL-O1-1：`project_id=all` 时表格出现 `项目` 列，每行显示项目短名 + 项目徽标；列位置固定在“任务”之后。
- AC-RL-O1-2：顶部增加项目分组计数条：`项目A 6 · 项目B 4 · 项目C 2`，点击某项目 = 设置 `?project=prj_x`。
- AC-RL-O1-3：`counts` 与 `projects[].counts` 必须满足 `sum(projects[].counts.X) === counts.X`；不一致视为缺陷。
- AC-RL-O1-4：`status=confirmed|rejected|needs_info` 时，表格额外显示 `评审人` 与 `评审时间` 两列（awaiting 时这两列显示 `—`）。

#### US-RL-O2｜超时与积压可解释
**故事**：我能回答“为什么这个项目评审慢”。

**验收标准**
- AC-RL-O2-1：`sort=sla` 时超时行置顶；`sort=submitted_at` 时按提交时间倒序（brief 原有口径，作为可选项保留）。
- AC-RL-O2-2：已评审行显示 `评审耗时`（`reviewed_at - submitted_at`），用于判断“是提交慢还是评审慢”。
- AC-RL-O2-3：项目分组计数条显示 `待评审/超时` 两个数，格式 `项目A 6/2`。
- AC-RL-O2-4：项目分组计数条最多显示 8 个项目，超出显示“还有 N 个项目 [展开]”。

### 1.3 S 提交者

#### US-RL-S1｜只看自己的提交
**故事**：我提交后回到列表，只想看“我提交的、还没结论的”。

**验收标准**
- AC-RL-S1-1：页面提供 `[我的提交]` 快捷筛选，等价于 `?submitter=<当前 actor_id>`，写进 URL。
- AC-RL-S1-2：`submitter=me` 是合法取值，服务端解析为当前 actor；无 actor 时返回 400 `REVIEW_ACTOR_REQUIRED`。
- AC-RL-S1-3：`submitter` 传不存在的 actor 返回 404 `ACTOR_NOT_FOUND`，不返回空列表（避免“我筛错了”被当成“没有数据”）。

#### US-RL-S2｜知道下一步做什么
**故事**：被打回的提交，我能直接看到打回理由并跳去返工。

**验收标准**
- AC-RL-S2-1：`status=rejected` 行显示 `打回：<reason 前 40 字>`，hover 显示全文。
- AC-RL-S2-2：`status=needs_info` 行显示 `需补充：<reason 前 40 字>`。
- AC-RL-S2-3：点击行进入评审工作台，页面锚定到“评审结论”区块（`?focus=review`，与 §3 的 `focus` 枚举一致）。
- AC-RL-S2-4：提交者看不到“确认通过/打回”入口（复用 P1 `can_review_detail`）。

### 1.4 非功能故事

#### US-RL-N1｜空 / 加载 / 错误三态
- AC-RL-N1-1：加载中为骨架 8 行（不是“暂无数据”）。
- AC-RL-N1-2：空态按筛选区分文案：无筛选 →“该项目还没有提交”；有筛选 →“没有符合筛选的提交”。
- AC-RL-N1-3：接口失败显示 `code` + 中文原因 + `[重试]`，保留当前筛选与分页。
- AC-RL-N1-4：分页失败（`offset` 越界）显示“没有更多了”，不回退到第 1 页。

#### US-RL-N2｜权限与可见性
- AC-RL-N2-1：无 `actor_id` 且 `SAP_AUTH_MODE=required` → 401 `AUTH_REQUIRED`；`optional` 模式按 legacy 放行并标注 `actor_type='legacy'`。
- AC-RL-N2-2：`actor_id` 不存在 → 404 `ACTOR_NOT_FOUND`；非 active → 403 `ACTOR_INACTIVE`。
- AC-RL-N2-3：Agent actor 可读列表（只读），但操作列只显示 `[查看结论]`，不显示 `[去评审]` 的写入口径（工作台内仍按 `can_review_detail` 判定）。
- AC-RL-N2-4：非项目成员是否可见，按 §8 的 PQ2 决策；未决策前默认“不按成员过滤读”（与 P0 §4.1 一致），但 UI 顶部显示“只读视图”。

#### US-RL-N3｜深链与刷新
- AC-RL-N3-1：`/project/:id/reviews` F5 后筛选、排序、页码、滚动位置一致。
- AC-RL-N3-2：从工作台后退回到列表，保留滚动位置（误差 ≤ 50px）与筛选。
- AC-RL-N3-3：`project_id=all` 的路由为 `/reviews`（全局页），不是 `/project/all/reviews`。

---

## 2. Cross-Project Today / Inbox 用户故事

### 2.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **L 负责人** | 2–8 人团队、2–5 个项目并行的 owner | 早上先过一遍“所有项目今天要我做什么” | 一屏看到跨项目待办 + 每个项目的健康度 | 单项目的完整看板 |
| **M 成员** | 同时在 2+ 项目的 contributor | 不想漏掉别的项目的评审请求 | 能切“全部项目”，也能一键回到单项目 | 别人的项目细节 |
| **A Agent** | `actors.type='agent'` | 开工前读 `sap_today` | `project_id=all` 时也能拿到带项目名的待办 | 项目摘要卡 |

### 2.1 负责人

#### US-CP-L1｜全部项目聚合视图
**故事**：打开 `/today?project_id=all`，3 秒内知道“哪个项目最需要先处理”。

**验收标准**
- AC-CP-L1-1：项目选择器第一项为 `全部项目（N）`，`N` = active 项目数；选中后 URL 为 `?project_id=all`。
- AC-CP-L1-2：全部项目时页面结构为：4 个汇总指标 → 项目摘要卡区 → 跨项目待办列表。
- AC-CP-L1-3：4 个汇总指标 = 各段全局 `total`（不是“每项目求和后再截断”），且与对应段的 `items.total` 一致。
- AC-CP-L1-4：项目摘要卡按 `needs_you` 降序排列，每张卡显示：项目名、`需要你`、`受阻`、`待检查影响`、`记忆健康`、`[进入项目]`。
- AC-CP-L1-5：项目摘要卡最多显示 8 张，超出显示“还有 N 个项目 [展开]”；展开后写 `?projects_limit=50`。

#### US-CP-L2｜全部项目 ↔ 单项目切换
**故事**：我在全部项目里看到项目B 的一条待办，点进去处理完，想回到刚才的跨项目视图。

**验收标准**
- AC-CP-L2-1：切换项目写 `localStorage.sap.projectId`（`all` 也写入），刷新后保持。
- AC-CP-L2-2：从全部项目点进单项目详情，浏览器后退回到 `?project_id=all` 且保留滚动位置与 `?filter=`。
- AC-CP-L2-3：单项目视图**不显示**项目摘要卡区，结构与 P0 §2.1 完全一致（回归保护）。
- AC-CP-L2-4：`project_id=all` 与 `project_id=prj_x` 的切换不触发整页刷新（路由 query 变化，组件复用）。
- AC-CP-L2-5：URL 里 `project_id=all` 是保留字；不存在 `project_id` 为 `all` 的真实项目（ID 前缀 `prj_` 保证）。

#### US-CP-L3｜计数口径一致
**故事**：顶部数字和列表条数对得上，我不会被“共 7 条”但只显示 5 条困惑。

**验收标准**
- AC-CP-L3-1：`counts.X` 与 `X.total` 来自同一查询条件，不受 `limit` 影响；不一致视为缺陷。
- AC-CP-L3-2：`counts.X === sum(projects[].counts.X)`（全部项目模式）；不等时后端记 warning 日志并返回 `counts_consistent: false`。
- AC-CP-L3-3：`limit` 在全部项目模式下是**全局上限**（默认 5，最大 20），不是每项目上限。
- AC-CP-L3-4：`limit` 截断时列表底部显示“还有 N 条 [加载更多]”，`N = total - offset - items.length`。
- AC-CP-L3-5：指标数字为 0 时显示 `0`，不显示 `-`；`counts` 缺失时显示 `—`（沿用 P0 §2.1）。

#### US-CP-L4｜跨项目不混淆
**故事**：我不会把项目B 的待办当成项目A 的。

**验收标准**
- AC-CP-L4-1：全部项目模式下，**每个** item 必须显示项目名（`project_name`），位置在标题前，格式 `[项目A]`。
- AC-CP-L4-2：项目名相同的两个项目用短 ID 区分（`[项目A · prj_ab12cd34]`）。
- AC-CP-L4-3：项目摘要卡与待办列表使用同一项目徽标（颜色 + 首字），颜色不是唯一区分手段（同时有文字）。
- AC-CP-L4-4：点击 item 跳转的 `href` 必须带**该 item 自己的** `project_id`，不能复用当前视图的 `project_id`。
- AC-CP-L4-5：`project_id` 为 `NULL` 的 item（如影响项找不到所属变更）显示 `[未归属项目]` 并归入“其他”分组，不静默丢弃。

#### US-CP-L5｜项目摘要卡可下钻
**故事**：看到项目C 受阻 2 条，我点卡片直接进项目C 的 Today。

**验收标准**
- AC-CP-L5-1：卡片整体可点击 → `/sap-cloud/today?project_id=prj_x`；`[进入项目]` → `/sap-cloud/project/prj_x/overview`。
- AC-CP-L5-2：卡片上每个数字可单独点击 → 进入该项目 Today 并带 `?filter=<段名>`。
- AC-CP-L5-3：项目非 active 时不出现在卡片区（`projects` 只含 active）。
- AC-CP-L5-4：项目卡片数据与 `/projects` 返回的 `name` 一致，不另存一份。

### 2.2 多人团队

#### US-CP-M1｜每人只看自己的
**故事**：团队 5 个人，我的“需要我处理”只包含与我相关的，不是全项目库存。

**验收标准**
- AC-CP-M1-1：`actor_id` 必填；缺失 400 `TODAY_ACTOR_REQUIRED`（单项目与 all 模式一致）。
- AC-CP-M1-2：切换顶栏 actor 后，全部项目视图的 4 个指标与列表同步刷新。
- AC-CP-M1-3：`needs_you` 的 `mine` 标记（`today.mjs:299,316,333,350`）在 all 模式下仍然有效，且按 item 自己的 `project_id` 判定。
- AC-CP-M1-4：通知只返回该 actor 的（`notifications.actor_id`），跨项目不例外。

#### US-CP-M2｜负责人看团队积压（可选）
**故事**：我想知道“团队里谁的待评审最久”。

**验收标准**
- AC-CP-M2-1：全部项目模式下，项目摘要卡可切换“按项目 / 按提交人”两种聚合（`?group_by=project|submitter`）。
- AC-CP-M2-2：按提交人聚合时，每行显示提交人、待评审数、最久等待时长。
- AC-CP-M2-3：该视图为只读，不提供批量操作。
- AC-CP-M2-4：`group_by` 写 URL，刷新保持。

### 2.3 空态、错误与性能

#### US-CP-N1｜空态
- AC-CP-N1-1：**无 active 项目**（all 模式）→ `projects: []`、`counts` 全 0、HTTP 200；UI 显示“还没有启用的项目”+ `[去项目列表]`。
- AC-CP-N1-2：**有项目但全部无待办** → 显示“全部项目当前没有需要你处理的事项”+ `[快速改动]` `[去项目列表]`。
- AC-CP-N1-3：**单项目无待办** → 沿用 P0 §2.1 的空态文案，不因 P2 改动而回归。
- AC-CP-N1-4：**项目卡片区加载失败但待办成功** → 卡片区显示“项目摘要暂不可用 [重试]”，待办列表正常显示。

#### US-CP-N2｜错误
- AC-CP-N2-1：`project_id=all` 不触发 `PROJECT_NOT_FOUND`（`all` 不是项目 ID）。
- AC-CP-N2-2：单项目 `project_id=prj_x` 不存在 → 404 `PROJECT_NOT_FOUND`（保持现有行为）。
- AC-CP-N2-3：`actor_id` 不存在 → 404 `ACTOR_NOT_FOUND`；非 active → 403 `ACTOR_INACTIVE`（保持现有行为）。
- AC-CP-N2-4：单段查询失败 → 该段返回 `{ error }`，HTTP 仍 200（沿用 P0 §4.1 部分失败约定）。

#### US-CP-N3｜性能与上限
- AC-CP-N3-1：全部项目模式单次请求 ≤ 100ms（10 项目 / 1k 任务 / 10k 事件 / 100 主干条目）。
- AC-CP-N3-2：项目列表一次查询（`SELECT ... FROM projects WHERE status='active'`），项目内聚合批量查询；**禁止 N+1**（brief §4 明确要求）。
- AC-CP-N3-3：`projects[]` 上限 100，超出 `projects_truncated: true` + `projects_total`。
- AC-CP-N3-4：`offset` 上限 1000（与 `TODAY_MAX_OFFSET` 一致）。

---

## 3. Memory Deep Links 用户故事

### 3.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **O 负责人** | 项目 owner | 从记忆健康页看到“3 处缺口”，逐个点进去补 | 点一下就到目标，目标被高亮，能回到缺口列表 | 高亮动画细节 |
| **V 评审者** | reviewer | 评审时看到“该任务没有完成条件”，跳过去看 | 跳转后知道“我刚才从哪来” | 缺口统计口径 |
| **A Agent** | agent | 读 `sap_memory_health` 后按 `href` 逐个处理 | `href` 可直接打开并定位 | 页面视觉 |

### 3.1 故事

#### US-MD-G1｜从缺口跳到主干条目
**故事**：看到“主干 item_x 缺理由”，点一下跳到主干地图并定位到该条目。

**验收标准**
- AC-MD-G1-1：`href` = `/sap-cloud/project/:id/trunk?item=:itemId&quality=gap`（与 P1 `AC-MP-G1-1` 一致）。
- AC-MD-G1-2：页面加载后滚动到该条目（`scrollIntoView({ block: 'center' })`），若条目在 `el-tree` 折叠分支中，先展开其所有祖先节点。
- AC-MD-G1-3：目标条目加 `is-deep-link-target` 类，高亮 3 秒后淡出（300ms），淡出后类名移除。
- AC-MD-G1-4：高亮**不改变 URL**（brief §7）；URL 中的 `?item=` 保留，便于再次分享。
- AC-MD-G1-5：`quality=gap` 与 `item=` 同时存在时，**先按 `item` 定位**，再按 `quality` 过滤；若该条目不在缺口列表内，仍定位并高亮，同时在顶部提示“该条目当前不在缺口列表”。
- AC-MD-G1-6：`item` 不存在时，页内提示条“未找到该主干条目 `item_x`”+ `[清除定位]`；不弹 toast（toast 会消失，无法回溯）。

#### US-MD-G2｜从缺口跳到需求决定区块
**故事**：看到“需求 req_x 长期无决定”，点一下跳到需求详情的决定区块。

**验收标准**
- AC-MD-G2-1：`href` = `/sap-cloud/project/:id/requirements/:requirementId?focus=decision`。
- AC-MD-G2-2：`focus=decision` 滚动到“决定”区块并高亮 3 秒。
- AC-MD-G2-3：`focus` 枚举固定为 `original | assessment | decision | tasks`；非法值忽略并在控制台 `warn`，不报错、不改变页面。
- AC-MD-G2-4：`focus` 值大小写归一（`Decision` → `decision`）。
- AC-MD-G2-5：需求不存在 → 404 页“需求不存在或不可见”+ `[返回需求列表]`，不显示空白详情。

#### US-MD-G3｜从缺口跳到任务完成条件区块
**故事**：看到“任务 task_x 没有完成条件”，点一下跳到任务详情的完成条件区块。

**验收标准**
- AC-MD-G3-1：`href` = `/sap-cloud/project/:id/tasks/:taskId?focus=done_when`。
- AC-MD-G3-2：`focus` 枚举固定为 `purpose | claims | submissions | review | done_when`；非法值忽略。
- AC-MD-G3-3：`focus=review` 时若该任务无提交，滚动到“提交与评审”区块并显示“还没有提交”。
- AC-MD-G3-4：任务不存在 → 404 页“任务不存在或不可见”+ `[返回任务列表]`。

#### US-MD-G4｜高亮行为一致
**故事**：三个页面的高亮行为一致，我不会怀疑“是不是没跳对”。

**验收标准**
- AC-MD-G4-1：三页高亮时长统一 3000ms，淡出 300ms，类名统一 `is-deep-link-target`。
- AC-MD-G4-2：高亮期间不改变 URL、不写入 `history`（`router.replace` 也不调用）。
- AC-MD-G4-3：**重复点击同一链接**（query 完全相同）时，路由 `watch` 不触发 → 通过 `onActivated` + `nextTick` 重放定位；页面同时提供 `[再次定位]` 按钮。
- AC-MD-G4-4：浏览器前进/后退切换 query 时，重新执行定位；query 被清空时移除高亮类。
- AC-MD-G4-5：目标在视口内时仍执行高亮（不因“已经可见”而跳过）。

#### US-MD-G5｜能返回
**故事**：处理完缺口，我能回到刚才的缺口列表，且列表筛选还在。

**验收标准**
- AC-MD-G5-1：浏览器后退回到来源页，保留来源页的 `?issue=` 筛选与滚动位置（复用 P0 §3.3 `scrollBehavior` + `sessionStorage`）。
- AC-MD-G5-2：目标页顶部显示 `← 返回记忆健康` 按钮，跳 `/project/:id/memory`；来源不是记忆页时按钮隐藏。
- AC-MD-G5-3：面包屑保持 `项目A / 主干地图 / item_x` 形式，可逐级返回。
- AC-MD-G5-4：从 Memory 缺口跳转时，来源页 URL 写入 `sessionStorage.sap.memoryReturn`（仅当前标签页），返回后清除。

#### US-MD-G6｜跨项目缺口与降级
**故事**：缺口来自别的项目时，跳转仍然正确。

**验收标准**
- AC-MD-G6-1：`gaps[].href` 必须带目标对象自己的 `project_id`，不能复用当前项目。
- AC-MD-G6-2：跨项目缺口跳转后，顶栏项目选择器同步切到目标项目。
- AC-MD-G6-3：目标对象已被删除 → 目标页显示“该对象不存在或已被删除”+ 返回按钮，不显示 500。
- AC-MD-G6-4：无权限访问目标项目 → 403 页“无权访问该项目”+ `[返回记忆健康]`。

---

## 4. Review List 线框

### 4.1 表格模式（≥1200px）

```text
┌─ /sap-cloud/project/prj_x/reviews ───────────────────────────────────────────────────────────┐
│ ← 项目A   评审工作台   待评审 12   已超时 3   [复制深链]                                      │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 状态 [待评审 ▾]  提交人 [全部 ▾]  排序 [等待最久 ▾]  项目 [全部项目 ▾]      [重置]   共 12 条 │
├────┬──────────────────┬───────────┬─────────┬──────────┬──────────┬──────────┬───────────────┤
│    │ 任务 / 需求       │ 提交人     │ 提交时间 │ 等待时长  │ SLA      │ 状态     │ 操作           │
├────┼──────────────────┼───────────┼─────────┼──────────┼──────────┼──────────┼───────────────┤
│ ⚠  │ task_ij90kl12    │ 张三(人)  │ 昨天08:30│ 25.2 小时│ 已超时   │ 待评审   │ [去评审]      │
│    │ 登录页评审        │           │         │          │ +1.2h    │          │ [复制深链]    │
│    │ req_ab12cd34     │           │         │          │          │          │               │
├────┼──────────────────┼───────────┼─────────┼──────────┼──────────┼──────────┼───────────────┤
│    │ task_ef56gh78    │ 李四(Agent)│ 09:10   │ 3.5 小时 │ 正常     │ 待评审   │ [去评审]      │
│    │ 路由迁移          │           │         │          │ 剩 20.5h │          │ [复制深链]    │
│    │ req_cd34ef56     │           │         │          │          │          │               │
├────┼──────────────────┼───────────┼─────────┼──────────┼──────────┼──────────┼───────────────┤
│    │ task_gh78ij90    │ 王五(人)  │ 08:02   │ 4.1 小时 │ 正常     │ 已打回   │ [查看结论]    │
│    │ 主干替换          │           │         │          │ —        │ 打回：… │ [复制深链]    │
└────┴──────────────────┴───────────┴─────────┴──────────┴──────────┴──────────┴───────────────┘
│ 1 2 3 … 共 12 条                                                        [加载更多]           │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 卡片模式（<1200px）

```text
┌─ /sap-cloud/project/prj_x/reviews ─────────────────────────────────────────┐
│ ← 项目A   评审工作台   待评审 12   已超时 3                                │
│ [状态▾] [提交人▾] [排序▾] [重置]                                           │
├────────────────────────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │ ⚠ 已超时 +1.2h                                    待评审               │ │
│ │ task_ij90kl12  登录页评审                                              │ │
│ │ 需求 req_ab12cd34 · 提交人 张三(人) · 昨天 08:30 · 等待 25.2 小时       │ │
│ │                                              [去评审] [复制深链]       │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │ 正常 剩 20.5h                                     待评审               │ │
│ │ task_ef56gh78  路由迁移                                                │ │
│ │ 需求 req_cd34ef56 · 提交人 李四(Agent) · 09:10 · 等待 3.5 小时          │ │
│ │                                              [去评审] [复制深链]       │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│ [加载更多 9 条]                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

### 4.3 状态与规则

| 规则 | 定义 |
|---|---|
| 行集 | 提交维度：`submissions` 中“任务最新提交”的行（默认），`include_history=1` 时显示该任务全部提交 |
| 行状态 | 由该提交的最新 review 决定：无 review 且任务 `submitted` → `awaiting`；`confirm` → `confirmed`；`reject` → `rejected`；`needs_info` → `needs_info`；无 review 且任务非 `submitted` → `superseded` |
| 排序 | 默认 `sort=sla`；`sort=submitted_at` 为 brief 原有口径 |
| 分页 | `limit` 默认 20、最大 50；`offset` 上限 1000；响应含 `total`/`has_more` |
| 深链 | `?status=&submitter=&sort=&project=&page=`；刷新与分享一致 |
| 空态 | 区分“无提交”与“无符合筛选的提交” |
| 错误 | 顶部错误条 + `code` + 中文原因 + `[重试]`，保留筛选 |
| 权限 | 只读；写操作只在 Review Workspace |
| 窄屏 | <1200px 切卡片模式；关键操作（去评审/复制深链）不截断 |

---

## 5. Cross-Project Today / Inbox 线框

### 5.1 跨项目 Today

```text
┌─ /sap-cloud/today?project_id=all ────────────────────────────────────────────────────────────┐
│ [项目▾ 全部项目(5)] [主体▾ 张三(人)]                        [🔍 搜索] [快速改动] [Inbox 7]     │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ [需要我处理 14] [受阻 3] [待检查影响 5] [记忆健康 2]       ← 全局 total，与下方 items.total 一致│
├─ 项目摘要（5）────────────────────────────────────────────────────────────────────────────────┤
│ ┌ 项目A ──────────────┐ ┌ 项目B ──────────────┐ ┌ 项目C ──────────────┐                     │
│ │ 需要你 6   受阻 1   │ │ 需要你 4   受阻 0   │ │ 需要你 3   受阻 2   │                     │
│ │ 待检查 2   记忆 1   │ │ 待检查 1   记忆 0   │ │ 待检查 2   记忆 1   │                     │
│ │ [进入项目]          │ │ [进入项目]          │ │ [进入项目]          │                     │
│ └─────────────────────┘ └─────────────────────┘ └─────────────────────┘                     │
│ 还有 2 个项目 [展开]                                                                          │
├─ 跨项目待办 ──────────────────────────────────────────────────────────────────────────────────┤
│ ▸ [项目A] req_ab12cd34  登录后回到上一页        [待决定] [L3]              10:24            │
│ ▸ [项目B] task_ef56gh78 路由迁移                [待评审] 提交人 李四       09:10            │
│ ▸ [项目C] imp_34op56qr  影响对象 task:task_x    [待检查] 变更 chg_mn34op56 08:02            │
│ ▸ [未归属] imp_56qr78st  影响对象 test:t_1      [待检查] 来源 artifact     07:45            │
│ [查看全部 14 →]                                                                              │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 跨项目 Inbox

```text
┌─ /sap-cloud/inbox?project_id=all ────────────────────────────────────────────────────────────┐
│ [项目▾ 全部项目(5)] [主体▾ 张三(人)]                        [🔍 搜索] [快速改动]              │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ [通知 3] [待评审 2] [待检查影响 3]                                        [通知全部已读]      │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ ● 通知（3 未读）                                                                             │
│   ● [项目B] 任务可认领：路由迁移                          10:24   [去认领]                   │
│   ● [项目A] 决定待确认：登录契约                          09:40   [去确认]                   │
│   ○ [项目C] 系统：备份完成                                08:00   [查看]                     │
│                                                                                              │
│ ● 待评审（2）                                                                                │
│   ○ [项目A] task_ef56gh78 登录跳转修复  提交人 李四(Agent) 09:10   [查看提交]                │
│   ○ [项目C] task_ij90kl12 路由迁移      提交人 张三(人)    08:30   [查看提交]                │
│                                                                                              │
│ ● 待检查影响（3）                                                                            │
│   ○ [项目B] 影响对象 task:task_x  变更 chg_mn34op56       08:02   [去处置]                   │
│   ○ [未归属] 影响对象 test:t_1    来源 artifact           07:45   [去处置]                   │
│ [每组各 20 条，超出显示“加载更多”]                                                           │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 5.3 状态与规则

| 规则 | 定义 |
|---|---|
| 项目选择器 | 第一项 `全部项目（N）`；N = active 项目数；选中写 `localStorage.sap.projectId` |
| 项目摘要卡 | 仅全部项目模式显示；按 `needs_you` 降序；最多 8 张 + `[展开]` |
| 项目名显示 | 全部项目模式下每个 item 前缀 `[项目名]`；同名的加短 ID；`NULL` 归入 `[未归属]` |
| 计数 | `counts.X === X.total === sum(projects[].counts.X)` |
| 单项目回归 | 单项目视图结构、文案、空态与 P0 §2.1 完全一致 |
| Inbox 分组 | 通知 / 待评审 / 待检查影响三组各自 `{total, limit, offset, has_more, items}` |
| Inbox 项目筛选 | `project_id=all` 跨项目；`project_id=prj_x` 三组都只该项目 |
| Inbox `unread` | 只过滤通知（沿用 P0 §4.2） |
| 空态 | 无项目 / 全部无待办 / 单项目无待办 三种文案不同 |
| 窄屏 | <1200px 项目摘要卡横向滚动或折叠为 2 列；关键操作不截断 |

---

## 6. API 契约评审

### 6.0 总体问题清单

| 编号 | 端点 / 对象 | 问题 | 影响 | 优先级 |
|---|---|---|---|---|
| R1 | `GET /reviews` 行集 | 用“任务 `submitted`”筛选，评审确认后任务变 `accepted`，该行消失，`status=confirmed` 查不到 | 已评审列表永远为空 | **P0** |
| R2 | `GET /reviews` 行状态 | 无 review 且任务非 `submitted`（如 `rework`）的行没有状态可表达 | 列表丢行或状态错 | **P0** |
| R3 | `GET /reviews` | 同一任务多次提交是否多行未定义 | 行数与 `total` 对不上 | **P0** |
| R4 | `GET /reviews` | 无 `actor_id` 参数与权限校验 | 越权读、无法区分“我的” | **P0** |
| R5 | `GET /reviews` | `submitter` 语义未定义（actor_id / 显示名 / `me` / 多选） | 前端各自猜 | **P0** |
| R6 | `GET /reviews` | `status` 与 `review_conclusion` 枚举不同名 | 前端映射易错 | P1 |
| R7 | `GET /reviews` | 缺 `reviewer_id` / `reviewer_name` / `reviewed_at` | 负责人无法看“谁评的” | P1 |
| R8 | `GET /reviews` | 缺 `review_latency`（评审耗时） | 无法判断“提交慢还是评审慢” | P1 |
| R9 | `GET /reviews` | 分页无 `limit` 上限、`offset` 上限、`total` 口径 | 与 P0 不一致 | P1 |
| R10 | `GET /reviews` | 错误码只有 2 个 | 前端无法分类处理 | **P0** |
| R11 | `GET /today` | `project_id=all` 与现有实现冲突（项目必须存在、每段 SQL 硬编码 `project_id = ?`） | all 模式直接 404 | **P0** |
| R12 | `GET /today` | items 缺 `project_name` | 跨项目无法区分 | **P0** |
| R13 | `GET /today` | `memory` 段无 all 语义（`memoryHealth` 需要单项目） | all 模式记忆健康数字错 | **P0** |
| R14 | `GET /today` | `projects[]` 无分页/上限/排序定义 | 项目多时响应膨胀 | P1 |
| R15 | `GET /today` | `project` 字段在 all 模式下的取值未定义 | 前端类型不确定 | P1 |
| R16 | `GET /today` | `impacts_to_check` 回填请求的 `projectId`（`today.mjs:449`） | all 模式会输出 `project_id: 'all'` | **P0** |
| R17 | `GET /inbox` | `buildReviewRequests` 无 project 过滤、无 actor 过滤，`total` 全局 | 单项目筛选无效 | **P0** |
| R18 | `GET /inbox` | `buildImpactsToCheck` 无 project 过滤；`scope_project_id` 可能为 `NULL` | 单项目筛选无效 + 违反“每项带 project_id” | **P0** |
| R19 | `GET /inbox` | `projects` 摘要标注“可选” | 前端无法依赖 | P1 |
| R20 | `GET /inbox` | `project_id` 参数未在现有路由透传 | 参数被忽略 | **P0** |
| R21 | `GET /trunk` | `?item=` 未登记进 `docs/08 §3` | 契约不完整 | P1 |
| R22 | `?focus=` | 枚举、非法值、大小写、组合规则未定义 | 前端各自实现 | **P0** |
| R23 | 深链 | 重复点击同一链接不触发定位 | 用户以为“没跳” | P1 |
| R24 | 深链 | `quality=gap` 与 `item=` 组合语义未定义 | 可能定位不到 | P1 |

### 6.1 Review List 字段缺口

| 编号 | 字段 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F1 | 行集 | `submission_id` 主键 + “任务 submitted”筛选 | 改为**提交维度**：行集 = 该项目下“任务最新提交”（`include_history=1` 时为全部提交）；行状态由该提交的最新 review 决定 | **P0** |
| F2 | `status` | `awaiting\|confirmed\|rejected\|needs_info` | 增加 `superseded`（无 review 且任务非 `submitted`）；枚举固定 5 值 | **P0** |
| F3 | `review_conclusion` | `null \| confirm \| reject \| needs_info` | 与 `status` 统一命名：`review_conclusion ∈ confirm\|reject\|needs_info\|null`，并明确 `status = review_conclusion` 的映射表（`confirm→confirmed`） | P1 |
| F4 | `reviewer` | 无 | 增加 `reviewer_id`、`reviewer_name`、`reviewer_type` | P1 |
| F5 | `review_latency` | 无 | 增加 `review_latency_seconds`（`reviewed_at - submitted_at`，无 review 为 `null`） | P1 |
| F6 | `age_hours` | 浮点 `3.5` | 改为 `age_seconds`（整数）；`age_hours` 保留为派生展示值 | P1 |
| F7 | `sla` | 只有 `sla_breached` 布尔 | 增加 `sla_hours`、`sla_deadline`、`sla_remaining_seconds`（负数为已超时）、`sla_source: 'default'\|'project'` | **P0** |
| F8 | `submitter` | `act_x` | 增加 `submitter_name`、`submitter_type`（`human\|agent\|service\|legacy`）；`submitted_by` 可能是显示名（`submissions.mjs:181` 只要求非空） | **P0** |
| F9 | `project_name` | 有 | 保留；`project_id=all` 时必填 | — |
| F10 | `requirement_id` | 有 | 增加 `requirement_title`（列表内直接显示需求名，少一次跳转） | P2 |
| F11 | `href` | 无 | 增加 `href`（前端路由 `/sap-cloud/project/:id/review/:submissionId`），与 P0 §4.1 一致 | P1 |
| F12 | `can_review` | 无 | 增加 `can_review_detail`（复用 P1 `review-context` 的判定），列表据此显示 `[去评审]` 或 `[查看结论]` | P1 |
| F13 | `counts` | 无 | 顶层增加 `counts: { awaiting, confirmed, rejected, needs_info, sla_breached, total }`，与 `items.total` 同查询条件 | **P0** |
| F14 | `sla` 顶层 | 无 | 增加 `sla: { hours, source }`，让 UI 能显示阈值来源 | P1 |
| F15 | `sort` | 无 | 增加 `sort ∈ sla\|submitted_at`，默认 `sla` | **P0** |
| F16 | `include_history` | 无 | 增加 `include_history ∈ 0\|1`，默认 0 | P2 |

**F1 的具体口径（必须写进实现）**

```sql
-- 行集：每个任务的最新提交（与 inbox.mjs:146-151 同口径）
SELECT s.*
  FROM submissions s
 WHERE s.submission_id = (
       SELECT s2.submission_id FROM submissions s2
        WHERE s2.task_id = s.task_id
        ORDER BY s2.submitted_at DESC, s2.submission_id DESC
        LIMIT 1)
   AND s.task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)
```

行状态判定：

```text
latest_review = SELECT * FROM reviews WHERE submission_id = ? ORDER BY reviewed_at DESC, review_id DESC LIMIT 1
task.status = 'submitted' 且 latest_review 为空        → awaiting
latest_review.conclusion = 'confirm'                   → confirmed
latest_review.conclusion = 'reject'                    → rejected
latest_review.conclusion = 'needs_info'                → needs_info
latest_review 为空 且 task.status ≠ 'submitted'        → superseded
```

### 6.2 错误码

| 编号 | 错误码 | 状态码 | 触发条件 | 优先级 |
|---|---|---|---|---|
| E1 | `PROJECT_NOT_FOUND` | 404 | `project_id` 非 `all` 且项目不存在 | 已有 |
| E2 | `REVIEW_STATUS_INVALID` | 400 | `status` 不在 5 值枚举内 | 已有 |
| E3 | `REVIEW_ACTOR_REQUIRED` | 400 | `SAP_AUTH_MODE=required` 且无 actor | **P0** |
| E4 | `ACTOR_NOT_FOUND` | 404 | `actor_id` / `submitter` 指向不存在的 actor | **P0** |
| E5 | `ACTOR_INACTIVE` | 403 | actor 非 active | **P0** |
| E6 | `REVIEW_SORT_INVALID` | 400 | `sort` 不在 `sla\|submitted_at` 内 | P1 |
| E7 | `REVIEW_LIMIT_INVALID` | 400 | `limit` 非数字或 > 50 | P1 |
| E8 | `REVIEW_OFFSET_OUT_OF_RANGE` | 400 | `offset` > 1000 | P1 |
| E9 | `REVIEW_SCOPE_INVALID` | 400 | `project_id=all` 与 `project=prj_x` 同时传 | P1 |
| E10 | `TODAY_PROJECT_REQUIRED` | 400 | 单项目模式缺 `project_id`（保持现有） | 已有 |
| E11 | `TODAY_ACTOR_REQUIRED` | 400 | 缺 `actor_id`（保持现有） | 已有 |
| E12 | `INBOX_ACTOR_REQUIRED` | 400 | 缺 `actor_id`（保持现有） | 已有 |
| E13 | `PROJECT_SCOPE_INVALID` | 400 | `project_id` 既不是 `all` 也不是 `prj_` 前缀 | P1 |

> `project_id=all` **不返回** `PROJECT_NOT_FOUND`；`all` 是保留字，不是项目 ID。

### 6.3 分页

| 编号 | 端点 | 现状 | 建议 | 优先级 |
|---|---|---|---|---|
| G1 | `GET /reviews` | `limit=20&offset=0`，无上限 | `limit` 默认 20、最大 50；`offset` 上限 1000；响应含 `total`/`limit`/`offset`/`has_more` | **P0** |
| G2 | `GET /reviews` | `total` 口径未定义 | `total` = 应用全部筛选后的行数（不含 `limit`/`offset`） | **P0** |
| G3 | `GET /today` | `limit` 默认 5、最大 20、`offset` 上限 1000 | all 模式沿用同一上限；`limit` 是**全局**上限，不是每项目 | **P0** |
| G4 | `GET /today` | `projects[]` 无分页 | `projects` 上限 100，超出 `projects_truncated: true` + `projects_total` | P1 |
| G5 | `GET /inbox` | 三组各自分页（`INBOX_MAX_LIMIT=100`、`INBOX_MAX_OFFSET=480`） | 保持；`project_id` 过滤后 `total` 必须重算 | **P0** |
| G6 | `GET /inbox` | `projects` 摘要“可选” | 定为**必返**：`projects: [{ project_id, name, counts: { unread, review, impact } }]` | P1 |

### 6.4 权限

| 编号 | 问题 | 建议 | 优先级 |
|---|---|---|---|
| P1 | `GET /reviews` 无 actor 校验 | 与 P0 一致：校验 actor 存在且 active；`optional` 模式按 legacy 放行并标注 `actor_type='legacy'` | **P0** |
| P2 | 非项目成员能否读 | 默认**不按成员过滤读**（与 P0 §4.1 一致），UI 显示“只读视图”；是否收紧见 §8 PQ2 | **P0** |
| P3 | `project_id=all` 的可见范围 | 返回所有 active 项目；不按成员过滤（与 P2 一致）；若 PQ2 决策收紧，则 all 模式只含该 actor 所在项目 | **P0** |
| P4 | Agent 能否读 Review List | 能（只读）；操作列只显示 `[查看结论]` | P1 |
| P5 | `submitter` 是否要求是项目成员 | 不要求；但必须是存在且 active 的 actor | P1 |
| P6 | 写操作 | 列表内不提供任何写操作；结论写入只在 Review Workspace（复用 `review.record` 的 `HUMAN_ONLY`） | **P0** |

### 6.5 SLA 口径

| 编号 | 问题 | 建议 | 优先级 |
|---|---|---|---|
| S1 | 阈值来源 | 项目级配置 `projects.review_sla_hours`，缺省 24；响应顶层返回 `sla: { hours, source }` | **P0** |
| S2 | 计算基准 | `sla_deadline = submitted_at + sla_hours`；`sla_remaining_seconds = round((sla_deadline - now)/1000)` | **P0** |
| S3 | 自然小时 vs 工作日 | 默认**自然小时**（不扣周末/节假日），理由：本地 SQLite 无日历配置，且评审 SLA 是内部约定 | P1 |
| S4 | 适用状态 | `sla_breached` 只对 `awaiting` 为 `true`；`confirmed/rejected/needs_info/superseded` 恒 `false`，但 `review_latency_seconds` 仍返回 | **P0** |
| S5 | 排序 | `sort=sla` 时 `(sla_breached DESC, sla_remaining_seconds ASC, submitted_at ASC, submission_id ASC)`；`sort=submitted_at` 时 `(submitted_at DESC, submission_id DESC)` | **P0** |
| S6 | 时钟偏移 | `submitted_at` 晚于 `now` 时 `age_seconds` 取 0，并记 warning；不返回负数 | P1 |
| S7 | 历史统计 | P2 不做趋势图；只提供 `counts.sla_breached` 与 `review_latency_seconds` 供后续扩展 | P2 |

### 6.6 Cross-Project Today / Inbox 字段缺口

| 编号 | 端点 | 缺口 | 建议 | 优先级 |
|---|---|---|---|---|
| F20 | `GET /today` | `project_id=all` 未实现 | `buildToday` 增加 `scope`：`all` 时每段 SQL 的 `project_id = ?` 改为 `project_id IN (active 项目)`；`getProject` 分支跳过 | **P0** |
| F21 | `GET /today` | items 缺 `project_name` | 一次查询 `SELECT project_id, name FROM projects WHERE status='active'` 建 Map，逐 item 回填 `project_name` | **P0** |
| F22 | `GET /today` | `impacts_to_check` 回填 `projectId` | 改为 `row.scope_project_id ?? null`，并归入 `[未归属]` | **P0** |
| F23 | `GET /today` | `memory` 段无 all 语义 | all 模式：`memory` 改为按项目聚合 `[{ project_id, name, memory_health, stale_decisions, missing_rationale }]`，顶层 `counts.memory_health` = 求和 | **P0** |
| F24 | `GET /today` | `project` 字段在 all 模式未定义 | all 模式返回 `project: null` + `scope: 'all'`；单项目保持 `project: { project_id, name }` | P1 |
| F25 | `GET /today` | `projects[]` 元素结构 | `{ project_id, name, counts: { needs_you, blocked, impacts_to_check, memory_health } }`；按 `needs_you` 降序 | **P0** |
| F26 | `GET /inbox` | `project_id` 未透传 | `routes/inbox.mjs` 透传 `project_id`；`buildInbox` 增加 scope | **P0** |
| F27 | `GET /inbox` | 待评审组无 project 过滤 | `buildReviewRequests` 增加 `AND t.project_id = ?`；`total` 用同一条件重算 | **P0** |
| F28 | `GET /inbox` | 影响组无 project 过滤 | `buildImpactsToCheck` 增加 `AND scope_project_id = ?`；`scope_project_id` 为 `NULL` 时只在该组 all 模式出现 | **P0** |
| F29 | `GET /inbox` | items 缺 `project_name` | 同 F21，一次查询回填 | **P0** |
| F30 | `GET /inbox` | `projects` 摘要 | 必返 `{ project_id, name, counts: { unread, review, impact } }` | P1 |
| F31 | `GET /inbox` | 通知的 `project_id` 可为 `NULL` | 归入 `[未归属]`，不丢弃 | P1 |

### 6.7 Memory Deep Links 契约

| 编号 | 缺口 | 建议 | 优先级 |
|---|---|---|---|
| F40 | `?item=` 未登记 | 在 `docs/08 §3` 的 `/project/:id/trunk` 行补 `?item=<item_id>&quality=gap` | P1 |
| F41 | `?focus=` 枚举未定义 | RequirementDetail：`original\|assessment\|decision\|tasks`；TaskDetail：`purpose\|claims\|submissions\|review\|done_when` | **P0** |
| F42 | 非法 `focus` | 忽略 + 控制台 `warn`，不报错、不改页面 | P1 |
| F43 | 大小写 | 归一为小写后匹配 | P2 |
| F44 | `quality=gap` + `item` 组合 | 先按 `item` 定位，再按 `quality` 过滤；不在缺口列表时仍定位并提示 | P1 |
| F45 | 重复点击同一链接 | `onActivated` + `nextTick` 重放；提供 `[再次定位]` 按钮 | P1 |
| F46 | 高亮时长 | 统一 3000ms + 300ms 淡出，类名 `is-deep-link-target` | P1 |
| F47 | 目标不存在 | 页内提示条 + `[清除定位]`，不弹 toast | P1 |
| F48 | 返回路径 | 浏览器后退保留来源筛选与滚动；目标页提供 `← 返回记忆健康`（仅当来源是记忆页） | **P0** |
| F49 | 跨项目缺口 | `href` 带目标对象自己的 `project_id`；跳转后顶栏项目选择器同步切换 | P1 |
| F50 | 无权限/已删除 | 403 页 / “对象不存在或已被删除” + 返回按钮，不显示 500 | P1 |

---

## 7. 可用性检查清单

| 维度 | 检查项 | 判定方法 | 不通过处理 |
|---|---|---|---|
| **10 秒找到待办** | 进入评审工作台默认 `status=awaiting` + `sort=sla`，第一条即最该看的 | 实测 | 改默认值 |
| **10 秒找到待办** | 超时行置顶且有 `⚠` + 文字 | 构造超时数据 | 修排序 |
| **10 秒找到待办** | 1366×768 首屏可见 ≥8 行，无需滚动 | 截图 | 调行高 |
| **10 秒找到待办** | 首屏可交互 ≤1s（本地 SQLite，1k 提交） | 计时 | 拆请求/加索引 |
| **10 秒找到待办** | 顶部 `待评审/已超时/共 N 条` 三个数来自 `counts` | 数据核对 | 补 `counts` |
| **10 秒找到待办** | 筛选后 URL 变化，刷新一致 | 逐项刷新 | 补 query 处理 |
| **跨项目不混淆** | 全部项目模式每个 item 有 `[项目名]` | 视觉走查 | 补 `project_name` |
| **跨项目不混淆** | 同名项目用短 ID 区分 | 构造同名项目 | 补短 ID |
| **跨项目不混淆** | 点击 item 跳到的 `href` 带该 item 自己的 `project_id` | 逐类 item 点击 | 修 `href` 生成 |
| **跨项目不混淆** | `counts.X === X.total === sum(projects[].counts.X)` | 数据核对 | 修聚合 |
| **跨项目不混淆** | `[未归属]` 分组可见，不静默丢弃 | 构造 `scope_project_id IS NULL` | 补分组 |
| **跨项目不混淆** | 单项目视图与 P0 完全一致（回归） | 逐页对比 | 修回归 |
| **深链可返回** | 从 Memory 缺口跳转后，浏览器后退回到缺口列表且筛选保留 | 实测 | 补 `scrollBehavior` |
| **深链可返回** | 目标页有 `← 返回记忆健康`（来源是记忆页时） | 实测 | 补按钮 |
| **深链可返回** | 重复点击同一链接仍定位 | 连续点击 3 次 | 补 `onActivated` 重放 |
| **深链可返回** | 高亮 3 秒后淡出，URL 不变 | 计时 + 检查 URL | 修实现 |
| **深链可返回** | `item` 不存在时页内提示，不弹 toast | 构造非法 `item` | 改提示方式 |
| **深链可返回** | 目标对象已删除显示“不存在或已被删除”+ 返回 | 构造删除 | 补降级 |
| **窄屏** | 1024/1280/1366/1920 四档可用 | 浏览器缩放 | 调布局 |
| **窄屏** | <1200px 评审列表切卡片模式，`[去评审]`/`[复制深链]` 不截断 | 实测 | 改布局 |
| **窄屏** | <1200px 项目摘要卡折叠为 2 列或横向滚动 | 实测 | 改布局 |
| **窄屏** | <1200px Inbox 三组仍可区分，项目名不换行截断 | 实测 | 改布局 |
| **键盘** | `Esc` 清除深链高亮；`/` 聚焦筛选 | 实测 | 补快捷键 |
| **文案** | 中文、动词开头、无“操作成功”空话 | 文案走查 | 改为“已跳转主干条目 item_x” |
| **可访问性** | 超时状态不只靠颜色（`⚠` + 文字） | 灰度截图 | 加文字/图标 |
| **可访问性** | 图标按钮有 `aria-label` | 读屏检查 | 补标签 |
| **可访问性** | 项目徽标颜色不是唯一区分手段 | 灰度截图 | 加文字 |

---

## 8. 开放问题（按优先级）

| ID | 优先级 | 问题 | 影响 | 选项 | 推荐 | 决策人 |
|---|---|---|---|---|---|---|
| PQ1 | **P0** | Review List 的行集用“提交维度”还是“任务维度”？ | 已评审列表能否查到数据 | A 提交维度（最新提交一行，`include_history` 看全部）；B 任务维度（一行一任务） | **A**（brief 的 `submission_id` 主键已暗示提交维度；任务维度无法表达“同一任务多次提交”） | 负责人 |
| PQ2 | **P0** | Review List / 跨项目视图是否按项目成员过滤读？ | 越权可见性 | A 不按成员过滤（与 P0 一致），UI 标“只读视图”；B 按 `project_members` 过滤 | **A**（P0 已定，P2 不单独改权限模型；收紧需单独立决定） | 负责人 |
| PQ3 | **P0** | `project_id=all` 是否纳入 P2 的 Review List？ | 路由与权限 | A 纳入（`/reviews` 全局页）；B 只做项目内 `/project/:id/reviews` | **A**（brief §3 已写 `project_id=all`） | 负责人 |
| PQ4 | **P0** | SLA 阈值是否项目级可配置？ | 指标可信度 | A 项目级 `review_sla_hours`，缺省 24；B 全局常量 24 | **A**（不同项目节奏不同；配置项小、收益大） | 负责人 |
| PQ5 | **P0** | SLA 按自然小时还是工作日？ | 超时判定 | A 自然小时；B 工作日（需日历配置） | **A**（本地 SQLite 无日历配置，工作日口径会引入第二个事实源） | 负责人 |
| PQ6 | **P0** | `?focus=` 的枚举集合？ | 深链可用性 | A 固定枚举（见 §6.7 F41）；B 自由字符串（页面自己解释） | **A**（自由字符串无法校验，前端各自猜） | 负责人 |
| PQ7 | **P0** | `?item=` 是否登记进 `docs/08 §3`？ | 契约完整性 | A 登记；B 不登记（只写在 P0/P1 规格里） | **A**（08 是 URL 契约的唯一入口） | 负责人 |
| PQ8 | P1 | `gaps` 是否跨项目（P1 PQ8 未决）？ | 深链的 `project_id` 来源 | A 只当前项目；B 跨项目聚合 | **A**（与 P1 推荐一致；跨项目缺口需要额外的可见性规则） | 负责人 |
| PQ9 | P1 | Inbox 的 `projects` 摘要是否必返？ | 前端依赖 | A 必返；B 可选 | **A**（“可选”字段会让前端写两套逻辑） | 负责人 |
| PQ10 | P1 | Review List 是否需要 `sort=sla` 作为默认？ | 首屏效率 | A 默认 `sla`；B 默认 `submitted_at`（brief 原口径） | **A**（brief 的 `submitted_at DESC` 保留为可选项） | 负责人 |
| PQ11 | P1 | 已评审行是否显示 `评审人` 列？ | 负责人视图 | A 显示；B 不显示 | **A**（负责人需要知道谁评的） | 负责人 |
| PQ12 | P1 | `[未归属]` 分组是否 P2 就做？ | 数据完整性 | A 做（`scope_project_id IS NULL` 归入未归属）；B 直接过滤掉 | **A**（过滤掉会静默丢数据） | 负责人 |
| PQ13 | P2 | Review List 是否需要 `include_history`？ | 列表复杂度 | A P2 就做；B 后续再做 | **B**（默认只显示最新提交已覆盖 90% 场景） | 负责人 |
| PQ14 | P2 | 跨项目 Today 是否需要“按提交人聚合”视图？ | 负责人视图 | A 做（`group_by=submitter`）；B 不做 | **B**（P2 先做项目维度，提交人维度是增量） | 负责人 |
| PQ15 | P2 | 深链高亮是否需要“再次定位”按钮？ | 重复点击体验 | A 需要；B 只靠 `onActivated` 重放 | **A**（按钮是可见的兜底，成本低） | 负责人 |

---

## 9. 与现有代码/文档的差异清单（供同步）

| 来源 | 差异 | 建议动作 |
|---|---|---|
| `center/src/db/today.mjs:607-634` | `buildToday` 要求 `project_id` 必填且项目必须存在，`all` 会 404 | 增加 `scope='all'` 分支，跳过 `getProject` |
| `center/src/db/today.mjs:243,247,252,256,277,281` | 每段 SQL 硬编码 `project_id = ?` | 改为 scope 条件（`project_id = ?` 或 `project_id IN (...)`） |
| `center/src/db/today.mjs:449` | `impacts_to_check` 回填请求的 `projectId` | 改为 `row.scope_project_id ?? null` |
| `center/src/db/today.mjs:292,309,326,343` | items 只有 `project_id`，无 `project_name` | 一次查询项目 Map 回填 |
| `center/src/db/today.mjs:642-650` | `memory` 段落依赖单项目 `projectId` | all 模式改为按项目聚合 |
| `center/src/db/inbox.mjs:140-175` | `buildReviewRequests` 无 project/actor 过滤，`total` 全局 | 增加 `project_id` 条件并重算 `total` |
| `center/src/db/inbox.mjs:178-189` | `buildImpactsToCheck` 无 project 过滤 | 增加 `scope_project_id` 条件 |
| `center/src/db/inbox.mjs:27-34` | `scope_project_id` 来自 `LEFT JOIN`，可能为 `NULL` | 归入 `[未归属]`，不丢弃 |
| `center/src/http/routes/inbox.mjs` | 未透传 `project_id` | 透传并交给 `buildInbox` |
| `center/src/http/routes/review.mjs:39` | 只有 `review-context` / `patch` / `comments`，无列表端点 | 新增 `GET /reviews`（`backend-review-list`） |
| `center/src/db/submissions.mjs:181` | `submitted_by` 只要求非空，可能是显示名 | Review List 增加 `submitter_type` 快照，兼容 legacy |
| `center/src/db/schema.sql:203-214` | `reviews` 无 `updated_at`；`conclusion` 枚举 `confirm/reject/needs_info` | Review List 的 `status` 映射按此枚举，不新增枚举值 |
| `center/src/db/schema.sql:264-285` | `impact_items` 无 `project_id` 列 | 跨项目过滤必须 join `trunk_changes` / `artifacts`（复用 `IMPACT_SCOPE_SQL`） |
| `docs/08 §3` | 页面清单无 `/project/:id/reviews`、无 `/reviews`；Trunk 行无 `?item=` | 增补三条 |
| `web/src/router.js:27-126` | 无 `/project/:id/reviews`、无 `/reviews` | `frontend-review-list` 增加 |
| `web/src/nav.js` | 项目内导航无“评审工作台” | 在“交付执行”组增加 |
| `web/src/views/RequirementDetail.vue`、`TaskDetail.vue` | 无 `?focus=` 处理 | `frontend-memory-links` 增加 |
| `web/src/views/Trunk.vue` | `?item=` 已支持，但无“重复点击重放”与“不在缺口列表”提示 | 补 `onActivated` 重放与提示条 |
| `docs/p2/P2-brief.md §3` | `status=awaiting` 定义为“任务 submitted 且最新提交没有 review” | 改为提交维度 + 5 值行状态（见 F1/F2） |
| `docs/p2/P2-brief.md §4` | `counts` 为“各项目求和” | 明确为各段全局 `total`，且 `sum(projects[].counts.X) === counts.X` |
| `docs/p2/P2-brief.md §5` | `projects` 摘要“可选” | 改为必返（见 PQ9） |
| `docs/p2/P2-brief.md §6` | `?focus=` 只有两个例子 | 补全枚举（见 F41） |

---

## 10. 验收对照（P2-brief §8）

| P2-brief 验收项 | 本规格对应 | 补充 |
|---|---|---|
| `npm test` 全量通过 | §6 每个错误码至少 1 条测试 | 覆盖 `all` 模式、`[未归属]`、`superseded` |
| `npm run e2e` 通过 | §4、§5 主流程 | 补“进入评审工作台 → 点行 → 工作台 → 后退保留筛选”e2e |
| `npm --prefix web run build` 通过 | §1–§5 | 不新增前端依赖 |
| `npm run memory:check` 通过 | §3 | 不改 registry 层结构 |
| Review List / Cross-Project Today / Cross-Project Inbox 有新测试 | §6.1–§6.6 | 每个端点至少：成功、404、`all` 模式、空态、越界 |
| 真实服务冒烟：reviews 200、`today?project_id=all` 200、`inbox?project_id=all` 200 | §6.1–§6.6 | 另加 `reviews?project_id=all` 200、`reviews?status=confirmed` 非空 |
| 不创建 git commit | 不涉及 | 由主 Agent 统一处理 |

### 10.1 文件分工对照（P2-brief §2）

| 规格章节 | 落地文件 |
|---|---|
| §1、§4、§6.1–§6.5 | `center/src/db/reviews.mjs`、`center/src/http/routes/reviews.mjs`、`center/test/reviews.test.mjs`（backend-review-list）；`web/src/views/Reviews.vue`、`web/src/api.js`、`web/src/router.js`、`web/src/nav.js`（frontend-review-list） |
| §2、§5、§6.6 | `center/src/db/today.mjs`、`center/src/db/inbox.mjs`、`center/test/today.test.mjs`、`center/test/inbox.test.mjs`（backend-cross-project）；`web/src/views/Today.vue`、`web/src/views/Inbox.vue`（frontend-cross-project） |
| §3、§6.7 | `web/src/views/Trunk.vue`、`web/src/views/RequirementDetail.vue`、`web/src/views/TaskDetail.vue`（frontend-memory-links） |
| §6、§9、§10 | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步（lead） |
