# P1 需求与 UX 规格

> 状态：P1 实现基线（已按 `P1-brief.md §1.1` 的决策落地；后续变更走新决定）。
> 依据：`docs/p1/P1-brief.md`、`docs/p0/P0-spec.md`、`docs/08_面板产品设计与URL契约.md`、`docs/02_核心概念与原则.md`、`AGENTS.md`、`center/src/db/schema.sql`、`center/src/auth/policy.mjs`、`center/src/git/reader.mjs`、`center/src/db/submissions.mjs`、`docs/memory-layers.json`、`web/src/router.js`、`web/src/nav.js`。
> 范围：只定义 P1 的产品表面、交互规则、信息架构与契约缺口。不改代码，不改其他文档。
> 阅读方式：第 1–5 节是“谁用、长什么样、怎么走”，第 6 节是“接口还缺什么”，第 7 节是“怎么验收”，第 8 节是“需要谁拍板”，第 9 节是“和现有代码的差异”。

---

## 0. 结论摘要

P1-brief 的方向正确（三栏工作台 + 评论 + 记忆面板 + 零依赖 MCP），但契约存在 **6 类缺口**。不补齐会让前端各自猜测、评审结论不可追溯、patch 越权、MCP 写入绕过留痕：

1. **`can_review` 只有布尔值**：前端无法区分“未登录 / 非项目成员 / 自评 / 已确认”，也无法给出可行动提示；且与现有 `center/src/auth/policy.mjs` 的 `assertCan` / `assertProjectRole` 口径冲突（`review.record` 已是 `HUMAN_ONLY`，brief 却说“P1 仍不接完整 policy”）。
2. **`checklist` 与 `done_when` 没有稳定关联键**：`criterion` 是自由文本，评审结论 `criterion_results` 无法与完成条件一一对应；`latest_result` 混入中文值 `未覆盖`，枚举不闭合。
3. **Comments 表缺字段、缺端点**：无 `updated_at` / `deleted_at` / `author_type` / `parent_id`，无编辑、删除、分页、@ 解析；brief 要求“不编辑历史”却没有说清“删除”是否允许。
4. **Patch 的 hash→repository 解析规则缺失**：`commit_refs` 每项可能是字符串或 `{repo,branch,hash}`，没有 `repository_id` 保证；`REPOSITORY_PATH_MISSING` 的状态码与现有 `reader.mjs`（400）冲突；本地路径越权、符号链接逃逸、任意 sha 注入、截断口径均未定义。
5. **Memory health 口径未定义**：`quality` 8 个数字没有分母、时间窗与判据；`gaps[].href` 格式未定义；`gaps` 未说明是否跨项目。
6. **MCP 工具读写未分级**：`sap_create_requirement` / `sap_create_task` / `sap_submit` / `sap_review` 直接写 Center，但没有幂等键、没有 actor/delegation 校验、没有“建议 vs 确认”的落点，也没有说明哪些工具必须只读。

以下逐节给出可执行定义。

## 0.1 实现状态

- Review Workspace / 提交评论 / Commit Patch / Memory Panel / Center MCP 已落地。
- P1 定向测试 74 项通过；全量 `npm test` 463 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：review-context 200、patch 409（无 local_path）、comments 201/200、memory 200、MCP tools/list 16 工具。
- 未完成：项目级评审列表页、评论 @ 通知、Memory 缺口深链高亮、MCP resources/list。

---

## 1. Review Workspace 用户故事

### 1.1 角色定义

| 角色 | 标识 | 典型场景 | 核心诉求 | 不关心 |
|---|---|---|---|---|
| **S 提交者** | `submissions.submitted_by` 对应的 actor（人或 Agent） | 提交被打回，想知道“哪条完成条件没过、证据缺什么” | 一眼看到打回理由与对应完成条件，能补证据再提交 | 权限矩阵、diff 高亮主题 |
| **V 评审者** | 项目 `reviewer` / `owner` 角色的人类 actor | 10 分钟内判断“这个提交能不能确认通过” | 依据、证据、完成条件三件事在同一屏，结论可引用 | 实时协同、审批流配置 |
| **A Agent** | `actors.type='agent'` | 提交前自检、读评审结论后返工 | 能读到结构化结论与证据缺口，不能自己确认通过 | 评论排版、动画 |

> 说明：Agent 可以提交、可以评论、可以读评审结论；**不能**写 `reviews`（`review.record` 属 `HUMAN_ONLY`，见 `center/src/auth/policy.mjs:9`）。

---

### 1.2 S 提交者

#### US-RW-S1｜打回理由逐条对应完成条件
**故事**：提交被打回后，我在评审工作台右栏直接看到“哪条完成条件 fail、评审写了什么理由”，不需要去聊天记录里翻。

**验收标准**
- AC-RW-S1-1：右栏“完成条件”区按 `done_when` 顺序逐条列出，每条显示文本、`check.kind`、最近结果、证据来源。
- AC-RW-S1-2：存在 `reject` 评审时，页面顶部显示红色条“已打回：<reason 前 80 字>”，点击滚动到对应完成条件。
- AC-RW-S1-3：`reject` 且 `reason` 为空时，后端返回 422 `REVIEW_REASON_REQUIRED`，前端不显示“已打回”条。
- AC-RW-S1-4：评审结论区显示评审人短 ID、时间、`self_review` 标记（自评显示“自评，需他人复核”）。

#### US-RW-S2｜补证据不改历史
**故事**：我补充一条评论说明“已补 test/diff.test.mjs”，原提交与评审记录保持不变。

**验收标准**
- AC-RW-S2-1：评论发送后立即出现在列表末尾，`author_id` 为当前 actor，`author_type` 快照写入。
- AC-RW-S2-2：评论不修改 `submissions` / `reviews` 任何字段；`submissions.updated_at` 不变。
- AC-RW-S2-3：评论正文不可编辑；删除为软删除，正文替换为 `[已删除]`，作者与时间保留。
- AC-RW-S2-4：发送失败时保留输入、显示 `code` + 中文原因 + 重试，不清空输入框。

#### US-RW-S3｜证据可追溯
**故事**：三个月后回看这个提交，我能看到当时的 patch、完成条件结果和评审理由。

**验收标准**
- AC-RW-S3-1：`patch` 缺失时（无 `local_path`）显示“该仓库未配置本地路径，无法读取 diff”，并给出“去配置仓库路径”按钮，不显示空白 diff 区。
- AC-RW-S3-2：`checklist[].evidence` 为空时显示“无证据”，不用空白单元格。
- AC-RW-S3-3：页面底部显示 `generated_at` 与“数据来源：Center”，并提供“复制深链”。

---

### 1.3 V 评审者

#### US-RW-V1｜10 分钟内完成一次评审
**故事**：从 Inbox 点进评审工作台，10 分钟内完成“看依据 → 看 diff → 逐条核对 → 写结论”。

**验收标准**
- AC-RW-V1-1：从 Inbox 待评审项点击进入，URL 直达 `/project/:id/review/:submissionId`，无需先跳任务详情。
- AC-RW-V1-2：三栏在 1366×768 下同时可见，不出现横向滚动；<1200px 折叠为“依据 / 证据 / 结论”三个标签页。
- AC-RW-V1-3：完成条件默认全部展开，不折叠、不分页。
- AC-RW-V1-4：评审结论三选一（确认通过 / 打回 / 需要补充信息），选择后 1 次点击提交。

#### US-RW-V2｜逐条覆盖，不许跳
**故事**：确认通过前必须逐条给结果，未覆盖的完成条件阻断提交。

**验收标准**
- AC-RW-V2-1：存在 `latest_result='uncovered'` 的完成条件时，“确认通过”按钮禁用，tooltip 显示“还有 N 条完成条件未覆盖”。
- AC-RW-V2-2：存在 `latest_result='fail'` 时，“确认通过”按钮禁用，提示“有 N 条完成条件未通过”。
- AC-RW-V2-3：`criterion_results` 的 `criterion` 必须与 `checklist[].criterion_id` 一致；不一致返回 422 `CRITERION_MISMATCH`。
- AC-RW-V2-4：`check.kind='command'` 的完成条件，`latest_result` 来自 `submissions.check_results`；无匹配记录时显示“未覆盖”，不显示“通过”。

#### US-RW-V3｜结论与建议分离
**故事**：我写的评审结论是已确认状态；Agent 写的分析只是建议，不能混在一起。

**验收标准**
- AC-RW-V3-1：`reviews` 用实线卡片 + “已确认”标签；Agent 评论用虚线卡片 + “建议”标签。
- AC-RW-V3-2：同一屏内建议与确认分区显示，不混排（右栏自上而下：完成条件 → 评审结论 → 评论）。
- AC-RW-V3-3：Agent 调用 `sap_review` 返回 403 `HUMAN_ACTION_REQUIRED`，UI 不显示“确认通过”入口。

---

### 1.4 A Agent

#### US-RW-A1｜提交前自检
**故事**：Agent 提交前先读任务上下文与完成条件，按 `done_when` 逐条自测，再提交。

**验收标准**
- AC-RW-A1-1：`sap_today` / `sap_project_context` 返回的完成条件与 UI 一致（同一 `done_when` 解析逻辑）。
- AC-RW-A1-2：`submissions.check_results` 每项含 `criterion` / `result` / `evidence` / `ran`；缺 `criterion` 返回 400 `CHECK_RESULT_INVALID`。
- AC-RW-A1-3：Agent 不能提交 `status` 非 `claimed` 的任务（状态机不变）。

#### US-RW-A2｜读结论后返工
**故事**：Agent 读 `sap_review_context` 拿到结构化评审结论，生成返工清单。

**验收标准**
- AC-RW-A2-1：`review-context` 返回的 `reviews[]` 含 `conclusion` / `reason` / `criterion_results` / `self_review`。
- AC-RW-A2-2：`checklist[].latest_result` 为 `pass|fail|uncovered` 三值枚举，不返回中文。
- AC-RW-A2-3：Agent 读接口不产生 `events` 写入（只读）。

#### US-RW-A3｜不伪造确认
**故事**：Agent 不能把“建议”写成“已确认”。

**验收标准**
- AC-RW-A3-1：`sap_review` 对 `actors.type='agent'` 一律 403 `HUMAN_ACTION_REQUIRED`。
- AC-RW-A3-2：Agent 评论带 `author_type='agent'`，UI 显示“建议”标签。
- AC-RW-A3-3：Agent 写入的对象 `status` 只能是流程起点，不能跳级。

---

## 2. Review Workspace 三栏线框

### 2.1 线框

```text
┌─ /sap-cloud/project/prj_x/review/sub_7f3a91c2 ──────────────────────────────────────────────┐
│ ← 任务详情   task_ef56gh78 路由迁移   提交 sub_7f3a91c2   提交人 李四(Agent)  2026-12-21 09:10 │
│ [边界 ok] [自评 否] [待评审]                                   [复制深链] [确认通过] [打回]   │
├───────────────────────────┬──────────────────────────────┬──────────────────────────────────┤
│ ① 任务与依据              │ ② 证据与 diff                │ ③ 检查项与结论                   │
│                           │                              │                                  │
│ 任务                      │ 提交摘要                     │ 完成条件（2/3 已覆盖）           │
│  路由迁移                 │  改为 Center 会话决定登录态  │  ☑ 登录后回到上一页   pass  证据 │
│  服务主干 item_a1b2c3d4   │                              │  ☐ 未登录跳 /login    未覆盖     │
│  [active] [L2]            │ commit 引用                  │  ☑ npm test 通过      pass  日志 │
│                           │  a1b2c3d  web    [查看]      │                                  │
│ 需求                      │  e4f5g6h  center [查看]      │ 评审结论                         │
│  登录后回到上一页         │                              │  ( ) 确认通过   ( ) 打回         │
│  [submitted] [L3]         │ 改动文件（3）                │  ( ) 需要补充信息                │
│                           │  web/src/router.js    +42 -3 │                                  │
│ 约定 / 契约               │  web/src/views/Login.vue +18 │ 理由（打回必填）                 │
│  页面统一 /sap-cloud/*    │  center/src/git/diff.mjs +96 │  [                             ] │
│  [active]                 │                              │                                  │
│                           │ 边界                         │ 评论（4）                        │
│ 相关提交                  │  ok：3 个文件均在            │  09:12 王五：第 40 行缺测试      │
│  sub_9c8d7e6f [已确认]    │  allowed_paths 内            │  09:20 李四：已补 diff.test.mjs  │
│                           │                              │  [写评论…             ] [发送]   │
│                           │ patch（只读，可复制）        │                                  │
│                           │  diff --git a/web/src/...    │                                  │
│                           │  @@ -18,6 +18,9 @@           │                                  │
└───────────────────────────┴──────────────────────────────┴──────────────────────────────────┘
```

### 2.2 每栏显示什么

| 栏 | 区块 | 数据来源 | 有数据时 | 空 | 加载中 | 错误 / 降级 |
|---|---|---|---|---|---|---|
| ① 任务与依据 | 任务卡 | `task` | 标题、`purpose`、`serves_item_ids`、状态、等级 | 任务不存在 → “任务已被删除或不可见”+ 返回按钮 | 骨架 3 行 | 该区块“加载失败 [重试]”，其他栏正常 |
| ① | 需求卡 | `requirement` | 原文前 200 字、状态、`claimed_level` / `final_level` | “该任务没有关联需求”（探索任务） | 骨架 2 行 | 同上 |
| ① | 主干 / 约定 / 契约 | `trunk_items` / `conventions` / `artifacts` | 条目 statement + 状态徽标 + 深链 | “没有关联主干条目”+ 说明“探索任务可不关联” | 骨架 2 行 | 同上 |
| ① | 相关提交 | `submissions` | 同任务其他提交短 ID + 结论 | “这是该任务的第一次提交” | 骨架 1 行 | 同上 |
| ② | 提交摘要 | `submission` | `summary` 全文（不截断） | “提交者没有写摘要” | 骨架 | 整栏错误 → 顶部错误条 + 重试 |
| ② | commit 引用 | `submission.commit_refs` | 短 hash + repo + 核对标记（`verified`） | “没有 commit 引用” | 骨架 | 单个 hash 解析失败 → 该行标红 + 错误码，其他行正常 |
| ② | 改动文件 | `submission.changed_files` | 文件路径 + 增删行数（来自 patch stat） | “没有改动文件记录”（`changed_files_source='none'`） | 骨架 | 同上 |
| ② | 边界 | `boundary` | `ok` / `outside` / `undeclared` 三态 + 越界文件列表 | 不适用（三态必有一个） | 骨架 1 行 | 判定失败 → 显示“边界无法判定”+ 原因 |
| ② | patch | `patch` 端点 | `<pre>` 等宽、可复制、行号可选 | “该仓库未配置本地路径”+ 去配置按钮 | 骨架 + “读取中…” | 409/502/503/504 各自中文提示 + 重试；截断时顶部黄条“diff 已截断（512 KiB 上限）” |
| ③ | 完成条件 | `checklist` | 逐条：文本、check 类型、结果徽标、证据 | “该任务没有完成条件”→ 阻断确认通过 | 骨架 3 行 | 该区块错误 + 重试 |
| ③ | 评审结论 | `reviews` | 结论、理由、评审人、时间、自评标记 | “还没有评审结论” | 骨架 | 同上 |
| ③ | 评论 | `comments` | 时间 + 作者 + 正文 + 建议/确认标签 | “还没有评论。评审结论、补充证据和返工说明会留在这里。” | 骨架 2 行 | 该区块错误 + 重试 |

### 2.3 状态与规则

| 规则 | 定义 |
|---|---|
| 深链 | 路由 `/project/:id/review/:submissionId`；刷新后三栏状态一致；`?tab=evidence` 可定位到中栏（窄屏用） |
| 加载顺序 | 并行请求 `review-context` + `comments` + `patch`（patch 仅在用户点“查看”或首屏自动加载首个 hash） |
| 部分失败 | 单区块失败不影响其他区块；顶部汇总条显示“3 个区块加载失败 [全部重试]” |
| 结论阻断 | `confirm` 时校验：无 `uncovered`、无 `fail`、`criterion_results` 覆盖全部 `criterion_id`；不满足返回 422 |
| 自评 | `self_review=1` 时顶部黄条“自评提交，需他人复核”；`confirm` 允许但记录标记 |
| 只读 | patch 区不可编辑；`<pre>` 提供“复制全部”按钮；不引入 diff 高亮第三方库（零依赖约束） |
| 返回 | 左上“← 任务详情”回 `/project/:id/tasks/:taskId`；浏览器后退保留三栏滚动位置 |

---

## 3. 提交评论的交互规则

### 3.1 谁能评

| 主体 | 能否评论 | 规则 |
|---|---|---|
| 人类 actor（active） | 能 | 不要求项目角色；评论不改变业务状态 |
| Agent actor（active） | 能 | 不要求委派；必须写 `author_type='agent'`，UI 显示“建议”标签 |
| 停用 actor | 不能 | 403 `ACTOR_INACTIVE` |
| 无 token（legacy） | 能（兼容期） | `author_id` 必填；缺失返回 400 `COMMENT_AUTHOR_REQUIRED` |
| 客户端伪造他人 `author_id` | 不能 | 带 token 且 `author_id` 与 token 解析结果不一致 → 403 `COMMENT_AUTHOR_MISMATCH` |

### 3.2 能否编辑 / 删除

| 动作 | P1 规则 | 端点 |
|---|---|---|
| 编辑正文 | **不允许**。讨论记录不可改写，保证可追溯 | 无 |
| 删除 | **允许软删除**。仅作者本人或 `owner` 角色；正文替换为 `[已删除]`，`author_id` / `created_at` / `author_type` 保留，新增 `deleted_at` / `deleted_by` | `DELETE /submissions/:id/comments/:commentId` → 200 `{ comment }` |
| 删除他人评论 | 非 `owner` → 403 `COMMENT_DELETE_FORBIDDEN` | — |
| 删除后计数 | `total` 不含已删除；`items` 保留占位行 | — |

### 3.3 @ 提及

| 规则 | 定义 |
|---|---|
| 语法 | 正文中 `@显示名`（显示名取 `actors.display_name`，最长匹配优先） |
| 解析 | 服务端解析，前端只做高亮；解析结果写 `mentions: [{actor_id, display_name}]` |
| 匹配范围 | 同项目 `project_members` 优先，其次全局 active actor |
| 未命中 | 保留原文，写 `unresolved_mentions: ["@张三"]`，不报错 |
| 通知 | P1 不发通知（P2 再评估）；`mentions` 只作数据留存 |
| 上限 | 单条评论最多 20 个提及，超出截断并返回 `mentions_truncated=true` |

### 3.4 排序与分页

| 规则 | 定义 |
|---|---|
| 排序 | `created_at ASC, comment_id ASC`（稳定排序，同一毫秒不漂移） |
| 分页 | `GET /submissions/:id/comments?limit=50&offset=0`；`limit` 默认 50，最大 200 |
| 总数 | 必返回 `total`（不含已删除）；`offset + items.length < total` 时显示“加载更多” |
| 新增 | `POST` 返回 201 `{ comment }`；前端追加到末尾，不整表重拉 |
| 幂等 | 可选 `command_id`；重复提交返回同一 `comment_id`（复用 `command_ledger`） |

### 3.5 空态与错误

| 状态 | 表现 |
|---|---|
| 空 | `{ total: 0, items: [] }`；UI 显示“还没有评论。评审结论、补充证据和返工说明会留在这里。” |
| 加载中 | 骨架 2 行，不清空旧评论 |
| 提交失败 | 保留输入；显示 `code` + 中文原因 + 重试；不显示成功态 |
| 提交不存在 | 404 `SUBMISSION_NOT_FOUND`；UI 整栏显示“提交不存在”+ 返回任务详情 |
| 超长 | 400 `COMMENT_BODY_INVALID`；输入框下方红字“1–4000 字符，当前 N” |

---

## 4. Memory Panel 用户故事

### 4.1 角色

项目负责人（`owner` / `direction` 角色，或任何 active 人类 actor）。

### 4.2 故事

#### US-MP-L1｜一屏看到记忆健康
**故事**：打开 `/project/:id/memory`，3 秒内知道“这个项目的主干/需求/任务记忆哪里不健康”。

**验收标准**
- AC-MP-L1-1：顶部显示 `profile`、`layer_count`、8 个质量数字，每个数字带 `title` 提示口径（来自 `quality_definitions`）。
- AC-MP-L1-2：数字为 0 时显示 `0`，不显示 `-` 或空；分母为 0 的比例显示 `—`，不显示 `0%`。
- AC-MP-L1-3：有缺口时顶部显示“N 处记忆缺口”，无缺口显示“记忆结构完整”。
- AC-MP-L1-4：8 个数字与 `gaps` 列表口径一致（同一查询出数字与列表），不一致视为缺陷。

#### US-MP-L2｜读取场景表可见
**故事**：我能看到 4 个读取场景（默认 / 小改动 / 新模块 / 跨项目）分别读哪些层。

**验收标准**
- AC-MP-L2-1：表格列：场景、必读层、按需层、说明；数据来自 `read_profiles`。
- AC-MP-L2-2：层名显示 `label`（如“L3 项目决策记忆”），不显示裸 `id`。
- AC-MP-L2-3：`optional_layers` 用虚线徽标区分“按需”。

#### US-MP-L3｜分层说明
**故事**：我知道 L0–L6 是 registry 驱动，可以改成 5/7/9 层。

**验收标准**
- AC-MP-L3-1：页面固定显示“层数、名称、顺序由 `docs/memory-layers.json` 决定；当前 profile `default` 共 7 层”。
- AC-MP-L3-2：层卡片显示 `kind` / `storage` / `authority` / `persistence` / `mutable` / `cross_project`。
- AC-MP-L3-3：`invariants` 显示读取预算（决策 ≤5、协作 ≤20、权威 ≤20、检索 ≤20、单次文本 ≤1000 字符）。

#### US-MP-G1｜从缺口跳到主干
**故事**：看到“主干 item_x 缺理由”，点一下直接跳到主干地图并定位到该条目。

**验收标准**
- AC-MP-G1-1：`gaps[].href` 为前端路由 `/sap-cloud/project/:id/trunk?item=:itemId&quality=gap`。
- AC-MP-G1-2：跳转后主干地图滚动并高亮该条目，右侧“引用与影响”展开。
- AC-MP-G1-3：条目已是 `active` 但缺 `rationale` 时，跳转后显示“补理由”入口（只出草稿，不直接改状态）。

#### US-MP-G2｜从缺口跳到需求
**故事**：看到“需求 req_x 长期无决定”，点一下跳到需求详情。

**验收标准**
- AC-MP-G2-1：`href` 为 `/sap-cloud/project/:id/requirements/:requirementId`。
- AC-MP-G2-2：需求状态为 `submitted` / `needs_info` 超过阈值时进入 `gaps`，`issue='requirement_no_decision'`。
- AC-MP-G2-3：跳转后定位到“决定”区块。

#### US-MP-G3｜从缺口跳到任务
**故事**：看到“任务 task_x 没有完成条件”，点一下跳到任务详情。

**验收标准**
- AC-MP-G3-1：`href` 为 `/sap-cloud/project/:id/tasks/:taskId`。
- AC-MP-G3-2：`issue='task_no_done_when'` 时跳转后定位到“完成条件”区块并高亮。
- AC-MP-G3-3：`gaps` 最多 50 条，超出显示“还有 N 处缺口，去完整列表”。

#### US-MP-G4｜缺口可排序可筛选
**故事**：我按 `issue` 类型筛选，先看“缺来源”的主干。

**验收标准**
- AC-MP-G4-1：`issue` 筛选项来自 `gaps` 实际出现的枚举值，不硬编码。
- AC-MP-G4-2：排序默认 `issue ASC, id ASC`；切换排序写 URL `?issue=missing_sources`。
- AC-MP-G4-3：刷新后筛选保持。

---

## 5. Center MCP 的使用场景

### 5.1 工具分级

| 工具 | 场景 | 读写 | 必须留痕 | 前置校验 |
|---|---|---|---|---|
| `sap_today` | Agent 开工前看“今天该做什么” | **只读** | 否 | `project_id` + `actor_id` 必填 |
| `sap_search` | 找历史决定、主干条目、需求原文 | **只读** | 否 | `q` 非空；`project_id` 可选 |
| `sap_project_context` | 新会话快速了解项目主干/需求/任务/契约 | **只读** | 否 | `project_id` 必填 |
| `sap_memory_layers` | 读 `memory-layers.json` registry | **只读** | 否 | 无 |
| `sap_memory_health` | 看项目记忆缺口 | **只读** | 否 | `project_id` 必填 |
| `sap_review_context` | 评审前一次性拉齐依据/证据/检查项 | **只读** | 否 | `submission_id` 必填 |
| `sap_submission_patch` | 读某个 commit 的 diff | **只读** | 否 | `sha` 格式校验 |
| `sap_list_comments` | 读提交讨论 | **只读** | 否 | `submission_id` 必填 |
| `sap_task_context` | 读任务上下文快照（复用 `/tasks/:id/context`） | **只读** | 否 | `task_id` 必填 |
| `sap_create_requirement` | 把用户原话登记为需求（草稿） | **写** | 是 | actor active；`status` 只能 `submitted` |
| `sap_create_task` | 拆解任务草稿 | **写** | 是 | `done_when` 非空；`serves_item_ids` 校验存在 |
| `sap_submit` | 登记提交（commit_refs + 自测证据） | **写** | 是 | 任务 `claimed`；`commit_refs` 非空 |
| `sap_review` | 写评审结论 | **写** | 是 | **仅人类**；`review.record` 角色 |
| `sap_add_comment` | 追加讨论 | **写** | 是 | actor active；正文 1–4000 |
| `sap_quick_change` | 低影响快速通道 | **写** | 是 | `kind` 白名单；委派校验 |

### 5.2 只读工具的铁律

1. 不写 `events`、不写 `command_ledger`、不改任何业务行。
2. 不调用 MPAC / EntireContext（与 P0 一致，只读 Center）。
3. 单次返回 ≤ 20 条（`invariants.max_search_hits`）；超出返回 `truncated=true` + `next_offset`。
4. 不返回 token、凭据、`local_path` 明文（只返回仓库名与是否配置）。

### 5.3 写工具的留痕要求

| 要求 | 定义 |
|---|---|
| 主体 | 必须解析出 actor（`SAP_ACTOR_ID` 或 Bearer token）；解析失败 401 `AUTH_REQUIRED` |
| 委派 | `actors.type='agent'` 且动作需要委派时，走 Center 现有 `assertCan`，无委派 403 `DELEGATION_REQUIRED` |
| 人类专属 | `review.record` / `decision.confirm` / `trunk_item.confirm` 等 `HUMAN_ONLY` 动作，Agent 一律 403 `HUMAN_ACTION_REQUIRED` |
| 事件 | 每次写操作在 Center 写 `events`（`event_type`、`object_type`、`object_id`、`actor_id`、`reason`），返回 `event_id` |
| 幂等 | 支持 `command_id`；重复调用返回首次结果，不重复写事件 |
| 建议 vs 确认 | Agent 写入的对象 `status` 只能是流程起点；`confirmed_by` 必须是委派人类，不能是 Agent 自己 |
| 错误 | 失败返回 MCP `isError: true` + `{ code, error, http_status }`，中文原因 |

### 5.4 调用链

```text
Agent 会话
  → mcp-center/server.mjs（stdio，零依赖）
    → Center HTTP API（/sap-cloud/api/*，带 Bearer）
      → 现有 auth/policy.mjs（assertCan / assertProjectRole）
      → 现有 db/*.mjs（写 events、command_ledger）
```

> MCP server 不实现业务逻辑，只做协议转换与参数校验；所有留痕落在 Center，避免第二份事实。

---

## 6. API 契约评审

### 6.1 字段缺口

| 编号 | 端点 / 对象 | 缺口 | 建议 | 优先级 |
|---|---|---|---|---|
| F1 | `review-context.can_review` | 只有布尔，无法区分原因 | 增加 `can_review_detail: { code, message, required_roles }`；`code ∈ ok\|not_authenticated\|actor_inactive\|not_project_member\|self_review\|already_reviewed` | P0 |
| F2 | `review-context.checklist[]` | 无稳定关联键 | 增加 `criterion_id`（`dw_<index>`）、`source: 'done_when'\|'check_result'`、`check` 原样返回 | P0 |
| F3 | `review-context.checklist[].latest_result` | 混入中文 `未覆盖` | 枚举固定 `pass\|fail\|uncovered`；中文由前端映射 | P0 |
| F4 | `review-context.checklist[].evidence` | 类型未定义 | 定义为 `{ kind: 'text'\|'log'\|'artifact', ref, label }[]`；无证据返回 `[]` | P1 |
| F5 | `review-context.boundary` | `undeclared` 语义未定义 | 明确：`task.allowed_paths` 为空或 `changed_files` 为空 → `undeclared`；`outside[]` 元素为 `{ path, reason }` | P0 |
| F6 | `review-context` | 缺 `project_id`、`reviewers`、`can_comment` | 顶层补 `project_id`、`reviewers: [{actor_id, display_name, roles}]`、`can_comment: boolean` | P1 |
| F7 | `review-context` | 缺分页/上限 | `submissions[]` / `reviews[]` / `comments[]` 各限 20，超出 `truncated: true` | P1 |
| F8 | `comments[]` 元素 | 无 `author_type` / `edited` / `deleted_at` | 表与响应都补；`author_type ∈ human\|agent\|service\|legacy` | P0 |
| F9 | `patch` 响应 | 无 `repository_id` / `resolved_by` / `patch_total_bytes` | 补 `repository_id`、`resolved_by: 'commit_ref'\|'external_fact'\|'repo_match'\|'fallback_single_repo'`、`patch_total_bytes` | P1 |
| F10 | `memory/health.quality` | 8 个数字无口径 | 增加 `quality_definitions: { <field>: '<中文口径>' }` 与 `ratios`（分母 0 返回 `null`） | P0 |
| F11 | `memory/health.gaps[]` | 无 `title` / `project_id` / `detected_at` | 补三项；`issue` 枚举固定 7 值 | P0 |
| F12 | `memory/layers` | 只返回文件内容，无版本 | 补 `registry_version`、`source_path`、`generated_at` | P2 |

### 6.2 错误码

| 编号 | 现状 | 缺口 | 建议 |
|---|---|---|---|
| E1 | `SUBMISSION_NOT_FOUND` 404 | 缺 `TASK_NOT_FOUND` / `PROJECT_NOT_FOUND` 在 review-context 的降级约定 | 任务/需求不存在时降级为空 + `degraded: ['task']`，HTTP 仍 200；只有 submission 不存在才 404 |
| E2 | `REPOSITORY_PATH_MISSING` 409 | 与 `reader.mjs:38` 的 400 冲突 | patch 端点保持 409（资源状态冲突）；`isGitRepo` 的 400 只用于 sync 路径，文档注明 |
| E3 | — | 缺 `REPOSITORY_AMBIGUOUS` | 多个候选仓库无法判定时 409 |
| E4 | — | 缺 `COMMIT_REF_INVALID` | sha 不匹配 `^[0-9a-f]{7,40}$` → 400 |
| E5 | — | 缺 `COMMIT_NOT_FOUND` 的区分 | `git show` 报 unknown revision → 404 `COMMIT_NOT_FOUND`；其他失败 → 502 `GIT_COMMAND_FAILED` |
| E6 | `COMMENT_BODY_INVALID` 400 | 缺 `COMMENT_AUTHOR_REQUIRED` / `COMMENT_AUTHOR_MISMATCH` / `COMMENT_DELETE_FORBIDDEN` | 按 §3.1 补 |
| E7 | `REVIEW_REASON_REQUIRED` 未定义 | `reject` 无理由 | 422 `REVIEW_REASON_REQUIRED` |
| E8 | — | 缺 `CRITERION_MISMATCH` / `CRITERION_UNCOVERED` | 422，`confirm` 时校验 |
| E9 | `MEMORY_REGISTRY_MISSING` 503 | 缺 `PROJECT_NOT_FOUND` 的 404 与 `ACTOR_INACTIVE` 403 | 按 §4 补 |
| E10 | MCP 错误 | 无统一形状 | `{ code, error, http_status }` + `isError: true` |

### 6.3 权限

| 编号 | 问题 | 建议 |
|---|---|---|
| P1-1 | brief 说“P1 仍不接完整 policy”，但 `review.record` 已在 `HUMAN_ONLY`，`assertProjectRole` 已按 `SAP_ROLE_ENFORCEMENT` 生效 | 明确：P1 **复用**现有 `assertCan` / `assertProjectRole`，不新增权限矩阵；`can_review_detail.code` 直接映射现有错误码 |
| P1-2 | `can_review` 无 token 时如何取值 | 无 token 且 `SAP_AUTH_MODE=required` → `can_review=false` + `code='not_authenticated'`；`optional` 模式按 legacy 放行但标注 `actor_type='legacy'` |
| P1-3 | 评论写权限 | 复用 §3.1；不引入新角色 |
| P1-4 | patch 读权限 | 复用 review-context 的可见性；不额外校验项目成员（与 P0 一致） |
| P1-5 | MCP 写工具 | 必须带 Bearer；`SAP_ACTOR_ID` 只作展示回落，不能替代 token 做写操作 |

### 6.4 分页

| 编号 | 端点 | 缺口 | 建议 |
|---|---|---|---|
| G1 | `GET /submissions/:id/comments` | 只有 `{total, items}`，无 `limit`/`offset` | 加 `limit`（默认 50，最大 200）、`offset`；响应加 `limit`、`offset`、`has_more` |
| G2 | `review-context` 的 `submissions[]` / `reviews[]` / `comments[]` | 无上限 | 各限 20，超出 `truncated: true`；评论走独立分页端点 |
| G3 | `memory/health.gaps` | 最多 50 条但无 `total` | 加 `gaps_total`；`gaps` 截断时 `gaps_truncated: true` |
| G4 | `sap_search` | 有 `offset` 但无 `total` | 补 `total`（额外 COUNT），与 P0-spec §4.3 一致 |

### 6.5 diff 安全边界

| 编号 | 风险 | 规则 |
|---|---|---|
| D1 | 任意路径执行 git | `local_path` 必须绝对路径；`fs.realpath` 后必须以登记的 `local_path` 为前缀；否则 400 `REPOSITORY_PATH_INVALID` |
| D2 | 符号链接逃逸 | 用 `realpath` 解析后比较，不用字符串前缀直接比较原始路径 |
| D3 | sha 注入 | 只允许 `^[0-9a-f]{7,40}$`；用 `execFile` 数组传参（与 `reader.mjs` 一致），禁止拼 shell |
| D4 | 危险子命令 | 只允许 `show --no-color --stat --patch --unified=3`；禁止 `fetch` / `pull` / `checkout` / `reset` / `-c` 任意配置 |
| D5 | 交互挂起 | 环境变量 `GIT_TERMINAL_PROMPT=0`、`GIT_OPTIONAL_LOCKS=0`、`LC_ALL=C`；超时 10s（复用 `TIMEOUT_MS`） |
| D6 | 内存爆掉 | `maxBuffer` 16 MB（复用）；patch 上限 512 KiB，超出截断并 `truncated=true` |
| D7 | 截断口径 | 返回 `patch_bytes`、`patch_total_bytes`、`truncated_at_line`；截断点必须在完整行边界 |
| D8 | 二进制文件 | 检测 `Binary files ... differ`，返回 `binary_files: [{path}]`，前端显示“二进制文件，不展示内容” |
| D9 | 路径泄露 | 错误信息只含仓库名与相对路径，不含 `local_path` 绝对路径 |
| D10 | 越权读其他仓库 | `repository_id` 必须属于 `submission` 所在 `project_id`；不匹配 404 `REPOSITORY_NOT_FOUND` |
| D11 | hash→仓库解析 | 顺序：`commit_refs[i].repository_id` → `external_facts(kind='commit', external_id=hash)` → `commit_refs[i].repo` 匹配 `url`/`name` → 项目下唯一 active 且有 `local_path` 的仓库（`resolved_by='fallback_single_repo'`）→ 否则 409 `REPOSITORY_AMBIGUOUS` / `REPOSITORY_PATH_MISSING` |

### 6.6 MCP 契约

| 编号 | 缺口 | 建议 |
|---|---|---|
| M1 | 工具无 `outputSchema` | `tools/list` 每项补 `inputSchema` 与 `outputSchema`（JSON Schema 子集） |
| M2 | 无 `resources/list` | P1 可不实现；`initialize.capabilities` 只声明 `tools` |
| M3 | 写工具无幂等 | 支持 `command_id`，复用 `command_ledger` |
| M4 | 无并发限制 | 单连接串行处理 `tools/call`；超时 30s |
| M5 | 错误形状不统一 | 统一 `{ code, error, http_status }` |
| M6 | `sap_review` 对 Agent 开放 | 必须拒绝：403 `HUMAN_ACTION_REQUIRED` |
| M7 | 无 `sap_review_context` / `sap_submission_patch` / `sap_list_comments` | 补三个只读工具，评审场景闭环 |
| M8 | 无健康检查 | 补 `sap_health`（只读，返回 Center `/healthz` 状态） |

---

## 7. 可用性检查清单

| 维度 | 检查项 | 判定方法 | 不通过处理 |
|---|---|---|---|
| **10 分钟评审** | Inbox → 评审工作台 ≤1 次点击 | 实测 | 合并跳转 |
| **10 分钟评审** | 三栏首屏可交互 ≤1s（本地 SQLite） | 计时 | 拆分请求 / 加缓存 |
| **10 分钟评审** | 完成条件默认全展开，不折叠 | 视觉走查 | 去掉折叠 |
| **10 分钟评审** | 结论提交 ≤2 次点击（选择 + 提交） | 实测 | 合并确认弹窗 |
| **10 分钟评审** | 未覆盖/未通过时“确认通过”禁用且给出数量 | 构造数据 | 补校验 |
| **证据可追溯** | 每条完成条件有结果 + 证据来源 | 数据核对 | 补 `evidence` |
| **证据可追溯** | patch 缺失时明确降级，不显示空白 | 无 `local_path` 场景 | 补降级文案 |
| **证据可追溯** | 截断时显示上限与字节数 | 构造大 diff | 补提示 |
| **证据可追溯** | 评审结论含评审人、时间、自评标记 | 视觉走查 | 补字段 |
| **证据可追溯** | 页面底部显示 `generated_at` + 数据来源 | 视觉走查 | 补页脚 |
| **建议与确认分离** | Agent 评论虚线 + “建议”标签 | 视觉走查 | 统一组件 |
| **建议与确认分离** | `reviews` 实线 + “已确认”标签 | 视觉走查 | 统一组件 |
| **建议与确认分离** | 同一屏不混排建议与确认 | 视觉走查 | 分组或分栏 |
| **建议与确认分离** | Agent 无“确认通过”入口 | 切 Agent actor 实测 | 按 `can_review_detail` 隐藏 |
| **深链** | `/project/:id/review/:submissionId` F5 后三栏一致 | 逐页刷新 | 修路由/query |
| **深链** | `?tab=evidence` 窄屏定位中栏 | 实测 | 补 query 处理 |
| **深链** | 分享链接给他人可还原 | 无痕窗口 | 修权限/参数 |
| **深链** | 记忆缺口 `href` 跳转后高亮目标 | 逐类缺口点 | 补锚点 |
| **深链** | 链接不含 token / `local_path` | 复制链接检查 | 移除敏感参数 |
| **窄屏** | 1366×768 三栏同时可见，无横向滚动 | 浏览器缩放 | 调列宽 |
| **窄屏** | <1200px 折叠为三标签页 | 实测 | 补响应式 |
| **窄屏** | 1024 档关键按钮（确认通过/打回）不截断 | 实测 | 改布局 |
| **键盘** | `Esc` 关闭评论输入焦点；`ctrl+enter` 发送 | 实测 | 补快捷键 |
| **文案** | 中文、动词开头、无“操作成功”空话 | 文案走查 | 改为“已提交评审 rev_x” |
| **可访问性** | 图标按钮有 `aria-label` | 读屏检查 | 补标签 |
| **可访问性** | 状态不只靠颜色（pass/fail/uncovered 有文字） | 灰度截图 | 加文字/图标 |

---

## 8. 开放问题（按优先级）

| ID | 优先级 | 问题 | 影响 | 选项 | 推荐 | 决策人 |
|---|---|---|---|---|---|---|
| PQ1 | P0 | `can_review` 是否复用现有 `assertCan` / `assertProjectRole`？ | 权限口径一致性 | A 复用现有 policy；B 新写简化判断 | A | 负责人 |
| PQ2 | P0 | `checklist.criterion_id` 用 `dw_<index>` 还是内容哈希？ | 评审结论能否稳定关联 | A 索引；B 内容哈希 | A（`done_when` 顺序稳定，改动会触发新提交） | 负责人 |
| PQ3 | P0 | 评论是否允许编辑？ | 讨论可追溯性 | A 不允许编辑，只软删除；B 允许 15 分钟内编辑 | A | 负责人 |
| PQ4 | P0 | 评论删除是否 P1 就做？ | 表结构与端点 | A 做软删除；B P1 不做删除 | A | 负责人 |
| PQ5 | P0 | patch 的 `REPOSITORY_PATH_MISSING` 用 409 还是 400？ | 与 `reader.mjs` 一致性 | A 409（patch 端点）；B 统一 400 | A | 负责人 |
| PQ6 | P0 | hash→仓库解析是否允许 `fallback_single_repo`？ | 单仓库项目体验 | A 允许并标注 `resolved_by`；B 不允许，必须显式 `repository_id` | A | 负责人 |
| PQ7 | P0 | MCP 写工具是否 P1 就开放？ | 留痕与越权风险 | A 只读工具先上，写工具 P2；B 写工具 P1 全上但强制 token+留痕 | B | 负责人 |
| PQ8 | P1 | `memory/health.gaps` 是否跨项目？ | 负责人视图 | A 只当前项目；B 跨项目聚合 | A | 负责人 |
| PQ9 | P1 | `missing_sources` 判据？ | 指标可信度 | A `source_refs` 为空数组；B 无 `external_facts` 关联 | A | 负责人 |
| PQ10 | P1 | `requirement_no_decision` 阈值？ | 缺口噪音 | A 14 天；B 30 天；C 按项目配置 | A | 负责人 |
| PQ11 | P1 | 评论 @ 是否发通知？ | 通知系统耦合 | A P1 不发；B 复用 `notifications` | A | 负责人 |
| PQ12 | P1 | `sap_review_context` 是否合并进 `sap_review` 的读参数？ | 工具数量 | A 独立只读工具；B 合并 | A | 负责人 |
| PQ13 | P2 | Memory Panel 是否显示 EntireContext 决策健康？ | 跨系统耦合 | A 不显示（只 Center + registry）；B 显示 | A | 负责人 |
| PQ14 | P2 | patch 是否需要行级评论？ | 复杂度 | A 不做；B 做 | A | 负责人 |
| PQ15 | P0 | `criterion_results[].criterion` 用文本还是 `criterion_id`？ | 评审结论关联 | A 文本（兼容现有 `coverageOf`）；B criterion_id | A | 负责人 |

**PQ15 决策**：P1 保持 `criterion` = `done_when` 文本，兼容现有 `coverageOf`；`criterion_id` 仅用于 UI 稳定展示，不参与后端匹配。后续若要切换，需同时迁移历史 `reviews.criterion_results`。

---

## 9. 与现有代码/文档的差异清单（供同步）

| 来源 | 差异 | 建议动作 |
|---|---|---|
| `center/src/auth/policy.mjs:9` | `review.record` 已在 `HUMAN_ONLY`；P1-brief §1 说“不接完整 policy” | 在 P1-brief 或本规格注明“复用现有 policy，不新增矩阵” |
| `center/src/git/reader.mjs:38` | `REPOSITORY_PATH_MISSING` 为 400；P1-brief §3.2 为 409 | patch 端点单独映射 409，`reader.mjs` 不动 |
| `center/src/db/submissions.mjs:36` | `reviewer_id` 回落写 `display_name`，不是 `actor_id` | P1 统一写 `actor_id`，`display_name` 只作展示 |
| `center/src/db/submissions.mjs:115` | `commit_refs` 允许字符串或 `{repo,branch,hash}`，无 `repository_id` 保证 | 补 §6.5 D11 解析顺序 |
| `center/src/db/schema.sql` | 无 `submission_comments` 表 | 由 backend-review 新增；补 `updated_at` / `deleted_at` / `author_type` / `mentions` |
| `center/src/db/schema.sql` | `tasks.done_when` 存 `{text, check}`，旧数据为字符串数组 | `checklist` 复用 `parseDoneWhen`，不重复实现 |
| `docs/08 §3` | 缺 `/project/:id/review/:submissionId`、`/project/:id/memory` | 在 08 §3 增补两条路由 |
| `web/src/router.js` | 无 review / memory 路由 | frontend-review / frontend-memory 增加 |
| `web/src/nav.js` | 项目内导航无“评审工作台”“记忆健康” | 在“交付执行”加“记忆健康”，任务详情加入口 |
| `docs/memory-layers.json` | `invariants` 有预算但页面未展示 | Memory Panel 显示读取预算 |
| `mcp-center/` | 目录不存在 | 由 backend-mcp 新建；零依赖，`package.json` 无 dependencies |

---

## 10. 验收对照（P1-brief §7）

| P1-brief 验收项 | 本规格对应 | 补充 |
|---|---|---|
| `npm test` 全量通过 | 6.1–6.6 每个错误码至少 1 条测试 | 覆盖空态、降级、截断 |
| `npm run e2e` 通过 | 2.1–2.3 主流程 | 补“进入评审工作台 → 逐条覆盖 → 确认通过”e2e |
| `npm --prefix web run build` 通过 | 2、3、4 节 | 不新增前端依赖 |
| `npm run memory:check` 通过 | 4 节 | 不改 registry 层结构 |
| Review Context / Patch / Comments / Memory / MCP 有新测试 | 6.1–6.6 | 每个端点至少：成功、404、降级、越界 |
| 真实服务冒烟 | 6.1–6.6 | review-context 200、patch 200/409、comments 201、memory 200、MCP tools/list |
| 不创建 git commit | 不涉及 | 由主 Agent 统一处理 |
