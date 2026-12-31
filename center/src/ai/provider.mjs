// Center 模型接入（T8）：OpenAI 兼容的 POST /chat/completions。
// 零第三方依赖，使用 Node 内置 fetch；只负责请求、超时、错误归类与 JSON 容错提取。

import { codedError } from '../db/json.mjs';
import { aiConfigured, llmConfig } from '../config.mjs';

/** 从文本中裁掉代码块围栏。 */
function stripFence(text) {
  const fenced = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fenced && fenced[1].trim() !== '') return fenced[1].trim();
  return text;
}

/**
 * Node 的 fetch 失败只给一句 "fetch failed"，真实原因在 err.cause 里
 * （ECONNRESET / EAI_AGAIN / ETIMEDOUT / socket hang up …）。
 * 不打出来的话，页面上只看到「fetch failed」，排查不了偶发失败。
 */
function describeFetchCause(err) {
  const cause = err?.cause;
  if (!cause) return '';
  const code = cause.code || cause.name || '';
  const message = cause.message || '';
  const text = `${code} ${message}`.trim();
  return text ? `（${text}）` : '';
}

/** 从 start 位置开始找配平的括号终点（忽略字符串内的括号）。 */
function matchBalanced(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * 模型经常在 JSON 字符串里直接写换行（Markdown 多段），那样 JSON.parse 会失败。
 * 这里只把「字符串内部」的裸控制字符转义，结构外的换行原样保留。
 */
function escapeControlCharsInStrings(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) { out += ch; escaped = false; continue; }
      if (ch === '\\') { out += ch; escaped = true; continue; }
      if (ch === '"') { out += ch; inString = false; continue; }
      if (ch === '\n') { out += '\\n'; continue; }
      if (ch === '\r') { out += '\\r'; continue; }
      if (ch === '\t') { out += '\\t'; continue; }
      out += ch;
      continue;
    }
    if (ch === '"') inString = true;
    out += ch;
  }
  return out;
}

function tryJsonParse(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    // 再试一次：转义字符串内的裸换行
  }
  try {
    const repaired = escapeControlCharsInStrings(text);
    if (repaired !== text) return { ok: true, value: JSON.parse(repaired) };
  } catch {
    // 仍然不是合法 JSON
  }
  return { ok: false, value: null };
}

/**
 * 容错提取 JSON：先整体解析，再去代码块围栏，最后尝试第一个配平的 {…} / […]。
 * 解析前会先把字符串内部的裸换行转义（模型写 Markdown 多段时常见）。
 * @returns {any|null} 解析结果；无法提取返回 null
 */
export function extractJson(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const whole = tryJsonParse(trimmed);
  if (whole.ok) return whole.value;

  const unfenced = stripFence(trimmed);
  if (unfenced !== trimmed) {
    const fencedTry = tryJsonParse(unfenced);
    if (fencedTry.ok) return fencedTry.value;
  }

  const firstIndex = unfenced.search(/[[{]/);
  if (firstIndex === -1) return null;

  const candidate = unfenced.slice(firstIndex);
  for (let start = 0; start < candidate.length; start += 1) {
    const ch = candidate[start];
    if (ch !== '{' && ch !== '[') continue;
    const end = matchBalanced(candidate, start);
    if (end === -1) continue;
    const parsed = tryJsonParse(candidate.slice(start, end + 1));
    if (parsed.ok) return parsed.value;
  }
  return null;
}

/** 构造 AI 相关错误。 */
function aiError(code, message) {
  const status = code === 'AI_NOT_CONFIGURED' ? 503 : 502;
  return codedError(code, message, status);
}

/**
 * 发起一次模型对话。
 * @param {object} options
 * @param {string} options.system 系统提示词
 * @param {string} options.user 用户提示词
 * @param {boolean} [options.responseFormatJson=true] 是否要求并解析 JSON
 * @returns {Promise<any>} responseFormatJson 为真时返回解析后的对象/数组，否则返回原始文本
 */
export async function chat({ system, user, responseFormatJson = true } = {}) {
  const { data } = await chatWithRaw({ system, user, responseFormatJson });
  return data;
}

/**
 * 同 chat，但额外返回模型原始 content，供建议留档。
 * @returns {Promise<{ data: any, raw: string }>}
 */
export async function chatWithRaw({ system, user, responseFormatJson = true } = {}) {
  if (!aiConfigured()) {
    throw aiError(
      'AI_NOT_CONFIGURED',
      'Center 未配置模型：请到「平台设置」里填模型服务地址与 API Key',
    );
  }

  const { base_url: baseUrl, api_key: apiKey, model, timeout_ms: timeoutMs } = llmConfig();
  const root = baseUrl.replace(/\/+$/, '');
  const body = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    ...(responseFormatJson ? { response_format: { type: 'json_object' } } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await globalThis.fetch(`${root}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw aiError('AI_REQUEST_FAILED', `模型请求超时（${timeoutMs}ms）`);
    }
    throw aiError('AI_REQUEST_FAILED', `模型请求失败：${err.message}${describeFetchCause(err)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let detail = '';
    try {
      detail = (await response.text()).trim();
    } catch {
      detail = '';
    }
    throw aiError(
      'AI_REQUEST_FAILED',
      `模型服务返回 HTTP ${response.status}${detail ? `：${detail}` : ''}`,
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw aiError('AI_BAD_RESPONSE', '模型响应不是合法 JSON');
  }

  const content = payload && payload.choices && payload.choices[0]
    && payload.choices[0].message
    ? payload.choices[0].message.content
    : undefined;
  if (typeof content !== 'string') {
    throw aiError('AI_BAD_RESPONSE', '模型响应缺少 choices[0].message.content');
  }

  if (!responseFormatJson) {
    return { data: content, raw: content };
  }

  const data = extractJson(content);
  if (data === null) {
    // 把原始 content 挂在错误上，便于上层留档（解析失败也要能看到原文）。
    throw Object.assign(aiError('AI_BAD_RESPONSE', '无法从模型响应中提取 JSON'), {
      raw: content,
    });
  }
  return { data, raw: content };
}

/**
 * 原生工具调用的一轮对话（OpenAI 兼容 /chat/completions 的 tools / tool_calls）。
 * 不强制 response_format（与 tools 同用时部分服务不兼容）。
 * @returns {Promise<{ message: object, raw: string }>} message 可能带 tool_calls
 */
export async function chatToolTurn({ messages, tools = [], toolChoice = 'auto' } = {}) {
  if (!aiConfigured()) {
    throw aiError(
      'AI_NOT_CONFIGURED',
      'Center 未配置模型：请到「平台设置」里填模型服务地址与 API Key',
    );
  }

  const { base_url: baseUrl, api_key: apiKey, model, timeout_ms: timeoutMs } = llmConfig();
  const body = {
    model,
    messages,
    ...(tools.length ? { tools, tool_choice: toolChoice } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await globalThis.fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw aiError('AI_REQUEST_FAILED', `模型请求超时（${timeoutMs}ms）`);
    }
    throw aiError('AI_REQUEST_FAILED', `模型请求失败：${err.message}${describeFetchCause(err)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let detail = '';
    try {
      detail = (await response.text()).trim();
    } catch {
      detail = '';
    }
    throw aiError(
      'AI_REQUEST_FAILED',
      `模型服务返回 HTTP ${response.status}${detail ? `：${detail}` : ''}`,
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw aiError('AI_BAD_RESPONSE', '模型响应不是合法 JSON');
  }
  const message = payload && payload.choices && payload.choices[0]
    ? payload.choices[0].message
    : undefined;
  if (!message || typeof message !== 'object') {
    throw aiError('AI_BAD_RESPONSE', '模型响应缺少 choices[0].message');
  }
  return { message, raw: JSON.stringify(message) };
}
