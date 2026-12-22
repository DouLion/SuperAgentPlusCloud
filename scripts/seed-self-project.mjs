// 用本项目自身开发历史做样例数据（P14）。
// 数据来源：git log + docs/bak 阶段文档 + docs/p13 概念简化。
// 写入真实 center/data/center.db；重复运行会按项目 ID 跳过已存在的对象。
//
// 运行：node scripts/seed-self-project.mjs
// 清理：node scripts/seed-self-project.mjs --reset

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { openStore, migrate } from '../center/src/db/store.mjs';
import { createProject, getProject } from '../center/src/db/projects.mjs';
import { createActor, getActor } from '../center/src/db/actors.mjs';
import { createRequirement, getRequirement, createAssessment } from '../center/src/db/requirements.mjs';
import { createTrunkItem } from '../center/src/db/trunk.mjs';
import { createTask, openTask } from '../center/src/db/tasks.mjs';
import { claimTask } from '../center/src/db/claims.mjs';
import { createSubmission, createReview } from '../center/src/db/submissions.mjs';
import {
  buildOpsOverview,
  createIncident,
  createRelease,
  saveInitiation,
  updateIncident,
  updateReleaseStatus,
} from '../center/src/db/lifecycle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_PATH = path.join(ROOT, 'center/data/center.db');

const PROJECT_ID = 'prj_self_superagentpluscloud';
const PROJECT_NAME = 'SuperAgentPlusCloud';
const PROJECT_PURPOSE = '面向约 20 人团队的自用全生命周期项目工作台：项目管理 + 开发协同 + 多层记忆，AI 辅助、人决策人担责。';

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  } catch {
    return '';
  }
}

/** 解析 git log 为结构化提交。 */
function readCommits(limit = 120) {
  const raw = git(['log', `--max-count=${limit}`, '--pretty=format:%H%x1f%ad%x1f%an%x1f%s', '--date=iso-strict']);
  if (!raw.trim()) return [];
  return raw.split('\n').filter(Boolean).map((line) => {
    const [hash, date, author, subject] = line.split('\x1f');
    return { hash, date, author, subject };
  });
}

/** 阶段 → 需求，来自真实开发过程。 */
const PHASES = [
  { key: 'P0', title: 'P0 产品表面：Today/Inbox/搜索/Quick Change', kind: 'improvement' },
  { key: 'P1', title: 'P1 评审与记忆：Review Workspace + Memory Panel', kind: 'improvement' },
  { key: 'P2', title: 'P2 评审列表与跨项目聚合', kind: 'improvement' },
  { key: 'P3', title: 'P3 运营化：项目 SLA、全局评审、Agent 控制台', kind: 'improvement' },
  { key: 'P4', title: 'P4 团队与部署：成员角色、Docker 部署', kind: 'improvement' },
  { key: 'P5', title: 'P5 反馈闭环：提交/收集/分诊/转需求', kind: 'improvement' },
  { key: 'P6', title: 'P6 任务指派：负责人、批量指派、归因建议', kind: 'improvement' },
  { key: 'P7', title: 'P7 工作负载：负载视图、指派 SLA、批量改派', kind: 'improvement' },
  { key: 'P8', title: 'P8 容量与趋势：项目容量、7/14/30/90 天趋势、指派分析', kind: 'improvement' },
  { key: 'P9', title: 'P9 跨项目负载总览', kind: 'improvement' },
  { key: 'P10', title: 'P10 趋势时区本地化与角色容量', kind: 'improvement' },
  { key: 'P11', title: 'P11 角色容量列与趋势周/月聚合', kind: 'improvement' },
  { key: 'P12', title: 'P12 跨项目负载按角色容量排序', kind: 'improvement' },
  { key: 'P13', title: 'P13 概念简化：需求类型 3 种、评估可选、判断点按需', kind: 'change' },
  { key: 'P14', title: 'P14 主干降级为可选来源，本项目历史作为样例数据', kind: 'change' },
];

const DECISIONS = [
  { title: '项目定位：小型团队自用全生命周期项目工作台', text: '项目管理 + 开发协同 + 多层记忆一体；AI 辅助，人决策人担责；适用于各类行业信息化，行业背景知识是一等资产。' },
  { title: '平台三模块划分与串联', text: '项目管理 / 开发协同 / 多层记忆，以项目为锚点，靠对象关联 + 事件流 + 决策反哺 + AI 上下文组装串起来。' },
  { title: '平台 9 能力模型', text: '记得住→讲得清→感知变化→判断影响→建立信任→做得出来→验证对错→管得起来→传得下去。' },
  { title: '记忆分层扩展为 9 层', text: '新增 L4 领域知识与 L6 项目经验；权威→L5，共享→L7，证据→L8；加生命周期阶段映射。' },
  { title: '核心概念重做优先于渐进优化', text: '概念过载是影响未来推进的隐患，先重做概念模型，保留数据层，UI 渐进。' },
  { title: '阶段不硬卡', text: '立项/需求/设计/开发/验收/发布/运维/复盘都要有入口，但不强制闭环；缺上游产物不阻塞下游。' },
];

function ensureProject(db) {
  const existing = getProject(db, PROJECT_ID);
  if (existing) return existing;
  return createProject(db, {
    project_id: PROJECT_ID,
    name: PROJECT_NAME,
    purpose: PROJECT_PURPOSE,
    scope_summary: 'Center（HTTP + SQLite）/ Client（CLI）/ Web（Vue 3）/ MCP（mcp-center）/ 9 层记忆架构',
    status: 'active',
    created_by: 'self-seed',
  });
}

function ensureActor(db, id, name, type = 'human', extra = {}) {
  const existing = getActor(db, id);
  if (existing) return existing;
  return createActor(db, { actor_id: id, type, display_name: name, ...extra });
}

function findRequirement(db, projectId, title) {
  const rows = db.prepare('SELECT * FROM requirements WHERE project_id = ?').all(projectId);
  return rows.find((row) => row.raw_text === title) ?? null;
}

export function seedSelfProject(db, { reset = false } = {}) {
  if (reset) {
    db.prepare('DELETE FROM reviews WHERE submission_id IN (SELECT submission_id FROM submissions WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id = ?))').run(PROJECT_ID);
    db.prepare('DELETE FROM submissions WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)').run(PROJECT_ID);
    db.prepare('DELETE FROM claims WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id = ?)').run(PROJECT_ID);
    db.prepare('DELETE FROM tasks WHERE project_id = ?').run(PROJECT_ID);
    db.prepare('DELETE FROM assessments WHERE requirement_id IN (SELECT requirement_id FROM requirements WHERE project_id = ?)').run(PROJECT_ID);
    db.prepare('DELETE FROM decisions WHERE requirement_id IN (SELECT requirement_id FROM requirements WHERE project_id = ?)').run(PROJECT_ID);
    db.prepare('DELETE FROM requirements WHERE project_id = ?').run(PROJECT_ID);
    db.prepare('DELETE FROM events WHERE project_id = ?').run(PROJECT_ID);
    db.prepare('DELETE FROM projects WHERE project_id = ?').run(PROJECT_ID);
  }

  const project = ensureProject(db);
  const owner = ensureActor(db, 'act_self_owner', '项目负责人');
  const dev = ensureActor(db, 'act_self_dev', '开发主力');
  const reviewer = ensureActor(db, 'act_self_reviewer', '评审人');
  ensureActor(db, 'act_self_ai', 'AI 助手', 'agent', { on_behalf_of: owner.actor_id });

  const commits = readCommits();
  const created = { requirements: 0, tasks: 0, submissions: 0, reviews: 0, decisions: 0, trunk: 0 };

  // 0) 立项：本项目自身（不强制闭环）。
  saveInitiation(db, {
    project_id: project.project_id,
    background: '团队做行业信息化，代码交给 AI，人要把时间花在“软件做成什么样”上。',
    goals: [
      '把项目全过程和领域知识留下来，不随人走',
      'AI 全程辅助但人决策、人担责',
      '支持约 20 人团队、4 个项目并发、一个项目多个 Git 仓库',
    ],
    non_goals: ['实时协同编辑', '代码托管', 'IM/会议', 'CI/CD'],
    stakeholders: ['项目负责人', '3–5 产品', '10 开发', '测试运维（开发兼任）'],
    constraints: ['内网机器', '尽量不用第三方依赖', '行业数据不外传'],
    success_criteria: ['4 个项目同时跑得动', '离职交接能在平台内完成', '跨省复制有可复用清单'],
    domain_notes: '行业信息化通用；行业背景知识是一等资产，没有它只会退化成增删查改。',
    source_refs: ['self-dev-history'],
    status: 'confirmed',
    created_by: owner.actor_id,
  });

  // 1) 主干：只保留 6 条稳定的架构决定，作为“可选来源”，不是需求前置条件。
  for (const decision of DECISIONS) {
    const exists = db.prepare('SELECT 1 FROM trunk_items WHERE project_id = ? AND statement = ?')
      .get(project.project_id, decision.title);
    if (exists) continue;
    createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'architecture_decision',
      statement: decision.title,
      rationale: decision.text,
      status: 'active',
      created_by: owner.actor_id,
    });
    created.trunk += 1;
  }

  // 2) 需求：8 个生命周期阶段 + 15 个开发阶段，全部来自真实开发过程。
  const LIFECYCLE = [
    { title: '立项：明确 20 人团队、4 项目并发、多仓库、内网自用', kind: 'change' },
    { title: '需求：需求类型从 6 种简化到 3 种，评估字段改为可选', kind: 'improvement' },
    { title: '设计：平台三模块划分与 9 能力模型', kind: 'improvement' },
    { title: '开发：记忆分层从 7 层扩展到 9 层，新增领域知识与项目经验', kind: 'improvement' },
    { title: '验收：全量测试、e2e、web build、memory check 全绿', kind: 'improvement' },
    { title: '发布：Docker 多阶段构建，内网单容器部署', kind: 'improvement' },
    { title: '运维：多仓库关联与工作负载口径按承接需求数', kind: 'improvement' },
    { title: '复盘：本项目开发过程作为样例数据落库，页面可见', kind: 'change' },
  ];

  for (const phase of [...LIFECYCLE, ...PHASES.map((p) => ({ title: p.title, kind: p.kind }))]) {
    if (findRequirement(db, project.project_id, phase.title)) continue;
    const requirement = createRequirement(db, {
      project_id: project.project_id,
      raw_text: phase.title,
      kind: phase.kind,
      author: owner.actor_id,
      source_ref: 'self-dev-history',
    });

    // 评估：P14 起不再强制引用主干，这里给一次评估记录。
    createAssessment(db, {
      requirement_id: requirement.requirement_id,
      assessed_level: 'L2',
      proposed_action: 'accept',
      assessor_type: 'human',
      assessor_id: owner.actor_id,
      impact_summary: '项目自身演进',
      options: [{ name: '实施', tradeoff: '需要改动', recommended: true }],
      risks: [],
      confidence: 'high',
    });

    // 任务：一个需求一个任务（P13 规则）。
    const task = createTask(db, {
      project_id: project.project_id,
      requirement_id: requirement.requirement_id,
      purpose: phase.title,
      done_when: [{ text: '实现并验证' }],
      status: 'draft',
      created_by: owner.actor_id,
    });
    created.requirements += 1;
    created.tasks += 1;

    // 用真实 git 提交作为该任务的提交证据（按顺序分配）。
    const commit = commits[created.tasks % Math.max(commits.length, 1)];
    if (!commit) continue;
    openTask(db, task.task_id, { actor: owner.actor_id, reason: '需求确认，开始开发' });
    claimTask(db, task.task_id, dev.actor_id, { ttl_seconds: 3600 });
    const submission = createSubmission(db, {
      task_id: task.task_id,
      submitted_by: dev.actor_id,
      summary: commit.subject,
      commit_refs: [{ repository: 'self', hash: commit.hash, message: commit.subject }],
      changed_files: ['center/src', 'web/src'],
      claim_id: db.prepare('SELECT claim_id FROM claims WHERE task_id = ? AND status = ?')
        .get(task.task_id, 'active')?.claim_id,
    });
    created.submissions += 1;
    createReview(db, {
      submission_id: submission.submission_id,
      reviewer_id: reviewer.actor_id,
      conclusion: 'confirm',
      comment: '样例数据：按提交记录回填',
      criterion_results: [{ criterion: '实现并验证', result: 'passed' }],
    });
    created.reviews += 1;
  }

  // 3) 发布：本项目真实阶段发布记录（P0–P14 合为 3 个里程碑版本）。
  const RELEASE_PLAN = [
    { version: '0.1.0', title: 'P0–P7：核心链路与面板成型', status: 'released' },
    { version: '0.2.0', title: 'P8–P12：容量、趋势、跨项目负载', status: 'released' },
    { version: '0.3.0', title: 'P13–P15：概念简化与全生命周期补齐', status: 'planned' },
  ];
  for (const plan of RELEASE_PLAN) {
    const exists = db.prepare('SELECT 1 FROM releases WHERE project_id = ? AND version = ?')
      .get(project.project_id, plan.version);
    if (exists) continue;
    const release = createRelease(db, {
      project_id: project.project_id,
      version: plan.version,
      title: plan.title,
      environments: ['内网'],
      changed_files: ['center/', 'web/', 'docs/'],
      released_by: dev.actor_id,
    });
    if (plan.status === 'released') {
      updateReleaseStatus(db, release.release_id, { status: 'released', actor: dev.actor_id });
    }
    created.releases = (created.releases ?? 0) + 1;
  }

  // 4) 故障：两条来自真实开发过程的运维问题。
  const INCIDENTS = [
    {
      title: '旧库启动报 no such column: assignee_id',
      severity: 'major',
      impact: 'P6 之前的旧库无法升级启动',
      root_cause: 'schema.sql 的 idx_tasks_assignee 在补列之前执行',
      mitigation: '索引创建移到补列之后',
    },
    {
      title: 'PATCH /projects/:id 只改容量会重置两个 SLA',
      severity: 'minor',
      impact: '设置页保存容量后评审/指派 SLA 被重置',
      root_cause: '路由对未传字段一律写 null',
      mitigation: '只传本次显式给出的字段',
    },
  ];
  for (const item of INCIDENTS) {
    const exists = db.prepare('SELECT 1 FROM incidents WHERE project_id = ? AND title = ?')
      .get(project.project_id, item.title);
    if (exists) continue;
    const incident = createIncident(db, {
      project_id: project.project_id,
      title: item.title,
      severity: item.severity,
      impact: item.impact,
      reported_by: dev.actor_id,
    });
    updateIncident(db, incident.incident_id, {
      status: 'resolved',
      root_cause: item.root_cause,
      mitigation: item.mitigation,
      note: '已修复并补测试',
      actor: dev.actor_id,
    });
    created.incidents = (created.incidents ?? 0) + 1;
  }

  return { project, created, commits: commits.length };
}

function main() {
  const reset = process.argv.includes('--reset');
  const db = openStore(DB_PATH);
  migrate(db);
  const result = seedSelfProject(db, { reset });
  console.log(JSON.stringify({
    project_id: result.project.project_id,
    commits: result.commits,
    created: result.created,
  }, null, 2));
  db.close();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
