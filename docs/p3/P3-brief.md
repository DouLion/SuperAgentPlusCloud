# P3 契约：Review SLA 设置 / 全局评审 / Agent 控制台

> 目标：P2 补齐了评审列表和跨项目视图，P3 让评审 SLA 可配置、评审入口全局化、Agent 状态可运营。  
> 不新增领域对象；在现有 project/review/agent/observability 上扩展。

## 1. 范围

### 做

1. **项目评审 SLA 设置**：项目设置里配置 `review_sla_hours`，后端校验 1–720。
2. **全局评审列表**：`/reviews` 跨项目入口，复用 Review List，支持项目筛选。
3. **Agent 控制台**：Center 主体/在线/卡住/统计聚合；可选 MPAC 摘要。
4. **Review List 收尾**：`include_history` UI、跨项目分页“加载更多”。

### 不做

- 不做实时协同编辑。
- 不做邮件/IM 通知。
- 不做完整 IDE diff 或行级评论。
- 不做多租户/SSO。
- 不做 MPAC 写入（只读摘要）。
- 不新增 Center/Client 第三方依赖。

## 1.1 P3 决策（已拍板）

| 编号 | 决策 |
|---|---|
| PQ1 | `PATCH /projects/:id` 只允许 `review_sla_hours`；其他字段 400 `PROJECT_FIELD_READONLY` |
| PQ2 | `project.update` 加入 HUMAN_ONLY；owner/direction 可执行 |
| PQ3 | 事件 actor 取认证主体，不取 body |
| PQ4 | `review_overdue` 使用项目 `review_sla_hours`，缺省 24h |
| PQ5 | MPAC 只允许 loopback ws/wss；错误统一 `MPAC_UNAVAILABLE`，不透出原始错误 |
| PQ6 | `stuck` 增加 `age_seconds`、`project_name`、`detail` |
| PQ7 | 全局评审默认 `project_id=all`、`status=awaiting`、`sort=sla` |
| PQ8 | Review List `include_history` UI 与跨项目“加载更多”P3 一起做 |
| PQ9 | Agent 控制台只读；管理动作另开入口 |
| PQ10 | P3 不做多租户/SSO、不做 MPAC 写入 |

## 2. 文件分工

| Agent | 负责文件 |
|---|---|
| req-p3 | `docs/p3/*` |
| backend-sla | `center/src/db/projects.mjs`、`center/src/http/routes/projects.mjs`、`center/test/projects.test.mjs` |
| backend-agents | `center/src/db/agents.mjs`、`center/src/http/routes/agents.mjs`、`center/test/agents.test.mjs` |
| frontend-sla | `web/src/views/Settings.vue`、`web/src/api.js` |
| frontend-global-reviews | `web/src/views/Reviews.vue`、`web/src/views/GlobalReviews.vue`、`web/src/router.js`、`web/src/nav.js` |
| frontend-agents | `web/src/views/Agents.vue` |
| lead | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步 |

## 3. Project SLA API

`PATCH /sap-cloud/api/projects/:id`

请求：

```json
{ "review_sla_hours": 24 }
```

规则：

- `review_sla_hours` 整数 1–720；`null` 表示恢复默认 24。
- 项目不存在 404 `PROJECT_NOT_FOUND`。
- 非法值 400 `PROJECT_SLA_INVALID`。
- 返回完整 project 行。
- 写事件 `project.updated`，reason 说明变更字段。

## 4. Agent Overview API

`GET /sap-cloud/api/agents/overview?project_id=<id|all>`

返回：

```json
{
  "generated_at": "ISO",
  "scope": "all|project",
  "actors": [{ "actor_id": "act_x", "display_name": "...", "type": "human", "status": "active", "is_online": true, "last_seen": "ISO" }],
  "stuck": [{ "task_id": "task_x", "project_id": "prj_x", "purpose": "...", "status": "claimed", "reason": "lease_expiring", "age_hours": 3.2 }],
  "stats": { "actors": 3, "online": 2, "stuck": 1, "open_tasks": 5, "submitted_tasks": 1 },
  "mpac": { "configured": false, "reason": "MPAC_SIDECAR_URL not set" }
}
```

规则：

- `project_id=all` 跨项目；单项目只该项目；项目不存在 404。
- `actors` 只 active；`is_online` 用现有 observability 口径。
- `stuck` 复用 `stuckTasks`，最多 50 条。
- `mpac`：若设置 `MPAC_SIDECAR_URL`，尝试 WebSocket `SESSION_SUMMARY`；失败返回 `{configured:true, available:false, error}`；未设置返回 `{configured:false}`。不写 MPAC。
- 只读；不写 events。

## 5. Global Review List

路由 `/reviews`，复用 `Reviews.vue` 的 `global` 模式：

- 默认 `project_id=all`。
- 项目筛选、状态、提交人、SLA 排序。
- 点击行进入 `/project/:id/review/:submissionId`。
- 全局导航“评审”入口。

## 6. Review List 收尾

- `include_history=1` 开关：显示“包含历史提交”。
- 跨项目分页“加载更多”：`offset` 累加，`has_more` 控制。
- 保留 `sort=sla|submitted_at`。

## 7. 前端要求

### Settings

- 项目选择器 + `review_sla_hours` 输入。
- 保存调用 `PATCH /projects/:id`。
- 显示当前值、默认 24、范围 1–720。
- 成功/失败提示；失败保留输入。

### Agents

- 顶部 4 个指标：主体、在线、卡住、待评审。
- 三个标签：主体 / 卡住 / 统计。
- 主体显示类型、状态、在线、最后活动。
- 卡住显示任务、项目、原因、等待时长。
- 统计显示 open/submitted/actors/online。
- MPAC 摘要：未配置显示“未配置 MPAC_SIDECAR_URL”；配置失败显示错误；成功显示参与者/冲突数。

### Global Reviews

- 复用 Review List 表格/卡片。
- 项目筛选默认“全部项目”。
- 深链 `?project_id=all&status=&submitter=&sort=`。

## 8. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- Project SLA / Agent Overview / Global Reviews 有新测试。
- 真实服务冒烟：`PATCH /projects/:id` 200、`GET /agents/overview` 200、`GET /reviews?project_id=all` 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 9. 约束

- 中文 UI 文案。
- 建议与确认分离。
- 不把 AI 建议写成已确认。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
