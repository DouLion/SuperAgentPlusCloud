// 方向性需求的判断点拆分：只产出草稿，采纳后才落 judgment_points。
// 设计依据：大方向需求里有部分合理、部分不合理，实际是在多人会议中逐条过的。

import { createAiSuggestion, getAiSuggestion } from '../db/ai.mjs';
import { addJudgments } from '../db/judgments.mjs';
import { getRequirement } from '../db/requirements.mjs';
import { codedError, notFound } from '../db/json.mjs';
import { listTrunkItems } from '../db/trunk.mjs';
import { llmConfig } from '../config.mjs';
import { chatWithRaw } from './provider.mjs';
import { judgmentSplitPrompt } from './prompts.mjs';

function badResponse(message) {
  return codedError('AI_BAD_RESPONSE', message, 502);
}

const TENDENCIES = ['reasonable', 'unreasonable', 'uncertain'];

/** 校验草稿：每条必须有主张、倾向与原文出处；缺出处一律拒绝。 */
function normalizeJudgments(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw badResponse('判断点草稿必须是 JSON 对象');
  }
  const items = Array.isArray(data.items) ? data.items : null;
  if (!items || items.length === 0) {
    throw badResponse('判断点草稿必须包含非空 items 数组');
  }

  return items.map((item, index) => {
    const position = `第 ${index + 1} 条判断点`;
    if (!item || typeof item !== 'object') throw badResponse(`${position}必须是对象`);

    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (!text) throw badResponse(`${position}缺少非空的 text`);

    const tendency = item.verdict_tendency ?? item.verdictTendency;
    if (!TENDENCIES.includes(tendency)) {
      throw badResponse(`${position}的 verdict_tendency 非法：${tendency}`);
    }

    // 出处是硬要求：没出处的主张就是模型自己的推断，不能当素材用。
    const quote = item.source_quote ?? item.sourceQuote;
    if (typeof quote !== 'string' || quote.trim() === '') {
      throw badResponse(`${position}缺少 source_quote（必须引用需求原文）`);
    }

    const reason = item.reason;
    return {
      text,
      verdict_tendency: tendency,
      reason: typeof reason === 'string' ? reason.trim() : '',
      source_quote: quote.trim(),
      order_index: index,
    };
  });
}

/** 生成判断点草稿并落库到 ai_suggestions（kind=judgment_split）。 */
export async function suggestJudgments(db, requirementId) {
  const requirement = getRequirement(db, requirementId);
  if (!requirement) throw notFound(`需求不存在：${requirementId}`);

  const activeItems = listTrunkItems(db, {
    project_id: requirement.project_id,
    status: 'active',
  });
  const prompt = judgmentSplitPrompt(requirement, activeItems);

  let data;
  let raw;
  try {
    ({ data, raw } = await chatWithRaw(prompt));
  } catch (error) {
    if (error && error.code === 'AI_BAD_RESPONSE' && typeof error.raw === 'string') {
      createAiSuggestion(db, {
        project_id: requirement.project_id,
        requirement_id: requirementId,
        kind: 'judgment_split',
        payload: { error: error.message },
        raw_response: error.raw,
        model: llmConfig().model,
      });
    }
    throw error;
  }

  const items = normalizeJudgments(data);
  const draft = {
    items,
    uncertainties: Array.isArray(data.uncertainties)
      ? data.uncertainties.filter((one) => typeof one === 'string' && one.trim()).map((one) => one.trim())
      : [],
  };
  const suggestion = createAiSuggestion(db, {
    project_id: requirement.project_id,
    requirement_id: requirementId,
    kind: 'judgment_split',
    payload: draft,
    raw_response: raw,
    model: llmConfig().model,
  });
  return { suggestion, draft };
}

/**
 * 采纳判断点草稿：把草稿落成 judgment_points。
 * 重复采纳返回 409；不做任何裁决，全部保持 undecided，等人逐条判。
 */
export function adoptJudgments(db, suggestionId, input = {}) {
  const suggestion = getAiSuggestion(db, suggestionId);
  if (!suggestion) throw codedError('SUGGESTION_NOT_FOUND', `建议不存在：${suggestionId}`, 404);
  if (suggestion.kind !== 'judgment_split') {
    throw codedError('SUGGESTION_KIND_MISMATCH', '建议不是 judgment_split', 409);
  }

  const payload = suggestion.payload || {};
  if (payload.adopted_at) {
    throw codedError('JUDGMENTS_ALREADY_ADOPTED', '该判断点草稿已被采纳', 409);
  }
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) {
    throw codedError('JUDGMENTS_EMPTY', '该建议没有可采纳的判断点', 409);
  }

  const createdBy = input.created_by ?? input.createdBy ?? 'adopt';

  db.exec('BEGIN');
  try {
    const created = addJudgments(db, suggestion.requirement_id, items, { created_by: createdBy });
    const adoptedAt = new Date().toISOString();
    const nextPayload = {
      ...payload,
      adopted_at: adoptedAt,
      adopted_by: createdBy,
      judgment_ids: created.map((row) => row.judgment_id),
    };
    db.prepare('UPDATE ai_suggestions SET payload = ? WHERE suggestion_id = ?')
      .run(JSON.stringify(nextPayload), suggestionId);
    db.exec('COMMIT');
    return { suggestion: getAiSuggestion(db, suggestionId), items: created };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
