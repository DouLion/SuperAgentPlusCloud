# P0 契约：Today / Inbox / Search / Quick Change / Workspace

> 目标：把 SAP 从“正确但重”变成“每天愿意用”。  
> 不推倒 Center 领域模型，只重做默认路径和产品表面。

## 1. 范围

### 做

1. **Today**：跨项目聚合“需要我处理、受阻、待检查影响、Agent 活动、记忆健康”。
2. **Inbox**：通知 + 待评审 + 待检查影响，一个入口。
3. **Search**：全局搜索需求、任务、主干、契约、事件。
4. **Quick Change**：低影响改动一条命令/一个对话框完成“需求→评估→决定→任务”，仍留痕。
5. **Actor picker**：去掉手工 worker ID，统一当前主体。
6. **Project workspace manifest**：`sap.project.json` 绑定 Center 项目、仓库、AGENTS、记忆 profile。

### 不做

- 不重做 Center 领域模型和状态机。
- 不做实时协同编辑、评论系统、邮件/IM 集成。
- 不做 Review Workspace 的完整 diff 视图（P1）。
- 不做多租户/SSO（P2）。
- 不引入第三方依赖到 Center/Client。

## 1.1 P0 决策（已拍板）

| 编号 | 决策 |
|---|---|
| Q1 | P0 Today 只做单项目；跨项目入口禁用并标注 P1 |
| Q2 | Today 必须返回 `counts`，与列表 `total` 同源 |
| Q3 | Inbox 的 `unread` 只过滤通知；待评审/影响没有“已读” |
| Q4 | Search 用固定权重：需求 10 / 主干 8 / 任务 6 / 制品 5 / 事件 3；标题命中 +2；精确短语 +3 |
| Q5 | Quick Change 类型白名单：`bug` / `optimization` / `feature` / `other`；`direction` / `constraint` 返回 422 |
| Q6 | P0 只校验 actor 存在且 active；不接完整 policy；Agent 写操作需委派 |
| Q7 | `sap.project.json` 的消费者是 `client/src/api.mjs`，作为默认 `project_id` |
| Q8 | `meta` 统一为 `{ label, value }[]` |
| Q9 | `href` 统一为前端路由，不含 `/sap-cloud/api` |
| Q15 | P0 Quick Change 不做幂等；预留 `command_id` 字段 |

## 1.2 统一响应约定

- 错误信封：`{ ok: false, code, error, details? }`
- 分页：`{ total, limit, offset, has_more, items }`
- 时间：ISO 8601 UTC（带 `Z`）
- 计数：`counts` 与 `items.total` 必须来自同一查询条件
- 状态码：400 参数/格式；404 不存在；403 权限；409 状态冲突；422 业务规则；503 依赖不可用

## 2. 文件分工（禁止越界）

| Agent | 负责文件 |
|---|---|
| req-ux | `docs/p0/*`、`docs/08_面板产品设计与URL契约.md` |
| backend-today | `center/src/db/today.mjs`、`center/src/db/search.mjs`、`center/src/http/routes/today.mjs`、`center/src/http/routes/search.mjs`、`center/test/today.test.mjs`、`center/test/search.test.mjs` |
| backend-quick | `center/src/db/quick-changes.mjs`、`center/src/http/routes/quick-changes.mjs`、`center/test/quick-changes.test.mjs`、`scripts/init-project-agents.mjs`、`client/src/api.mjs`、`client/src/commands/quick.mjs`、`client/src/help.mjs`、`client/test/quick.test.mjs` |
| frontend-today | `web/src/views/Today.vue`、`web/src/views/Inbox.vue`、`web/src/views/Search.vue`、`web/src/api.js`、`web/src/router.js`、`web/src/nav.js`、`web/src/App.vue` |
| frontend-identity | `web/src/components/ActorPicker.vue`、`web/src/actor.js`、`web/src/views/Tasks.vue`、`web/src/views/ProjectList.vue`、`web/src/views/Settings.vue` |
| lead | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步 |

## 3. API 契约

### 3.1 Today

`GET /sap-cloud/api/today?project_id=<id>&actor_id=<id>&limit=20`

返回：

```json
{
  "generated_at": "ISO",
  "project": { "project_id": "prj_x", "name": "..." },
  "needs_you": [
    {
      "kind": "requirement|task|impact|change",
      "id": "req_x",
      "title": "...",
      "status": "...",
      "project_id": "prj_x",
      "meta": "...",
      "href": "/sap-cloud/project/prj_x/..."
    }
  ],
  "blocked": [],
  "impacts_to_check": [],
  "agent_activity": [],
  "recent_events": [],
  "memory": {
    "registry_profile": "default",
    "layer_count": 7,
    "stale_decisions": 0,
    "missing_rationale": 0
  }
}
```

要求：

- `needs_you` 至少覆盖：待评估/待决定需求、待评审任务、`to_check` 影响项、开放变更。
- `blocked` 至少覆盖 `rework` 任务和依赖未满足任务。
- `agent_activity` 从 `actors` / `claims` / `observability` 取最近活动，不调用 MPAC。
- 不 N+1：一次查询或有限批量查询完成。
- 无项目时返回跨项目摘要（可选，P0 可只做单项目）。

### 3.2 Inbox

`GET /sap-cloud/api/inbox?actor_id=<id>&unread=1&limit=20`

返回：

```json
{
  "notifications": [],
  "review_requests": [],
  "impacts_to_check": [],
  "unread_count": 0
}
```

要求：

- 通知复用 `notifications` 表。
- `review_requests` 是 `tasks.status='submitted'` 的任务。
- `impacts_to_check` 是 `impact_items.assessment_status='to_check'`。
- 按时间倒序，限制 20。

### 3.3 Search

`GET /sap-cloud/api/search?q=<text>&project_id=<id>&limit=20`

返回：

```json
{
  "query": "...",
  "total": 12,
  "items": [
    {
      "type": "requirement|task|trunk|artifact|event",
      "id": "req_x",
      "title": "...",
      "subtitle": "...",
      "project_id": "prj_x",
      "href": "/sap-cloud/project/prj_x/...",
      "score": 1
    }
  ]
}
```

要求：

- P0 用 SQL `LIKE`，不引入 FTS5；但接口要预留 `score`。
- 搜索范围：需求原文、任务 purpose、主干 statement/rationale、制品 name、事件 reason。
- 空 query 返回 400 `SEARCH_QUERY_REQUIRED`。
- 限制 20，按类型/时间排序。

### 3.4 Quick Change

`POST /sap-cloud/api/quick-changes`

请求：

```json
{
  "project_id": "prj_x",
  "title": "修一下登录跳转",
  "description": "登录后回到上一页",
  "kind": "bug",
  "actor_id": "act_x",
  "serves_item_ids": ["item_x"],
  "done_when": ["登录后回到上一页"],
  "scope": "登录页与路由",
  "non_scope": "不改认证协议"
}
```

行为：

1. 校验项目、actor、`kind`、`done_when` 非空。
2. 创建 requirement（`raw_text=title + description`，`status=submitted`）。
3. 创建 assessment（`assessed_level=L4`，`proposed_action=accept`，`assessor_type=human`，`assessor_id=actor_id`，必须含“不做”方案）。
4. 创建 decision（`conclusion=accepted`，`final_level=L4`，`confirmed_by=actor_id`，`reason=quick change`）。
5. 创建 task（`status=open`，`purpose=title`，`done_when`，`scope`，`non_scope`，`serves_item_ids`）。
6. 写事件 `quick_change.created`。
7. 返回 `{ requirement, assessment, decision, task }`。

要求：

- 事务：任一步失败回滚。
- 不绕过权威：明确写 `reason=quick change`，UI 标注“快速改动，低影响”。
- 高影响改动不得走此接口；UI 提供“转正式流程”入口。
- 幂等：可选 `command_id`，P0 可不做，但接口预留。

### 3.5 Project workspace manifest

`scripts/init-project-agents.mjs` 在写 `AGENTS.md` 的同时写 `sap.project.json`：

```json
{
  "version": 1,
  "project_id": "prj_x",
  "name": "项目名",
  "repos": [],
  "memory": {
    "registry": "docs/memory-layers.json",
    "profile": "default"
  },
  "agents": []
}
```

要求：

- 已有文件不覆盖。
- `--id` 为空时 `project_id` 为 `null`，并提示后续关联。
- `--repo` 可重复，P0 可只做数组。
- 不写 secrets。

## 4. 前端要求

### Today

- 顶部 4 个指标：需要我处理、受阻、待检查影响、记忆健康。
- 三栏：需要我处理 / 正在推进 / 最近变化。
- 每项可点击跳转。
- 空态、加载态、错误态齐全。
- 不显示原始 ID 长串，用短 ID + 复制。

### Inbox

- 三个分组：通知、待评审、待检查影响。
- 未读计数。
- 标记已读。
- 点击跳转。

### Search

- 顶部搜索框，支持回车/防抖。
- 结果按类型分组，显示标题、副标题、项目、跳转。
- 空结果、错误、加载态。
- 全局导航可进入。

### Quick Change

- 从项目列表/Today 打开对话框。
- 字段：标题、描述、类型、服务主干、完成条件、范围、非范围。
- 提交后显示创建的需求/任务 ID，并跳转任务详情。
- 明确提示“低影响快速通道，不替代正式评估”。

### Actor picker

- 顶部栏显示当前 actor，点击切换。
- 从 `GET /actors?status=active` 读取。
- 选择后写 `localStorage.sap.actorId`。
- Tasks 页不再手工填 worker ID，改用当前 actor。
- 无 actor 时显示“未选择主体”，引导去设置/主体页。

## 5. 验收

- `npm run memory:check` 通过。
- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- 新增 API 有测试；新增页面可深链刷新。
- 不引入 Center/Client 第三方依赖。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 所有写操作失败要可见，不假装成功。
- 建议与已确认状态视觉分离。
- 不把 AI 建议写成已确认。
- 不改 `docs/memory-layers.json` 的层结构。
- 不改 Center 核心状态机。
