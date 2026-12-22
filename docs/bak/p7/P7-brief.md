# P7 契约：工作负载、指派 SLA 与批量改派

> 目标：负责人不仅知道“分给谁”，还能看到“谁已经满了、谁空闲、哪些指派超时没认领”，并能批量改派。  
> 不新增领域对象；在现有 tasks/projects/claims 上扩展。

## 1. 范围

### 做

1. **工作负载视图**：按成员统计已指派、处理中、待评审、指派超时、负载率。
2. **指派 SLA**：项目级 `assignment_sla_hours`，缺省 24；超时任务在列表和工作负载页标红。
3. **批量改派**：批量指派弹窗增加“改派”模式，保留原负责人记录，写 `task.reassigned`。

### 不做

- 不做自动改派。
- 不做跨项目负载。
- 不做实时在线状态（沿用现有 15 分钟凭据窗口）。
- 不新增第三方依赖。

## 2. 数据

`projects` 新增：

- `assignment_sla_hours INTEGER`（1–720，null = 默认 24）

`tasks` 已有：

- `assignee_id` / `assigned_by` / `assigned_at` / `assignment_source`

任务读取新增派生字段：

- `assignment_sla_hours`
- `assignment_due_at`
- `assignment_overdue`

事件：

- `task.assigned`
- `task.reassigned`

## 3. API

### 3.1 工作负载

`GET /sap-cloud/api/workload?project_id=<id>`

返回：

```json
{
  "generated_at": "ISO",
  "project_id": "prj_x",
  "project_name": "项目A",
  "assignment_sla_hours": 24,
  "actors": [
    {
      "actor_id": "act_x",
      "display_name": "A",
      "type": "human",
      "assigned_open": 2,
      "claimed": 1,
      "submitted": 1,
      "overdue_assigned": 1,
      "total_load": 4,
      "capacity": 5,
      "load_ratio": 0.8,
      "load_status": "balanced",
      "last_active": "ISO",
      "overdue_task_ids": ["task_x"]
    }
  ],
  "summary": {
    "actors": 3,
    "overloaded": 1,
    "overdue": 1,
    "unassigned": 2,
    "total_load": 7
  }
}
```

规则：

- `project_id` 必填；项目不存在 404；缺失 400 `WORKLOAD_PROJECT_REQUIRED`。
- 只统计 active 主体。
- `assigned_open`：负责人为本人且 status ∈ open/rework。
- `claimed`：本人 active 认领数。
- `submitted`：负责人为本人且 status=submitted。
- `overdue_assigned`：已指派、仍 open/rework、超过 `assignment_sla_hours`。
- `total_load = assigned_open + claimed + submitted`；容量固定 5；`load_ratio = total_load / 5`。
- `load_status`：>1 超载；≥0.5 饱和；否则空闲。
- `unassigned`：open/rework 且无负责人。

### 3.2 项目指派 SLA

`PATCH /sap-cloud/api/projects/:id`

```json
{ "assignment_sla_hours": 4 }
```

规则：

- 1–720 整数；null 恢复默认 24。
- 与 `review_sla_hours` 独立。
- 写 `project.updated`。

### 3.3 批量改派

`POST /sap-cloud/api/tasks/batch-assign`

```json
{
  "assignments": [
    { "task_id": "task_a", "assignee_id": "act_x" }
  ],
  "assigned_by": "act_y",
  "source": "reassign",
  "reason": "A 请假，转给 B"
}
```

规则：

- 原负责人不同时写 `task.reassigned`，reason 包含原负责人、新负责人与改派原因。
- 原负责人相同则写 `task.assigned`。

## 4. Web

### 4.1 工作负载页

路由 `/project/:id/workload`，项目内导航“工作负载”。

- 4 个指标：成员 / 超载 / 指派超时 / 未指派。
- 表格：成员、类型、已指派、处理中、待评审、指派超时、负载条、状态、最近活跃。
- 点击成员跳到任务工作台并按负责人过滤。
- 显示指派 SLA。

### 4.2 任务列表

- 指派超时任务显示红色“指派超时”标签。
- 批量指派弹窗增加“批量改派”入口与改派原因。

### 4.3 设置

- 评审 SLA 分区增加“指派时限（小时）”，与评审时限一起保存。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 工作负载/指派 SLA/改派有新测试。
- 真实服务冒烟：workload 200、assignment_overdue true、reassign 200、batch reassign 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 归因/负载只做视图，不自动改派。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
