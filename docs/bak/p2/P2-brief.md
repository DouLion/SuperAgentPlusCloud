# P2 契约：Review List / Cross-Project Today / Memory Deep Links

> 目标：P1 把评审和记忆变成界面，P2 让它们“找得到、跨项目、点得进去”。  
> 不新增领域对象；在现有 submission/review/today/inbox/memory 上扩展。

## 1. 范围

### 做

1. **Review List**：项目级待评审/已评审列表，按状态、提交人、时间筛选，显示 SLA。
2. **Cross-Project Today**：`project_id=all` 聚合所有项目，显示项目摘要 + 跨项目待办。
3. **Cross-Project Inbox**：通知/待评审/影响按项目筛选，支持“全部项目”。
4. **Memory Deep Links**：Trunk/Requirement/Task 页面消费 `?item=` / `?focus=`，滚动并高亮目标。
5. **Review 导航**：项目内新增“评审工作台”入口。

### 不做

- 不做实时协同编辑。
- 不做邮件/IM 通知。
- 不做完整 IDE diff 或行级评论。
- 不做多租户/SSO。
- 不新增 Center/Client 第三方依赖。

## 1.1 P2 决策（已拍板）

| 编号 | 决策 |
|---|---|
| PQ1 | Review List 行集用提交维度（每个任务最新提交），不是任务 status=submitted |
| PQ2 | 不按项目成员过滤读，与 P0 一致 |
| PQ3 | Review List 支持 `project_id=all` |
| PQ4 | SLA 阈值项目级可配置，缺省 24h |
| PQ5 | SLA 按自然小时 |
| PQ6 | `?focus=` 固定枚举：RequirementDetail `original\|assessment\|decision\|tasks`；TaskDetail `purpose\|claims\|submissions\|review\|done_when` |
| PQ7 | `?item=` 登记进 `docs/08 §3` |
| PQ9 | Inbox `projects` 摘要必返 |
| PQ10 | Review List 默认 `sort=sla` |
| PQ11 | 已评审行显示评审人 |
| PQ12 | `scope_project_id IS NULL` 归入 `[未归属]` |
| PQ13 | P2 不做 `include_history` |
| PQ14 | P2 不做按提交人聚合 |
| PQ15 | 深链提供“再次定位”按钮 |

## 2. 文件分工

| Agent | 负责文件 |
|---|---|
| req-p2 | `docs/p2/*` |
| backend-review-list | `center/src/db/reviews.mjs`、`center/src/http/routes/reviews.mjs`、`center/test/reviews.test.mjs` |
| backend-cross-project | `center/src/db/today.mjs`、`center/src/db/inbox.mjs`、`center/test/today.test.mjs`、`center/test/inbox.test.mjs` |
| frontend-review-list | `web/src/views/Reviews.vue`、`web/src/api.js`、`web/src/router.js`、`web/src/nav.js` |
| frontend-cross-project | `web/src/views/Today.vue`、`web/src/views/Inbox.vue` |
| frontend-memory-links | `web/src/views/Trunk.vue`、`web/src/views/RequirementDetail.vue`、`web/src/views/TaskDetail.vue` |
| lead | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步 |

## 3. Review List API

`GET /sap-cloud/api/reviews?project_id=<id>&status=awaiting|confirmed|rejected|needs_info&submitter=<id>&limit=20&offset=0`

返回：

```json
{
  "total": 12,
  "limit": 20,
  "offset": 0,
  "has_more": false,
  "items": [
    {
      "submission_id": "sub_x",
      "task_id": "task_x",
      "project_id": "prj_x",
      "project_name": "项目A",
      "task_purpose": "修复登录跳转",
      "requirement_id": "req_x",
      "submitter": "act_x",
      "submitted_at": "ISO",
      "status": "awaiting|confirmed|rejected|needs_info",
      "review_conclusion": null,
      "review_reason": null,
      "reviewed_at": null,
      "age_hours": 3.5,
      "sla_breached": false
    }
  ]
}
```

规则：

- `status=awaiting`：任务 `submitted` 且最新提交没有 review。
- `confirmed/rejected/needs_info`：最新 review 的 conclusion。
- `project_id` 必填；`project_id=all` 时跨项目。
- `sla_breached`：awaiting 且 submitted_at 早于 24 小时。
- 按 submitted_at DESC, submission_id DESC。
- 项目不存在 404 `PROJECT_NOT_FOUND`；status 非法 400 `REVIEW_STATUS_INVALID`。

## 4. Cross-Project Today

`GET /sap-cloud/api/today?project_id=all&actor_id=<id>&limit=20`

在现有响应上增加：

```json
{
  "scope": "all",
  "projects": [
    { "project_id": "prj_x", "name": "项目A", "counts": { "needs_you": 2, "blocked": 0, "impacts_to_check": 1, "memory_health": 0 } }
  ]
}
```

规则：

- `project_id=all` 时聚合所有 active 项目；`counts` 为各项目求和。
- 每个 item 必须带 `project_id` 和 `project_name`。
- 不 N+1：项目列表一次查询，项目内聚合批量查询。
- 项目不存在 404 `PROJECT_NOT_FOUND`。
- 单项目行为保持不变。

## 5. Cross-Project Inbox

`GET /sap-cloud/api/inbox?actor_id=<id>&project_id=all|prj_x&unread=1&limit=20`

规则：

- `project_id=all` 时通知/待评审/影响跨项目；每个 item 带 `project_id`/`project_name`。
- `project_id=prj_x` 时只该项目。
- 通知仍只按 actor 过滤；`unread` 只过滤通知。
- 返回 `projects` 摘要（可选）。
- 项目不存在 404 `PROJECT_NOT_FOUND`。

## 6. Memory Deep Links

### Trunk

`GET /sap-cloud/project/:id/trunk?item=<item_id>&quality=gap`

- 页面加载后滚动到对应条目并高亮 3 秒。
- `quality=gap` 时只显示有缺口的条目（或高亮缺口）。
- 无匹配时显示“未找到该主干条目”。

### RequirementDetail

`?focus=decision` → 滚动到决定区块并高亮。

### TaskDetail

`?focus=done_when` → 滚动到完成条件区块并高亮。

## 7. 前端要求

### Review List

- 路由 `/project/:id/reviews`，项目内导航“评审工作台”。
- 表格/卡片：任务、需求、提交人、提交时间、等待时长、SLA、状态、操作。
- 筛选：状态、提交人；跨项目时显示项目。
- 点击行进入 Review Workspace。
- 空/加载/错误态；深链 `?status=&submitter=`。

### Cross-Project Today

- 项目选择器增加“全部项目”。
- 全部项目时显示项目摘要卡 + 跨项目待办；每个 item 显示项目名。
- 保留单项目行为。

### Cross-Project Inbox

- 增加项目筛选（全部/单项目）。
- 每行显示项目名。
- 保留通知/待评审/影响三组。

### Memory Deep Links

- 三个页面消费 query，滚动+高亮；无匹配提示。
- 高亮 3 秒后淡出，不改变 URL。

## 8. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- Review List / Cross-Project Today / Cross-Project Inbox 有新测试。
- 真实服务冒烟：reviews 200、today?project_id=all 200、inbox?project_id=all 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 9. 约束

- 中文 UI 文案。
- 建议与确认分离。
- 不把 AI 建议写成已确认。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
