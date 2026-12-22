# P11 契约：角色容量列与趋势周/月聚合

> 目标：跨项目负载页直接看到各项目的角色容量；趋势支持按周/月聚合。  
> 不新增领域对象；扩展 P9/P10 的 workload。

## 1. 范围

### 做

1. 跨项目负载页增加「角色容量」列，显示各角色容量标签。
2. `GET /workload` 与 `/workload/overview` 支持 `granularity=day|week|month`。
3. 工作负载页与跨项目页增加「按日/按周/按月」切换，深链同步。

### 不做

- 不做季度/自定义区间。
- 不做趋势导出。
- 不做浏览器端 e2e。

## 2. 数据

不新增表/列。

## 3. API

`GET /sap-cloud/api/workload?project_id=<id>&days=30&granularity=week`

规则：

- `granularity`：day（默认）/ week / month；非法值回落 day。
- `trend[]` 增加 `label`；`date` 为桶起始：
  - day：`YYYY-MM-DD`
  - week：周一 `YYYY-MM-DD`
  - month：`YYYY-MM`
- 计数守恒：周/月桶之和 = 日桶之和。

`GET /workload/overview` 同样支持，响应增加 `granularity`。

## 4. Web

- 工作负载页：天数切换旁增加按日/按周/按月。
- 跨项目页：同样切换 + 角色容量列。
- 深链 `?days=30&granularity=week`。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 周/月聚合有新测试（计数守恒）。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 只读，不写事件。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
