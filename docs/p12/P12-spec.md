# P12 需求与 UX 规格：跨项目负载按角色容量排序

> 状态：P12 实现基线。
> 依据：`docs/p12/P12-brief.md`、`docs/p11/P11-spec.md`、`AGENTS.md`。

## 0.1 实现状态

- overview 返回角色容量合计/最大值，支持 `sort=capacity`。
- 跨项目页增加排序切换，深链同步。
- 全量 `npm test` 588 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：`sort=capacity` 返回 200，按 `role_capacity_total` 降序。

## 0. 结论

负责人不只看负载率，也能按角色容量配置排序，快速发现容量配置最高的项目。

## 1. 用户故事

### US-S1｜按角色容量排序
作为负责人，我希望跨项目页按角色容量合计排序，以便比较容量配置。

- AC-S1-1：支持 `sort=load|capacity`。
- AC-S1-2：容量相同按负载率、项目 ID 稳定排序。
- AC-S1-3：前端切换与深链同步。

## 2. 口径

| 字段 | 定义 |
|---|---|
| `role_capacity_total` | 项目已配置角色容量之和 |
| `role_capacity_max` | 项目已配置角色容量最大值 |
| `sort` | load（默认）/ capacity |

## 3. 验收

- 跨项目页可切换排序。
- 全量测试、e2e、web build、memory check 通过。

## 4. 已知边界

- 不做 CSV 导出。
- 不按单个角色容量排序。
