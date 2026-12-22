# P14 契约：主干降级 + 本项目历史作为样例数据

> 目标：第二刀——主干不再是需求的前置条件；同时把本项目自身开发过程落库，让页面能看到。

## 1. 范围

### 做

1. **主干降级**：任务与评估不再强制关联主干条目；`serves_item_ids` / `related_item_ids` 变可选。
2. **判断点**：已在前一刀改为按需；本刀保持。
3. **样例数据**：新增 `scripts/seed-self-project.mjs`，用 git 历史 + 阶段文档生成本项目的项目/需求/任务/提交/评审。
4. 页面：项目列表能看到 SuperAgentPlusCloud 自身的开发过程。

### 不做

- 不删 `trunk_items` / `trunk_changes` 表（历史数据保留）。
- 不改核心链路（需求→任务→提交→评审）。
- 不改影响项状态（第三刀）。
- 不记工时。

## 2. 主干降级

| 位置 | 现在 | P14 |
|---|---|---|
| `createTask` 非草稿 | 必须 serves_item_ids 或 question | 不再强制 |
| `openTask` | 必须 serves_item_ids 或 question | 不再强制 |
| `createAssessment` | 必须 related_item_ids 或 undecided | 不再强制 |

主干条目保留为“可选来源”，仍可关联，便于追溯设计依据。

## 3. 样例数据

脚本：`node scripts/seed-self-project.mjs`（`--reset` 可重建本项目样例）

生成内容：
- 项目：`prj_self_superagentpluscloud`（SuperAgentPlusCloud）
- 主干：6 条架构决定（三模块划分、9 能力、9 层记忆等）
- 需求：8 条生命周期阶段 + 15 条 P0–P14 开发阶段
- 任务：一需求一任务，全部走 draft→open→claim→submit→review
- 提交：按真实 `git log` 分配 commit_refs
- 评审：按块验收结论 confirm

幂等：重复运行不重复创建。

## 4. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- 真实服务：`/sap-cloud/api/projects` 能看到 SuperAgentPlusCloud；overview 项目数 +1。
- 不创建 git commit（由主 Agent 统一处理）。

## 5. 约束

- 不删历史表。
- 不改 9 层记忆结构。
- 不引入第三方依赖。
