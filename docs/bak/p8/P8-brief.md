# P8 契约：容量配置、负载趋势与指派分析

> 目标：工作负载不仅能看当前，还能看趋势、容量和改派分析，帮助负责人判断“谁连续超载、哪些任务反复改派”。  
> 不新增领域对象；在现有 projects/tasks/claims/submissions/events 上扩展。

## 1. 范围

### 做

1. **项目容量**：`projects.workload_capacity`，默认 5，1–50。
2. **负载趋势**：最近 7/14/30/90 天，按天统计指派/认领/提交/改派。
3. **指派分析**：平均认领耗时、指派超时率、改派次数、改派最多任务。
4. **任务改派次数**：任务列表/详情显示改派次数。

### 不做

- 不做自动改派。
- 不做跨项目负载。
- 不做实时在线状态。
- 不新增第三方依赖。

## 2. 数据

`projects` 新增：

- `workload_capacity INTEGER`（1–50，null = 默认 5）

任务读取新增：

- `reassignment_count`：该任务 `task.reassigned` 事件数

## 3. API

### 3.1 工作负载

`GET /sap-cloud/api/workload?project_id=<id>&days=14`

在 P7 响应上增加：

```json
{
  "capacity": 5,
  "capacity_source": "project|default",
  "trend": [
    { "date": "2026-12-16", "assigned": 2, "claimed": 1, "submitted": 0, "reassigned": 0 }
  ],
  "analytics": {
    "avg_claim_latency_hours": 3.2,
    "overdue_rate": 0.12,
    "reassignment_count": 4,
    "top_reassigned": [
      { "task_id": "task_x", "count": 2, "purpose": "改字号", "assignee_name": "A" }
    ],
    "assigned_total": 20
  }
}
```

规则：

- `days` 默认 14，最大 90。
- `trend` 逐日补 0，长度 = days。
- `avg_claim_latency_hours`：已指派任务首次 owner 认领耗时均值；无样本 null。
- `overdue_rate`：`overdue_assigned / assigned_total`；分母 0 返回 0。
- `top_reassigned`：按 `task.reassigned` 事件数降序，最多 5 条。

### 3.2 项目容量

`PATCH /sap-cloud/api/projects/:id`

```json
{ "workload_capacity": 8 }
```

规则：

- 1–50 整数；null 恢复默认 5。
- 写 `project.updated`。

## 4. Web

### 4.1 工作负载页

- 顶部容量显示。
- 7/14/30/90 天趋势切换。
- CSS 柱状图：指派/认领/提交/改派。
- 指派分析卡：平均认领耗时、超时率、改派次数、已指派任务。
- 改派最多任务列表。

### 4.2 任务列表/详情

- 显示“改派 N 次”标签。

### 4.3 设置

- 增加“工作负载容量”输入，与评审/指派 SLA 一起保存。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 容量/趋势/分析有新测试。
- 真实服务冒烟：workload capacity/trend/analytics 200、PATCH capacity 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 趋势只读，不写事件。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
