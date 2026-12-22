# P5 契约：真实使用反馈闭环

> 目标：让 SAP 自己也能被反馈。用户随手提 bug/建议，项目能收集、分诊、转需求、看趋势，用真实使用反哺产品。  
> 不新增领域对象之外的复杂流程；反馈是 Center 业务记录，不是公共记忆。

## 1. 背景与原则

- 内部研究使用，周期可达两年；需求不是“交接”，而是“持续贴合实际使用”。
- 反馈入口必须足够低摩擦：Web 右下角浮标、页面内按钮、CLI、MCP 都能提。
- 反馈必须带上下文：项目、页面 URL、当前主体、浏览器、应用版本、来源。
- 反馈必须可分诊：新反馈 → 分诊 → 接受/拒绝/重复 → 已实现/关闭。
- 反馈必须能转需求：接受后一键转为 Center 需求，保留来源与证据。
- 反馈必须可统计：按类型/状态/严重度/页面/来源/时间趋势。
- AI 只出草稿；反馈转需求是用户动作，不自动确认。
- 公共记忆仍只通过 MCP 维护；反馈不写入 EntireContext。

## 1.1 P5 决策（已拍板）

| 编号 | 决策 |
|---|---|
| PQ1 | 反馈提交/分诊/转需求都解析认证主体；有 token 时 actor 以 token 为准，body 不能伪造 |
| PQ2 | POST 拒绝客户端 status/linked_*/triaged_*/created_at/feedback_id，400 `FEEDBACK_FIELD_FORBIDDEN` |
| PQ3 | 无项目反馈仍保留记录；事件时间线暂不写（events.project_id 非空约束） |
| PQ4 | 列表 total 按当前 status 过滤重算；counts 仍为全状态分布 |
| PQ5 | 转需求幂等：已有 linked_requirement_id 直接返回原需求；rejected/duplicate/closed 禁止转 |
| PQ6 | 关联需求/任务必须存在且同项目，否则 400 `FEEDBACK_LINK_INVALID` |
| PQ7 | tags 最多 10 个、每个 1–40 字；attachments 最多 10 个、每个 ≤500 字 |
| PQ8 | 反馈页全局导航；右下角浮标任何页面可提 |
| PQ9 | P5 不做附件上传、不做 client_token 幂等、不做多租户/SSO |

## 2. 数据模型

新增表 `feedback_items`：

```sql
CREATE TABLE IF NOT EXISTS feedback_items (
  feedback_id TEXT PRIMARY KEY,
  project_id TEXT,
  actor_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('bug','feature','improvement','question','praise')),
  title TEXT NOT NULL,
  body TEXT,
  expected TEXT,
  actual TEXT,
  steps TEXT,
  page_url TEXT,
  browser TEXT,
  app_version TEXT,
  severity TEXT NOT NULL DEFAULT 'normal' CHECK (severity IN ('low','normal','high','critical')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','triaged','accepted','rejected','duplicate','implemented','closed')),
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','cli','mcp','api')),
  tags TEXT NOT NULL DEFAULT '[]',
  attachments TEXT NOT NULL DEFAULT '[]',
  linked_requirement_id TEXT,
  linked_task_id TEXT,
  resolution_note TEXT,
  triaged_by TEXT,
  triaged_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

索引：`project_id`、`status`、`kind`、`created_at`。

事件：复用 `events` 表，`object_type='feedback'`；事件类型 `feedback.created`、`feedback.updated`、`feedback.converted`。

## 3. API

### 3.1 提交反馈

`POST /sap-cloud/api/feedback`

```json
{
  "project_id": "prj_x",
  "actor_id": "act_x",
  "kind": "bug",
  "title": "评审列表加载更多后重复一行",
  "body": "点击加载更多后第 2 页出现第 1 页最后一行",
  "expected": "不重复",
  "actual": "重复一行",
  "steps": "1. 打开评审列表\n2. 点击加载更多",
  "page_url": "/sap-cloud/project/prj_x/reviews",
  "browser": "Chrome 131 / Windows 11",
  "app_version": "0.1.0",
  "severity": "normal",
  "source": "web",
  "tags": ["review-list", "pagination"],
  "attachments": []
}
```

规则：

- `kind` 必填；`title` 必填 1–200；`body` 最长 8000；`steps` 最长 4000。
- `project_id` 可空；非空必须是存在的项目。
- `actor_id` 可空；非空必须是存在的主体。
- `severity` 默认 `normal`；`source` 默认 `web`。
- 写事件 `feedback.created`。
- 返回完整 feedback 行。

### 3.2 列表

`GET /sap-cloud/api/feedback?project_id=&kind=&status=&severity=&actor_id=&q=&limit=&offset=`

返回：

```json
{
  "total": 12,
  "limit": 20,
  "offset": 0,
  "has_more": false,
  "counts": {
    "new": 3,
    "triaged": 2,
    "accepted": 4,
    "rejected": 1,
    "duplicate": 0,
    "implemented": 1,
    "closed": 1,
    "total": 12
  },
  "items": [
    {
      "feedback_id": "fb_x",
      "project_id": "prj_x",
      "project_name": "项目A",
      "actor_id": "act_x",
      "actor_name": "张三",
      "kind": "bug",
      "title": "评审列表加载更多后重复一行",
      "severity": "normal",
      "status": "new",
      "source": "web",
      "page_url": "/sap-cloud/project/prj_x/reviews",
      "tags": ["review-list"],
      "linked_requirement_id": null,
      "linked_task_id": null,
      "created_at": "ISO",
      "updated_at": "ISO"
    }
  ]
}
```

规则：

- `project_id` 省略或 `all` = 跨项目；单项目只该项目；项目不存在 404。
- `q` 搜 title/body/expected/actual/steps。
- `limit` 默认 20、最大 50；`offset` 上限 1000。
- `counts` 不受 status 过滤影响，受 project/kind/severity/actor/q 影响。
- 按 `created_at DESC, feedback_id DESC`。

### 3.3 详情

`GET /sap-cloud/api/feedback/:id`

返回完整行 + `events[]` + `project_name` + `actor_name` + `linked_requirement` + `linked_task`。

### 3.4 分诊

`PATCH /sap-cloud/api/feedback/:id`

```json
{
  "status": "accepted",
  "severity": "high",
  "resolution_note": "确认是分页 offset 边界问题",
  "linked_requirement_id": "req_x",
  "linked_task_id": "task_x",
  "actor_id": "act_x"
}
```

规则：

- `status` 必须是 7 值之一；`severity` 必须是 4 值之一。
- `actor_id` 必填且必须是存在的主体；写事件 `feedback.updated`。
- 允许 `status` 任意合法值；不强制状态机，但 UI 建议 new→triaged→accepted/rejected/duplicate→implemented→closed。
- 返回完整行。

### 3.5 转需求

`POST /sap-cloud/api/feedback/:id/convert`

```json
{
  "actor_id": "act_x",
  "project_id": "prj_x",
  "kind": "bug",
  "raw_text": "评审列表加载更多后重复一行"
}
```

规则：

- 反馈必须存在；`project_id` 默认取反馈的 project_id；必须存在。
- 创建需求：`raw_text`、`kind`、`author`、`source_ref` 指向 feedback。
- 更新反馈：`linked_requirement_id`、`status='accepted'`（若当前是 new/triaged）。
- 写事件 `feedback.converted`。
- 返回 `{feedback, requirement}`。

### 3.6 统计

`GET /sap-cloud/api/feedback/stats?project_id=&days=14`

返回：

```json
{
  "generated_at": "ISO",
  "scope": "all|project",
  "counts": { "new": 3, "triaged": 2, "accepted": 4, "rejected": 1, "duplicate": 0, "implemented": 1, "closed": 1, "total": 12 },
  "by_kind": { "bug": 6, "feature": 3, "improvement": 2, "question": 1, "praise": 0 },
  "by_severity": { "low": 1, "normal": 7, "high": 3, "critical": 1 },
  "by_source": { "web": 9, "cli": 2, "mcp": 1, "api": 0 },
  "by_page": [{ "page_url": "/sap-cloud/project/prj_x/reviews", "count": 4 }],
  "trend": [{ "date": "2026-12-09", "count": 1 }]
}
```

规则：

- 只读；不写 events。
- `days` 默认 14，最大 90。
- `by_page` 最多 20 条，按 count 降序。
- 空数据返回 0/空数组。

## 4. Web UI

### 4.1 全局反馈入口

- 右下角浮标“反馈”，任何页面可点。
- 打开对话框，自动带入：当前项目、当前主体、当前页面 URL、浏览器、应用版本。
- 字段：类型、标题、详细描述、期望、实际、复现步骤、严重度、标签。
- 提交成功提示；失败保留输入。

### 4.2 反馈与迭代页

路由 `/feedback`，全局导航“反馈与迭代”。

- 顶部统计：新反馈/待分诊/已接受/已实现/已关闭；按类型统计。
- 筛选：项目、类型、状态、严重度、关键词。
- 列表：标题、类型、状态、严重度、项目、提交人、页面、时间、关联需求/任务。
- 详情抽屉：完整内容、上下文、事件、分诊表单、转需求按钮。
- 分诊：状态、严重度、处理说明、关联需求/任务。
- 转需求：选择项目、类型，确认后创建需求并回填链接。
- 空/加载/错误态；中文文案；短 ID。

### 4.3 反馈趋势

- 反馈页显示 14 天趋势（简单柱状/折线）。
- 按页面 Top 5、按来源分布。
- 不引入图表库；用 CSS 柱状图。

## 5. CLI

```powershell
sap feedback --kind bug --title "..." --body "..." --project-id prj_x --page-url /sap-cloud/...
sap feedback list --status new
sap feedback show fb_x
sap feedback convert fb_x --project-id prj_x
```

## 6. MCP

新增工具：

- `sap_create_feedback`：写工具，必须 Bearer + `command_id`。
- `sap_list_feedback`：只读工具，最多 20 条。

工具总数从 16 变为 18。

## 7. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 反馈后端/CLI/MCP 有新测试。
- 真实服务冒烟：POST /feedback 201、GET /feedback 200、PATCH /feedback/:id 200、POST /feedback/:id/convert 201、GET /feedback/stats 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 8. 约束

- 中文 UI 文案。
- 反馈不写入 EntireContext；公共记忆仍只通过 MCP。
- 不自动把反馈变成已确认需求；转需求必须用户确认。
- 不引入第三方依赖。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
