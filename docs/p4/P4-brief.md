# P4 契约：团队页 / 运营洞察 / Docker 部署 / 评审列表收尾

> 目标：P3 让 SLA、全局评审、Agent 状态可运营；P4 让团队可管理、项目可观测、系统可部署。  
> 不新增领域对象；在现有 project/member/review/observability 上扩展。

## 1. 范围

### 做

1. **项目团队页**：成员列表、添加/移除成员、角色模板、权限诊断。
2. **运营洞察**：评审周期、SLA 超时率、任务吞吐、Agent 利用率、记忆健康。
3. **Docker 部署**：Dockerfile、docker-compose、备份卷、健康检查。
4. **评审列表收尾**：`submission_index`、`submitter=me`、全局分页边界。

### 不做

- 不做实时协同编辑。
- 不做邮件/IM 邀请。
- 不做多租户/SSO。
- 不做完整 IDE diff 或行级评论。
- 不新增 Center/Client 第三方依赖。

## 1.1 P4 决策（已拍板）

| 编号 | 决策 |
|---|---|
| PQ1 | 项目成员管理：系统管理员 + 项目 owner/direction；Agent/服务账号拒绝 |
| PQ2 | 最后一位 owner 不可移除，409 `LAST_OWNER_REQUIRED` |
| PQ3 | 成员列表返回主体信息、角色标签、角色模板、权限诊断 |
| PQ4 | Insights 只读；`project_id=all` 跨项目；空数据返回 0/null |
| PQ5 | `review_overdue` 使用项目 SLA；`sla_breach_rate` 分母为 awaiting+已评审 |
| PQ6 | `throughput_7d` 按最近 7 天 confirm 评审的不同任务数 |
| PQ7 | Docker 数据统一落 `/data`，`CENTER_DB=/data/center.db`、`SAP_CONFIG_PATH=/data/config.json` |
| PQ8 | Review List 增加 `submission_index`、`submitter=me`、`next_offset` |
| PQ9 | P4 不做多租户/SSO、不做 MPAC 写入 |

## 2. 文件分工

| Agent | 负责文件 |
|---|---|
| req-p4 | `docs/p4/*` |
| backend-team | `center/src/db/actors.mjs`、`center/src/http/routes/actors.mjs`、`center/test/actors.test.mjs` |
| backend-insights | `center/src/db/insights.mjs`、`center/src/http/routes/insights.mjs`、`center/test/insights.test.mjs` |
| backend-review-polish | `center/src/db/reviews.mjs`、`center/src/http/routes/reviews.mjs`、`center/test/reviews.test.mjs` |
| frontend-team | `web/src/views/Team.vue`、`web/src/api.js`、`web/src/router.js`、`web/src/nav.js` |
| frontend-insights | `web/src/views/Insights.vue` |
| frontend-review-polish | `web/src/views/Reviews.vue` |
| deployment | `Dockerfile`、`docker-compose.yml`、`.dockerignore`、`docs/13_部署与运维.md` |
| lead | `center/src/http/server.mjs`、集成冲突、全量测试、文档同步 |

## 3. Team API

现有：

- `GET /projects/:id/members`
- `POST /projects/:id/members`

新增：

- `DELETE /projects/:id/members/:actorId`

规则：

- 仅管理员可写；项目不存在 404；成员不存在 404 `MEMBER_NOT_FOUND`。
- 删除成员不删除 actor、任务、评审历史。
- 返回 `{ removed: true, project_id, actor_id }`。
- 写事件 `project_member.removed`。

## 4. Insights API

`GET /sap-cloud/api/insights?project_id=<id|all>`

返回：

```json
{
  "generated_at": "ISO",
  "scope": "all|project",
  "project_id": "prj_x|null",
  "reviews": {
    "awaiting": 3,
    "confirmed": 12,
    "rejected": 2,
    "needs_info": 1,
    "superseded": 0,
    "sla_breached": 1,
    "avg_latency_hours": 6.1,
    "sla_breach_rate": 0.05
  },
  "tasks": {
    "open": 5,
    "claimed": 2,
    "submitted": 3,
    "accepted": 20,
    "rework": 1,
    "throughput_7d": 8
  },
  "agents": {
    "actors": 4,
    "online": 2,
    "active_claims": 3,
    "stuck": 1
  },
  "memory": {
    "active_trunk": 12,
    "missing_rationale": 2,
    "missing_sources": 3,
    "memory_health": 5
  }
}
```

规则：

- 只读；不写 events。
- `project_id=all` 跨项目；单项目只该项目；项目不存在 404。
- `avg_latency_hours` 只统计已评审提交；`sla_breach_rate` 分母为 awaiting+已评审。
- `throughput_7d` 统计最近 7 天 accepted 任务。
- 空数据返回 0/null，不报错。

## 5. Review List 收尾

- `submission_index`：该提交在任务提交历史中的序号（1 起）。
- `submitter=me`：需要 `actor_id`；解析为当前 actor；缺 actor 400 `REVIEW_ACTOR_REQUIRED`。
- 全局分页：`has_more` 控制“加载更多”，offset 上限 1000。

## 6. Docker 部署

- `Dockerfile`：Node 26，安装 web 依赖并构建，复制 Center/Client，启动 `npm run center`。
- `docker-compose.yml`：Center 服务、`center/data` 卷、8787 端口、healthcheck。
- `.dockerignore`：排除 `node_modules`、`.git`、`.tmp`、`center/data`。
- `docs/13_部署与运维.md`：构建、运行、备份、升级、常见问题。

## 7. 前端要求

### Team

- 路由 `/project/:id/team`，项目内导航“团队”。
- 成员列表：主体、类型、角色、加入时间、操作。
- 添加成员：选择 actor、角色（owner/direction/reviewer/contributor/publisher/observer）。
- 移除成员：二次确认。
- 角色模板：负责人/评审者/执行者/观察者。
- 空/加载/错误态；中文文案。

### Insights

- 路由 `/project/:id/insights`，项目内导航“运营洞察”。
- 4 组指标：评审 / 任务 / Agent / 记忆。
- 评审周期、SLA 超时率、任务吞吐、Agent 利用率。
- 空/加载/错误态；深链 `?project_id=`。

### Review List

- 显示 `submission_index` 徽标。
- “我的提交”筛选：`submitter=me` + 当前 actor。
- 全局分页“加载更多”边界文案。

## 8. 验收

- `npm test` 全量通过。
- `npm run e2e` 通过。
- `npm --prefix web run build` 通过。
- `npm run memory:check` 通过。
- Team / Insights / Review Polish 有新测试。
- 真实服务冒烟：`DELETE /projects/:id/members/:actorId` 200、`GET /insights` 200、`GET /reviews?submitter=me` 200。
- `docker compose config` 通过（不要求构建镜像）。
- 不创建 git commit（由主 Agent 统一处理）。

## 9. 约束

- 中文 UI 文案。
- 建议与确认分离。
- 不把 AI 建议写成已确认。
- 不改 Center 核心状态机。
- 不改 `docs/memory-layers.json` 的层结构。
