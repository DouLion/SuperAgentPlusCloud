# P3 需求与 UX 规格

> 状态：P3 实现基线（已按 `P3-brief.md §1.1` 的决策落地；后续变更走新决定）。
> 依据：`docs/p3/P3-brief.md`、`docs/p2/P2-spec.md`、`docs/p1/P1-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`、`center/src/db/schema.sql`、`center/src/db/projects.mjs`、`center/src/db/reviews.mjs`、`center/src/observability/metrics.mjs`、`center/src/http/routes/*.mjs`、`center/src/auth/policy.mjs`、`web/src/views/Reviews.vue`、`web/src/views/Agents.vue`、`web/src/views/Settings.vue`、`web/src/router.js`、`web/src/nav.js`、`web/src/api.js`。
> 范围：只定义 P3 的产品表面、交互规则、信息架构与契约缺口。不改代码，不改其他文档。
> 阅读方式：第 1–3 节是“谁用、长什么样、怎么走”，第 4–5 节是线框与状态，第 6 节是“接口还缺什么”，第 7 节是“怎么验收”，第 8 节是“需要谁拍板”，第 9 节是“和现有代码的差异”，第 10 节是“验收对照”。

---

## 0. 结论摘要

P3-brief 的方向正确（SLA 可配置 + 评审入口全局化 + Agent 状态可运营），但契约存在 **9 类缺口**。不补齐会让三个 Agent 各自猜测、SLA 数字对不上、Agent 控制台与现有页面互相打架、MPAC 摘要变成内网探针：

1. **`PATCH /projects/:id` 已实现，但没有权限、字段白名单和可信 actor**：`updateProject` 允许改 `name`/`purpose`/`scope_summary`/`policy_ref`，路由不调用 `assertCan`，事件 `actor` 直接取请求体 `body.actor`（可伪造），`name` 传 `null` 会触发 `NOT NULL` 约束变成 500。brief 只写了一条路由，这些边界全没定义。
2. **`review_sla_hours` 写路径已校验，但新建与历史脏值仍漏**：`schema.sql:16` 已有该列、`store.mjs:300` 已有 `ensureColumn` 迁移；`updateProject` 已做 1–720 校验，但 `createProject` 不接收该字段、`listProjects` 原样返回。历史脏值（0、负数、REAL）没有兜底。
3. **`null` 语义与“未设置”不可区分**：brief 说“`null` 表示恢复默认 24”，但列本身可空，`null` 同时表示“从未设置”。响应必须补 `sla_effective_hours` + `sla_source`，否则前端无法显示“当前生效 24 小时（默认）”。
4. **SLA 变更会静默重算历史 awaiting 行**：`reviews.mjs` 每次现算 `sla_deadline`，改配置后所有进行中评审立刻按新阈值重判。brief 没定义“重算还是快照”，这会让负责人看到“昨天正常、今天全超时”却无法解释。
5. **`stuck` 已按 brief 补齐，但缺 `age_seconds`/`project_name`/`detail`**：`decorateStuck` 已补 `purpose`/`status`/`reason`/`age_hours`，与 brief 一致；但 `age_hours` 是浮点（违反 P2 F6 的整数秒），跨项目控制台没有 `project_name`，也没有 `detail`/`since_at` 解释“为什么卡住”。
6. **`review_overdue` 硬编码 24 小时**：`metrics.mjs:12` 的 `REVIEW_OVERDUE_MS` 与项目级 `review_sla_hours` 冲突。项目设 1 小时，卡住判定仍按 24 小时，Agent 控制台的“卡住 0”与评审列表的“已超时 3”会同时出现。
7. **`routes/agents.mjs` 已实现但未注册**：`db/agents.mjs`（305 行）与 `routes/agents.mjs`（20 行）已由 backend-agents 落地，但 `center/src/http/server.mjs` 只导入了 `routes/agent.mjs`（P4），**没有**导入 `routes/agents.mjs`；不注册则 `GET /agents/overview` 永远 404。测试文件 brief 写的 `projects.test.mjs`/`agents.test.mjs` 也不存在，应复用 `observability.test.mjs`、`actors.test.mjs`、`reviews.test.mjs`。
8. **Agent 控制台会删掉现有管理能力**：`Agents.vue` 现在有主体表（含停用主体）、委派、卡住、凭据、能力五块；brief 的三标签（主体/卡住/统计）不含管理动作。若按 brief 重写，新建主体、启停、发凭据、委派、能力配置会全部消失。
9. **MPAC 摘要已能跑，但错误泄漏 + 无地址白名单 + 阻塞主流程**：`mpacOverview` 已用全局 `WebSocket` 发 `SESSION_SUMMARY`，1.5s 超时；但失败时把 `err.message` 原样放进 `error`（可能含 URL/堆栈），URL 不做 loopback 校验（任意地址 = SSRF 面），且 `await` 在 `buildAgentOverview` 主路径上，MPAC 慢时整个概览最多卡 1.5s。

以下逐节给出可执行定义。

## 0.1 实现状态（当前）

- 项目评审 SLA 设置 / 全局评审列表 / Agent 控制台（Center + 可选 MPAC）已落地。
- P3 后端定向测试 35 项通过；全量 `npm test` 503 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：`PATCH /projects/:id` 200、`GET /projects/:id` 200、`GET /agents/overview` 200、`GET /reviews?project_id=all` 200。
- 未完成：Review List `submission_index` 徽标、`submitter=me`、跨项目分页“加载更多”的边界文案、MPAC 写入、完整 policy 收紧。

---

## 1. 项目评审 SLA 设置用户故事

### 1.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **O 负责人** | 项目 `owner` / `direction` 角色的人员 actor | 项目节奏变快，把 24 小时改成 8 小时 | 1 分钟内改完，知道改了会影响哪些进行中的评审 | 数据库字段、SQL |
| **V 评审者** | 项目 `reviewer` / `owner` 角色的人员 actor | 看到“已超时”，想确认阈值是多少、谁改的 | 阈值来源可见，改不了也不想改 | 项目配置页布局 |
| **A Agent** | `actors.type='agent'` | 读评审列表判断优先级 | 只读阈值，不能改 | 设置页 |

> 说明：SLA 是项目治理约定，**只有人员可改**（建议 `project.update` 进入 `HUMAN_ONLY`，见 §8 PQ1）。Agent 与服务账号一律 403。

### 1.1 O 负责人

#### US-SLA-O1｜1 分钟改完项目评审时限
**故事**：我在设置页选中项目，把“评审时限”从 24 改成 8，保存后立刻在评审列表看到新阈值生效。

**验收标准**
- AC-SLA-O1-1：设置页有“评审 SLA”分区，含当前项目名 + 短 ID、`review_sla_hours` 数字输入、`[保存]`、`[恢复默认 24 小时]`。
- AC-SLA-O1-2：保存只发一个请求 `PATCH /sap-cloud/api/projects/:id`，body 为 `{ "review_sla_hours": 8 }`；不发送其他字段。
- AC-SLA-O1-3：保存成功后，分区显示“当前生效：8 小时（项目配置）”，并刷新同页的“进行中评审 N 条 / 已超时 M 条”。
- AC-SLA-O1-4：从进入设置页到保存成功 ≤ 60 秒（含输入与一次失败重试）。
- AC-SLA-O1-5：保存成功后顶栏与评审列表的 SLA tooltip 同步为新值，不需要手动刷新页面。

#### US-SLA-O2｜恢复默认
**故事**：改错了，我点一下“恢复默认”，回到 24 小时，而不是手输 24。

**验收标准**
- AC-SLA-O2-1：`[恢复默认 24 小时]` 发送 `{ "review_sla_hours": null }`，不是 `24`。
- AC-SLA-O2-2：恢复后显示“当前生效：24 小时（默认）”，输入框显示占位符 `24` 且值为空。
- AC-SLA-O2-3：已经是默认值时按钮禁用，tooltip 说明“当前已是默认值”。
- AC-SLA-O2-4：恢复默认同样写 `project.updated` 事件，`reason` 为 `review_sla_hours: 8 → default(24)`。

#### US-SLA-O3｜非法值当场拦住
**故事**：我输了 0、800、3.5，页面立刻告诉我错在哪，而不是保存后才失败。

**验收标准**
- AC-SLA-O3-1：输入框 `min=1`、`max=720`、`step=1`；非整数、越界、空字符串在提交前被前端拦下，提示“请输入 1–720 的整数”。
- AC-SLA-O3-2：后端仍返回 400 `PROJECT_SLA_INVALID` 时，输入框保留原值、标红、下方显示 `code` + 中文原因 + 允许范围，不清空。
- AC-SLA-O3-3：错误提示必须包含实际收到的值与允许范围，例如“800 超出 1–720”。
- AC-SLA-O3-4：网络失败（非 4xx）显示“保存失败，请重试”+ `[重试]`，输入值保留。
- AC-SLA-O3-5：连续点击 `[保存]` 时按钮进入 loading 并禁用，避免重复提交。

#### US-SLA-O4｜改动可追溯、影响可见
**故事**：下周有人问“为什么评审突然全超时了”，我能看到是谁、什么时候、把 24 改成了 8。

**验收标准**
- AC-SLA-O4-1：每次成功修改写一条 `project.updated` 事件，`object_type='project'`、`object_id=project_id`、`actor` 为操作者、`reason` 含旧值→新值。
- AC-SLA-O4-2：事件出现在项目时间线的“主干变化/治理”语义分组中，可点回设置页。
- AC-SLA-O4-3：保存前若项目有 `awaiting` 评审，弹出确认条“修改后，进行中的 N 条评审按新时限重算，其中 M 条可能立即超时”，需二次确认。
- AC-SLA-O4-4：`N`/`M` 来自后端（`PATCH` 响应或 `GET /reviews?project_id=:id&status=awaiting`），不是前端估算。
- AC-SLA-O4-5：确认条可取消，取消不发请求。

### 1.2 V 评审者

#### US-SLA-V1｜阈值来源一眼可见
**故事**：我看到“已超时 +1.2h”，把鼠标放上去就知道是项目配置还是默认值。

**验收标准**
- AC-SLA-V1-1：评审列表 `SLA` 列 tooltip 显示“阈值 8 小时（项目配置）”或“阈值 24 小时（项目默认）”，取自行级 `sla_hours` + `sla_source`。
- AC-SLA-V1-2：all 模式（顶层 `sla.source='per_project'`）下，tooltip 仍按**每行**的 `sla_hours`/`sla_source` 显示，不显示“—”。
- AC-SLA-V1-3：评审者无 `project.update` 权限时，设置页显示只读视图 + “只有项目负责人可以修改评审时限”，不显示可编辑输入框。

#### US-SLA-V2｜Agent 不能改
**故事**：Agent 读到列表里的 SLA，但改不了，避免“改自己的考核标准”。

**验收标准**
- AC-SLA-V2-1：`actors.type='agent'` 调用 `PATCH /projects/:id` 返回 403 `HUMAN_ACTION_REQUIRED`。
- AC-SLA-V2-2：`service` 类型同样 403。
- AC-SLA-V2-3：Agent 读 `GET /projects/:id` 能拿到 `review_sla_hours`（只读）。

### 1.3 非功能

#### US-SLA-N1｜权限与失败
- AC-SLA-N1-1：`SAP_AUTH_MODE=required` 且无 token → 401 `AUTH_REQUIRED`；`optional` 模式按 legacy 放行并写 `actor='legacy'`。
- AC-SLA-N1-2：项目不存在 → 404 `PROJECT_NOT_FOUND`，页面显示“项目不存在或已归档”+ `[返回项目列表]`。
- AC-SLA-N1-3：非 `owner`/`direction` 角色 → 403 `PROJECT_ROLE_REQUIRED`，提示需要负责人角色。
- AC-SLA-N1-4：保存成功但刷新失败 → 显示“已保存，但列表刷新失败 [重试]”，不假装成功也不回滚输入。

#### US-SLA-N2｜窄屏
- AC-SLA-N2-1：<1200px 时“评审 SLA”分区单列堆叠，输入框与按钮不截断。
- AC-SLA-N2-2：1024 宽度下 `[保存]`/`[恢复默认]` 仍完整可见。

---

## 2. 全局评审列表用户故事

### 2.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **O 负责人** | 2–8 人团队、2–5 个项目并行的 owner | 周会前看“哪个项目评审积压最多” | 跨项目筛选、按项目分组、SLA 超时置顶 | 单条 diff |
| **V 评审者** | 项目 `reviewer` / `owner` | 每天两次清空待评审 | 10 秒找到最该看的一条，点开就进工作台 | 项目配置 |
| **S 提交者** | `submissions.submitted_by` 对应 actor（人或 Agent） | 提交后想知道“评审到哪了” | 只看自己的提交，知道下一步做什么 | 别人的提交 |
| **A Agent** | `actors.type='agent'` | 返工前读自己提交的结论 | 只读列表 + 深链 | 排版 |

> 说明：全局列表**只做读**。结论写入只在 Review Workspace（复用 P1 `criterion_results` 阻断）。

### 2.1 O 负责人

#### US-GR-O1｜跨项目总览与筛选
**故事**：打开 `/reviews`，默认就是“全部项目 + 待评审 + SLA 优先”，一眼看到最该处理的项目。

**验收标准**
- AC-GR-O1-1：`/reviews` 默认 `project_id=all`、`status=awaiting`、`sort=sla`；URL 显式写出这三个参数。
- AC-GR-O1-2：筛选维度：`项目`（全部项目 + active 项目多选）、`状态`（5 值）、`提交人`、`排序`、`包含历史提交`。
- AC-GR-O1-3：所有筛选写 URL query：`?project_id=all&status=awaiting&submitter=act_x&sort=sla&include_history=0`；刷新、分享、后退一致。
- AC-GR-O1-4：`[重置]` 清空筛选并回到默认；重置后 URL 只剩 `?project_id=all&status=awaiting&sort=sla`。
- AC-GR-O1-5：项目下拉只含 active 项目；非 active 项目通过 `/project/:id/reviews` 访问。
- AC-GR-O1-6：all 模式表格出现 `项目` 列，位置固定在“任务”之后，显示项目短名 + 项目徽标。

#### US-GR-O2｜按项目分组与下钻
**故事**：我想知道“是项目A 积压还是项目B 积压”，点一下就能只看那个项目。

**验收标准**
- AC-GR-O2-1：all 模式顶部显示项目分组计数条：`项目A 6/2 · 项目B 4/0 · 项目C 2/1`（`待评审/已超时`）。
- AC-GR-O2-2：点击某项目 = 设置 `?project_id=prj_x`，计数条与表格同步。
- AC-GR-O2-3：`counts.X === sum(projects[].counts.X)`；不一致视为缺陷，后端记 warning 并返回 `counts_consistent:false`。
- AC-GR-O2-4：分组计数条最多显示 8 个项目，超出显示“还有 N 个项目 [展开]”。
- AC-GR-O2-5：项目名相同的两个项目用短 ID 区分（`项目A · prj_ab12cd34`）。

#### US-GR-O3｜SLA 与积压可解释
**故事**：我能回答“为什么这个项目评审慢”，而不是只看到一个红色数字。

**验收标准**
- AC-GR-O3-1：`sort=sla` 时 `(sla_breached DESC, sla_remaining_seconds ASC, submitted_at ASC, submission_id ASC)`；超时行恒在顶部。
- AC-GR-O3-2：`SLA` 列三态：`正常 剩 20.5h` / `已超时 +1.2h` / `—`（非 awaiting）。
- AC-GR-O3-3：超时行左侧有 `⚠` 图标 + 文字“已超时”，灰度截图仍可辨。
- AC-GR-O3-4：已评审行显示 `评审人`、`评审时间`、`评审耗时`；awaiting 行这三项显示 `—`。
- AC-GR-O3-5：`counts.sla_breached` 与 `sort=sla` 下 `sla_breached=true` 的行数一致。

### 2.2 V 评审者

#### US-GR-V1｜10 秒内找到最该看的一条
**故事**：进入全局评审页，第一条就是超时或等待最久的待评审。

**验收标准**
- AC-GR-V1-1：默认 `status=awaiting` + `sort=sla`，不默认显示已评审行。
- AC-GR-V1-2：1366×768 首屏（不含浏览器 chrome）可见 ≥ 8 行，第一条无需滚动。
- AC-GR-V1-3：顶部固定显示 `待评审 N`、`已超时 M`、`共 K 条`，三个数来自响应 `counts`，不是前端数出来的。
- AC-GR-V1-4：本地 SQLite、1k 提交量级下，进入页面到首屏可交互 ≤ 1s。
- AC-GR-V1-5：行内操作只有 `[进入评审]`（`can_review_detail` 为真）或 `[查看结论]`，点击进 `/project/:id/review/:submissionId`。

#### US-GR-V2｜深链与刷新
**故事**：我把筛选后的链接发给负责人，他打开看到同样的列表。

**验收标准**
- AC-GR-V2-1：`/reviews` F5 后筛选、排序、`include_history`、已加载页数、滚动位置一致。
- AC-GR-V2-2：从工作台后退回到全局列表，保留筛选与滚动位置（误差 ≤ 50px）。
- AC-GR-V2-3：`[复制深链]` 复制 `/sap-cloud/project/:id/review/:submissionId`，不含 token。
- AC-GR-V2-4：query 键名固定为 `project_id|status|submitter|sort|include_history`；**不使用** `?project=`、`?page=`（P2-spec §4.3 的旧写法在本规格废弃）。

### 2.3 S 提交者

#### US-GR-S1｜只看自己的提交
**故事**：我提交后回到全局列表，点“我的提交”，只看到我提交的。

**验收标准**
- AC-GR-S1-1：`[我的提交]` 快捷筛选等价于 `?submitter=me`，写进 URL。
- AC-GR-S1-2：`submitter=me` 由服务端按 `actor_id` 解析；无 `actor_id` 返回 400 `REVIEW_ACTOR_REQUIRED`。
- AC-GR-S1-3：`actor_id` 不存在返回 404 `ACTOR_NOT_FOUND`，不返回空列表。
- AC-GR-S1-4：`actor_id` 非 active 返回 403 `ACTOR_INACTIVE`。
- AC-GR-S1-5：提交者看不到“确认通过/打回”入口（复用 P1 `can_review_detail`）。

#### US-GR-S2｜知道下一步做什么
**故事**：被打回的提交，我能直接看到打回理由并跳去返工。

**验收标准**
- AC-GR-S2-1：`status=rejected` 行显示 `打回：<reason 前 40 字>`，hover 显示全文。
- AC-GR-S2-2：`status=needs_info` 行显示 `需补充：<reason 前 40 字>`。
- AC-GR-S2-3：点击行进入评审工作台并锚定“评审结论”区块（`?focus=review`）。
- AC-GR-S2-4：`status=superseded` 行显示“已失效（任务已重新认领或关闭）”，不显示空白状态。

### 2.4 非功能（空态 / 分页 / 权限）

#### US-GR-N1｜空态分四种，不混成一句“暂无数据”
- AC-GR-N1-1：**无 active 项目** → “还没有启用的项目”+ `[去项目列表]`。
- AC-GR-N1-2：**有项目但无任何提交** → “所选项目还没有提交记录”。
- AC-GR-N1-3：**有提交但筛选后无结果** → “没有符合筛选条件的提交”+ `[重置筛选]`。
- AC-GR-N1-4：**`include_history=1` 且任务只有最新提交** → 与默认视图一致，不额外提示。
- AC-GR-N1-5：加载中为骨架 8 行，不是“暂无数据”。
- AC-GR-N1-6：接口失败显示 `code` + 中文原因 + `[重试]`，保留筛选与已加载行。

#### US-GR-N2｜分页与“加载更多”
- AC-GR-N2-1：`limit` 默认 20、最大 50；`offset` 上限 1000；响应含 `total`/`limit`/`offset`/`has_more`。
- AC-GR-N2-2：“加载更多”按 `offset += items.length` 累加，`has_more=false` 时按钮消失并显示“共 K 条”。
- AC-GR-N2-3：`offset` 越界返回 400 `REVIEW_OFFSET_OUT_OF_RANGE`，UI 显示“没有更多了”，不回退到第 1 页。
- AC-GR-N2-4：`include_history=1` 时同一任务多行，行内显示“第 N 次提交”徽标，避免误认为重复数据。

#### US-GR-N3｜权限与只读
- AC-GR-N3-1：`project_id=all` 返回所有 active 项目，不按成员过滤（沿用 P2 PQ2）；UI 顶部显示“只读视图”。
- AC-GR-N3-2：列表内不提供任何写操作；结论写入只在 Review Workspace。
- AC-GR-N3-3：Agent actor 可读，操作列只显示 `[查看结论]`。
- AC-GR-N3-4：`project_id=all` 与 `project_id=prj_x` 同时传 → 400 `REVIEW_SCOPE_INVALID`。

---

## 3. Agent 控制台用户故事

### 3.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **O 负责人** | 项目 owner / 团队负责人 | 早上看“哪些 Agent 活着、哪些卡住了” | 30 秒看懂全局运行态，能下钻到卡住任务 | 凭据管理细节 |
| **A Agent** | `actors.type='agent'` | 开工前确认自己没被判定卡住 | 看到自己的在线/卡住状态与原因 | 别人的能力配置 |
| **Ops 运维** | 人员管理员 actor | 排查“为什么 MPAC 摘要为空” | 看到降级原因与稳定错误码 | 业务数据 |

### 3.1 O 负责人

#### US-AC-O1｜30 秒看懂运行态
**故事**：打开 Agent 控制台，顶部四个数字就告诉我“几个主体、几个在线、几个卡住、几个待评审”。

**验收标准**
- AC-AC-O1-1：顶部固定 4 个指标：`主体`、`在线`、`卡住`、`待评审`，每个数字下有一行口径说明（hover 或副文案）。
- AC-AC-O1-2：`主体` = `stats.actors`（active 主体数）；`在线` = `stats.online`；`卡住` = `stats.stuck`；`待评审` = `counts.awaiting`（与 Review List 同口径）。
- AC-AC-O1-3：四个数字来自同一次 `GET /agents/overview` 响应，共享同一个 `generated_at`；页面显示“数据时间 HH:mm:ss”。
- AC-AC-O1-4：任一指标为 0 显示 `0`，不显示 `-`；接口失败显示 `—` + `[重试]`。
- AC-AC-O1-5：从打开页面到四个数字可读 ≤ 30 秒（本地 SQLite，10 主体 / 1k 任务）。

#### US-AC-O2｜卡住任务可定位、可处置
**故事**：看到“卡住 3”，展开就知道是哪三个任务、卡在哪、等了多久。

**验收标准**
- AC-AC-O2-1：`卡住` 标签按 `kind` 分组：`租约即将到期` / `提交后长期未评审` / `心跳停滞`，每组显示数量。
- AC-AC-O2-2：每行显示：任务短 ID + `purpose`、项目名、`kind` 中文、等待时长（`age_seconds` 人员可读）、`detail`。
- AC-AC-O2-3：`purpose` 为空时回退任务短 ID，不留空白。
- AC-AC-O2-4：每行提供 `[打开任务]` → `/project/:id/tasks/:taskId`；`review_overdue` 额外提供 `[去评审]` → `/project/:id/review/:submissionId`（若存在最新提交）。
- AC-AC-O2-5：`kind` 不只靠颜色区分，必须有中文文字。
- AC-AC-O2-6：`stuck` 超过 `limit` 时显示“仅显示前 N 条，共 M 条”+ `[加载更多]`。

#### US-AC-O3｜统计只读、可解释
**故事**：我想知道“平均认领要多久、租约过期率多少”，但不希望控制台改任何数据。

**验收标准**
- AC-AC-O3-1：`统计` 标签显示 `open_tasks`、`submitted_tasks`、`actors`、`online`，以及 `avg_claim_latency_ms`、`lease_expiry_rate`、`avg_review_latency_ms`、`outbox_pending`。
- AC-AC-O3-2：每个指标有口径说明（hover），例如“租约过期率 = 过期 owner 认领 / 全部 owner 认领”。
- AC-AC-O3-3：控制台**不提供**任何写操作（不认领、不释放、不重试、不改 SLA）。
- AC-AC-O3-4：`pipelineStats` 部分失败时，该指标显示 `—` + “该指标暂不可用”，其余指标正常显示。

### 3.2 A Agent

#### US-AC-A1｜自查状态
**故事**：我开工前看一眼自己是不是 `online`、有没有被判定卡住。

**验收标准**
- AC-AC-A1-1：`主体` 标签可按 `actor_id` 过滤，Agent 能看到自己的 `type`、`status`、`presence`、`last_seen_at`、`active_claims`。
- AC-AC-A1-2：`presence` 显示中文：`在线` / `空闲` / `从未活动`，不只靠颜色。
- AC-AC-A1-3：Agent 读接口不产生 `events` 写入（只读）。

#### US-AC-A2｜不伪造状态
**故事**：Agent 不能把自己的状态改成“在线”，也不能清掉“卡住”。

**验收标准**
- AC-AC-A2-1：控制台无“上线/下线/标记已处理”按钮。
- AC-AC-A2-2：`PATCH /agents/overview` 不存在；任何写请求返回 405。
- AC-AC-A2-3：`presence` 只由服务端按 `last_used_at` 计算，客户端传值无效。

### 3.3 Ops 运维

#### US-AC-Ops1｜MPAC 摘要可见
**故事**：我想知道“MPAC 里现在有几个活跃任务、几个冲突”，但不需要进 MPAC。

**验收标准**
- AC-AC-Ops1-1：控制台顶部有 MPAC 摘要条，显示 `已连接` / `未配置` / `连接失败` 三态 + 参与者数 + 冲突数 + 拉取时间。
- AC-AC-Ops1-2：成功时显示 `active_intents`、`conflicts`、`participants[].principal_id/role/intent_count`。
- AC-AC-Ops1-3：摘要条可折叠；折叠后只显示状态点 + “MPAC 2/1”。
- AC-AC-Ops1-4：摘要条提供 `[复制诊断信息]`，复制 `configured/available/error/latency_ms/fetched_at`，**不含** sidecar URL 与 token。

#### US-AC-Ops2｜降级可解释
**故事**：MPAC 连不上时，我知道是“没配置”“超时”还是“协议不匹配”，而不是一个空白。

**验收标准**
- AC-AC-Ops2-1：未配置 → 显示“未配置 MPAC_SIDECAR_URL”+ `[如何配置]`（展开只读说明，不跳外部链接）。
- AC-AC-Ops2-2：连接失败 → 显示稳定错误码中文：`连接超时` / `握手失败` / `协议不匹配` / `地址非法`，附 `[重试]`。
- AC-AC-Ops2-3：错误信息**不显示**完整 URL、token、堆栈。
- AC-AC-Ops2-4：MPAC 失败不影响主体/卡住/统计三个标签的加载。
- AC-AC-Ops2-5：`latency_ms` 超过 1500ms 时摘要条标记“慢”，不阻塞首屏。

#### US-AC-Ops3｜管理入口不丢
**故事**：我仍能在同一处新建主体、停用、发凭据、看委派和能力。

**验收标准**
- AC-AC-Ops3-1：控制台保留 `管理` 入口（标签或次级页），含新建主体、启用/停用、凭据签发/撤销、委派、能力配置。
- AC-AC-Ops3-2：管理动作沿用现有 `requireAdmin` 规则（人员管理员）；Agent/服务账号 403。
- AC-AC-Ops3-3：管理动作成功后刷新主体表与顶部 `主体`/`在线` 指标。
- AC-AC-Ops3-4：管理入口对非管理员隐藏，只显示只读运行态。

### 3.4 非功能

#### US-AC-N1｜只读与权限
- AC-AC-N1-1：`GET /agents/overview` 在 `required` 模式校验 actor 存在且 active；无 actor 401 `AUTH_REQUIRED`。
- AC-AC-N1-2：读全局主体状态不要求管理员（与 P2 只读一致）；MPAC 摘要段要求管理员或具备 `observability.read` 能力。
- AC-AC-N1-3：`project_id=all` 与 `project_id=prj_x` 同时传 → 400 `AGENTS_SCOPE_INVALID`。
- AC-AC-N1-4：`project_id=prj_x` 不存在 → 404 `PROJECT_NOT_FOUND`；`project_id=all` 不触发 404。

#### US-AC-N2｜窄屏
- AC-AC-N2-1：<1200px 时 4 个指标折成 2×2，不横向滚动。
- AC-AC-N2-2：三个标签在 1024 宽度下仍可切换，标签文字不截断。
- AC-AC-N2-3：卡住表格在窄屏切卡片，`[打开任务]` 不截断。

---

## 4. 线框

### 4.1 Settings SLA 线框

```text
┌─ /sap-cloud/settings ────────────────────────────────────────────────────────────────┐
│ 系统设置                                                            [保存] [重置]   │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ ▸ 项目工作区                                                                         │
│ ▾ 评审 SLA                                                                           │
│   当前项目：项目A（prj_ab12cd34）                          [切换项目]                │
│   ┌────────────────────────────────────────────────────────────────────────────────┐ │
│   │ 评审时限（小时）   [ 24 ]     范围 1–720；留空表示使用默认 24 小时             │ │
│   │ 当前生效：24 小时（默认） · 进行中评审 6 条，其中 2 条已超时                   │ │
│   └────────────────────────────────────────────────────────────────────────────────┘ │
│   [恢复默认 24 小时]      修改后，进行中的评审按新时限重算。                         │
│ ▸ 系统设置                                                                           │
│ ▸ 通知偏好                                                                           │
│ ▸ 数据库健康                                                                         │
└──────────────────────────────────────────────────────────────────────────────────────┘

窄屏（<1200px）：
┌─ /sap-cloud/settings ──────────────────────────┐
│ 评审 SLA                                       │
│ 当前项目：项目A（prj_ab12cd34）                │
│ [切换项目]                                     │
│ 评审时限（小时）                               │
│ [ 24 ]                                         │
│ 范围 1–720；留空表示默认 24 小时               │
│ 当前生效：24 小时（默认）                      │
│ 进行中 6 条 · 已超时 2 条                      │
│ [保存]  [恢复默认 24 小时]                     │
└────────────────────────────────────────────────┘
```

规则：

| 规则 | 定义 |
|---|---|
| 项目来源 | 复用顶栏 `localStorage.sap.projectId`；未选项目时显示空态 + `[去项目列表]` |
| 输入 | `el-input-number`，`min=1`、`max=720`、`step=1`；空值表示默认 |
| 保存 | 单字段 `PATCH`；成功刷新当前分区与评审列表缓存 |
| 失败 | 保留输入 + `code` + 中文原因 + `[重试]` |
| 影响提示 | 有 `awaiting` 时二次确认，显示 `N`/`M` |
| 权限 | 非 `owner`/`direction` 只读，隐藏输入与按钮 |

### 4.2 Global Reviews 线框

```text
┌─ /sap-cloud/reviews?project_id=all&status=awaiting&sort=sla ─────────────────────────┐
│ 评审工作台（全部项目）   待评审 12   已超时 3   共 12 条          [复制深链]         │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ 项目 [全部项目(5) ▾]  状态 [待评审 ▾]  提交人 [全部 ▾]  排序 [SLA 优先 ▾]           │
│ [ ] 包含历史提交                                        [重置]   共 12 条            │
│ 项目A 6/2 · 项目B 4/0 · 项目C 2/1                                    还有 2 个 [展开]│
├────┬──────────────────┬───────────┬─────────┬──────────┬──────────┬────────┬─────────┤
│    │ 项目 / 任务 / 需求│ 提交人     │ 提交时间 │ 等待时长  │ SLA      │ 状态   │ 操作     │
├────┼──────────────────┼───────────┼─────────┼──────────┼──────────┼────────┼─────────┤
│ ⚠  │ [项目A] task_ij90│ 张三(人)  │ 昨天08:30│ 25.2 小时│ 已超时   │ 待评审 │ [进入评审]│
│    │ 登录页评审        │           │         │          │ +1.2h    │        │ [复制深链]│
│    │ req_ab12cd34     │           │         │          │          │        │         │
├────┼──────────────────┼───────────┼─────────┼──────────┼──────────┼────────┼─────────┤
│    │ [项目B] task_ef56│ 李四(Agent)│ 09:10   │ 3.5 小时 │ 正常     │ 待评审 │ [进入评审]│
│    │ 路由迁移          │           │         │          │ 剩 20.5h │        │ [复制深链]│
│    │ req_cd34ef56     │           │         │          │          │        │         │
├────┼──────────────────┼───────────┼─────────┼──────────┼──────────┼────────┼─────────┤
│    │ [项目C] task_gh78│ 王五(人)  │ 08:02   │ 4.1 小时 │ —        │ 已打回 │ [查看结论]│
│    │ 主干替换          │           │         │          │          │ 打回：…│ [复制深链]│
└────┴──────────────────┴───────────┴─────────┴──────────┴──────────┴────────┴─────────┘
│ 1 2 3 … 共 12 条                                                     [加载更多 9 条] │
└──────────────────────────────────────────────────────────────────────────────────────┘

窄屏（<1200px）卡片模式：
┌─ /sap-cloud/reviews ─────────────────────────────────────────┐
│ 评审工作台（全部项目）  待评审 12  已超时 3                  │
│ [项目▾] [状态▾] [提交人▾] [排序▾] [重置]                      │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ ⚠ 已超时 +1.2h                                    待评审 │ │
│ │ [项目A] task_ij90kl12  登录页评审                        │ │
│ │ 需求 req_ab12cd34 · 张三(人) · 昨天 08:30 · 等待 25.2 小时│ │
│ │                              [进入评审] [复制深链]       │ │
│ └──────────────────────────────────────────────────────────┘ │
│ [加载更多 9 条]                                              │
└──────────────────────────────────────────────────────────────┘
```

规则：

| 规则 | 定义 |
|---|---|
| 行集 | 提交维度：默认每个任务最新提交；`include_history=1` 时全部提交 |
| 行状态 | `awaiting/confirmed/rejected/needs_info/superseded`（5 值） |
| 排序 | 默认 `sort=sla`；`sort=submitted_at` 为可选项 |
| 分页 | `limit` 默认 20、最大 50；`offset` 上限 1000；`has_more` 控制加载更多 |
| 深链 | `?project_id=&status=&submitter=&sort=&include_history=`；刷新与分享一致 |
| 空态 | 四种（无项目 / 无提交 / 筛选无结果 / 历史无额外行） |
| 错误 | 顶部错误条 + `code` + 中文原因 + `[重试]`，保留筛选 |
| 权限 | 只读；写操作只在 Review Workspace |
| 窄屏 | <1200px 切卡片；`[进入评审]`/`[复制深链]` 不截断 |

### 4.3 Agent Console 线框

```text
┌─ /sap-cloud/agents ──────────────────────────────────────────────────────────────────┐
│ Agent 控制台   数据时间 09:42:10                                        [刷新]       │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ [主体 3] [在线 2] [卡住 1] [待评审 5]                                                │
│  └ active 主体  └ 15 分钟内活动 └ 需人处理   └ 与评审列表同口径                      │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ ● MPAC 已连接 · 参与者 2 · 冲突 1 · 拉取 09:42:10                     [详情▾] [重试] │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ [主体] [卡住] [统计] [管理]                                                          │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ 主体                                                                                 │
│ ┌──────┬──────────┬────────┬────────┬──────────────┬────────────┬──────────────────┐ │
│ │ 类型 │ 显示名    │ 状态   │ 在线   │ 活跃认领      │ 最近活动    │ 能力            │ │
│ ├──────┼──────────┼────────┼────────┼──────────────┼────────────┼──────────────────┤ │
│ │ 人员 │ 张三      │ active │ 在线   │ 1            │ 09:40      │ review:standard │ │
│ │ Agent│ coder-1   │ active │ 在线   │ 2            │ 09:41      │ task:standard   │ │
│ │ 服务 │ backup    │ active │ 空闲   │ 0            │ 昨天 22:00 │ —               │ │
│ └──────┴──────────┴────────┴────────┴──────────────┴────────────┴──────────────────┘ │
│                                                                                      │
│ 卡住（1）                                                                            │
│ ▾ 提交后长期未评审（1）                                                              │
│ ┌──────────────────┬──────────┬──────────────────┬──────────┬──────────────────────┐ │
│ │ 任务             │ 项目     │ 原因             │ 等待     │ 操作                 │ │
│ │ task_ij90kl12    │ 项目A    │ 提交后 25 小时未评审 │ 25.2 小时 │ [打开任务] [去评审] │ │
│ └──────────────────┴──────────┴──────────────────┴──────────┴──────────────────────┘ │
│                                                                                      │
│ 统计                                                                                 │
│ open_tasks 5 · submitted_tasks 1 · actors 3 · online 2                               │
│ 平均认领 12 分钟 · 租约过期率 4.2% · 平均评审耗时 6.1 小时 · outbox 待发 0           │
└──────────────────────────────────────────────────────────────────────────────────────┘

窄屏（<1200px）：
┌─ /sap-cloud/agents ──────────────────────────┐
│ [主体 3] [在线 2]                            │
│ [卡住 1] [待评审 5]                          │
│ ● MPAC 已连接 2/1                            │
│ [主体] [卡住] [统计] [管理]                  │
│ ┌──────────────────────────────────────────┐ │
│ │ 提交后长期未评审（1）                    │ │
│ │ task_ij90kl12 · 项目A                    │ │
│ │ 等待 25.2 小时                           │ │
│ │ [打开任务] [去评审]                      │ │
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

规则：

| 规则 | 定义 |
|---|---|
| 指标 | 4 个：主体 / 在线 / 卡住 / 待评审；同一 `generated_at` |
| 标签 | 主体 / 卡住 / 统计 / 管理（管理仅管理员可见） |
| 主体 | 类型、显示名、状态、在线、活跃认领、最近活动、能力 |
| 卡住 | 按 `kind` 分组；任务、项目、原因、等待时长、操作 |
| 统计 | open/submitted/actors/online + 流水线指标；只读 |
| MPAC | 三态 + 参与者/冲突 + 拉取时间；失败显示稳定错误码 |
| 降级 | MPAC 失败不影响其他标签；单指标失败显示 `—` |
| 窄屏 | 指标 2×2；表格切卡片；关键操作不截断 |

### 4.4 页面状态矩阵

| 页面 | 加载 | 空 | 失败 | 无权限/状态不允许 |
|---|---|---|---|---|
| Settings SLA | 分区骨架 + 输入禁用 | 未选项目：空态 + `[去项目列表]` | 保留输入 + `code` + `[重试]` | 只读视图 + 原因 |
| Global Reviews | 骨架 8 行 | 四种文案 | 顶部错误条 + `[重试]` | 只读视图 + 原因 |
| Agent Console | 指标 `—` + 骨架 | 无主体/无卡住/无统计分别提示 | 单段 `{error}`，其余正常 | 管理入口隐藏 |

---

## 5. 交互规则汇总

| 规则 | 定义 |
|---|---|
| SLA 输入 | 整数 1–720；空值 = 默认 24；非整数/越界前端拦截，后端二次校验 |
| SLA 生效 | 保存后立即重算所有 `awaiting` 行；不加快照列 |
| SLA 来源 | 行级 `sla_source ∈ default\|project`；all 模式顶层 `per_project` |
| 全局评审默认 | `project_id=all` + `status=awaiting` + `sort=sla` |
| 全局评审行集 | 提交维度；`include_history=1` 时全部提交 |
| 全局评审深链 | `project_id\|status\|submitter\|sort\|include_history`；废弃 `project`/`page` |
| 我的提交 | `submitter=me` + `actor_id`；缺 actor 400 |
| Agent 指标 | 主体=active 数；在线=presence online；卡住=stuck 数；待评审=counts.awaiting |
| Agent 只读 | 控制台无写操作；管理动作单独入口 |
| MPAC | 只读摘要；失败不影响主流程；错误脱敏 |

---

## 6. API 契约评审

### 6.0 总体问题清单

| 编号 | 端点 / 对象 | 问题 | 影响 | 优先级 |
|---|---|---|---|---|
| P1 | `PATCH /projects/:id` | 已实现，但路由不调用 `assertCan` | 匿名/Agent 可改 SLA | **P0** |
| P2 | `PATCH /projects/:id` | 允许改 `name`/`purpose`/`scope_summary`/`policy_ref`，无字段白名单 | 可改任意项目字段；`name=null` 触发 500 | **P0** |
| P2b | `PATCH /projects/:id` | 事件 `actor` 取 `body.actor` | 事件操作者可伪造 | **P0** |
| P3 | `PATCH /projects/:id` | 无并发控制（项目表无 `updated_at`） | 静默覆盖他人修改 | P1 |
| P4 | `review_sla_hours` | 写路径已校验；`createProject` 仍不校验，历史脏值未处理 | 新建项目可写脏值；旧数据可能越界 | **P0** |
| P5 | `review_sla_hours` | `null` 与“未设置”不可区分 | 前端无法显示生效值 | **P0** |
| P6 | `project.updated` | 事件已写入；`reason` 为 `更新项目字段：…`，未登记进 `docs/04` | 时间线语义分组缺类型 | P1 |
| P7 | SLA 变更 | 是否重算历史 awaiting 未定义 | “昨天正常今天全超时”无法解释 | **P0** |
| P8 | `GET /reviews` | 无 `actor_id`，`submitter=me` 无法实现 | 提交者视角缺失 | **P0** |
| P9 | `GET /reviews` | 响应无 `projects[]` | 无法做项目分组计数条 | **P0** |
| P10 | `GET /reviews` | all 模式顶层 `sla.hours=null` | tooltip 无法显示阈值 | P1 |
| P11 | `GET /reviews` | `include_history=1` 的 counts/SLA 口径未定义 | 行数与计数对不上 | P1 |
| P12 | 全局评审 URL | 与 P2-spec §4.3 的 `?project=&page=` 冲突 | 分享链接丢筛选 | **P0** |
| P13 | `GET /agents/overview` | `routes/agents.mjs` 已实现但 `server.mjs` 未注册 | 端点永远 404 | **P0** |
| P14 | `stuck` | 已补 `purpose`/`status`/`reason`/`age_hours`；仍缺 `age_seconds`/`project_name`/`detail` | 跨项目无法区分项目；无法解释原因 | **P0** |
| P15 | `stuck` | `review_overdue` 硬编码 24h | 与项目 SLA 冲突 | **P0** |
| P16 | `actors` | 只返回 active，与现有页面冲突 | 管理功能回退 | **P0** |
| P17 | `is_online`/`last_seen` | 已派生；口径是“凭据最近使用 15 分钟”，不含心跳 | Agent 在线数字可能偏低 | P1 |
| P18 | `stats` | 三个数据源拼接，部分失败语义未定义 | 指标可能互相矛盾 | P1 |
| P19 | 顶部“待评审” | 与 `stats.submitted_tasks` 口径不明 | 两个数字对不上 | P1 |
| P20 | MPAC | 已实现 `SESSION_SUMMARY` + 1.5s 超时；字段白名单/鉴权未定义 | 摘要字段不可依赖 | **P0** |
| P21 | MPAC | 任意 `MPAC_SIDECAR_URL` 直连 = SSRF 面 | 内网探针 | **P0** |
| P22 | MPAC | `error` 原样透出 `err.message` | 泄漏 URL/堆栈 | **P0** |
| P26 | MPAC | `await mpacOverview` 在概览主路径 | 概览最多阻塞 1.5s | P1 |
| P23 | 错误码 | 缺 `PROJECT_FIELD_READONLY`/`AGENTS_SCOPE_INVALID`/`MPAC_*` | 前端无法分类处理 | P1 |
| P24 | 分页 | `actors` 无上限、`stuck` 无 limit/排序 | 响应膨胀 | P1 |
| P25 | 文档 | `docs/08 §3` 未登记 `/reviews`、`/agents` | URL 契约不完整 | P1 |

### 6.1 SLA 设置

| 编号 | 字段 / 规则 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F1 | 路由 | **已实现** `PATCH /projects/:id` | 保留；`handler` 只接受 `review_sla_hours` | **P0** |
| F2 | 字段白名单 | **已实现** 还允许 `name`/`purpose`/`scope_summary`/`policy_ref` | P3 只保留 `review_sla_hours`；其他字段 400 `PROJECT_FIELD_READONLY` | **P0** |
| F3 | 校验 | **已实现** 1–720 整数、`null` 恢复默认；接受可解析为整数的字符串 | 保持；拒绝小数/布尔/对象/越界 | **P0** |
| F4 | 错误 details | **已实现** 中文原因，无结构化 `details` | 增加 `{ field:'review_sla_hours', received, min:1, max:720 }` | P1 |
| F5 | 响应 | **已实现** 完整 project 行，无生效值 | 增加 `sla_effective_hours`、`sla_source`、`sla_changed_from` | **P0** |
| F6 | 事件 | **已实现** `project.updated`，reason 为 `更新项目字段：…` | 改为 `review_sla_hours: 24 → 8`；恢复默认写 `→ default(24)` | P1 |
| F7 | 并发 | **无** `If-Match`；项目表无 `updated_at` | P3 先做“最后写入胜出 + 事件留痕”；后续加 `updated_at` | P2 |
| F8 | 创建时设置 | **不支持**（`createProject` 不接收该字段） | `createProject` 接受 `review_sla_hours` 并复用同一校验 | P2 |
| F9 | 历史脏值 | **未处理** | 读取时 `NULLIF`/`CASE` 兜底：非 1–720 视为 `NULL` 并在日志告警 | P1 |
| F10 | 权限 | **未实现**：路由不调用 `assertCan` | 新增 `project.update` 动作，`HUMAN_ONLY` + `owner\|direction` | **P0** |
| F11 | 事件 actor | **可伪造**：`actor: pick(patch,'actor') ?? 'system'` | 从 `req` 解析 actor，忽略 body 中的 `actor` | **P0** |
| F12 | `name` 空值 | **可写 `null`** → `NOT NULL` 约束 → 500 | `name` 非空校验，400 `PROJECT_NAME_INVALID`；或 P3 不允许改 `name` | **P0** |
| F13 | 幂等 | 同值也写事件 | 值未变时返回 200 + `PROJECT_SLA_UNCHANGED`，不写事件 | P1 |

**F3 的具体口径**

```text
review_sla_hours:
  undefined        → 400 PROJECT_SLA_INVALID（PATCH 必须显式传该字段）
  null             → 写 NULL，生效值 24，source=default
  integer 1..720   → 写该值，生效值 = 该值，source=project
  "24"（可解析为整数的字符串）→ 接受，写 24（兼容表单）
  其他（0/-1/721/3.5/true/对象/空串）→ 400 PROJECT_SLA_INVALID
```

### 6.2 全局评审

| 编号 | 字段 / 规则 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F20 | 路由 | `/reviews`，复用 `Reviews.vue` 的 `global` 模式 | 新增路由 + `GlobalReviews.vue` 薄封装；`Reviews.vue` 增加 `mode` prop | **P0** |
| F21 | 默认参数 | `project_id=all` | 默认 `project_id=all&status=awaiting&sort=sla` | **P0** |
| F22 | query 键名 | `?project_id=all&status=&submitter=&sort=` | 固定 `project_id\|status\|submitter\|sort\|include_history`；废弃 `project`/`page` | **P0** |
| F23 | `actor_id` | 未提 | `GET /reviews` 接受可选 `actor_id`；`required` 模式必填 | **P0** |
| F24 | `submitter=me` | 未提 | 服务端解析为 `actor_id`；缺 actor 400 `REVIEW_ACTOR_REQUIRED` | **P0** |
| F25 | `projects[]` | 未提 | all 模式返回 `[{project_id,name,counts:{awaiting,sla_breached,total}}]` | **P0** |
| F26 | 顶层 `sla` | 未提 | all 模式 `{hours:null,source:'per_project'}`；行级 `sla_hours`/`sla_source` 必返 | P1 |
| F27 | `include_history` | 开关 | `1` 时行集=全部提交；非最新提交行 `sla_breached=false`、`sla_source='history'` | P1 |
| F28 | `counts` | 未提 | 与行集同条件，不受 `status` 过滤影响（沿用 P2） | **P0** |
| F29 | 空态 | “空态” | 四种文案（§2.4 US-GR-N1） | P1 |
| F30 | 权限 | 未提 | 沿用 P2 PQ2：不按成员过滤读；UI 标“只读视图” | P1 |

### 6.3 Agent 概览

| 编号 | 字段 / 规则 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F40 | 端点 | **已实现** `GET /agents/overview?project_id=<id\|all>` | 保留；**必须在 `server.mjs` 注册 `routes/agents.mjs`** | **P0** |
| F41 | `actors[]` | **已实现** `is_online`/`last_seen` | 保留；补 `presence` 原值，便于 UI 区分 `idle`/`never` | P1 |
| F42 | `actors` 范围 | **已实现** 只 active | 默认只 active；`include_disabled=1` 时返回全部（管理入口用） | P1 |
| F43 | `stuck[]` | **已实现** `purpose`/`status`/`reason`/`age_hours` | 补 `age_seconds`（整数）、`project_name`、`detail`、`since_at` | **P0** |
| F44 | `stuck` 上限 | **已实现** 固定 50 | 增加 `limit`/`offset` 参数（默认 50、最大 200）；返回 `stuck_total`/`stuck_truncated` | P1 |
| F45 | `stuck` 排序 | **未定义**（`stuckTasks` 原顺序） | `(kind 优先级, age_seconds DESC)` | P1 |
| F46 | `review_overdue` | **仍硬编码 24h** | 按项目 `review_sla_hours` 计算；默认 24 | **P0** |
| F47 | `stats` | **已实现** 5 个数字 | 保留；增加 `partial_errors[]` 与 `generated_at` 一致性校验 | P1 |
| F48 | 顶部“待评审” | **未定义** | 用 `counts.awaiting`（Review List 同口径），不用 `submitted_tasks` | P1 |
| F49 | MPAC | **已实现** `SESSION_SUMMARY` | 按 §6.8 补字段白名单、稳定错误码、地址校验、异步化 | **P0** |
| F50 | 权限 | **未实现** | `required` 模式校验 actor；MPAC 段要求管理员或 `observability.read` | P1 |
| F51 | `age_seconds` | **缺失**（只有浮点 `age_hours`） | 增加整数 `age_seconds`；`age_hours` 保留为派生展示值 | **P0** |
| F52 | `project_name` | **缺失** | 一次查询项目 Map 回填，跨项目控制台必填 | **P0** |
| F53 | `detail` | **缺失** | 透出 `stuckTasks[].detail`，解释“为什么卡住” | P1 |
| F54 | MPAC 错误 | **原样透出** `err.message` | 映射为稳定码：`MPAC_TIMEOUT`/`MPAC_HANDSHAKE_FAILED`/`MPAC_PROTOCOL_MISMATCH`/`MPAC_SIDECAR_URL_INVALID` | **P0** |
| F55 | MPAC 阻塞 | **`await` 在主路径** | 与 `actorStatus`/`stuckTasks` 并行；摘要缓存 5s；超时不超过 1.5s | P1 |
| F56 | MPAC 字段 | **成功返回** `participants`（数字）/`conflicts`/`session_id?` | 统一为 `participants_count`/`conflicts`；补 `latency_ms`/`fetched_at`；未配置也返回 `available:false` | P1 |

**F43 的映射表（必须写进实现）**

```text
stuckTasks 实际字段                         overview 输出字段（现状 → 建议）
kind: lease_expiring|review_overdue|
      heartbeat_stale                  →   reason = kind（现状已有）；补 kind 原值
task_id                                →   task_id（已有）
project_id                             →   project_id（已有）+ project_name（建议补）
—                                      →   purpose = tasks.purpose（已有，空则 null）
—                                      →   status = tasks.status（已有）
since / lease_expires_at /
  last_heartbeat_at                    →   since_at（建议补，取参考时间）
—                                      →   age_seconds = max(0, now - since)（建议补，整数）
—                                      →   age_hours = round(age_seconds/3600*10)/10（已有，派生）
detail                                 →   detail（建议补）
```

### 6.4 错误码

| 编号 | 错误码 | 状态码 | 触发条件 | 优先级 |
|---|---|---|---|---|
| E1 | `PROJECT_NOT_FOUND` | 404 | `project_id` 非 `all` 且项目不存在 | 已有 |
| E2 | `PROJECT_SLA_INVALID` | 400 | `review_sla_hours` 非 1–720 整数且非 `null`（**已实现**） | **P0** |
| E3 | `PROJECT_FIELD_READONLY` | 400 | PATCH 含白名单外字段（**未实现**） | **P0** |
| E25 | `PROJECT_NAME_INVALID` | 400 | `name` 为空/`null`/非字符串（**未实现**，当前会 500） | **P0** |
| E4 | `PROJECT_SLA_UNCHANGED` | 200 | 新值与当前生效值相同（幂等，不写事件） | P1 |
| E5 | `AUTH_REQUIRED` | 401 | `required` 模式无 token | 已有 |
| E6 | `AUTH_INVALID` | 401 | token 无效/撤销/过期 | 已有 |
| E7 | `HUMAN_ACTION_REQUIRED` | 403 | Agent/服务账号调用 PATCH | **P0** |
| E8 | `PROJECT_ROLE_REQUIRED` | 403 | 非 `owner`/`direction` | **P0** |
| E9 | `REVIEW_PROJECT_REQUIRED` | 400 | 缺 `project_id` | 已有 |
| E10 | `REVIEW_STATUS_INVALID` | 400 | `status` 不在 5 值内 | 已有 |
| E11 | `REVIEW_SORT_INVALID` | 400 | `sort` 不在枚举内 | 已有 |
| E12 | `REVIEW_LIMIT_INVALID` | 400 | `limit` 非 1–50 整数 | 已有 |
| E13 | `REVIEW_OFFSET_OUT_OF_RANGE` | 400 | `offset` > 1000 | 已有 |
| E14 | `REVIEW_SCOPE_INVALID` | 400 | `all` 与具体 `project_id` 混传 | 已有 |
| E15 | `REVIEW_ACTOR_REQUIRED` | 400 | `submitter=me` 但无 `actor_id` | **P0** |
| E16 | `ACTOR_NOT_FOUND` | 404 | `actor_id`/`submitter` 不存在 | **P0** |
| E17 | `ACTOR_INACTIVE` | 403 | actor 非 active | **P0** |
| E18 | `AGENTS_SCOPE_INVALID` | 400 | `project_id` 既非 `all` 也非 `prj_` 前缀 | **P0** |
| E19 | `AGENTS_ACTOR_REQUIRED` | 400 | `required` 模式缺 actor | **P0** |
| E20 | `MPAC_UNAVAILABLE` | 200 | MPAC 段降级（HTTP 仍 200，`mpac.available=false`）（**未实现**） | **P0** |
| E21 | `MPAC_TIMEOUT` | 200 | 1500ms 内未收到摘要（**未实现**，当前透出中文超时文本） | **P0** |
| E22 | `MPAC_HANDSHAKE_FAILED` | 200 | WS 握手失败（**未实现**） | **P0** |
| E23 | `MPAC_PROTOCOL_MISMATCH` | 200 | 响应缺 `type=SESSION_SUMMARY` 或缺字段（**未实现**） | **P0** |
| E24 | `MPAC_SIDECAR_URL_INVALID` | 200 | URL 非 loopback / 非 ws(s)（**未实现**） | **P0** |

> `MPAC_*` 不改变 HTTP 状态码：Agent 概览主体成功、MPAC 段降级，HTTP 200 + `mpac.available=false`。

### 6.5 权限

| 编号 | 问题 | 建议 | 优先级 |
|---|---|---|---|
| P1 | 谁能 PATCH 项目 SLA | 新增 `project.update`，`HUMAN_ONLY`；`owner`/`direction` 可执行 | **P0** |
| P2 | `optional` 模式 | 按 legacy 放行，事件 `actor='legacy'` | P1 |
| P3 | 谁能读全局评审 | 沿用 P2：校验 actor 存在/active，不按成员过滤 | P1 |
| P4 | 谁能读 Agent 概览 | `required` 模式校验 actor；不要求管理员 | P1 |
| P5 | 谁能看 MPAC 摘要 | 管理员或 `observability.read` 能力 | P1 |
| P6 | Agent 能否读概览 | 能（只读）；不能写 | P1 |
| P7 | 管理动作 | 沿用 `requireAdmin`（人员管理员） | P1 |

### 6.6 分页与上限

| 编号 | 端点 | 现状 | 建议 | 优先级 |
|---|---|---|---|---|
| G1 | `GET /reviews` | `limit` 默认 20、最大 50；`offset` 上限 1000 | 保持 | — |
| G2 | `GET /reviews` | `total` 口径已定义 | 保持；`include_history=1` 时 `total` 按全部提交 | P1 |
| G3 | `GET /agents/overview` | `actors` 无上限 | `actors` 上限 500，超出 `actors_truncated:true` + `actors_total` | P1 |
| G4 | `GET /agents/overview` | `stuck` 无 limit | `limit` 默认 50、最大 200；`offset` 上限 1000 | P1 |
| G5 | `GET /agents/overview` | 无分页参数 | 接受 `limit`/`offset`，只作用于 `stuck` | P1 |

### 6.7 SLA 边界

| 编号 | 问题 | 建议 | 优先级 |
|---|---|---|---|
| S1 | 变更后历史行 | 重算（不加快照列）；UI 二次确认 + 事件留痕 | **P0** |
| S2 | 自然小时 vs 工作日 | 自然小时（沿用 P2 PQ5） | — |
| S3 | 适用状态 | `sla_breached` 只对 `awaiting` 为 true | — |
| S4 | 时钟偏移 | `submitted_at > now` 时 `age_seconds=0`；`sla_remaining_seconds` clamp 到 `sla_hours*3600` | P1 |
| S5 | 整数约束 | 列固定 `INTEGER`；拒绝小数；读取时兜底脏值 | **P0** |
| S6 | `review_overdue` | 按项目 SLA；默认 24 | **P0** |
| S7 | 边界值 | `remaining === 0` 不算超时（`< 0` 才算） | P1 |
| S8 | all 模式 | 每行按自己项目的 SLA；顶层 `per_project` | P1 |

### 6.8 MPAC 安全边界

| 编号 | 问题 | 建议 | 优先级 |
|---|---|---|---|
| M1 | URL 来源 | 只读 `MPAC_SIDECAR_URL`；空 = 未配置 | **P0** |
| M2 | 地址白名单 | **未实现**；建议只允许 `ws://127.0.0.1:*`、`ws://[::1]:*`、`ws://localhost:*`；其他 200 + `MPAC_SIDECAR_URL_INVALID` | **P0** |
| M3 | 远程例外 | **未实现**；需要显式 `MPAC_SIDECAR_ALLOW_REMOTE=1` 才允许非 loopback | **P0** |
| M4 | 协议 | **已实现**：只发一次 `{type:'SESSION_SUMMARY', request_id}`；不订阅、不 ACK、不写 | **P0** |
| M5 | 超时 | **已实现**：连接 + 首帧合计 1500ms；超时主动 `close()` | **P0** |
| M6 | 大小上限 | 单帧 ≤ 64KB；超出按协议不匹配处理 | P1 |
| M7 | 字段白名单 | 只透出 `session_id`/`participants_count`/`conflicts`；若 sidecar 返回参与者明细，只取 `principal_id`/`role`/`intent_count` | **P0** |
| M8 | 不透出 | `objective`、`files`、`reason`、原始 payload、token | **P0** |
| M9 | 错误脱敏 | **未实现**：当前返回 `err.message`；建议只返回稳定码，不返回 URL、堆栈、sidecar 原始错误文本 | **P0** |
| M10 | token | **未实现**；若 sidecar 需要 token，用 `MPAC_SIDECAR_TOKEN`，只在握手头使用，禁止日志与响应 | **P0** |
| M11 | 缓存 | **未实现**；摘要缓存 5s，同一进程内并发请求合并 | P1 |
| M12 | 只读证明 | **已实现**：不调用 MPAC 写工具；不产生 Center `events` | **P0** |
| M13 | 依赖 | **已实现**：Node ≥26 全局 `WebSocket`，不新增第三方依赖 | — |

**MPAC 摘要响应 schema（建议）**

```json
{
  "configured": true,
  "available": true,
  "error": null,
  "latency_ms": 12,
  "fetched_at": "2026-12-22T01:42:10.000Z",
  "participants_count": 2,
  "conflicts": 1,
  "session_id": "sess_x"
}
```

> 现状：`mpacOverview` 成功时返回 `{configured:true, available:true, participants:<数字>, conflicts:<数字>, session_id?}`；未配置时返回 `{configured:false, reason:'MPAC_SIDECAR_URL not set'}`（无 `available`）；失败时返回 `{configured:true, available:false, error:<原始 message>}`。上表是建议的统一形态。

降级形态（建议）：

```json
{ "configured": false, "available": false, "error": null, "latency_ms": null, "fetched_at": null, "participants_count": null, "conflicts": null, "session_id": null }
{ "configured": true,  "available": false, "error": "MPAC_TIMEOUT", "latency_ms": 1500, "fetched_at": "ISO", "participants_count": null, "conflicts": null, "session_id": null }
```

---

## 7. 可用性检查清单

| 维度 | 检查项 | 判定方法 | 不通过处理 |
|---|---|---|---|
| **SLA 设置 1 分钟完成** | 进入设置页 → 选中项目 → 输入 → 保存 ≤ 60s | 计时 | 合并步骤 / 默认值预填 |
| **SLA 设置 1 分钟完成** | 保存只发 1 个请求，body 只有 `review_sla_hours` | 抓包 | 拆分请求 |
| **SLA 设置 1 分钟完成** | 成功后当前生效值立即更新，无需刷新 | 实测 | 补响应字段 |
| **SLA 设置 1 分钟完成** | 非法值前端拦截，后端错误保留输入 | 构造 0/800/3.5 | 补校验 |
| **SLA 设置 1 分钟完成** | 恢复默认 1 次点击，不发 24 | 抓包 | 改 null |
| **SLA 设置 1 分钟完成** | 有 awaiting 时二次确认显示 N/M | 构造数据 | 补影响提示 |
| **SLA 设置 1 分钟完成** | 修改后时间线能看到旧值→新值 | 点时间线 | 补事件 |
| **全局评审 10 秒找到待办** | 默认 `awaiting` + `sla`，第一条即最该看 | 实测 | 改默认 |
| **全局评审 10 秒找到待办** | 超时行置顶且有 `⚠` + 文字 | 构造超时 | 修排序 |
| **全局评审 10 秒找到待办** | 1366×768 首屏 ≥ 8 行 | 截图 | 调行高 |
| **全局评审 10 秒找到待办** | 首屏可交互 ≤ 1s（1k 提交） | 计时 | 拆请求/加索引 |
| **全局评审 10 秒找到待办** | 顶部三个数来自 `counts` | 数据核对 | 补 counts |
| **全局评审 10 秒找到待办** | 项目分组计数条可点，点击后筛选生效 | 实测 | 补 `projects[]` |
| **全局评审 10 秒找到待办** | `[我的提交]` 一次点击生效 | 实测 | 补 actor 参数 |
| **全局评审 10 秒找到待办** | 深链刷新/分享后筛选一致 | 逐项刷新 | 补 query 处理 |
| **全局评审 10 秒找到待办** | 加载更多累加正确，`has_more=false` 消失 | 构造 100 条 | 修 offset |
| **全局评审 10 秒找到待办** | 四种空态文案不同 | 构造四种数据 | 补文案 |
| **Agent 状态 30 秒看懂** | 4 个指标首屏可见，含口径说明 | 截图 | 调布局 |
| **Agent 状态 30 秒看懂** | 四个数字同一 `generated_at` | 数据核对 | 补字段 |
| **Agent 状态 30 秒看懂** | 卡住按 `kind` 分组，中文原因 | 视觉走查 | 补映射 |
| **Agent 状态 30 秒看懂** | 卡住行有 `purpose` 与等待时长 | 数据核对 | 补字段 |
| **Agent 状态 30 秒看懂** | `[打开任务]`/`[去评审]` 深链正确 | 逐行点击 | 修 href |
| **Agent 状态 30 秒看懂** | MPAC 三态可辨，失败不影响其他标签 | 断网/未配置 | 补降级 |
| **Agent 状态 30 秒看懂** | 错误不显示 URL/token/堆栈 | 构造失败 | 脱敏 |
| **Agent 状态 30 秒看懂** | 统计指标有口径说明 | hover 检查 | 补说明 |
| **窄屏** | 1024/1280/1366/1920 四档可用 | 浏览器缩放 | 调布局 |
| **窄屏** | Settings SLA 输入与按钮不截断 | 实测 | 改布局 |
| **窄屏** | Global Reviews <1200px 切卡片，操作不截断 | 实测 | 改布局 |
| **窄屏** | Agent 指标 2×2，标签可切换 | 实测 | 改布局 |
| **窄屏** | 卡住表格切卡片，`[打开任务]` 可见 | 实测 | 改布局 |
| **键盘** | `/` 聚焦筛选；`Esc` 关闭确认条 | 实测 | 补快捷键 |
| **文案** | 中文、动词开头、无“操作成功”空话 | 文案走查 | 改为“已保存，评审时限 8 小时” |
| **可访问性** | 超时/在线/卡住不只靠颜色 | 灰度截图 | 加文字/图标 |
| **可访问性** | 图标按钮有 `aria-label` | 读屏检查 | 补标签 |

---

## 8. 开放问题（按优先级）

| ID | 优先级 | 问题 | 影响 | 选项 | 推荐 | 决策人 |
|---|---|---|---|---|---|---|
| PQ1 | **P0** | `PATCH /projects/:id` 的权限动作与角色？ | 谁能改 SLA | A 新增 `project.update`，`HUMAN_ONLY` + `owner\|direction`；B 复用 `decision.confirm`；C 不校验 | **A**（SLA 是治理约定，Agent 不能改自己的考核标准） | 负责人 |
| PQ2 | **P0** | PATCH 是否只允许 `review_sla_hours` 白名单？ | 是否成为任意字段后门 | A 白名单，其他字段 400；B 保留现有 `name`/`purpose`/`scope_summary`/`policy_ref` 可写 | **A**（现状已允许这 4 个字段；`name=null` 会 500，且绕开 `createProject` 的校验） | 负责人 |
| PQ3 | **P0** | SLA 变更是否重算历史 awaiting 行？ | 历史口径与可解释性 | A 重算（不加快照列）；B 按提交时快照（需新列） | **A**（brief 明确“不新增领域对象”；UI 二次确认 + 事件留痕足够解释） | 负责人 |
| PQ4 | **P0** | `null` 的语义？ | 默认值表达 | A `null` = 恢复默认，响应补 `sla_effective_hours`/`sla_source`；B `null` = 未设置，另加 `reset` 端点 | **A**（与 `reviews.mjs` 的 `COALESCE` 口径一致） | 负责人 |
| PQ5 | **P0** | 全局评审 URL 与 query 键名？ | 深链与分享 | A `/reviews` + `project_id\|status\|submitter\|sort\|include_history`；B 沿用 P2 §4.3 的 `?project=&page=` | **A**（与 P2 已实现的 `Reviews.vue` 参数一致） | 负责人 |
| PQ6 | **P0** | `/reviews` 是否返回 `projects[]` 分组计数？ | P2 AC-RL-O1-2 能否落地 | A 返回（仅 all 模式）；B 不返回，前端自己算 | **A**（前端自己算会与 `counts` 不一致） | 负责人 |
| PQ7 | **P0** | `submitter=me` 与 actor 校验？ | 提交者视角 | A 接受 `actor_id`，`me` 解析；缺 actor 400；B 只做 `submitter=<id>` | **A**（brief 明确“提交者”角色） | 负责人 |
| PQ8 | **P0** | Agent 控制台是否替换现有 `Agents.vue` 管理功能？ | 能力回退 | A 不替换，管理移到独立标签/页；B 按 brief 三标签重写 | **A**（brief“不做”未列管理功能，删除即回退） | 负责人 |
| PQ9 | **P0** | `review_overdue` 是否按项目 SLA？ | 卡住与超时数字一致 | A 按项目 SLA；B 保持 24h 常量 | **A**（否则项目设 1h 时两个页面矛盾） | 负责人 |
| PQ10 | **P0** | `is_online` 口径？ | 在线数字可信度 | A `presence==='online'`（`last_used_at` 15 分钟）；B 用心跳 | **A**（沿用现有 observability；心跳口径作为后续增强，需在 UI 注明） | 负责人 |
| PQ11 | **P0** | MPAC 安全边界？ | SSRF / 信息泄漏 | A 只允许 loopback + 1.5s 超时 + 字段白名单 + 错误脱敏；B 任意 URL | **A**（Center 是本地进程，任意 URL 即内网探针） | 负责人 |
| PQ12 | **P0** | `stuck` 上限与排序？ | 响应膨胀与可读性 | A `limit` 默认 50、最大 200，按 `(kind, age DESC)`；B 固定 50 不排序 | **A** | 负责人 |
| PQ13 | P1 | 顶部“待评审”指标口径？ | 与评审列表是否一致 | A `counts.awaiting`；B `stats.submitted_tasks` | **A**（`submitted_tasks` 含已确认任务，不等于待评审） | 负责人 |
| PQ14 | P1 | `include_history=1` 的 counts/SLA 口径？ | 行数与计数 | A counts 按全部提交；非最新提交行不判超时、`sla_source='history'`；B 只算最新提交 | **A** | 负责人 |
| PQ15 | P1 | Settings 是否复用顶栏项目选择器？ | 两个选择器状态不同步 | A 复用顶栏，Settings 只显示当前项目 + `[切换]`；B Settings 独立选择器 | **A** | 负责人 |
| PQ16 | P1 | 全局评审项目下拉是否含非 active？ | 可见范围 | A 只含 active；B 含全部 | **A**（与 P2 all 模式一致；非 active 走项目内页） | 负责人 |
| PQ17 | P2 | `project.updated` 是否登记进 `docs/04`？ | 事件契约完整性 | A 登记；B 不登记 | **A**（时间线语义分组需要） | 负责人 |
| PQ18 | P2 | `/agents/overview` 是否要求管理员？ | 可见性 | A 读全局状态不要求管理员，MPAC 段要求；B 全部要求管理员 | **A**（与 P2 只读一致） | 负责人 |
| PQ19 | P1 | MPAC 摘要是否允许阻塞概览主路径？ | 首屏延迟 | A 并行 + 5s 缓存，概览不等待 MPAC；B 同步等待（现状） | **A**（现状最坏 1.5s，指标数字被 MPAC 拖慢） | 负责人 |

---

## 9. 与现有代码/文档的差异清单（供同步）

| 来源 | 差异 | 建议动作 |
|---|---|---|
| `center/src/db/schema.sql:16` | `review_sla_hours INTEGER` 已存在 | 不新增列；只补写路径校验 |
| `center/src/db/store.mjs:300` | `ensureColumn` 已加该列 | 保持；补脏值兜底读取 |
| `center/src/db/projects.mjs:50-84` | `createProject` 不接收/不校验 `review_sla_hours` | 增加字段与 1–720 校验 |
| `center/src/db/projects.mjs:106-166` | `updateProject` 已实现；可改 `name`/`purpose`/`scope_summary`/`policy_ref`；`actor` 取 body | 收紧为 SLA 白名单；actor 从 `req` 解析；`name` 非空校验 |
| `center/src/http/routes/projects.mjs:23-27` | `PATCH /projects/:id` 已实现，但无 `assertCan` | 增加 `project.update` 权限校验 |
| `center/src/auth/policy.mjs:9-19` | `HUMAN_ONLY` 无 `project.update` | 增加动作；`PROJECT_ROLE_ACTIONS.owner/direction` 增加 |
| `center/src/observability/metrics.mjs:12` | `REVIEW_OVERDUE_MS` 硬编码 24h | 改为按项目 SLA，保留常量作默认 |
| `center/src/observability/metrics.mjs:73-137` | `stuckTasks` 无 `purpose`/`status`/`reason`/`age_hours` | 已在 `db/agents.mjs:212-246` 映射；补 `age_seconds`/`project_name`/`detail` |
| `center/src/observability/metrics.mjs:26-59` | `actorStatus` 无 `is_online`/`last_seen` | 已在 `db/agents.mjs:271-280` 派生 |
| `center/src/http/routes/observability.mjs` | 已有 `/observability/*` | 复用计算函数，不重复实现 |
| `center/src/http/routes/agent.mjs` | 已被 P4 占用 | 保持；P3 用 `routes/agents.mjs`（已实现） |
| `center/src/http/routes/agents.mjs` | 已实现但未注册 | 在 `server.mjs` 导入并展开 `ROUTES` |
| `center/src/db/agents.mjs:195-201` | MPAC 失败透出 `err.message` | 映射稳定错误码 |
| `center/src/db/agents.mjs:294` | `await mpacOverview` 在概览主路径 | 并行 + 5s 缓存 |
| `center/src/db/reviews.mjs:32-34` | 分页上限已实现 | 保持 |
| `center/src/db/reviews.mjs:347-354` | all 模式顶层 `sla.hours=null` | 行级字段已够；补文档说明 |
| `center/src/db/reviews.mjs:356-364` | 无 `projects[]` | all 模式增加分组计数 |
| `center/src/http/routes/reviews.mjs:16` | 无 `actor_id` | 透传并校验 |
| `web/src/views/Reviews.vue:65-70` | 已支持 `?project_id=all` | 增加 `mode` prop，`GlobalReviews.vue` 薄封装 |
| `web/src/views/Reviews.vue` | 无 `include_history` UI | 增加开关 |
| `web/src/router.js:36` | `/agents` 已存在，标题“主体与在线状态” | 改为“Agent 控制台” |
| `web/src/router.js:102-107` | 只有 `/project/:id/reviews` | 增加 `/reviews` |
| `web/src/nav.js:98-113` | 全局导航无“评审” | 在“今日”组增加 `{name:'reviews', title:'评审工作台'}` |
| `web/src/views/Agents.vue:381,461,508` | 主体/委派/卡住三块，无指标与标签 | 重构为 4 指标 + 4 标签；管理功能保留 |
| `web/src/views/Settings.vue:209,238` | 无 SLA 区 | 在“项目工作区”后增加“评审 SLA”卡 |
| `web/src/api.js:86,88,154-156,337` | 无 `updateProject`/`agentsOverview` | 增加两个方法 |
| `docs/08 §3` | 未登记 `/reviews`、`/agents` | 增补两条（P2 §9 已提出 `/reviews`） |
| `docs/p3/P3-brief.md §2` | 指定 `db/agents.mjs`、`routes/agents.mjs`、`test/projects.test.mjs`、`test/agents.test.mjs` | 前两个已由 backend-agents 落地；测试文件不存在，改用 `observability.test.mjs`/`actors.test.mjs`/`reviews.test.mjs`；`routes/agents.mjs` 需在 `server.mjs` 注册 |
| `docs/p3/P3-brief.md §4` | `stuck` 字段与实现不符 | 按 §6.3 F43 映射 |
| `docs/p3/P3-brief.md §5` | 未提 `actor_id`/`projects[]` | 按 §6.2 补齐 |

---

## 10. 验收对照（P3-brief §8）

| P3-brief 验收项 | 本规格对应 | 补充 |
|---|---|---|
| `npm test` 全量通过 | §6 每个错误码至少 1 条测试 | 覆盖 1/720 边界、`null`、脏值、`all` 模式、`stuck` 映射 |
| `npm run e2e` 通过 | §1、§2、§3 主流程 | 补“设置 SLA → 评审列表阈值变化”“全局评审 → 工作台 → 后退保留筛选” |
| `npm --prefix web run build` 通过 | §1–§4 | 不新增前端依赖 |
| `npm run memory:check` 通过 | 不涉及 | 不改 registry 层结构 |
| Project SLA / Agent Overview / Global Reviews 有新测试 | §6.1–§6.3 | 每个端点至少：成功、404、`all` 模式、空态、越界、降级 |
| 真实服务冒烟：`PATCH /projects/:id` 200、`GET /agents/overview` 200、`GET /reviews?project_id=all` 200 | §6.1–§6.3 | 另加 `PATCH` 非法值 400、`agents/overview?project_id=all` 200、MPAC 未配置降级 |
| 不创建 git commit | 不涉及 | 由主 Agent 统一处理 |

### 10.1 文件分工对照（P3-brief §2 修正）

| 规格章节 | 落地文件 |
|---|---|
| §1、§4.1、§6.1 | `center/src/db/projects.mjs`、`center/src/http/routes/projects.mjs`、`center/test/reviews.test.mjs`（SLA 校验）；`web/src/views/Settings.vue`、`web/src/api.js` |
| §2、§4.2、§6.2 | `center/src/db/reviews.mjs`、`center/src/http/routes/reviews.mjs`、`center/test/reviews.test.mjs`；`web/src/views/Reviews.vue`、`web/src/views/GlobalReviews.vue`、`web/src/router.js`、`web/src/nav.js` |
| §3、§4.3、§6.3–§6.8 | `center/src/db/agents.mjs`、`center/src/observability/metrics.mjs`、`center/src/http/routes/agents.mjs`、`center/test/observability.test.mjs`；`web/src/views/Agents.vue`、`web/src/api.js` |
| §6.4–§6.6、§9、§10 | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步（lead） |
