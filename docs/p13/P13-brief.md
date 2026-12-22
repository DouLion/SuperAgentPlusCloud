# P13 契约：概念简化（第一刀）

> 目标：把 7 个过载概念砍到 3 个必需概念，降低学习成本，不改变核心链路。  
> 原则：只减不加；不砍数据层；不改核心链路。

## 1. 范围

### 做

1. **需求类型**：6 种 → 3 种（问题 / 改进 / 变更）。
2. **评估格式**：强制 6 字段 → 可选模板（只保留 level + proposed_action 必填）。
3. **任务关注点**：必选 5 种 → 并入任务描述（concern 变为可选，默认 other）。
4. **块验收**：check 必填 → 可留空（留空 = 人工验收）。
5. **判断点**：方向性需求强制逐条 → 手动按需添加。

### 不做

- 不砍主干（trunk）表结构（第二刀处理）。
- 不改影响项（impact_items）状态（第二刀处理）。
- 不改核心链路（需求→任务→提交→评审）。
- 不记工时。
- 不强制阶段闭环。

## 2. 需求类型映射

| 旧 | 新 |
|---|---|
| bug | issue |
| optimization | improvement |
| feature | improvement |
| direction | change |
| constraint | change |
| other | issue |

新枚举：`issue`（问题）/ `improvement`（改进）/ `change`（变更）。

## 3. 评估格式

必填：`assessed_level`、`proposed_action`、`assessor_type`。
可选：`impact_modules`、`options`、`risks`、`confidence`、`needs_people`、`kind_confirmed`。

规则：
- `options` 不再强制包含「不做」；为空表示「暂无备选」。
- `impact_modules` 为空表示「未评估影响面」。
- `kind_confirmed` 可选；需求仍是 `other` 时不拒绝。

## 4. 任务关注点

- `concern` 变为可选，缺省 `other`。
- 不再要求跨模块任务必须覆盖 data_source/processing/presentation。
- 关注点仍保留在数据里，用于归因建议，但不阻塞任务创建。

## 5. 块验收

- `done_when` 项 `{ text }` 允许没有 `check`。
- 没有 `check` 的项按人工验收处理。

## 6. 判断点

- 方向性需求不再强制逐条判断。
- `judgment_points` 仍可用，手动添加。

## 7. 验收

- `npm test` 全量通过。
- 旧数据可迁移：旧 kind 映射到新 kind，旧评估缺字段不报错。
- 前端：需求类型选择器 3 个选项；评估表单字段变可选。
- 不创建 git commit（由主 Agent 统一处理）。

## 8. 约束

- 不改 `docs/memory-layers.json` 层结构。
- 不引入第三方依赖。
