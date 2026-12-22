# P7 需求与 UX 规格：工作负载与批量改派

> 状态：P7 实现基线。
> 依据：`docs/p7/P7-brief.md`、`docs/p6/P6-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`。

## 0.1 实现状态

- 工作负载视图、项目指派 SLA、批量改派已落地。
- 工作负载定向测试 3 项通过；全量 `npm test` 576 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：workload 200、assignment_overdue true、reassign 200、batch reassign 200。
- 未完成：容量项目级配置、跨项目负载、自动改派、浏览器端 e2e。

## 0. 结论

P7 解决“分给谁”之后的三个问题：

1. **谁满了**：工作负载页按成员显示已指派、处理中、待评审、负载率。
2. **谁超时**：项目级指派 SLA，超过阈值仍未认领的任务标红。
3. **怎么换人**：批量改派保留原负责人记录，写 `task.reassigned`，可填原因。

## 1. 用户故事

### US-W1｜看懂负载
作为负责人，我希望一眼看出谁超载、谁空闲，以便把新任务分给合适的人。

- AC-W1-1：工作负载页显示成员、已指派、处理中、待评审、超时、负载条。
- AC-W1-2：负载 > 容量显示“超载”，≥50% 显示“饱和”，否则“空闲”。
- AC-W1-3：点击成员跳到任务工作台并按负责人过滤。

### US-W2｜指派 SLA
作为负责人，我希望指派超过一定时间还没认领的任务被标出来，以便及时催办或改派。

- AC-W2-1：项目可配置 `assignment_sla_hours`，默认 24。
- AC-W2-2：任务列表显示“指派超时”。
- AC-W2-3：工作负载页统计 `overdue_assigned`。

### US-W3｜批量改派
作为负责人，我希望批量把任务从 A 改派给 B，并保留原因，以便人员变动时快速调整。

- AC-W3-1：任务列表多选后可“批量改派”。
- AC-W3-2：改派弹窗可填原因。
- AC-W3-3：原负责人不同写 `task.reassigned`，reason 包含原/新负责人与原因。
- AC-W3-4：单条失败不阻断其他。

## 2. 负载口径

| 字段 | 定义 |
|---|---|
| `assigned_open` | 负责人为本人，status ∈ open/rework |
| `claimed` | 本人 active 认领数 |
| `submitted` | 负责人为本人，status=submitted |
| `overdue_assigned` | 已指派、仍 open/rework、超过项目指派 SLA |
| `total_load` | assigned_open + claimed + submitted |
| `capacity` | 固定 5 |
| `load_ratio` | total_load / capacity |
| `load_status` | >1 超载；≥0.5 饱和；否则空闲 |

## 3. 线框

```text
工作负载   成员 4   超载 1   指派超时 2   未指派 3
成员      已指派  处理中  待评审  指派超时  负载        状态
A         2       1       1       1        4/5 ▓▓▓▓░   饱和
B         0       0       0       0        0/5 ░░░░░   空闲
C         3       2       0       0        5/5 ▓▓▓▓▓   超载
```

## 4. 验收

- 工作负载页 200，缺 project_id 400，项目不存在 404。
- 指派超时任务 `assignment_overdue=true`。
- 改派写 `task.reassigned`，reason 包含原因。
- 批量改派支持逐项不同负责人。
- 全量测试、e2e、web build、memory check 通过。

## 5. 已知边界

- 容量固定 5，暂不支持项目级配置。
- 负载不跨项目。
- 不自动改派。
- 不读 Git 作者，只读 Center 记录。
