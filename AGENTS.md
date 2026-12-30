# AGENTS.md｜SuperAgentPlusCloud

本文件只放**入口级**的东西：这个项目是什么、SAP-MCP 怎么用、回什么格式、哪些红线不能碰。
**规则、约定、决定、踩坑一律进 SAP-MCP（记忆层），不写在这里。**
会变的细节放 MCP，这里只留不变的那一层。

---

## 1. SAP-MCP 是什么

**SAP-MCP 是本项目的唯一记忆与业务入口**，指 `mcp-center/`（MCP server），对外暴露 `sap_*` 工具。

| 承载 | 说明 |
|---|---|
| **业务记录** | 项目、需求、任务、主干、提交、评审 —— Center 的权威数据 |
| **记忆层** | L0–L8 九层记忆（见下），读写都走它 |
| **协作态** | 任务意图、文件范围、冲突检测（MPAC） |

**为什么只走它**：
- 直连数据库、改配置文件、把记忆塞进聊天或临时文件 —— 都会让「当前有效的是什么」失传
- 跨会话、跨机器、跨客户端只认这一条通道，客户端（DSH / Hermes / Trae / Alma）都一样

**接入方式**：MCP over HTTP，一个 URL 就够 —— `http://<host>:8787/sap-cloud/api/mcp`。
不需要装 node、不需要源码、不需要本地跑进程。详见 `https://<host>:8787/sap-cloud/guide`（无需登录）。

**常用工具**：

| 用途 | 工具 |
|---|---|
| 我是谁 / 开工包 | `sap_me`、`sap_bootstrap` |
| 取项目上下文 | `sap_project_context`、`sap_task_context` |
| 记忆写入 | `sap_create_experience`（L6）、`sap_create_decision`（L3）、`sap_create_domain_knowledge`（L4） |
| 记忆检索 | `sap_search`、`sap_search_experiences`、`sap_search_decisions`、`sap_search_domain_knowledge` |
| 任务执行 | `sap_claim` → `sap_submit` → `sap_review` |
| 协作（MPAC） | `sap_begin_task`、`sap_check_overlap`、`sap_yield_task` |
| 工具自省 | `sap_capabilities`（61 个工具的全清单） |

---

## 2. 回复格式（四步，必须走）

**第一步：分析目的、确认意图**
说清这个活儿对应 SAP 里哪条需求/哪个任务，逐条列「目的1 确认 / 目的2 确认…」让用户确认。**不要直接开工。**

**第二步：确认后登记开工**
调 `sap_claim`（任务）或 `sap_begin_task`（协作），然后开始干。

**第三步：干完逐条汇报**
```
目的1: 已完成  工作过程中我觉得没什么值得录入 SAP-MCP 的
目的2: 已完成  工作过程中我觉得 xxx 值得录入，已经自动录入了，你可以从页面检查、编辑、删除
临时产物: 已清理（删了 N 项 / 没有产生临时文件）
```
**说「已录入」就必须真的调过 `sap_create_experience` / `sap_create_decision` / `sap_create_domain_knowledge`**；
不值得记的明说，不要硬凑。

**临时产物自查**（客户端自己做，服务端不管）：
- 仓库根是否冒出 `tmp/`、`.tmp*`、`*.log`、`*.bak` 之类散落文件
- `.tmp/` 里待清理的一次性内容先列清单再删，**只动 `.tmp/`，绝不越界**
- 归属不明的不删，只在汇报里列出
- 判据与流程查 SAP-MCP：`sap_search_experiences` 搜「临时产物」

**第四步：等用户验收**
验收通过后由用户更新 SAP-MCP 里的工作状态，再用 `sap_*` 做后续（提交、评审、关闭）。
**不要自己改状态。**

> 工具 `sap_task_workflow` 可以直接取回这套模板。

---

## 3. 禁止在 AGENTS.md 中自动添加规则

- **本文件是业主的地盘**：没有明确要求，**不改、不增、不删**。
- 发现该补该改 → **先说，等确认**。不要把「顺手优化文档」当成活儿的一部分。
- **规则不往这里塞**：新的约定、决定、踩坑、做法，写进 SAP-MCP（L3 决策 / L6 经验 / L7 共享），不写进本文件。
- 只有「入口、稳定边界、常用命令、目录归属」变了，才动本文件 —— 且需负责人确认。
- 唯一例外：`memory-layers` 那张表由 `center/src/db/memory-layers.json` 生成，改 registry 后跑 `npm run memory:render`，**不要手改**。

---

## 项目定位

- 面向约 20 人团队（3–5 产品、10 开发，测试运维由开发兼任）的自用全生命周期项目工作台
- 同时推进约 4 个项目，一个项目可关联多个 Git 仓库
- 项目管理 + 开发协同一体；AI 辅助，人决策、人担责
- 行业背景知识是项目的一等资产

## 第一原则

**AI 辅助、人兜底担责。公共记忆只通过 SAP-MCP 维护。**

- AI 可以整理、摘要、拆解、生成、分析、推荐，但不承担兜底责任
- 只有负责人或明确规则确认后，AI 产出才成为正式决定、约定、契约、任务或发布
- 禁止直连数据库、禁止改 sidecar、禁止把公共记忆塞进聊天或临时文件
- MCP 不可用时记录阻塞并报告，不用本地文件替代

## 记忆分层

共 9 层（L0 指令入口 → L8 证据层）。**每层存什么、读写时机、边界与预算，一律查 SAP-MCP**，不在这里复述：

- `sap_memory_layers` —— 完整 registry（层定义、契约、读取场景、不变量）
- `sap_project_context` —— 当前项目各层实际有什么

按场景取用：小改动读 L0/L1/L2 + 相关的 L3/L4；新模块与架构调整读 L3/L4/L5/L8；跨项目复用读 L7；复盘读 L6。

## 开工前

1. `sap_me` 确认身份，`sap_bootstrap` 取当前项目/任务/待办
2. `sap_begin_task` 公告目标与文件范围，`sap_check_overlap` 查冲突
3. 冲突时显式确认或等待，**不静默覆盖他人工作**；完成后 `sap_yield_task`

## Token 纪律

- 正确性 > 必要证据 > 省 token。要压缩的是冗余查询和原始形态，不是信息本身
- 同一状态只查一次；批量修改 → 一次验证 → 摘要汇报
- 单次文本回传目标 ≤1000 字符；完整证据落盘，只回路径与摘要
- 不默认全量输出目录、日志、JSON；长输出重定向后只读关键行

## 临时产物

- 一次性内容只放仓库根 `.tmp/`，**谁产谁清**
- 不写进 `var/`、源码或构建目录；归属不明的不要删

## 目录与命令

| 目录 | 职责 |
|---|---|
| `center/` | HTTP + 数据库权威记录 |
| `mcp-center/` | SAP-MCP（零依赖 stdio + HTTP 两种传输） |
| `web/` | Vue 3 工作台（产物由 Center 托管 `web/dist`） |
| `client/` | 命令行客户端 |
| `test/` | 测试（按模块分） |

```bash
npm test                    # 全部测试
npm run center              # 启动 Center（默认 8787）
npm --prefix web run build  # 前端构建
npm run db:doctor           # 连库自检
```

## 验收与交付

- 只声明实际验证过的结果，写清执行过的检查与剩余缺口
- 改完自行提交推送（每个逻辑单元一次），改完自行重启 Center
- 禁止触碰：主干/决定/契约的已确认状态、身份授权、租约与 fencing、幂等与迁移约束
- 不得静默覆盖历史记录；禁止把建议直接写成确认态
