// AI 工具循环：模型可多轮发起 tool_calls → 执行 → 把结果回灌 → 直到给出最终回答。
// 工具只读；执行器（tool-registry）负责白名单与项目隔离。

import { codedError } from '../db/json.mjs';
import { chatToolTurn } from './provider.mjs';

// 装软件、摸表结构这类活要很多轮：8 轮 / 16 次在一次 vLLM 安装里直接被打断过。
const DEFAULT_MAX_ROUNDS = 40;
const DEFAULT_MAX_CALLS = 100;
const DEFAULT_RESULT_CHARS = 12000;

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
 * executeTool(name, args) → Promise<{ ok: boolean, data?: any, error?: string }>
 * @returns {Promise<{ content: string, steps: Array<object> }>}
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
}) {
  const steps = [];
  let calls = 0;

  for (let round = 0; round < maxRounds; round += 1) {
    if (isCancelled?.()) return { content: '', steps, cancelled: true };
    const { message } = await chatToolTurn({ messages, tools });
    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    if (toolCalls.length === 0) {
      if (isCancelled?.()) return { content: '', steps, cancelled: true };
      return { content: String(message.content ?? '').trim(), steps };
    }

    messages.push({
      role: 'assistant',
      content: message.content ?? '',
      tool_calls: toolCalls,
    });

    for (const call of toolCalls) {
      if (isCancelled?.()) return { content: '', steps, cancelled: true };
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

      calls += 1;
      let result;
      if (calls > maxCalls) {
        result = { ok: false, error: `工具调用次数超过上限（${maxCalls}）` };
      } else if (parseError) {
        result = { ok: false, error: parseError };
      } else {
        try {
          result = await executeTool(name, args);
          if (!result || typeof result !== 'object') result = { ok: true, data: result };
        } catch (error) {
          result = { ok: false, error: String(error?.message || error) };
        }
      }

      const ok = result.ok !== false;
      const step = {
        name,
        arguments: sanitizeArguments(args),
        ok,
        duration_ms: Date.now() - started,
      };
      if (ok) step.summary = summarizeToolResult(name, result.data);
      else step.error = clipText(result.error || '工具调用失败', 400);
      steps.push(step);
      try {
        onStep?.(step);
      } catch {
        // 进度回调失败不影响循环
      }

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: clipText(safeJson(ok ? result.data : { error: result.error || '工具调用失败' }), resultChars),
      });
    }
  }

  // 工具轮数到上限：最后再给模型一次「不带工具」的收尾机会，逼它综合已有结果直接回答，
  // 而不是把整轮对话以 502 结束（工具过程已经在 steps 里，界面仍能看到）。
  messages.push({
    role: 'user',
    content: '（工具调用已达到上限。请立刻依据上面的工具结果给出最终回答，不要再调用工具；没有依据就如实说明没查到。）',
  });
  const final = await chatToolTurn({ messages, tools: [] });
  const content = String(final.message?.content ?? '').trim();
  if (!content) {
    throw codedError('AI_TOOL_LOOP_EXCEEDED', `AI 调用工具超过 ${maxRounds} 轮仍未给出回答`, 502);
  }
  return { content, steps, exhausted: true };
}
