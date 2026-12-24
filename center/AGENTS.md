# AGENTS｜Center

给后续 Agent 的 Center 开发约定。设计依据：`docs/00_平台能力模型.md`；历史设计归档在 `docs/bak/`。

## 目录约定

- `bin/center.mjs`：进程入口，只负责启动、环境变量、优雅退出。
- 配置分两层，**不要再新增环境变量或配置文件**：
  - 启动只认三个环境变量：`SAP_CENTER_PORT` / `SAP_CENTER_HOST` / `SAP_CENTER_DB`
    （用 `SAP_` 前缀避免和别的环境撞名；旧的 `CENTER_*` 仅作迁移期兼容）。
  - 其余全部在数据库 `settings` 表：读写走 `src/db/settings.mjs`，界面在「平台设置 → 运行配置」，
    HTTP 是 `GET/PATCH /settings`。加配置项先往 `SETTING_DEFAULTS` 里登记。
  - 旧 `config.json` 只在首次启动时迁一次（`importLegacyConfig`），之后不再读。
- `src/http/server.mjs`：HTTP 服务、路由匹配、JSON 收发、错误映射。
- `src/http/routes/*.mjs`：按领域拆分路由（projects / trunk / requirements / tasks / submissions / changes）。
- `src/db/store.mjs`：连接、迁移、重置；`src/db/schema.sql` 是唯一建表来源。
- `src/db/json.mjs`、`enums.mjs`、`events.mjs`：工具、枚举、事件。
- `src/db/{projects,trunk,requirements,tasks,submissions,changes}.mjs`：核心链数据访问。
- `src/db/{conventions,workflows,definition-events}.mjs`：T12 约定包、编排模板与全局定义事件。
- `src/db/artifacts.mjs`、`src/contracts/openapi.mjs`：T13 项目制品、OpenAPI 校验、同源文档与 Mock。
- `src/ai/`：模型接入（T8），只产出建议，不产生已生效状态。T14 未授权前不得让 AI 自动创建任务。
- 前端产物：Center 直接托管 `web/dist`（`http/server.mjs` 的 `serveStatic`，目录由 `webDist()` 读配置决定），
  center 里不另存一份构建产物。
- `src/store.mjs`、`src/server.mjs`：兼容旧引用的**门面**，新代码请直接引用 `db/*` 与 `http/*`。
- `test/*.test.mjs`：按层新增测试文件，如 `test/requirement.test.mjs`。

## 命名约定

- 文件用小写中划线或单义词：`store.mjs`、`init-db.mjs`。
- 函数用动词短语：`createTrunkItem`、`listEvents`、`updateTrunkItemStatus`。
- 数据库字段一律 `snake_case`；JS 对象兼容 `camelCase` 入参（`pick()` 处理）。
- 表名、状态枚举、字段名必须与当前实现和有效决定一致；历史设计见 `docs/bak/`，如需调整先改文档再改代码。

## ID 前缀约定

`item_` 主干条目、`req_` 需求、`asm_` 评估、`dec_` 决定、`task_` 任务、
`clm_` 认领、`sub_` 提交、`rev_` 评审、`chg_` 主干变更、`imp_` 影响项、
`evt_` 事件、`prj_` 项目。前缀后用 `crypto.randomUUID()` 去横线，保证全局唯一且可读。

## 存储约定

- JSON 数组/对象字段（`relations`、`source_refs`、`done_when` 等）存 TEXT，
  写入用 `encodeJson()`，读出用 `decodeJson()`，禁止在 SQL 里手工拼接 JSON。
- 时间统一 ISO 8601 字符串（`new Date().toISOString()`），不存时间戳数字。
- 布尔值存 `INTEGER` 0/1（如 `reviews.self_review`）。
- 每个状态变更都要写 `events`，操作者、时间、理由不得缺失。
- 状态机以 `schema.sql` 的 CHECK 约束为准，代码层同样校验。

## 测试方式

```powershell
npm test
# 或根目录：node --test center/test/
```

- 用 `node:test` + `node:assert/strict`。
- 测试库必须落在 `os.tmpdir()`，`after()` 里关闭连接并删除文件。
- 每层新增功能配一个同名测试文件；不要依赖真实 `data/center.db`。

## 禁止事项

- 第三方依赖：默认不引入；确需引入时先评估必要性、体积并锁定版本（与根 `AGENTS.md` 一致）。
- 提交推送：`gh auth setup-git` 配好鉴权后（一次性），用 `git add` + `git commit` + `git push`。
- 禁止静默覆盖历史：旧记录保留状态与事件，新结论写新行。
- 禁止把 AI 建议直接写成已确认状态；建议与确认必须分字段/分记录。
