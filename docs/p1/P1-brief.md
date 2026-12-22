# P1 契约：Review Workspace / Memory Panel / Center MCP

> 目标：P0 解决了“今天做什么”，P1 解决“怎么审得清楚、记忆怎么看见、Agent 怎么直接用”。  
> 不推倒 Center 领域模型；在现有提交/评审/主干/契约/记忆基础上加产品表面。

## 1. 范围

### 做

1. **Review Workspace**：提交评审从一个表单变成三栏工作台：任务与依据 / 证据与 diff / 检查项与结论。
2. **提交评论**：评审者、提交者、Agent 可以在提交下留评论，保留讨论上下文。
3. **Commit Patch**：有本地仓库路径时，读取 commit 的 diff；没有路径时明确降级，不假装能看。
4. **Memory Panel**：把 `docs/memory-layers.json` 的分层、读取场景、项目记忆健康暴露到页面。
5. **Center MCP**：一个零依赖 stdio MCP server，把 Today/Search/项目上下文/需求/任务/提交/评审/记忆层暴露给 Agent。

### 不做

- 不做实时协同编辑。
- 不做 GitHub/GitLab PR 评论双向同步。
- 不做完整 IDE diff（P1 用只读 patch 文本）。
- 不做 Center 的完整权限矩阵（P0 已定：actor 存在/active；P1 仍不接完整 policy）。
- 不做跨项目 Today（P2）。
- 不引入 Center/Client 第三方依赖。

## 1.1 P1 决策（已拍板）

| 编号 | 决策 |
|---|---|
| PQ1 | 复用现有 `assertCan` / `assertProjectRole`，不新写权限矩阵 |
| PQ2 | `checklist.criterion_id` 用 `dw_<index>` |
| PQ3 | 评论不允许编辑正文；只允许软删除 |
| PQ4 | P1 做软删除，正文替换 `[已删除]`，作者/时间保留 |
| PQ5 | patch 端点 `REPOSITORY_PATH_MISSING` 用 409；`reader.mjs` 的 400 不动 |
| PQ6 | 允许 `fallback_single_repo`，返回 `resolved_by` |
| PQ7 | 写工具 P1 开放，但必须 Bearer + `command_id` + Center 留痕；`sap_review` 对 agent 403 |
| PQ8 | `memory/health.gaps` 只当前项目 |
| PQ9 | `missing_sources` = `source_refs` 为空数组 |
| PQ10 | `requirement_no_decision` 阈值 14 天 |
| PQ11 | 评论 @ 不发通知 |
| PQ12 | `sap_review_context` 独立只读工具 |
| PQ13 | Memory Panel 不显示 EntireContext 决策健康 |
| PQ14 | P1 不做行级评论 |

## 2. 文件分工

| Agent | 负责文件 |
|---|---|
| req-review | `docs/p1/*` |
| backend-review | `center/src/db/review-context.mjs`、`center/src/db/submission-comments.mjs`、`center/src/git/diff.mjs`、`center/src/http/routes/review.mjs`、`center/src/db/schema.sql`、`center/src/db/store.mjs`、`center/test/review-context.test.mjs`、`center/test/submission-comments.test.mjs`、`center/test/diff.test.mjs` |
| backend-memory | `center/src/db/memory.mjs`、`center/src/http/routes/memory.mjs`、`center/test/memory.test.mjs` |
| backend-mcp | `mcp-center/server.mjs`、`mcp-center/package.json`、`mcp-center/README.md`、`mcp-center/test/mcp.test.mjs` |
| frontend-review | `web/src/views/Review.vue`、`web/src/components/DiffViewer.vue`、`web/src/api.js`、`web/src/router.js`、`web/src/nav.js`、`web/src/views/TaskDetail.vue` |
| frontend-memory | `web/src/views/Memory.vue`、`web/src/api.js`、`web/src/router.js`、`web/src/nav.js` |
| lead | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步 |

## 3. Review Workspace API

### 3.1 Review Context

`GET /sap-cloud/api/submissions/:id/review-context`

返回：

```json
{
  "submission": {},
  "task": {},
  "requirement": {},
  "trunk_items": [],
  "conventions": [],
  "artifacts": [],
  "claims": [],
  "submissions": [],
  "reviews": [],
  "comments": [],
  "facts": [],
  "boundary": { "status": "ok|outside|undeclared", "outside": [] },
  "checklist": [
    {
      "criterion": "完成条件",
      "check": { "kind": "manual|command", "run": "..." },
      "latest_result": "pass|fail|未覆盖",
      "evidence": ""
    }
  ],
  "can_review": true,
  "generated_at": "ISO"
}
```

要求：

- 一次查询/有限批量查询，不 N+1。
- `can_review` 只做 P0 级判断：actor 存在/active；不接完整 policy。
- 失败返回 404 `SUBMISSION_NOT_FOUND`；任务/需求不存在时降级为空并标注。

### 3.2 Commit Patch

`GET /sap-cloud/api/submissions/:id/patch?hash=<sha>`

行为：

- 从 submission 的 `commit_refs` 找到 hash 对应的 repository。
- repository 必须有 `local_path`；没有则 409 `REPOSITORY_PATH_MISSING`。
- 执行只读 `git show --no-color --stat --patch --unified=3 <sha>`。
- 返回 `{ sha, subject, author, committed_at, stat, patch, truncated }`。
- patch 上限 512 KiB；超出截断并 `truncated=true`。
- 失败映射：`GIT_UNAVAILABLE` 503、`GIT_TIMEOUT` 504、`GIT_COMMAND_FAILED` 502、`COMMIT_NOT_FOUND` 404。

### 3.3 Comments

表：

```sql
CREATE TABLE IF NOT EXISTS submission_comments (
  comment_id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions (submission_id),
  author_id TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_submission_comments_submission
  ON submission_comments (submission_id, created_at);
```

接口：

- `GET /submissions/:id/comments` → `{ total, items }`
- `POST /submissions/:id/comments` body `{ author_id, body }` → 201 `{ comment }`

要求：

- body 1–4000 字符；空/超长 400 `COMMENT_BODY_INVALID`。
- 提交不存在 404 `SUBMISSION_NOT_FOUND`。
- 评论按时间升序；保留作者原始 ID。

## 4. Memory Panel API

### 4.1 Layers

`GET /sap-cloud/api/memory/layers`

返回 `docs/memory-layers.json` 的内容（profile、layers、read_profiles、invariants）。文件不存在返回 503 `MEMORY_REGISTRY_MISSING`。

### 4.2 Health

`GET /sap-cloud/api/memory/health?project_id=<id>`

返回：

```json
{
  "project_id": "prj_x",
  "profile": "default",
  "layer_count": 7,
  "quality": {
    "active_trunk": 12,
    "missing_rationale": 2,
    "missing_sources": 3,
    "proposed_trunk": 1,
    "active_conventions": 2,
    "published_artifacts": 4,
    "open_tasks": 5,
    "submitted_tasks": 1
  },
  "gaps": [
    { "kind": "trunk", "id": "item_x", "issue": "missing_rationale", "href": "..." }
  ],
  "generated_at": "ISO"
}
```

要求：

- 只读；不调用 EntireContext/MPAC。
- `gaps` 最多 50 条；按 issue/id 排序。
- 项目不存在 404 `PROJECT_NOT_FOUND`。

## 5. Center MCP

`mcp-center/server.mjs`：零依赖 stdio JSON-RPC 2.0 MCP server。

协议：

- `initialize` → `{ protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "sap-center", version: "0.1.0" } }`
- `notifications/initialized` → 无响应
- `tools/list` → 工具列表
- `tools/call` → 调用 Center HTTP API

工具：

| 工具 | 作用 |
|---|---|
| `sap_today` | `{ project_id, actor_id, limit? }` |
| `sap_search` | `{ q, project_id?, limit?, offset? }` |
| `sap_project_context` | `{ project_id }` → 主干/需求/任务/契约摘要 |
| `sap_create_requirement` | `{ project_id, raw_text, kind?, author? }` |
| `sap_create_task` | `{ project_id, requirement_id?, purpose, done_when[], serves_item_ids? }` |
| `sap_submit` | `{ task_id, claim_id, commit_refs[], summary, ... }` |
| `sap_review` | `{ submission_id, reviewer_id, conclusion, criterion_results[], reason? }` |
| `sap_memory_layers` | `{}` → registry |

要求：

- 读 `CENTER_URL`（默认 `http://127.0.0.1:8787`）、`SAP_TOKEN`、`SAP_ACTOR_ID`。
- 所有请求加 `/sap-cloud/api` 前缀；有 token 加 Bearer。
- 工具错误返回 MCP `isError: true` + 中文错误。
- 不写 secrets；不执行本地命令。
- 测试：spawn server，initialize → tools/list → tools/call（至少 today/search/memory_layers）。

## 6. 前端要求

### Review Workspace

路由：`/project/:id/review/:submissionId`

三栏：

1. 左：任务、需求、主干、约定、契约。
2. 中：提交摘要、commit 引用、改动文件、边界、patch 查看器。
3. 右：完成条件逐条结果、评审结论、评论。

要求：

- patch 用 `<pre>` 只读展示，等宽字体，可复制。
- 完成条件必须逐条覆盖；confirm 时未覆盖/未通过要阻断。
- 评论可追加，不编辑历史。
- 空/加载/错误态；深链刷新。
- TaskDetail 增加“进入评审工作台”按钮。

### Memory Panel

路由：`/project/:id/memory`

内容：

- 当前 profile、层数、读取场景表。
- 项目记忆健康：active trunk、缺理由、缺来源、proposed、active 约定、已发布制品、开放/待评审任务。
- 质量缺口列表，点击跳主干/需求/任务。
- 说明“L0–L6 是 registry 驱动，可 5/7/9 层”。

## 7. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- Review Context / Patch / Comments / Memory / MCP 有新测试。
- 真实服务冒烟：review-context 200、patch 200/409、comments 201、memory 200、MCP tools/list 通过。
- 不创建 git commit（由主 Agent 统一处理）。

## 8. 约束

- 中文 UI 文案。
- 建议与已确认状态视觉分离。
- 不把 AI 建议写成已确认。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
