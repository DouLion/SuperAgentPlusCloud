// Center AI 记忆协同：需求接手简报 / 按记忆找回需求。
//
// 目的：需求「已经做了但提的人找不到」「新接手的人不清楚」时，把 Center 各记忆层里与它
// 有关的事实串起来，交给模型生成带出处的建议；模型只能引用给出的记忆引用（layer:id）。
//
// 边界：
// - 只读记忆，不修改需求/任务/评审等任何业务状态；结果只写 ai_suggestions 供留档。
// - 未记录的提出人必须说「未记录」，禁止从提交人/评审人/任务负责人反推。
// - 未接入 Center 的层（L1 会话、L2 MPAC、L3 EntireContext 等）不会假装有数据。

import { codedError, notFound } from '../db/json.mjs';
import { getRequirement } from '../db/requirements.mjs';
import { KNOWLEDGE_COLS } from '../db/domain-knowledge.mjs';
import { listTasks } from '../db/tasks.mjs';
import { createAiSuggestion } from '../db/ai.mjs';
import { aiConfigured, llmConfig } from '../config.mjs';
import { readMemoryRegistry } from '../db/memory.mjs';
import { chatWithRaw, extractJson } from './provider.mjs';
import {
  memoryAgentSystemPrompt,
  memoryAgentUserContent,
  memoryBriefPrompt,
  memoryFindPrompt,
} from './prompts.mjs';
import { runToolLoop } from './tool-loop.mjs';
import { createToolRuntime, createPlatformToolRuntime } from './tool-registry.mjs';
import { extractFiles } from './file-extract.mjs';
import { describeDataEndpoints } from './data-query.mjs';
import { behaviorContextBlock, resolveBehaviorFor } from '../db/behaviors.mjs';
import { getLatestMemberProfile, memberProfileContextBlock } from '../db/member-memory.mjs';
import { describeCurrentPage, listAllPages, pageContextBlock } from './page-features.mjs';

const MAX_FILE_CHARS_TEXT = 60000;

const FALLBACK_LAYER_LABELS = {
  instruction: 'L0 指令入口',
  working: 'L1 会话工作记忆',
  coordination: 'L2 项目协作记忆',
  decision: 'L3 项目决策记忆',
  domain: 'L4 领域知识',
  authority: 'L5 项目权威记录',
  experience: 'L6 项目经验',
  shared: 'L7 跨项目共享记忆',
  evidence: 'L8 证据层',
};

const TYPE_LABELS = {
  requirement: '需求',
  decision: '决定',
  assessment: '评估',
  task: '任务',
  claim: '认领',
  submission: '提交',
  review: '评审',
  artifact: '制品',
  feedback: '反馈',
  trunk_item: '主干条目',
  material: '材料',
  convention_pack: '约定包',
  event: '事件',
};

const COMPLETION_VALUES = ['done', 'in_progress', 'not_started', 'unknown'];
const POINT_KINDS = ['asked', 'decided', 'done', 'remaining', 'people'];
const REQUESTOR_STATUSES = ['found', 'not_recorded', 'uncertain'];
const FIND_RELATIONS = ['done', 'in_progress', 'related'];
const CONFIDENCE_VALUES = ['high', 'medium', 'low'];

/** 常见虚词/疑问词：不当关键词用。 */
const STOP_BIGRAMS = new Set([
  '我们', '你们', '他们', '这个', '那个', '一个', '一些', '但是', '因为', '所以', '如果',
  '已经', '可以', '需要', '希望', '能够', '支持', '以及', '进行', '使用', '关于', '现在',
  '然后', '还是', '就是', '没有', '什么', '怎么', '如何', '是否', '一下', '之前', '以前',
  '当时', '需求', '问题', '功能', '页面', '系统', '平台', '时候', '是不是', '有没有', '找到',
  '做过', '做了', '提过', '记得', '好像', '那个', '这边', '那边',
]);

function layerLabel(layerId) {
  try {
    const registry = readMemoryRegistry();
    const found = (registry.layers || []).find((one) => one.id === layerId);
    if (found?.label) return found.label;
  } catch {
    // 注册表缺失时用内置标签，不影响已经拿到的记忆
  }
  return FALLBACK_LAYER_LABELS[layerId] || layerId;
}

function clip(value, max = 200) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…`;
}

function parseArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || value.trim() === '') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function badResponse(message) {
  return codedError('AI_BAD_RESPONSE', message, 502);
}

function unique(values) {
  return [...new Set(values)];
}

// ------------------------------------------------------------------ 关键词

/** 从一句自然语言里取可检索的词：英文/数字词 + 中文二元组（过滤虚词）。 */
export function memoryTokens(text) {
  const raw = String(text ?? '');
  const tokens = new Set();
  for (const word of raw.match(/[A-Za-z][A-Za-z0-9_.-]{1,}|[0-9]{2,}/g) || []) {
    tokens.add(word.toLowerCase());
  }
  for (const run of raw.match(/[\u4e00-\u9fff]+/g) || []) {
    for (let i = 0; i + 1 < run.length; i += 1) {
      const bigram = run.slice(i, i + 2);
      if (!STOP_BIGRAMS.has(bigram)) tokens.add(bigram);
    }
  }
  return [...tokens].slice(0, 200);
}

function scoreRows(rows, tokens, haystackOf, limit) {
  if (rows.length === 0 || tokens.length === 0) return [];
  const scored = [];
  for (const row of rows) {
    const hay = String(haystackOf(row) ?? '').toLowerCase();
    let score = 0;
    const matched = [];
    for (const token of tokens) {
      if (hay.includes(token)) {
        score += 1;
        matched.push(token);
      }
    }
    if (score > 0) scored.push({ row, score, matched });
  }
  return scored
    .sort((a, b) => b.score - a.score
      || String(b.row.created_at || '').localeCompare(String(a.row.created_at || '')))
    .slice(0, limit);
}

// ------------------------------------------------------------------ 上下文

function makeSource(spec) {
  const { layer, type, id, title, typeLabel, status, text, updatedAt, href } = spec;
  return {
    ref: `${layer}:${id}`,
    layer,
    layer_label: layerLabel(layer),
    type,
    type_label: typeLabel || TYPE_LABELS[type] || type,
    id,
    title: clip(title, 100),
    status: clip(status, 40),
    text: clip(text, 700),
    updated_at: updatedAt || null,
    href: href || '',
  };
}

function taskHref(taskId, projectId) {
  return `/sap-cloud/project/execution/task-detail/${taskId}?project_id=${projectId}`;
}

function requirementHref(requirementId, projectId) {
  return `/sap-cloud/project/requirements/detail/${requirementId}?project_id=${projectId}`;
}

function projectHref(subPath, projectId) {
  return `/sap-cloud/project/${subPath}?project_id=${projectId}`;
}

/**
 * 汇总与一条需求有关的记忆：优先精确关联（需求/决定/评估/任务/认领/提交/评审/制品/反馈），
 * 再按需求原文关键词补领域材料、经验与团队约定。每条都带 layer:id 引用。
 */
export function gatherRequirementMemory(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw notFound(`需求不存在：${requirementId}`);
  const projectId = requirement.project_id;
  const items = [];
  const seen = new Set();
  const actorCache = new Map();
  const who = (value) => {
    if (!value) return '';
    if (actorCache.has(value)) return actorCache.get(value);
    let label = value;
    try {
      const row = db.prepare('SELECT display_name FROM actors WHERE actor_id = ?').get(value);
      if (row?.display_name) label = `${row.display_name}（${value}）`;
    } catch {
      // 兼容没有 actors 表的旧库
    }
    actorCache.set(value, label);
    return label;
  };

  const add = (layer, type, id, title, opts = {}) => {
    if (!id) return null;
    const ref = `${layer}:${id}`;
    if (seen.has(ref)) return null;
    seen.add(ref);
    const item = makeSource({
      layer, type, id, title, typeLabel: opts.typeLabel,
      status: opts.status, text: opts.text, updatedAt: opts.updated_at, href: opts.href,
    });
    items.push(item);
    return item;
  };

  add('authority', 'requirement', requirement.requirement_id, requirement.raw_text, {
    status: requirement.status,
    updated_at: requirement.created_at,
    href: requirementHref(requirement.requirement_id, projectId),
    text: [
      `需求原文：${requirement.raw_text}`,
      `提出人（author 字段）：${who(requirement.author) || '未记录'}`,
      `来源（source_ref 字段）：${requirement.source_ref || '未记录'}`,
      `类型：${requirement.kind || 'other'}；状态：${requirement.status}`,
      `自报等级：${requirement.claimed_level || '未填'}；最终等级：${requirement.final_level || '未定'}`,
      requirement.claimed_reason ? `自报理由：${requirement.claimed_reason}` : '',
      `创建时间：${requirement.created_at}`,
    ].filter(Boolean).join('\n'),
  });

  const decisions = db.prepare(
    'SELECT * FROM decisions WHERE requirement_id = ? ORDER BY created_at DESC LIMIT 10',
  ).all(requirementId);
  for (const decision of decisions) {
    add('authority', 'decision', decision.decision_id, `需求决定：${decision.conclusion}`, {
      status: decision.conclusion,
      updated_at: decision.created_at,
      href: requirementHref(requirementId, projectId),
      text: [
        `结论：${decision.conclusion}`,
        `最终等级：${decision.final_level || '未定'}`,
        `确认人：${who(decision.confirmed_by) || '未记录'}`,
        `确认时间：${decision.confirmed_at || '未记录'}`,
        `理由：${decision.reason || '未填写'}`,
        decision.policy_ref ? `依据约定：${decision.policy_ref}` : '',
      ].filter(Boolean).join('\n'),
    });
  }

  const assessments = db.prepare(
    'SELECT * FROM assessments WHERE requirement_id = ? ORDER BY created_at DESC LIMIT 3',
  ).all(requirementId);
  for (const assessment of assessments) {
    add('authority', 'assessment', assessment.assessment_id, `需求评估：${assessment.assessed_level || '未定级'}`, {
      status: assessment.assessed_level,
      updated_at: assessment.created_at,
      href: requirementHref(requirementId, projectId),
      text: [
        `评估人：${who(assessment.assessor_id) || '未记录'}（${assessment.assessor_type || '未知来源'}）`,
        `建议等级：${assessment.assessed_level || '未定'}；建议动作：${assessment.proposed_action || '未填'}`,
        `影响摘要：${assessment.impact_summary || '未填'}`,
        `不确定项：${parseArray(assessment.uncertainties).join('；') || '无'}`,
      ].join('\n'),
    });
  }

  const tasks = listTasks(db, { requirement_id: requirementId });
  for (const task of tasks) {
    add('authority', 'task', task.task_id, task.purpose || '（未填写任务目的）', {
      status: task.status,
      updated_at: task.updated_at || task.created_at,
      href: taskHref(task.task_id, projectId),
      text: [
        `目的：${task.purpose || '未填'}`,
        `状态：${task.status}`,
        `完成条件：${(task.done_when || []).map((one) => one.text || one).join('；') || '未填'}`,
        `范围：${task.scope || '未填'}；不做：${task.non_scope || '未填'}`,
        `负责人：${task.assignee_name || who(task.assignee_id) || '未指派'}`,
        `验收证据：${(task.acceptance_evidence || []).map((one) => (typeof one === 'string' ? one : JSON.stringify(one))).join('；') || '无'}`,
        `创建人：${who(task.created_by) || '未记录'}；创建时间：${task.created_at}`,
      ].join('\n'),
    });
  }
  const taskIds = tasks.map((task) => task.task_id);
  const taskPurpose = new Map(tasks.map((task) => [task.task_id, task.purpose || task.task_id]));

  const claims = [];
  const submissions = [];
  if (taskIds.length > 0) {
    const marks = taskIds.map(() => '?').join(',');
    claims.push(...db.prepare(
      `SELECT * FROM claims WHERE task_id IN (${marks}) ORDER BY claimed_at DESC LIMIT 30`,
    ).all(...taskIds));
    submissions.push(...db.prepare(
      `SELECT * FROM submissions WHERE task_id IN (${marks}) ORDER BY submitted_at DESC LIMIT 30`,
    ).all(...taskIds));
  }
  for (const claim of claims) {
    add('coordination', 'claim', claim.claim_id,
      `认领：${who(claim.worker_id || claim.actor_id) || '未记录'} · ${clip(taskPurpose.get(claim.task_id), 40)}`, {
        status: claim.status,
        updated_at: claim.claimed_at,
        href: taskHref(claim.task_id, projectId),
        text: [
          `任务：${taskPurpose.get(claim.task_id) || claim.task_id}`,
          `认领人：${who(claim.worker_id || claim.actor_id) || '未记录'}；角色：${claim.role}`,
          `状态：${claim.status}；第 ${claim.attempt_no} 次；认领时间：${claim.claimed_at}`,
          claim.released_at ? `释放时间：${claim.released_at}${claim.released_reason ? `；原因：${claim.released_reason}` : ''}` : '',
        ].filter(Boolean).join('\n'),
      });
  }

  for (const submission of submissions) {
    add('evidence', 'submission', submission.submission_id,
      `提交：${submission.summary || '（无摘要）'}`, {
        status: 'submitted',
        updated_at: submission.submitted_at,
        href: taskHref(submission.task_id, projectId),
        text: [
          `对应任务：${taskPurpose.get(submission.task_id) || submission.task_id}`,
          `提交人：${who(submission.submitted_by) || '未记录'}；提交时间：${submission.submitted_at}`,
          `摘要：${submission.summary || '未填'}`,
          `自测：${submission.self_test || '未填'}`,
          `已知缺口：${parseArray(submission.known_gaps).join('；') || '无'}`,
          `commit：${parseArray(submission.commit_refs).join('、') || '无'}`,
          `改动文件：${parseArray(submission.changed_files).join('、') || '未填'}`,
          `检查结果：${clip(JSON.stringify(submission.check_results ?? []), 240)}`,
        ].join('\n'),
      });
  }
  const submissionIds = submissions.map((submission) => submission.submission_id);
  const submissionTask = new Map(
    submissions.map((submission) => [submission.submission_id, submission.task_id]),
  );

  if (submissionIds.length > 0) {
    const marks = submissionIds.map(() => '?').join(',');
    const reviews = db.prepare(
      `SELECT * FROM reviews WHERE submission_id IN (${marks}) ORDER BY reviewed_at DESC LIMIT 30`,
    ).all(...submissionIds);
    for (const review of reviews) {
      add('evidence', 'review', review.review_id,
        `评审：${review.conclusion === 'confirm' ? '确认通过' : review.conclusion === 'reject' ? '驳回' : review.conclusion}`, {
          status: review.conclusion,
          updated_at: review.reviewed_at,
          href: taskHref(submissionTask.get(review.submission_id) || 'unknown', projectId),
          text: [
            `提交：${review.submission_id}；结论：${review.conclusion}`,
            `评审人：${who(review.reviewer_id) || '未记录'}${review.self_review ? '（自审）' : ''}`,
            `理由：${review.reason || '未填'}`,
            `逐条结果：${parseArray(review.criterion_results).map((one) => `${one.criterion || one.name || '?'}：${one.result || '?'}${one.evidence ? `（${one.evidence}）` : ''}`).join('；') || '未填'}`,
            `评审时间：${review.reviewed_at}`,
          ].join('\n'),
        });
    }
  }

  const artifactIds = [];
  if (taskIds.length > 0 || submissionIds.length > 0) {
    const clauses = [];
    const params = [projectId];
    if (taskIds.length > 0) {
      clauses.push(`source_task_id IN (${taskIds.map(() => '?').join(',')})`);
      params.push(...taskIds);
    }
    if (submissionIds.length > 0) {
      clauses.push(`source_submission_id IN (${submissionIds.map(() => '?').join(',')})`);
      params.push(...submissionIds);
    }
    const artifacts = db.prepare(
      `SELECT * FROM artifacts WHERE project_id = ? AND (${clauses.join(' OR ')})
       ORDER BY created_at DESC LIMIT 20`,
    ).all(...params);
    for (const artifact of artifacts) {
      artifactIds.push(artifact.artifact_id);
      add('evidence', 'artifact', artifact.artifact_id, `${artifact.name} v${artifact.version}`, {
        status: artifact.status,
        updated_at: artifact.created_at,
        href: `/sap-cloud/project/design/contracts?project_id=${projectId}`,
        text: [
          `类型：${artifact.type}；版本：${artifact.version}；状态：${artifact.status}`,
          `内容摘要：${clip(String(artifact.content || '').replace(/\s+/g, ' '), 300)}`,
          `创建人：${who(artifact.created_by) || '未记录'}；创建时间：${artifact.created_at}`,
        ].join('\n'),
      });
    }
  }

  const allTaskIds = taskIds.length > 0 ? taskIds : [];
  const feedbackClauses = ['linked_requirement_id = ?'];
  const feedbackParams = [requirementId];
  if (allTaskIds.length > 0) {
    feedbackClauses.push(`linked_task_id IN (${allTaskIds.map(() => '?').join(',')})`);
    feedbackParams.push(...allTaskIds);
  }
  const linkedFeedback = db.prepare(
    `SELECT * FROM feedback_items WHERE project_id = ? AND (${feedbackClauses.join(' OR ')})
     ORDER BY created_at DESC LIMIT 10`,
  ).all(projectId, ...feedbackParams);
  for (const feedback of linkedFeedback) {
    add('experience', 'feedback', feedback.feedback_id, feedback.title, {
      status: feedback.status,
      updated_at: feedback.updated_at || feedback.created_at,
      href: `/sap-cloud/feedback?project_id=${projectId}`,
      text: `类型：${feedback.kind}；状态：${feedback.status}；内容：${feedback.body || ''}${feedback.resolution_note ? `；处理说明：${feedback.resolution_note}` : ''}`,
    });
  }

  // 需求/任务直接关联的主干条目
  const linkedItemIds = unique([
    ...(requirement.related_item_ids || []),
    ...tasks.flatMap((task) => task.serves_item_ids || []),
  ]).filter((id) => typeof id === 'string' && id);
  if (linkedItemIds.length > 0) {
    const rows = db.prepare(
      `SELECT * FROM trunk_items WHERE item_id IN (${linkedItemIds.map(() => '?').join(',')})
       AND status NOT IN ('retired', 'superseded') LIMIT 30`,
    ).all(...linkedItemIds);
    for (const row of rows) addTrunk(row);
  }

  // 按需求原文关键词补跨层线索：材料（L4）、经验（L6）、团队约定（L7）
  const tokens = memoryTokens(requirement.raw_text);
  addKeywordMemory(db, projectId, tokens, add, seen);
  for (const row of keywordTrunkRows(db, projectId, tokens, 'experience')) {
    addTrunk(row);
  }
  for (const row of keywordTrunkRows(db, projectId, tokens, 'domain')) {
    addTrunk(row);
  }
  const packRows = db.prepare("SELECT * FROM convention_packs WHERE scope = 'team' ORDER BY created_at DESC LIMIT 100").all();
  for (const { row } of scoreRows(packRows, tokens, (one) => `${one.name} ${one.description || ''} ${one.rules || ''}`, 3)) {
    add('shared', 'convention_pack', row.pack_id, row.name, {
      status: row.status,
      updated_at: row.created_at,
      href: '/sap-cloud/platform/consensus',
      text: `团队约定：${row.description || ''}｜${clip(String(row.rules || ''), 400)}`,
    });
  }
  const feedbackRows = db.prepare(
    'SELECT * FROM feedback_items WHERE project_id = ? ORDER BY created_at DESC LIMIT 200',
  ).all(projectId);
  for (const { row } of scoreRows(feedbackRows, tokens, (one) => `${one.title} ${one.body || ''}`, 4)) {
    add('experience', 'feedback', row.feedback_id, row.title, {
      status: row.status,
      updated_at: row.updated_at || row.created_at,
      href: `/sap-cloud/feedback?project_id=${projectId}`,
      text: `类型：${row.kind}；状态：${row.status}；内容：${row.body || ''}${row.resolution_note ? `；处理说明：${row.resolution_note}` : ''}`,
    });
  }

  // L8 证据层的事件流：对象状态的变化（谁确认、谁驳回）
  const eventObjectIds = unique([
    requirementId,
    ...decisions.map((row) => row.decision_id),
    ...assessments.map((row) => row.assessment_id),
    ...taskIds,
    ...submissionIds,
    ...artifactIds,
  ]);
  if (eventObjectIds.length > 0) {
    const events = db.prepare(
      `SELECT * FROM events WHERE project_id = ?
       AND object_id IN (${eventObjectIds.map(() => '?').join(',')})
       ORDER BY occurred_at DESC LIMIT 12`,
    ).all(projectId, ...eventObjectIds);
    for (const event of events) {
      add('evidence', 'event', event.event_id, `${event.event_type}${event.reason ? ` · ${clip(event.reason, 40)}` : ''}`, {
        status: '',
        updated_at: event.occurred_at,
        href: `/sap-cloud/project/overview/timeline?project_id=${projectId}`,
        text: `事件：${event.event_type}；对象：${event.object_type || '未知'}；操作者：${who(event.actor) || '未记录'}；原因：${event.reason || '未记录'}；时间：${event.occurred_at}`,
      });
    }
  }

  function addTrunk(row) {
    const isExperience = row.granularity === 'experience';
    const isDomain = ['business_rule', 'capability', 'data_contract'].includes(row.kind);
    const layer = isExperience ? 'experience' : isDomain ? 'domain' : 'authority';
    add(layer, 'trunk_item', row.item_id, row.statement, {
      typeLabel: isExperience ? '经验' : isDomain ? '领域知识' : '主干条目',
      status: row.status,
      updated_at: row.created_at,
      href: `/sap-cloud/project/goals-consensus/trunk?project_id=${projectId}`,
      text: [
        `陈述：${row.statement}`,
        `类别：${row.kind}；范围：${row.scope || 'project'}；主题：${row.topic || '—'}；粒度：${row.granularity || '—'}`,
        `理由：${row.rationale || '未填写'}`,
        `来源：${parseArray(row.source_refs).map((one) => (typeof one === 'string' ? one : JSON.stringify(one))).join('；') || '未记录'}`,
      ].join('\n'),
    });
  }

  // 单条需求最多给模型 120 条记忆，防止大项目把上下文的注意力冲垮
  return { requirement, items: items.slice(0, 120) };
}

function addKeywordMemory(db, projectId, tokens, add, seen) {
  if (tokens.length === 0) return;
  const materialRows = db.prepare(
    'SELECT * FROM materials WHERE project_id = ? ORDER BY created_at DESC LIMIT 300',
  ).all(projectId);
  for (const { row } of scoreRows(materialRows, tokens, (one) => `${one.title} ${one.content || ''} ${one.source_ref || ''}`, 4)) {
    add('domain', 'material', row.material_id, row.title, {
      status: '',
      updated_at: row.created_at,
      href: `/sap-cloud/project/design/materials?project_id=${projectId}`,
      text: `材料类型：${row.kind}；内容：${clip(row.content || '', 500)}${row.source_ref ? `；来源：${row.source_ref}` : ''}`,
    });
  }
  // L4 领域知识：行业标准、术语、业务规则、典型流程、硬约束。
  // 检索口径同读取：本项目 + 跨项目 team / industry 行业知识（dmem_ec91c2f9）。
  const knowledgeRows = db.prepare(
    `SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge
     WHERE (project_id = ? OR scope IN ('team', 'industry'))
       AND status NOT IN ('retired', 'superseded')
     ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
              created_at DESC LIMIT 300`,
  ).all(projectId);
  for (const { row } of scoreRows(knowledgeRows, tokens, (one) => `${one.topic || ''} ${one.statement} ${one.rationale || ''}`, 4)) {
    add('domain', 'domain_knowledge', row.knowledge_id, row.statement, {
      typeLabel: '领域知识',
      status: row.status,
      updated_at: row.updated_at,
      href: `/sap-cloud/project/memory/domain?project_id=${projectId}`,
      text: `陈述：${row.statement}\n类型：${row.kind}；范围：${row.scope}；主题：${row.topic}；依据：${row.rationale || '未填写'}`,
    });
  }
}

function keywordTrunkRows(db, projectId, tokens, kind) {
  if (tokens.length === 0) return [];
  const rows = kind === 'experience'
    ? db.prepare(
      `SELECT * FROM trunk_items WHERE project_id = ? AND granularity = 'experience'
       AND status NOT IN ('retired', 'superseded') ORDER BY created_at DESC LIMIT 200`,
    ).all(projectId)
    : db.prepare(
      `SELECT * FROM trunk_items WHERE project_id = ?
       AND kind IN ('business_rule', 'capability', 'data_contract')
       AND granularity IN ('topic', 'table', 'rule')
       AND status NOT IN ('retired', 'superseded') ORDER BY created_at DESC LIMIT 300`,
    ).all(projectId);
  return scoreRows(rows, tokens, (one) => `${one.statement} ${one.rationale || ''} ${one.topic || ''}`, 4)
    .map(({ row }) => row);
}

// ------------------------------------------------------------------ 引用校验

function asRefList(value, allowed, where) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badResponse(`${where} 的引用必须是数组`);
  const out = [];
  for (const raw of value) {
    if (typeof raw !== 'string') throw badResponse(`${where} 的引用必须是字符串`);
    const ref = raw.trim().replace(/^\[|\]$/g, '');
    if (!allowed.has(ref)) throw badResponse(`${where} 引用了未提供的记忆：${raw}`);
    if (!out.includes(ref)) out.push(ref);
  }
  return out;
}

function requireText(value, where, max = 600) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badResponse(`${where} 必须是非空字符串`);
  }
  return clip(value, max);
}

function normalizeBrief(data, items) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw badResponse('接手简报响应必须是 JSON 对象');
  }
  const allowed = new Set(items.map((item) => item.ref));
  const headline = requireText(data.headline, 'headline', 160);
  const completion = data.completion;
  if (!COMPLETION_VALUES.includes(completion)) {
    throw badResponse('接手简报的 completion 必须是 done / in_progress / not_started / unknown');
  }
  const answer = requireText(data.answer, 'answer', 1200);
  if (!data.requestor || typeof data.requestor !== 'object') {
    throw badResponse('接手简报缺少 requestor 对象');
  }
  const status = REQUESTOR_STATUSES.includes(data.requestor.status)
    ? data.requestor.status : 'uncertain';
  const name = requireText(data.requestor.name, 'requestor.name', 80);
  const evidenceRefs = asRefList(
    data.requestor.evidence_refs ?? data.requestor.evidenceRefs,
    allowed,
    'requestor',
  );
  if (status === 'found' && evidenceRefs.length === 0) {
    throw badResponse('requestor.status=found 时必须给出 evidence_refs');
  }
  if (!Array.isArray(data.points)) {
    throw badResponse('接手简报必须包含 points 数组');
  }
  const points = data.points.map((point, index) => {
    if (!point || typeof point !== 'object') throw badResponse(`points[${index}] 必须是对象`);
    const refs = asRefList(point.refs, allowed, `points[${index}]`);
    if (refs.length === 0) throw badResponse(`points[${index}] 至少引用一条给出的记忆`);
    return {
      kind: POINT_KINDS.includes(point.kind) ? point.kind : 'asked',
      text: requireText(point.text, `points[${index}].text`, 600),
      refs,
    };
  });
  if (data.unknowns !== undefined && !Array.isArray(data.unknowns)) {
    throw badResponse('unknowns 必须是数组');
  }
  const unknowns = (data.unknowns || []).map((one, index) => {
    if (!one || typeof one !== 'object') throw badResponse(`unknowns[${index}] 必须是对象`);
    return {
      question: requireText(one.question, `unknowns[${index}].question`, 240),
      why: clip(String(one.why ?? ''), 300),
      check: clip(String(one.check ?? ''), 300),
    };
  });
  const nextStepsRaw = data.next_steps ?? data.nextSteps ?? [];
  if (!Array.isArray(nextStepsRaw)) throw badResponse('next_steps 必须是数组');
  const nextSteps = nextStepsRaw.map((one, index) => {
    if (!one || typeof one !== 'object') throw badResponse(`next_steps[${index}] 必须是对象`);
    return {
      action: requireText(one.action, `next_steps[${index}].action`, 300),
      refs: asRefList(one.refs, allowed, `next_steps[${index}]`),
    };
  });
  return { headline, completion, answer, requestor: { name, status, evidence_refs: evidenceRefs }, points, unknowns, next_steps: nextSteps };
}

function usedRefs(brief) {
  const refs = new Set(brief.requestor?.evidence_refs || []);
  for (const point of brief.points || []) for (const ref of point.refs || []) refs.add(ref);
  for (const step of brief.next_steps || []) for (const ref of step.refs || []) refs.add(ref);
  return refs;
}

function publicSource(item) {
  return {
    ref: item.ref,
    layer: item.layer,
    layer_label: item.layer_label,
    type: item.type,
    type_label: item.type_label,
    id: item.id,
    title: item.title,
    status: item.status,
    updated_at: item.updated_at,
    href: item.href,
  };
}

function contextStats(items) {
  const counts = new Map();
  for (const item of items) counts.set(item.layer, (counts.get(item.layer) || 0) + 1);
  return {
    total: items.length,
    layers: [...counts.entries()].map(([id, count]) => ({ id, label: layerLabel(id), count })),
  };
}

// ------------------------------------------------------------------ 接手简报

/**
 * 生成一条需求的「接手简报」：谁提的、怎么决定、做到哪、谁做的、还缺什么。
 * @returns {Promise<{ suggestion: object, brief: object }>}
 */
export async function briefRequirement(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw notFound(`需求不存在：${requirementId}`);
  const { items } = gatherRequirementMemory(db, requirementId);
  const prompt = memoryBriefPrompt(requirement, items);

  let chat;
  try {
    chat = await chatWithRaw(prompt);
  } catch (error) {
    if (error && error.code === 'AI_BAD_RESPONSE' && typeof error.raw === 'string') {
      createAiSuggestion(db, {
        project_id: requirement.project_id,
        requirement_id: requirementId,
        kind: 'memory_brief',
        payload: { error: error.message },
        raw_response: error.raw,
        model: llmConfig().model,
      });
    }
    throw error;
  }

  let draft;
  try {
    draft = normalizeBrief(chat.data, items);
  } catch (error) {
    createAiSuggestion(db, {
      project_id: requirement.project_id,
      requirement_id: requirementId,
      kind: 'memory_brief',
      payload: { error: error.message },
      raw_response: chat.raw,
      model: llmConfig().model,
    });
    throw error;
  }

  const refs = usedRefs(draft);
  const brief = {
    ...draft,
    sources: items.filter((item) => refs.has(item.ref)).map(publicSource),
    context: contextStats(items),
    model: llmConfig().model,
  };
  const suggestion = createAiSuggestion(db, {
    project_id: requirement.project_id,
    requirement_id: requirementId,
    kind: 'memory_brief',
    payload: brief,
    raw_response: chat.raw,
    model: llmConfig().model,
  });
  return { suggestion, brief };
}

// ------------------------------------------------------------------ 按记忆找回需求

/** 按关键词找可能相关的需求（纯检索，不调用模型）；给候选及其任务完成情况。 */
export function findRequirementCandidates(db, projectId, query) {
  const tokens = memoryTokens(query);
  if (tokens.length === 0) return [];
  const rows = db.prepare(
    `SELECT requirement_id, raw_text, claimed_reason, source_ref, author, status, created_at
     FROM requirements WHERE project_id = ?
     ORDER BY created_at DESC LIMIT 500`,
  ).all(projectId);
  if (rows.length === 0) return [];
  const lowered = rows.map((row) => ({
    row,
    hay: `${row.raw_text || ''} ${row.claimed_reason || ''} ${row.source_ref || ''}`.toLowerCase(),
  }));
  // 在本项目需求里过于常见（到处都有）的词不参与打分，避免噪声
  const df = new Map(tokens.map((token) => [
    token,
    lowered.filter((one) => one.hay.includes(token)).length,
  ]));
  let useful = tokens.filter((token) => {
    const count = df.get(token) || 0;
    return count > 0 && count <= Math.max(3, Math.ceil(rows.length * 0.5));
  });
  if (useful.length === 0) useful = tokens;
  const queryLower = query.toLowerCase();
  const scored = lowered
    .map(({ row, hay }) => {
      let score = 0;
      const matched = [];
      for (const token of useful) {
        if (hay.includes(token)) {
          score += 1;
          matched.push(token);
        }
      }
      if (hay.includes(queryLower)) score += 3;
      return { row, score, matched };
    })
    .filter((one) => one.score > 0)
    .sort((a, b) => b.score - a.score
      || String(b.row.created_at).localeCompare(String(a.row.created_at)))
    .slice(0, 5);
  return scored.map(({ row, score, matched }) => {
    const statuses = db.prepare('SELECT status FROM tasks WHERE requirement_id = ?')
      .all(row.requirement_id)
      .map((one) => one.status)
      .filter((status) => status !== 'cancelled');
    return {
      requirement_id: row.requirement_id,
      title: clip(row.raw_text, 160),
      raw_text: row.raw_text,
      status: row.status,
      author: row.author || null,
      created_at: row.created_at,
      score,
      matched_terms: matched.slice(0, 8),
      task_done: statuses.filter((one) => one === 'accepted' || one === 'closed').length,
      task_total: statuses.length,
      href: requirementHref(row.requirement_id, projectId),
    };
  });
}

function narrowCandidate(candidate) {
  return {
    requirement_id: candidate.requirement_id,
    title: candidate.title,
    status: candidate.status,
    author: candidate.author,
    matched_terms: candidate.matched_terms,
    task_done: candidate.task_done,
    task_total: candidate.task_total,
    href: candidate.href,
  };
}

function normalizeFind(data, candidates, items) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw badResponse('找回结果必须是 JSON 对象');
  }
  const allowed = new Set(items.map((item) => item.ref));
  const answer = requireText(data.answer, 'answer', 1200);
  if (!Array.isArray(data.matches)) throw badResponse('找回结果必须包含 matches 数组');
  const validIds = new Set(candidates.map((one) => one.requirement_id));
  const byId = new Map(candidates.map((one) => [one.requirement_id, one]));
  const seen = new Set();
  const matches = data.matches.map((match, index) => {
    if (!match || typeof match !== 'object') throw badResponse(`matches[${index}] 必须是对象`);
    const requirementId = match.requirement_id ?? match.requirementId;
    if (!validIds.has(requirementId)) {
      throw badResponse(`matches[${index}] 必须引用候选需求之一`);
    }
    if (seen.has(requirementId)) throw badResponse(`matches[${index}] 重复引用同一个需求`);
    seen.add(requirementId);
    const relation = FIND_RELATIONS.includes(match.relation) ? match.relation : 'related';
    const confidence = CONFIDENCE_VALUES.includes(match.confidence) ? match.confidence : 'low';
    const reason = requireText(match.reason, `matches[${index}].reason`, 400);
    const evidenceRefs = asRefList(
      match.evidence_refs ?? match.evidenceRefs, allowed, `matches[${index}]`,
    );
    if (evidenceRefs.length === 0) {
      throw badResponse(`matches[${index}] 至少要引用一条给出的记忆`);
    }
    const candidate = byId.get(requirementId);
    return {
      requirement_id: requirementId,
      title: candidate.title,
      status: candidate.status,
      href: candidate.href,
      relation,
      confidence,
      reason,
      evidence_refs: evidenceRefs,
    };
  });
  const uncertainties = (data.uncertainties === undefined ? [] : data.uncertainties);
  if (!Array.isArray(uncertainties)) throw badResponse('uncertainties 必须是数组');
  return {
    answer,
    matches,
    uncertainties: uncertainties
      .filter((one) => typeof one === 'string' && one.trim() !== '')
      .map((one) => clip(one, 300)),
  };
}

/**
 * 用自然语言描述一件事，从记忆里找回可能已存在的需求（是否已做过、谁提的、还缺什么）。
 * 候选检索不依赖模型；模型未配置或没有候选时也能用（只给候选，不做 AI 判断）。
 */
export async function findRequirementsByMemory(db, input = {}) {
  const projectId = String(input.project_id ?? input.projectId ?? '').trim();
  const query = String(input.q ?? input.query ?? '').trim();
  if (query === '') {
    throw codedError('MEMORY_QUERY_REQUIRED', '请先用一句话描述要找回的需求', 400);
  }
  if (query.length > 2000) {
    throw codedError('MEMORY_QUERY_TOO_LONG', '描述太长，请控制在 2000 字以内', 400);
  }
  const project = db.prepare('SELECT project_id FROM projects WHERE project_id = ?').get(projectId);
  if (!projectId || !project) throw notFound(`项目不存在：${projectId}`);

  const candidates = findRequirementCandidates(db, projectId, query);
  if (candidates.length === 0) {
    return {
      query,
      ai_used: false,
      candidates: [],
      sources: [],
      result: null,
      message: '记忆里没有找到可能相关的需求。可以换个说法、更具体一点，或查看筛选后的需求列表。',
    };
  }

  // 候选需求的相关记忆 + 按原话关键词补充的跨层线索
  let items = [];
  const seen = new Set();
  const pushItems = (list) => {
    for (const item of list) {
      if (seen.has(item.ref)) continue;
      seen.add(item.ref);
      items.push(item);
    }
  };
  for (const candidate of candidates) {
    pushItems(gatherRequirementMemory(db, candidate.requirement_id).items);
  }
  const quickItems = [];
  const addQuick = (layer, type, id, title, opts = {}) => {
    const ref = `${layer}:${id}`;
    if (seen.has(ref)) return;
    seen.add(ref);
    quickItems.push(makeSource({ layer, type, id, title, ...opts }));
  };
  addKeywordMemory(db, projectId, memoryTokens(query), addQuick, seen);
  pushItems(quickItems);
  // 5 个候选需求各自带上下文后可能很多：整个找回只带前 80 条，优先排在前面的候选
  if (items.length > 80) items = items.slice(0, 80);

  const prompt = memoryFindPrompt({ query, candidates, items });
  const base = {
    query,
    candidates: candidates.map(narrowCandidate),
    sources: items.map(publicSource),
  };

  if (!aiConfigured()) {
    return {
      ...base,
      ai_used: false,
      result: null,
      message: 'Center 未配置模型：下面只列出按关键词找到的可能相关需求，尚未做 AI 判断。',
    };
  }

  let chat;
  try {
    chat = await chatWithRaw(prompt);
  } catch (error) {
    if (error && error.code === 'AI_BAD_RESPONSE' && typeof error.raw === 'string') {
      createAiSuggestion(db, {
        project_id: projectId,
        kind: 'memory_lookup',
        payload: { query, error: error.message },
        raw_response: error.raw,
        model: llmConfig().model,
      });
    }
    throw error;
  }
  let result;
  try {
    result = normalizeFind(chat.data, candidates, items);
  } catch (error) {
    createAiSuggestion(db, {
      project_id: projectId,
      kind: 'memory_lookup',
      payload: { query, error: error.message },
      raw_response: chat.raw,
      model: llmConfig().model,
    });
    throw error;
  }

  const refs = new Set(result.matches.flatMap((match) => match.evidence_refs));
  const suggestion = createAiSuggestion(db, {
    project_id: projectId,
    kind: 'memory_lookup',
    payload: {
      query,
      result,
      sources: items.filter((item) => refs.has(item.ref)).map(publicSource),
    },
    raw_response: chat.raw,
    model: llmConfig().model,
  });
  return {
    ...base,
    ai_used: true,
    result,
    suggestion_id: suggestion.suggestion_id,
  };
}

// ------------------------------------------------------------------ 自由对话（记忆问答）

/**
 * 为自由提问找相关记忆：先用需求候选带出它的关联链，再按问题关键词跨层检索
 * （任务 / 决定 / 主干 / 材料 / 反馈 / 约定 / 制品）。返回带引用的完整条目（含 text）。
 */
export function gatherQuestionMemory(db, projectId, question, options = {}) {
  const maxItems = options.max_items ?? 60;
  const tokens = memoryTokens(question);
  if (tokens.length === 0) return [];
  const items = [];
  const seen = new Set();

  const add = (layer, type, id, title, opts = {}) => {
    if (!id || items.length >= maxItems) return null;
    const ref = `${layer}:${id}`;
    if (seen.has(ref)) return null;
    seen.add(ref);
    const item = makeSource({
      layer, type, id, title, typeLabel: opts.typeLabel,
      status: opts.status, text: opts.text, updatedAt: opts.updated_at, href: opts.href,
    });
    items.push(item);
    return item;
  };
  const pushExisting = (item) => {
    if (!item || items.length >= maxItems || seen.has(item.ref)) return;
    seen.add(item.ref);
    items.push(item);
  };

  // 项目资源：数据源与代码仓库。这类信息不检索就会「换个人接手要重新问连哪个库」，
  // 所以每次都带上（不按关键词打分），放在最前面让模型先看到。
  for (const row of db.prepare(
    `SELECT * FROM project_data_sources WHERE project_id = ? AND enabled = 1
     ORDER BY created_at ASC LIMIT 20`,
  ).all(projectId)) {
    const kindLabel = { http: 'HTTP 接口', sqlite: 'SQLite', mysql: 'MySQL', sqlserver: 'SQL Server', dm: '达梦' }[row.kind] || row.kind;
    add('domain', 'data_source', row.source_id, `${row.name}（${kindLabel}）`, {
      typeLabel: '数据源',
      status: row.enabled ? 'enabled' : 'disabled',
      text: [row.description, row.kind === 'sqlite' ? row.base_url : null]
        .filter(Boolean).join(' · '),
      updatedAt: row.updated_at,
      href: `/sap-cloud/project/design/data-sources?project_id=${projectId}`,
    });
  }
  for (const row of db.prepare(
    `SELECT * FROM project_repositories WHERE project_id = ? AND status <> 'archived'
     ORDER BY created_at ASC LIMIT 20`,
  ).all(projectId)) {
    add('evidence', 'repository', row.repository_id, row.name, {
      typeLabel: '代码仓库',
      status: row.status,
      text: row.url,
      updatedAt: row.created_at,
      href: `/sap-cloud/project/design/repositories?project_id=${projectId}`,
    });
  }

  // 命中的需求带出它的完整关联链（任务 / 评审 / 认领 / 决定 / 材料…）
  for (const candidate of findRequirementCandidates(db, projectId, question).slice(0, 2)) {
    for (const item of gatherRequirementMemory(db, candidate.requirement_id).items) {
      pushExisting(item);
      if (items.length >= maxItems) break;
    }
    if (items.length >= maxItems) return items.slice(0, maxItems);
  }

  const taskRows = db.prepare(
    `SELECT * FROM tasks WHERE project_id = ? AND status <> 'cancelled'
     ORDER BY created_at DESC LIMIT 300`,
  ).all(projectId);
  for (const { row } of scoreRows(taskRows, tokens, (one) => `${one.purpose || ''} ${one.done_when || ''} ${one.scope || ''}`, 5)) {
    add('authority', 'task', row.task_id, row.purpose || '（未填写任务目的）', {
      status: row.status,
      updated_at: row.updated_at || row.created_at,
      href: taskHref(row.task_id, projectId),
      text: [
        `目的：${row.purpose || '未填'}`,
        `状态：${row.status}`,
        `完成条件：${parseArray(row.done_when).map((one) => one.text || one).join('；') || '未填'}`,
        `范围：${row.scope || '未填'}`,
      ].join('\n'),
    });
  }

  const decisionRows = db.prepare(
    `SELECT d.*, r.project_id AS project_id, r.raw_text AS requirement_text
     FROM decisions d JOIN requirements r ON r.requirement_id = d.requirement_id
     WHERE r.project_id = ? ORDER BY d.created_at DESC LIMIT 200`,
  ).all(projectId);
  for (const { row } of scoreRows(decisionRows, tokens, (one) => `${one.conclusion || ''} ${one.reason || ''} ${one.requirement_text || ''}`, 4)) {
    add('authority', 'decision', row.decision_id, `需求决定：${row.conclusion}`, {
      status: row.conclusion,
      updated_at: row.created_at,
      href: requirementHref(row.requirement_id, projectId),
      text: `对应需求：${clip(row.requirement_text, 120)}\n结论：${row.conclusion}\n最终等级：${row.final_level || '未定'}\n确认人：${row.confirmed_by || '未记录'}\n理由：${row.reason || '未填'}`,
    });
  }

  const trunkRows = db.prepare(
    `SELECT * FROM trunk_items WHERE project_id = ?
     AND granularity NOT IN ('topic', 'table', 'rule', 'experience')
     AND status NOT IN ('retired', 'superseded') ORDER BY created_at DESC LIMIT 300`,
  ).all(projectId);
  for (const { row } of scoreRows(trunkRows, tokens, (one) => `${one.statement || ''} ${one.rationale || ''} ${one.topic || ''}`, 5)) {
    add('authority', 'trunk_item', row.item_id, row.statement, {
      typeLabel: '主干条目',
      status: row.status,
      updated_at: row.created_at,
      href: `/sap-cloud/project/goals-consensus/trunk?project_id=${projectId}`,
      text: `陈述：${row.statement}\n类别：${row.kind}；理由：${row.rationale || '未填写'}`,
    });
  }
  for (const row of keywordTrunkRows(db, projectId, tokens, 'domain')) {
    add('domain', 'trunk_item', row.item_id, row.statement, {
      typeLabel: '领域知识',
      status: row.status,
      updated_at: row.created_at,
      href: `/sap-cloud/project/goals-consensus/trunk?project_id=${projectId}`,
      text: `陈述：${row.statement}\n类别：${row.kind}；主题：${row.topic || '—'}；理由：${row.rationale || '未填写'}`,
    });
  }
  for (const row of keywordTrunkRows(db, projectId, tokens, 'experience')) {
    add('experience', 'trunk_item', row.item_id, row.statement, {
      typeLabel: '经验',
      status: row.status,
      updated_at: row.created_at,
      href: `/sap-cloud/project/goals-consensus/trunk?project_id=${projectId}`,
      text: `经验：${row.statement}\n理由：${row.rationale || '未填写'}`,
    });
  }

  addKeywordMemory(db, projectId, tokens, add, seen);

  const feedbackRows = db.prepare(
    'SELECT * FROM feedback_items WHERE project_id = ? ORDER BY created_at DESC LIMIT 200',
  ).all(projectId);
  for (const { row } of scoreRows(feedbackRows, tokens, (one) => `${one.title} ${one.body || ''}`, 4)) {
    add('experience', 'feedback', row.feedback_id, row.title, {
      status: row.status,
      updated_at: row.updated_at || row.created_at,
      href: `/sap-cloud/feedback?project_id=${projectId}`,
      text: `类型：${row.kind}；状态：${row.status}；内容：${row.body || ''}`,
    });
  }

  const packRows = db.prepare(
    'SELECT * FROM convention_packs WHERE project_id = ? OR scope = ? ORDER BY created_at DESC LIMIT 200',
  ).all(projectId, 'team');
  for (const { row } of scoreRows(packRows, tokens, (one) => `${one.name} ${one.description || ''} ${one.rules || ''}`, 3)) {
    const isTeam = row.scope === 'team';
    add(isTeam ? 'shared' : 'authority', 'convention_pack', row.pack_id, row.name, {
      status: row.status,
      updated_at: row.created_at,
      href: isTeam ? '/sap-cloud/platform/consensus' : `/sap-cloud/project/design/contracts?project_id=${projectId}`,
      text: `约定：${row.description || ''}｜${clip(String(row.rules || ''), 400)}`,
    });
  }

  const artifactRows = db.prepare(
    `SELECT artifact_id, project_id, type, name, version, status, content, created_by, created_at
     FROM artifacts WHERE project_id = ? ORDER BY created_at DESC LIMIT 200`,
  ).all(projectId);
  for (const { row } of scoreRows(artifactRows, tokens, (one) => `${one.name} ${one.type} ${one.content || ''}`, 4)) {
    add('evidence', 'artifact', row.artifact_id, `${row.name} v${row.version}`, {
      status: row.status,
      updated_at: row.created_at,
      href: `/sap-cloud/project/design/contracts?project_id=${projectId}`,
      text: `类型：${row.type}；版本：${row.version}；状态：${row.status}；内容摘要：${clip(String(row.content || '').replace(/\s+/g, ' '), 300)}`,
    });
  }

  return items.slice(0, maxItems);
}

function readChatMessages(input) {
  let raw = Array.isArray(input.messages) ? input.messages : null;
  if (!raw && typeof input.q === 'string') raw = [{ role: 'user', content: input.q }];
  if (!raw) {
    throw codedError('MEMORY_CHAT_MESSAGE_REQUIRED', '请先输入要问 AI 的问题', 400);
  }
  const messages = [];
  for (const message of raw.slice(-12)) {
    if (!message || typeof message !== 'object') continue;
    const role = message.role === 'assistant' ? 'assistant' : message.role === 'user' ? 'user' : '';
    if (!role) continue;
    const content = String(message.content ?? '').trim();
    if (content === '') continue;
    messages.push({ role, content: content.slice(0, 4000) });
  }
  return messages;
}

/**
 * 把模型在工具结果里看到的真实对象 ID 转成可点开的来源（仅限当前项目）。
 * 工具调用通常不在最初检索的材料里，所以「引用合法」不能只看初始集合，必须回 Center 核实。
 */
export function resolveCitationSource(db, ref, projectId) {
  if (typeof ref !== 'string') return null;
  const colon = ref.indexOf(':');
  if (colon <= 0) return null;
  const id = ref.slice(colon + 1);
  if (!/^[A-Za-z0-9_-]{3,90}$/.test(id)) return null;

  const make = (layerId, type, typeLabel, entityId, title, status, updatedAt, href) => {
    // 层的归属由对象实际类型决定；模型猜错层时按真实层纠正（id 仍然必须是本项目的真实对象）
    return publicSource(makeSource({
      layer: layerId,
      type,
      typeLabel,
      id: entityId,
      title,
      status,
      updatedAt,
      href,
    }));
  };

  if (id.startsWith('req_')) {
    const row = db.prepare('SELECT * FROM requirements WHERE requirement_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('authority', 'requirement', '需求', id, row.raw_text, row.status, row.created_at,
      requirementHref(id, projectId));
  }
  // 数据源也是真实对象（模型查过它就会想引用），归到领域层
  if (id.startsWith('dsrc_')) {
    const row = db.prepare(
      'SELECT * FROM project_data_sources WHERE source_id = ? AND project_id = ?',
    ).get(id, projectId);
    if (!row) return null;
    return make('domain', 'data_source', '数据源', id,
      row.description || row.name, row.enabled ? 'enabled' : 'disabled', row.updated_at,
      projectHref('design/data-sources', projectId));
  }
  if (id.startsWith('task_')) {
    const row = db.prepare('SELECT * FROM tasks WHERE task_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('authority', 'task', '任务', id, row.purpose || '（未填写任务目的）', row.status,
      row.updated_at || row.created_at, taskHref(id, projectId));
  }
  if (id.startsWith('sub_')) {
    const row = db.prepare(
      `SELECT s.*, t.project_id AS project_id FROM submissions s
       JOIN tasks t ON t.task_id = s.task_id WHERE s.submission_id = ? AND t.project_id = ?`,
    ).get(id, projectId);
    if (!row) return null;
    return make('evidence', 'submission', '提交', id, `提交：${row.summary || '（无摘要）'}`,
      'submitted', row.submitted_at, taskHref(row.task_id, projectId));
  }
  if (id.startsWith('rev_')) {
    const row = db.prepare(
      `SELECT r.*, s.task_id AS task_id, t.project_id AS project_id FROM reviews r
       JOIN submissions s ON s.submission_id = r.submission_id
       JOIN tasks t ON t.task_id = s.task_id WHERE r.review_id = ? AND t.project_id = ?`,
    ).get(id, projectId);
    if (!row) return null;
    return make('evidence', 'review', '评审', id, `评审：${row.conclusion}`, row.conclusion,
      row.reviewed_at, taskHref(row.task_id, projectId));
  }
  if (id.startsWith('dec_')) {
    const row = db.prepare(
      `SELECT d.*, r.project_id AS project_id FROM decisions d
       JOIN requirements r ON r.requirement_id = d.requirement_id
       WHERE d.decision_id = ? AND r.project_id = ?`,
    ).get(id, projectId);
    if (!row) return null;
    return make('authority', 'decision', '决定', id, `需求决定：${row.conclusion}`, row.conclusion,
      row.created_at, requirementHref(row.requirement_id, projectId));
  }
  if (id.startsWith('asm_')) {
    const row = db.prepare(
      `SELECT a.*, r.project_id AS project_id FROM assessments a
       JOIN requirements r ON r.requirement_id = a.requirement_id
       WHERE a.assessment_id = ? AND r.project_id = ?`,
    ).get(id, projectId);
    if (!row) return null;
    return make('authority', 'assessment', '评估', id, `需求评估：${row.assessed_level || '未定级'}`,
      row.assessed_level, row.created_at, requirementHref(row.requirement_id, projectId));
  }
  if (id.startsWith('clm_')) {
    const row = db.prepare(
      `SELECT c.*, t.project_id AS project_id FROM claims c
       JOIN tasks t ON t.task_id = c.task_id WHERE c.claim_id = ? AND t.project_id = ?`,
    ).get(id, projectId);
    if (!row) return null;
    return make('coordination', 'claim', '认领', id,
      `认领：${row.worker_id || row.actor_id || '未记录'}`, row.status, row.claimed_at,
      taskHref(row.task_id, projectId));
  }
  if (id.startsWith('item_')) {
    const row = db.prepare('SELECT * FROM trunk_items WHERE item_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    const layerId = row.granularity === 'experience'
      ? 'experience'
      : ['business_rule', 'capability', 'data_contract'].includes(row.kind) ? 'domain' : 'authority';
    const typeLabel = layerId === 'experience' ? '经验' : layerId === 'domain' ? '领域知识' : '主干条目';
    return make(layerId, 'trunk_item', typeLabel, id, row.statement, row.status, row.created_at,
      `/sap-cloud/project/goals-consensus/trunk?project_id=${projectId}`);
  }
  if (id.startsWith('mat_')) {
    const row = db.prepare('SELECT * FROM materials WHERE material_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('domain', 'material', '材料', id, row.title, '', row.created_at,
      `/sap-cloud/project/design/materials?project_id=${projectId}`);
  }
  if (id.startsWith('fb_')) {
    const row = db.prepare('SELECT * FROM feedback_items WHERE feedback_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('experience', 'feedback', '反馈', id, row.title, row.status,
      row.updated_at || row.created_at, `/sap-cloud/feedback?project_id=${projectId}`);
  }
  if (id.startsWith('art_')) {
    const row = db.prepare('SELECT * FROM artifacts WHERE artifact_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('evidence', 'artifact', '制品', id, `${row.name} v${row.version}`, row.status,
      row.created_at, `/sap-cloud/project/design/contracts?project_id=${projectId}`);
  }
  if (id.startsWith('pack_')) {
    const row = db.prepare('SELECT * FROM convention_packs WHERE pack_id = ?').get(id);
    if (!row) return null;
    const isTeam = row.scope === 'team';
    if (!isTeam && row.project_id !== projectId) return null;
    return make(isTeam ? 'shared' : 'authority', 'convention_pack', '约定包', id, row.name, row.status,
      row.created_at, isTeam
        ? '/sap-cloud/platform/consensus'
        : `/sap-cloud/project/design/contracts?project_id=${projectId}`);
  }
  if (id.startsWith('evt_')) {
    const row = db.prepare('SELECT * FROM events WHERE event_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('evidence', 'event', '事件', id, row.event_type, '', row.occurred_at,
      `/sap-cloud/project/overview/timeline?project_id=${projectId}`);
  }
  if (id.startsWith('repo_')) {
    const row = db.prepare('SELECT * FROM project_repositories WHERE repository_id = ? AND project_id = ?').get(id, projectId);
    if (!row) return null;
    return make('evidence', 'repository', '代码仓库', id, row.name, row.status, row.created_at,
      `/sap-cloud/project/goals-consensus/repositories?project_id=${projectId}`);
  }
  return null;
}

function normalizeChat(db, data, items, projectId) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw badResponse('AI 回复必须是 JSON 对象');
  }
  const answer = requireText(data.answer, 'answer', 4000);
  const rawRefs = data.used_refs ?? data.usedRefs ?? data.refs ?? [];
  if (!Array.isArray(rawRefs)) throw badResponse('used_refs 必须是数组');

  const sources = new Map(items.map((item) => [item.ref, publicSource(item)]));
  const usedRefs = [];
  for (const raw of rawRefs) {
    if (typeof raw !== 'string') throw badResponse('used_refs 里的引用必须是字符串');
    const ref = raw.trim().replace(/^\[|\]$/g, '');
    if (usedRefs.includes(ref)) continue;
    if (sources.has(ref)) {
      usedRefs.push(ref);
      continue;
    }
    const resolved = resolveCitationSource(db, ref, projectId);
    if (!resolved) {
      throw badResponse(`used_refs 引用了未提供的记忆（无法核实）：${raw}`);
    }
    // 模型可能猜错层：以对象真实所属的层为准（resolved.ref 已按真实层生成）
    if (!usedRefs.includes(resolved.ref)) {
      sources.set(resolved.ref, resolved);
      usedRefs.push(resolved.ref);
    }
  }
  return { answer, used_refs: usedRefs, sources: usedRefs.map((ref) => sources.get(ref)) };
}

/**
 * 多轮记忆问答（带头脑之外的「手脚」）：模型可按需要多次调用 MCP 只读工具与 git 只读工具，
 * 再综合工具结果回答。messages 为 [{role:'user'|'assistant', content}]，由前端保存，
 * 后端只取最近 12 条；最后一条必须是 user。
 *
 * options：{ token, actorId, centerUrl, toolRuntime }；toolRuntime 供测试注入假执行器。
 */
/**
 * 把「用户当前在看哪条记录」写成一段显式提示。
 *
 * 没有这段时，模型只能从项目记忆里检索，实测会挑「最新一条需求」当成
 * 用户正在看的那条，答错对象还特别笃定（有证据、有编号、有建议）。
 */
function pageContextNote(pageContext) {
  if (!pageContext || typeof pageContext !== 'object') return '';
  const parts = [];
  if (pageContext.project_id) parts.push(`项目 ${pageContext.project_id}`);
  if (pageContext.requirement_id) parts.push(`需求 ${pageContext.requirement_id}`);
  if (pageContext.task_id) parts.push(`任务 ${pageContext.task_id}`);
  if (pageContext.page) parts.push(`所在页面 ${pageContext.page}`);
  if (parts.length === 0) return '';

  const focus = pageContext.requirement_id || pageContext.task_id;
  const lines = [`【用户当前在看】${parts.join(' · ')}`];
  if (focus) {
    lines.push('用户说的「这条」「这个」指的就是上面这条记录。回答前先确认自己查到的对象与它一致；');
    lines.push('如果对不上，明确说「我查到的是 xxx，和你正在看的不是一条」，不要拿另一条顶上去。');
  } else {
    lines.push('用户没有打开某条具体记录。要引用具体对象时先说明是哪一条，不要默认取最新的一条。');
  }
  return lines.join('\n');
}

export async function chatWithMemory(db, input = {}, options = {}) {
  const projectId = String(input.project_id ?? input.projectId ?? '').trim();
  // 平台侧：没有项目也要能答（但只能答平台层面的事，不能编项目事实）
  const scope = projectId ? 'project' : 'platform';
  const project = projectId
    ? db.prepare('SELECT project_id, name, purpose, scope_summary FROM projects WHERE project_id = ?').get(projectId)
    : null;
  if (projectId && !project) throw notFound(`项目不存在：${projectId}`);
const dataEndpoints = projectId ? describeDataEndpoints(db, projectId) : [];
const repositories = projectId
  ? db.prepare(
    `SELECT name, url, status FROM project_repositories
     WHERE project_id = ? AND status <> 'archived' ORDER BY created_at ASC LIMIT 20`,
  ).all(projectId)
  : [];
  // 建议留档需要一个项目；平台侧用 sentinel，避免把「平台对话」挂到某个项目上
  const suggestionProjectId = projectId || 'platform';

  const messages = readChatMessages(input);
  if (messages.length === 0 || messages.at(-1).role !== 'user') {
    throw codedError('MEMORY_CHAT_MESSAGE_REQUIRED', '最后一条消息必须是用户的问题', 400);
  }
  const question = messages.at(-1).content;
  const history = messages.slice(0, -1).slice(-8);
  // 追问（「那谁负责？」）常省略主语：检索时把最近几轮也带上
  const retrievalText = messages.slice(-4).map((message) => message.content).join('\n').slice(-1600);
  const items = projectId ? gatherQuestionMemory(db, projectId, retrievalText) : [];
  const memoryContext = contextStats(items);
  const context = {
    scope,
    project: project
      ? { project_id: project.project_id, name: project.name, purpose: project.purpose || '', scope_summary: project.scope_summary || '' }
      : null,
    data_endpoints: dataEndpoints.map((one) => ({ name: one.name, summary: one.summary })),
    memory: memoryContext,
  };
  // 附件（docx / txt / md …）先提取文本，作为本轮材料交给模型
  const allFiles = Array.isArray(input.files) ? input.files : [];
  const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;
  const imageFiles = allFiles.filter((file) => IMAGE_RE.test(String(file?.name || '')));
  const textFiles = allFiles.filter((file) => !IMAGE_RE.test(String(file?.name || '')));
  const files = extractFiles(textFiles);
  const fileText = files.map((file) => [
    `【附件：${file.name}】`,
    file.truncated ? `（原文 ${file.chars} 字，已截断到 ${MAX_FILE_CHARS_TEXT} 字）` : '',
    file.text,
  ].filter(Boolean).join('\n')).join('\n\n');

  const runtime = options.toolRuntime || (scope === 'platform'
    ? await createPlatformToolRuntime({
      token: options.token,
      actorId: options.actorId,
      centerUrl: options.centerUrl,
    })
    : await createToolRuntime({
      db,
      projectId,
      token: options.token,
      actorId: options.actorId,
      centerUrl: options.centerUrl,
      model: llmConfig().model,
    }));
  const model = llmConfig().model;
  const toolNotes = runtime.notes || [];

  try {
    // 行为习惯：按当前阶段挑一条，把思考约束拼在 system 之后。
    // 这是上下文注入，不是改 system prompt —— 用户能看见它被注入了什么。
    let behaviorBlock = '';
    let behaviorName = null;
    try {
      const resolved = resolveBehaviorFor(db, {
        scope,
        projectId,
        phase: input.phase || 'all',
        explicitId: String(input.behavior_id ?? ''),
      });
      if (resolved.behavior) {
        behaviorBlock = behaviorContextBlock(resolved.constraints);
        behaviorName = resolved.behavior.name;
      }
    } catch {
      // 行为习惯读不到不影响主流程
    }

    // 页面功能：让用户在哪个页面问，AI 就知道那个页面能干什么，
    // 以及系统里还有哪些页面可以去。
    let pageBlock = '';
    try {
      const ctx = input.page_context || {};
      const current = describeCurrentPage(db, {
        path: String(ctx.path ?? ''),
        routeName: String(ctx.page ?? ''),
        routes: options.routes ?? [],
      });
      const pages = listAllPages(db, options.routes ?? []);
      pageBlock = pageContextBlock({ current, pages });
    } catch {
      // 页面清单读不到不影响主流程
    }

    // 成员画像：系统每天 04:00 从他自己的对话里学到的偏好与思维习惯。
    // 平台侧与项目侧都生效（按 actor 取，与 scope 无关）；没有画像就不加这个块。
    let profileBlock = '';
    try {
      const actorId = String(options.actorId ?? '').trim();
      profileBlock = actorId ? memberProfileContextBlock(getLatestMemberProfile(db, actorId)) : '';
    } catch {
      // 画像读不到不影响主流程
    }

    const chatMessages = [
      {
        role: 'system',
        content: memoryAgentSystemPrompt({ scope, project, dataEndpoints, repositories }),
      },
      ...(behaviorBlock ? [{ role: 'system', content: behaviorBlock }] : []),
      ...(profileBlock ? [{ role: 'system', content: profileBlock }] : []),
      ...(pageBlock ? [{ role: 'system', content: pageBlock }] : []),
      ...history.map((message) => ({ role: message.role, content: message.content })),
      {
        role: 'user',
        content: [
          scope === 'platform'
            ? `【本次问题】\n${question}\n\n（当前是平台侧，没有选中具体项目。你是全能助手：装软件、跑命令、查环境、读写文件直接用执行类工具做；行业通用知识（领域知识 L4 的标准/术语/规则/流程）用 sap_search_domain_knowledge 查（project_id 传 prj_platform），查到就直接回答并引用。只有用户问的是某个具体项目的数据/需求/任务/代码时，才说明需要先选中项目；其它问题直接答，不要附带项目边界声明。）`
            : memoryAgentUserContent(question, items),
          pageContextNote(input.page_context),
        ].filter(Boolean).join('\n\n'),
      },
      ...(fileText ? [{ role: 'user', content: `${fileText}\n\n（以上是用户给的附件内容。请结合附件与工具结果回答；要提需求或写手册时用对应草稿工具。）` }] : []),
      ...(imageFiles.length ? [{
        role: 'user',
        content: [
          { type: 'text', text: '（用户附上了图片，请结合图片内容回答。）' },
          ...imageFiles
            .filter((file) => typeof file?.content_base64 === 'string' && file.content_base64)
            .map((file) => {
              const ext = (String(file.name).split('.').pop() || '').toLowerCase();
              const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
                : ext === 'png' ? 'image/png' : `image/${ext}`;
              return { type: 'image_url', image_url: { url: `data:${mime};base64,${file.content_base64}` } };
            }),
        ],
      }] : []),
    ];
    const loop = await runToolLoop({
      messages: chatMessages,
      tools: runtime.definitions || [],
      executeTool: (name, args) => runtime.execute(name, args),
      onStep: options.onStep,
      isCancelled: options.isCancelled,
      // 工具失败且未恢复时把结构化反思沉淀到 ai_suggestions（kind=tool_reflection），供汇总成改进项
      db,
      projectId: suggestionProjectId,
      model,
      reflectionContext: { scope },
    });
    if (loop.cancelled) {
      return {
        answer: '',
        answer_full: '',
        cancelled: true,
        used_refs: [],
        sources: [],
        context,
        tool_steps: loop.steps,
        tool_notes: toolNotes,
      };
    }
    const content = loop.content;
    if (!content) throw badResponse('AI 没有返回回答内容');

    const parsed = extractJson(content);
    let draft;
    // 完整回答（不截断）：answer 只用于前端与 ai_suggestions，库里的对话记录要全文
    let answerFull = '';
    if (scope === 'platform') {
      // 平台侧不校验项目引用（本来就没有项目），但也不给编造的引用
      answerFull = typeof parsed?.answer === 'string' && parsed.answer.trim() !== ''
        ? parsed.answer.trim()
        : content;
      draft = {
        answer: answerFull.slice(0, 4000),
        used_refs: [],
        sources: [],
      };
    } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      && typeof parsed.answer === 'string' && parsed.answer.trim() !== '') {
      try {
        draft = normalizeChat(db, parsed, items, projectId);
        // normalizeChat 会把 answer 裁到 4000（给前端用），全文从模型原文取
        answerFull = parsed.answer.trim();
      } catch (error) {
        createAiSuggestion(db, {
          project_id: suggestionProjectId,
          kind: 'memory_chat',
          payload: { question, error: error.message, tool_steps: loop.steps },
          raw_response: content,
          model,
        });
        throw error;
      }
    } else {
      // 模型没有按 JSON 回复：保留纯文本答案，但不给无法核实的引用
      answerFull = content;
      draft = { answer: content.slice(0, 4000), used_refs: [], sources: [] };
    }

    const suggestion = createAiSuggestion(db, {
      project_id: suggestionProjectId,
      kind: 'memory_chat',
      payload: {
        question,
        answer: draft.answer,
        used_refs: draft.used_refs,
        context,
        sources: draft.sources,
        tool_steps: loop.steps,
        tool_notes: toolNotes,
      },
      raw_response: content,
      model,
    });
    return {
      answer: draft.answer,
      // 未截断全文：库里的对话记录与 ai_suggestions 之外的用途用它，前端仍看 answer
      answer_full: answerFull,
      used_refs: draft.used_refs,
      sources: draft.sources,
      context,
      tool_steps: loop.steps,
      tool_notes: toolNotes,
      suggestion_id: suggestion.suggestion_id,
      model,
      behavior: behaviorName,
    };
  } finally {
    try {
      runtime.close?.();
    } catch {
      // 忽略关闭失败
    }
  }
}

export { COMPLETION_VALUES, POINT_KINDS, REQUESTOR_STATUSES, FIND_RELATIONS };
