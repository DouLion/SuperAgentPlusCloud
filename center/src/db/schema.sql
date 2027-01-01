-- SuperAgentPlus Center 数据库结构
-- 依据 docs/04_详细方案.md；所有 CREATE 均带 IF NOT EXISTS，可重复执行。
-- JSON 字段统一以 TEXT 存储（内容为 JSON 数组/对象文本）。

PRAGMA foreign_keys = ON;

-- 项目 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
  project_id    TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  purpose       TEXT,
  scope_summary TEXT,
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'paused', 'archived')),
  policy_ref    TEXT,
  review_sla_hours INTEGER,
  assignment_sla_hours INTEGER,
  workload_capacity INTEGER,
  -- 项目类型：normal 普通项目 / system 系统项目。
  -- 系统项目是平台资产（scope=platform 的文档/数据/环境）的归属落点，
  -- 用来满足 events.project_id 的外键；列表默认不展示。
  -- 不用 is_* 命名：PG 方言按 is_* 约定把列当布尔，会与 INTEGER 冲突。
  project_kind    TEXT NOT NULL DEFAULT 'normal'
                  CHECK (project_kind IN ('normal', 'system')),
  -- 可见性：public 全平台可见；private 只有项目成员可见。
  -- 默认公开：个人研究性项目也应该能先建起来，再按需收紧。
  visibility      TEXT NOT NULL DEFAULT 'public'
                  CHECK (visibility IN ('public', 'private')),
  -- 归属：company 公司项目（团队共用）/ personal 个人项目。
  -- 个人项目按「是不是自己创建的」再分「自己的项目」和「其他人的项目」。
  owner_kind      TEXT NOT NULL DEFAULT 'personal'
                  CHECK (owner_kind IN ('company', 'personal')),
  created_at    TEXT NOT NULL,
  created_by    TEXT
);

CREATE INDEX IF NOT EXISTS idx_projects_status ON projects (status);

-- 主干条目 ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trunk_items (
  item_id       TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  kind          TEXT NOT NULL
                CHECK (kind IN ('goal', 'scope', 'capability', 'business_rule',
                                'interface', 'data_contract',
                                'architecture_decision', 'other')),
  statement     TEXT NOT NULL,
  rationale     TEXT,
  -- 范围：project（项目内，权重最高）→ team（团队共享）→ industry（行业/标准，最后）
  -- platform：平台侧资产（国家规范、通用工具经验、平台约定），跨项目共享、由平台维护。
  -- 读取权重：project > platform > team > industry。
  scope         TEXT NOT NULL DEFAULT 'project'
                CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  -- 主题：同一主题下的条目归成一组（如「雨水情库」）
  topic         TEXT,
  -- 粒度：topic 主题级 / table 单表结构 / experience 经验 / rule 规则
  granularity   TEXT NOT NULL DEFAULT 'topic'
                CHECK (granularity IN ('topic', 'table', 'experience', 'rule')),
  status        TEXT NOT NULL DEFAULT 'proposed'
                CHECK (status IN ('proposed', 'active', 'superseded', 'retired')),
  valid_from    TEXT,
  valid_until   TEXT,
  relations     TEXT NOT NULL DEFAULT '[]',
  source_refs   TEXT NOT NULL DEFAULT '[]',
  created_at    TEXT NOT NULL,
  created_by    TEXT,
  confirmed_at  TEXT,
  confirmed_by  TEXT,
  superseded_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_trunk_items_project ON trunk_items (project_id);
CREATE INDEX IF NOT EXISTS idx_trunk_items_status ON trunk_items (status);
CREATE INDEX IF NOT EXISTS idx_trunk_items_project_status
  ON trunk_items (project_id, status);

-- 需求 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS requirements (
  requirement_id   TEXT PRIMARY KEY,
  project_id       TEXT NOT NULL REFERENCES projects (project_id),
  author           TEXT,
  source_ref       TEXT,
  raw_text         TEXT NOT NULL,
  -- 需求类型（P13 简化）：问题 / 改进 / 变更；旧值 bug/optimization/feature/direction/constraint/other 由迁移映射。
  kind             TEXT NOT NULL DEFAULT 'other'
                   CHECK (kind IN ('issue', 'improvement', 'change',
                                   'bug', 'optimization', 'feature',
                                   'direction', 'constraint', 'other')),
  attachments      TEXT NOT NULL DEFAULT '[]',
  claimed_level    TEXT,
  claimed_reason   TEXT,
  related_item_ids TEXT NOT NULL DEFAULT '[]',
  status           TEXT NOT NULL DEFAULT 'submitted'
                   CHECK (status IN ('submitted', 'needs_info', 'assessed',
                                     'accepted', 'rejected', 'cancelled')),
  -- 已确认的最终等级（仅决定为 accepted/relevelled 时写入）；
  -- 与提交者自报的 claimed_level 分开保存，不覆盖原文与自报信息。
  final_level      TEXT,
  created_at       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requirements_project ON requirements (project_id);
CREATE INDEX IF NOT EXISTS idx_requirements_status ON requirements (status);

-- 评估 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assessments (
  assessment_id   TEXT PRIMARY KEY,
  requirement_id  TEXT NOT NULL REFERENCES requirements (requirement_id),
  assessed_level  TEXT,
  related_item_ids TEXT NOT NULL DEFAULT '[]',
  impact_summary  TEXT,
  uncertainties    TEXT NOT NULL DEFAULT '[]',
  proposed_action TEXT
                   CHECK (proposed_action IN
                     ('accept', 'relevel', 'ask', 'reject', 'investigate')),
  assessor_type   TEXT
                   CHECK (assessor_type IN ('AI', 'human', 'rule')),
  assessor_id     TEXT,
  -- 固定评估格式：类型确认、影响面、方案（必含「不做」）、风险、置信、需要谁参与。
  kind_confirmed  TEXT,
  impact_modules  TEXT NOT NULL DEFAULT '[]',
  options         TEXT NOT NULL DEFAULT '[]',
  risks           TEXT NOT NULL DEFAULT '[]',
  confidence      TEXT
                   CHECK (confidence IN ('high', 'medium', 'low')),
  needs_people    TEXT NOT NULL DEFAULT '[]',
  created_at      TEXT NOT NULL,
  source_refs     TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS idx_assessments_requirement
  ON assessments (requirement_id);

-- 决定 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS decisions (
  decision_id    TEXT PRIMARY KEY,
  requirement_id TEXT NOT NULL REFERENCES requirements (requirement_id),
  conclusion     TEXT NOT NULL
                 CHECK (conclusion IN ('accepted', 'relevelled', 'needs_info',
                                       'rejected', 'deferred')),
  final_level    TEXT,
  reason         TEXT,
  confirmed_by   TEXT,
  confirmed_at   TEXT,
  policy_ref     TEXT,
  assessment_ref TEXT,
  created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_decisions_requirement
  ON decisions (requirement_id);

-- 任务 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  task_id              TEXT PRIMARY KEY,
  project_id           TEXT NOT NULL REFERENCES projects (project_id),
  requirement_id       TEXT REFERENCES requirements (requirement_id),
  serves_item_ids      TEXT NOT NULL DEFAULT '[]',
  related_question_id  TEXT,
  purpose              TEXT,
  scope                TEXT,
  non_scope            TEXT,
  done_when            TEXT NOT NULL DEFAULT '[]',
  acceptance_evidence  TEXT NOT NULL DEFAULT '[]',
  blocked_by           TEXT NOT NULL DEFAULT '[]',
  status               TEXT NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'open', 'claimed', 'submitted',
                                         'rework', 'accepted', 'closed',
                                         'cancelled')),
  revision             INTEGER NOT NULL DEFAULT 1,
  -- 进度：0-100 的整体完成度。与 status 正交：status 是流程态（谁手里、到哪一步），
  -- progress 是完成度（做到什么程度）。两者都要有，否则「已认领但还没动手」和
  -- 「做到一半」在界面上分不出来。
  progress             INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  progress_note        TEXT,
  progress_updated_at  TEXT,
  progress_updated_by  TEXT,
  role_hint            TEXT,
  -- 关注点：一条需求天然跨几条责任线，拆解按关注点切而不是按功能点切。
  concern              TEXT NOT NULL DEFAULT 'other'
                       CHECK (concern IN ('data_source', 'processing', 'presentation',
                                          'acceptance', 'integration', 'other')),
  allowed_paths        TEXT NOT NULL DEFAULT '[]',
  assignee_id          TEXT,
  assigned_by          TEXT,
  assigned_at          TEXT,
  assignment_source    TEXT,
  is_simple            INTEGER NOT NULL DEFAULT 0,
  simple_change        TEXT,
  updated_at           TEXT,
  created_by           TEXT,
  created_at           TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);
CREATE INDEX IF NOT EXISTS idx_tasks_requirement ON tasks (requirement_id);

-- 认领 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS claims (
  claim_id    TEXT PRIMARY KEY,
  task_id     TEXT NOT NULL REFERENCES tasks (task_id),
  worker_id   TEXT,
  actor_id    TEXT,
  role        TEXT NOT NULL DEFAULT 'owner'
              CHECK (role IN ('owner', 'collaborator')),
  claimed_at  TEXT NOT NULL,
  heartbeat_at TEXT,
  lease_expires_at TEXT,
  fencing_token INTEGER NOT NULL DEFAULT 0,
  attempt_no  INTEGER NOT NULL DEFAULT 1,
  released_at TEXT,
  released_reason TEXT,
  status      TEXT NOT NULL DEFAULT 'active'
              CHECK (status IN ('active', 'released', 'completed', 'expired')),
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_claims_task ON claims (task_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims (status);

-- 提交 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS submissions (
  submission_id  TEXT PRIMARY KEY,
  task_id        TEXT NOT NULL REFERENCES tasks (task_id),
  claim_id       TEXT REFERENCES claims (claim_id),
  commit_refs    TEXT NOT NULL DEFAULT '[]',
  summary        TEXT,
  self_test      TEXT,
  known_gaps     TEXT NOT NULL DEFAULT '[]',
  artifacts      TEXT NOT NULL DEFAULT '[]',
  external_fact_ids TEXT NOT NULL DEFAULT '[]',
  check_results  TEXT NOT NULL DEFAULT '[]',
  changed_files  TEXT NOT NULL DEFAULT '[]',
  changed_files_source TEXT NOT NULL DEFAULT 'none',
  submitted_by   TEXT,
  submitted_at   TEXT NOT NULL,
  created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_submissions_task ON submissions (task_id);
CREATE INDEX IF NOT EXISTS idx_submissions_claim ON submissions (claim_id);

-- 评审 --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  review_id         TEXT PRIMARY KEY,
  submission_id     TEXT NOT NULL REFERENCES submissions (submission_id),
  reviewer_id       TEXT,
  conclusion        TEXT NOT NULL
                    CHECK (conclusion IN ('confirm', 'reject', 'needs_info')),
  criterion_results TEXT NOT NULL DEFAULT '[]',
  reason            TEXT,
  self_review       INTEGER NOT NULL DEFAULT 0,
  reviewed_at       TEXT NOT NULL,
  created_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reviews_submission ON reviews (submission_id);

-- 提交评论（P1 §3.3）------------------------------------------------------
-- 评审者、提交者与 Agent 的讨论上下文：正文不可编辑；删除是软删除，
-- 正文替换为 [已删除]，作者 / 时间 / author_type 快照保留。
CREATE TABLE IF NOT EXISTS submission_comments (
  comment_id    TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions (submission_id),
  author_id     TEXT,
  -- 写入时的主体类型快照：human | agent | service | legacy。
  author_type   TEXT NOT NULL DEFAULT 'legacy'
                CHECK (author_type IN ('human', 'agent', 'service', 'legacy')),
  body          TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT,
  deleted_at    TEXT,
  deleted_by    TEXT
);

CREATE INDEX IF NOT EXISTS idx_submission_comments_submission
  ON submission_comments (submission_id, created_at);

-- 主干变更 ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trunk_changes (
  change_id              TEXT PRIMARY KEY,
  project_id             TEXT NOT NULL REFERENCES projects (project_id),
  trigger_requirement_id TEXT REFERENCES requirements (requirement_id),
  old_item_ids           TEXT NOT NULL DEFAULT '[]',
  proposed_item_ids      TEXT NOT NULL DEFAULT '[]',
  reason                 TEXT,
  impact_assessment      TEXT,
  confirmed_by           TEXT,
  confirmed_at           TEXT,
  effective_at           TEXT,
  -- 确认所依据的政策/规范引用；与 decisions.policy_ref 保持一致。
  policy_ref             TEXT,
  status                 TEXT NOT NULL DEFAULT 'proposed'
                         CHECK (status IN ('proposed', 'confirmed', 'in_effect',
                                           'closed')),
  created_at             TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_trunk_changes_project
  ON trunk_changes (project_id);
CREATE INDEX IF NOT EXISTS idx_trunk_changes_status
  ON trunk_changes (status);

-- 影响对象 ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS impact_items (
  impact_item_id    TEXT PRIMARY KEY,
  change_id         TEXT REFERENCES trunk_changes (change_id),
  source_type       TEXT NOT NULL DEFAULT 'trunk_change'
                    CHECK (source_type IN ('trunk_change', 'artifact')),
  source_id         TEXT,
  target_type       TEXT NOT NULL
                    CHECK (target_type IN
                      ('task', 'submission', 'document', 'test', 'other')),
  target_id         TEXT,
  assessment_status TEXT NOT NULL DEFAULT 'to_check'
                    CHECK (assessment_status IN
                      ('to_check', 'affected', 'not_affected')),
  resolution        TEXT NOT NULL DEFAULT 'pending'
                    CHECK (resolution IN
                      ('continue', 'adjust', 'revalidate', 'obsolete', 'pending')),
  reason            TEXT,
  owner_id          TEXT,
  owner_source      TEXT,
  updated_at        TEXT NOT NULL,
  created_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_impact_items_change
  ON impact_items (change_id);
CREATE INDEX IF NOT EXISTS idx_impact_items_assessment
  ON impact_items (assessment_status);

-- 事件与审计 --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS events (
  event_id     TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects (project_id),
  object_type  TEXT,
  object_id    TEXT,
  event_type   TEXT NOT NULL,
  actor        TEXT,
  occurred_at  TEXT NOT NULL,
  recorded_at  TEXT NOT NULL,
  reason       TEXT,
  refs         TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_project ON events (project_id);
CREATE INDEX IF NOT EXISTS idx_events_object
  ON events (object_type, object_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON events (event_type);

-- AI 建议（T8）-------------------------------------------------------------
-- 只保存模型产出的建议/草稿与原始响应，不改变任何业务状态。
CREATE TABLE IF NOT EXISTS ai_suggestions (
  suggestion_id  TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL,
  requirement_id TEXT,
  change_id      TEXT,
  kind           TEXT NOT NULL CHECK (kind IN (
                   'assessment', 'task_plan', 'impact', 'contract_orchestration', 'judgment_split',
                   'memory_brief', 'memory_lookup', 'memory_chat', 'agent_draft'
                 )),
  payload        TEXT NOT NULL,
  raw_response   TEXT,
  model          TEXT,
  created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_suggestions_project
  ON ai_suggestions (project_id);
CREATE INDEX IF NOT EXISTS idx_ai_suggestions_requirement
  ON ai_suggestions (requirement_id);
CREATE INDEX IF NOT EXISTS idx_ai_suggestions_change
  ON ai_suggestions (change_id);

-- 团队/项目约定包（T12）-----------------------------------------------------
-- 团队模板可被多个项目导入；导入后形成独立项目快照，不随模板自动覆盖。
CREATE TABLE IF NOT EXISTS convention_packs (
  pack_id       TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  description   TEXT,
  status        TEXT NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'active', 'superseded', 'retired')),
  version       INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  scope         TEXT NOT NULL CHECK (scope IN ('team', 'project')),
  project_id    TEXT REFERENCES projects (project_id),
  rules         TEXT NOT NULL DEFAULT '[]',
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  activated_at  TEXT,
  supersedes    TEXT REFERENCES convention_packs (pack_id),
  imported_from TEXT REFERENCES convention_packs (pack_id)
);

CREATE INDEX IF NOT EXISTS idx_convention_packs_scope_status
  ON convention_packs (scope, status);
CREATE INDEX IF NOT EXISTS idx_convention_packs_project_status
  ON convention_packs (project_id, status);

-- 编排模板（T12）-------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workflow_templates (
  template_id  TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  description  TEXT,
  status       TEXT NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'active', 'superseded', 'retired')),
  version      INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  project_id   TEXT REFERENCES projects (project_id),
  kind         TEXT NOT NULL,
  nodes        TEXT NOT NULL DEFAULT '[]',
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  activated_at TEXT,
  supersedes   TEXT REFERENCES workflow_templates (template_id),
  built_in     INTEGER NOT NULL DEFAULT 0 CHECK (built_in IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_workflow_templates_project_status
  ON workflow_templates (project_id, status);
CREATE INDEX IF NOT EXISTS idx_workflow_templates_kind_status
  ON workflow_templates (kind, status);

-- 全局定义事件（T12）---------------------------------------------------------
-- 团队模板/内置模板可能没有 project_id，不能写入 project_id 必填的 events。
CREATE TABLE IF NOT EXISTS definition_events (
  event_id    TEXT PRIMARY KEY,
  project_id  TEXT REFERENCES projects (project_id),
  object_type TEXT NOT NULL CHECK (object_type IN (
                'convention_pack', 'workflow_template',
                'actor', 'credential', 'delegation', 'project_member'
              )),
  object_id   TEXT NOT NULL,
  event_type  TEXT NOT NULL,
  actor       TEXT NOT NULL,
  reason      TEXT NOT NULL,
  refs        TEXT NOT NULL DEFAULT '[]',
  occurred_at TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_definition_events_object
  ON definition_events (object_type, object_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_definition_events_project
  ON definition_events (project_id, occurred_at);

-- 项目制品（T13）-------------------------------------------------------------
-- API 文档与 Mock 均从 api_contract content 生成，不维护第二份事实。
CREATE TABLE IF NOT EXISTS artifacts (
  artifact_id          TEXT PRIMARY KEY,
  project_id           TEXT NOT NULL REFERENCES projects (project_id),
  type                 TEXT NOT NULL CHECK (type IN (
                         'api_contract', 'api_document', 'mock_definition',
                         'document', 'schema', 'test_report'
                       )),
  name                 TEXT NOT NULL,
  version              INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  status               TEXT NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'published', 'superseded', 'retired')),
  content              TEXT NOT NULL,
  digest               TEXT NOT NULL,
  source_task_id       TEXT REFERENCES tasks (task_id),
  source_submission_id TEXT REFERENCES submissions (submission_id),
  created_by           TEXT NOT NULL,
  created_at           TEXT NOT NULL,
  published_by         TEXT,
  published_at         TEXT,
  supersedes           TEXT REFERENCES artifacts (artifact_id)
);

-- 记忆分层保留策略（按项目覆盖 registry 的 retention）---------------------
-- 只对 Center 持有的层有意义；外部存储层（Git/MPAC/EntireContext）仅登记。
CREATE TABLE IF NOT EXISTS project_memory_policy (
  project_id         TEXT NOT NULL REFERENCES projects (project_id),
  layer_id           TEXT NOT NULL,
  retention          TEXT NOT NULL,
  archive_after_days INTEGER,
  keep_count         INTEGER,
  note               TEXT,
  updated_by         TEXT,
  updated_at         TEXT NOT NULL,
  PRIMARY KEY (project_id, layer_id)
);

CREATE INDEX IF NOT EXISTS idx_artifacts_project_type_status
  ON artifacts (project_id, type, status);
CREATE INDEX IF NOT EXISTS idx_artifacts_project_name_version
  ON artifacts (project_id, name, version);

-- 身份与授权（P1）------------------------------------------------------------
-- 主体：人员 / Agent / 服务账号。Agent 必须通过 delegations 绑定人员责任人。
CREATE TABLE IF NOT EXISTS actors (
  actor_id     TEXT PRIMARY KEY,
  type         TEXT NOT NULL CHECK (type IN ('human', 'agent', 'service')),
  display_name TEXT NOT NULL,
  username     TEXT,
  password_hash TEXT,
  org          TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  is_admin     INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  created_by   TEXT
);

CREATE INDEX IF NOT EXISTS idx_actors_type_status ON actors (type, status);

-- 成员 IP 白名单：每人固定 1-2 个内网 IP，用于察觉异常与防止中转滥用。
CREATE TABLE IF NOT EXISTS actor_ips (
  ip_id      TEXT PRIMARY KEY,
  actor_id   TEXT NOT NULL REFERENCES actors (actor_id),
  ip         TEXT NOT NULL,
  label      TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (actor_id, ip)
);

CREATE INDEX IF NOT EXISTS idx_actor_ips_actor ON actor_ips (actor_id);

-- 模型授权：成员能用哪些模型（多对多）。
-- 注意：llm_models 必须建在 llm_model_grants 之前。
-- MySQL 在 CREATE TABLE 时就校验外键引用的表是否存在，SQLite 可以后建。
CREATE TABLE IF NOT EXISTS llm_models (
  model_id    TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  provider    TEXT NOT NULL DEFAULT 'other'
              CHECK (provider IN ('openai', 'deepseek', 'anthropic', 'ollama', 'other')),
  base_url    TEXT NOT NULL,
  api_key     TEXT,
  model       TEXT NOT NULL,
  is_default  INTEGER NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_llm_models_default ON llm_models (is_default);

CREATE TABLE IF NOT EXISTS llm_model_grants (
  grant_id   TEXT PRIMARY KEY,
  model_id   TEXT NOT NULL REFERENCES llm_models (model_id),
  actor_id   TEXT NOT NULL REFERENCES actors (actor_id),
  granted_at TEXT NOT NULL,
  granted_by TEXT,
  UNIQUE (model_id, actor_id)
);

CREATE INDEX IF NOT EXISTS idx_llm_grants_actor ON llm_model_grants (actor_id);

-- 中转站调用日志：谁、用什么模型、从哪个 IP、消耗多少。
CREATE TABLE IF NOT EXISTS llm_usage_logs (
  log_id            TEXT PRIMARY KEY,
  actor_id          TEXT,
  model_id          TEXT,
  model             TEXT,
  ip                TEXT,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms        INTEGER,
  status            TEXT NOT NULL DEFAULT 'ok',
  created_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_llm_usage_actor ON llm_usage_logs (actor_id, created_at);
CREATE INDEX IF NOT EXISTS idx_llm_usage_ip ON llm_usage_logs (ip, created_at);
-- username 唯一索引在 store.mjs 的 migrate 里补列后创建：
-- 旧库先执行到这里时 actors 表还没有 username 列，建索引会直接报 no such column。

-- 凭据：只存 token 哈希，明文仅在签发时返回一次。
CREATE TABLE IF NOT EXISTS actor_credentials (
  credential_id TEXT PRIMARY KEY,
  actor_id      TEXT NOT NULL REFERENCES actors (actor_id),
  token_hash    TEXT NOT NULL UNIQUE,
  token_plain   TEXT,
  label         TEXT,
  expires_at    TEXT,
  revoked_at    TEXT,
  last_used_at  TEXT,
  created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_credentials_actor ON actor_credentials (actor_id);

-- 委派：Agent 代表某个人员行动，可限项目、限动作、可撤销。
CREATE TABLE IF NOT EXISTS delegations (
  delegation_id   TEXT PRIMARY KEY,
  agent_actor_id  TEXT NOT NULL REFERENCES actors (actor_id),
  on_behalf_of    TEXT NOT NULL REFERENCES actors (actor_id),
  project_id      TEXT REFERENCES projects (project_id),
  allowed_actions TEXT NOT NULL DEFAULT '[]',
  valid_from      TEXT NOT NULL,
  valid_until     TEXT NOT NULL,
  revoked_at      TEXT,
  created_by      TEXT,
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_delegations_agent ON delegations (agent_actor_id);
CREATE INDEX IF NOT EXISTS idx_delegations_project ON delegations (project_id);

-- 项目成员：角色只决定可被指派到哪些动作，具体仍由策略判断。
CREATE TABLE IF NOT EXISTS project_members (
  project_id TEXT NOT NULL REFERENCES projects (project_id),
  actor_id   TEXT NOT NULL REFERENCES actors (actor_id),
  roles      TEXT NOT NULL DEFAULT '[]',
  added_at   TEXT NOT NULL,
  PRIMARY KEY (project_id, actor_id)
);

CREATE INDEX IF NOT EXISTS idx_members_project ON project_members (project_id);

-- P10 角色容量：按角色覆盖项目默认工作负载容量（个人并行容量）。
CREATE TABLE IF NOT EXISTS project_role_capacities (
  project_id TEXT NOT NULL REFERENCES projects (project_id),
  role       TEXT NOT NULL,
  capacity   INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, role)
);

-- 协议层（P3）----------------------------------------------------------------
-- 命令账本：同 command_id + 同摘要返回首次结果，同键异摘要视为冲突。
CREATE TABLE IF NOT EXISTS command_ledger (
  command_id      TEXT PRIMARY KEY,
  actor_id        TEXT NOT NULL DEFAULT 'legacy',
  method          TEXT NOT NULL,
  path            TEXT NOT NULL,
  payload_digest  TEXT NOT NULL,
  status_code     INTEGER NOT NULL,
  response_body   TEXT NOT NULL,
  content_type    TEXT NOT NULL DEFAULT 'application/json; charset=utf-8',
  response_headers TEXT NOT NULL DEFAULT '{}',
  replay_count    INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_command_ledger_created ON command_ledger (created_at);

-- 事件投递：至少一次投递 + 消费端按 event_id 去重。
CREATE TABLE IF NOT EXISTS outbox (
  event_id     TEXT PRIMARY KEY,
  topic        TEXT NOT NULL,
  payload      TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  available_at TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  last_error   TEXT,
  delivered_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_outbox_available ON outbox (available_at);
CREATE INDEX IF NOT EXISTS idx_outbox_delivered ON outbox (delivered_at);

-- Agent 能力（P4）------------------------------------------------------------
-- 能力只用于推荐匹配，不构成授权；授权仍由 delegations 与 policy 判定。
CREATE TABLE IF NOT EXISTS actor_capabilities (
  actor_id   TEXT NOT NULL REFERENCES actors (actor_id),
  -- 列名不用 key：key 是 MySQL 保留字，三库引号规则不同，统一改名最省事。
  capability_key TEXT NOT NULL,
  level      TEXT NOT NULL CHECK (level IN ('basic', 'standard', 'expert')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (actor_id, capability_key)
);

CREATE INDEX IF NOT EXISTS idx_capabilities_key ON actor_capabilities (capability_key);


-- 材料与提取（C 枝）----------------------------------------------------------
-- 材料保留原文；提取只产出 draft，人采纳后才变成正式需求或约定。
CREATE TABLE IF NOT EXISTS materials (
  material_id TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects (project_id),
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('meeting', 'design', 'chat', 'doc', 'other')),
  content     TEXT NOT NULL,
  source_ref  TEXT,
  created_by  TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_materials_project ON materials (project_id);
CREATE INDEX IF NOT EXISTS idx_materials_kind ON materials (kind);

CREATE TABLE IF NOT EXISTS material_extractions (
  extraction_id TEXT PRIMARY KEY,
  material_id   TEXT NOT NULL REFERENCES materials (material_id),
  kind          TEXT NOT NULL CHECK (kind IN ('requirement', 'convention', 'decision')),
  payload       TEXT NOT NULL,
  raw_response  TEXT,
  model         TEXT,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'accepted', 'rejected')),
  accepted_ref  TEXT,
  created_by    TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  accepted_at   TEXT
);

CREATE INDEX IF NOT EXISTS idx_extractions_material ON material_extractions (material_id);
CREATE INDEX IF NOT EXISTS idx_extractions_kind_status ON material_extractions (kind, status);


-- 站内通知（E 枝）-------------------------------------------------------------
-- 通知是「提醒」，不是「权利」：读或不读都不改变业务状态；dedupe_key 保证同一事实不重复推送。
CREATE TABLE IF NOT EXISTS notifications (
  notification_id TEXT PRIMARY KEY,
  actor_id        TEXT NOT NULL REFERENCES actors (actor_id),
  project_id      TEXT REFERENCES projects (project_id),
  kind            TEXT NOT NULL CHECK (kind IN (
                    'task_available', 'review_requested', 'decision_required',
                    'impact_to_check', 'lease_expiring', 'system'
                  )),
  title           TEXT NOT NULL,
  body            TEXT,
  ref_type        TEXT,
  ref_id          TEXT,
  dedupe_key      TEXT NOT NULL UNIQUE,
  created_at      TEXT NOT NULL,
  read_at         TEXT
);

CREATE INDEX IF NOT EXISTS idx_notifications_actor_read ON notifications (actor_id, read_at);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications (created_at);

CREATE TABLE IF NOT EXISTS notification_prefs (
  actor_id TEXT NOT NULL REFERENCES actors (actor_id),
  kind     TEXT NOT NULL,
  enabled  INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (actor_id, kind)
);


-- 项目代码仓库 ------------------------------------------------------------
-- 一个项目可以对应多个 git 地址（多仓库 / 前后端分仓 / 历史仓库）。
-- git 提交是既有项目最硬的事实来源：记忆会骗人，代码不会。
CREATE TABLE IF NOT EXISTS project_repositories (
  repository_id  TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL REFERENCES projects (project_id),
  name           TEXT NOT NULL,
  url            TEXT NOT NULL,
  provider       TEXT NOT NULL DEFAULT 'other'
                 CHECK (provider IN ('github', 'gitlab', 'gitee', 'azure', 'other')),
  default_branch TEXT,
  status         TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'archived')),
  created_by     TEXT,
  created_at     TEXT NOT NULL,
  archived_at    TEXT,
  -- 同步：本地路径与最近一次读取到的版本，用于把真实提交与源码登记为事实。
  local_path     TEXT,
  last_head      TEXT,
  last_branch    TEXT,
  last_synced_at TEXT,
  tracked_file_count INTEGER,
  tree_digest    TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_repositories_url
  ON project_repositories (project_id, url);
CREATE INDEX IF NOT EXISTS idx_project_repositories_project
  ON project_repositories (project_id, status);

-- 项目数据源：AI 助手「有手有脚」的数据入口。
-- 只登记连接信息（地址 + 鉴权），真正的查询由 Center 服务端发起，模型只看到工具名和结果。
CREATE TABLE IF NOT EXISTS project_data_sources (
  source_id     TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  name          TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'http'
                CHECK (kind IN ('http', 'sqlite', 'mysql', 'sqlserver', 'dm')),
  base_url      TEXT NOT NULL,
  auth_mode     TEXT NOT NULL DEFAULT 'none'
                CHECK (auth_mode IN ('none', 'bearer', 'header')),
  auth_config   TEXT NOT NULL DEFAULT '{}',
  description   TEXT,
  enabled       INTEGER NOT NULL DEFAULT 1,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  -- 记忆生命周期：引用计数 / 最后确认时间 / 过期天数 / 去重键
  recall_count      INTEGER NOT NULL DEFAULT 0,
  last_verified_at  TEXT,
  stale_after_days  INTEGER NOT NULL DEFAULT 90,
  dedup_key         TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_data_sources_name
  ON project_data_sources (project_id, name);
CREATE INDEX IF NOT EXISTS idx_project_data_sources_project
  ON project_data_sources (project_id, enabled);

-- 数据源里可被 AI 调用的「查询动作」：只允许白名单里的 path，模型不能自己拼 URL。
CREATE TABLE IF NOT EXISTS project_data_endpoints (
  endpoint_id   TEXT PRIMARY KEY,
  source_id     TEXT NOT NULL REFERENCES project_data_sources (source_id),
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  name          TEXT NOT NULL,
  method        TEXT NOT NULL DEFAULT 'GET'
                CHECK (method IN ('GET', 'POST')),
  path          TEXT NOT NULL,
  summary       TEXT,
  param_schema  TEXT NOT NULL DEFAULT '{}',
  result_hint   TEXT,
  enabled       INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_data_endpoints_name
  ON project_data_endpoints (project_id, name);
CREATE INDEX IF NOT EXISTS idx_project_data_endpoints_source
  ON project_data_endpoints (source_id, enabled);

-- 外部工具只读事实（G 枝）------------------------------------------------------
-- 外部事实只是证据：可以引用、可以关联到任务，但不改变任何业务状态。
CREATE TABLE IF NOT EXISTS external_facts (
  fact_id       TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  repository_id TEXT REFERENCES project_repositories (repository_id),
  source        TEXT NOT NULL CHECK (source IN ('git', 'ci', 'issue', 'chat', 'other')),
  kind          TEXT NOT NULL CHECK (kind IN ('commit', 'build', 'test_run', 'issue', 'message')),
  external_id   TEXT NOT NULL,
  payload       TEXT NOT NULL,
  received_at   TEXT NOT NULL,
  actor_id      TEXT,
  dedupe_key    TEXT NOT NULL UNIQUE,
  created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_external_facts_project ON external_facts (project_id, source);
CREATE INDEX IF NOT EXISTS idx_external_facts_kind ON external_facts (kind);

CREATE TABLE IF NOT EXISTS task_fact_links (
  task_id   TEXT NOT NULL REFERENCES tasks (task_id),
  fact_id   TEXT NOT NULL REFERENCES external_facts (fact_id),
  linked_by TEXT,
  linked_at TEXT NOT NULL,
  PRIMARY KEY (task_id, fact_id)
);

CREATE INDEX IF NOT EXISTS idx_task_fact_links_fact ON task_fact_links (fact_id);

CREATE TABLE IF NOT EXISTS outbox_subscriptions (
  subscription_id TEXT PRIMARY KEY,
  url             TEXT NOT NULL,
  topics          TEXT NOT NULL DEFAULT '[]',
  secret          TEXT,
  created_at      TEXT NOT NULL,
  disabled_at     TEXT
);





-- 项目流程图（项目认知）-------------------------------------------------------
-- 一张图整存 JSON：节点与边都在 graph 里，便于整体保存与替换。
-- 子图通过 parent_diagram_id + parent_node_id 挂在主流程的某个节点上。
CREATE TABLE IF NOT EXISTS diagrams (
  diagram_id        TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects (project_id),
  name              TEXT NOT NULL,
  kind              TEXT NOT NULL DEFAULT 'main' CHECK (kind IN ('main', 'sub')),
  parent_diagram_id TEXT REFERENCES diagrams (diagram_id),
  parent_node_id    TEXT,
  graph             TEXT NOT NULL DEFAULT '{"nodes":[],"edges":[]}',
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  created_by        TEXT,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_diagrams_project ON diagrams (project_id, kind);
CREATE INDEX IF NOT EXISTS idx_diagrams_parent ON diagrams (parent_diagram_id);

-- 待决问题 ------------------------------------------------------------------
-- 设计（02 §3、03 §3/§7、04 §6.1）：探索任务可以关联待决问题，
-- 不必为了通过校验虚构一个已生效的主干条目。
CREATE TABLE IF NOT EXISTS questions (
  question_id  TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects (project_id),
  text         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open'
               CHECK (status IN ('open', 'answered', 'dropped')),
  raised_in    TEXT
               CHECK (raised_in IN ('meeting', 'im', 'issue', 'other')),
  participants TEXT NOT NULL DEFAULT '[]',
  asked_by     TEXT,
  answer       TEXT,
  answered_by  TEXT,
  answered_at  TEXT,
  drop_reason  TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_project ON questions (project_id, status);

-- 问题讨论：会议痕迹只追加，不改不删。
CREATE TABLE IF NOT EXISTS question_comments (
  comment_id   TEXT PRIMARY KEY,
  question_id  TEXT NOT NULL REFERENCES questions (question_id),
  author       TEXT NOT NULL,
  text         TEXT NOT NULL,
  created_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_question_comments_question
  ON question_comments (question_id, created_at);

-- 判断点：方向性需求不整条通过，而是拆成若干可判断的主张，逐条裁决。
CREATE TABLE IF NOT EXISTS judgment_points (
  judgment_id    TEXT PRIMARY KEY,
  requirement_id TEXT NOT NULL REFERENCES requirements (requirement_id),
  text           TEXT NOT NULL,
  verdict        TEXT NOT NULL DEFAULT 'undecided'
                 CHECK (verdict IN ('reasonable', 'unreasonable', 'undecided')),
  reason         TEXT,
  judged_by      TEXT,
  judged_at      TEXT,
  order_index    INTEGER NOT NULL DEFAULT 0,
  created_by     TEXT,
  created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_judgment_points_requirement
  ON judgment_points (requirement_id, order_index);

-- 真实使用反馈（P5 §2）-------------------------------------------------------
-- 反馈是 Center 业务记录，不是公共记忆；project_id 可空（跨项目收集）。
CREATE TABLE IF NOT EXISTS feedback_items (
  feedback_id   TEXT PRIMARY KEY,
  project_id    TEXT,
  actor_id      TEXT,
  kind          TEXT NOT NULL
                CHECK (kind IN ('bug', 'feature', 'improvement', 'question', 'praise')),
  title         TEXT NOT NULL,
  body          TEXT,
  expected      TEXT,
  actual        TEXT,
  steps         TEXT,
  page_url      TEXT,
  browser       TEXT,
  app_version   TEXT,
  severity      TEXT NOT NULL DEFAULT 'normal'
                CHECK (severity IN ('low', 'normal', 'high', 'critical')),
  status        TEXT NOT NULL DEFAULT 'new'
                CHECK (status IN ('new', 'triaged', 'accepted', 'rejected',
                                  'duplicate', 'implemented', 'closed')),
  source        TEXT NOT NULL DEFAULT 'web'
                CHECK (source IN ('web', 'cli', 'mcp', 'api')),
  tags          TEXT NOT NULL DEFAULT '[]',
  attachments   TEXT NOT NULL DEFAULT '[]',
  linked_requirement_id TEXT,
  linked_task_id TEXT,
  resolution_note TEXT,
  triaged_by    TEXT,
  triaged_at    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  -- 记忆生命周期：引用计数 / 最后确认时间 / 过期天数 / 去重键
  recall_count      INTEGER NOT NULL DEFAULT 0,
  last_verified_at  TEXT,
  stale_after_days  INTEGER NOT NULL DEFAULT 90,
  dedup_key         TEXT
);

CREATE INDEX IF NOT EXISTS idx_feedback_items_project ON feedback_items (project_id);
CREATE INDEX IF NOT EXISTS idx_feedback_items_status ON feedback_items (status);
CREATE INDEX IF NOT EXISTS idx_feedback_items_kind ON feedback_items (kind);
CREATE INDEX IF NOT EXISTS idx_feedback_items_created ON feedback_items (created_at);

-- P15 立项（不强制闭环）--------------------------------------------------------
CREATE TABLE IF NOT EXISTS project_initiations (
  initiation_id   TEXT PRIMARY KEY,
  project_id      TEXT NOT NULL REFERENCES projects (project_id),
  background      TEXT,
  goals           TEXT NOT NULL DEFAULT '[]',
  non_goals       TEXT NOT NULL DEFAULT '[]',
  stakeholders    TEXT NOT NULL DEFAULT '[]',
  scope_summary   TEXT,
  constraints     TEXT NOT NULL DEFAULT '[]',
  success_criteria TEXT NOT NULL DEFAULT '[]',
  domain_notes    TEXT,
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft', 'confirmed', 'superseded', 'dropped')),
  source_refs     TEXT NOT NULL DEFAULT '[]',
  created_at      TEXT NOT NULL,
  created_by      TEXT,
  updated_at      TEXT NOT NULL,
  confirmed_at    TEXT,
  confirmed_by    TEXT
);

CREATE INDEX IF NOT EXISTS idx_initiations_project ON project_initiations (project_id);

-- P15 发布 ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS releases (
  release_id      TEXT PRIMARY KEY,
  project_id      TEXT NOT NULL REFERENCES projects (project_id),
  version         TEXT NOT NULL,
  title           TEXT,
  status          TEXT NOT NULL DEFAULT 'planned'
                  CHECK (status IN ('planned', 'released', 'rolled_back', 'cancelled')),
  release_notes   TEXT,
  environments    TEXT NOT NULL DEFAULT '[]',
  changed_files   TEXT NOT NULL DEFAULT '[]',
  related_task_ids TEXT NOT NULL DEFAULT '[]',
  artifact_refs   TEXT NOT NULL DEFAULT '[]',
  released_at     TEXT,
  released_by     TEXT,
  rolled_back_at  TEXT,
  rollback_reason TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_releases_project ON releases (project_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_releases_project_version
  ON releases (project_id, version);

-- P15 故障 / 运维问题 ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS incidents (
  incident_id     TEXT PRIMARY KEY,
  project_id      TEXT NOT NULL REFERENCES projects (project_id),
  title           TEXT NOT NULL,
  severity        TEXT NOT NULL DEFAULT 'minor'
                  CHECK (severity IN ('critical', 'major', 'minor', 'trivial')),
  status          TEXT NOT NULL DEFAULT 'open'
                  CHECK (status IN ('open', 'investigating', 'mitigated', 'resolved', 'closed')),
  impact          TEXT,
  root_cause      TEXT,
  mitigation      TEXT,
  timeline        TEXT NOT NULL DEFAULT '[]',
  related_task_ids TEXT NOT NULL DEFAULT '[]',
  related_requirement_id TEXT,
  reported_by     TEXT,
  reported_at     TEXT,
  resolved_at     TEXT,
  resolved_by     TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_incidents_project ON incidents (project_id);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents (status);
CREATE INDEX IF NOT EXISTS idx_incidents_severity ON incidents (severity);

-- 文档库（平台侧 / 项目侧）-----------------------------------------------
-- 文件本体存 SAP 服务器的 documents 目录，库里只存元数据（路径 + 摘要 + 版本）。
-- 这样做的理由：
--   · 文档体积大（PDF / DWG / PPT / 录屏），进数据库会让备份和迁移都变慢；
--   · 但「有哪些文档、谁写的、哪版生效、存在哪」必须可查、可检索、可追溯。
-- scope=project 时 project_id 必填；scope=platform/team/industry 时可为空。
CREATE TABLE IF NOT EXISTS documents (
  document_id    TEXT PRIMARY KEY,
  scope          TEXT NOT NULL DEFAULT 'project'
                 CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  project_id     TEXT REFERENCES projects (project_id),
  category       TEXT NOT NULL
                 CHECK (category IN ('guidance', 'implementation', 'prototype', 'diagram',
                                     'paper', 'manual', 'demo_video', 'schema', 'other')),
  title          TEXT NOT NULL,
  summary        TEXT,
  -- 相对 documents 根目录的路径；只有外链（如论文）时为空
  file_path      TEXT,
  file_name      TEXT,
  file_size      INTEGER,
  mime           TEXT,
  -- sha256，用于完整性校验与去重
  digest         TEXT,
  -- 外部来源链接（论文、规范原文）
  source_url     TEXT,
  version        INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  status         TEXT NOT NULL DEFAULT 'draft'
                 CHECK (status IN ('draft', 'published', 'superseded', 'retired')),
  tags           TEXT NOT NULL DEFAULT '[]',
  related_item_ids TEXT NOT NULL DEFAULT '[]',
  created_by     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  published_at   TEXT,
  supersedes     TEXT REFERENCES documents (document_id)
);

CREATE INDEX IF NOT EXISTS idx_documents_scope ON documents (scope, category, status);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents (project_id, category, status);
CREATE INDEX IF NOT EXISTS idx_documents_title ON documents (title);

-- 数据资产登记（大数据只记位置，不进库）--------------------------------
-- DEM、遥感影像、模型数据、图纸这些动辄几十上百 GB，不可能存进 SAP 服务器。
-- 这里只登记「在哪、多大、找谁要、什么坐标系」，需要时按 location 去取。
CREATE TABLE IF NOT EXISTS data_assets (
  asset_id     TEXT PRIMARY KEY,
  scope        TEXT NOT NULL DEFAULT 'project'
               CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  project_id   TEXT REFERENCES projects (project_id),
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL
               CHECK (kind IN ('dem', 'remote_sensing', 'model', 'drawing',
                               'database', 'dataset', 'other')),
  -- 位置：本地路径 / 共享目录 / 网盘 / 或「需要向谁申请」
  location     TEXT NOT NULL,
  location_kind TEXT NOT NULL DEFAULT 'path'
               CHECK (location_kind IN ('path', 'share', 'nas', 'cloud', 'request')),
  size_hint    TEXT,
  format       TEXT,
  -- 坐标系（DEM / 遥感必需，如 CGCS2000 / WGS84 / 108 度带）
  crs          TEXT,
  owner        TEXT,
  contact      TEXT,
  license      TEXT,
  note         TEXT,
  enabled      INTEGER NOT NULL DEFAULT 1,
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_data_assets_scope ON data_assets (scope, kind, enabled);
CREATE INDEX IF NOT EXISTS idx_data_assets_project ON data_assets (project_id, kind, enabled);

-- 部署环境（客户服务器）------------------------------------------------
-- 记录「部署到哪、怎么登、怎么连过去」。凭据加密存（credential_enc），
-- 界面与 MCP 只给脱敏提示（credential_hint）。
CREATE TABLE IF NOT EXISTS environments (
  env_id           TEXT PRIMARY KEY,
  scope            TEXT NOT NULL DEFAULT 'project'
                   CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  project_id       TEXT REFERENCES projects (project_id),
  name             TEXT NOT NULL,
  url              TEXT,
  host             TEXT,
  port             INTEGER,
  auth_mode        TEXT NOT NULL DEFAULT 'none'
                   CHECK (auth_mode IN ('none', 'password', 'key', 'sso')),
  -- 加密后的凭据 JSON：{ username, password, key_path }
  credential_enc   TEXT,
  -- 脱敏提示，如 "admin / ******"，给界面和 MCP 用
  credential_hint  TEXT,
  remote_tool      TEXT CHECK (remote_tool IN ('sunflower', 'vpn', 'rdp', 'ssh', 'other')),
  remote_config_enc TEXT,
  remote_hint      TEXT,
  is_current       INTEGER NOT NULL DEFAULT 0,
  deployed_version TEXT,
  note             TEXT,
  created_by       TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_environments_project ON environments (project_id, is_current);

-- 功能清单（需求 → 功能点 → 操作手册 / 录屏）--------------------------
-- 需求回答「要什么」，功能回答「有什么」，这里回答「这个功能怎么用」。
CREATE TABLE IF NOT EXISTS features (
  feature_id        TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects (project_id),
  requirement_id    TEXT REFERENCES requirements (requirement_id),
  name              TEXT NOT NULL,
  description       TEXT,
  -- 前端怎么实现：路由 / 组件 / 关键接口
  frontend_route    TEXT,
  -- 操作步骤（有序数组，JSON 文本）
  operation_steps   TEXT NOT NULL DEFAULT '[]',
  manual_document_id TEXT REFERENCES documents (document_id),
  demo_video_document_id TEXT REFERENCES documents (document_id),
  status            TEXT NOT NULL DEFAULT 'planned'
                    CHECK (status IN ('planned', 'building', 'online', 'deprecated')),
  created_by        TEXT,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_features_project ON features (project_id, status);
CREATE INDEX IF NOT EXISTS idx_features_requirement ON features (requirement_id);

-- 运行期配置：除 SAP_CENTER_PORT / SAP_CENTER_HOST / SAP_CENTER_DB 三个启动变量外，
-- 其余配置全部存在这里（键名用点分，如 llm.model、security.auth_mode）。
-- 目标：部署时只要有一个数据库，不再拷贝配置文件。
CREATE TABLE IF NOT EXISTS settings (
  -- 列名不用 key：key 是 MySQL 保留字。
  setting_key TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT 'null',
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

-- 知识类表 ---------------------------------------------------------------
-- 术语表与模型清单回答「词是什么意思」「项目有哪些模型」，与 trunk_items（陈述）
-- 和 data_assets（模型数据文件在哪）分工不同，故单独建表。
-- 两张表的外键都指向 projects，必须写在 projects 之后（MySQL 建表时就校验被引用表）。
-- 本设计不含布尔列：范围 / 类型 / 状态一律 TEXT 枚举，避免 PG 方言按 is_* 约定改写类型。

-- 项目术语表：回答「这个词在本项目里指什么」。
CREATE TABLE IF NOT EXISTS project_glossary (
  term_id      TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects (project_id),
  -- 范围：project（本项目专有）→ team（团队通用）→ industry（行业通用，如 SL323-2011）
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

-- 项目模型清单：回答「这个项目有哪些模型、它干什么、输入输出是什么、谁调它、有什么约定」。
-- inputs / outputs 是扁平的端口列表（{name, unit, description}），不是参数 schema 树；
-- callers 存 {model_id, name, role} 快照，读取时按当前模型名刷新。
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
  -- 输入 / 输出：有序数组，元素 { name, unit, description }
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

-- 自动化任务：任务可以定时运行，也可以临时手动运行一次（定时任务同样允许手动触发）。
-- 任务分平台侧（scope=platform，project_id 为空）与项目侧（scope=project，project_id 必填）。
CREATE TABLE IF NOT EXISTS automation_tasks (
  task_id        TEXT PRIMARY KEY,
  scope          TEXT NOT NULL CHECK (scope IN ('platform', 'project')),
  project_id     TEXT REFERENCES projects (project_id),
  title          TEXT NOT NULL,
  prompt         TEXT NOT NULL,
  -- 执行方式：scheduled 定时运行（也允许手动立即跑一次）/ manual 临时手动运行
  execution_mode TEXT NOT NULL DEFAULT 'scheduled'
                 CHECK (execution_mode IN ('scheduled', 'manual')),
  -- 定时规则（DTSTART + RRULE 两行）；execution_mode='manual' 时为空
  rrule          TEXT,
  timezone       TEXT NOT NULL DEFAULT 'Asia/Shanghai',
  enabled        INTEGER NOT NULL DEFAULT 1,
  next_run_at    TEXT,
  last_run_at    TEXT,
  last_status    TEXT,
  created_by     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_tasks_scope
  ON automation_tasks (scope, project_id, enabled, next_run_at);
CREATE INDEX IF NOT EXISTS idx_automation_tasks_due
  ON automation_tasks (enabled, next_run_at);

-- 运行记录：一次触发一行，记触发方式、状态与结果摘要。
CREATE TABLE IF NOT EXISTS automation_runs (
  run_id       TEXT PRIMARY KEY,
  task_id      TEXT NOT NULL REFERENCES automation_tasks (task_id),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('schedule', 'manual')),
  status       TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed', 'cancelled')),
  session_id   TEXT,
  actor_id     TEXT,
  started_at   TEXT NOT NULL,
  finished_at  TEXT,
  summary      TEXT,
  error        TEXT,
  created_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_runs_task
  ON automation_runs (task_id, started_at);
CREATE INDEX IF NOT EXISTS idx_automation_runs_status
  ON automation_runs (status);


-- AI 行为习惯：用对话迭代出来的「思考约束」，按阶段注入到 AI 上下文。
-- 不是提示词（不描述「你是谁」），是可执行的行为约束（思考时注意什么）。
CREATE TABLE IF NOT EXISTS ai_behaviors (
  behavior_id  TEXT PRIMARY KEY,
  scope        TEXT NOT NULL DEFAULT 'platform' CHECK (scope IN ('platform', 'project')),
  project_id   TEXT,
  name         TEXT NOT NULL,
  description  TEXT,
  constraints  TEXT NOT NULL DEFAULT '[]',
  applies_to   TEXT NOT NULL DEFAULT 'all',
  is_default   INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'retired')),
  created_by   TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_behaviors_scope
  ON ai_behaviors (scope, project_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_behaviors_default
  ON ai_behaviors (scope, project_id, is_default);

-- L6 项目经验：踩过的坑、可复用的模式、被否掉的方案。
-- 跟 L5（trunk_items）分开：L5 是「现在有效的事实」，L6 是「怎么摸清楚的」。
CREATE TABLE IF NOT EXISTS experiences (
  experience_id TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  -- project：只在这个项目里有用
  -- team：至少 2 个项目验证过
  -- industry：行业通用
  scope         TEXT NOT NULL DEFAULT 'project'
                CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  category      TEXT NOT NULL DEFAULT 'pitfall'
                CHECK (category IN ('pitfall', 'pattern', 'rejected', 'discovery', 'other')),
  title         TEXT NOT NULL,
  -- 怎么摸清楚的：试过什么、碰了什么壁、关键转折点
  exploration   TEXT,
  -- 结论：下次该怎么做
  lesson        TEXT NOT NULL,
  -- 被否掉的方案及原因
  rejected      TEXT NOT NULL DEFAULT '[]',
  -- 证据：commit、文件、测试、任务
  source_refs   TEXT NOT NULL DEFAULT '[]',
  tags          TEXT NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'superseded', 'retired')),
  superseded_by TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  -- 记忆生命周期：引用计数 / 最后确认时间 / 过期天数 / 去重键
  recall_count      INTEGER NOT NULL DEFAULT 0,
  last_verified_at  TEXT,
  stale_after_days  INTEGER NOT NULL DEFAULT 90,
  dedup_key         TEXT
);

CREATE INDEX IF NOT EXISTS idx_experiences_project
  ON experiences (project_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_experiences_scope
  ON experiences (scope, status);
CREATE INDEX IF NOT EXISTS idx_experiences_category
  ON experiences (category, status);

-- 补记忆生命周期：去重、引用计数、过期标记。
-- 参照 mcp-engram（遗忘曲线 + recall_count）和 mnemo（实体去重）。
-- dedup_key：标题归一化（去空白、转小写），用于写入前去重

CREATE UNIQUE INDEX IF NOT EXISTS idx_experiences_dedup
  ON experiences (project_id, dedup_key) WHERE dedup_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_experiences_recall
  ON experiences (recall_count DESC);

-- L3 项目决策记忆：现在定下来了什么（结论 / 理由 / 被否方案 / 证据）。
-- 跟 decisions 表分开：decisions 是需求级裁决（绑 requirement_id，结论是
-- accepted/rejected/…），这里是项目级、跨需求的长期决定，不绑需求。
-- 跟 L6 experiences 分开：L6 是「怎么摸清楚的」，L3 是「现在定下来了什么」。
-- 跟 L5 trunk_items(kind='architecture_decision') 分开：L5 是权威记录，
-- L3 是协作态决策记忆；迁移时只复制不删除。
CREATE TABLE IF NOT EXISTS decision_memories (
  decision_id   TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  title         TEXT NOT NULL,
  -- 决定是什么（结论本身，一句话能说清）
  decision      TEXT NOT NULL,
  -- 为什么：理由与适用边界
  rationale     TEXT NOT NULL,
  -- 被否方案及原因
  rejected      TEXT NOT NULL DEFAULT '[]',
  -- 证据：文件、提交、任务、测试
  evidence      TEXT NOT NULL DEFAULT '[]',
  -- project：只属于当前项目 / team：至少 2 项目验证过
  -- platform：平台侧资产 / industry：行业通用
  scope         TEXT NOT NULL DEFAULT 'project'
                CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'superseded', 'retired')),
  superseded_by TEXT,
  -- 迁移来源（trunk_items.item_id），便于回溯与幂等导入
  source_ref    TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  -- 记忆生命周期：引用计数 / 最后确认时间 / 过期天数 / 去重键
  recall_count      INTEGER NOT NULL DEFAULT 0,
  last_verified_at  TEXT,
  stale_after_days  INTEGER NOT NULL DEFAULT 90,
  dedup_key         TEXT
);

CREATE INDEX IF NOT EXISTS idx_decision_memories_project
  ON decision_memories (project_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_decision_memories_scope
  ON decision_memories (scope, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_decision_memories_dedup
  ON decision_memories (project_id, dedup_key) WHERE dedup_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_decision_memories_source
  ON decision_memories (project_id, source_ref) WHERE source_ref IS NOT NULL;

-- L4 领域知识：行业背景、业务概念、业务规则、典型流程、领域术语、硬约束。
-- 跟 L5 trunk_items 的分工：trunk_items 是「这个项目定下来了什么」（目标/范围/能力/契约/架构决定），
-- 本表是「这个行业的知识是什么」（标准原文、术语、业务规则、典型流程、硬约束）。
-- 例：SL323-2011 的 77 张表结构是 L4；「本项目按 SL323-2011 建库」是 L5。
-- project_id 是归属（谁维护、记账落在哪），不是可见性边界；可见范围由 scope 决定：
--   project 只在本项目可见，team / industry 跨项目只读（实现见 domain-knowledge.mjs）。
-- 行业知识只存一份：scope 非 project 时写入默认挂平台侧系统项目 prj_platform，项目归档不影响它。
CREATE TABLE IF NOT EXISTS domain_knowledge (
  knowledge_id  TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  topic         TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'concept'
                CHECK (kind IN ('concept', 'rule', 'standard', 'process', 'term', 'constraint')),
  statement     TEXT NOT NULL,
  rationale     TEXT,
  -- 范围：project（本项目专有，权重最高）> team（≥2 项目验证）> industry（行业/标准）
  scope         TEXT NOT NULL DEFAULT 'industry'
                CHECK (scope IN ('project', 'team', 'industry')),
  source_refs   TEXT NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'superseded', 'retired')),
  superseded_by TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  -- 语义检索用向量（bge-m3，1024 维，pgvector）。NULL = 还没向量化。
  embedding     vector(1024)
);

CREATE INDEX IF NOT EXISTS idx_domain_knowledge_topic
  ON domain_knowledge (project_id, topic, status);
CREATE INDEX IF NOT EXISTS idx_domain_knowledge_scope
  ON domain_knowledge (project_id, scope, status);
-- 向量索引：语义召回（cosine 距离）。见 center/src/ai/embedding.mjs
CREATE INDEX IF NOT EXISTS idx_domain_knowledge_embedding
  ON domain_knowledge USING hnsw (embedding vector_cosine_ops);

-- L2 协作记忆（MPAC）：任务意图、文件范围、冲突检测、当前参与者。
-- 解决的问题：两个人同时改一个文件，谁都不知道对方在改。
-- 流程：begin_task 公告意图 → check_overlap 查冲突 → 干活 → submit_change 提交 → yield_task 释放
CREATE TABLE IF NOT EXISTS task_intents (
  intent_id     TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  task_id       TEXT,
  actor_id      TEXT NOT NULL,
  workspace_dir TEXT NOT NULL,
  goal          TEXT NOT NULL,
  file_scope    TEXT NOT NULL DEFAULT '[]',
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'yielded', 'cancelled', 'expired')),
  begun_at      TEXT NOT NULL,
  yielded_at    TEXT,
  yield_reason  TEXT,
  lease_expires_at TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_task_intents_project
  ON task_intents (project_id, status, begun_at);
CREATE INDEX IF NOT EXISTS idx_task_intents_actor
  ON task_intents (actor_id, status);
CREATE INDEX IF NOT EXISTS idx_task_intents_workspace
  ON task_intents (workspace_dir, status);

-- 工作区事实快照：客户端上报的 git 状态（分支 / HEAD / 未提交文件）。
--
-- 为什么需要它：task_intents 记的是「谁声明打算改什么」，那是声明；不公告的人 Invisible。
-- 本表存的是「这个工作区当时实际处于什么状态」，那是事实（git status 的输出）。
-- 两者合起来才能回答「有没有人动了文件却没公告」—— check_overlap 返回的
-- workspace.unclaimed 就是「被改了、但没有任何活跃意图覆盖」的文件。
--
-- 由能跑 git 的客户端采集上报（Center 部署在容器里，通常看不到宿主的工作树），
-- 所以这是「客户端报事实」，不是「客户端自己判断」。
CREATE TABLE IF NOT EXISTS workspace_snapshots (
  snapshot_id   TEXT PRIMARY KEY,
  project_id    TEXT REFERENCES projects (project_id),
  workspace_dir TEXT NOT NULL,
  captured_by   TEXT,
  branch        TEXT,
  head          TEXT,
  -- 相对上游的落后/领先提交数（客户端跑 git rev-list 得到）。
  -- behind > 0 说明开工前得先拉代码，否则是在旧基线上改。
  behind_count  INTEGER NOT NULL DEFAULT 0,
  ahead_count   INTEGER NOT NULL DEFAULT 0,
  dirty_files   TEXT NOT NULL DEFAULT '[]',
  captured_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workspace_snapshots_dir
  ON workspace_snapshots (workspace_dir, captured_at);

-- 能力包：声明「这个活儿怎么做」，由客户端或服务端执行。
-- execution 区分两种：
--   server —— 服务端执行（操作 Center 数据，实际对应现有的 sap_* 工具）
--   client —— 服务端只声明，客户端自己执行（如清理本地 .tmp、读本地文件）
CREATE TABLE IF NOT EXISTS capabilities (
  capability_id TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL REFERENCES projects (project_id),
  name          TEXT NOT NULL,
  description   TEXT,
  execution     TEXT NOT NULL DEFAULT 'client'
                CHECK (execution IN ('server', 'client')),
  -- 什么时候用
  trigger_when  TEXT,
  -- 怎么做（步骤数组，JSON）
  steps         TEXT NOT NULL DEFAULT '[]',
  -- 怎么判断做完了
  verify        TEXT,
  -- 参数定义（JSON，可选）
  params        TEXT NOT NULL DEFAULT '[]',
  -- 失败怎么办
  on_failure    TEXT,
  scope         TEXT NOT NULL DEFAULT 'project'
                CHECK (scope IN ('platform', 'team', 'industry', 'project')),
  status        TEXT NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'superseded', 'retired')),
  superseded_by TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_capabilities_project
  ON capabilities (project_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_capabilities_execution
  ON capabilities (execution, status);
CREATE INDEX IF NOT EXISTS idx_capabilities_scope
  ON capabilities (scope, status);

-- 成员对话记录：把「问问」的每轮对话集中落一份库。
--
-- 为什么不只靠会话文件（data/agent-sessions/<ses_...>/messages.jsonl）：
-- 文件是「一个会话一个目录」，只能按会话读，会话一删就没了；成员画像要按 actor
-- 聚合过去 24 小时的**所有**会话，必须有一份能按人、按时间查的记录。
--
-- 边界：只记两样东西——成员的原话（原样保存，不裁剪不改写）与 AI 的最终回答。
-- 思考过程、工具步骤、引用明细一律不入库（那是会话文件的事，也是噪声）。
CREATE TABLE IF NOT EXISTS member_chat_messages (
  message_id TEXT PRIMARY KEY,
  actor_id   TEXT NOT NULL,
  session_id TEXT NOT NULL,
  -- 'platform' 或项目 id：与 agent-session 的 meta.scope_key 同口径
  scope_key  TEXT NOT NULL DEFAULT 'platform',
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_member_chat_messages_actor
  ON member_chat_messages (actor_id, created_at);
CREATE INDEX IF NOT EXISTS idx_member_chat_messages_time
  ON member_chat_messages (created_at);

-- 成员画像：每天 04:00（北京时间）从过去 24 小时的对话里总结一次。
-- 一个成员一个自然日一行，同一天重跑覆盖（upsert），不堆历史。
CREATE TABLE IF NOT EXISTS member_profiles (
  profile_id   TEXT PRIMARY KEY,
  actor_id     TEXT NOT NULL,
  -- 北京时间自然日 YYYY-MM-DD
  profile_date TEXT NOT NULL,
  -- 画像本体：说话风格、关注点、思维习惯、想要什么形式的产出
  profile      TEXT NOT NULL DEFAULT '',
  preferences  TEXT NOT NULL DEFAULT '[]',
  -- AI 做得好的地方 / 导致来回拉扯的行为问题
  ai_strengths TEXT NOT NULL DEFAULT '[]',
  ai_issues    TEXT NOT NULL DEFAULT '[]',
  -- 依据：用了哪些消息与会话（id 摘要），便于人复核画像从哪来
  source       TEXT NOT NULL DEFAULT '[]',
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  UNIQUE (actor_id, profile_date)
);

CREATE INDEX IF NOT EXISTS idx_member_profiles_actor
  ON member_profiles (actor_id, profile_date);

-- 每日分析的任务标记：跑过一次记一行（单行 upsert），当天不重复跑。
-- 失败也记：模型服务坏了不该让调度器每 30 秒打一次。
CREATE TABLE IF NOT EXISTS member_memory_jobs (
  job_key       TEXT PRIMARY KEY,
  last_run_date TEXT,
  last_run_at   TEXT,
  last_status   TEXT,
  last_summary  TEXT,
  updated_at    TEXT NOT NULL
);