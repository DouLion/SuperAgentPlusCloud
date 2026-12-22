# P6 契约：任务指派、归因建议与简单任务自行修改

> 目标：会议后批量拆分改动时，能按“上次谁做的”建议负责人，并支持逐项指定；简单任务允许负责人自行修改说明与完成条件。  
> 不新增领域对象；在现有 tasks/claims/submissions 上扩展。

## 1. 范围

### 做

1. **任务负责人**：`tasks.assignee_id`，指派不等于认领。
2. **批量指派**：一次选多个任务，统一指派或逐项指定。
3. **归因建议**：按本任务、同需求、同主干、同关注点、同路径的历史提交/认领推荐负责人。
4. **简单任务**：`is_simple` + `simple_change`，负责人可自行修改目的、范围、完成条件。

### 不做

- 不做自动认领（指派后仍需本人认领）。
- 不做跨项目归因。
- 不做 AI 自动决策；归因只是建议。
- 不新增第三方依赖。

## 2. 数据

`tasks` 新增：

- `assignee_id TEXT`
- `assigned_by TEXT`
- `assigned_at TEXT`
- `assignment_source TEXT`（manual / batch / attribution / created）
- `is_simple INTEGER NOT NULL DEFAULT 0`
- `simple_change TEXT`
- `updated_at TEXT`

索引：`idx_tasks_assignee`。

事件：`task.assigned`、`task.updated`。

## 3. API

### 3.1 指派

`POST /sap-cloud/api/tasks/:id/assign`

```json
{ "assignee_id": "act_x", "assigned_by": "act_y", "source": "manual" }
```

规则：任务存在；负责人存在；写 `task.assigned`；返回完整任务行。

### 3.2 批量指派

`POST /sap-cloud/api/tasks/batch-assign`

```json
{
  "assignments": [
    { "task_id": "task_a", "assignee_id": "act_x" },
    { "task_id": "task_b", "assignee_id": "act_y" }
  ],
  "assigned_by": "act_z",
  "source": "batch"
}
```

规则：最多 100 条；单条失败不阻断其他；返回 `{assigned, failed, items}`。

### 3.3 归因建议

`GET /sap-cloud/api/tasks/:id/attribution`

`POST /sap-cloud/api/tasks/attribution`

```json
{ "task_ids": ["task_a", "task_b"] }
```

返回：

```json
{
  "task_id": "task_a",
  "current_assignee_id": null,
  "candidates": [
    {
      "actor_id": "act_x",
      "display_name": "A",
      "type": "human",
      "score": 8,
      "reasons": ["本任务提交", "同路径提交"],
      "last_at": "ISO"
    }
  ],
  "suggested": { "actor_id": "act_x" }
}
```

评分：本任务提交 +5；本任务认领 +3；同需求提交 +3；同需求认领 +2；同主干提交 +2；同路径提交 +2；同关注点提交 +1。按分数、最近时间排序，最多 8 条。

### 3.4 简单任务自行修改

`PATCH /sap-cloud/api/tasks/:id`

```json
{
  "actor_id": "act_x",
  "purpose": "把字号从 14 改为 16",
  "scope": "登录页",
  "non_scope": "认证协议",
  "done_when": ["字号为 16px", "颜色为 #111"],
  "simple_change": "font-size: 14px -> 16px；color: #333 -> #111",
  "is_simple": true,
  "assignee_id": "act_x"
}
```

规则：

- 简单任务：负责人或创建人可改。
- 非简单任务：只有创建人可改。
- 写 `task.updated`；返回完整任务行。

### 3.5 列表

`GET /sap-cloud/api/tasks?project_id=&assignee_id=`

返回 `assignee_name`；支持按负责人过滤。

## 4. Web

### 4.1 任务列表

- 显示负责人、简单任务标签。
- 按负责人筛选（含“未指派”）。
- 多选任务 → 批量指派。
- 批量指派弹窗：每条任务显示建议负责人与理由，可统一指派或逐项改。

### 4.2 任务详情

- 显示负责人、指派按钮。
- “负责人建议”面板：Top 候选、理由、分数。
- “快速修改”弹窗：简单任务可改目的、范围、完成条件、简单改动说明。

### 4.3 快速改动

- 增加“简单任务”开关与“简单改动”说明。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 任务指派/批量指派/归因/简单修改有新测试。
- 真实服务冒烟：assign 200、batch-assign 200、attribution 200、PATCH 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 归因只出建议，不自动改派。
- 指派不等于认领。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
