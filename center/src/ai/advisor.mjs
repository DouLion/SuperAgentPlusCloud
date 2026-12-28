// Center AI 建议（T8）：评估建议、任务拆解草稿、影响候选。
// 三个函数都是只读业务数据 + 写 ai_suggestions，不改变需求/任务/影响项等业务状态。

import {
  ASSESSMENT_LEVELS,
  CONFIDENCE_LEVELS,
  IMPACT_TARGET_TYPES,
  PROPOSED_ACTIONS,
  REQUIREMENT_KINDS,
  TASK_CONCERNS,
} from '../db/enums.mjs';
import { codedError, notFound } from '../db/json.mjs';
import { getRequirement } from '../db/requirements.mjs';
import { getTrunkChange } from '../db/changes.mjs';
import { getTrunkItem, listTrunkItems } from '../db/trunk.mjs';
import { listTasks } from '../db/tasks.mjs';
import { normalizeDoneWhen } from '../db/checklist.mjs';
import { listSubmissions } from '../db/submissions.mjs';
import { createAiSuggestion } from '../db/ai.mjs';
import { llmConfig } from '../config.mjs';
import { chatWithRaw } from './provider.mjs';
import {
  assessmentPrompt,
  impactPrompt,
  taskPlanPrompt,
} from './prompts.mjs';

/** 在途任务状态：open/claimed/submitted/rework。 */
const IN_FLIGHT_TASK_STATUSES = ['open', 'claimed', 'submitted', 'rework'];

/** 构造 AI_BAD_RESPONSE（502）。 */
function badResponse(message) {
  return codedError('AI_BAD_RESPONSE', message, 502);
}

/**
 * 调用模型；解析失败（AI_BAD_RESPONSE）时把原始响应留档到 ai_suggestions，
 * 便于人工核对，然后继续抛错。只写建议记录，不改变业务状态。
 */
async function chatForSuggestion(prompt, archiveFailure) {
  try {
    return await chatWithRaw(prompt);
  } catch (error) {
    if (error && error.code === 'AI_BAD_RESPONSE' && typeof error.raw === 'string') {
      archiveFailure(error.raw, error.message);
    }
    throw error;
  }
}

/** 过滤出非空字符串数组。 */
function stringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === 'string' && item.trim() !== '').map((item) => item.trim());
}

/** 校验并规范化评估建议：固定格式，缺字段直接拒绝，不做猜测补全。 */
function normalizeAssessment(data, activeItemIds) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw badResponse('评估建议响应必须是 JSON 对象');
  }

  const missing = [];
  const assessedLevel = data.assessed_level ?? data.assessedLevel;
  if (!ASSESSMENT_LEVELS.includes(assessedLevel)) {
    throw badResponse('评估建议缺少合法的 assessed_level（L0..L4 或 undecided）');
  }

  let proposedAction = data.proposed_action ?? data.proposedAction;
  if (proposedAction === undefined || proposedAction === null || proposedAction === '') {
    proposedAction = 'ask';
  }
  if (!PROPOSED_ACTIONS.includes(proposedAction)) {
    throw badResponse(`评估建议的 proposed_action 非法：${proposedAction}`);
  }

  // P13：评估字段可选。类型不明不阻断，只提示。
  const kindConfirmed = data.kind_confirmed ?? data.kindConfirmed;
  if (kindConfirmed !== undefined && kindConfirmed !== null && kindConfirmed !== ''
    && !REQUIREMENT_KINDS.includes(kindConfirmed)) {
    missing.push('kind_confirmed');
  }

  const optionsRaw = data.options;
  if (optionsRaw !== undefined && !Array.isArray(optionsRaw)) missing.push('options');
  const risksRaw = data.risks;
  if (risksRaw !== undefined && !Array.isArray(risksRaw)) missing.push('risks');
  const confidence = data.confidence;
  if (confidence !== undefined && confidence !== null && confidence !== ''
    && !CONFIDENCE_LEVELS.includes(confidence)) {
    missing.push('confidence');
  }

  if (missing.length > 0) {
    throw badResponse(`评估建议缺少或非法字段：${missing.join('、')}`);
  }

  const options = optionsRaw.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw badResponse(`评估建议第 ${index + 1} 个方案必须是对象`);
    }
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const tradeoff = typeof item.tradeoff === 'string' ? item.tradeoff.trim() : '';
    if (!name || !tradeoff) {
      throw badResponse(`评估建议第 ${index + 1} 个方案缺少 name 或 tradeoff`);
    }
    return { name, tradeoff, recommended: item.recommended === true };
  });
  if (!options.some((option) => option.name === '不做')) {
    throw badResponse('评估建议的方案必须包含 name 为「不做」的选项');
  }

  const impactModulesRaw = data.impact_modules ?? data.impactModules;
  const impactModules = Array.isArray(impactModulesRaw)
    ? impactModulesRaw
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        type: ['module', 'contract', 'trunk'].includes(item.type) ? item.type : 'module',
        ref: typeof item.ref === 'string' ? item.ref.trim() : '',
        note: typeof item.note === 'string' ? item.note.trim() : '',
      }))
      .filter((item) => item.ref !== '')
    : [];

  const risks = (risksRaw ?? []).map((item, index) => {
    const text = item && typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) throw badResponse(`评估建议第 ${index + 1} 个风险缺少 text`);
    const level = ['low', 'medium', 'high'].includes(item.level) ? item.level : 'medium';
    return { text, level };
  });

  const needsPeople = stringArray(data.needs_people ?? data.needsPeople);

  const relatedRaw = data.related_item_ids ?? data.relatedItemIds ?? [];
  if (!Array.isArray(relatedRaw)) {
    throw badResponse('评估建议的 related_item_ids 必须是数组');
  }
  const relatedItemIds = relatedRaw.filter((id) => activeItemIds.includes(id));
  // 给了等级却没引用到任何主干条目：等级缺依据。与其整个建议被拒（用户看不到任何产出），
  // 不如降级为 undecided 并在摘要里说明，让人确认时自己补依据。
  let effectiveLevel = assessedLevel;
  let levelNote = '';
  if (effectiveLevel !== 'undecided' && relatedItemIds.length === 0) {
    effectiveLevel = 'undecided';
    levelNote = '（建议未引用到项目主干条目，等级已降为未定级，确认时请补充依据）';
  }

  const impactSummary = data.impact_summary ?? data.impactSummary;
  const impactText = typeof impactSummary === 'string' ? impactSummary.trim() : '';
  return {
    kind_confirmed: kindConfirmed,
    assessed_level: effectiveLevel,
    related_item_ids: relatedItemIds,
    impact_summary: `${impactText}${levelNote}`,
    impact_modules: impactModules,
    options,
    risks,
    confidence,
    needs_people: needsPeople,
    uncertainties: stringArray(data.uncertainties),
    proposed_action: proposedAction,
  };
}

/** 校验并规范化任务草稿。 */
function normalizeTaskPlan(data, activeItemIds) {
  const tasks = Array.isArray(data) ? data : (data && Array.isArray(data.tasks) ? data.tasks : null);
  if (!tasks || tasks.length === 0) {
    throw badResponse('任务草稿响应必须是包含任务的 JSON 数组');
  }

  return tasks.map((item, index) => {
    const position = `第 ${index + 1} 条任务`;
    if (!item || typeof item !== 'object') {
      throw badResponse(`${position}必须是对象`);
    }

    const purpose = item.purpose;
    if (typeof purpose !== 'string' || purpose.trim() === '') {
      throw badResponse(`${position}缺少非空的 purpose`);
    }

    const doneWhenRaw = item.done_when ?? item.doneWhen;
    // 两种格式都收：模型可能输出 ["条件"] 也可能输出 [{text, check}]。
    // 落库统一走 normalizeDoneWhen（checklist.mjs），和手工建任务保持同一套规则。
    let doneWhen;
    try {
      doneWhen = normalizeDoneWhen(doneWhenRaw);
    } catch (error) {
      throw badResponse(`${position}的 done_when 不合法：${error?.message || error}`);
    }

    const servesRaw = item.serves_item_ids ?? item.servesItemIds ?? [];
    if (!Array.isArray(servesRaw)) {
      throw badResponse(`${position}的 serves_item_ids 必须是数组`);
    }
    const servesItemIds = servesRaw.filter((id) => activeItemIds.includes(id));

    // 关联主干改成软约束：项目早期主干还没建起来时，硬性要求「必须关联」会让
    // 任务草稿整个被拒（实测这个项目只有 6 条架构决策，跟这批需求对不上）。
    // 现在允许无关联，但要求模型在 purpose 里说清为什么，避免它随手编一个 ID。
    const relatedQuestion = item.related_question ?? item.relatedQuestion;
    const isExploration = typeof relatedQuestion === 'string' && relatedQuestion.trim() !== '';
    if (servesItemIds.length === 0 && !isExploration && activeItemIds.length > 0) {
      // 只在「项目确实有主干」时才提示补充；一条主干都没有时无从关联，直接放行
      const note = String(item.unlinked_reason ?? item.unlinkedReason ?? '').trim();
      if (!note) {
        throw badResponse(`${position}没有关联主干条目，请填写 unlinked_reason 说明原因`);
      }
    }

    const scope = item.scope;
    const nonScope = item.non_scope ?? item.nonScope;

    const concernRaw = item.concern;
    const concern = TASK_CONCERNS.includes(concernRaw) ? concernRaw : 'other';

    const crossRaw = item.cross_module_impacts ?? item.crossModuleImpacts;
    const crossModuleImpacts = Array.isArray(crossRaw)
      ? crossRaw
        .filter((one) => one && typeof one === 'object')
        .map((one) => ({
          module: String(one.module ?? '').trim(),
          why: String(one.why ?? '').trim(),
        }))
        .filter((one) => one.module !== '')
      : [];
    if (crossModuleImpacts.length > 0 && !/跨模块|模块/.test(purpose)) {
      throw badResponse(`${position}标注了跨模块影响，但 purpose 没有说明跨模块原因`);
    }

    return {
      purpose: purpose.trim(),
      done_when: doneWhen,
      scope: typeof scope === 'string' ? scope.trim() : '',
      non_scope: typeof nonScope === 'string' ? nonScope.trim() : '',
      serves_item_ids: servesItemIds,
      concern,
      cross_module_impacts: crossModuleImpacts,
      ...(isExploration ? { related_question: relatedQuestion.trim() } : {}),
    };
  });
}

/** 校验并规范化影响候选。 */
function normalizeImpacts(data) {
  const list = Array.isArray(data)
    ? data
    : (data && (Array.isArray(data.candidates) || Array.isArray(data.impacts))
      ? (data.candidates ?? data.impacts)
      : null);
  if (!list) {
    throw badResponse('影响候选响应必须是 JSON 数组');
  }

  const seen = new Set();
  return list.map((item, index) => {
    const position = `第 ${index + 1} 个影响候选`;
    if (!item || typeof item !== 'object') {
      throw badResponse(`${position}必须是对象`);
    }

    const targetType = item.target_type ?? item.targetType;
    if (!IMPACT_TARGET_TYPES.includes(targetType)) {
      throw badResponse(`${position}的 target_type 非法：${targetType}`);
    }

    const targetId = item.target_id ?? item.targetId;
    if (typeof targetId !== 'string' || targetId.trim() === '') {
      throw badResponse(`${position}缺少非空的 target_id`);
    }

    const key = `${targetType}:${targetId.trim()}`;
    if (seen.has(key)) return null;
    seen.add(key);

    const reason = item.reason;
    return {
      target_type: targetType,
      target_id: targetId.trim(),
      reason: typeof reason === 'string' ? reason.trim() : '',
    };
  }).filter(Boolean);
}

/**
 * 生成评估建议并落库。
 * @returns {Promise<{ suggestion: object, draft: object }>}
 */
export async function suggestAssessment(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw notFound(`需求不存在：${requirementId}`);

  const activeItems = listTrunkItems(db, {
    project_id: requirement.project_id,
    status: 'active',
  });
  const activeItemIds = activeItems.map((item) => item.item_id);
  const prompt = assessmentPrompt(requirement, activeItems);
  const { data, raw } = await chatForSuggestion(prompt, (rawText, message) => {
    createAiSuggestion(db, {
      project_id: requirement.project_id,
      requirement_id: requirementId,
      kind: 'assessment',
      payload: { error: message },
      raw_response: rawText,
      model: llmConfig().model,
    });
  });

  const draft = normalizeAssessment(data, activeItemIds);
  const suggestion = createAiSuggestion(db, {
    project_id: requirement.project_id,
    requirement_id: requirementId,
    kind: 'assessment',
    payload: draft,
    raw_response: raw,
    model: llmConfig().model,
  });
  return { suggestion, draft };
}

/**
 * 生成任务拆解草稿并落库。
 * @returns {Promise<{ suggestion: object, draft: object[] }>}
 */
export async function proposeTasks(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw notFound(`需求不存在：${requirementId}`);

  const activeItems = listTrunkItems(db, {
    project_id: requirement.project_id,
    status: 'active',
  });
  const activeItemIds = activeItems.map((item) => item.item_id);
  const prompt = taskPlanPrompt(requirement, activeItems);
  const { data, raw } = await chatForSuggestion(prompt, (rawText, message) => {
    createAiSuggestion(db, {
      project_id: requirement.project_id,
      requirement_id: requirementId,
      kind: 'task_plan',
      payload: { error: message },
      raw_response: rawText,
      model: llmConfig().model,
    });
  });

  const draft = normalizeTaskPlan(data, activeItemIds);
  const suggestion = createAiSuggestion(db, {
    project_id: requirement.project_id,
    requirement_id: requirementId,
    kind: 'task_plan',
    payload: draft,
    raw_response: raw,
    model: llmConfig().model,
  });
  return { suggestion, draft };
}

/**
 * 生成影响候选并落库；只给候选，不写 impact_items。
 * @returns {Promise<{ suggestion: object, draft: object[] }>}
 */
export async function suggestImpacts(db, changeId) {
  const change = getTrunkChange(db, changeId);
  if (!change) throw notFound(`主干变更不存在：${changeId}`);

  const oldItems = change.old_item_ids
    .map((itemId) => getTrunkItem(db, itemId))
    .filter(Boolean);

  const tasks = listTasks(db, { project_id: change.project_id })
    .filter((task) => IN_FLIGHT_TASK_STATUSES.includes(task.status));
  const submissions = tasks.flatMap((task) => listSubmissions(db, { task_id: task.task_id }));

  const prompt = impactPrompt(change, oldItems, tasks, submissions);
  const { data, raw } = await chatForSuggestion(prompt, (rawText, message) => {
    createAiSuggestion(db, {
      project_id: change.project_id,
      change_id: changeId,
      kind: 'impact',
      payload: { error: message },
      raw_response: rawText,
      model: llmConfig().model,
    });
  });

  const draft = normalizeImpacts(data);
  const suggestion = createAiSuggestion(db, {
    project_id: change.project_id,
    change_id: changeId,
    kind: 'impact',
    payload: draft,
    raw_response: raw,
    model: llmConfig().model,
  });
  return { suggestion, draft };
}

/** 供测试与调用方确认当前在途任务状态口径。 */
export { IN_FLIGHT_TASK_STATUSES };
