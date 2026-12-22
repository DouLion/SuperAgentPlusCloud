# P9 契约：跨项目负载总览

> 目标：负责人不用逐个点进项目，就能在一个视图里看到所有项目的容量占用、超载、超时与改派。  
> 不新增领域对象；复用 P7/P8 的 workload 口径。

## 1. 范围

### 做

1. **跨项目总览 API**：`GET /sap-cloud/api/workload/overview?days=14`。
2. **全局页**：`/sap-cloud/workload`，展示所有项目的容量、负载率、超时、改派。
3. **全局导航**：「运行」组增加「跨项目负载」入口。
4. **深链**：`?days=7|14|30|90`。

### 不做

- 不做跨项目自动改派。
- 不做实时推送。
- 不做角色维度容量拆分（P8 遗留）。
- 不改单项目工作负载页。
- 不新增第三方依赖。

## 2. 数据

不新增表/列；只读 `projects`、`tasks`、`claims`、`submissions`、`events`。

## 3. API

`GET /sap-cloud/api/workload/overview?days=14`

```json
{
  "generated_at": "2026-12-22T13:00:00.000Z",
  "days": 14,
  "totals": {
    "projects": 3,
    "capacity": 15,
    "total_load": 25,
    "assigned_total": 20,
    "overdue_total": 2,
    "reassignment_total": 4,
    "unassigned_total": 3,
    "overloaded_projects": 1
  },
  "projects": [
    {
      "project_id": "prj_x",
      "project_name": "示例项目",
      "capacity": 5,
      "capacity_source": "project",
      "assignment_sla_hours": 24,
      "total_load": 10,
      "load_ratio": 2.0,
      "load_status": "overloaded",
      "assigned_total": 8,
      "overdue_total": 1,
      "reassignment_total": 2,
      "overloaded_actors": 1,
      "unassigned": 0,
      "trend": [
        { "date": "2026-12-16", "assigned": 2, "claimed": 1, "submitted": 0, "reassigned": 0 }
      ]
    }
  ]
}
```

规则：

- `days` 默认 14，最大 90。
- 只统计 `status='active'` 的项目。
- `projects` 按 `load_ratio` 降序，超载在前；同值按 `project_id` 升序。
- `load_status`：`load_ratio > 1` 超载；`>= 0.5` 饱和；否则空闲。
- 无项目时 `totals` 全 0，`projects` 为空数组。

## 4. Web

### 4.1 全局页 `/workload`

- 顶部汇总卡：项目数、总容量、总负载、超载项目。
- 7/14/30/90 天切换，与深链同步。
- 项目列表：项目名、容量、负载率进度条、超时、改派、状态标签。
- 点击项目跳项目内工作负载页。

### 4.2 全局导航

- 「运行」组增加「跨项目负载」。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- overview 有新测试（多项目汇总、排序、days 边界）。
- 真实服务冒烟：overview 200。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 只读，不写事件。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
