---
name: sap-collab
description: 在 SAP 项目工作台里干活：开工拿上下文、领任务、查规范与领域知识、提交成果、记经验。
---

# SAP 项目协作

工具名带宿主前缀（DSH 是 `mcp__sap_center__*`，Hermes 是 `mcp_sap_center_*`）。
不确定时先调 `sap_capabilities` 拿当前工具清单，以它为准；不要凭记忆猜工具名。

## 0. 身份

- 身份来自环境变量 `SAP_AUTH_TOKEN`，不写进任何配置文件，不回显
- 先调 `sap_me` 确认「我是谁、在哪些项目、有什么角色」
- 401 → 让用户去 Center 领令牌，不重试

## 1. 开工

1. `sap_me` — 我是谁
2. `sap_bootstrap` — 项目 + 我的角色 + 派给我的任务 + 待办 + 生效约定，一次拿全
3. `sap_my_tasks` — 我名下的任务，可按状态过滤
4. `sap_inbox` — 待评审、被打回、@我

## 2. 写代码前必查

| 要什么 | 工具 |
|---|---|
| 代码规范 / 数据格式 / 接口契约 / 模板 | `sap_conventions` |
| 项目有哪些模型、输入输出、谁调用 | `sap_models` |
| 这个词在本项目指什么 | `sap_glossary` |
| 目标、业务规则、数据契约、架构决定 | `sap_domain_knowledge` |
| 表结构、数据源 | `sap_db_schema` / `sap_db_tables` |

不查就写 = 写错。

## 3. 缺信息时按顺序补

1. MCP 有 → 查 MCP（权威、当前）
2. MCP 没有 → 读源码（现状，但可能过时）
3. 推断不了 → 问用户，不猜

## 4. 干活

1. `sap_claim` 领任务（已被别人持有时会返回 409，报告，不硬抢）
2. 干活：读代码、跑测试
3. `sap_progress_report` 报进度（可选）
4. `sap_submit` 交差：commit 引用 + 自测结果 + 已知缺口
5. `sap_add_comment` 说明改法与取舍

## 5. 产物落点

写文件、跑脚本的相对路径落 `.sap-sessions/<user>_<session-id>/`：

- `fs_write` / `server_run_script` 会自动解析，不要手工拼
- 不写进仓库源码目录，不提交
- 要写指定位置就用绝对路径

## 6. 不能自己定的

- 优化目标、业务口径、优先级 → 问用户
- 评审结论 → 只能人写（`sap_review` 对 agent 返回 403 `HUMAN_ACTION_REQUIRED`）
- 决定确认 → 只能人做

## 7. 失败怎么办

| 错误 | 做什么 |
|---|---|
| 401 `AUTH_REQUIRED` | 令牌问题，让用户去 Center 领 |
| 409 `TASK_TAKEN` | 任务被别人持有，报告，不硬抢 |
| 504 `CENTER_TIMEOUT` | 先 `sap_command_result` 查结果，再决定是否重试 |
| 404 | 用 `sap_my_tasks` / `sap_bootstrap` 确认 ID |

## 8. 记经验

经验回流工具（`sap_capture_experience`）尚未实现。现阶段的用户原话先记在会话里，
等 Phase 4 上线后再写入建议态。

## 9. 当前未实现

以下能力在设计里但还没有工具，不要假装调用：

- 意图公告与文件冲突检测（Phase 3）
- 经验回流与建议态（Phase 4）
- 请求评审的专用工具（现在用 `sap_add_comment` 说明，评审由人发起）
