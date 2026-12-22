# P0 需求与 UX 规格

> 状态：P0 实现基线（已按 `P0-brief.md §1.1` 的决策落地；后续变更走新决定）。
> 依据：`docs/p0/P0-brief.md`、`docs/00_项目背景.md`、`docs/02_核心概念与原则.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`、`center/src/db/schema.sql`、`center/src/http/server.mjs`。
> 范围：只定义 P0 的产品表面、交互流程、信息架构与契约缺口。不改代码，不改其他文档。
> 阅读方式：第 1 节是“为谁做”，第 2 节是“长什么样”，第 3 节是“放在哪”，第 4 节是“接口还缺什么”，第 5 节是“怎么验收”，第 6 节是“什么不能做”，第 7 节是“需要谁拍板”。

---

## 0. 结论摘要

P0-brief 的方向正确，但 API 契约存在 **7 类缺口**，不补齐会让前端各自猜测、指标与列表不一致、错误不可见：

1. **计数口径缺失**：Today 顶部 4 个指标需要数字，响应里只有会被 `limit` 截断的数组，前端只能自己数，必然与“共 7 条”不一致。
2. **元素 schema 不完整**：只定义了 `needs_you[]`，`blocked[]`、`impacts_to_check[]`、`agent_activity[]`、`recent_events[]` 的元素结构、`meta` 类型、`href` 指向都没定义。
3. **错误码不成体系**：只有 `SEARCH_QUERY_REQUIRED` 一个；项目不存在、actor 不存在、kind 非法、done_when 为空、主干条目非法、幂等冲突都没有码。
4. **权限模型空白**：P0 是否按项目成员过滤读、Agent 写是否校验委派、`actor_id` 由客户端传是否可信，均未定义。
5. **分页只有 `limit`**：没有 `offset`/`total`，Inbox 与 Search 的“共 N 条”无法实现；Search 的 `total` 在 `LIMIT 20` 下永远是 ≤20 的假总数。
6. **空态与部分失败未定义**：Today 某一段查询失败时是整页 500 还是该段降级，没有约定。
7. **Quick Change 的“低影响”靠自觉**：`kind` 枚举未限制、`assessed_level=L4` 硬编码、`reason='quick change'` 丢失上下文、`serves_item_ids` 不校验。

以下逐节给出可执行定义。

## 0.1 实现状态

- Today / Inbox / Search / Quick Change / Actor picker / `sap.project.json` 已落地。
- P0 定向测试 40 项通过；全量 `npm test` 389 项通过；`npm run e2e` 通过；`npm --prefix web run build` 通过。
- 真实服务冒烟：`/today` 200、`/search` 200、`/inbox` 200、`/quick-changes` 201。
- 未完成：Review Workspace 的完整 diff 视图、跨项目 Today、Search 按类型分页、TaskDetail 之外的旧 `sap.workerId` 兼容清理。

---

## 1. P0 用户故事

### 1.1 角色定义

| 角色 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|
| **R1 单人开发者** | 一人多帽，今天改 3 个仓库，明天写文档 | 打开就知道“现在该干什么”，别让我找 | 权限矩阵、跨项目报表 |
| **R2 小团队负责人** | 2–8 人，2–5 个项目并行 | 谁卡住了、什么待评审、什么影响没处置 | 实时协同、评论 |
| **R3 Agent / 评审者** | Agent 代执行、人做评审；或人评审他人提交 | 身份明确、只出草稿、可被引用的深链 | 审批流配置 |

> 说明：R3 的“Agent”指 `actors.type='agent'` 的主体；“评审者”指人类评审。两者共用 Inbox 的待评审分组，但写入权限不同。

---

### 1.2 R1 单人开发者

#### US-D1｜Today 首屏 3 秒可判断
**故事**：打开 `/sap-cloud/today`，默认进入“最近访问项目”，3 秒内看到“需要我处理”的前 5 条，每条有一句动作提示。

**验收标准**
- AC-D1-1：首次进入且 `localStorage.sap.projectId` 为空时，取 `/projects` 返回的第一个 `active` 项目，不弹选择框阻断。
- AC-D1-2：首屏可见 4 个指标 + 3 栏；本地 SQLite 下首屏可交互 ≤ 1s，接口返回 ≤ 3s 视为通过。
- AC-D1-3：无 actor 时，页面顶部显示引导条“未选择主体，部分操作不可用 [去选择]”，不显示空白列表。
- AC-D1-4：`needs_you` 为空时显示“当前没有需要你处理的事项”+ 次操作按钮“快速改动”“去项目列表”，不是“暂无数据”。

#### US-D2｜一条点击到详情，后退不丢状态
**故事**：在 Today 点任意条目，跳到对应详情页；浏览器后退回到 Today，保留滚动位置、项目选择与指标筛选。

**验收标准**
- AC-D2-1：每个条目有 `href`，格式为 `/sap-cloud/project/:id/{requirements|tasks|changes}/:objectId`，可直接 F5 刷新。
- AC-D2-2：从详情后退，Today 的 `?project_id=`、`?filter=` 仍在 URL 中，滚动位置恢复（误差 ≤ 50px）。
- AC-D2-3：详情页 URL 不含对象数组下标等易失参数。

#### US-D3｜Quick Change 60 秒建单
**故事**：从 Today 右上“快速改动”打开对话框，填标题 + 完成条件，提交后看到创建出的需求与任务短 ID，一键跳任务详情。

**验收标准**
- AC-D3-1：对话框必填项为标题、类型、完成条件；缺项就地红字提示，不弹全局 toast 了事。
- AC-D3-2：提交中按钮禁用并显示“创建中…”，防重复提交。
- AC-D3-3：成功后对话框变为结果卡：`需求 req_ab12cd34`、`任务 task_ef56gh78`，各带“复制完整 ID”和“查看任务”。
- AC-D3-4：失败时保留全部输入，显示 `code` + 中文 `error` + “重试”按钮，不关窗、不清空。

#### US-D4｜低影响自我约束
**故事**：类型选 `direction` 或 `constraint` 时，提交按钮禁用并提示“该类改动可能影响主干，请走正式评估”。

**验收标准**
- AC-D4-1：`kind` 下拉只有 `bug`、`optimization`、`feature`、`other` 可选；`direction`、`constraint` 显示为禁用项并带说明。
- AC-D4-2：直接调用 API 传 `kind='direction'` 时返回 422 `QUICK_CHANGE_LEVEL_FORBIDDEN`，不创建任何对象。
- AC-D4-3：对话框底部固定显示“低影响快速通道，不替代正式评估”。

#### US-D5｜Actor 显式化
**故事**：顶栏始终显示“当前主体：张三（人）”，点击可切换；切换后所有写操作使用新主体；刷新后保持。

**验收标准**
- AC-D5-1：顶栏主体区显示 `display_name` + 类型徽标（人/Agent/服务）。
- AC-D5-2：切换写入 `localStorage.sap.actorId`，刷新后仍生效。
- AC-D5-3：`GET /actors?status=active` 为空时显示“未选择主体”+“去创建主体”，跳 `/agents`。
- AC-D5-4：`/project/:id/tasks` 不再出现 `worker ID` 输入框；认领使用当前 actor。

#### US-D6｜不被长 ID 淹没
**故事**：所有列表与详情只显示短 ID（前缀 + 8 位），hover 显示完整 ID，点击可复制。

**验收标准**
- AC-D6-1：短 ID 规则统一为 `前缀_前8位`，如 `req_ab12cd34`；完整 ID 在 tooltip。
- AC-D6-2：复制按钮复制完整 ID，并 toast“已复制完整 ID”。
- AC-D6-3：URL 与 API 参数始终使用完整 ID，短 ID 只用于展示。

#### US-D7｜错误可见、不假装成功
**故事**：任何写操作失败都保留现场并给出可行动信息。

**验收标准**
- AC-D7-1：所有写操作失败展示 `code`、`error`、HTTP 状态码。
- AC-D7-2：网络失败（fetch reject）显示“网络错误，未提交，请重试”，不显示成功态。
- AC-D7-3：成功后必须刷新权威数据（重新拉取该对象），不用本地乐观值冒充服务端结果。

#### US-D8｜键盘与效率
**故事**：`/` 聚焦搜索，`Esc` 关闭对话框，`g t` 到 Today。

**验收标准**
- AC-D8-1：`/` 在非输入焦点时聚焦全局搜索框。
- AC-D8-2：`Esc` 关闭 Quick Change 对话框；有未保存输入时二次确认“放弃未保存内容？”。
- AC-D8-3：`g t` 序列 800ms 内有效，跳转到 `/today`。

---

### 1.3 R2 小团队负责人

#### US-L1｜一屏判断项目健康
**故事**：Today 顶部 4 个指标（需要我处理 / 受阻 / 待检查影响 / 记忆健康），点击任一指标过滤下方列表。

**验收标准**
- AC-L1-1：4 个数字来自同一响应的 `counts` 字段，不前端累加数组。
- AC-L1-2：点击指标后列表只显示该类，URL 出现 `?filter=needs_you`，刷新保持。
- AC-L1-3：数字为 0 时显示 `0`，不显示 `-` 或空。
- AC-L1-4：`counts` 与列表 `total` 一致；不一致视为缺陷。

#### US-L2｜Inbox 统一待办
**故事**：一个入口看到通知、待评审、待检查影响，未读计数准确。

**验收标准**
- AC-L2-1：三个分组各自有标题与计数；未读徽标只统计通知。
- AC-L2-2：待评审分组 = `tasks.status='submitted'` 且属于当前 actor 可见项目。
- AC-L2-3：待检查影响分组 = `impact_items.assessment_status='to_check'`。
- AC-L2-4：点“全部已读”只影响通知，不影响另外两组；按钮文案明确为“通知全部已读”。

#### US-L3｜评审不丢
**故事**：`submitted` 任务出现在 Inbox，点进去直接看到提交、完成条件与评审入口。

**验收标准**
- AC-L3-1：每条待评审显示任务短 ID、标题、提交人、提交时间。
- AC-L3-2：点击跳 `/project/:id/tasks/:taskId`，页面锚定到“提交与评审”区块。
- AC-L3-3：评审结论为 `confirm`/`reject`/`needs_info` 三选一，`reject` 必须填理由。

#### US-L4｜影响处置闭环
**故事**：`to_check` 影响项出现在 Inbox 与 Today，点进去能改 `assessment_status`、`resolution`、`reason`、`owner_id`，保存后计数下降。

**验收标准**
- AC-L4-1：处置表单四项齐全；`affected` 时 `resolution` 必填，`not_affected` 时 `reason` 必填。
- AC-L4-2：保存后重新拉取 Inbox，该项从 `to_check` 分组消失或计数减 1。
- AC-L4-3：还有 `to_check` 时，变更关闭按钮禁用并提示“还有 N 项待检查”。
- AC-L4-4：空影响清单显示风险提示，必须填写“影响评估声明”才能关闭。

#### US-L5｜找历史决定
**故事**：Search 搜“登录”能命中需求原文、主干 statement、事件 reason，按类型分组，点击到详情。

**验收标准**
- AC-L5-1：结果按 `需求 / 主干 / 任务 / 制品 / 事件` 分组，每组显示条数与“查看更多”。
- AC-L5-2：每条显示标题、副标题（项目名 + 状态/类型）、跳转。
- AC-L5-3：空结果页显示“没有找到与「X」相关的结果”+ 建议（缩短关键词 / 切换项目范围）。
- AC-L5-4：搜索词保留在 URL `?q=`，刷新与分享后结果一致。

#### US-L6｜跨项目视图边界清晰
**故事**：Today 的项目选择器有“全部项目”，P0 若只做单项目，则该选项禁用并说明。

**验收标准**
- AC-L6-1：若 P0 不做跨项目，选择器显示“全部项目（P1）”禁用态，hover 提示“P0 只支持单项目视图”。
- AC-L6-2：若 P0 做跨项目，`needs_you[]` 每项必须带 `project_id` 与 `project_name`，否则无法区分。
- AC-L6-3：不得出现“全部项目”可选但返回单项目数据的假实现。

#### US-L7｜记忆健康可解释
**故事**：记忆健康卡片显示 `stale_decisions` 与 `missing_rationale`，点击可看清单。

**验收标准**
- AC-L7-1：卡片显示两个数字与定义 tooltip（如“超过 90 天未复核且无 outcome 的决定”）。
- AC-L7-2：点击数字跳 `/project/:id/trunk?quality=gap`，列出缺理由或已过期的主干条目。
- AC-L7-3：`memory` 查询失败时显示“记忆健康暂不可用”，不影响其他三栏。

#### US-L8｜权限不越界
**故事**：非项目成员的 actor 不看到该项目的 Today/Search 结果，或明确标注只读。

**验收标准**
- AC-L8-1：P0 至少校验 `actor_id` 存在且 `status='active'`；不存在返回 404 `ACTOR_NOT_FOUND`。
- AC-L8-2：若接入成员过滤，Today 的 `counts` 与列表必须同步过滤，不能只过滤列表。
- AC-L8-3：Agent actor 写操作必须通过 `delegations` 校验，失败返回 403 `DELEGATION_REQUIRED`。

---

### 1.4 R3 Agent / 评审者

#### US-A1｜显式身份
**故事**：Agent 在顶栏选择自己的 actor（`type='agent'`），所有创建对象记录该 `actor_id`。

**验收标准**
- AC-A1-1：顶栏 Agent 主体显示“coder-agent（Agent · 代表 张三）”。
- AC-A1-2：创建的需求 `author`、评估 `assessor_id`、决定 `confirmed_by` 均写入该 actor 或委派人类，不写 `legacy`。
- AC-A1-3：无委派时 Agent 的写操作被拒绝，错误码 `DELEGATION_REQUIRED`。

#### US-A2｜只出草稿
**故事**：Agent 通过 Quick Change 创建的对象带来源标记，评估与决定字段标注“人工确认”。

**验收标准**
- AC-A2-1：Agent 创建的 Quick Change，`decision.confirmed_by` 必须是委派人类（`delegations.on_behalf_of`），不能是 Agent 自己。
- AC-A2-2：需求状态为 `submitted`，不是 `accepted`；UI 显示“待确认”标签。
- AC-A2-3：AI 建议与已确认内容视觉分离（虚线/浅色/“建议”标签 vs 实线/“已确认”）。
- AC-A2-4：Today 的 `needs_you` 若含 AI 建议，必须带 `meta.source='ai_suggestion'` 并在 UI 标注“建议”。

#### US-A3｜评审队列
**故事**：评审者 Inbox 只显示 `review_requested` 通知与分配给自己的待评审任务。

**验收标准**
- AC-A3-1：评审者切换 actor 后，Inbox 待评审计数随之变化。
- AC-A3-2：评审结论写入 `reviews`，不直接改任务状态；任务状态由状态机推进。
- AC-A3-3：`self_review=1` 的提交在 UI 标注“自评”，提示需要他人复核（若项目规则要求）。

#### US-A4｜活动可追溯
**故事**：Today 的 `agent_activity` 显示最近 actor/claim/event，点击到对象。

**验收标准**
- AC-A4-1：每条活动显示主体名、动作、对象短 ID、时间。
- AC-A4-2：点击跳对象详情，不跳外部系统。
- AC-A4-3：数据来自 Center 的 `actors`/`claims`/`events`/`observability`，不调用 MPAC。

#### US-A5｜搜索可引用
**故事**：Agent 用 Search 找主干条目，复制稳定深链到会话。

**验收标准**
- AC-A5-1：主干结果有“复制链接”按钮，复制 `/sap-cloud/project/:id/trunk?item=:itemId`。
- AC-A5-2：深链在另一会话/浏览器打开能定位到该条目（滚动 + 高亮）。
- AC-A5-3：链接不含 token、actor 等敏感参数。

#### US-A6｜不伪造状态
**故事**：Agent 创建的需求/任务状态必须是流程起点，不能跳级。

**验收标准**
- AC-A6-1：Quick Change 创建的需求 `status='submitted'`、任务 `status='open'`。
- AC-A6-2：Agent 不能通过 Quick Change 创建 `status='accepted'` 的需求。
- AC-A6-3：任何“已确认”标记都必须有 `confirmed_by` 与 `confirmed_at`。

---

### 1.5 跨角色非功能故事

| 编号 | 故事 | 验收标准 |
|---|---|---|
| US-N1 | 深链刷新 | 所有 P0 页面 F5 后状态与刷新前一致；`?project_id=`、`?q=`、`?filter=` 可还原 |
| US-N2 | 窄屏可用 | 1024/1280/1366/1920 四档；<1200px 三栏折叠为单栏或标签页；关键按钮不截断 |
| US-N3 | 零第三方依赖 | Center/Client `package.json` 无新增依赖；前端只用 Element Plus |
| US-N4 | 性能 | Today 单请求 ≤ 50ms（1k 任务 / 10k 事件 / 100 主干条目）；无 N+1 |
| US-N5 | 中文文案 | 所有 UI 文案中文；错误码英文；时间本地时区显示 |
| US-N6 | 可访问性 | 所有图标按钮有 `aria-label`；颜色不是唯一信息载体（状态同时有文字） |

---

## 2. 交互流程（ASCII 线框）

### 2.1 Today

```text
┌─ /sap-cloud/today ─────────────────────────────────────────────────────────┐
│ [项目▾ 项目A] [主体▾ 张三(人)]              [🔍 搜索] [快速改动] [Inbox 3] │
├────────────────────────────────────────────────────────────────────────────┤
│ [需要我处理 7]  [受阻 2]  [待检查影响 3]  [记忆健康 1]                      │
├──────────────────────┬───────────────────────┬─────────────────────────────┤
│ 需要我处理           │ 正在推进              │ 最近变化                    │
│                      │                       │                             │
│ ▸ req_ab12cd34       │ ▸ task_ef56gh78       │ ▸ 决定 接受“登录契约”       │
│   登录后回到上一页   │   路由迁移            │ ▸ 影响 3 项待检查           │
│   [待决定] [L3]      │   [claimed 张三]      │ ▸ 事件 quick_change.created │
│                      │                       │                             │
│ ▸ task_ij90kl12      │ ▸ chg_mn34op56        │ ▸ 需求 新需求已提交         │
│   登录页评审         │   主干替换            │                             │
│   [submitted]        │   [proposed]          │                             │
│                      │                       │                             │
│ [查看全部 7 →]       │ [查看全部 →]          │ [查看全部 →]                │
└──────────────────────┴───────────────────────┴─────────────────────────────┘
```

**状态与规则**

| 状态 | 表现 |
|---|---|
| 加载中 | 骨架屏（4 指标 + 3 栏各 3 行），不显示“暂无数据” |
| 空 | 每栏独立空态；`needs_you` 空态给“快速改动/去项目”按钮 |
| 错误 | 整页错误：顶部错误条 + “重试”；单栏错误：该栏显示“本栏加载失败 [重试]”，其他栏正常 |
| 部分失败 | `counts` 缺失时指标显示 `—`，不显示 0 |

**点击行为**

- 点指标 → `?filter=needs_you|blocked|impacts|memory`，下方只保留对应栏/项。
- 点条目 → 详情页；`ctrl/cmd+click` 新标签。
- 点项目选择器 → 切换项目，写 `localStorage.sap.projectId`。

---

### 2.2 Inbox

```text
┌─ /sap-cloud/inbox ─────────────────────────────────────────────────────────┐
│ [通知 3] [待评审 2] [待检查影响 3]                      [通知全部已读]      │
├────────────────────────────────────────────────────────────────────────────┤
│ ● 通知（3 未读）                                                           │
│   ● 任务可认领：路由迁移                      10:24   [去认领]            │
│   ● 决定待确认：登录契约                      09:40   [去确认]            │
│   ○ 系统：备份完成                            08:00   [查看]              │
│                                                                            │
│ ● 待评审（2）                                                              │
│   ○ task_ef56gh78 登录跳转修复  提交人 李四   09:10   [查看提交]          │
│   ○ task_ij90kl12 路由迁移      提交人 张三   08:30   [查看提交]          │
│                                                                            │
│ ● 待检查影响（3）                                                          │
│   ○ imp_qr78st90 登录页受“路由契约”变更影响  08:40   [去处置]            │
│   ○ imp_uv12wx34 测试用例需重跑                  08:20   [去处置]          │
└────────────────────────────────────────────────────────────────────────────┘
```

**状态与规则**

| 规则 | 定义 |
|---|---|
| 未读 | 只作用于通知；待评审/待检查影响没有“已读”，只有“已评审/已处置” |
| 排序 | 各组按时间倒序；通知 `created_at DESC`，待评审 `tasks.updated_at DESC`，影响 `impact_items.updated_at DESC` |
| 上限 | P0 每组 20 条，超出显示“还有 N 条，去完整列表” |
| 空 | 分组折叠为一行“通知：没有未读”；不显示大段插画 |
| 错误 | 分组独立错误态，其他组正常 |
| 标记已读 | 单条 `POST /notifications/:id/read`；全部 `POST /notifications/read-all` |

---

### 2.3 Search

```text
┌─ /sap-cloud/search ────────────────────────────────────────────────────────┐
│ [🔍 登录                                          ] [项目▾ 全部] [类型▾ 全部] │
├────────────────────────────────────────────────────────────────────────────┤
│ 共 12 条结果                                                               │
│                                                                            │
│ 需求（3）                                                                  │
│   登录后回到上一页                        需求 · 项目A · submitted   [打开] │
│   登录页加验证码                          需求 · 项目A · assessed    [打开] │
│                                                                            │
│ 主干（1）                                                                  │
│   登录态由 Center 会话决定                主干 · 项目A · active      [打开] │
│                                                                            │
│ 任务（2）                                                                  │
│   路由迁移                                任务 · 项目A · claimed     [打开] │
│                                                                            │
│ 事件（6）                                                                  │
│   quick_change.created                    事件 · 项目A · 12-21 10:24 [打开] │
│                                                                            │
│ [加载更多]                                                                 │
└────────────────────────────────────────────────────────────────────────────┘
```

**状态与规则**

| 规则 | 定义 |
|---|---|
| 触发 | 输入防抖 300ms；回车立即；最少 1 个非空白字符 |
| 空 query | 不请求，显示“输入关键词搜索需求、任务、主干、制品、事件” |
| 加载中 | 结果区骨架 + 顶部进度条；不清空旧结果（避免闪烁） |
| 空结果 | “没有找到与「X」相关的结果”+ 建议：缩短关键词 / 切换项目范围 / 检查类型筛选 |
| 错误 | 顶部错误条 + 保留 query + “重试” |
| 分页 | `limit=20&offset=0`；`total` 显示“共 N 条”；`offset+N<total` 显示“加载更多” |
| 高亮 | 标题命中片段用 `<mark>`；正文过长截断 80 字 |

---

### 2.4 Quick Change

```text
┌─ 快速改动（低影响）───────────────────────────────────────────────────────┐
│                                                                            │
│  标题 *   [修一下登录跳转                                    ]  0/120      │
│  描述     [登录后回到上一页                                  ]              │
│                                                                            │
│  类型 *   [bug ▾]        服务主干 [选择 active 条目 ▾]                      │
│                                                                            │
│  完成条件 * [登录后回到上一页                              ]  [+ 添加]      │
│             [                                       ]  [删除]              │
│                                                                            │
│  范围       [登录页与路由                                    ]              │
│  非范围     [不改认证协议                                    ]              │
│                                                                            │
│  ⚠ 低影响快速通道：直接生成 需求 + 评估 + 决定 + 任务，不替代正式评估。    │
│                                                                            │
│                                        [取消]   [创建并查看任务]           │
└────────────────────────────────────────────────────────────────────────────┘
```

**校验规则**

| 字段 | 规则 | 错误码 |
|---|---|---|
| `title` | 1–120 字符，非空白 | `QUICK_CHANGE_TITLE_REQUIRED` |
| `kind` | `bug`/`optimization`/`feature`/`other` | `QUICK_CHANGE_KIND_INVALID` |
| `done_when` | 数组 ≥1，每项 1–200 字符 | `QUICK_CHANGE_DONE_WHEN_REQUIRED` |
| `serves_item_ids` | 每项必须是该项目 `status='active'` 的主干条目 | `QUICK_CHANGE_SERVES_ITEM_INVALID` |
| `scope`/`non_scope` | 可空，≤500 字符 | `QUICK_CHANGE_SCOPE_TOO_LONG` |
| 项目/actor | 存在且 active | `PROJECT_NOT_FOUND` / `ACTOR_NOT_FOUND` |
| 等级 | `direction`/`constraint` 禁止 | `QUICK_CHANGE_LEVEL_FORBIDDEN` |

**成功态**

```text
┌─ 创建成功 ────────────────────────────────────────────────────────────────┐
│  需求  req_ab12cd34   [复制完整 ID]                                       │
│  任务  task_ef56gh78  [复制完整 ID]                                       │
│                                                                            │
│  [查看任务]   [再建一个]   [关闭]                                         │
└────────────────────────────────────────────────────────────────────────────┘
```

---

### 2.5 Actor picker

```text
顶栏：[主体 ▾ 张三（人）]

展开：
┌──────────────────────────────────────────┐
│ ● 张三（人）                    当前       │
│ ○ 李四（人）                              │
│ ○ coder-agent（Agent · 代表 张三）        │
│ ──────────────────────────────────────── │
│   管理主体…                    → /agents  │
└──────────────────────────────────────────┘
```

**规则**

- 数据源：`GET /actors?status=active`，按 `type` 排序（human → agent → service）。
- Agent 显示委派关系：`delegations.on_behalf_of` 对应的人类名。
- 选择后写 `localStorage.sap.actorId`，并触发全局刷新（Today/Inbox 重新拉取）。
- 无 actor：顶栏显示“未选择主体”，点击展开只有“去创建主体”。
- 切换 actor 时若有未保存表单，弹二次确认“切换主体将丢失未保存内容？”。

---

### 2.6 Workspace manifest

```text
项目根/
├── sap.project.json      ← 新建，已存在则跳过
└── AGENTS.md             ← 已有逻辑，保持不变

命令：
node scripts/init-project-agents.mjs \
  --id prj_x \
  --repo https://github.com/org/repo-a \
  --repo https://github.com/org/repo-b
```

**输出**

```text
✓ 已写入 AGENTS.md
✓ 已写入 sap.project.json（project_id=prj_x，repos=2）
! sap.project.json 已存在，跳过（使用 --force 覆盖）
```

**读取优先级（建议，需第 7 节确认）**

```text
sap.project.json → 环境变量 SAP_PROJECT_ID → 交互询问 → 报错
```

---

## 3. 信息架构

### 3.1 全局层与项目层

```text
/sap-cloud/
├── setup                    系统初始化（首次）
├── settings                 系统设置
├── projects                 项目列表（选择上下文）
├── today                    跨项目：今天需要我处理什么
├── inbox                    跨项目：通知 / 待评审 / 待检查影响
├── search                   全局搜索
├── agents                   主体与在线状态
└── project/:id/
    ├── overview             项目驾驶舱（项目内默认页）
    ├── trunk                主干地图
    ├── requirements         需求工作台
    ├── requirements/:rid    需求详情与决定
    ├── tasks                任务工作台
    ├── tasks/:tid           任务详情
    ├── changes              变更影响台
    ├── timeline             事件时间线
    ├── materials            材料与提取
    ├── repositories         代码仓库
    ├── diagrams             流程图
    └── contracts            契约与制品
```

### 3.2 为什么这样分组

| 分组 | 成员 | 分组理由 |
|---|---|---|
| **跨项目待办** | Today / Inbox / Search | 输入是“当前主体 + 时间”，不属于任何单项目；放项目内会导致每个项目重复一遍，且负责人无法跨项目看 |
| **上下文选择** | Projects | 只负责“进入哪个项目”，不是工作台；与 Today 的“处理事情”分离 |
| **系统配置** | Setup / Settings / Agents | 与业务对象无关，属于运行环境；放项目内会污染项目导航 |
| **项目认知** | overview / trunk / requirements / materials / repositories / diagrams | 回答“项目现在是什么样、为什么是这样”，按“总览 → 主干 → 需求 → 材料 → 仓库 → 图”递进 |
| **契约** | contracts | 制品是文档与 Mock 的事实源，独立成组避免与需求混在一起 |
| **交付执行** | tasks | 回答“现在正在改什么” |
| **治理追溯** | changes / timeline | 回答“改变会影响什么、发生过什么” |

> 与 `docs/08 §3` 的差异：08 的页面清单没有 Today / Inbox / Search。建议在 08 §3 增补这三条全局路由；Quick Change 是对话框，不新增页面路由（可选深链 `/project/:id?quick=1`）。

### 3.3 导航规则

- **顶栏**：项目切换 + 主体切换 + 全局搜索 + 快速改动 + Inbox 未读徽标。
- **左侧**：全局组（Today / Inbox / Projects）+ 项目组（沿用 `web/src/nav.js` 的分组）。
- **面包屑**：`项目A / 需求工作台 / req_ab12cd34`；全局页为 `Today`。
- **深链**：所有筛选写 query（`?project_id=`、`?q=`、`?filter=`、`?status=`），刷新可还原。
- **后退**：列表 → 详情 → 后退，保留滚动与筛选（`scrollBehavior` + `sessionStorage`）。
- **默认落地**：已登录且有项目 → `/today`；无项目 → `/projects`；未初始化 → `/setup`。

---

## 4. API 契约评审

### 4.0 总体问题清单

| 编号 | 问题 | 影响 | 建议 |
|---|---|---|---|
| C1 | Today 无 `counts` | 顶部指标与列表不一致 | 顶层增加 `counts` |
| C2 | 元素 schema 只定义 `needs_you[]` | 其他四段前端各自猜 | 统一元素结构 |
| C3 | `meta` 类型是 `string` | 无法渲染结构化信息 | 改为 `Record<string,string>` 或 `{label,value}[]` |
| C4 | `href` 指向未定义 | 可能返回 API 路径 | 明确为前端路由，且可深链 |
| C5 | 无分页 `offset`/`total` | 无法“加载更多” | 统一 `limit`/`offset`/`total` |
| C6 | 错误码不成体系 | 前端无法分类处理 | 补 4.6 的错误码表 |
| C7 | 权限模型空白 | 越权读写 | 明确 P0 简化规则 |
| C8 | Inbox `unread` 语义含糊 | 三组是否都过滤 | 明确只过滤通知 |
| C9 | Search `total` 在 `LIMIT` 下失真 | “共 N 条”错误 | 额外 COUNT |
| C10 | Search `score` 无算法 | 排序不稳定 | 固定权重 |
| C11 | Quick Change `kind` 未限制 | 高影响改动走快速通道 | 白名单 + 422 |
| C12 | Quick Change `reason='quick change'` | 历史不可读 | `快速改动：<title>` + 事件 refs |
| C13 | Manifest 元素 schema 未定义 | 消费方无法解析 | 补 `repos[]`/`agents[]` 结构 |
| C14 | Manifest 无消费者 | 写了没人用 | 明确 client 读取 |

### 4.1 Today

**现状**：`GET /sap-cloud/api/today?project_id=<id>&actor_id=<id>&limit=20`

**缺口与建议**

| 项 | 现状 | 建议 |
|---|---|---|
| `project_id` | “无项目时返回跨项目摘要（可选，P0 可只做单项目）” | P0 明确：必填；缺失返回 400 `TODAY_PROJECT_REQUIRED`。跨项目放 P1 |
| `actor_id` | 未说明必填性 | 必填；缺失 400 `TODAY_ACTOR_REQUIRED`；不存在 404 `ACTOR_NOT_FOUND` |
| `limit` | 全局限还是每段限 | 明确为每段上限，默认 5，最大 20；另加 `total` |
| `counts` | 无 | 增加 `counts: { needs_you, blocked, impacts_to_check, memory_health }` |
| `meta` | `"meta": "..."` | 改为 `meta: { label, value }[]`，如 `[{label:"等级",value:"L3"}]` |
| `href` | `/sap-cloud/project/prj_x/...` | 明确为前端路由；必须可深链；不含 API 前缀 |
| `blocked` 元素 | 未定义 | 同 `needs_you` 结构，`kind='task'`，`meta` 含 `blocked_by` 数量 |
| `impacts_to_check` 元素 | 未定义 | `{ kind:'impact', id, title, status:'to_check', project_id, change_id, target_type, target_id, href }` |
| `agent_activity` 元素 | 未定义 | `{ kind:'activity', id, actor_id, actor_name, action, object_type, object_id, occurred_at, href }` |
| `recent_events` 元素 | 未定义 | `{ kind:'event', id, event_type, object_type, object_id, actor, occurred_at, reason, href }` |
| `memory` | 4 个字段 | 补 `definitions`（每个数字的口径）与 `href`（去质量缺口页） |
| `generated_at` | ISO | 明确 UTC，带 `Z`；UI 本地时区 |
| 权限 | 无 | P0：校验 actor 存在且 active；不按成员过滤读；写操作按 4.6 |
| 空态 | 无 | 空数组 + `counts` 为 0；不返回 404 |
| 部分失败 | 无 | 每段独立 try/catch；失败段返回 `{ error: '...' }`，HTTP 仍 200，UI 显示该栏错误 |

**建议响应（P0 最小可用）**

```json
{
  "generated_at": "2026-12-21T13:57:04Z",
  "project": { "project_id": "prj_x", "name": "项目A" },
  "actor": { "actor_id": "act_x", "display_name": "张三", "type": "human" },
  "counts": { "needs_you": 7, "blocked": 2, "impacts_to_check": 3, "memory_health": 1 },
  "needs_you": {
    "total": 7,
    "items": [
      {
        "kind": "requirement",
        "id": "req_ab12cd34",
        "title": "登录后回到上一页",
        "status": "submitted",
        "project_id": "prj_x",
        "meta": [{ "label": "等级", "value": "L3" }],
        "href": "/sap-cloud/project/prj_x/requirements/req_ab12cd34",
        "updated_at": "2026-12-21T10:24:00Z"
      }
    ]
  },
  "blocked": { "total": 2, "items": [] },
  "impacts_to_check": { "total": 3, "items": [] },
  "agent_activity": { "total": 5, "items": [] },
  "recent_events": { "total": 20, "items": [] },
  "memory": {
    "registry_profile": "default",
    "layer_count": 7,
    "stale_decisions": 0,
    "missing_rationale": 0,
    "definitions": {
      "stale_decisions": "超过 90 天未复核且无 outcome 的决定",
      "missing_rationale": "active 主干条目中 rationale 为空的比例"
    },
    "href": "/sap-cloud/project/prj_x/trunk?quality=gap"
  }
}
```

### 4.2 Inbox

**现状**：`GET /sap-cloud/api/inbox?actor_id=<id>&unread=1&limit=20`

**缺口与建议**

| 项 | 现状 | 建议 |
|---|---|---|
| `unread` | 未说明作用于哪组 | 明确只过滤 `notifications`；`review_requests`/`impacts_to_check` 不受影响 |
| `unread_count` | 未说明口径 | 只统计通知；另加 `review_count`、`impact_count` |
| 元素 schema | 未定义 | 通知复用 `notifications` 字段；待评审 `{ kind:'review', task_id, title, submitter, submitted_at, href }`；影响 `{ kind:'impact', impact_item_id, change_id, title, target_type, href }` |
| 分页 | 硬编码 20 | `limit`/`offset`/`total`；每组独立 |
| 排序 | 时间倒序 | 明确各组排序键（见 2.2） |
| 权限 | 无 | actor 必填；不存在 404；通知只返回该 actor 的 |
| 空态 | 无 | 每组空数组 + count 0；不返回 404 |
| 与现有接口关系 | 已有 `/notifications` | Inbox 是聚合接口，通知部分复用 `listNotifications`，不重复实现 |

**建议响应**

```json
{
  "generated_at": "2026-12-21T13:57:04Z",
  "actor_id": "act_x",
  "unread_count": 3,
  "review_count": 2,
  "impact_count": 3,
  "notifications": { "total": 3, "items": [] },
  "review_requests": { "total": 2, "items": [] },
  "impacts_to_check": { "total": 3, "items": [] }
}
```

### 4.3 Search

**现状**：`GET /sap-cloud/api/search?q=<text>&project_id=<id>&limit=20`

**缺口与建议**

| 项 | 现状 | 建议 |
|---|---|---|
| `total` | 未说明 | 额外 `COUNT(*)`，不受 `limit` 影响 |
| `score` | “预留” | 定义算法：类型权重（需求 10 / 主干 8 / 任务 6 / 制品 5 / 事件 3）+ 标题命中 +2 + 精确短语 +3；`score` 为整数 |
| 排序 | “按类型/时间” | 明确 `(score DESC, type_weight DESC, updated_at DESC, id ASC)` |
| `project_id` | 未说明可空 | P0 可空 = 全部项目；但需权限过滤；若 P0 不做跨项目，必填 |
| 特殊字符 | 无 | `%`、`_`、`\` 转义；`q` 长度 1–100；超长 400 `SEARCH_QUERY_TOO_LONG` |
| 事件噪声 | 搜 `reason` | 事件类型白名单（`decision.*`、`trunk_item.*`、`quick_change.*`、`impact.*`、`task.*`），排除系统心跳 |
| 分页 | 无 | `offset`；`total`；`has_more` |
| 高亮 | 无 | 返回 `snippet`（命中片段，≤80 字） |
| 空 query | 400 `SEARCH_QUERY_REQUIRED` | 保留；空白字符串同样 400 |
| 权限 | 无 | 按项目成员/可见性过滤；P0 至少校验 actor |

**建议响应**

```json
{
  "query": "登录",
  "total": 12,
  "limit": 20,
  "offset": 0,
  "has_more": false,
  "items": [
    {
      "type": "requirement",
      "id": "req_ab12cd34",
      "title": "登录后回到上一页",
      "subtitle": "项目A · submitted",
      "project_id": "prj_x",
      "href": "/sap-cloud/project/prj_x/requirements/req_ab12cd34",
      "score": 12,
      "snippet": "…登录后回到上一页…"
    }
  ]
}
```

### 4.4 Quick Change

**现状**：`POST /sap-cloud/api/quick-changes`

**缺口与建议**

| 项 | 现状 | 建议 |
|---|---|---|
| `kind` | 未定义枚举 | 白名单 `bug`/`optimization`/`feature`/`other`；`direction`/`constraint` 返回 422 |
| `done_when` | “非空” | 数组 ≥1，每项 1–200 字符；空字符串视为空 |
| `serves_item_ids` | 未校验 | 每项必须属于该项目且 `status='active'`；否则 422 `QUICK_CHANGE_SERVES_ITEM_INVALID` |
| `assessed_level=L4` | 硬编码 | 保留，但要求 `claimed_level` 为空或 L4；`direction`/`constraint` 禁止 |
| “不做”方案 | “必须含” | 明确 `assessment.options` 必须含一条 `{ key:'do_nothing', label:'不做', ... }`；否则 422 |
| `decision.reason` | `'quick change'` | 改为 `快速改动：<title>`；另写事件 `quick_change.created`，`refs=[task_id, decision_id]` |
| `requirement.author` | 未写 | 写 `actor_id` |
| `source` 标记 | 无 | 事件 `refs` 或 `reason` 前缀标识来源；UI 显示“快速改动”标签 |
| 幂等 | “可选，P0 可不做” | P0 明确不做；预留 `command_id` 字段，传入时返回 409 `QUICK_CHANGE_IDEMPOTENCY_UNSUPPORTED` 或实现 |
| 返回码 | 未定义 | 成功 201；失败 400/404/409/422 |
| 权限 | 无 | 校验 actor 存在且 active；Agent 需委派；P0 不接完整 policy |
| 事务 | 有 | 保留；事件写入同一事务 |
| 高影响转正式 | UI 入口 | 结果卡提供“转正式流程”按钮，跳 `/project/:id/requirements/:rid` |

**建议错误码**

```text
QUICK_CHANGE_PROJECT_REQUIRED      400  缺少 project_id
QUICK_CHANGE_TITLE_REQUIRED        400  标题为空或超长
QUICK_CHANGE_KIND_INVALID          422  类型不在白名单
QUICK_CHANGE_DONE_WHEN_REQUIRED    422  完成条件为空
QUICK_CHANGE_SERVES_ITEM_INVALID   422  主干条目不存在或非 active
QUICK_CHANGE_LEVEL_FORBIDDEN       422  高影响类型禁止快速通道
QUICK_CHANGE_OPTIONS_REQUIRED      422  评估缺少“不做”方案
PROJECT_NOT_FOUND                  404  项目不存在
ACTOR_NOT_FOUND                    404  主体不存在
ACTOR_INACTIVE                     403  主体已禁用
DELEGATION_REQUIRED                403  Agent 无有效委派
```

### 4.5 Project workspace manifest

**现状**：`scripts/init-project-agents.mjs` 写 `sap.project.json`

**缺口与建议**

| 项 | 现状 | 建议 |
|---|---|---|
| `repos[]` | `[]` | 定义 `{ name, url, provider, local_path }`；`url`/`local_path` 至少一个 |
| `agents[]` | `[]` | 定义 `{ agent_id, name, type, on_behalf_of }` |
| `project_id` | `null` 或 `prj_x` | 与 Center 前缀一致；`null` 时 UI 提示“未关联项目” |
| 已有文件 | 不覆盖 | 保留；增加 `--force` 显式覆盖；输出“已存在，跳过” |
| 路径 | 未定义 | 固定仓库根 `sap.project.json`；不写 `docs/` |
| 版本 | `version: 1` | 保留；未来迁移用 `version` 判断 |
| secrets | 不写 | 校验 `url` 不含 `token=`/`password=`；发现则报错 |
| 消费者 | 未定义 | P0 至少一个：`client/src/api.mjs` 读取作为默认 `project_id` |
| 读取接口 | 无 | P0 不需要 `/api/workspace`；P1 再评估 |

### 4.6 统一约定（建议新增）

**错误信封**

```json
{ "ok": false, "code": "TODAY_PROJECT_REQUIRED", "error": "需要 project_id", "details": {} }
```

**分页**

```text
?limit=20&offset=0
→ { total, limit, offset, has_more, items: [] }
```

**计数**

```text
counts 与 items.total 必须来自同一查询条件；不一致视为缺陷。
```

**时间**

```text
所有接口返回 ISO 8601 UTC（带 Z）；UI 用本地时区格式化。
```

**ID**

```text
展示用短 ID：前缀_前8位；URL/API 用完整 ID。
```

**状态码**

| 场景 | 状态码 |
|---|---|
| 参数缺失/格式错 | 400 |
| 对象不存在 | 404 |
| 状态不允许 | 409 |
| 业务规则拒绝 | 422 |
| 权限不足 | 403 |
| 未认证 | 401 |
| 依赖不可用 | 503 |

---

## 5. 可用性检查清单

| 维度 | 检查项 | 判定方法 | 不通过处理 |
|---|---|---|---|
| **首次使用** | 无项目、无 actor、无数据三种空态都有下一步 | 新库启动，走 `/setup` → `/projects` → `/today` | 缺任一步骤则补引导 |
| **首次使用** | 首次进入 Today 引导 ≤3 步 | 录屏计时 | 超过则合并步骤 |
| **30 秒理解** | 新用户 30 秒内回答“现在是什么项目/哪里变了/下一步找谁” | 3 名新用户测试，≥2/3 答对 | 调整 Today 首屏信息层级 |
| **少点击** | Today → 详情 ≤1 次点击 | 实测 | 合并跳转 |
| **少点击** | Quick Change 打开 → 提交 ≤2 次点击（不含输入） | 实测 | 减少确认弹窗 |
| **少点击** | Inbox → 处置 ≤2 次点击 | 实测 | 内联处置 |
| **错误可见** | 所有写操作失败有 `code` + `error` + 重试 | 断网/传非法参数测试 | 补错误处理 |
| **错误可见** | 失败不关闭对话框、不清空输入 | 实测 | 修状态管理 |
| **建议与确认分离** | AI 建议用虚线/浅色/“建议”标签 | 视觉走查 | 统一组件 |
| **建议与确认分离** | 已确认内容用实线/“已确认”标签 | 视觉走查 | 统一组件 |
| **建议与确认分离** | 同一屏不混排建议与确认 | 视觉走查 | 分组或分栏 |
| **深链刷新** | 每个 P0 页面 F5 后状态一致 | 逐页刷新 | 修路由/query |
| **深链刷新** | 分享链接给他人可还原 | 复制到无痕窗口 | 修权限/参数 |
| **窄屏** | 1024/1280/1366/1920 四档可用 | 浏览器缩放 | 折叠三栏 |
| **窄屏** | <1200px 关键操作不截断 | 实测 | 改布局 |
| **键盘** | `/` 聚焦搜索，`Esc` 关对话框 | 实测 | 补快捷键 |
| **文案** | 中文、动词开头、无“提交成功”空话 | 文案走查 | 改为“已创建任务 task_x” |
| **可访问性** | 图标按钮有 `aria-label` | 读屏/检查 | 补标签 |
| **可访问性** | 状态不只靠颜色 | 灰度截图 | 加文字/图标 |

---

## 6. 边界与反模式

### 6.1 P0 不做

- 不做实时协同编辑、评论系统、邮件/IM 集成。
- 不做 Review Workspace 的完整 diff 视图（P1）。
- 不做多租户/SSO（P2）。
- 不做跨项目 Today 的完整聚合（P0 只做单项目 + 明确禁用入口）。
- 不做通知全量历史（P0 每组 20 条）。
- 不做 FTS5/Elasticsearch/消息队列。
- 不做移动端 App。
- 不做权限矩阵/审批流配置。
- 不做 manifest 的读写 API（P0 只写文件 + client 读取）。

### 6.2 会破坏“AI 只出草稿”的做法

| 反模式 | 后果 | 替代 |
|---|---|---|
| Agent 直接写 `decision.confirmed_by` 为自己 | 建议变已确认 | 必须写委派人类 |
| Agent 调 Quick Change 跳过委派校验 | 越权创建 | 403 `DELEGATION_REQUIRED` |
| Today 把 AI 建议混入 `needs_you` 不标注 | 用户误当结论 | `meta.source='ai_suggestion'` + “建议”标签 |
| 把 `assessment.proposed_action` 当决定 | 跳过人工确认 | 决定必须单独写 `decisions` |
| Agent 创建 `status='accepted'` 需求 | 状态跳级 | 只能 `submitted` |
| UI 用绿色/对勾表示 AI 建议 | 视觉误导 | 建议用虚线/浅色/问号 |

### 6.3 会让系统变重的做法

| 反模式 | 后果 | 替代 |
|---|---|---|
| Today 每次请求调用 MPAC/EntireContext MCP | 延迟与耦合 | 只读 Center 表 |
| 每个列表项发 N 次请求 | N+1 | 一次批量查询 |
| 引入 FTS5/搜索引擎 | 依赖与运维 | P0 用 `LIKE` + 索引 |
| 通知做 WebSocket | 复杂度 | P0 轮询 60s 或手动刷新 |
| 前端自造表格/树/时间线 | 维护成本 | 用 Element Plus |
| 为 P0 加权限矩阵 | 过度设计 | P0 只校验 actor 存在/active |
| manifest 写 secrets | 安全风险 | 校验并拒绝 |
| 每个页面独立状态管理 | 状态不一致 | 统一 `appState.js` |

### 6.4 指标与文案反模式

- 顶部显示“任务总数/需求总数”这类库存指标 → 改为“需要动作”的计数。
- 指标数字与列表不一致 → 同一查询出 `counts` 与 `items`。
- 用红色表示“待检查影响” → 中性色，避免焦虑；红色只给“受阻”。
- 空态显示“暂无数据” → 给下一步动作。
- 成功提示“操作成功” → 给具体结果（“已创建任务 task_x”）。
- 错误提示“请求失败” → 给 `code` + 中文原因 + 重试。

---

## 7. 开放问题（按优先级）

| ID | 优先级 | 问题 | 影响 | 选项 | 推荐 | 决策人 |
|---|---|---|---|---|---|---|
| Q1 | P0 | Today 是否 P0 就做跨项目摘要？ | 决定 `project_id` 必填性与 UI 入口 | A 只做单项目 + 禁用入口；B 做跨项目摘要 | A | 负责人 |
| Q2 | P0 | `counts` 是否 P0 必须？ | 顶部指标准确性 | A 必须；B 前端自己数 | A | 负责人 |
| Q3 | P0 | Inbox 的 `unread` 是否只作用于通知？ | 三组语义 | A 只通知；B 三组都过滤 | A | 负责人 |
| Q4 | P0 | Search 的 `score` 算法？ | 排序稳定性 | A 固定权重；B 只按时间 | A | 负责人 |
| Q5 | P0 | Quick Change 的 `kind` 白名单？ | 高影响改动是否被拦截 | A `bug/optimization/feature/other`；B 全类型 | A | 负责人 |
| Q6 | P0 | Quick Change 是否校验项目成员权限？ | 越权风险 | A P0 只校验 actor 存在/active；B 接 policy | A | 负责人 |
| Q7 | P0 | Manifest 的消费者？ | 写了没人用 | A client 读默认 `project_id`；B 只做文档 | A | 负责人 + client |
| Q8 | P0 | `meta` 类型？ | 前端渲染 | A `{label,value}[]`；B `Record<string,string>` | A | 负责人 |
| Q9 | P0 | `href` 是前端路由还是 API 路径？ | 深链可用性 | A 前端路由；B API 路径 | A | 负责人 |
| Q10 | P1 | 跨项目 Inbox 的聚合口径？ | 负责人视图 | A 按项目分组；B 全局时间线 | A | 负责人 |
| Q11 | P1 | 通知实时性？ | 用户体验 | A 60s 轮询；B 手动刷新；C WebSocket | A | 负责人 |
| Q12 | P1 | 短 ID 规则是否全局统一？ | 可读性 | A 前缀+8 位；B 各页自定义 | A | 负责人 |
| Q13 | P1 | 记忆健康 `stale` 定义？ | 指标可信度 | A 90 天未复核；B 180 天；C 按项目配置 | A | 负责人 |
| Q14 | P1 | 是否需要 `/api/workspace` 读取 manifest？ | 集成方式 | A 不需要；B 需要 | A | 负责人 |
| Q15 | P1 | Quick Change 幂等是否 P0 实现？ | 重复提交 | A P0 不做；B 实现 `command_id` | A | 负责人 |

---

## 8. 与现有文档/代码的差异清单（供同步）

| 来源 | 差异 | 建议动作 |
|---|---|---|
| `docs/08 §3` | 缺 `/today`、`/inbox`、`/search` | 在 08 §3 增补三条全局路由 |
| `docs/08 §4.1` | 项目卡片“需要人处理的第一件事”与 Today 重复 | 明确复用同一数据源，不重复实现 |
| `docs/08 §2` | “首页只显示任务/需求数量就是看板” | Today 指标必须是动作计数，不是库存 |
| `center/src/http/server.mjs` | 无 today/inbox/search/quick-changes 路由 | 由 backend-today/backend-quick 注册 |
| `center/src/db/schema.sql` | `notifications` 有 `read_at`，`impact_items` 无“已读” | Inbox 明确未读只作用于通知 |
| `web/src/router.js` | 无 today/inbox/search 路由 | frontend-today 增加 |
| `web/src/nav.js` | 全局组只有“主体与在线状态” | 增加 Today/Inbox/Search 分组 |
| `web/src/views/Tasks.vue` | 仍有 worker ID 输入 | frontend-identity 改为当前 actor |

---

## 9. 验收对照（P0-brief §5）

| P0-brief 验收项 | 本规格对应 | 补充 |
|---|---|---|
| `npm run memory:check` 通过 | 不涉及 | 保持 |
| `npm test` 全量通过 | 4.6 错误码/分页需测试 | 新增 API 每个错误码至少 1 条测试 |
| `npm run e2e` 通过 | 2.1–2.6 主流程 | 补 Today/Inbox/Search/Quick Change 四条 e2e |
| `npm --prefix web run build` 通过 | 不涉及 | 保持 |
| 新增 API 有测试 | 4.1–4.5 | 覆盖空态、错误、分页 |
| 新增页面可深链刷新 | US-N1、5 深链检查 | 逐页 F5 |
| 不引入 Center/Client 第三方依赖 | US-N3 | `package.json` diff 检查 |
| 不创建 git commit | 不涉及 | 由主 Agent 处理 |
