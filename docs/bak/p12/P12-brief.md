# P12 契约：跨项目负载按角色容量排序

> 目标：跨项目负载页可以按角色容量合计排序，快速找出容量配置最高的项目。  
> 不新增领域对象；扩展 P11 的 overview。

## 1. 范围

### 做

1. `GET /workload/overview` 每个项目返回 `role_capacity_total` 与 `role_capacity_max`。
2. `GET /workload/overview?sort=capacity` 按角色容量合计降序。
3. 跨项目页增加「按负载率 / 按角色容量」排序切换，深链同步。

### 不做

- 不做 CSV 导出（页面上能看即可）。
- 不做按单个角色容量排序。
- 不做浏览器端 e2e。

## 2. 数据

不新增表/列。

## 3. API

`GET /sap-cloud/api/workload/overview?days=14&sort=capacity`

- `sort`：`load`（默认，按负载率降序）/ `capacity`（按角色容量合计降序）。
- 每个项目增加 `role_capacity_total`（角色容量之和）与 `role_capacity_max`（最大角色容量）。
- 无角色配置时两者为 0。

## 4. Web

- 跨项目页顶部增加排序切换。
- 深链 `?sort=capacity`。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 排序有新测试。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 只读，不写事件。
- 不改 Center 核心状态机。
