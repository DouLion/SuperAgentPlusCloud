# P10 契约：趋势时区本地化与角色容量

> 目标：负载趋势按本地时区分组；不同角色可有不同工作负载容量。  
> 不新增领域对象；扩展 P8/P9 的 workload。

## 1. 范围

### 做

1. **趋势时区**：workload/overview 按 `Asia/Shanghai`（可 `SAP_TZ` 覆盖）分组，响应返回 `timezone`。
2. **角色容量**：`project_role_capacities` 表，按角色覆盖项目容量；成员多角色取最大。
3. **设置页**：6 个角色容量输入，留空沿用项目容量。

### 不做

- 不做浏览器端 e2e（项目零第三方依赖约束，浏览器自动化需引入依赖）。
- 不做跨项目自动改派。
- 不做实时推送。

## 2. 数据

`project_role_capacities(project_id, role, capacity, updated_at)`，主键 `(project_id, role)`。

## 3. API

### 3.1 趋势时区

`GET /sap-cloud/api/workload?project_id=<id>&days=14&tz=Asia/Shanghai`

- 响应增加 `timezone`。
- `trend` 按本地日期分组，逐日补 0。
- `tz` 缺省取 `SAP_TZ`，再缺省 `Asia/Shanghai`。

### 3.2 角色容量

`PATCH /sap-cloud/api/projects/:id`

```json
{ "role_capacities": { "owner": 5, "reviewer": 3 } }
```

规则：

- 1–50 整数；null 删除该角色配置。
- 写 `project.updated`。
- 响应返回 `role_capacities`。

`GET /sap-cloud/api/workload` 响应增加 `role_capacities`；`actors[].capacity` 为该成员的角色容量（多角色取最大），无配置时回落到项目容量。

## 4. Web

- 设置页增加 6 个角色容量输入与「清空角色容量」。
- 工作负载页的容量/负载率自动按角色容量计算。

## 5. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- 时区与角色容量有新测试。
- 不创建 git commit（由主 Agent 统一处理）。

## 6. 约束

- 中文 UI 文案。
- 趋势只读，不写事件；角色容量配置写 `project.updated`。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
