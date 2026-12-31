# AGENTS｜Center

给后续 Agent 的 Center 开发约定。设计依据：`docs/00_平台能力模型.md`；历史设计归档在 `docs/bak/`。

## 目录约定

- `bin/center.mjs`：进程入口，只负责启动、环境变量、优雅退出。
- 配置分两层，**不要再新增环境变量或配置文件**：
  - 启动只认四个环境变量：`SAP_CENTER_PORT` / `SAP_CENTER_HOST` / `SAP_CENTER_DB` / `SAP_CENTER_DB_TYPE`
    （用 `SAP_` 前缀避免和别的环境撞名；旧的 `CENTER_*` 仅作迁移期兼容）。
  - HTTPS 两个（基础设施，不是业务配置）：`SAP_CENTER_TLS_DIR` / `SAP_CENTER_HTTPS`。
    **没有单独的 HTTPS 端口**：有证书时 `SAP_CENTER_PORT`（默认 8787）同时接受
    HTTP 与 HTTPS（`src/http/connection-server.mjs` 按首字节分流），
    浏览器用 `https://HOST:8787`，本机脚本继续用 `http://127.0.0.1:8787`。
    证书由 mkcert 生成，见 `docs/HTTPS与录音.md`。
  - `SAP_CENTER_DB` 必须是 PostgreSQL 连接串（`postgres://user:pass@host:5432/db`）；
    SQLite 与 MySQL 方言均已下线（PG 能支撑后续 RAG 向量检索）。
    `SAP_CENTER_DB_TYPE` 只在连接串无法推断类型时才需要。方言架构见 `docs/数据库适配层.md`。
  - 其余全部在数据库 `settings` 表：读写走 `src/db/settings.mjs`，界面在「平台设置 → 运行配置」，
    HTTP 是 `GET/PATCH /settings`。加配置项先往 `SETTING_DEFAULTS` 里登记。
  - 旧 `config.json` 只在首次启动时迁一次（`importLegacyConfig`），之后不再读。
- 数据库适配层：`src/db/dialect.mjs`（选方言 / 解析连接串）、`src/db/sql-rewrite.mjs`（SQL 差异）、
  `src/db/schema-translate.mjs`（schema.sql → 各库 DDL）、`src/db/dialects/*`（每个库一个实现）。
  **业务侧只写 SQLite 风格 SQL**，差异在适配层收口；新增数据库只动适配层，`db/*.mjs` 不改。
- `src/http/server.mjs`：HTTP 服务、路由匹配、JSON 收发、错误映射。
  `createServer(db, { tls: { cert, key } })` 单端口同时接受 HTTP 与 HTTPS；
  分流实现见 `src/http/connection-server.mjs`，TLS 配置解析见 `src/http/tls.mjs`
  （证书在 `certs/center.crt` + `center-key.pem` 时启用，缺失则自动降级为纯 HTTP，不报错）。
  录音用 `getUserMedia()`，非 localhost 访问必须走 HTTPS，见 `docs/HTTPS与录音.md`。
- `src/http/routes/*.mjs`：按领域拆分路由（projects / trunk / requirements / tasks / submissions / changes）。
- `src/db/store.mjs`：连接、迁移、重置；`src/db/schema.sql` 是唯一建表来源。
- `src/db/json.mjs`、`enums.mjs`、`events.mjs`：工具、枚举、事件。
- 资产库（平台侧 / 项目侧，见 `docs/平台与项目资产库.md`）：
  - `src/db/documents.mjs` + `document-files.mjs`：文档元数据与文件落盘（文件存 SAP 服务器，库里只存路径）
  - `src/db/data-assets.mjs`：大数据登记（DEM / 遥感 / 模型数据，只记位置与联系人）
  - `src/db/environments.mjs` + `secrets.mjs`：部署环境与凭据（AES-256-GCM 加密，对外只给脱敏提示）
  - `src/db/features.mjs`：功能清单（需求 → 功能点 → 操作手册 / 录屏）
  - `src/db/platform-project.mjs`：平台侧资产的系统项目归属（`prj_platform`）
- `src/db/{projects,trunk,requirements,tasks,submissions,changes}.mjs`：核心链数据访问。
- `src/db/{conventions,workflows,definition-events}.mjs`：T12 约定包、编排模板与全局定义事件。
- `src/db/artifacts.mjs`、`src/contracts/openapi.mjs`：T13 项目制品、OpenAPI 校验、同源文档与 Mock。
- `src/ai/`：模型接入（T8），只产出建议，不产生已生效状态。T14 未授权前不得让 AI 自动创建任务。
- 前端产物：Center 直接托管 `web/dist`（`http/server.mjs` 的 `serveStatic`，目录由 `webDist()` 读配置决定），
  center 里不另存一份构建产物。
- `src/store.mjs`、`src/server.mjs`：兼容旧引用的**门面**，新代码请直接引用 `db/*` 与 `http/*`。
- `../test/center/*.test.mjs`：按层新增测试文件，如 `../test/center/requirement.test.mjs`。
  测试统一放在仓库根 `test/<模块>/`，不放在 `center/test/`。

## 命名约定

- 文件用小写中划线或单义词：`store.mjs`、`init-db.mjs`。
- 函数用动词短语：`createTrunkItem`、`listEvents`、`updateTrunkItemStatus`。
- 数据库字段一律 `snake_case`；JS 对象兼容 `camelCase` 入参（`pick()` 处理）。
- 表名、状态枚举、字段名必须与当前实现和有效决定一致；历史设计见 `docs/bak/`，如需调整先改文档再改代码。

## ID 前缀约定

`item_` 主干条目、`req_` 需求、`asm_` 评估、`dec_` 决定、`task_` 任务、
`clm_` 认领、`sub_` 提交、`rev_` 评审、`chg_` 主干变更、`imp_` 影响项、
`evt_` 事件、`prj_` 项目、`atk_` 自动化任务、`arun_` 自动化运行。前缀后用 `crypto.randomUUID()` 去横线，保证全局唯一且可读。

## 存储约定

- JSON 数组/对象字段（`relations`、`source_refs`、`done_when` 等）存 TEXT，
  写入用 `encodeJson()`，读出用 `decodeJson()`，禁止在 SQL 里手工拼接 JSON。
- 时间统一 ISO 8601 字符串（`new Date().toISOString()`），不存时间戳数字。
- 布尔值存 `INTEGER` 0/1（如 `reviews.self_review`）。
  PostgreSQL 上由方言层翻译成 `BOOLEAN`：写入时 `0/1` → `true/false`，读出时再转回 `0/1`，
  业务代码不用改。判断「哪些列是布尔」按命名约定：`is_*` / `has_*` / `can_*` / `enabled` /
  `self_review` / `built_in`。
  **反过来也要小心**：因为判定是「看列名」，`is_*` 的列在 PG 上一定是布尔。
  想要 0/1 语义又不想被当布尔，就别用 `is_*` 前缀（例如 `projects.project_kind` 用
  `'normal' / 'system'` 枚举，而不是 `is_system INTEGER`）。
- `schema.sql` 里不允许用目标库保留字当列名（`key` 是 MySQL 保留字，历史上因此改过两处列名）；
  启动时会自检并报 `SCHEMA_RESERVED_WORD`。
- 每个状态变更都要写 `events`，操作者、时间、理由不得缺失。
- 状态机以 `schema.sql` 的 CHECK 约束为准，代码层同样校验。

## 测试方式

```powershell
npm test
# 或根目录：node --test test/center/

# 数据库相关（需要外部库时）
npm run db:doctor            # 连库、建表、读写与事务回滚（跟 SAP_CENTER_DB 走）
npm run db:smoke             # PG 业务冒烟（31 步，需 sap-postgres 容器已启动）
npm test                     # SQLite 已下线；全量测试跑在 PG 上（见 test/center/setup-env-pg.mjs）
```

- 用 `node:test` + `node:assert/strict`。
- 测试库用 `os.tmpdir()` 下的临时路径命名，`openStoreAsync` 会映射成 PG 隔离 schema；`after()` 里 `db.close()` 即清理。
- 每层新增功能配一个同名测试文件；不要依赖真实 `data/center.db`。
- `../test/center/db-smoke.mjs` 需要外部数据库，因此**不进默认 `npm test`**；改方言后手动跑一次 `npm run db:smoke`。
- 全量测试默认跑在真实 PostgreSQL 上：`test/center/setup-env-pg.mjs` 设 `SAP_TEST_PG_URL`，
  `openStoreAsync` 把 `os.tmpdir()` 下的路径映射成 `sap_test` 里的隔离 schema。
  想跑纯 SQLite 语义（现已无此方言）或换库：`$env:SAP_TEST_PG_URL = "postgres://…"; npm run test:pg`。
- 方言层的纯函数（`sql-rewrite.mjs` / `schema-translate.mjs`）由 `../test/center/dialect.test.mjs` 覆盖，改这两层必须同步更新该测试。

## 禁止事项

- 第三方依赖：默认不引入；确需引入时先评估必要性、体积并锁定版本（与根 `AGENTS.md` 一致）。
- 提交推送：`gh auth setup-git` 配好鉴权后（一次性），用 `git add` + `git commit` + `git push`。
- 禁止静默覆盖历史：旧记录保留状态与事件，新结论写新行。
- 禁止把 AI 建议直接写成已确认状态；建议与确认必须分字段/分记录。
