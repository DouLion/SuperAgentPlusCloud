// AI 工具循环：模型可多轮发起 tool_calls → 执行 → 把结果回灌 → 直到给出最终回答。
// 工具只读；执行器（tool-registry）负责白名单与项目隔离。

import { chatToolTurn } from './provider.mjs';
import {
  buildReflectionMessage,
  classifyToolError,
  createReflectionRecorder,
  summarizeArgumentsForRecord,
  toolCallKey,
} from './tool-reflection.mjs';

// 装软件、摸表结构这类活要很多轮：8 轮 / 16 次在一次 vLLM 安装里直接被打断过。
const DEFAULT_MAX_ROUNDS = 40;
const DEFAULT_MAX_CALLS = 100;
const DEFAULT_RESULT_CHARS = 12000;
// 连续失败多少次就收手（防止同一条死路反复重试）。
const DEFAULT_MAX_RETRIES = 3;
// 收尾兜底：模型连收尾回答都给不出来时，给用户一句能看懂的话，而不是让上层 502。
const GIVE_UP_ANSWER = '（工具连续失败，已停止重试，这次没能拿到结果。请换个说法、换个工具，或稍后再试。）';

function clipText(value, max) {
  const text = String(value);
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…（已截断，原长 ${text.length} 字符）`;
}

function sanitizeArguments(value, depth = 0) {
  if (depth > 3) return '…';
  if (typeof value === 'string') return clipText(value, 300);
  if (Array.isArray(value)) return value.slice(0, 10).map((item) => sanitizeArguments(item, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value).slice(0, 20)) out[key] = sanitizeArguments(item, depth + 1);
    return out;
  }
  return value;
}

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ error: '工具结果无法序列化' });
  }
}

/** 给界面看的一句话工具结果摘要。 */
export function summarizeToolResult(name, data) {
  if (!data || typeof data !== 'object') return '已返回';
  if (name === 'repo_list') return `${data.repositories?.length || 0} 个仓库`;
  if (name === 'repo_log') {
    const suffix = data.source === 'synced_facts' ? '（最近同步）' : '';
    return `${data.commits?.length || 0} 条提交${suffix}`;
  }
  if (name === 'repo_read_file') {
    if (data.binary) return `${data.path || '文件'}（二进制）`;
    return `${data.path || '文件'} · ${data.bytes ?? 0} 字节${data.truncated ? ' · 已截断' : ''}`;
  }
  if (name === 'repo_search') {
    const suffix = data.source === 'synced_facts' ? '（最近同步）' : '';
    return `${data.matches?.length || 0} 处匹配${suffix}`;
  }
  if (name === 'sap_search') return `命中 ${data.total ?? data.items?.length ?? 0} 条`;
  if (name === 'sap_today') return '读取今日聚合';
  if (name === 'sap_project_context') return '读取项目上下文';
  if (name === 'sap_memory_layers') return `${data.layers?.length || 0} 层记忆契约`;
  if (name === 'sap_memory_health') return '读取记忆健康';
  if (name === 'sap_review_context') return '读取评审依据';
  if (name === 'sap_submission_patch') return '读取提交补丁';
  if (name === 'sap_list_comments') return `${data.comments?.length ?? data.items?.length ?? 0} 条评论`;
  if (name === 'sap_task_context') return '读取任务上下文';
  if (name === 'sap_health') return 'Center 健康正常';
  if (name === 'sap_list_feedback') return `${data.items?.length ?? data.total ?? 0} 条反馈`;
  if (name === 'manual_find') {
    return data.count ? `${data.count} 份手册（最新 v${data.manuals?.[0]?.version ?? '?'}）` : '还没有手册';
  }
  if (name === 'manual_draft') return `${data.summary}（草稿 ${data.draft_id?.slice(-6) ?? ''}）`;
  if (name === 'meeting_draft_requirements') return `${data.summary}（草稿 ${data.draft_id?.slice(-6) ?? ''}）`;
  if (name === 'data_endpoints') return `${data.endpoints?.length || 0} 个数据动作`;
  if (name === 'data_query') {
    if (data.truncated) return `查询成功（结果已截断）`;
    return `查询成功（${data.duration_ms ?? 0}ms）`;
  }
  if (name === 'sap_db_sources') return `${data.sources?.length || 0} 个数据库源`;
  if (name === 'sap_db_tables') return `${data.row_count || 0} 张表`;
  if (name === 'sap_db_schema') return `${data.row_count || 0} 个字段`;
  if (name === 'sap_db_query') {
    return `${data.row_count || 0} 行${data.limit_injected ? '（已自动加 LIMIT）' : ''}`;
  }
  for (const key of ['items', 'matches', 'commits', 'results', 'hits']) {
    if (Array.isArray(data[key])) return `${data[key].length} 条结果`;
  }
  return '已返回';
}

/**
 * 跑工具循环。messages 会被原地追加 assistant / tool 消息。
 * executeTool(name, args) → Promise<{ ok: boolean, data?: any, error?: string, code?: string }>
 *
 * 自我改进（第一版）：工具失败时先给模型一段结构化反思（错在哪 / 为什么 / 怎么修）再让它重试；
 * 完全相同的调用会被直接拦截，连续失败到上限就收尾，未恢复的失败沉淀成记录。
 *
 * @param {object} options
 * @param {Function} [options.chatTurn] 可注入的「模型一轮」，返回 { message }；默认走 chatToolTurn
 * @param {number} [options.maxRetries] 连续失败上限（默认 3）
 * @param {Function} [options.recordReflection] 失败沉淀钩子（不传且没传 db 时进内存）
 * @param {boolean} [options.recordRecovered] 是否把后来恢复成功的样本也记下来
 * @param {object} [options.db] 传了就默认沉淀到 ai_suggestions
 * @param {string} [options.projectId] 沉淀归属项目（默认平台侧系统项目）
 * @param {string} [options.model] 沉淀记录里留的模型名
 * @param {object} [options.reflectionContext] 并进每条沉淀记录的上下文，如 { session_id, user_id }
 * @returns {Promise<{ content: string, steps: Array<object>, reflections?: Array<object> }>}
 */
export async function runToolLoop({
  messages,
  tools = [],
  executeTool,
  onStep,
  isCancelled,
  maxRounds = DEFAULT_MAX_ROUNDS,
  maxCalls = DEFAULT_MAX_CALLS,
  resultChars = DEFAULT_RESULT_CHARS,
  chatTurn = chatToolTurn,
  maxRetries = DEFAULT_MAX_RETRIES,
  recordReflection,
  recordRecovered = false,
  db,
  projectId,
  model,
  reflectionContext,
}) {
  const steps = [];
  const failures = [];
  const record = createReflectionRecorder({
    db,
    projectId,
    model,
    recordReflection,
    context: reflectionContext,
  });
  let calls = 0;
  let lastKey = '';
  let consecutiveFailures = 0;

  // 出口统一收口：把「没恢复的失败」沉淀掉（重复失败算一类，恢复了也算反复出现）。
  const flushReflections = () => {
    const repeated = new Map();
    for (const failure of failures) {
      const key = `${failure.name}|${failure.category}`;
      repeated.set(key, (repeated.get(key) || 0) + 1);
    }
    const list = [];
    for (const failure of failures) {
      const sameKind = repeated.get(`${failure.name}|${failure.category}`) || 0;
      let status = '';
      if (!failure.recovered) status = 'unrecovered';
      else if (recordRecovered || sameKind >= 2) status = 'recovered';
      if (!status) continue;
      list.push(record({
        status,
        tool: failure.name,
        code: failure.code,
        category: failure.category,
        category_label: failure.label,
        args_summary: summarizeArgumentsForRecord(failure.args),
        error: clipText(failure.error, 300),
        round: failure.round,
        call_index: failure.call_index,
        suggestion: failure.next_step,
        source: 'tool_loop',
      }));
    }
    failures.length = 0;
    return list;
  };

  const finish = (result) => ({ ...result, reflections: flushReflections() });

  // 收尾：最后再给模型一次「不带工具」的机会，逼它综合已有结果直接回答，而不是让上层拿到空回答。
  const wrapUp = async (instruction, flag) => {
    messages.push({ role: 'user', content: instruction });
    try {
      const final = await chatTurn({ messages, tools: [] });
      const content = String(final?.message?.content ?? '').trim();
      return finish({ content: content || GIVE_UP_ANSWER, steps, [flag]: true });
    } catch {
      return finish({ content: GIVE_UP_ANSWER, steps, [flag]: true });
    }
  };

  for (let round = 0; round < maxRounds; round += 1) {
    if (isCancelled?.()) return finish({ content: '', steps, cancelled: true });
    const { message } = await chatTurn({ messages, tools });
    const toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
    if (toolCalls.length === 0) {
      if (isCancelled?.()) return finish({ content: '', steps, cancelled: true });
      return finish({ content: String(message?.content ?? '').trim(), steps });
    }

    messages.push({
      role: 'assistant',
      content: message?.content ?? '',
      tool_calls: toolCalls,
    });

    for (const call of toolCalls) {
      if (isCancelled?.()) return finish({ content: '', steps, cancelled: true });
      const name = call.function?.name || '';
      const started = Date.now();
      let args = {};
      let parseError = '';
      try {
        const parsed = JSON.parse(call.function?.arguments || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('工具参数必须是 JSON 对象');
        }
        args = parsed;
      } catch (error) {
        parseError = `工具参数解析失败：${error.message}`;
      }

      // 防呆：同一工具 + 同一参数（规范化 JSON）连续出现第二次就拦截，避免同一条死路反复走。
      const key = toolCallKey(name, args);
      const duplicate = key === lastKey;
      lastKey = key;

      calls += 1;
      let result;
      let code = '';
      if (duplicate) {
        code = 'AI_TOOL_DUPLICATE_CALL';
        result = { ok: false, error: '重复相同调用已被拦截，请改变策略（换参数或换工具）', code };
      } else if (calls > maxCalls) {
        code = 'AI_TOOL_CALLS_EXCEEDED';
        result = { ok: false, error: `工具调用次数超过上限（${maxCalls}）`, code };
      } else if (parseError) {
        code = 'AI_TOOL_ARGS_INVALID';
        result = { ok: false, error: parseError, code };
      } else {
        try {
          result = await executeTool(name, args);
          if (!result || typeof result !== 'object') result = { ok: true, data: result };
        } catch (error) {
          result = { ok: false, error: String(error?.message || error), code: error?.code };
        }
      }

      const ok = result.ok !== false;
      const step = {
        name,
        arguments: sanitizeArguments(args),
        ok,
        duration_ms: Date.now() - started,
      };
      let reflection = '';
      if (ok) {
        step.summary = summarizeToolResult(name, result.data);
        // 同一工具之前失败过、这次成功：标记「改对了」，沉淀里按恢复样本处理。
        let recovered = false;
        for (const failure of failures) {
          if (failure.name === name && !failure.recovered) {
            failure.recovered = true;
            recovered = true;
          }
        }
        if (recovered) step.recovered = true;
        consecutiveFailures = 0;
      } else {
        const failureCode = result.code || code || 'AI_TOOL_FAILED';
        const classification = classifyToolError({ code: failureCode, error: result.error });
        consecutiveFailures += 1;
        step.error = clipText(result.error || '工具调用失败', 400);
        step.code = failureCode;
        step.category = classification.label;
        step.retry_hint = classification.next_step;
        step.attempt = consecutiveFailures;
        if (duplicate) step.blocked = 'duplicate_call';
        failures.push({
          name,
          args,
          code: failureCode,
          category: classification.category,
          label: classification.label,
          next_step: classification.next_step,
          error: result.error || '',
          round,
          call_index: calls,
          recovered: false,
        });
        reflection = buildReflectionMessage({
          tool: name,
          code: failureCode,
          error: result.error,
          classification,
          attempt: consecutiveFailures,
          maxAttempts: maxRetries,
          blocked: duplicate ? 'duplicate_call' : '',
        });
      }
      steps.push(step);
      try {
        onStep?.(step);
      } catch {
        // 进度回调失败不影响循环
      }

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: clipText(ok ? safeJson(result.data) : reflection, resultChars),
      });
    }

    // 连续失败到上限：停止重试，直接收尾（不让同一条死路把整轮对话拖到 502）。
    if (consecutiveFailures >= maxRetries) {
      return wrapUp(
        `（工具连续失败 ${consecutiveFailures} 次且没有恢复，已停止重试。请依据已有结果给出收尾回答：`
        + '说明哪一步失败、为什么失败、接下来建议怎么做；不要再调用工具。）',
        'aborted',
      );
    }
  }

  // 工具轮数到上限：最后再给模型一次「不带工具」的收尾机会（工具过程已经在 steps 里，界面仍能看到）。
  return wrapUp(
    '（工具调用已达到上限。请立刻依据上面的工具结果给出最终回答，不要再调用工具；没有依据就如实说明没查到。）',
    'exhausted',
  );
}
