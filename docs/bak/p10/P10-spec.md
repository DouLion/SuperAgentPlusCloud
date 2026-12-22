# P10 需求与 UX 规格：趋势时区本地化与角色容量

> 状态：P10 实现基线。
> 依据：`docs/p10/P10-brief.md`、`docs/p9/P9-spec.md`、`docs/08_面板产品设计与URL契约.md`、`AGENTS.md`。

## 0.1 实现状态

- 趋势按本地时区分组，响应返回 `timezone`；支持 `tz` 参数与 `SAP_TZ` 环境变量。
- 角色容量表、读写 API、设置页输入已落地；成员多角色取最大容量。
- 全量 `npm test` 585 项通过；`npm run e2e`、`npm --prefix web run build`、`npm run memory:check` 通过。
- 真实服务冒烟：workload/overview 200，`timezone=Asia/Shanghai`，`role_capacities` 生效。
- 顺带修复：`PATCH /projects/:id` 只改一个字段时重置其他 SLA 的问题；reviews 测试的毫秒级 flake。

## 0. 结论

P10 修正两处口径：

1. **趋势时区**：原来按 UTC 日期分组，中国用户看到的是 UTC 日；改为本地时区。
2. **角色容量**：不同角色可有不同并行容量，不再一刀切用项目容量。

## 1. 用户故事

### US-T1｜趋势时区
作为负责人，我希望趋势按本地日期统计，以便和日历对齐。

- AC-T1-1：`trend[].date` 为本地日期。
- AC-T1-2：响应返回 `timezone`。
- AC-T1-3：`tz` 可覆盖，缺省 `Asia/Shanghai`。

### US-R1｜角色容量
作为负责人，我希望不同角色有不同容量，以便反映真实承载。

- AC-R1-1：角色容量 1–50，null 删除。
- AC-R1-2：成员容量取角色最大值。
- AC-R1-3：设置页可配置，留空沿用项目容量。

## 2. 口径

| 字段 | 定义 |
|---|---|
| `timezone` | 趋势分组时区 |
| `trend[].date` | 本地日期（YYYY-MM-DD） |
| `role_capacities` | 角色 → 容量映射，只含已配置角色 |
| `actors[].capacity` | 成员角色容量最大值；无配置用项目容量 |

## 3. 验收

- 设置页可配置 6 个角色容量。
- 工作负载页按角色容量计算负载率。
- 全量测试、e2e、web build、memory check 通过。

## 4. 已知边界

- 浏览器端 e2e 未做（零第三方依赖约束）。
- 趋势仍按天粒度，不做小时。
- 角色容量不按项目状态隔离。
