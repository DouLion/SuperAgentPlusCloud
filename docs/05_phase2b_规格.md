# 05｜Phase 2b 规格：项目术语表与项目模型清单

> 状态：**待评审**（2026-12-28）。本文是 Phase 2「约束与知识」中两个缺失工具的数据基础设计，可直接照着实现。
> 上游：`docs/03_客户端接入设计.md` §4/§5（新人 onboarding）、`docs/04_客户端接入契约.md` §4.2
> 硬约束：只新增两张表与若干只读/写入接口；不改已有表、不改已有工具语义。

## 0. 要解决什么

新人（水文专业毕业生）进项目后要能回答两类问题，现在都答不了：

| 问题 | 现在能查吗 | 本设计补什么 |
|---|---|---|
| 「河段在这个项目里指什么？」 | 不能。`trunk_items` 存的是目标/范围/规则，没有「词 → 定义」的结构 | `project_glossary` 表 + `sap_glossary` |
| 「水库优化调度模型长什么样？输入输出是什么？谁调它？」 | 不能。`data_assets.kind='model'` 只登记文件位置，不说模型语义 | `project_models` 表 + `sap_models` |

两条设计取向（与 Phase 2 其它部分一致）：

- **小**：术语表不做多语言、不做版本历史；模型表不做参数 schema 树。够用就行。
- **只读优先**：给 AI 宿主的是只读接口（不写 events、不发 command_id），写入留给人（Web / Center API）。

---

## 1. 两张新表的结构

### 1.1 三库兼容约定（先读）

- 业务 SQL 只写 **SQLite 风格**，差异由 `center/src/db/dialects/` 翻译；`schema.sql` 是唯一建表来源。
- **布尔列按命名约定**：PG 方言层（`schema-translate.mjs` 的 `isBooleanColumn`）只把 `is_*` / `has_*` / `can_*` / `should_*` / `enabled` / `self_review` / `built_in` 翻译成 `BOOLEAN`。
  → **本设计两张表都不含布尔列**，一律用 `TEXT` 枚举。特别是「是否项目专有」**不叫** `is_project_specific`：它会被 PG 当布尔，且我们用的是三值枚举（见 1.2 的 `scope`）。
- **不用 MySQL 保留字当列名**（`key` 是保留字，历史踩过坑）。本设计用到的列名 `term` / `scope` / `topic` / `source` / `purpose` / `status` / `kind` / `name` / `definition` / `callers` / `inputs` / `outputs` 均不在 `schema-translate.mjs` 的 `MYSQL_RESERVED` / `POSTGRES_RESERVED` 表里；启动自检（`SCHEMA_RESERVED_WORD`）会兜底。
- ID = 前缀 + `crypto.randomUUID()` 去横线（`newId()`）：术语 `trm_`、模型 `mdl_`。
- 时间统一 ISO 8601 字符串；JSON 数组/对象存 `TEXT`，写入 `encodeJson()`、读出 `decodeJson()`，禁止在 SQL 里拼 JSON。
- 建表语句一律 `CREATE TABLE IF NOT EXISTS` + `CREATE INDEX IF NOT EXISTS`（MySQL 的 `IF NOT EXISTS` 由方言 `defineIndex()` 先查再建）。

### 1.2 `project_glossary`（项目术语表）

```sql
-- 项目术语表：回答「这个词在本项目里指什么」。
-- 与 trunk_items 的分工：trunk_items 是「陈述」（目标/范围/规则），
-- 这里只存「词 → 定义」的对照，供新人和 AI 做术语消歧。
CREATE TABLE IF NOT EXISTS project_glossary (
  term_id      TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects (project_id),
  -- 范围：project（本项目专有）→ team（团队通用）→ industry（行业通用，如 SL323-2011）
  -- 不用 is_* 布尔：三值枚举比布尔多表达一层，且避免 PG 按 is_* 约定改写类型。
  scope        TEXT NOT NULL DEFAULT 'project'
               CHECK (scope IN ('project', 'team', 'industry')),
  -- 主题：同一主题下的术语归成一组（如「水文」「调度」），对应 trunk_items.topic
  topic        TEXT,
  term         TEXT NOT NULL,
  definition   TEXT NOT NULL,
  -- 出处：标准号 / 规范名 / 文档名 / 会议结论，一句话即可
  source       TEXT,
  status       TEXT NOT NULL DEFAULT 'active'
               CHECK (status IN ('active', 'retired')),
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_glossary_project
  ON project_glossary (project_id, scope, topic);
CREATE INDEX IF NOT EXISTS idx_project_glossary_term
  ON project_glossary (term);
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_glossary_term
  ON project_glossary (project_id, term);
```

要点：

- `project_id` **NOT NULL**：行业通用术语也挂在某个项目下（`scope='industry'` 表示「这是行业标准，不是本项目造的」）。理由见 §8 待拍板第 1 条。
  **仅指本表（术语表）**：L4 领域知识 `domain_knowledge` 的 `project_id` 只作归属，可见性由 `scope` 决定，见 §8 的 2026-12-31 修正。
- 唯一约束 `(project_id, term)`：同一项目里同一个词只能有一条定义，避免 AI 拿到两个互相矛盾的解释。**不做**「同词不同 scope」——真要区分，用 `topic` 或换词。
- `status` 只有 `active` / `retired`，不做版本历史：改定义直接改行 + 写 events，历史在 `events` 里。

### 1.3 `project_models`（项目模型清单）

```sql
-- 项目模型清单：回答「这个项目有哪些模型、它干什么、输入输出是什么、谁调它、有什么约定」。
-- 与 data_assets(kind='model') 的分工：data_assets 登记「模型数据文件在哪」，
-- 这里登记「模型本身是什么」，两者用 repo_ref / doc_ref 互指。
CREATE TABLE IF NOT EXISTS project_models (
  model_id     TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects (project_id),
  name         TEXT NOT NULL,
  -- 模型类型：够分类就行，不追求穷举
  kind         TEXT NOT NULL DEFAULT 'other'
               CHECK (kind IN ('rainfall_runoff', 'routing', 'reservoir_dispatch',
                               'water_quality', 'groundwater', 'hydraulic',
                               'statistical', 'other')),
  purpose      TEXT NOT NULL,
  -- 输入 / 输出：有序数组，元素 { name, unit, description }；不建参数 schema 树
  inputs       TEXT NOT NULL DEFAULT '[]',
  outputs      TEXT NOT NULL DEFAULT '[]',
  -- 谁调用它：数组，元素 { model_id, name, role }（role 如 upstream / downstream / report）
  callers      TEXT NOT NULL DEFAULT '[]',
  -- 项目里与这个模型相关的约定（单位、时段、率定口径、命名规则）
  conventions  TEXT,
  -- 文档 / 代码位置：只记引用，不复制内容
  doc_ref      TEXT,
  repo_ref     TEXT,
  status       TEXT NOT NULL DEFAULT 'active'
               CHECK (status IN ('active', 'retired')),
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_models_project
  ON project_models (project_id, kind, status);
CREATE INDEX IF NOT EXISTS idx_project_models_status
  ON project_models (status);
```

要点：

- `project_id` **NOT NULL**：模型清单是项目级资产，不存在「全平台通用模型」。理由见 §8 待拍板第 2 条。
- `kind` 是枚举 + `other`：够按类筛选即可，不追求覆盖所有水文学科分支。
- `inputs` / `outputs` 是**扁平的端口列表**，不是参数树。要表达「参数有哪些、默认值多少」时，写进 `conventions` 或 `doc_ref`。
- `callers` 存 `{model_id, name, role}` 而不是只存 ID：AI 拿到清单就能直接读，不必再发一次请求把 ID 换成名字。
- **没有** `updated_by` / `superseded_by`：`updated_at` 只记时间；谁改的看 `events`。

### 1.4 索引取舍

| 索引 | 服务的查询 |
|---|---|
| `idx_project_glossary_project (project_id, scope, topic)` | 列项目术语、按 scope / topic 过滤（最常用） |
| `idx_project_glossary_term (term)` | 跨项目搜词（`sap_glossary` 的 `q` 命中 `term` 时走这个） |
| `uq_project_glossary_term (project_id, term)` | 唯一性 + 单词精确查 |
| `idx_project_models_project (project_id, kind, status)` | 列项目模型、按 kind 过滤（最常用） |
| `idx_project_models_status (status)` | 管理列表按状态筛（Web 用） |

`definition` / `purpose` 上的模糊匹配走 `LIKE`，**不建索引**：数据量小（一个项目几十条），全表扫足够；建了索引也用不上。

---

## 2. 字段用途说明

### 2.1 `project_glossary`

| 字段 | 类型 | 约束 | 为什么需要它 |
|---|---|---|---|
| `term_id` | TEXT | PK，`trm_` + UUID | 行标识；改词名不改 ID，引用不失效 |
| `project_id` | TEXT | NOT NULL，FK → `projects` | 项目隔离：A 项目的「河段」不污染 B 项目 |
| `scope` | TEXT | NOT NULL，默认 `project`，枚举 `project/team/industry` | **本表的核心字段**：区分「项目术语」与「行业通用术语」；读取时按 scope 排序，项目内优先 |
| `topic` | TEXT | 可空 | 按主题分组（「水文」「调度」），避免一次把几十个词全塞进上下文 |
| `term` | TEXT | NOT NULL，与 `project_id` 联合唯一 | 被查询的词本身；唯一性保证一个词一个解释 |
| `definition` | TEXT | NOT NULL | 本项目语境下的定义——「河段指模型里的一段河道，上下游断面由 delft3d 的 grid 文件定义」这类话 |
| `source` | TEXT | 可空 | 定义出处（标准号 / 文档 / 会议），让新人能判断「这是不是拍脑袋写的」 |
| `status` | TEXT | NOT NULL，默认 `active`，枚举 `active/retired` | 软删除：退役的词保留行与历史，不再出现在默认读取里 |
| `created_by` | TEXT | 可空 | 谁登记的；缺失时为 `system` 或 null |
| `created_at` | TEXT | NOT NULL | 审计与排序 |
| `updated_at` | TEXT | NOT NULL | 判断定义是否过期 |

### 2.2 `project_models`

| 字段 | 类型 | 约束 | 为什么需要它 |
|---|---|---|---|
| `model_id` | TEXT | PK，`mdl_` + UUID | 行标识，也是 `sap_models` 的详情入参 |
| `project_id` | TEXT | NOT NULL，FK → `projects` | 项目隔离；模型清单是项目级资产 |
| `name` | TEXT | NOT NULL | 人读的名字（「水库优化调度模型」） |
| `kind` | TEXT | NOT NULL，默认 `other`，枚举见 DDL | 按类筛选与展示（产流 / 演进 / 调度 / 水质…） |
| `purpose` | TEXT | NOT NULL | **回答「它干什么」**：一句话说清模型在本项目里的职责与边界 |
| `inputs` | TEXT(JSON) | NOT NULL，默认 `[]` | **回答「输入是什么」**：端口列表 `{name, unit, description}` |
| `outputs` | TEXT(JSON) | NOT NULL，默认 `[]` | **回答「输出是什么」**：端口列表，含单位，避免拿错量纲 |
| `callers` | TEXT(JSON) | NOT NULL，默认 `[]` | **回答「谁调用它」**：上下游模型名，让新人看懂模型之间的串联关系 |
| `conventions` | TEXT | 可空 | **回答「项目里有什么约定」**：单位、时段、率定口径、命名规则等不成文但必须知道的规矩 |
| `doc_ref` | TEXT | 可空 | 文档位置（文档名 / 路径 / 链接），深读时去找 |
| `repo_ref` | TEXT | 可空 | 代码位置（仓库 + 路径），对齐 `project_repositories` 的登记 |
| `status` | TEXT | NOT NULL，默认 `active`，枚举 `active/retired` | 软删除：退役模型保留行，不出现在默认清单里 |
| `created_by` | TEXT | 可空 | 谁登记的 |
| `created_at` | TEXT | NOT NULL | 审计与排序 |
| `updated_at` | TEXT | NOT NULL | 判断模型描述是否过期 |

字段数：`project_glossary` 11 个，`project_models` 15 个。

---

## 3. Center 的读写 API

风格对齐 `center/src/http/routes/bootstrap.mjs`：handler 是同步函数，返回 `{status, body}`；错误返回 `{status, body: {ok:false, code, error}}`。路由在 `center/src/http/server.mjs` 的 `ROUTES` 数组里挂载。

**只读接口**（给 AI 宿主）：不写 `events`、不发 `command_id`，风格对齐 `routes/domain-knowledge.mjs`。
**写入接口**（给人 / Web）：写 `events`，风格对齐 `routes/data-assets.mjs`。

### 3.1 只读

#### `GET /glossary?project_id=<prj_…>&scope=<project|team|industry>&topic=<主题>&q=<关键词>&limit=<≤20>`

| 项 | 说明 |
|---|---|
| 入参 | `project_id` 必填；`scope` / `topic` / `q` 可选；`limit` 默认 20，上限 20 |
| `q` 匹配 | `term` 或 `definition`（`LIKE`，转义 `%` `_` `\`，对齐 `listDomainKnowledge` 的写法） |
| 排序 | `scope` 权重（project → team → industry），再按 `term` 升序 |
| 返回 | `{ items: [{term_id, project_id, scope, topic, term, definition, source, status}], truncated: boolean, limit: number }` |
| 截断 | 多取一条判断，不额外 COUNT |
| 错误 | `400 INVALID_ARGUMENT`（缺 `project_id`）；`400 GLOSSARY_SCOPE_INVALID`（`scope` 非法）；`404 PROJECT_NOT_FOUND`（项目不存在） |

#### `GET /project-models?project_id=<prj_…>&kind=<枚举>&q=<关键词>&limit=<≤20>`

| 项 | 说明 |
|---|---|
| 入参 | `project_id` 必填；`kind` / `q` 可选；`limit` 默认 20，上限 20 |
| `q` 匹配 | `name` 或 `purpose` |
| 排序 | `name` 升序 |
| 返回 | `{ items: [{model_id, project_id, name, kind, purpose, callers, doc_ref, repo_ref, status}], truncated, limit }` |
| 说明 | 清单**不返回** `inputs` / `outputs` / `conventions`，避免一次拉全量撑爆上下文；要看细节用详情接口 |
| 错误 | `400 INVALID_ARGUMENT`；`400 PROJECT_MODEL_KIND_INVALID`；`404 PROJECT_NOT_FOUND` |

#### `GET /project-models/:id?project_id=<prj_…>`

| 项 | 说明 |
|---|---|
| 入参 | 路径 `id` = `model_id`；query `project_id` 必填（跨项目隔离） |
| 返回 | 完整模型对象：`{model_id, project_id, name, kind, purpose, inputs[], outputs[], callers[], conventions, doc_ref, repo_ref, status, created_by, created_at, updated_at}` |
| 错误 | `400 INVALID_ARGUMENT`（缺 `project_id`）；`404 MODEL_NOT_FOUND`（模型不存在**或**不属于该 `project_id`——两者返回同一错误码，不泄露跨项目存在性） |

### 3.2 写入

四个写入接口都要求（见 §8 第 7 条）：

1. `assertProjectMember(db, req, project_id, 'project.write')`（对齐 `routes/requirements.mjs`）
2. **主体必须是 `human`**：`agent` / `service` 一律返回 `403 HUMAN_ACTION_REQUIRED`，不写库、不写 events
3. 写 `events`

#### `POST /glossary`

入参：`{project_id, term, definition, scope?, topic?, source?}`。`scope` 默认 `project`；`status` 固定 `active`。
返回：`{status: 201, body: <术语对象>}`。
错误：`400 INVALID_ARGUMENT`（缺 `term` / `definition` / `project_id`）；`400 GLOSSARY_SCOPE_INVALID`；`404 PROJECT_NOT_FOUND`；`403 PROJECT_MEMBER_REQUIRED`；`409 GLOSSARY_TERM_CONFLICT`（同项目同词已存在）。
事件：`object_type='project_glossary'`，`event_type='project_glossary.created'`，`reason=term`。

#### `PATCH /glossary/:id`

入参：`{definition?, topic?, source?, scope?, status?}`（部分更新；`status` 只接受 `active` / `retired`）。
返回：`{status: 200, body: <术语对象>}`。
错误：`404 GLOSSARY_TERM_NOT_FOUND`；`400 GLOSSARY_SCOPE_INVALID`；`400 GLOSSARY_STATUS_INVALID`；`403 PROJECT_MEMBER_REQUIRED`。
事件：`project_glossary.updated`（改定义）/ `project_glossary.retired`（`status` 变 `retired`）。

#### `POST /project-models`

入参：`{project_id, name, purpose, kind?, inputs?, outputs?, callers?, conventions?, doc_ref?, repo_ref?}`。
返回：`{status: 201, body: <模型对象>}`。
错误：`400 INVALID_ARGUMENT`；`400 PROJECT_MODEL_KIND_INVALID`；`404 PROJECT_NOT_FOUND`；`403 PROJECT_MEMBER_REQUIRED`。
事件：`project_models.created`，`reason=name`。

#### `PATCH /project-models/:id`

入参：`{name?, purpose?, kind?, inputs?, outputs?, callers?, conventions?, doc_ref?, repo_ref?, status?}`。
返回：`{status: 200, body: <模型对象>}`。
错误：`404 MODEL_NOT_FOUND`；`400 PROJECT_MODEL_KIND_INVALID`；`400 PROJECT_MODEL_STATUS_INVALID`；`403 PROJECT_MEMBER_REQUIRED`。
事件：`project_models.updated` / `project_models.retired`。

### 3.3 错误码汇总

| code | HTTP | 场景 |
|---|---|---|
| `INVALID_ARGUMENT` | 400 | 缺必填参数 |
| `GLOSSARY_SCOPE_INVALID` | 400 | `scope` 不在枚举内 |
| `GLOSSARY_STATUS_INVALID` | 400 | `status` 不在枚举内 |
| `PROJECT_MODEL_KIND_INVALID` | 400 | `kind` 不在枚举内 |
| `PROJECT_MODEL_STATUS_INVALID` | 400 | `status` 不在枚举内 |
| `GLOSSARY_TERM_NOT_FOUND` | 404 | 术语不存在 |
| `MODEL_NOT_FOUND` | 404 | 模型不存在，或不属于该 `project_id` |
| `PROJECT_NOT_FOUND` | 404 | 项目不存在 |
| `PROJECT_MEMBER_REQUIRED` | 403 | 非项目成员写 |
| `GLOSSARY_TERM_CONFLICT` | 409 | 同项目同词重复登记 |

### 3.4 落点文件

| 文件 | 内容 |
|---|---|
| `center/src/db/glossary.mjs` | 术语表数据访问：`createGlossaryTerm` / `getGlossaryTerm` / `listGlossaryTerms` / `updateGlossaryTerm` / `publicGlossaryTerm` |
| `center/src/db/project-models.mjs` | 模型表数据访问：`createProjectModel` / `getProjectModel` / `listProjectModels` / `updateProjectModel` / `publicProjectModel` |
| `center/src/db/enums.mjs` | 追加 `GLOSSARY_SCOPES` / `GLOSSARY_STATUSES` / `PROJECT_MODEL_KINDS` / `PROJECT_MODEL_STATUSES` |
| `center/src/http/routes/glossary.mjs` | `GET/POST /glossary`、`PATCH /glossary/:id` |
| `center/src/http/routes/project-models.mjs` | `GET /project-models`、`GET /project-models/:id`、`POST /project-models`、`PATCH /project-models/:id` |
| `center/src/http/server.mjs` | 两行 import + `ROUTES` 里两行展开 |
| `center/src/db/store.mjs` | `TABLES` 数组补两个表名（供 `reset()` 用） |

---

## 4. 两个 MCP 工具的 inputSchema 与返回结构

风格对齐 `mcp-center/server.mjs` 里现有的 `sap_me` / `sap_bootstrap` / `sap_domain_knowledge`：`inputSchema` 用 `type/properties/required/additionalProperties`，`outputSchema` 复用 `TOOL_OUTPUT_SCHEMA`，handler 走 `centerData()` + `sanitize()` + `capFields()`。两个工具都是**只读**，不加 `write: true`。

### 4.1 `sap_glossary`

```js
{
  name: 'sap_glossary',
  description:
    '项目术语表：查「某个词在本项目里指什么」。scope 区分项目专有术语与行业通用术语，'
    + '项目内优先。q 匹配 term / definition。只读。',
  inputSchema: {
    type: 'object',
    properties: {
      project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
      q: { type: 'string', description: '关键词，匹配 term / definition' },
      topic: { type: 'string', description: '主题过滤，如「水文」「调度」' },
      scope: { type: 'string', enum: ['project', 'team', 'industry'], description: '只看某一范围' },
      limit: { type: 'integer', description: '返回条数上限（≤20）' },
    },
    required: ['project_id'],
    additionalProperties: false,
  },
  outputSchema: TOOL_OUTPUT_SCHEMA,
  handler: async (args, ctx) => {
    const projectId = requireString(args, 'project_id');
    const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
    const payload = await centerData({
      method: 'GET',
      path: '/glossary',
      query: {
        project_id: projectId,
        q: optionalString(args, 'q'),
        topic: optionalString(args, 'topic'),
        scope: optionalString(args, 'scope'),
        limit,
      },
      config: ctx.config,
      fetchImpl: ctx.fetchImpl,
    });
    return capFields(sanitize(payload), ['items'], limit);
  },
}
```

返回（Center 原样透传，`sanitize` 只剔敏感键，`capFields` 补 `truncated` / `limit`）：

```json
{
  "items": [
    {
      "term_id": "trm_9f2c…",
      "project_id": "prj_demo",
      "scope": "project",
      "topic": "水文",
      "term": "河段",
      "definition": "本项目指模型网格中的一段河道，上下游断面由率定文件 grid.csv 定义，不等于自然河段。",
      "source": "项目需求文档 R-012",
      "status": "active"
    }
  ],
  "truncated": {},
  "limit": 20
}
```

### 4.2 `sap_models`

**带 `model_id` 查详情，不带查清单**（契约 §4.2）。`project_id` 始终必填，详情也用它做隔离。

```js
{
  name: 'sap_models',
  description:
    '项目模型清单与详情：有哪些模型、它干什么、输入输出是什么、谁调用它、项目里有什么约定。'
    + '不带 model_id 返回清单（摘要）；带 model_id 返回详情（含 inputs / outputs / callers / conventions）。'
    + '只读。',
  inputSchema: {
    type: 'object',
    properties: {
      project_id: { type: 'string', description: '项目 ID（prj_…），必填' },
      model_id: { type: 'string', description: '模型 ID（mdl_…）；给出则返回详情，否则返回清单' },
      kind: {
        type: 'string',
        enum: ['rainfall_runoff', 'routing', 'reservoir_dispatch', 'water_quality',
               'groundwater', 'hydraulic', 'statistical', 'other'],
        description: '按模型类型过滤（仅清单模式）',
      },
      q: { type: 'string', description: '关键词，匹配 name / purpose（仅清单模式）' },
      limit: { type: 'integer', description: '清单条数上限（≤20）' },
    },
    required: ['project_id'],
    additionalProperties: false,
  },
  outputSchema: TOOL_OUTPUT_SCHEMA,
  handler: async (args, ctx) => {
    const projectId = requireString(args, 'project_id');
    const modelId = optionalString(args, 'model_id');
    if (modelId) {
      const payload = await centerData({
        method: 'GET',
        path: `/project-models/${encodeURIComponent(modelId)}`,
        query: { project_id: projectId },
        config: ctx.config,
        fetchImpl: ctx.fetchImpl,
      });
      return sanitize(payload);
    }
    const limit = Math.min(optionalInt(args, 'limit') ?? MAX_ITEMS, MAX_ITEMS);
    const payload = await centerData({
      method: 'GET',
      path: '/project-models',
      query: {
        project_id: projectId,
        kind: optionalString(args, 'kind'),
        q: optionalString(args, 'q'),
        limit,
      },
      config: ctx.config,
      fetchImpl: ctx.fetchImpl,
    });
    return capFields(sanitize(payload), ['items'], limit);
  },
}
```

返回（清单模式）：

```json
{
  "items": [
    {
      "model_id": "mdl_4a71…",
      "project_id": "prj_demo",
      "name": "水库优化调度模型",
      "kind": "reservoir_dispatch",
      "purpose": "在满足下游生态流量与防洪限制的前提下，按入库预报求解密闭水库的日放水过程。",
      "callers": [
        { "model_id": "mdl_9c02…", "name": "降雨径流模型", "role": "upstream" },
        { "model_id": "mdl_1e55…", "name": "调度成果报表", "role": "report" }
      ],
      "doc_ref": "docs/模型说明-水库优化调度.md",
      "repo_ref": "sap-hydro/models/dispatch",
      "status": "active"
    }
  ],
  "truncated": {},
  "limit": 20
}
```

返回（详情模式，`model_id` 给出）：

```json
{
  "model_id": "mdl_4a71…",
  "project_id": "prj_demo",
  "name": "水库优化调度模型",
  "kind": "reservoir_dispatch",
  "purpose": "在满足下游生态流量与防洪限制的前提下，按入库预报求解密闭水库的日放水过程。",
  "inputs": [
    { "name": "入库流量", "unit": "m³/s", "description": "日尺度，来自降雨径流模型出口" },
    { "name": "库水位", "unit": "m", "description": "时段初值" }
  ],
  "outputs": [
    { "name": "放水流量", "unit": "m³/s", "description": "日尺度" },
    { "name": "末库水位", "unit": "m", "description": "时段末值" }
  ],
  "callers": [
    { "model_id": "mdl_9c02…", "name": "降雨径流模型", "role": "upstream" }
  ],
  "conventions": "单位统一 m³/s 与 m；计算时段为日；率定期 2015–2020，检验期 2021–2023；模型输出文件名固定为 dispatch_<yyyy>.csv。",
  "doc_ref": "docs/模型说明-水库优化调度.md",
  "repo_ref": "sap-hydro/models/dispatch",
  "status": "active",
  "created_by": "act_…",
  "created_at": "2026-11-02T03:14:00.000Z",
  "updated_at": "2026-12-20T08:02:00.000Z"
}
```

**错误**：`INVALID_ARGUMENT`（缺 `project_id`，或 `model_id` / `kind` / `limit` 类型非法 → MCP `isError`）；`PROJECT_NOT_FOUND`、`MODEL_NOT_FOUND` 由 Center 返回，`centerCall` 抛 `CenterRequestError`，MCP 层转成 `isError` + `code`。

### 4.3 落点与工具计数

| 文件 | 改动 |
|---|---|
| `mcp-center/server.mjs` | `TOOLS` 数组里加两个工具（放在 `sap_domain_knowledge` 之后，保持「知识类」相邻） |
| `test/mcp-center/mcp.test.mjs` | `tools/list` 断言从 **43 → 45**，`expected` 数组按 TOOLS 顺序插入两个名字 |

---

## 5. 与 `docs/04_客户端接入契约.md` §4.2 的对应关系

### 5.1 `sap_glossary`

契约：`{project_id?, q?, topic?}` → `{terms[{term, definition, project_specific, source}]}`

| 契约字段 | 本设计来源 | 说明 |
|---|---|---|
| `terms[]` | `items[]` | **偏差**：契约写 `terms`，本设计用 `items`（与 `sap_domain_knowledge` / `sap_conventions` 的 `{items, truncated, limit}` 一致）。实现时以本设计为准，并同步修订契约 §4.2 的返回列 |
| `term` | `project_glossary.term` | 直接对应 |
| `definition` | `project_glossary.definition` | 直接对应 |
| `project_specific` | **派生**：`scope === 'project'` | 不单独建列。契约要的是布尔，本设计用三值 `scope` 表达更多信息；`project_specific = (scope === 'project')` |
| `source` | `project_glossary.source` | 直接对应 |
| （契约未列） | `scope` / `topic` / `term_id` | 额外返回：`scope` 让 AI 知道「这是行业标准还是本项目说法」，`topic` 便于分组，`term_id` 便于后续引用 |

### 5.2 `sap_models`

契约：`{project_id, model_id?}` → 无 `model_id` 清单；有 → 详情（输入/输出/调用方/约定）

| 契约要求 | 本设计来源 |
|---|---|
| 清单（无 `model_id`） | `GET /project-models` → `{items[], truncated, limit}` |
| 详情（有 `model_id`） | `GET /project-models/:id` → 完整模型对象 |
| 输入 | `project_models.inputs[]` → `{name, unit, description}` |
| 输出 | `project_models.outputs[]` → `{name, unit, description}` |
| 调用方 | `project_models.callers[]` → `{model_id, name, role}` |
| 约定 | `project_models.conventions`（自由文本） |
| 「模型干什么」 | `project_models.purpose` |

**与契约的偏差（需在契约里补记）**：

1. 返回键名用 `items` 而非 `terms` / 无名数组。
2. 详情模式额外要求 `project_id`（契约的入参表里 `project_id` 在 `sap_models` 上是必填，本设计保持，但要在契约里写清「详情也用 `project_id` 隔离」）。
3. 契约未列 `kind` / `q` / `limit` 三个入参，本设计补上（`sap_models` 清单模式需要筛选与截断）。

---

## 6. 测试计划

### 6.1 Center 路由测试（`test/center/glossary.test.mjs`、`test/center/project-models.test.mjs`）

沿用 `test/center/bootstrap.test.mjs` 的骨架：`openStoreAsync(os.tmpdir())` + `createServer(db)` + `fetch`，`after()` 里关连接删文件。

**`glossary.test.mjs`：4 条**

| # | 用例 | 断言 |
|---|---|---|
| 1 | 缺 `project_id` | 400 + `code === 'INVALID_ARGUMENT'` |
| 2 | 种子数据（1 条 `scope='project'`、1 条 `scope='industry'`），带 `scope=industry` 查询 | 200；只回 1 条；`items[0].scope === 'industry'`；`truncated.limit === 20` |
| 3 | `q=<定义里的词>` | 200；命中 `definition` 的那条（证明 `q` 不只匹配 `term`） |
| 4 | 无令牌 `POST /glossary` 重复登记同词 | 第一次 201；第二次 409 + `code === 'GLOSSARY_TERM_CONFLICT'`；`listEvents` 里有 `project_glossary.created` 一条 |

**`project-models.test.mjs`：4 条**

| # | 用例 | 断言 |
|---|---|---|
| 1 | 缺 `project_id` | 400 + `INVALID_ARGUMENT` |
| 2 | 带 `model_id` 查详情 | 200；`inputs` / `outputs` / `callers` 是数组且长度正确；`conventions` 非空 |
| 3 | 用 A 项目的 `model_id` + B 项目的 `project_id` 查 | 404 + `code === 'MODEL_NOT_FOUND'`（跨项目隔离，不泄露存在性） |
| 4 | 清单模式 `limit=1`，项目里有 2 个模型 | 200；`items.length === 1`；`truncated.items === 2`；清单项**不含** `inputs` 键 |

### 6.2 MCP 工具测试（`test/mcp-center/mcp.test.mjs`，mock Center）

沿用现有骨架：spawn 真实 server 进程 + 本地 mock Center，校验请求路径、Bearer、参数编码与返回形状。

| # | 用例 | 断言 |
|---|---|---|
| 1 | `tools/list` 暴露 45 个工具 | `expected` 数组含 `sap_glossary`、`sap_models`；两个工具都有 `inputSchema.type === 'object'` 与 `outputSchema` |
| 2 | `sap_glossary` 走 `/sap-cloud/api/glossary` | mock 收到请求；`query.project_id` / `query.q` / `query.scope` 正确；带 `Bearer`；返回 `items` 与 `truncated` |
| 3 | `sap_glossary` 缺 `project_id` | MCP `isError`；`code === 'INVALID_ARGUMENT'`；**mock 未收到请求** |
| 4 | `sap_models` 不带 `model_id` | 走 `/project-models`；返回 `items`；`truncated` 存在 |
| 5 | `sap_models` 带 `model_id` | 走 `/project-models/<id>` 且带 `query.project_id`；返回体**直接是模型对象**（无 `items` 键）；`inputs` 是数组 |
| 6 | `sap_models` 的 Center 404 | mock 回 404 + `{code:'MODEL_NOT_FOUND'}`；MCP `isError`；`code === 'MODEL_NOT_FOUND'` |

合计：Center 8 条，MCP 6 条。

### 6.3 数据层测试（`test/center/glossary-db.test.mjs`，可选但建议）

| # | 用例 |
|---|---|
| 1 | `createGlossaryTerm` 生成 `trm_` 前缀 ID；`createProjectModel` 生成 `mdl_` 前缀 ID |
| 2 | 非法 `scope` / `kind` 抛 `GLOSSARY_SCOPE_INVALID` / `PROJECT_MODEL_KIND_INVALID` |
| 3 | `listGlossaryTerms` 的排序：`scope` 权重 project → team → industry |
| 4 | `updateGlossaryTerm` 把 `status` 改 `retired` 后，默认列表不再返回该行 |

### 6.4 三库冒烟

`npm run db:smoke -- all` 需要覆盖新表：建表、插入、按 scope / kind 过滤、唯一约束冲突。三库都要过（PG 的 `BOOLEAN` 改写、MySQL 的 `VARCHAR(255)` 索引列都要验证）。

---

## 7. 迁移注意

### 7.1 启动时自动建表，不需要手工脚本

`center/src/db/store.mjs` 的 `migrateSync()`（SQLite / 桥接方言）与 `migrate()`（PG / MySQL）都是这个流程：

1. 启动自检保留字（`findReservedWords`）；
2. 旧库列改名（`COLUMN_RENAMES`）；
3. **逐条执行 `schemaStatements(schema, dialect)`**——把 `schema.sql` 翻译成目标库 DDL 后执行；
4. 增量补列 / 补约束（`ensureColumn` / `ensureCheckValues*`）；
5. `defineIndex()` 建索引。

第 3 步对**所有** `CREATE TABLE IF NOT EXISTS` 语句无差别执行，所以**新表只要写进 `schema.sql`，下次 Center 启动就会自动建**。`ensureColumn` 那套「旧库安全阀」只用于给**已存在的表**补列，新表不需要。

→ **结论**：不需要手工迁移脚本；把 DDL 加进 `schema.sql`，重启 Center 即可。部署侧唯一动作是重启进程。

### 7.2 三个必须注意的点

1. **建表顺序**：`project_glossary` / `project_models` 的外键指向 `projects`。**MySQL 在 `CREATE TABLE` 时就校验被引用表是否存在**（`schema.sql` 第 514 行已有注释），SQLite 可以后建。所以两张新表必须写在 `projects`（第 8 行）之后。建议追加在 `schema.sql` 末尾（`settings` 之后），并加一段注释说明「知识类表」。
2. **`reset()` 的表清单**：`store.mjs` 的 `TABLES` 数组是 `reset()` 删表用的硬编码清单（按依赖倒序）。**新表不加进去，`npm test` 里依赖 `reset()` 的用例不会删这两张表**，会留下脏数据。必须补：
   - `project_glossary`、`project_models` 加在 `projects` 之前（它们依赖 `projects`）。
3. **`schema.sql` 的保留字自检**：新列名若撞上 `MYSQL_RESERVED` / `POSTGRES_RESERVED`，启动直接抛 `SCHEMA_RESERVED_WORD`。本设计的列名已逐一对过表（见 §1.1），实现时若新增列必须重跑一次自检。

### 7.3 现有数据不受影响

两张表都是**全新表**，不改任何已有表的列、约束、索引；不写 `COLUMN_RENAMES`、不加 `ensureColumn`。已有的 `llm_models`（AI 模型配置）与 `data_assets.kind='model'`（模型数据文件）保持原样，与 `project_models` 的分工见 §1.3 注释。

---

## 8. 拍板结论

> 监管者暂定，负责人可推翻。推翻后同步改本表、契约 §4.2、以及实现。

| # | 议题 | 结论 | 理由 |
|---|---|---|---|
| 1 | 行业通用术语挂在哪 | `project_glossary.project_id` **NOT NULL**，行业术语也挂项目下（`scope='industry'`） | 项目制资产，简单；跨项目共享是 L7 的事，现在不做。`sap_glossary` 的 `project_id` 保持必填 |
| 2 | 模型清单是否跨项目共享 | **不共享**，`project_id` NOT NULL | 同上。A 项目要用 B 项目的模型，再登记一条 |
| 3 | `model_id` 列名 | **保持 `model_id`**，不改 | 表名已隔离（`project_models` vs `llm_models`），ID 前缀不同（`mdl_` vs `llm_`），改名要动契约/路由/工具/前端，收益小于成本。文档里注明区别即可 |
| 4 | `sap_glossary` 返回键名 | **统一 `items`**，同步修订契约 §4.2 | 与 `sap_domain_knowledge` / `sap_conventions` 一致，AI 不用记两套 |
| 5 | 模型 `kind` 枚举 | 按规格给的 8 值 + `other` | 够分类；以后加值走 `ensureCheckValues` |
| 6 | `callers` 存法 | 存 `{model_id, name, role}` 快照 | 设计要小。读取时若 `model_id` 命中本项目模型，用当前 `name` 覆盖，避免改名后过期 |
| 7 | 写入权限 | 项目成员可写，但 **agent 一律拒绝**（返回 `HUMAN_ACTION_REQUIRED`） | 术语与模型清单是知识资产，写错会污染所有 AI 判断。当前「人写 AI 读」；等 Phase 4 有建议态再放开 agent 写 |

> **2026-12-31 修正 —— 只针对 L4 领域知识，上面七条结论不动。**
> 第 1 条「跨项目共享是 L7 的事，现在不做」的适用范围**限于 `project_glossary`（术语表）**。
> `domain_knowledge`（L4）改为：`project_id` 只表示归属，可见性由 `scope` 决定 ——
> `scope='project'` 只在本项目可见；`scope='team' / 'industry'` 是跨项目只读参考，任何项目都能检索到。
> 写入时 `scope != 'project'` 且未指定 `project_id`，默认归平台侧系统项目 `prj_platform`（`project_kind='system'`，不进项目列表），
> 项目归档/删除不影响行业知识。行业知识只存一份。
> 依据 `dmem_ec91c2f9bb6342ea87078edf5c8db676`；实现见 `center/src/db/domain-knowledge.mjs`，
> 归属机制复用 `center/src/db/platform-project.mjs`，与 `docs/平台与项目资产库.md` 的四档 scope 一致。

补充两点：

- 第 7 条与 `auth/policy.mjs` 的 `HUMAN_ONLY` 机制一致：写入路由先 `assertProjectMember`，再校验 `actor.type === 'human'`。
- 第 6 条的「读取时用当前 name 覆盖」是读取期行为，不改快照本身；快照仍保留录入时的名字，便于追溯。

---

## 9. 实现顺序（给实现者）

1. `center/src/db/enums.mjs` 加四个枚举常量。
2. `center/src/db/schema.sql` 末尾追加两张表 + 索引（注释说明「知识类表」）。
3. `center/src/db/store.mjs` 的 `TABLES` 补两个表名。
4. `center/src/db/glossary.mjs`、`center/src/db/project-models.mjs`（CRUD + events）。
5. `center/src/http/routes/glossary.mjs`、`center/src/http/routes/project-models.mjs`。
6. `center/src/http/server.mjs` 挂路由。
7. `mcp-center/server.mjs` 加两个工具；`test/mcp-center/mcp.test.mjs` 的 43 → 45。
8. 测试：`test/center/glossary.test.mjs`、`test/center/project-models.test.mjs`、MCP 6 条。
9. 跑 `npm test` + `npm run db:smoke -- all`。
10. 同步修订 `docs/04_客户端接入契约.md` §4.2 与 §9 实现进度。
