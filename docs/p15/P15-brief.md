# P15 契约：立项 / 发布 / 运维对象（第三刀）

> 目标：补齐全生命周期缺失的三块对象；入口都在，但不强制闭环。

## 1. 范围

### 做

1. **立项**：`project_initiations`，背景/目标/不做/干系人/约束/成功标准/行业背景。
2. **发布**：`releases`，版本/环境/变更文件/关联任务；计划→发布→回滚。
3. **故障**：`incidents`，等级/状态/影响/根因/缓解/时间线。
4. **运维总览**：`GET /projects/:id/ops`。
5. **前端**：项目内「立项与发布」页。
6. 样例：本项目自身的立项、3 个发布版本、2 条真实故障。

### 不做

- 不强制阶段闭环。
- 不做里程碑/甘特图。
- 不记工时。
- 不改 9 层记忆。

## 2. API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/projects/:id/initiation` | 读立项 |
| PUT | `/projects/:id/initiation` | 创建或更新立项 |
| GET | `/projects/:id/releases` | 发布列表 |
| POST | `/projects/:id/releases` | 创建发布计划 |
| PATCH | `/releases/:releaseId` | 改状态（released/rolled_back） |
| GET | `/incidents?project_id=` | 故障列表 |
| POST | `/incidents` | 登记故障 |
| GET | `/incidents/:id` | 故障详情（不存在 404） |
| PATCH | `/incidents/:id` | 改状态/根因/缓解 |
| GET | `/projects/:id/ops` | 运维总览 |

## 3. 规则

- 立项 `draft` 即可用于后续开发；`confirmed` 只表示已确认。
- 发布版本在同一项目内唯一；重复 409。
- 故障 `critical/major/minor/trivial`，状态 `open→investigating→mitigated→resolved→closed`。
- 所有写入都落 `events`。

## 4. 验收

- `npm test` 593 项全通过（含 5 项新测试）。
- `npm run e2e` 通过。
- `npm --prefix web run build` exit 0。
- 真实服务：initiation/releases/ops/incidents 全部 200。
- 不创建 git commit（由主 Agent 统一处理）。
