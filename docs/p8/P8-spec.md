# P8 需求与 UX 规格：容量、趋势与指派分析

> 状态：P8 实现基线。
> 依据：`docs/p8/P8-brief.md`、`docs/p7/P7-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`。

## 0.1 实现状态

- 项目容量、7/14/30/90 天趋势、认领耗时/超时率/改派分析已落地。
- 工作负载/项目定向测试 13 项通过；全量 `npm test` 578 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：workload capacity/trend/analytics 200、PATCH capacity 200。
- 未完成：容量按角色拆分、跨项目负载、趋势时区本地化、浏览器端 e2e。

## 0. 结论

P8 把工作负载从“当前快照”扩展为“可持续观察”：

1. **容量可配置**：不同项目/团队不必都按 5 人算。
2. **趋势可观察**：最近 7/14/30/90 天的指派、认领、提交、改派。
3. **分析可行动**：平均认领耗时、超时率、改派次数、改派最多任务。

## 1. 用户故事

### US-C1｜容量配置
作为负责人，我希望按项目设置工作负载容量，以便不同团队有不同承载能力。

- AC-C1-1：项目可配置 `workload_capacity`，1–50，默认 5。
- AC-C1-2：工作负载页显示容量与来源。
- AC-C1-3：负载率按项目容量计算。

### US-C2｜趋势
作为负责人，我希望看到最近一段时间的指派/认领/提交/改派趋势，以便判断负载是否在上升。

- AC-C2-1：支持 7/14/30/90 天。
- AC-C2-2：每天显示四类计数。
- AC-C2-3：空数据补 0。

### US-C3｜指派分析
作为负责人，我希望看到平均认领耗时、超时率、改派次数和改派最多任务，以便发现流程问题。

- AC-C3-1：平均认领耗时只统计已指派且已认领的任务。
- AC-C3-2：超时率 = 超时指派 / 已指派任务。
- AC-C3-3：改派最多任务按 `task.reassigned` 事件数排序。

## 2. 口径

| 字段 | 定义 |
|---|---|
| `capacity` | 项目 `workload_capacity`，缺省 5 |
| `trend[].assigned` | 当天 `tasks.assigned_at` 的任务数 |
| `trend[].claimed` | 当天 `claims.claimed_at` 的认领数 |
| `trend[].submitted` | 当天 `submissions.submitted_at` 的提交数 |
| `trend[].reassigned` | 当天 `task.reassigned` 事件数 |
| `avg_claim_latency_hours` | 首次 owner 认领 - 指派时间，均值 |
| `overdue_rate` | overdue_assigned / assigned_total |
| `top_reassigned` | 按改派事件数降序，最多 5 |

## 3. 验收

- 工作负载页显示容量、趋势、分析。
- 任务列表/详情显示改派次数。
- 设置页可配置容量。
- 全量测试、e2e、web build、memory check 通过。

## 4. 已知边界

- 趋势按 UTC 日期分组。
- 容量不按角色拆分。
- 不自动改派。
- 不读 Git 作者。
