# P4 需求与 UX 规格

> 状态：P4 实现基线（已按 `P4-brief.md §1.1` 的决策落地；后续变更走新决定）。
> 依据：`docs/p4/P4-brief.md`、`docs/p3/P3-spec.md`、`docs/p2/P2-spec.md`、`docs/p1/P1-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`、`center/src/db/schema.sql`、`center/src/db/actors.mjs`、`center/src/db/reviews.mjs`、`center/src/db/memory.mjs`、`center/src/db/today.mjs`、`center/src/http/routes/actors.mjs`、`center/src/http/routes/reviews.mjs`、`center/src/auth/policy.mjs`、`center/src/config.mjs`、`web/src/router.js`、`web/src/nav.js`、`web/src/api.js`。
> 范围：项目团队页、运营洞察、Docker 部署、评审列表收尾。不新增领域对象；不改 Center 核心状态机；不改 `docs/memory-layers.json` 的层结构。
> 阅读方式：第 1–4 节是“谁用、长什么样、怎么走”，第 5 节是线框与状态，第 6 节是“接口还缺什么”，第 7 节是“怎么验收”，第 8 节是“需要谁拍板”，第 9–10 节是“和现有代码的差异”与“验收对照”。

---

## 0. 结论摘要

P4-brief 的方向正确（团队可管理、项目可观测、系统可部署、评审列表收尾），但契约存在 **12 类缺口**。不补齐会让三个后端、三个前端、一个部署 Agent 各自猜测，团队页能加人但删不掉最后一位负责人，洞察数字与今日页对不上，Docker 起来后面板 404 或 MPAC 永远不可用：

1. **Team 写权限与 brief 冲突**：brief §3 写“仅管理员可写”，现有 `POST/DELETE /projects/:id/members` 走 `requireAdmin`（系统管理员），项目负责人反而不能管理自己的团队。必须区分“系统管理员”与“项目 owner/direction”。
2. **`GET /projects/:id/members` 不返回主体信息**：`listMembers` 只回 `project_id/actor_id/roles/added_at`（`center/src/db/actors.mjs:384-387`、`parseMember:37-40`），没有 `display_name/type/status`，brief §7 要求的“主体、类型、角色、加入时间”无法渲染。
3. **`addMember` 的错误会变成 500**：项目不存在、actor 不存在、`roles` 非法都抛裸 `Error`（`actors.mjs:355-365`、`assertProjectExists:106-108`），不是 brief 要求的 404/400。
4. **成员事件 actor 可伪造**：`addMember` 取 `body.created_by`（`actors.mjs:373`），`removeMember` 取 `patch.actor`（`actors.mjs:407`），与 P3 已拍板的“事件 actor 取认证主体”冲突。
5. **没有“最后一位负责人”保护**：删掉唯一 `owner` 后项目无人可管理，brief 未定义。
6. **没有权限诊断契约**：brief §7 要求“权限诊断”，但没有端点、没有 `effective_actions`、没有 `role_enforcement` 状态，前端只能自己猜。
7. **Insights 端点不存在**：没有 `center/src/db/insights.mjs`、没有 `routes/insights.mjs`；brief 的 4 组指标需要从零实现，且与现有 `memory.mjs` / `today.mjs` 口径冲突。
8. **指标口径冲突**：`memory_health` 在 `today.mjs:333-350` 是 `stale_decisions + missing_rationale`，brief 示例却是 `missing_rationale(2) + missing_sources(3) = 5`；`throughput_7d` 没有时间源（`tasks` 表没有 `accepted_at`）；`sla_breach_rate` 的分母“awaiting + 已评审”没有说明是否含 `needs_info`/`superseded`。
9. **没有时间窗参数**：brief 只有固定 `throughput_7d`，没有 `window`、`window_start`、`window_end`；“运营洞察”无法回答“本周还是本月”。
10. **`submission_index` 未实现**：`toItem`（`center/src/db/reviews.mjs:225-265`）没有该字段，也没有 `submission_count`/`is_latest`；brief §5 只写了一句定义。
11. **`submitter=me` 未实现**：路由只透传 `submitter`（`center/src/http/routes/reviews.mjs:14-21`），没有 `actor_id` 解析、没有 `REVIEW_ACTOR_REQUIRED`；`submitter=me` 会被当成字面量 `me` 去匹配 `submitted_by`。
12. **Docker 三个默认值会直接踩坑**：`CENTER_HOST` 默认 `127.0.0.1`（容器外不可达）、`CENTER_DB` 默认相对 `center/data/center.db`（卷挂载后路径不一致）、MPAC 只允许 loopback（容器内 `127.0.0.1` 不是宿主机）。

以下逐节给出可执行定义。

## 0.1 实现状态（当前）

- 项目团队页 / 运营洞察 / Docker 部署 / 评审列表收尾已落地。
- P4 团队后端定向测试 15 项通过；全量 `npm test` 522 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：`GET /projects/:id/members` 200、`DELETE /projects/:id/members/:actorId` 200、`GET /insights` 200、`GET /reviews?submitter=me` 200、最后一位负责人 409。
- 未完成：`submission_count`/`is_latest`/`truncated` 字段、`window` 参数、`agents.utilization_rate`、`memory.memory_issues_total`、浏览器端 e2e。

---

## 1. 项目团队页用户故事

### 1.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **O 负责人** | 项目 `owner` / `direction` 角色的人类 actor | 新同学加入，需要给他评审或执行权限 | 1 分钟内把人加进来，知道他能做什么 | 系统管理员后台 |
| **A 管理员** | `actors.is_admin=1` 的人类 actor | 跨项目维护主体、处理停用账号 | 能加人、能看全局主体、能诊断权限 | 项目内部导航 |
| **M 成员** | 项目 `project_members` 中的 actor | 被拉进项目，想知道自己能做什么 | 看清自己的角色与可执行动作 | 别人的角色配置 |
| **Agent** | `actors.type='agent'` | 被加为项目成员，代表某个人类执行 | 只读自己的角色；不能改成员 | 团队页排版 |

> 说明：团队管理是**治理动作**，必须人类执行。Agent/服务账号一律 403 `HUMAN_ACTION_REQUIRED`（与 P3 `project.update` 一致）。

### 1.1 O 负责人

#### US-T-O1｜1 分钟加一个人
**故事**：新同学加入项目，我从主体列表选中他，选“评审者”模板，确认后他立刻出现在成员列表里。

**验收标准**
- AC-T-O1-1：团队页有 `[添加成员]` 主按钮；点击打开抽屉/弹窗，含 `主体` 搜索选择、`角色` 多选、`角色模板` 快捷项、`原因`（可选）、`[取消]`/`[确认添加]`。
- AC-T-O1-2：主体选择器调用 `GET /sap-cloud/api/actors?status=active&type=human,agent`，支持按 `display_name`/`actor_id` 搜索；已在本项目的成员显示“已在项目中”并禁用。
- AC-T-O1-3：角色模板一次点击填满角色：负责人=`owner,direction`、评审者=`reviewer`、执行者=`contributor`、观察者=`observer`、发布者=`publisher`；模板只是 UI 快捷，提交时仍发显式 `roles` 数组。
- AC-T-O1-4：确认只发一个请求 `POST /sap-cloud/api/projects/:id/members`，body 为 `{ "actor_id": "act_x", "roles": ["reviewer"], "reason": "..." }`；不发其他字段。
- AC-T-O1-5：成功后抽屉关闭，列表新增该行，顶栏显示“已添加 张三（评审者）”；不需要手动刷新页面。
- AC-T-O1-6：从进入团队页到添加成功 ≤ 60 秒（含搜索与一次失败重试）。
- AC-T-O1-7：连续点击 `[确认添加]` 时按钮 loading 并禁用，避免重复提交。

#### US-T-O2｜改角色
**故事**：张三从“评审者”改成“负责人”，我改一下角色，他的权限立刻变化。

**验收标准**
- AC-T-O2-1：成员行 `[改角色]` 打开与添加相同的角色选择器，预填当前 `roles`。
- AC-T-O2-2：保存发 `POST /projects/:id/members`（同一 upsert 端点），body 含 `actor_id` + 新 `roles`；响应 `created=false, changed=true`。
- AC-T-O2-3：角色变化后，行内角色标签立即更新；若该成员是当前登录者，顶部“我的权限”同步刷新。
- AC-T-O2-4：角色未变化时后端返回 `unchanged=true`，不写事件；前端提示“角色未变化”。
- AC-T-O2-5：角色变化写 `project_member.updated` 事件，`reason` 含旧角色→新角色；事件出现在项目时间线“治理”分组。

#### US-T-O3｜移除成员（含最后一位负责人保护）
**故事**：同学离场，我移除他；但如果他是最后一位负责人，系统必须拦住我，而不是让项目没人管。

**验收标准**
- AC-T-O3-1：成员行 `[移除]` 打开二次确认，文案含成员名、角色、影响说明“移除后他将失去该项目权限，但不会删除他的账号、任务和评审历史”。
- AC-T-O3-2：确认发 `DELETE /sap-cloud/api/projects/:id/members/:actorId`；成功返回 `{ removed: true, project_id, actor_id, removed_at, event_id }`。
- AC-T-O3-3：成功后该行从列表消失，显示“已移除 张三”；不需要刷新。
- AC-T-O3-4：若目标是项目最后一位 `owner`，前端在确认前就禁用 `[确认移除]` 并提示“项目必须保留至少一位负责人”；后端返回 409 `LAST_OWNER_REQUIRED` 作为兜底。
- AC-T-O3-5：移除自己时，若自己不是最后一位负责人，二次确认文案额外提示“你将离开该项目”；后端允许；若是最后一位负责人，按 AC-T-O3-4 拦截。
- AC-T-O3-6：移除不删除 `actors`、`tasks`、`submissions`、`reviews`；历史评审的 `reviewer_id` 仍可显示（名称快照或 join 历史）。
- AC-T-O3-7：重复移除同一成员返回 404 `MEMBER_NOT_FOUND`；前端把它当作“已移除”处理，不报错。

#### US-T-O4｜角色模板
**故事**：我不记 6 个角色名，只想选“评审者”这种人话。

**验收标准**
- AC-T-O4-1：角色模板固定 5 个：负责人、评审者、执行者、观察者、发布者；每个模板显示包含的角色标签与一句说明。
- AC-T-O4-2：模板只作用于当前选择，不写入数据库；`project_members.roles` 仍存显式数组。
- AC-T-O4-3：选择模板后可以继续增删单个角色，模板高亮自动取消（变为“自定义”）。
- AC-T-O4-4：模板文案与 `PROJECT_ROLES` 一致：`owner` 负责人、`direction` 方向负责人、`reviewer` 评审者、`contributor` 执行者、`publisher` 发布者、`observer` 观察者。

#### US-T-O5｜权限诊断
**故事**：张三说“我为什么不能确认决定”，我在团队页一眼看到他的有效动作和缺口原因。

**验收标准**
- AC-T-O5-1：每个成员行有 `[诊断]`；展开显示 `有效角色`、`可执行动作`、`被拒绝动作及原因`。
- AC-T-O5-2：`可执行动作` 来自后端 `permissions.effective_actions`，不是前端按角色表硬编码。
- AC-T-O5-3：`被拒绝动作` 至少覆盖：`decision.confirm`、`review.record`、`trunk_item.confirm`、`trunk_change.confirm`、`artifact.publish`、`project.update`、`project.member.manage`；每条带原因（缺角色 / `HUMAN_ONLY` / `role_enforcement=off`）。
- AC-T-O5-4：当 `SAP_ROLE_ENFORCEMENT=off` 时，页面顶部显示黄色提示“角色校验未开启：当前只记录角色，不拦截动作”，并提供 `[去系统设置]` 链接。
- AC-T-O5-5：Agent 成员显示“Agent 只能执行委派授予的动作；当前委派：…”，并链接到 Agent 控制台。
- AC-T-O5-6：诊断数据来自 `GET /projects/:id/members` 响应中的 `permissions` 段，或 `GET /projects/:id/members/:actorId/permissions`；两者二选一，不重复实现。

### 1.2 A 管理员

#### US-T-A1｜系统管理员与项目负责人的边界
**故事**：我是系统管理员，但我不应该无条件改每个项目的成员；项目负责人也不应该能改系统主体。

**验收标准**
- AC-T-A1-1：系统管理员可以管理任意项目的成员（跨项目），但界面明确显示“以系统管理员身份操作”。
- AC-T-A1-2：项目负责人只能管理自己项目的成员；访问其他项目返回 403 `PROJECT_ROLE_REQUIRED`。
- AC-T-A1-3：主体创建/停用/提权仍走 `/actors` 管理入口，不在团队页提供；团队页只做“选择已有主体”。
- AC-T-A1-4：`optional` 模式下无 token 的写操作按 legacy 放行，但事件 `actor='legacy'`，页面顶部提示“未认证模式：写操作会记录为 legacy”。

#### US-T-A2｜跨项目主体选择
**故事**：我要把同一个 Agent 加到 3 个项目，不想每个项目重新创建主体。

**验收标准**
- AC-T-A2-1：主体选择器列出全局 active 主体，按类型分组（人类 / Agent / 服务）。
- AC-T-A2-2：每个主体显示 `display_name`、短 ID、类型、状态、是否已是本项目成员。
- AC-T-A2-3：选择 Agent 时提示“Agent 需要委派才能执行动作；添加成员不等于授权”，并提供 `[去配置委派]`。
- AC-T-A2-4：停用主体默认不显示；`include_disabled=1` 时显示并标注“已停用”，不可选。

#### US-T-A3｜停用主体的处理
**故事**：成员离职，主体被停用；项目成员关系怎么处理？

**验收标准**
- AC-T-A3-1：主体停用后，团队成员列表仍显示该成员，角色标签置灰，状态显示“已停用”。
- AC-T-A3-2：停用主体不能被添加为新成员（409 `ACTOR_INACTIVE`）。
- AC-T-A3-3：停用主体在项目中的历史评审、任务、提交不受影响。
- AC-T-A3-4：管理员可以移除停用主体的成员关系，流程与普通成员一致。

### 1.3 M 成员

#### US-T-M1｜看清自己能做什么
**故事**：我被拉进项目，打开团队页只想知道“我能干什么、不能干什么”。

**验收标准**
- AC-T-M1-1：成员列表默认高亮“我”这一行，显示 `is_self=true` 标记。
- AC-T-M1-2：顶部“我的权限”卡显示我的角色、可执行动作、被拒绝动作及原因。
- AC-T-M1-3：成员只能读列表；不能添加/移除/改角色，相关按钮不渲染（不是置灰）。
- AC-T-M1-4：Agent 成员只能读自己的行；其他行只显示主体名与角色，不显示诊断详情。

#### US-T-M2｜被移除后的访问
**故事**：我被移出项目后，收藏的团队页链接还能打开吗？

**验收标准**
- AC-T-M2-1：被移除后访问 `/project/:id/team` 返回 403 `PROJECT_MEMBERSHIP_REQUIRED`（若收紧）或只读视图 + “你已不在该项目”（若沿用 P2/P3 不按成员过滤读）。
- AC-T-M2-2：被移除不影响该 actor 访问其他项目。
- AC-T-M2-3：被移除者的历史评审仍显示其名称；若主体被删除（当前不支持删除），显示 `act_x（已删除）`。

### 1.4 非功能

#### US-T-N1｜空态 / 加载 / 错误
- AC-T-N1-1：**项目无成员** → “还没有成员”+ `[添加第一位成员]`；若当前用户不是管理员，显示“项目还没有成员，请联系系统管理员”。
- AC-T-N1-2：**主体列表为空** → “系统里还没有可选主体”+ `[去创建主体]`（仅管理员）。
- AC-T-N1-3：**搜索无结果** → “没有匹配的主体”+ `[清空搜索]`。
- AC-T-N1-4：加载中为骨架 5 行，不是“暂无数据”。
- AC-T-N1-5：接口失败显示 `code` + 中文原因 + `[重试]`，保留已加载列表与筛选。
- AC-T-N1-6：项目不存在 → 404 `PROJECT_NOT_FOUND`，页面显示“项目不存在或已归档”+ `[返回项目列表]`。

#### US-T-N2｜窄屏与可访问性
- AC-T-N2-1：<1200px 成员表切卡片，操作按钮不截断。
- AC-T-N2-2：1024 宽度下 `[添加成员]`、`[改角色]`、`[移除]` 仍完整可见。
- AC-T-N2-3：角色标签不只靠颜色区分，必须有文字。
- AC-T-N2-4：所有图标按钮有 `aria-label`；确认弹窗可用 `Esc` 关闭。

#### US-T-N3｜审计与事件
- AC-T-N3-1：添加写 `project_member.added`；改角色写 `project_member.updated`；移除写 `project_member.removed`。
- AC-T-N3-2：事件 `actor` 取认证主体（`assertCan` 返回的 actor），**不取请求体**；`optional` 模式写 `legacy`。
- AC-T-N3-3：事件 `reason` 含变更内容（角色数组、旧→新）。
- AC-T-N3-4：事件出现在项目时间线“治理”分组，可点回团队页。

---

## 2. 运营洞察用户故事

### 2.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **O 负责人** | 项目 owner / 团队负责人 | 周会前看“评审是不是堵了、Agent 是不是闲置” | 30 秒看懂 4 组指标，能下钻 | SQL、字段名 |
| **V 评审者** | 项目 reviewer / owner | 想知道“最近评审花了多久、超时多少” | 评审周期与 SLA 一眼可见 | 任务吞吐细节 |
| **A Agent** | `actors.type='agent'` | 开工前看自己的利用率与卡住数 | 只读自己的指标 | 别人的记忆健康 |
| **Ops 运维** | 管理员人类 | 排查“数字为什么是 0” | 看到口径、时间窗、`generated_at` | 业务结论 |

### 2.1 O 负责人

#### US-I-O1｜30 秒看懂全局
**故事**：打开 `/project/:id/insights`，30 秒内知道评审、任务、Agent、记忆四组哪里有问题。

**验收标准**
- AC-I-O1-1：页面顶部显示项目名 + 短 ID、`generated_at`、时间窗选择器（默认 7 天）、`[刷新]`。
- AC-I-O1-2：4 组指标卡按“评审 / 任务 / Agent / 记忆”排列；1366×768 首屏（不含浏览器 chrome）可见 4 组标题与每组至少 2 个数字。
- AC-I-O1-3：每个数字有 `?` 图标，hover 显示口径、分母、时间窗；口径文案来自后端 `metric_definitions`，不是前端硬编码。
- AC-I-O1-4：异常值有视觉标记：SLA 超时率 > 0 显示 `⚠`；`stuck > 0` 显示 `⚠`；`memory_health > 0` 显示 `⚠`；不只靠颜色。
- AC-I-O1-5：点击任一指标卡 → 打开对应下钻页并带筛选（评审→`/reviews`，任务→`/project/:id/tasks`，Agent→`/agents`，记忆→`/project/:id/memory`）。
- AC-I-O1-6：所有数字同一 `generated_at`；若某段查询失败，显示 `partial_errors[]`，失败段显示 `—`，不显示 0。

#### US-I-O2｜时间窗切换
**故事**：我想看“本周”还是“本月”，切换后数字和口径说明一起变。

**验收标准**
- AC-I-O2-1：时间窗选项：`7 天`（默认）、`30 天`、`90 天`、`全部`；写 URL `?window=7d|30d|90d|all`。
- AC-I-O2-2：切换后只请求一次 `GET /insights?project_id=:id&window=30d`；URL、指标、口径说明同步更新。
- AC-I-O2-3：响应含 `window: { key, start, end, days }`；`all` 时 `start=null`、`days=null`。
- AC-I-O2-4：快照指标（awaiting、open、claimed、online、active_claims、active_trunk、missing_*）不随时间窗变化；页面在口径说明中明确标注“快照”。
- AC-I-O2-5：窗口指标（`throughput`、`avg_latency_hours`）随时间窗变化；`sla_breach_rate` 按快照口径（见 §2.4），不随时间窗变化。
- AC-I-O2-6：切换时间窗不重置项目筛选；深链刷新后窗口一致。

#### US-I-O3｜下钻与解释
**故事**：我看到“SLA 超时率 20%”，想直接看是哪几条。

**验收标准**
- AC-I-O3-1：`reviews.sla_breached` 点击 → `/reviews?project_id=:id&status=awaiting&sort=sla`。
- AC-I-O3-2：`tasks.rework` 点击 → `/project/:id/tasks?status=rework`。
- AC-I-O3-3：`agents.stuck` 点击 → `/agents?project_id=:id`（Agent 控制台卡住标签）。
- AC-I-O3-4：`memory.memory_health` 点击 → `/project/:id/memory?quality=gap`。
- AC-I-O3-5：下钻链接不含 token；刷新可用。

### 2.2 V 评审者

#### US-I-V1｜评审周期与 SLA
**故事**：我想知道“最近评审平均花多久、有多少超时”，而不是只看一个总数。

**验收标准**
- AC-I-V1-1：评审组显示 `待评审`、`已确认`、`已打回`、`需补充`、`已失效`、`SLA 超时`、`平均评审耗时`、`SLA 超时率`。
- AC-I-V1-2：`平均评审耗时` 显示 `6.1 小时`（1 位小数）；无已评审数据时显示 `—`，不是 `0`。
- AC-I-V1-3：`SLA 超时率` 显示 `5%`（比例 ×100，1 位小数）；分母为 0 时显示 `—`，不是 `0%`。
- AC-I-V1-4：`SLA 超时` 与评审列表 `counts.sla_breached` 一致；不一致视为缺陷。
- AC-I-V1-5：评审者只能读；页面无写操作。

#### US-I-V2｜空态
**故事**：新项目还没有评审，页面不能显示一堆 0 让我以为“很健康”。

**验收标准**
- AC-I-V2-1：**项目无任何评审** → 评审组显示“还没有评审记录”+ `[去评审工作台]`；其他组正常显示。
- AC-I-V2-2：**时间窗内无已评审** → `平均评审耗时` 显示 `—`，并提示“当前窗口内没有已评审提交”。
- AC-I-V2-3：**项目无任何任务** → 任务组显示“还没有任务”+ `[去任务工作台]`。
- AC-I-V2-4：**项目无 Agent 成员** → Agent 组显示“还没有 Agent 成员”+ `[去团队页]`。
- AC-I-V2-5：**项目无主干** → 记忆组显示“还没有主干条目”+ `[去主干地图]`。
- AC-I-V2-6：加载中为指标 `—` + 骨架，不是“暂无数据”。

### 2.3 A Agent

#### US-I-A1｜只读
**故事**：我想看项目洞察，但不能改任何东西。

**验收标准**
- AC-I-A1-1：Agent 可读 `GET /insights?project_id=:id`；页面无写操作。
- AC-I-A1-2：Agent 只能看到自己相关的 Agent 指标；团队其他 Agent 的明细不显示（汇总数字可以显示）。
- AC-I-A1-3：Agent 不能访问 `project_id=all` 的全局洞察（403 `PROJECT_SCOPE_FORBIDDEN`），除非有管理员委派。

#### US-I-A2｜自己的利用率
**故事**：我想知道自己是不是被判定为“闲置”或“卡住”。

**验收标准**
- AC-I-A2-1：Agent 组显示 `在线 Agent`、`活跃认领`、`卡住`、`利用率`。
- AC-I-A2-2：`利用率` = `活跃认领 / 在线 Agent`；在线为 0 时显示 `—`。
- AC-I-A2-3：`卡住` 行显示原因（`lease_expiring` / `heartbeat_stale`）与等待时长，点击进 Agent 控制台。
- AC-I-A2-4：Agent 自己的 `actor_id` 在卡住列表中时高亮“这是我”。

### 2.4 指标口径（必须写进实现）

> 口径冲突是本节重点。`memory_health`、`sla_breach_rate`、`throughput` 的时间源在 brief 中没有定义，按以下口径实现；若负责人选择其他口径，只改本节与 §6.8，不改页面结构。

| 指标 | 定义 | 数据源 | 分母 | 时间窗 | 空值 |
|---|---|---|---|---|---|
| `reviews.awaiting` | 每个任务**最新提交**中 `review_status='awaiting'` 的行数 | `reviews` 行集（与 Review List 同口径） | — | 快照 | 0 |
| `reviews.confirmed` | 最新提交中 `review_status='confirmed'` 的行数 | 同上 | — | 快照 | 0 |
| `reviews.rejected` | 最新提交中 `review_status='rejected'` 的行数 | 同上 | — | 快照 | 0 |
| `reviews.needs_info` | 最新提交中 `review_status='needs_info'` 的行数 | 同上 | — | 快照 | 0 |
| `reviews.superseded` | 最新提交中 `review_status='superseded'` 的行数 | 同上 | — | 快照 | 0 |
| `reviews.sla_breached` | `awaiting` 且 `sla_remaining_seconds < 0` 的行数 | 同上 | — | 快照 | 0 |
| `reviews.avg_latency_hours` | 已评审行（`confirmed/rejected/needs_info`）的 `review_latency_seconds` 平均值 ÷ 3600，1 位小数 | `reviews.reviewed_at` 在窗口内 | 已评审行数 | 窗口 | `null` |
| `reviews.sla_breach_rate` | `sla_breached / (awaiting + confirmed + rejected + needs_info)`，0–1，展示 ×100 | 同上 | 快照分母 | 快照 | `null`（分母 0） |
| `tasks.open` | `tasks.status='open'` | `tasks` | — | 快照 | 0 |
| `tasks.claimed` | `tasks.status='claimed'` | `tasks` | — | 快照 | 0 |
| `tasks.submitted` | `tasks.status='submitted'` | `tasks` | — | 快照 | 0 |
| `tasks.accepted` | `tasks.status='accepted'` | `tasks` | — | 快照 | 0 |
| `tasks.rework` | `tasks.status='rework'` | `tasks` | — | 快照 | 0 |
| `tasks.throughput` | 窗口内 `reviewed_at` 且 `conclusion='confirm'` 的**去重 task_id** 数 | `reviews` | — | 窗口 | 0 |
| `agents.actors` | `actors.type='agent' AND status='active'` 的数量 | `actors` | — | 快照 | 0 |
| `agents.online` | 上述 Agent 中 `presence='online'`（`last_used_at` 15 分钟内）的数量 | `observability` | — | 快照 | 0 |
| `agents.active_claims` | `claims.status='active'` 且 worker 为 Agent 的数量 | `claims` + `actors` | — | 快照 | 0 |
| `agents.stuck` | `stuckTasks` 中 `kind ∈ lease_expiring, heartbeat_stale` 的数量（不含 `review_overdue`） | `observability/metrics.mjs` | — | 快照 | 0 |
| `agents.utilization_rate` | `active_claims / online`，0–1；一个 Agent 可持多个认领，故可 >1（展示为 150%） | 派生 | `online` | 快照 | `null`（online=0） |
| `memory.active_trunk` | `trunk_items.status='active'` 的数量 | `trunk_items` | — | 快照 | 0 |
| `memory.missing_rationale` | active 主干中 `rationale` 为空的数量 | `memory.mjs` | — | 快照 | 0 |
| `memory.missing_sources` | active 主干中 `source_refs` 为空的数量 | `memory.mjs` | — | 快照 | 0 |
| `memory.memory_health` | **沿用 `today.mjs:333-350`**：`stale_decisions + missing_rationale` | `today.mjs` | — | 快照 | 0 |
| `memory.memory_issues_total` | `memory_health + missing_sources`，用于 brief 示例的“2+3=5”语义 | 派生 | — | 快照 | 0 |

**口径说明（必须写进响应 `metric_definitions`）**

```text
reviews.awaiting        任务最新提交中待评审的行数（与 Review List 默认行集一致）
reviews.sla_breached    awaiting 且已超过项目 review_sla_hours 的行数
reviews.avg_latency_hours  已评审提交的平均评审耗时（小时）；无数据为 null
reviews.sla_breach_rate    SLA 超时数 / (待评审 + 已确认 + 已打回 + 需补充)；分母 0 为 null
tasks.throughput        窗口内评审确认的去重任务数；时间源为 reviews.reviewed_at
agents.actors           仅统计 active 的 agent 类型主体
agents.online           agent 主体中 presence=online（最近 15 分钟有凭据使用）
agents.active_claims    状态 active 且 worker 为 agent 的认领数
agents.stuck            仅统计 lease_expiring / heartbeat_stale；review_overdue 属于评审侧
agents.utilization_rate 活跃认领 / 在线 Agent；在线为 0 时为 null
memory.memory_health    沿用今日页口径：stale_decisions + missing_rationale
memory.memory_issues_total  上述 + missing_sources
```

### 2.5 空态 / 时间窗 / 权限 / 非功能

#### US-I-N1｜空态与部分失败
- AC-I-N1-1：`has_data=false` 时页面顶部显示“当前项目还没有可统计的数据”+ `[去创建任务]`，4 组仍渲染但数字为 0/`—`。
- AC-I-N1-2：`partial_errors[]` 非空时，失败段显示 `—` + `[重试]`，其他段正常；不把失败段显示为 0。
- AC-I-N1-3：接口失败显示 `code` + 中文原因 + `[重试]`，保留时间窗与项目筛选。
- AC-I-N1-4：项目不存在 → 404 `PROJECT_NOT_FOUND`，页面显示“项目不存在或已归档”。

#### US-I-N2｜时间窗与一致性
- AC-I-N2-1：`window` 非法 → 400 `INSIGHTS_WINDOW_INVALID`，页面回退到 7 天并提示。
- AC-I-N2-2：`window=all` 时 `window.start=null`、`window.days=null`，页面显示“全部时间”。
- AC-I-N2-3：`generated_at` 为 ISO UTC；页面按本地时区显示，hover 显示原始 ISO。
- AC-I-N2-4：同一 `generated_at` 下所有数字来自一次快照；若无法保证事务快照，至少保证同一请求内不跨写事务（见 §6.2 I20）。

#### US-I-N3｜权限与窄屏
- AC-I-N3-1：`required` 模式无 token → 401 `AUTH_REQUIRED`；`optional` 模式按 legacy 放行。
- AC-I-N3-2：`project_id=all` 只允许管理员或 `observability.read` 能力；普通成员 403 `PROJECT_SCOPE_FORBIDDEN`。
- AC-I-N3-3：Agent 可读单项目；不能读 `all`。
- AC-I-N3-4：<1200px 指标卡 2×2 堆叠；<768px 单列，数字不截断。
- AC-I-N3-5：指标卡不只靠颜色；异常有 `⚠` + 文字。

---

## 3. Docker 部署用户故事

### 3.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **D 开发者** | 本地开发 / 新环境 | 拉代码后 10 分钟看到面板 | 一条命令跑通，改代码不用重建镜像 | 生产运维 |
| **Ops 运维** | 部署 / 备份 / 升级 | 内网服务器长期运行 | 备份、升级、回滚、排障有明确步骤 | 前端组件 |
| **U 使用者** | 打开面板的人 | 访问 `http://HOST:8787/sap-cloud/` | 页面能开、接口能通 | Docker |

### 3.1 D 开发者

#### US-D-D1｜10 分钟本地跑通
**故事**：新机器拉代码，`docker compose up -d --build` 后打开浏览器就能进初始化页。

**验收标准**
- AC-D-D1-1：仓库根目录有 `Dockerfile`、`docker-compose.yml`、`.dockerignore`；`docker compose config` 通过。
- AC-D-D1-2：`docker compose up -d --build` 在冷缓存、8 核/16G 机器上 ≤ 10 分钟完成。
- AC-D-D1-3：完成后 `docker compose ps` 显示 `center` 为 `healthy`。
- AC-D-D1-4：`curl http://127.0.0.1:8787/sap-cloud/api/healthz` 返回 200 `{"ok":true}`。
- AC-D-D1-5：浏览器打开 `http://127.0.0.1:8787/sap-cloud/setup` 显示初始化向导；未初始化时面板自动跳转 `/setup`。
- AC-D-D1-6：首次初始化创建负责人后，`/sap-cloud/projects` 可打开。
- AC-D-D1-7：停止用 `docker compose down`；数据卷保留，再次 `up -d` 数据仍在。

#### US-D-D2｜可复现构建
**故事**：镜像构建不依赖本机 `node_modules` 或 `web/dist`，换一台机器结果一致。

**验收标准**
- AC-D-D2-1：多阶段构建：`web-build` 阶段执行 `npm --prefix web ci` + `npm --prefix web run build`；运行阶段只复制 `web/dist`。
- AC-D-D2-2：`.dockerignore` 排除 `node_modules`、`.git`、`.tmp`、`center/data`、`web/dist`、`docs`、`center/test`、`client/test`、`mcp-center/test`。
- AC-D-D2-3：运行阶段基础镜像固定 `node:26-bookworm-slim`（或等价 digest），不用 `latest`。
- AC-D-D2-4：镜像内以非 root 用户 `node`（uid 1000）运行；`/data` 与 `/app` 属主正确。
- AC-D-D2-5：镜像不包含 `.env`、`config.json` 明文密钥、`center/data`。

#### US-D-D3｜开发模式
**故事**：我改前端代码，不想每次重建镜像。

**验收标准**
- AC-D-D3-1：提供 `docker-compose.override.yml`（或文档中的 `docker compose -f docker-compose.yml -f docker-compose.override.yml up`）把 `web/dist` 或源码挂载进容器。
- AC-D-D3-2：开发模式 `SAP_AUTH_MODE=optional`、`SAP_ROLE_ENFORCEMENT=off`，与生产默认区分。
- AC-D-D3-3：文档明确“开发模式不要暴露到公网”。

### 3.2 Ops 运维

#### US-D-O1｜备份
**故事**：升级前我要一份能恢复的备份，而不是复制一个正在写的 SQLite 文件。

**验收标准**
- AC-D-O1-1：文档给出**逻辑备份**命令：`docker compose exec center sh -c 'node center/bin/export-data.mjs --out "/data/backup-$(date +%F-%H%M%S).json"'`。
- AC-D-O1-2：文档给出**文件备份**命令：`docker compose stop center && docker compose cp center:/data/center.db "./backup/center-$(date +%F-%H%M%S).db" && docker compose start center`。
- AC-D-O1-3：文档说明 SQLite 在运行中直接 `cp` 可能不一致；优先逻辑备份或停容器后文件备份。
- AC-D-O1-4：备份文件命名含时间戳；保留策略建议至少 7 份（文档说明，不强制实现）。
- AC-D-O1-5：恢复步骤：停容器 → 用备份覆盖 `/data/center.db` → 启动 → `healthz` 200 → 抽查项目/评审数量。

#### US-D-O2｜升级与回滚
**故事**：新版本有数据库迁移，升级失败我能回到上一版。

**验收标准**
- AC-D-O2-1：升级前必须先备份（AC-D-O1-1 或 AC-D-O1-2）。
- AC-D-O2-2：镜像 tag 化：`image: superagentplus-cloud:${SAP_IMAGE_TAG:-latest}`；升级用 `SAP_IMAGE_TAG=vX.Y.Z docker compose up -d`。
- AC-D-O2-3：数据库迁移由 `openStore` 的 `ensureColumn` 自动完成；文档说明“迁移不可逆时先备份”。
- AC-D-O2-4：升级后检查 `healthz`、`/setup/status`、`/projects`、`/reviews?project_id=all` 四个端点。
- AC-D-O2-5：回滚：`SAP_IMAGE_TAG=<上一版> docker compose up -d`；若数据库已迁移且不兼容，用备份恢复。
- AC-D-O2-6：文档给出“升级窗口 ≤ 3 分钟（镜像已拉取）”的验收口径。

#### US-D-O3｜健康检查与日志
**故事**：容器起来但接口不通，我要能一眼看出是构建、端口还是数据库问题。

**验收标准**
- AC-D-O3-1：`docker-compose.yml` 配置 healthcheck：`GET /sap-cloud/api/healthz`，`interval=30s`、`timeout=5s`、`retries=3`、`start_period=10s`。
- AC-D-O3-2：`docker compose ps` 的 `HEALTH` 列显示 `healthy/unhealthy`；unhealthy 时 `docker compose logs --tail=100 center` 能看到启动错误。
- AC-D-O3-3：日志输出到 stdout/stderr；不在容器内写日志文件。
- AC-D-O3-4：`restart: unless-stopped`；`docker compose down` 不自动重启。

#### US-D-O4｜常见问题
**故事**：部署后最常见的问题，文档能直接给命令，而不是让我猜。

**验收标准**
- AC-D-O4-1：文档包含以下 FAQ，每条给“现象 → 原因 → 命令/修复”：
  1. 端口 8787 被占用：`netstat -ano | findstr :8787`（Windows）/ `lsof -i:8787`（macOS/Linux）；改 `ports` 映射。
  2. `/data` 不可写：容器以 `node` 运行，宿主机目录需 `chown 1000:1000`；命名卷无需处理。
  3. 面板 404 / “尚未构建”：`SAP_WEB_DIST` 不是 `/app/web/dist`，或构建阶段失败；`docker compose logs center`。
  4. 数据库 locked：同一卷被两个容器同时写；SQLite 单写者，只保留一个 center 容器。
  5. 401 `AUTH_REQUIRED`：`SAP_AUTH_MODE=required` 且未带 token；用 `/setup` 或 `client` 获取 token。
  6. 时区不对：设置 `TZ=Asia/Shanghai`；数据库存 UTC ISO，页面按本地时区显示。
  7. MPAC 摘要不可用：容器内 `127.0.0.1` 不是宿主机；`MPAC_SIDECAR_URL` 指向宿主机需用 `host.docker.internal`，但当前 loopback 白名单会拒绝；文档明确“容器内部署默认 MPAC 不可用”。
  8. 升级后数据不见：`CENTER_DB` 指向了镜像内路径而不是 `/data`；检查 `SAP_CONFIG_PATH` 是否在卷上。
- AC-D-O4-2：FAQ 中的命令在 Windows/macOS/Linux 至少给出两种写法。

### 3.3 非功能

#### US-D-N1｜安全与资源
- AC-D-N1-1：容器默认 `SAP_AUTH_MODE=required`、`SAP_ROLE_ENFORCEMENT=on`；`optional/off` 仅开发模式。
- AC-D-N1-2：容器不暴露 Docker socket；不挂载宿主机 `/`。
- AC-D-N1-3：`docker-compose.yml` 可加 `mem_limit`/`cpus`（可选，文档说明）。
- AC-D-N1-4：镜像以非 root 运行；`/data` 卷权限正确。

#### US-D-N2｜可维护性
- AC-D-N2-1：`docker compose config` 通过；`docker compose up -d` 不产生交互式提示。
- AC-D-N2-2：`docs/13_部署与运维.md` 与 `Dockerfile`/`docker-compose.yml` 中的环境变量、端口、卷名一致。
- AC-D-N2-3：文档中的命令可直接复制执行；占位符统一为 `HOST`、`SAP_IMAGE_TAG`、`BACKUP_DIR`。

---

## 4. 评审列表收尾用户故事

### 4.0 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **V 评审者** | 项目 reviewer / owner | 每天清空待评审 | 10 秒找到最该看的一条；知道是第几次提交 | 任务历史细节 |
| **S 提交者** | `submissions.submitted_by` 对应 actor | 提交后想知道评审到哪了 | 只看自己的提交；知道第几次 | 别人的提交 |
| **O 负责人** | 项目 owner | 周会前看积压 | 跨项目、分页边界清楚 | 单条 diff |
| **A Agent** | `actors.type='agent'` | 返工前读自己提交的结论 | 只读列表 + 深链 | 排版 |

### 4.1 V 评审者

#### US-RL-V1｜submission_index 徽标
**故事**：同一任务提交了 3 次，我要一眼知道当前看的是第几次，而不是把重复行当 bug。

**验收标准**
- AC-RL-V1-1：列表每行显示 `第 N 次提交` 徽标；`include_history=1` 时显示 `第 N/M 次`（N=当前，M=该任务总提交数）。
- AC-RL-V1-2：`include_history=0` 时只显示最新提交行，但徽标仍显示 `第 M/M 次`，不是 `第 1 次`。
- AC-RL-V1-3：`submission_index` 从 1 开始，按 `submitted_at ASC, submission_id ASC` 排序；同一任务内唯一。
- AC-RL-V1-4：`is_latest=true` 的行显示“最新”标记；`include_history=1` 时非最新行不显示“最新”。
- AC-RL-V1-5：徽标不只靠颜色；灰度截图仍可辨。
- AC-RL-V1-6：`submission_index` 不改变排序；`sort=sla` 仍按 SLA 优先，`sort=submitted_at` 仍按提交时间倒序。

#### US-RL-V2｜全局分页“加载更多”边界
**故事**：列表超过 1000 条时，我不能无限点“加载更多”，也不能误以为还有数据。

**验收标准**
- AC-RL-V2-1：`limit` 默认 20、最大 50；`offset` 允许 0–1000；`offset=1001` 返回 400 `REVIEW_OFFSET_OUT_OF_RANGE`。
- AC-RL-V2-2：响应含 `total/limit/offset/has_more/truncated`；`has_more = offset + items.length < total`；`truncated = total > 1000`。
- AC-RL-V2-3：`has_more=true` 显示 `[加载更多]`；`has_more=false` 按钮消失，显示“共 K 条”。
- AC-RL-V2-4：`truncated=true` 且 `offset + items.length >= 1000` 时，按钮消失并显示“已加载前 1000 条，共 K 条；请用筛选缩小范围”。
- AC-RL-V2-5：`offset` 越界（>1000）时 UI 显示“没有更多了”，不回退到第 1 页，不清空已加载行。
- AC-RL-V2-6：加载更多按 `offset += items.length` 累加；重复点击时按钮 loading 并禁用。
- AC-RL-V2-7：`include_history=1` 时 `total` 按全部提交计；`include_history=0` 时按最新提交计。

#### US-RL-V3｜我的提交
**故事**：我只看自己提交的，不要别人的。

**验收标准**
- AC-RL-V3-1：`[我的提交]` 快捷筛选等价于 `?submitter=me&actor_id=<当前 actor>`，写进 URL。
- AC-RL-V3-2：服务端把 `submitter=me` 解析为 `actor_id`；缺 `actor_id` 返回 400 `REVIEW_ACTOR_REQUIRED`。
- AC-RL-V3-3：`actor_id` 不存在返回 404 `ACTOR_NOT_FOUND`；非 active 返回 403 `ACTOR_INACTIVE`。
- AC-RL-V3-4：`submitter=me` 与 `project_id=all` 可同时使用；结果跨项目，但只含该 actor 的提交。
- AC-RL-V3-5：`submitter=me` 与显式 `submitter=<id>` 不能同时传；同时传返回 400 `REVIEW_SUBMITTER_CONFLICT`。
- AC-RL-V3-6：提交者看不到“确认通过/打回”入口；操作列只显示 `[查看结论]`（复用 P1 `can_review_detail`）。

### 4.2 S 提交者

#### US-RL-S1｜只看自己的提交
**故事**：我提交后回到列表，点“我的提交”，只看到我提交的。

**验收标准**
- AC-RL-S1-1：`[我的提交]` 一次点击生效；URL 含 `submitter=me` 与 `actor_id`。
- AC-RL-S1-2：`actor_id` 从当前登录主体解析；`optional` 模式无 actor 时，`submitter=me` 仍返回 400（“我的”必须有身份）。
- AC-RL-S1-3：`submitter=me` 的 `counts` 只统计该 actor 的提交；`counts.total` 与行集一致。
- AC-RL-S1-4：提交者看不到其他提交者的行；`project_id=all` 时也只含自己的。

#### US-RL-S2｜知道是第几次提交
**故事**：被打回后我重新提交，我想知道这是第几次，以及上一次为什么被打回。

**验收标准**
- AC-RL-S2-1：`status=rejected` 行显示 `打回：<reason 前 40 字>`，hover 显示全文。
- AC-RL-S2-2：`status=needs_info` 行显示 `需补充：<reason 前 40 字>`。
- AC-RL-S2-3：`include_history=1` 时，同一任务的多行按 `submission_index` 升序；最新行置顶（在 `sort=submitted_at` 下）或按 SLA 排序（在 `sort=sla` 下）。
- AC-RL-S2-4：点击行进入评审工作台并锚定“评审结论”区块（`?focus=review`）。
- AC-RL-S2-5：`status=superseded` 行显示“已失效（任务已重新认领或关闭）”，不显示空白状态。

#### US-RL-S3｜空态与错误
- AC-RL-S3-1：**无提交** → “所选项目还没有提交记录”+ `[去任务工作台]`。
- AC-RL-S3-2：**有提交但筛选后无结果** → “没有符合筛选条件的提交”+ `[重置筛选]`。
- AC-RL-S3-3：**我的提交为空** → “你还没有提交记录”+ `[去任务工作台]`。
- AC-RL-S3-4：接口失败显示 `code` + 中文原因 + `[重试]`，保留筛选与已加载行。
- AC-RL-S3-5：`REVIEW_ACTOR_REQUIRED` 时提示“请先登录或选择主体后再看我的提交”，提供 `[选择主体]`。

### 4.3 非功能

#### US-RL-N1｜分页与排序稳定性
- AC-RL-N1-1：`sort=sla` 排序键：`(sla_breached DESC, sla_remaining_seconds ASC, submitted_at ASC, submission_id ASC)`。
- AC-RL-N1-2：`sort=submitted_at` 排序键：`(submitted_at DESC, submission_id DESC)`。
- AC-RL-N1-3：`submission_id` 必须作为最终 tie-breaker，避免同秒提交导致分页重复/丢行。
- AC-RL-N1-4：`total` 与 `counts.total` 在相同筛选下一致；`include_history` 改变时两者同步。
- AC-RL-N1-5：新提交在翻页过程中插入时，允许出现 1 行偏移；文档说明“分页为 offset 语义，极端并发下可能重复/漏 1 行”，不承诺 keyset。

#### US-RL-N2｜权限与只读
- AC-RL-N2-1：列表内不提供任何写操作；结论写入只在 Review Workspace。
- AC-RL-N2-2：`project_id=all` 返回所有 active 项目，不按成员过滤（沿用 P2/P3）；UI 顶部显示“只读视图”。
- AC-RL-N2-3：Agent 可读；操作列只显示 `[查看结论]`。
- AC-RL-N2-4：`project_id=all` 与具体 `project_id` 同时传 → 400 `REVIEW_SCOPE_INVALID`。

#### US-RL-N3｜窄屏与可访问性
- AC-RL-N3-1：<1200px 切卡片模式；`第 N/M 次` 徽标与 `[去评审]` 不截断。
- AC-RL-N3-2：`[加载更多]` 在窄屏仍完整可见；边界文案不截断。
- AC-RL-N3-3：徽标不只靠颜色；`⚠` 与“已超时”文字并存。

---

## 5. 线框

### 5.1 Team 线框（≥1200px）

```text
┌─ /sap-cloud/project/prj_x/team ──────────────────────────────────────────────────────────────┐
│ ← 项目A   团队   成员 4   负责人 1   评审者 2   执行者 1        [添加成员]                    │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 我的权限：负责人（owner, direction）  可执行：确认决定 / 记录评审 / 修改 SLA / 管理成员        │
│ 角色校验：已开启（SAP_ROLE_ENFORCEMENT=on）                                                   │
├────┬──────────────┬────────┬──────────────────────┬──────────────┬───────────────────────────┤
│    │ 主体          │ 类型   │ 角色                 │ 加入时间     │ 操作                       │
├────┼──────────────┼────────┼──────────────────────┼──────────────┼───────────────────────────┤
│ ●  │ 张三 (我)     │ 人类   │ 负责人 方向负责人    │ 2026-11-01   │ [改角色] [诊断]            │
│    │ act_ab12cd34 │        │                      │              │                           │
├────┼──────────────┼────────┼──────────────────────┼──────────────┼───────────────────────────┤
│    │ 李四          │ 人类   │ 评审者               │ 2026-11-03   │ [改角色] [诊断] [移除]     │
│    │ act_ef56gh78 │        │                      │              │                           │
├────┼──────────────┼────────┼──────────────────────┼──────────────┼───────────────────────────┤
│    │ 审查 Agent    │ Agent  │ 评审者               │ 2026-11-05   │ [改角色] [诊断] [移除]     │
│    │ act_ij90kl12 │        │ 委派：张三            │              │                           │
├────┼──────────────┼────────┼──────────────────────┼──────────────┼───────────────────────────┤
│    │ 王五          │ 人类   │ 执行者               │ 2026-11-08   │ [改角色] [诊断] [移除]     │
│    │ act_mn34op56 │        │                      │              │                           │
└────┴──────────────┴────────┴──────────────────────┴──────────────┴───────────────────────────┘
│ 角色模板： [负责人 owner+direction] [评审者 reviewer] [执行者 contributor] [观察者 observer]  │
│ 提示：移除最后一位负责人会被拦截；Agent 需要委派才能执行动作。                                │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

**添加成员抽屉**

```text
┌─ 添加成员 ─────────────────────────────────────────────┐
│ 主体  [搜索姓名或 actor_id            🔍]               │
│       张三（人类） act_ab12cd34                        │
│       李四（人类） act_ef56gh78                        │
│       审查 Agent（Agent） act_ij90kl12                 │
│ 角色模板 [负责人] [评审者] [执行者] [观察者] [发布者]   │
│ 角色     [✓] owner  [ ] direction  [✓] reviewer        │
│                                                      │
│ 原因（可选） [                             ]          │
│                                       [取消] [确认添加]│
└────────────────────────────────────────────────────────┘
```

**权限诊断展开**

```text
┌─ 李四 · 权限诊断 ──────────────────────────────────────┐
│ 有效角色：评审者（reviewer）                            │
│ 可执行：review.record                                   │
│ 被拒绝：decision.confirm  → 需要 owner/direction        │
│        trunk_item.confirm → 需要 owner/direction        │
│        artifact.publish   → 需要 publisher              │
│        project.update     → 需要 owner/direction        │
│        project.member.manage → 需要 owner/direction     │
│ 角色校验：已开启                                        │
└─────────────────────────────────────────────────────────┘
```

### 5.2 Insights 线框（≥1200px）

```text
┌─ /sap-cloud/project/prj_x/insights ──────────────────────────────────────────────────────────┐
│ ← 项目A   运营洞察   生成于 2026-12-22 09:10   时间窗 [7 天 ▾]   [刷新]                      │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ ┌─ 评审 ─────────────────────┐ ┌─ 任务 ─────────────────────┐ ┌─ Agent ───────────────────┐ │
│ │ 待评审 12   SLA 超时 3 ⚠   │ │ 待认领 5   已认领 2        │ │ 在线 2 / Agent 4          │ │
│ │ 已确认 12   已打回 2       │ │ 待评审 3   已接受 20       │ │ 活跃认领 3   卡住 1 ⚠     │ │
│ │ 需补充 1   已失效 0        │ │ 返工 1   吞吐 8（7 天）    │ │ 利用率 150%               │ │
│ │ 平均耗时 6.1h  超时率 5%   │ │                        │ │                       │ │
│ └────────────────────────────┘ └────────────────────────┘ └───────────────────────┘ │
│ ┌─ 记忆 ──────────────────────────────────────────────────────────────────────────────┐   │
│ │ 有效主干 12   缺理由 2   缺来源 3   记忆健康 5 ⚠（口径：stale + 缺理由）            │   │
│ └──────────────────────────────────────────────────────────────────────────────────────┘   │
│ 口径说明：每个数字右上角 ? 可看定义；快照指标不随时间窗变化，吞吐/平均耗时是 7 天窗口。     │
│ 部分失败：无                                                             [重试]            │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

**窄屏（<768px）**

```text
┌─ 项目A · 运营洞察 ─────────────┐
│ 生成于 09:10   [7 天 ▾] [刷新] │
│ ┌ 评审 ──────────────────────┐ │
│ │ 待评审 12   SLA 超时 3 ⚠   │ │
│ │ 平均耗时 6.1h  超时率 5%   │ │
│ └────────────────────────────┘ │
│ ┌ 任务 ──────────────────────┐ │
│ │ 待认领 5   已认领 2        │ │
│ └────────────────────────────┘ │
│ ┌ Agent ─────────────────────┐ │
│ │ 在线 2 / Agent 4           │ │
│ └────────────────────────────┘ │
│ ┌ 记忆 ──────────────────────┐ │
│ │ 有效主干 12   记忆健康 5 ⚠ │ │
│ └────────────────────────────┘ │
└────────────────────────────────┘
```

### 5.3 Review List 线框（含 submission_index / 我的提交 / 加载更多边界）

```text
┌─ /sap-cloud/reviews?project_id=all&status=awaiting&sort=sla ─────────────────────────────────┐
│ 评审工作台   待评审 12   已超时 3   共 128 条                          [复制深链]              │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 项目 [全部项目 ▾]  状态 [待评审 ▾]  提交人 [全部 ▾]  排序 [SLA 优先 ▾]  [我的提交]  [重置]    │
├────┬──────────────────┬───────────┬──────────┬──────────┬──────────┬──────────┬───────────────┤
│    │ 任务 / 需求       │ 提交人     │ 提交时间 │ 等待时长  │ SLA      │ 状态     │ 操作           │
├────┼──────────────────┼───────────┼──────────┼──────────┼──────────┼──────────┼───────────────┤
│ ⚠  │ task_ij90kl12    │ 张三(人)  │ 昨天08:30│ 25.2 小时│ 已超时   │ 待评审   │ [去评审]      │
│    │ 登录页评审        │           │         │          │ +1.2h    │          │ [复制深链]    │
│    │ 第 3/3 次 · 最新  │           │         │          │          │          │               │
├────┼──────────────────┼───────────┼──────────┼──────────┼──────────┼──────────┼───────────────┤
│    │ task_ef56gh78    │ 李四(Agent)│ 09:10   │ 3.5 小时 │ 正常     │ 待评审   │ [去评审]      │
│    │ 路由迁移          │           │         │          │ 剩 20.5h │          │ [复制深链]    │
│    │ 第 1/1 次 · 最新  │           │         │          │          │          │               │
├────┼──────────────────┼───────────┼──────────┼──────────┼──────────┼──────────┼───────────────┤
│    │ task_gh78ij90    │ 王五(人)  │ 08:02   │ 4.1 小时 │ —        │ 已打回   │ [查看结论]    │
│    │ 主干替换          │           │         │          │          │ 打回：… │ [复制深链]    │
│    │ 第 2/3 次         │           │         │          │          │          │               │
└────┴──────────────────┴───────────┴──────────┴──────────┴──────────┴──────────┴───────────────┘
│ 已加载 20 / 128 条                                                             [加载更多]     │
│ 提示：分页最多加载前 1000 条；超过请用项目/状态/提交人筛选。                                   │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

**加载更多边界文案**

```text
has_more=true,  truncated=false  → [加载更多]  +  “已加载 20 / 128 条”
has_more=false, truncated=false  → 按钮消失    +  “共 128 条”
has_more=false, truncated=true   → 按钮消失    +  “已加载前 1000 条，共 1280 条；请用筛选缩小范围”
offset>1000                      → 400        +  “没有更多了（最多 1000 条）”，不回退第 1 页
```

### 5.4 页面状态矩阵

| 页面 | 加载 | 空 | 失败 | 无权限 / 状态不允许 |
|---|---|---|---|---|
| Team | 骨架 5 行；按钮禁用 | 无成员 / 无主体 / 搜索无结果 三种文案 | 顶部错误条 + `code` + `[重试]` | 只读视图 + “只有负责人/管理员可管理成员” |
| Insights | 指标 `—` + 骨架 | 4 组分别空态；`has_data=false` 顶部提示 | 失败段 `—` + `partial_errors[]`；整页失败 + `[重试]` | 只读；`all` 模式无权限显示原因 |
| Review List | 骨架 8 行 | 四种空态 | 顶部错误条 + `[重试]`，保留筛选 | 只读视图；提交者无评审入口 |

---

## 6. API 契约评审

### 6.0 总体问题清单

| 编号 | 端点 / 对象 | 问题 | 影响 | 优先级 |
|---|---|---|---|---|
| T1 | `GET /projects/:id/members` | 只回 `project_id/actor_id/roles/added_at`，不 join `actors` | 无法渲染主体名/类型/状态 | **P0** |
| T2 | `POST/DELETE /projects/:id/members` | 走 `requireAdmin`（系统管理员），项目 owner 不能管理 | 与 brief “团队页”冲突 | **P0** |
| T3 | `POST /projects/:id/members` | `addMember` 抛裸 `Error`（项目/actor/roles） | 500 而不是 404/400 | **P0** |
| T4 | 成员事件 | `actor` 取 `body.created_by` / `patch.actor` | 事件操作者可伪造 | **P0** |
| T5 | 成员删除 | 无“最后一位 owner”保护 | 项目可能无人管理 | **P0** |
| T6 | 成员列表 | 无 `permissions` / `effective_actions` / `role_enforcement` | 权限诊断无法实现 | **P0** |
| T7 | 成员列表 | 无分页/上限 | 大团队响应膨胀 | P2 |
| T8 | 成员添加 | 接受 inactive actor / 任意 type | 停用账号可被加回 | P1 |
| T9 | 成员角色变更 | 仍写 `member.added`，无 `member.updated` | 角色变更不可追溯 | P1 |
| T10 | 成员列表 | 项目不存在返回 `[]` 而不是 404 | 前端误判“空项目” | **P0** |
| T11 | 成员列表 | 无 actor 校验；`optional` 模式匿名可读 | 成员信息泄漏 | P1 |
| T12 | 角色模板 | brief §7 要求模板，但无契约 | 前端各自实现 | P1 |
| I1 | `GET /insights` | 端点不存在 | 页面无数据 | **P0** |
| I2 | `project_id=all` | 无 `projects[]` 分组；跨项目无法解释 | 30 秒看不懂 | **P0** |
| I3 | `agents.actors` | 未定义“全部 actor”还是“agent 类型” | 利用率分母错 | **P0** |
| I4 | `agents.utilization` | brief 要求“Agent 利用率”，响应无该字段 | 无法展示 | **P0** |
| I5 | `memory.memory_health` | 与 `today.mjs` 口径冲突 | 今日页与洞察页数字不一致 | **P0** |
| I6 | `reviews.avg_latency_hours` | 未定义是否含 `needs_info`/`superseded` | 平均耗时不稳定 | **P0** |
| I7 | `reviews.sla_breach_rate` | 分母 0 时返回 0 还是 null 未定义 | 空项目显示“0% 健康” | **P0** |
| I8 | `tasks.throughput_7d` | `tasks` 无 `accepted_at`，时间源未定义 | 无法实现 | **P0** |
| I9 | 时间窗 | 无 `window`/`window_start`/`window_end` | 无法切换本周/本月 | **P0** |
| I10 | 空值 | brief 说“0/null”，未说明哪些字段 | 前端无法区分“无数据”和“0” | **P0** |
| I11 | 错误码 | 无 `INSIGHTS_*` | 前端无法分类处理 | **P0** |
| I12 | 权限 | 未定义谁能读 `all` | 越权读全局数据 | **P0** |
| I13 | `reviews.awaiting` | 未定义“最新提交”还是“全部提交” | 与 Review List 不一致 | **P0** |
| I14 | `tasks.open` | 是否含 `draft` 未定义 | 任务数与看板不一致 | **P0** |
| I15 | `agents.stuck` | 与 P3 `stuck` 的 `review_overdue` 重叠 | Agent 卡住数虚高 | P1 |
| I16 | 快照一致性 | 多段查询可能跨写事务 | 数字互相矛盾 | P1 |
| I17 | 性能 | `all` 模式无分页/上限 | 项目多时响应膨胀 | P1 |
| R1 | `submission_index` | 未实现 | 徽标无法显示 | **P0** |
| R2 | `submission_count` | 未实现 | 无法显示“第 N/M 次” | **P0** |
| R3 | `is_latest` | 未实现 | 无法标记最新 | P1 |
| R4 | `submitter=me` | 未实现；路由不透传 `actor_id` | “我的提交”失效 | **P0** |
| R5 | `actor_id` 语义 | 未定义是 viewer 还是 submitter | 前端各自猜 | **P0** |
| R6 | `REVIEW_ACTOR_REQUIRED` | 未实现 | 缺身份时行为不明 | **P0** |
| R7 | `ACTOR_NOT_FOUND` / `ACTOR_INACTIVE` | 未定义 | `submitter=me` 指向坏 actor 时 500 | **P0** |
| R8 | `submitter=me` + 显式 `submitter` | 未定义冲突 | 参数语义不清 | P1 |
| R9 | 分页边界 | `offset=1000` 与 `total>1000` 的 UI 文案未定义 | 用户以为还有数据 | P1 |
| R10 | 排序稳定性 | 无 `submission_id` tie-breaker 的明确契约 | 同秒提交分页重复 | P1 |
| R11 | `counts` + `submitter=me` | 未定义 counts 是否随 submitter 过滤 | 数字与行集不一致 | P1 |
| D1 | `CENTER_HOST` | 默认 `127.0.0.1`，容器外不可达 | 端口映射无效 | **P0** |
| D2 | `CENTER_DB` | 默认相对 `center/data/center.db`，卷挂载后路径不一致 | 数据写进镜像层，`down` 后丢失 | **P0** |
| D3 | `SAP_CONFIG_PATH` | 未固定到卷上 | 配置丢失 | **P0** |
| D4 | `SAP_WEB_DIST` | 未固定 `/app/web/dist` | 面板 404 / “尚未构建” | **P0** |
| D5 | healthcheck | 未定义 | 容器状态不可观测 | **P0** |
| D6 | 备份 | 运行中 `cp` SQLite 可能不一致 | 备份不可恢复 | **P0** |
| D7 | 升级/回滚 | 无 tag、无回滚步骤 | 升级失败无法恢复 | **P0** |
| D8 | MPAC | 容器内 loopback 不是宿主机 | MPAC 永远不可用 | **P0** |
| D9 | 认证默认 | 容器暴露 0.0.0.0 但默认 `optional` | 未授权写操作 | **P0** |
| D10 | 非 root | 未定义 | 容器权限风险 | P1 |
| D11 | `.dockerignore` | 未排除本地 `web/dist` | 可能打包过期构建 | P1 |
| D12 | 时区 | 未定义 `TZ` | 日志/时间显示不一致 | P2 |

### 6.1 Team API

**现状（代码事实）**

```text
GET  /sap-cloud/api/projects/:id/members
     → listMembers(db, id)：SELECT * FROM project_members WHERE project_id = ?
     → 返回 [{ project_id, actor_id, roles, added_at }]
     → 项目不存在返回 []（不 404）
     → 无 actor 校验

POST /sap-cloud/api/projects/:id/members
     → requireAdmin(db, req)：系统管理员人类
     → addMember(db, id, body)：assertProjectExists（裸 Error）
     → roles 非空数组 + PROJECT_ROLES 校验（裸 Error）
     → INSERT ... ON CONFLICT DO UPDATE
     → 事件 member.added，actor = body.created_by ?? actorId

DELETE /sap-cloud/api/projects/:id/members/:actorId
     → requireAdmin(db, req)
     → removeMember(db, id, actorId, body)
     → 404 PROJECT_NOT_FOUND / 404 MEMBER_NOT_FOUND
     → 事件 project_member.removed，actor = body.actor ?? actorId
```

**建议契约**

```http
GET /sap-cloud/api/projects/:id/members
Authorization: Bearer <token>

200 OK
{
  "project_id": "prj_x",
  "project_name": "项目A",
  "members": [
    {
      "actor_id": "act_x",
      "display_name": "张三",
      "type": "human",
      "status": "active",
      "is_admin": false,
      "roles": ["owner", "direction"],
      "role_labels": ["负责人", "方向负责人"],
      "added_at": "2026-11-01T02:00:00.000Z",
      "is_self": true,
      "can_manage": true
    }
  ],
  "total": 4,
  "role_templates": [
    { "key": "owner", "label": "负责人", "roles": ["owner", "direction"] },
    { "key": "reviewer", "label": "评审者", "roles": ["reviewer"] },
    { "key": "contributor", "label": "执行者", "roles": ["contributor"] },
    { "key": "observer", "label": "观察者", "roles": ["observer"] },
    { "key": "publisher", "label": "发布者", "roles": ["publisher"] }
  ],
  "permissions": {
    "role_enforcement": "on",
    "effective_actions": ["decision.confirm", "review.record", "project.update", "project.member.manage"],
    "blocked_actions": [
      { "action": "artifact.publish", "reason": "需要 publisher 角色" }
    ],
    "can_manage_members": true
  }
}
```

```http
POST /sap-cloud/api/projects/:id/members
Authorization: Bearer <token>
Content-Type: application/json

{ "actor_id": "act_x", "roles": ["reviewer"], "reason": "新同学加入" }

201 Created（新建）
200 OK（角色变更：created=false, changed=true）
200 OK（角色未变：created=false, changed=false, unchanged=true）
{
  "member": { ... },
  "created": true,
  "changed": true,
  "unchanged": false,
  "event_id": "evt_x"
}
```

```http
DELETE /sap-cloud/api/projects/:id/members/:actorId
Authorization: Bearer <token>

200 OK
{ "removed": true, "project_id": "prj_x", "actor_id": "act_x", "removed_at": "ISO", "event_id": "evt_x" }
```

**字段缺口**

| 编号 | 字段 / 规则 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F1 | `members[]` | 未定义 | 必返 `actor_id/display_name/type/status/roles/role_labels/added_at/is_self/can_manage` | **P0** |
| F2 | `total` | 未定义 | 必返；与 `members.length` 一致 | P1 |
| F3 | `role_templates` | brief §7 要求 | 必返 5 个模板；UI 快捷，不落库 | P1 |
| F4 | `permissions` | 未定义 | 必返 `role_enforcement/effective_actions/blocked_actions/can_manage_members` | **P0** |
| F5 | `is_self` | 未定义 | 必返；用于高亮“我” | P1 |
| F6 | `can_manage` | 未定义 | 必返；控制按钮渲染 | P1 |
| F7 | `role_labels` | 未定义 | 必返；避免前端硬编码中文 | P1 |
| F8 | `added_at` | 有 | 保留；角色变更不更新该字段 | — |
| F9 | `updated_at` | 无 | 角色变更时增加；用于“最近变更” | P2 |
| F10 | 分页 | 无 | `limit` 默认 50、最大 200；`offset` 上限 1000；响应 `has_more` | P2 |
| F11 | 排序 | 无 | `(roles 含 owner DESC, added_at ASC, actor_id ASC)` | P2 |
| F12 | 项目不存在 | 返回 `[]` | 404 `PROJECT_NOT_FOUND` | **P0** |
| F13 | 项目归档 | 未定义 | 归档项目只读；写操作 409 `PROJECT_ARCHIVED` | P1 |
| F14 | `actor_id` 校验 | 裸 Error | 404 `ACTOR_NOT_FOUND` | **P0** |
| F15 | `roles` 校验 | 裸 Error | 400 `MEMBER_ROLES_INVALID`；空数组、未知角色、非数组都拒绝 | **P0** |
| F16 | inactive actor | 接受 | 409 `ACTOR_INACTIVE` | P1 |
| F17 | 重复添加 | upsert | 200 + `unchanged=true`；不写事件 | P1 |
| F18 | 最后一位 owner | 无 | 409 `LAST_OWNER_REQUIRED` | **P0** |
| F19 | 移除自己 | 无 | 允许（非最后 owner）；409 `SELF_REMOVAL_FORBIDDEN` 仅当最后 owner | P1 |
| F20 | 移除不存在成员 | 404 | 保持 404 `MEMBER_NOT_FOUND`；UI 当作已移除 | P2 |
| F21 | 事件 actor | body | 取 `assertCan` 的 actor；`optional` 写 `legacy` | **P0** |
| F22 | 事件类型 | `member.added` / `project_member.removed` | 统一为 `project_member.added/updated/removed` | P1 |
| F23 | 事件 reason | 角色数组 / 固定文案 | 含旧→新；移除含“移除项目成员” | P1 |
| F24 | 幂等 | 无 | 重复 DELETE 404；UI 幂等处理 | P2 |

### 6.2 Insights API

**建议契约**

```http
GET /sap-cloud/api/insights?project_id=prj_x&window=7d
Authorization: Bearer <token>

200 OK
{
  "generated_at": "2026-12-22T01:10:00.000Z",
  "scope": "project",
  "project_id": "prj_x",
  "project_name": "项目A",
  "window": { "key": "7d", "start": "2026-12-15T01:10:00.000Z", "end": "2026-12-22T01:10:00.000Z", "days": 7 },
  "window_applies_to": ["tasks.throughput", "reviews.avg_latency_hours"],
  "reviews": {
    "awaiting": 12, "confirmed": 12, "rejected": 2, "needs_info": 1, "superseded": 0,
    "sla_breached": 3, "avg_latency_hours": 6.1, "sla_breach_rate": 0.05
  },
  "tasks": {
    "open": 5, "claimed": 2, "submitted": 3, "accepted": 20, "rework": 1,
    "throughput": 8, "throughput_window_days": 7
  },
  "agents": {
    "actors": 4, "online": 2, "active_claims": 3, "stuck": 1, "utilization_rate": 1.5
  },
  "memory": {
    "active_trunk": 12, "missing_rationale": 2, "missing_sources": 3,
    "memory_health": 5, "memory_issues_total": 8
  },
  "projects": [
    { "project_id": "prj_x", "name": "项目A", "reviews": { ... }, "tasks": { ... }, "agents": { ... }, "memory": { ... } }
  ],
  "has_data": true,
  "partial_errors": [],
  "metric_definitions": { "reviews.awaiting": "...", "...": "..." }
}
```

**字段缺口**

| 编号 | 字段 / 规则 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F1 | 端点 | 未实现 | `GET /sap-cloud/api/insights` | **P0** |
| F2 | `window` | 无 | `7d` / `30d` / `90d` / `all`，默认 `7d` | **P0** |
| F3 | `window.start/end/days` | 无 | 必返；`all` 时 `start=null/days=null` | **P0** |
| F4 | `window_applies_to` | 无 | 必返；明确哪些指标是窗口指标 | P1 |
| F5 | `projects[]` | 无 | `all` 模式必返；单项目可返 1 条或省略 | **P0** |
| F6 | `project_name` | 无 | 必返；跨项目必需 | P1 |
| F7 | `has_data` | 无 | 必返；空态判断 | **P0** |
| F8 | `partial_errors[]` | 无 | 必返；段级失败 | P1 |
| F9 | `metric_definitions` | 无 | 必返；口径说明 | P1 |
| F10 | `agents.utilization_rate` | 无 | 必返；`active_claims/online`，online=0 为 null | **P0** |
| F11 | `memory.memory_issues_total` | 无 | 必返；兼容 brief 的“2+3=5”语义 | P1 |
| F12 | `tasks.throughput` | `throughput_7d` | 改名 `throughput` + `throughput_window_days`；保留 `throughput_7d` 别名 | **P0** |
| F13 | `reviews.sla_breach_rate` | 0.05 | 0–1 比例；展示 ×100；分母 0 为 null | **P0** |
| F14 | `reviews.avg_latency_hours` | 6.1 | 1 位小数；无数据 null | **P0** |
| F15 | `reviews.superseded` | 0 | 保留；明确不计入 `sla_breach_rate` 分母 | P1 |
| F16 | `agents.stuck` | 1 | 只算 `lease_expiring/heartbeat_stale`；不含 `review_overdue` | P1 |
| F17 | `agents.online` | 2 | 明确 `presence=online`（15 分钟） | P1 |
| F18 | `memory.memory_health` | 5 | 沿用 `today.mjs`：`stale + missing_rationale`；`memory_issues_total` 再加 `missing_sources` | **P0** |
| F19 | 快照 vs 窗口 | 未定义 | 快照指标不随窗口变；窗口指标随窗口变 | **P0** |
| F20 | 事务快照 | 无 | 单请求内同一 `generated_at`；多段查询尽量同一只读事务 | P1 |
| F21 | 分页 | 无 | `all` 模式 `projects` 上限 8，超出 `projects_truncated:true` + `projects_total` | P1 |
| F22 | 缓存 | 无 | 可选 5s 内存缓存；`generated_at` 必须反映缓存时间 | P2 |
| F23 | 时区 | 无 | ISO UTC；页面本地显示 | P2 |
| F24 | 精度 | 无 | 比例 0–1，最多 4 位小数；小时 1 位小数 | P1 |

### 6.3 Review List

**现状（代码事实）**

```text
GET /sap-cloud/api/reviews?project_id=&status=&submitter=&sort=&include_history=&limit=&offset=
→ buildReviewList(db, query)
→ toItem(row) 返回 submission_id/task_id/project_id/.../sla_source/href
→ 无 submission_index / submission_count / is_latest
→ 无 actor_id 解析；submitter=me 会被当作字面量
→ limit 默认 20、最大 50；offset 上限 1000
→ has_more 已返回；无 truncated
```

**建议契约**

```http
GET /sap-cloud/api/reviews?project_id=all&status=awaiting&sort=sla&submitter=me&actor_id=act_x&include_history=1&limit=20&offset=0

200 OK
{
  "total": 128,
  "limit": 20,
  "offset": 0,
  "has_more": true,
  "truncated": false,
  "counts": { "awaiting": 12, "confirmed": 12, "rejected": 2, "needs_info": 1, "superseded": 0, "sla_breached": 3, "total": 128 },
  "sla": { "hours": null, "source": "per_project" },
  "items": [
    {
      "submission_id": "sub_x",
      "task_id": "task_x",
      "project_id": "prj_x",
      "project_name": "项目A",
      "task_purpose": "登录页评审",
      "submitter": "act_x",
      "submitter_name": "张三",
      "submitter_type": "human",
      "submitted_at": "2026-12-21T00:30:00.000Z",
      "status": "awaiting",
      "submission_index": 3,
      "submission_count": 3,
      "is_latest": true,
      "sla_hours": 24,
      "sla_source": "project",
      "sla_breached": true,
      "href": "/sap-cloud/project/prj_x/review/sub_x"
    }
  ]
}
```

**字段缺口**

| 编号 | 字段 / 规则 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| F1 | `submission_index` | 一句定义 | 必返；按任务 `(submitted_at ASC, submission_id ASC)` 从 1 起 | **P0** |
| F2 | `submission_count` | 无 | 必返；该任务总提交数 | **P0** |
| F3 | `is_latest` | 无 | 必返；`submission_index === submission_count` | P1 |
| F4 | `submitter=me` | 一句定义 | 服务端解析为 `actor_id`；缺 actor 400 | **P0** |
| F5 | `actor_id` 语义 | 未定义 | 明确为**当前 viewer**；`submitter` 是目标提交者 | **P0** |
| F6 | `REVIEW_ACTOR_REQUIRED` | 未实现 | 400；`submitter=me` 且无 actor | **P0** |
| F7 | `ACTOR_NOT_FOUND` | 未定义 | 404；`actor_id` 不存在 | **P0** |
| F8 | `ACTOR_INACTIVE` | 未定义 | 403；actor 非 active | **P0** |
| F9 | `REVIEW_SUBMITTER_CONFLICT` | 未定义 | 400；`submitter=me` 与显式 `submitter` 同传 | P1 |
| F10 | `truncated` | 无 | 必返；`total > 1000` | P1 |
| F11 | `has_more` 边界 | 有 | `offset + items.length < total` | P1 |
| F12 | `offset=1000` | 上限 | 允许；返回空/`has_more=false`，不报错 | P1 |
| F13 | `offset=1001` | 400 | 保持 400 `REVIEW_OFFSET_OUT_OF_RANGE` | P1 |
| F14 | 排序 tie-breaker | 有 `submission_id` | 明确写进契约；`submitted_at` 用 DESC，`sla` 用 ASC | P1 |
| F15 | `counts` + `submitter` | 已实现 | 保持；`counts` 随 submitter 过滤，不受 status 影响 | P1 |
| F16 | `include_history` + index | 已实现 | 所有行都返回 index；非最新行 `is_latest=false` | **P0** |
| F17 | `submission_index` 排序 | 未定义 | 不改变主排序；仅作展示 | P1 |
| F18 | 深链 | 有 | 增加 `actor_id` 到 query 白名单；不把 token 写 URL | P1 |
| F19 | 空态 | 有 | 增加“我的提交为空” | P1 |
| F20 | 错误码 | 有 5 个 | 增加 `REVIEW_ACTOR_REQUIRED/ACTOR_NOT_FOUND/ACTOR_INACTIVE/REVIEW_SUBMITTER_CONFLICT` | **P0** |

### 6.4 Docker 部署契约

| 编号 | 项 | 现状（brief） | 建议 | 优先级 |
|---|---|---|---|---|
| D1 | 基础镜像 | Node 26 | `node:26-bookworm-slim`；固定 digest 更佳 | P1 |
| D2 | 构建阶段 | “安装 web 依赖并构建” | 多阶段：`web-build` 跑 `npm --prefix web ci && npm --prefix web run build`；运行阶段只复制 `web/dist` | **P0** |
| D3 | `CENTER_HOST` | 未提 | `0.0.0.0`（容器内）；默认 `127.0.0.1` 会导致端口映射无效 | **P0** |
| D4 | `CENTER_PORT` | 8787 | `8787` | — |
| D5 | `CENTER_DB` | `center/data` 卷 | `/data/center.db`；命名卷 `sap-data:/data` | **P0** |
| D6 | `SAP_CONFIG_PATH` | 未提 | `/data/config.json`（卷上） | **P0** |
| D7 | `SAP_WEB_DIST` | 未提 | `/app/web/dist` | **P0** |
| D8 | `SAP_AUTH_MODE` | 未提 | 生产默认 `required`；开发 `optional` | **P0** |
| D9 | `SAP_ROLE_ENFORCEMENT` | 未提 | 生产默认 `on`；开发 `off` | P1 |
| D10 | `TZ` | 未提 | `Asia/Shanghai`（可覆盖） | P2 |
| D11 | healthcheck | 有 | `GET /sap-cloud/api/healthz`；30s/5s/3 次/10s 启动期 | **P0** |
| D12 | 非 root | 未提 | `USER node`；`/data` 属主 1000:1000 | P1 |
| D13 | `.dockerignore` | 排除 node_modules/.git/.tmp/center/data | 再加 `web/dist`、`docs`、`*/test`、`.env` | P1 |
| D14 | 卷 | `center/data` | 命名卷 `sap-data`；宿主机路径可另选 | P1 |
| D15 | 备份 | 未提 | 逻辑备份 + 停容器文件备份；文档给命令 | **P0** |
| D16 | 升级 | 未提 | 镜像 tag；先备份；迁移自动；回滚 tag | **P0** |
| D17 | 回滚 | 未提 | `SAP_IMAGE_TAG=<prev>`；必要时恢复备份 | **P0** |
| D18 | MPAC | 未提 | 文档明确容器内 loopback 限制；默认不可用 | **P0** |
| D19 | 端口暴露 | 8787 | 仅绑定需要的主机；生产建议反代 + TLS | P1 |
| D20 | 资源限制 | 未提 | 可选 `mem_limit`/`cpus` | P2 |

### 6.5 错误码

| 编号 | 错误码 | 状态码 | 触发条件 | 优先级 |
|---|---|---|---|---|
| E1 | `PROJECT_NOT_FOUND` | 404 | 项目不存在（Team/Insights/Review） | 已有 |
| E2 | `PROJECT_ARCHIVED` | 409 | 归档项目上的写操作 | **P0** |
| E3 | `MEMBER_NOT_FOUND` | 404 | 移除不存在的成员 | 已有 |
| E4 | `MEMBER_ACTOR_REQUIRED` | 400 | 添加成员缺 `actor_id` | **P0** |
| E5 | `MEMBER_ROLES_INVALID` | 400 | `roles` 非数组/空/含未知角色 | **P0** |
| E6 | `ACTOR_NOT_FOUND` | 404 | 添加成员指向不存在的主体 | **P0** |
| E7 | `ACTOR_INACTIVE` | 409 | 添加停用主体 | P1 |
| E8 | `LAST_OWNER_REQUIRED` | 409 | 移除项目最后一位 owner | **P0** |
| E9 | `SELF_REMOVAL_FORBIDDEN` | 409 | 移除自己且是最后 owner（与 E8 二选一） | P1 |
| E10 | `ADMIN_REQUIRED` | 403 | 非系统管理员且非项目 owner/direction | **P0** |
| E11 | `PROJECT_ROLE_REQUIRED` | 403 | 项目角色不足 | 已有 |
| E12 | `HUMAN_ACTION_REQUIRED` | 403 | Agent/服务账号调用写操作 | 已有 |
| E13 | `PROJECT_MEMBERSHIP_REQUIRED` | 403 | 被移除后访问受限页面（若收紧） | P1 |
| E14 | `INSIGHTS_SCOPE_INVALID` | 400 | `project_id` 既非 `all` 也非 `prj_` 前缀 | **P0** |
| E15 | `INSIGHTS_WINDOW_INVALID` | 400 | `window` 不在 `7d/30d/90d/all` | **P0** |
| E16 | `INSIGHTS_ACTOR_REQUIRED` | 400 | `required` 模式缺 actor | **P0** |
| E17 | `PROJECT_SCOPE_FORBIDDEN` | 403 | 普通成员读 `project_id=all` | **P0** |
| E18 | `REVIEW_ACTOR_REQUIRED` | 400 | `submitter=me` 且无 `actor_id` | **P0** |
| E19 | `REVIEW_SUBMITTER_CONFLICT` | 400 | `submitter=me` 与显式 `submitter` 同传 | P1 |
| E20 | `REVIEW_OFFSET_OUT_OF_RANGE` | 400 | `offset > 1000` | 已有 |
| E21 | `REVIEW_LIMIT_INVALID` | 400 | `limit` 非 1–50 | 已有 |
| E22 | `REVIEW_STATUS_INVALID` | 400 | `status` 不在 5 值 | 已有 |
| E23 | `REVIEW_SORT_INVALID` | 400 | `sort` 不在枚举 | 已有 |
| E24 | `REVIEW_SCOPE_INVALID` | 400 | `all` 与具体 project 混传 | 已有 |
| E25 | `AUTH_REQUIRED` | 401 | `required` 模式无 token | 已有 |
| E26 | `AUTH_INVALID` | 401 | token 无效/撤销/过期 | 已有 |

### 6.6 权限

| 编号 | 动作 | 允许 | 拒绝 | 优先级 |
|---|---|---|---|---|
| P1 | 读成员列表 | 任意已认证 actor；`optional` 模式 legacy | 无 token 且 `required` | P1 |
| P2 | 添加/改角色 | 系统管理员；项目 `owner`/`direction` | Agent、服务账号、普通成员 | **P0** |
| P3 | 移除成员 | 同 P2；最后 owner 拦截 | 同上 | **P0** |
| P4 | 读权限诊断 | 项目成员；管理员 | 非项目成员（若收紧） | P1 |
| P5 | 读单项目洞察 | 任意已认证 actor | 无 token 且 `required` | P1 |
| P6 | 读 `all` 洞察 | 系统管理员或 `observability.read` | 普通成员、Agent | **P0** |
| P7 | 读评审列表 | 任意已认证 actor；不按成员过滤 | 无 token 且 `required` | P1 |
| P8 | 写评审结论 | 项目 `reviewer`/`owner`；`HUMAN_ONLY` | Agent、提交者本人（自审规则另定） | **P0** |
| P9 | 读 Docker 健康检查 | 匿名（仅 `{"ok":true}`） | — | — |
| P10 | 写成员事件 | 认证主体；`optional` 写 `legacy` | 请求体伪造 | **P0** |

### 6.7 分页与上限

| 编号 | 端点 | 现状 | 建议 | 优先级 |
|---|---|---|---|---|
| G1 | `GET /reviews` | `limit` 20/50；`offset` 1000 | 保持；增加 `truncated` | P1 |
| G2 | `GET /reviews` | `has_more` 已返回 | 明确 `offset + items.length < total` | P1 |
| G3 | `GET /reviews` | `offset=1000` 允许 | 保持；`offset=1001` 400 | P1 |
| G4 | `GET /projects/:id/members` | 无分页 | `limit` 50/200；`offset` 1000；`has_more` | P2 |
| G5 | `GET /insights` | 无分页 | `all` 模式 `projects` 上限 8；`projects_truncated` | P1 |
| G6 | `GET /agents/overview` | P3 已定义 | 保持；洞察复用其 `stuck` 口径 | — |

### 6.8 指标口径冲突（必须拍板）

| 编号 | 指标 | brief 写法 | 现有代码 | 冲突 | 建议 | 优先级 |
|---|---|---|---|---|---|---|
| M1 | `memory.memory_health` | 示例 5 = 缺理由 2 + 缺来源 3 | `today.mjs:333-350` = `stale_decisions + missing_rationale` | 同一名字两个口径 | 沿用现有；新增 `memory_issues_total = memory_health + missing_sources` | **P0** |
| M2 | `reviews.sla_breach_rate` | 分母 awaiting + 已评审 | 无 | 是否含 `needs_info`/`superseded` 未定义 | 分母 = `awaiting + confirmed + rejected + needs_info`；不含 `superseded` | **P0** |
| M3 | `reviews.avg_latency_hours` | 只统计已评审提交 | 无 | `needs_info` 算不算“已评审” | 算；`superseded` 不算 | **P0** |
| M4 | `tasks.throughput_7d` | 最近 7 天 accepted 任务 | `tasks` 无 `accepted_at` | 无时间源 | 用 `reviews.reviewed_at` + `conclusion='confirm'`，按 `task_id` 去重 | **P0** |
| M5 | `agents.actors` | 4 | 无 | 全部 actor 还是 agent 类型 | 只算 `type='agent' AND status='active'` | **P0** |
| M6 | `agents.stuck` | 1 | P3 `stuckTasks` 含 `review_overdue` | 与 Agent 卡住口径重叠 | 只算 `lease_expiring/heartbeat_stale` | P1 |
| M7 | `reviews.awaiting` | 3 | Review List 最新提交口径 | 全部提交还是最新提交 | 最新提交（与 Review List 默认一致） | **P0** |
| M8 | `tasks.open` | 5 | 任务状态含 `draft` | 是否含 `draft` | 不含 `draft`；`open` 只算 `status='open'` | **P0** |
| M9 | 快照 vs 窗口 | 未定义 | 无 | 超时率是否随窗口变 | 快照；吞吐/平均耗时随窗口 | **P0** |
| M10 | 空值 | 0/null | 无 | 哪些字段 null | 计数 0；比率/均值 null | **P0** |

---

## 7. 可用性检查清单

| 目标 | 检查项 | 判定方法 | 不通过处理 |
|---|---|---|---|
| **团队管理 1 分钟完成** | 进入项目 → 团队 → 添加成员 → 选角色 → 确认 ≤ 60s | 计时 | 合并步骤 / 预填模板 |
| **团队管理 1 分钟完成** | 添加只发 1 个请求，body 只有 `actor_id/roles/reason` | 抓包 | 拆请求 |
| **团队管理 1 分钟完成** | 成功后列表立即更新，无需刷新 | 实测 | 补响应/刷新 |
| **团队管理 1 分钟完成** | 移除有二次确认，最后 owner 被拦截 | 构造数据 | 补后端 409 |
| **团队管理 1 分钟完成** | 角色模板一次点击填满 | 实测 | 补模板 |
| **团队管理 1 分钟完成** | 权限诊断 ≤ 10s 看到有效动作与缺口原因 | 计时 | 补 `permissions` |
| **团队管理 1 分钟完成** | `role_enforcement=off` 有黄色提示 | 构造配置 | 补提示 |
| **洞察 30 秒看懂** | 1366×768 首屏可见 4 组标题 + 每组 ≥2 个数字 | 截图 | 调布局 |
| **洞察 30 秒看懂** | 每个数字有口径 tooltip | hover 检查 | 补 `metric_definitions` |
| **洞察 30 秒看懂** | 时间窗切换 ≤ 1 次请求，URL 同步 | 抓包 | 补 `window` |
| **洞察 30 秒看懂** | 快照指标不随窗口变，页面有说明 | 数据核对 | 补口径 |
| **洞察 30 秒看懂** | 空项目不显示“0% 健康” | 构造空项目 | 比率 null |
| **洞察 30 秒看懂** | 部分失败显示 `—`，不显示 0 | 构造失败 | 补 `partial_errors` |
| **洞察 30 秒看懂** | 指标卡可下钻，深链刷新可用 | 逐卡点击 | 补 href |
| **洞察 30 秒看懂** | 所有数字同一 `generated_at` | 数据核对 | 补快照 |
| **部署 10 分钟跑通** | 冷缓存 `docker compose up -d --build` ≤ 10 分钟 | 计时 | 优化构建阶段 |
| **部署 10 分钟跑通** | `docker compose ps` healthy | 实测 | 补 healthcheck |
| **部署 10 分钟跑通** | `healthz` 200；`/setup` 可打开 | curl/浏览器 | 补 `SAP_WEB_DIST` |
| **部署 10 分钟跑通** | 首次初始化可创建负责人 | 实测 | 补文档 |
| **部署 10 分钟跑通** | `docker compose down` 后数据仍在 | 实测 | 补卷 |
| **部署 10 分钟跑通** | 备份命令 ≤ 1 分钟，恢复后可打开 | 计时/实测 | 补命令 |
| **部署 10 分钟跑通** | 升级 ≤ 3 分钟（镜像已拉取），回滚可用 | 计时/实测 | 补 tag |
| **部署 10 分钟跑通** | FAQ 覆盖端口/权限/404/locked/401/时区/MPAC | 文档走查 | 补 FAQ |
| **评审列表 10 秒找到待办** | 默认 `awaiting` + `sla`，第一条即最该看 | 实测 | 改默认 |
| **评审列表 10 秒找到待办** | `第 N/M 次` 徽标首屏可见 | 截图 | 补字段 |
| **评审列表 10 秒找到待办** | `[我的提交]` 一次点击生效 | 实测 | 补 `actor_id` |
| **评审列表 10 秒找到待办** | 加载更多边界文案正确 | 构造 1000+ 条 | 补 `truncated` |
| **评审列表 10 秒找到待办** | 1366×768 首屏 ≥ 8 行 | 截图 | 调行高 |
| **评审列表 10 秒找到待办** | 深链刷新/分享后筛选一致 | 逐项刷新 | 补 query |
| **评审列表 10 秒找到待办** | 四种空态文案不同 | 构造数据 | 补文案 |
| **评审列表 10 秒找到待办** | 错误显示 `code` + 中文原因 + `[重试]` | 构造失败 | 补错误处理 |
| **窄屏** | 1024/1280/1366/1920 四档可用 | 浏览器缩放 | 调布局 |
| **窄屏** | Team 成员表切卡片，操作不截断 | 实测 | 改布局 |
| **窄屏** | Insights 指标 2×2，标签可切换 | 实测 | 改布局 |
| **窄屏** | Review List <1200px 切卡片 | 实测 | 改布局 |
| **键盘** | `/` 聚焦筛选；`Esc` 关闭确认 | 实测 | 补快捷键 |
| **文案** | 中文、动词开头、无“操作成功”空话 | 文案走查 | 改为“已添加 张三（评审者）” |
| **可访问性** | 超时/在线/卡住不只靠颜色 | 灰度截图 | 加文字/图标 |
| **可访问性** | 图标按钮有 `aria-label` | 读屏检查 | 补标签 |

---

## 8. 开放问题（按优先级）

| ID | 优先级 | 问题 | 影响 | 选项 | 推荐 | 决策人 |
|---|---|---|---|---|---|---|
| PQ1 | **P0** | 团队写权限是“系统管理员”还是“项目 owner/direction”？ | 项目 owner 能否管理自己的团队 | A 系统管理员 + 项目 owner/direction；B 仅系统管理员（brief 字面）；C 任意人类 | **A**（否则团队页对项目负责人不可用） | 负责人 |
| PQ2 | **P0** | 成员列表是否按项目成员过滤？ | 可见范围 | A 不按成员过滤（与 P2/P3 只读一致）；B 只允许项目成员读 | **A**（与现有评审/今日页一致） | 负责人 |
| PQ3 | **P0** | 是否禁止移除最后一位 owner？ | 项目可能无人管理 | A 禁止，409；B 允许但警告；C 自动把 direction 提升为 owner | **A** | 负责人 |
| PQ4 | **P0** | 是否允许移除自己？ | 自锁风险 | A 禁止；B 允许（非最后 owner）；C 仅系统管理员 | **B** | 负责人 |
| PQ5 | **P0** | `memory.memory_health` 口径？ | 今日页与洞察页数值 | A 沿用 `today.mjs`（stale + 缺理由）；B brief 示例（缺理由 + 缺来源）；C 三者之和 | **A + `memory_issues_total`** | 负责人 |
| PQ6 | **P0** | `sla_breach_rate` 分母？ | 超时率数字 | A `awaiting + confirmed + rejected + needs_info`；B 含 `superseded`；C 只算 `awaiting` | **A** | 负责人 |
| PQ7 | **P0** | `throughput` 时间源？ | 任务吞吐 | A `reviews.reviewed_at` + `confirm`；B `events.review.confirmed`；C 任务状态（无时间戳） | **A** | 负责人 |
| PQ8 | **P0** | 是否增加 `window` 参数？ | 时间窗能力 | A `7d/30d/90d/all`，默认 7d；B 固定 7d | **A** | 负责人 |
| PQ9 | **P0** | `agents.actors` 是否只算 agent 类型？ | 利用率分母 | A 只算 agent；B 全部 actor | **A** | 负责人 |
| PQ10 | **P0** | `project_id=all` 洞察是否要求管理员？ | 越权读 | A 管理员或 `observability.read`；B 任意 actor；C 项目成员 | **A** | 负责人 |
| PQ11 | **P0** | `submitter=me` 的 `actor_id` 来源？ | 深链与鉴权 | A query `actor_id`；B 仅 token header；C 两者都支持 | **C**（query 便于深链，header 用于鉴权） | 负责人 |
| PQ12 | **P0** | `submission_index` 是否跨 `include_history` 计算？ | 徽标数字 | A 按任务全部提交计算；B 只按当前行集计算 | **A**（否则 `include_history=0` 显示第 1 次） | 负责人 |
| PQ13 | **P0** | Docker 数据路径？ | 数据持久化 | A `/data` + 命名卷；B `center/data` | **A** | 负责人 |
| PQ14 | **P0** | Docker 默认认证模式？ | 暴露面 | A `required`；B `optional` | **A**（容器绑定 0.0.0.0） | 负责人 |
| PQ15 | **P0** | 容器内 MPAC 是否可用？ | Agent 概览降级 | A 文档明确不可用；B 放宽 loopback 白名单；C host network | **A**（安全边界优先） | 负责人 |
| PQ16 | P1 | 成员列表是否分页？ | 大团队性能 | A 分页 50/200；B 不分页 | **A** | 负责人 |
| PQ17 | P1 | 角色模板是否落库？ | 模板复用 | A 仅 UI；B 存 `role_templates` 表 | **A**（不新增领域对象） | 负责人 |
| PQ18 | P1 | 权限诊断是否单独端点？ | 请求数 | A 并入成员列表；B 单独 `GET .../permissions` | **A** | 负责人 |
| PQ19 | P1 | 洞察 `all` 模式是否返回 `projects[]`？ | 30 秒看懂 | A 返回 Top 8 + `projects_total`；B 不返回 | **A** | 负责人 |
| PQ20 | P1 | 评审分页是否接受“最多 1000 条”？ | 大数据量 | A 保持 1000 + `truncated` 文案；B 改 keyset 分页 | **A**（P4 不引入新分页模型） | 负责人 |
| PQ21 | P1 | 备份是否两种都提供？ | 恢复可靠性 | A 逻辑 + 文件；B 只逻辑；C 只文件 | **A** | 负责人 |
| PQ22 | P2 | 洞察是否加 5s 缓存？ | 性能 | A 加；B 不加 | **B**（先保证一致性） | 负责人 |

---

## 9. 与现有代码/文档的差异清单（供同步）

| 来源 | 差异 | 建议动作 |
|---|---|---|
| `center/src/db/actors.mjs:37-40` | `parseMember` 只解 `roles` | 增加 join `actors` 的 `display_name/type/status/is_admin` |
| `center/src/db/actors.mjs:355-377` | `addMember` 裸 Error；事件 actor 取 body | 改 codedError；actor 从 `assertCan` 取；区分 added/updated |
| `center/src/db/actors.mjs:384-387` | `listMembers` 不校验项目存在 | 项目不存在抛 404；增加 join |
| `center/src/db/actors.mjs:394-412` | `removeMember` 事件 actor 取 body；无 last-owner 保护 | actor 从认证主体取；加 last-owner 检查 |
| `center/src/http/routes/actors.mjs:50-69` | `requireAdmin` 只认系统管理员 | 增加 `project.member.manage` + `assertProjectRole`；系统管理员旁路 |
| `center/src/http/routes/actors.mjs:188-209` | 成员路由无 `actor_id`/权限诊断 | 透传 viewer；增加 `permissions` 段 |
| `center/src/db/reviews.mjs:225-265` | `toItem` 无 `submission_index/count/is_latest` | 增加窗口函数或子查询；补字段 |
| `center/src/db/reviews.mjs:286-375` | 无 `actor_id`/`me` 解析；无 `truncated` | 增加 viewer 解析、`me`、`truncated` |
| `center/src/http/routes/reviews.mjs:14-21` | query 白名单无 `actor_id` | 增加 `actor_id`；校验 `submitter=me` |
| `center/src/db/memory.mjs:331-351` | `quality` 有 `active_trunk/missing_rationale/missing_sources`，无 `memory_health` | 洞察复用；`memory_health` 按 `today.mjs` 口径 |
| `center/src/db/today.mjs:333-350` | `memory_health = stale + missing_rationale` | 保持；洞察新增 `memory_issues_total` |
| `center/src/db/schema.sql:127-152` | `tasks` 无 `accepted_at` | 洞察吞吐用 `reviews.reviewed_at` |
| `center/src/config.mjs:17-36` | `host=127.0.0.1`、`db=center/data/center.db` | Docker 环境变量覆盖为 `0.0.0.0`、`/data/center.db` |
| `center/bin/center.mjs:22-28` | 启动只打印 host/port | 容器健康检查用 `/sap-cloud/api/healthz` |
| `center/src/http/server.mjs:118` | `/healthz` 已存在 | 直接使用 |
| `web/src/router.js:28-144` | 无 `/project/:id/team`、`/project/:id/insights` | 增加路由 + `Team.vue`/`Insights.vue` |
| `web/src/nav.js:128-161` | 项目内导航无“团队”“运营洞察” | 增加分组/条目 |
| `web/src/api.js:153-156` | 只有 `listMembers/addMember` | 增加 `removeMember`、`insights`、`memberPermissions` |
| `docs/08_面板产品设计与URL契约.md §3` | 未登记 `/project/:id/team`、`/project/:id/insights` | 增补两条 |
| `docs/p4/P4-brief.md §2` | 指定 `center/test/actors.test.mjs`、`insights.test.mjs`、`reviews.test.mjs` | 确认测试文件存在；不存在则新建 |
| `docs/p4/P4-brief.md §3` | “仅管理员可写”未区分系统/项目 | 按 PQ1 修正 |
| `docs/p4/P4-brief.md §4` | 指标口径不完整 | 按 §2.4/§6.8 修正 |
| `docs/p4/P4-brief.md §5` | `submission_index` 只有一句定义 | 按 §6.3 补 `submission_count/is_latest` |
| `docs/p4/P4-brief.md §6` | `center/data` 卷路径含糊 | 改为 `/data` + 命名卷 |

---

## 10. 验收对照（P4-brief §8）

| P4-brief 验收项 | 本规格对应 | 补充 |
|---|---|---|
| `npm test` 全量通过 | §6 每个错误码至少 1 条测试 | 覆盖 last-owner、`submitter=me`、`submission_index`、`window`、空值 |
| `npm run e2e` 通过 | §1、§2、§4 主流程 | 补“添加成员 → 移除 → 最后 owner 拦截”“洞察时间窗切换”“我的提交” |
| `npm --prefix web run build` 通过 | §1–§5 | 不新增前端依赖 |
| `npm run memory:check` 通过 | 不涉及 | 不改 registry 层结构 |
| Team / Insights / Review Polish 有新测试 | §6.1–§6.3 | 每个端点至少：成功、404、空态、越界、权限 |
| 真实服务冒烟：`DELETE /projects/:id/members/:actorId` 200、`GET /insights` 200、`GET /reviews?submitter=me` 200 | §6.1–§6.3 | 另加 `DELETE` 404、`GET /insights?window=30d` 200、`submitter=me` 缺 actor 400 |
| `docker compose config` 通过（不要求构建镜像） | §6.4 | 另加 `docker compose up -d` 冒烟（可选） |
| 不创建 git commit | 不涉及 | 由主 Agent 统一处理 |
