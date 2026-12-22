# P9 需求与 UX 规格：跨项目负载总览

> 状态：P9 实现基线。
> 依据：`docs/p9/P9-brief.md`、`docs/p8/P8-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`。

## 0.1 实现状态

- 跨项目总览 API、全局页、全局导航已落地。
- overview 定向测试 3 项通过；全量 `npm test` 581 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：`/workload/overview?days=7` 返回 200，totals/projects 正常。
- 修复旧库迁移缺陷：`idx_tasks_assignee` 改为补列后创建，避免旧库启动报 `no such column: assignee_id`。
- 未完成：浏览器端 e2e（P10 已补时区本地化与角色容量）。

## 0. 结论

P9 把 P8 的单项目负载分析提升为跨项目视角：

1. **一屏看全局**：所有项目的容量占用与超载情况集中展示。
2. **口径一致**：复用 P8 的容量、负载率、超时、改派定义。
3. **可下钻**：点击项目进入项目内工作负载页。

## 1. 用户故事

### US-O1｜跨项目总览
作为负责人，我希望在一个页面看到所有项目的负载，以便快速发现哪个项目超载。

- AC-O1-1：全局页展示所有 active 项目的容量、负载率、超时、改派。
- AC-O1-2：按负载率降序，超载项目排前。
- AC-O1-3：支持 7/14/30/90 天切换与深链。

### US-O2｜汇总
作为负责人，我希望看到全局汇总，以便判断整体承载压力。

- AC-O2-1：汇总项目数、总容量、总负载、超载项目数。
- AC-O2-2：无项目时汇总全 0，不报错。

## 2. 口径

| 字段 | 定义 |
|---|---|
| `capacity` | 项目 `workload_capacity`，缺省 5 |
| `total_load` | 已指派 + 处理中 + 待评审 |
| `load_ratio` | `total_load / capacity`，保留 2 位 |
| `load_status` | `>1` 超载；`>=0.5` 饱和；否则空闲 |
| `overdue_total` | 指派超时任务数（SLA 口径同 P8） |
| `reassignment_total` | `task.reassigned` 事件数 |
| `overloaded_actors` | 项目内超载成员数 |

## 3. 验收

- 全局页 `/workload` 可访问，深链 `?days=30` 生效。
- 项目列表按负载率降序。
- 点击项目跳转项目内工作负载页。
- 全量测试、e2e、web build、memory check 通过。

## 4. 已知边界

- 只统计 active 项目。
- 趋势按 UTC 日期分组（同 P8）。
- 不做跨项目自动改派。
- 不做角色维度容量拆分。
