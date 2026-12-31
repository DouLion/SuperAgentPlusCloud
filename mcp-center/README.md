# mcp-center｜Center MCP server

P1-brief §5 + P1-spec §5/§6.6 + P5-brief §6：一个**零依赖** stdio MCP server，把 Center 的 Today / Search / 项目上下文 / 记忆 / 评审依据 / 需求 / 任务 / 提交 / 评审 / 评论 / 快速通道 / 使用反馈暴露给 Agent。

- 协议：stdio 上的 JSON-RPC 2.0，换行分隔 JSON（同时兼容 `Content-Length` 帧）。
- 依赖：只用 Node 内置模块，零第三方包；要求 Node ≥ 26。
- 职责：**只做协议转换**。MCP 工具调用 → Center HTTP API（统一 `/sap-cloud/api` 前缀，有 `SAP_AUTH_TOKEN` 时带 Bearer）。
- 边界：**不写 secrets、不执行本地命令、不直连数据库**；不写 `events`、不写 `command_ledger`——所有留痕都落在 Center，避免第二份事实。

## 运行

```powershell
node mcp-center/server.mjs
```

进程从 stdin 读 JSON-RPC 消息，向 stdout 写响应；诊断只写 stderr，不污染协议流。

## 环境变量

| 变量 | 必填 | 默认 | 说明 |
|---|---|---|---|
| `CENTER_URL` | 否 | `http://127.0.0.1:8787` | Center origin（不含 `/sap-cloud/api`） |
| `SAP_AUTH_TOKEN` | 写工具必填 | 空 | 有值时所有请求带 `Authorization: Bearer <token>`；为空则不发该头 |
| `SAP_ACTOR_ID` | 写工具必填 | 空 | 工具未显式给 `actor_id` / `author` / `created_by` / `submitted_by` 时的默认主体 |
| `CENTER_TIMEOUT_MS` | 否 | `30000` | 单次 Center 请求超时；超时映射为 `CENTER_TIMEOUT` / `http_status: 504` |
| `SAP_USER` | 否 | 操作系统用户名 | 产物目录里的 `<user>` 段 |
| `SAP_SESSION_ID` | 否 | 进程启动时间 + 随机 4 位 | 产物目录里的 `<session-id>` 段；一个 MCP 进程对应一次会话 |

所有请求统一加 `/sap-cloud/api` 前缀，并带 `x-sap-protocol-version: 1`（与 `client/src/api.mjs` 对齐）。写请求额外带 `x-sap-command-id`（幂等键，复用 Center 的 `command_ledger`）。

## 产物目录

`fs_write` 与 `server_run_script` 落盘时，**相对路径**统一解析到：

```
<sap-root>/.sap-sessions/<user>_<session-id>/
```

- `<user>`：`SAP_USER`，缺省取操作系统用户名
- `<session-id>`：`SAP_SESSION_ID`，缺省用「进程启动时间 + 随机 4 位」
- 绝对路径仍按原样写，便于写到指定位置
- 该目录不提交（仓库 `.gitignore` 已排除）；会话结束可整个删除，不跨会话复用

读操作（`fs_read` / `fs_list` / `fs_grep`）仍以 `agentRoot()`（`SAP_AGENT_ROOT` 或进程 cwd）为基准，便于读仓库里的既有文件。

## 协议

| 消息 | 行为 |
|---|---|
| `initialize` | 返回 `{ protocolVersion: "2025-11-25", capabilities: { tools: { listChanged: true } }, serverInfo: { name: "sap-center", version: "0.1.0" } }` |
| `notifications/initialized` | 无响应 |
| `tools/list` | 返回工具清单（每项含 `inputSchema` 与 `outputSchema`） |
| `tools/call` | 调用 Center HTTP API；单连接**串行**处理 |
| `tools/reload` | 非标准扩展：手动触发工具清单热重载，回执 `{ reloaded, count, source, seq }` |
| `ping` | 返回 `{}`（连通性探针） |
| 其他 `notifications/*` | 无响应 |
| 未知方法 | JSON-RPC 错误 `-32601` |
| 非法 JSON | JSON-RPC 错误 `-32700` |

**服务端主动通知**：`notifications/tools/list_changed` —— 工具清单热重载成功后发出，客户端（如 `dsh-mcp-client`）收到会重新 `tools/list`，不需要重连或重开会话。`initialize` 里的 `capabilities.tools.listChanged: true` 是它的前提，缺了客户端不会订阅。

## 工具清单热重载

改完 `server.mjs` 存盘即生效，不用重开 MCP 客户端：

1. `fs.watch` 监听 `mcp-center/` 下的 `.mjs`（250ms 防抖）；
2. `reloadToolset()` 用带 query 的 `import()` 重新求值本模块，拿到新的 `TOOLS`；
   **带 query 时 `import.meta.url` 与 `process.argv[1]` 不相等**，所以模块底部的入口判断不会重跑 `startServer`，只有工具定义被重新求值；
3. 校验清单（非空、名称唯一、有 handler、两个 schema 齐全）；**不合法就保留旧清单**并往 stderr 写诊断；
4. 换掉 `activeTools` 后发 `notifications/tools/list_changed`。

`tools/list` 与 `tools/call` 都读 `activeTools`，所以重载后立即生效。需要手动触发时发一条 `tools/reload`。

关不掉的场合：`startServer({ watchTools: false })` 可关闭监听（测试用）。

成功：`{ content: [{ type: "text", text }], structuredContent?: {...} }`（对象负载同时给机器可读的 `structuredContent`）。

失败：`isError: true`，`text` 是统一错误对象（P1-spec §6.6 M5）：

```json
{ "code": "PROJECT_NOT_FOUND", "error": "Center 返回错误（404 PROJECT_NOT_FOUND）：项目不存在：prj_missing", "http_status": 404 }
```

常见 `code`：`INVALID_ARGUMENT`(400)、`AUTH_REQUIRED`(401)、`HUMAN_ACTION_REQUIRED`(403)、`TRUNK_ITEM_NOT_FOUND`(404)、`TOOL_NOT_FOUND`(404)、`CENTER_UNREACHABLE`、`CENTER_TIMEOUT`(504)，以及 Center 原样透出的业务码（如 `PROJECT_NOT_FOUND`、`REPOSITORY_PATH_MISSING`、`TASK_NOT_LINKED`、`DONE_WHEN_UNCOVERED`）。

## 工具清单（65 个：44 只读 + 21 写）

### 只读（不写 events / command_ledger，单次 ≤ 20 条，不返回 token 与 local_path）

| 工具 | 入参 | Center 调用 |
|---|---|---|
| `sap_today` | `{ project_id, actor_id?, limit? }` | `GET /today` |
| `sap_search` | `{ q, project_id?, limit?, offset? }` | `GET /search`（>20 条时 `truncated:true` + `next_offset`） |
| `sap_project_context` | `{ project_id }` | `GET /trunk-items` + `/requirements` + `/tasks` + `/convention-packs`（并行，摘要 + 状态计数） |
| `sap_memory_layers` | `{}` | `GET /memory/layers` |
| `sap_memory_health` | `{ project_id }` | `GET /memory/health` |
| `sap_review_context` | `{ submission_id }` | `GET /submissions/:id/review-context` |
| `sap_submission_patch` | `{ submission_id, sha }` | `GET /submissions/:id/patch?hash=<sha>`（`sha` 校验 7–64 位十六进制） |
| `sap_list_comments` | `{ submission_id }` | `GET /submissions/:id/comments` |
| `sap_task_context` | `{ task_id }` | `GET /tasks/:id/context` |
| `sap_health` | `{}` | `GET /healthz` |
| `sap_list_feedback` | `{ project_id?, kind?, status?, severity?, actor_id?, q?, limit?, offset? }` | `GET /feedback`（最多 20 条，保留 `counts` 状态计数） |
| `sap_search_experiences` | `{ q?, project_id?, scope?, category?, tag?, limit? }` | `GET /experiences`（L6 项目经验，命中标题/结论/探索过程/标签） |
| `sap_list_stale_experiences` | `{ project_id?, limit? }` | `GET /experiences-stale`（超过 90 天没被确认的经验） |
| `sap_search_decisions` | `{ q?, project_id?, scope?, status?, include_superseded?, limit? }` | `GET /decision-memories`（L3 决策记忆，命中标题/决定/理由/被否方案/证据） |

### 直连数据库（只读，不经过 Center 的 HTTP 接口）

| 工具 | 入参 | 行为 |
|---|---|---|
| `sap_db_sources` | `{ project_id? }` | 列出该项目可直接查的数据库源（SQLite / MySQL / 达梦），只给 `source_id` / 类型 / 目标，不给密码 |
| `sap_db_tables` | `{ source_id?, project_id?, limit? }` | 列出表与视图（SQLite 读 `sqlite_master`；MySQL `SHOW TABLES`；达梦 `USER_TABLES`） |
| `sap_db_schema` | `{ table, source_id?, project_id? }` | 列出列定义（列名 / 类型 / 可空 / 默认值 / 主键） |
| `sap_db_query` | `{ sql, source_id?, project_id?, max_rows? }` | 执行一条只读 SQL |

**只读是硬约束**（`db.mjs` 的 `guardSql`）：

- 只放行 `SELECT` / `WITH` / `SHOW` / `DESC` / `DESCRIBE` / `EXPLAIN` / `PRAGMA table_info|table_list|index_list|index_info|database_list|foreign_key_list`；
- 写关键字（`insert` / `update` / `delete` / `drop` / `alter` / `create` / `replace` / `truncate` / `attach` / `detach` / `load` / `vacuum` / `grant` / `revoke` / `call` / `exec` / `merge` …）一律拒绝，字符串字面量里的不算；
- 多语句（分号）拒绝；`SELECT … INTO` 拒绝；
- 没写 `LIMIT` 的 `SELECT` / `WITH` 自动补 `LIMIT`；
- 最多返回 200 行、单元格截到 400 字符。

**驱动**：SQLite 用 Node 内置 `node:sqlite`（零依赖）；MySQL / 达梦走本机客户端命令（`mysql` / `disql`），没有客户端时返回 `DB_CLIENT_MISSING`，不静默失败。连接信息由 Center 的内部接口下发（`GET /ai/data/db-sources`，需要 `x-sap-mcp-secret` 共享密钥），也可用环境变量 `SAP_DB_SOURCES`（JSON 数组）离线配置。

只读工具统一做两件事：数组字段截到 ≤ 20 并给出 `truncated` / `next_offset`；递归剔除 `token` / `secret` / `password` / `api_key` / `credential` / `authorization` / `local_path` 字段（仓库只给名字与是否配置）。

### 写（必须 `SAP_AUTH_TOKEN` + 可解析主体；带 `command_id`；失败返回 `{code,error,http_status}`）

| 工具 | 入参 | Center 调用 |
|---|---|---|
| `sap_create_requirement` | `{ project_id, raw_text, kind?, author?, status?='submitted', command_id? }` | `POST /requirements`（`status` 只允许 `submitted`） |
| `sap_create_task` | `{ project_id, purpose, done_when[], requirement_id?, serves_item_ids?, related_question_id?, scope?, non_scope?, role_hint?, created_by?, command_id? }` | `POST /tasks`（`serves_item_ids` 逐个校验存在） |
| `sap_submit` | `{ task_id, claim_id?, commit_refs[], summary, submitted_by?, fencing_token?, external_fact_ids?, submitted_at?, command_id? }` | `POST /tasks/:task_id/submissions` |
| `sap_review` | `{ submission_id, reviewer_id, conclusion, criterion_results[], reason?, command_id? }` | `POST /submissions/:id/review`（**仅人类**） |
| `sap_add_comment` | `{ submission_id, body, author_id?, command_id? }` | `POST /submissions/:id/comments`（正文 1–4000） |
| `sap_quick_change` | `{ project_id, title, kind, done_when[], description?, actor_id?, serves_item_ids?, scope?, non_scope?, command_id? }` | `POST /quick-changes`（`kind` ∈ bug/optimization/feature/other） |
| `sap_create_feedback` | `{ kind, title, project_id?, actor_id?, body?, expected?, actual?, steps?, page_url?, browser?, app_version?, severity?, source?, tags?, attachments?, command_id? }` | `POST /feedback`（`kind` ∈ bug/feature/improvement/question/praise；`source` 默认 `mcp`；标题 ≤200、正文 ≤8000、步骤 ≤4000） |
| `sap_create_experience` | `{ project_id, title, lesson, exploration?, category?, scope?, rejected?, source_refs?, tags?, command_id? }` | `POST /experiences`（L6 项目经验：怎么摸清楚的） |
| `sap_update_experience` | `{ experience_id, title?, lesson?, exploration?, scope?, category?, rejected?, source_refs?, tags?, status?, superseded_by?, command_id? }` | `PATCH /experiences/:id` |
| `sap_verify_experience` | `{ experience_id, command_id? }` | `POST /experiences/:id/verify`（刷新计时，不再算 stale） |
| `sap_create_decision` | `{ project_id, title, decision, rationale, rejected?, evidence?, scope?, command_id? }` | `POST /decision-memories`（L3 决策记忆：现在定下来了什么） |
| `sap_update_decision` | `{ decision_id, title?, decision?, rationale?, scope?, rejected?, evidence?, status?, superseded_by?, command_id? }` | `PATCH /decision-memories/:id` |

写工具成功返回：

```json
{ "tool": "sap_create_requirement", "command_id": "…", "http_status": 201, "result": { …Center 返回… } }
```

`sap_create_feedback` 是例外：`actor_id` 可空（Center 允许匿名反馈），但仍必须有 `SAP_AUTH_TOKEN`；有 `SAP_ACTOR_ID` 时自动带入。

### L3 决策记忆与 L6 项目经验的分工

两者都来自 EntireContext，但回答的问题不同，**不能互相替代**：

| | 存什么 | 什么时候写 | 工具 |
|---|---|---|---|
| L3 决策记忆 | **现在定下来了什么**：决定、理由与适用边界、被否方案、证据 | 决定形成或被推翻时 | `sap_create_decision` / `sap_search_decisions` / `sap_update_decision` |
| L6 项目经验 | **怎么摸清楚的**：试过什么、碰了什么壁、为什么否掉 | 复盘、问题关闭、阶段结束时 | `sap_create_experience` / `sap_search_experiences` / `sap_update_experience` |

L3 每条决策至少写清四件事：决定是什么（`decision`）、为什么（`rationale`，含适用边界）、否掉了什么（`rejected`）、证据是什么（`evidence`）。
写之前先 `sap_search_decisions` 查重；被新决定替代时写新的一条，再把旧的 `status` 改成 `superseded` 并填 `superseded_by`，**不要删历史**。

数据落在 `decision_memories` 表（`center/src/db/schema.sql`），**不是** `decisions` 表——后者绑 `requirement_id`，是需求级裁决。`trunk_items(kind='architecture_decision')` 是 L5 权威记录，可用 `POST /decision-memories/import-from-trunk` 复制过来，只复制不删除。

### `sap_review` 的人类专属保护

Agent 不能写评审结论。MCP 先 `GET /actors/:id` 判断主体类型：

- `type = 'agent'` → 直接返回 `isError` + `{ code: "HUMAN_ACTION_REQUIRED", http_status: 403 }`，**不发出写请求**，绝不把 agent 写成评审人/确认人；
- 查不到主体时不猜，交给 Center 的 `assertCan` 判定并原样透出 403。

## DSH MCP 配置

DSH 通过 `@deepseek-ai/dsh-mcp-client` 连接 MCP server；stdio 用 `transport: stdio` + `command` / `args` / `env` / `cwd`。

**方式一：配置型 bundle 的 `cordis.patch.yml`（推荐，可复用、可版本化）**

```yaml
- insert:
    - id: sap-center-mcp
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: sap-center
        transport: stdio
        command: node
        args:
          - D:/dev/SuperAgentPlusCloud/mcp-center/server.mjs
        env:
          CENTER_URL: http://127.0.0.1:8787
          SAP_ACTOR_ID: act_your_id
          # SAP_AUTH_TOKEN 不要写进仓库；用 Loader 的 !!js 引用已有凭据
        failOnStartupError: true
```

bundle 的 `package.json` 只需 manifest + patch：

```json
{
  "name": "@local/sap-center-mcp",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "files": ["cordis.patch.yml"],
  "dsh": { "bundle": { "patch": "./cordis.patch.yml" } }
}
```

**方式二：通用 MCP 客户端 JSON（其他支持 stdio MCP 的宿主）**

```json
{
  "mcpServers": {
    "sap-center": {
      "type": "stdio",
      "command": "node",
      "args": ["D:/dev/SuperAgentPlusCloud/mcp-center/server.mjs"],
      "env": {
        "CENTER_URL": "http://127.0.0.1:8787",
        "SAP_ACTOR_ID": "act_your_id"
      }
    }
  }
}
```

连接后工具名形如 `mcp__sap-center__sap_today`；先用 `tools/list` 验证，再调用。

## 测试

```powershell
node --test test/mcp-center/mcp.test.mjs
```

测试 spawn 真实 server 进程，用本地 mock Center HTTP server 验证：

- `initialize` → `tools/list` → `tools/call` 全链路，18 个工具齐全且都有 `inputSchema` / `outputSchema`；
- 请求确实打到 `/sap-cloud/api/...`，带 `x-sap-protocol-version: 1` 与 `Authorization: Bearer <SAP_AUTH_TOKEN>`；
- 只读工具**不带** `x-sap-command-id`（不写 `command_ledger`）；写工具带调用方给的 `command_id`；
- `actor_id` / `author` / `created_by` / `submitted_by` 缺省取 `SAP_ACTOR_ID`；
- 只读工具 ≤ 20 条并给 `truncated` / `next_offset`；`local_path` 不出现在返回里；
- `sap_list_feedback` 透出 `project_id` / `kind` / `status` / `severity` / `q` / `offset`，保留 `counts`，25 条时截到 20 并给 `next_offset`；
- 写工具缺 `SAP_AUTH_TOKEN` → 401 `AUTH_REQUIRED` 且不发请求；`sap_review` 对 agent → 403 `HUMAN_ACTION_REQUIRED` 且不发请求；
- `sap_create_feedback` 带 `Bearer` + `command_id` 打到 `POST /feedback`，`source` 默认 `mcp`、`actor_id` 缺省取 `SAP_ACTOR_ID`，并校验 `kind` / `severity` / 长度；
- 未知工具、Center 4xx、缺参、非法 JSON、未知方法都按约定返回；
- 运行期 stderr 无异常输出（诊断不污染协议流）。

## 安全边界

- 只从环境变量读 `CENTER_URL` / `SAP_AUTH_TOKEN` / `SAP_ACTOR_ID` / `CENTER_TIMEOUT_MS`；不写日志、不回显 token、不落盘。
- 不执行任何本地命令，不读写本地文件（除自身代码），不直连 Center DB。
- 错误文案只包含地址、HTTP 状态、服务端 `error`/`code`，不包含请求头。
