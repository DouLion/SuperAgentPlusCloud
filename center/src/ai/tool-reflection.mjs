// 工具调用失败的「结构化反思」：把「错在哪 / 为什么 / 怎么修」整理成一段结构化信息回灌给模型，
// 让模型先判断再重试，而不是原样重复同一个调用。
//
// 本模块只做纯函数与默认沉淀实现（不碰模型、不碰工具执行），便于单测；
// 工具循环里的接线见 tool-loop.mjs。

import { AI_SUGGESTION_KINDS } from '../db/enums.mjs';
import { createAiSuggestion } from '../db/ai.mjs';
import { PLATFORM_PROJECT_ID } from '../db/platform-project.mjs';

const MAX_ERROR_CHARS = 300;

function clipText(value, max = MAX_ERROR_CHARS) {
  const text = String(value ?? '');
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…`;
}

/** 错误归类 → 中文短名 / 为什么 / 建议的下一步。 */
const CATEGORIES = {
  argument: {
    label: '参数错误',
    why: '传入的参数不符合工具要求（缺参数、类型不对、参数名写错），工具在执行前就拒绝了这次调用',
    next_step: '按工具定义修正参数后重试（缺哪个补哪个）；不要只改措辞，要改参数本身',
    retryable: true,
  },
  permission: {
    label: '权限不足',
    why: '当前身份/项目范围内没有这个操作的权限，原样重试同样会被拒',
    next_step: '改用只读的替代工具，或把结论交给我并说明需要谁授权',
    retryable: false,
  },
  not_found: {
    label: '未找到',
    why: '要读的对象或工具不存在：名字写错、ID 不属于当前项目，或这个工具没对当前角色开放',
    next_step: '先搜索/查工具清单，确认对象确实存在再调用；工具本身不存在就换一个能用的工具',
    retryable: false,
  },
  timeout: {
    label: '超时',
    why: '这次执行耗时超过上限被中断，结果不可信',
    next_step: '缩小范围后重试（加过滤条件、减少结果量、缩短时间区间），或改用更快的方式',
    retryable: true,
  },
  connection: {
    label: '连接/服务不可用',
    why: '服务或网络这一层就没通（连不上、接口 404、网关报错），不是参数问题',
    next_step: '换工具或稍后再试一次；仍然不通就把「哪个服务不可用」直接说明，不要反复重试',
    retryable: true,
  },
  other: {
    label: '其他',
    why: '工具执行出错，错误没有更细的归类',
    next_step: '换一种做法：改变参数或改用其他工具，避免原样重试',
    retryable: true,
  },
  duplicate: {
    label: '重复调用',
    why: '完全相同的调用（同一工具 + 同一参数）刚刚已经做过，结果不会变',
    next_step: '改变策略：换参数、换工具，或依据已有结果直接回答',
    retryable: false,
  },
};

const DUPLICATE_CATEGORY = 'duplicate';
const CALLS_EXCEEDED_CATEGORY = 'other';

function categoryOf(key) {
  const entry = CATEGORIES[key] || CATEGORIES.other;
  return { category: key, label: entry.label, why: entry.why, next_step: entry.next_step, retryable: entry.retryable };
}

/** 错误码 → 归类。按「权限 → 超时 → 未找到 → 连接 → 参数」的顺序判，避免被宽泛关键词误伤。 */
const CODE_PATTERNS = [
  ['permission', /FORBIDDEN|DENIED|UNAUTHORI|UNAUTHORIZED/],
  ['timeout', /TIMEOUT/],
  ['not_found', /NOT_FOUND|NOTFOUND/],
  ['connection', /CONNECTION|NETWORK|UNAVAILABLE|BAD_GATEWAY|GATEWAY/],
  ['argument', /ARGUMENT|ARGS|PARAM|REQUIRED|INVALID|EMPTY|TOO_LARGE|TOO_MANY|MISMATCH|PARSE/],
];

/** 错误文案 → 归类（错误码没给或认不出来时用）。 */
const TEXT_PATTERNS = [
  ['permission', /forbidden|denied|unauthori[sz]ed|权限|越权|不属于当前项目|不在当前项目/],
  ['timeout', /timeout|timed out|超时|aborted|aborted by/],
  ['not_found', /未知工具|unknown tool|工具不可用|不存在|未找到|找不到/],
  ['connection', /econnrefused|enotfound|econnreset|eai_again|etimedout|socket hang up|fetch failed|network error|网络|连接|连不上|不可达|http \d{3}|bad gateway|service unavailable|网关/],
  ['argument', /参数|缺少|missing|invalid|required|必须|不合法|不是合法|json/],
];

/** 调用次数上限：不是错误，而是必须收尾的信号。 */
const CALLS_EXCEEDED_CODE = 'AI_TOOL_CALLS_EXCEEDED';

/**
 * 把一次工具失败归类，并给出「错在哪 / 为什么 / 怎么修」。
 * @param {{ code?: string, error?: string, tool?: string }} input
 * @returns {{ category: string, label: string, why: string, next_step: string, retryable: boolean }}
 */
export function classifyToolError({ code, error } = {}) {
  const upperCode = String(code || '').toUpperCase();
  const lowered = String(error ?? '').toLowerCase();

  if (upperCode === 'AI_TOOL_DUPLICATE_CALL') return categoryOf(DUPLICATE_CATEGORY);
  if (upperCode === CALLS_EXCEEDED_CODE) {
    return {
      ...categoryOf(CALLS_EXCEEDED_CATEGORY),
      label: '调用次数超限',
      why: '这一轮允许的工具调用次数已经用完，再调用也不会被执行',
      next_step: '不要再调用工具，直接依据已拿到的结果给出收尾回答，并说明哪些没查到',
      retryable: false,
    };
  }

  for (const [key, pattern] of CODE_PATTERNS) {
    if (pattern.test(upperCode)) return categoryOf(key);
  }
  for (const [key, pattern] of TEXT_PATTERNS) {
    if (pattern.test(lowered)) return categoryOf(key);
  }
  return categoryOf('other');
}

/**
 * 拼一段回灌给模型的结构化反思文本。
 * 只进 tool 消息，不进最终回答。
 */
export function buildReflectionMessage({
  tool,
  code,
  error,
  classification,
  attempt = 0,
  maxAttempts = 0,
  blocked = '',
} = {}) {
  const payload = {
    tool,
    error_code: code || 'AI_TOOL_FAILED',
    error: clipText(error),
    category: classification?.category || 'other',
    category_label: classification?.label || '其他',
    why: classification?.why || '工具调用失败',
    next_step: classification?.next_step || '换参数或换工具后再试',
    attempt: maxAttempts ? `${attempt}/${maxAttempts}` : `${attempt}`,
  };
  if (blocked) payload.blocked = blocked;
  return [
    '【工具调用失败 · 结构化反思】',
    JSON.stringify(payload),
    '（先按 next_step 调整，再决定是否重试；完全相同的调用会被直接拦截；也不要在最终回答里复述这段反思。）',
  ].join('\n');
}

/** 对象 key 排序后序列化：同样的调用内容必得同样的字符串。 */
function stableStringify(value) {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

/** 去重用的调用指纹：工具名 + 规范化参数。 */
export function toolCallKey(name, args) {
  return `${name || ''}|${stableStringify(args ?? {})}`;
}

const SENSITIVE_KEY = /(token|secret|passw|pwd|api[_-]?key|apikey|authorization|credential|cookie|session|私钥|密码)/i;

/**
 * 失败沉淀用的参数摘要：只留形状与关键值，敏感字段一律脱敏，长文本截断。
 */
export function summarizeArgumentsForRecord(args, max = 300) {
  const redact = (value, depth) => {
    if (depth > 3) return '…';
    if (typeof value === 'string') return value.length > 120 ? `${value.slice(0, 120)}…` : value;
    if (Array.isArray(value)) return value.slice(0, 5).map((item) => redact(item, depth + 1));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [key, item] of Object.entries(value).slice(0, 10)) {
        out[key] = SENSITIVE_KEY.test(key) ? '[已脱敏]' : redact(item, depth + 1);
      }
      return out;
    }
    return value;
  };
  const text = stableStringify(redact(args ?? {}, 0));
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

// 没有 db、也没有注入 sink 时的内存兜底：测试与本地调试用。
// 调用方（agent-session / memory-assist）都没传 db，所以必须限量，否则进程里会一直涨。
const MAX_MEMORY_RECORDS = 200;
const reflectionMemory = [];

/** 取走内存里累积的失败记录（取出即清空）。 */
export function takeReflectionRecords() {
  return reflectionMemory.splice(0, reflectionMemory.length);
}

/** 清空内存里的失败记录。 */
export function clearReflectionRecords() {
  reflectionMemory.length = 0;
}

function pushMemoryRecord(record) {
  reflectionMemory.push(record);
  if (reflectionMemory.length > MAX_MEMORY_RECORDS) {
    reflectionMemory.splice(0, reflectionMemory.length - MAX_MEMORY_RECORDS);
  }
}

/**
 * 沉淀记录的 kind：库里已支持 tool_reflection 就用它，否则退到 agent_draft
 * （第一版不改 schema，也没法在 schema 之外写新 kind）。
 */
export function reflectionSuggestionKind() {
  return AI_SUGGESTION_KINDS.includes('tool_reflection') ? 'tool_reflection' : 'agent_draft';
}

/**
 * 写进 ai_suggestions 的沉淀记录；kind 白名单/建表约束不认时换下一个候选。
 * 写失败一律吞掉，绝不影响主流程。
 */
function persistToAiSuggestions(db, { projectId, model, record }) {
  const base = {
    project_id: projectId || PLATFORM_PROJECT_ID,
    payload: record,
    raw_response: null,
    model: model || null,
  };
  const candidates = [...new Set([reflectionSuggestionKind(), 'agent_draft'])];
  for (const kind of candidates) {
    try {
      return createAiSuggestion(db, { ...base, kind });
    } catch {
      // 换下一个 kind 再试；全失败就放弃记录
    }
  }
  return null;
}

/**
 * 造一个「失败沉淀」记录器。任何一条记录失败都不抛异常（记录是副产品，不是主流程）。
 * @param {{ db?: object, projectId?: string, model?: string, recordReflection?: Function, context?: object }} options
 * @returns {(record: object) => object} 返回落库/入内存后的完整记录
 */
export function createReflectionRecorder({ db, projectId, model, recordReflection, context } = {}) {
  return (record) => {
    const full = { ...(context || {}), ...record, created_at: record.created_at || new Date().toISOString() };
    try {
      if (typeof recordReflection === 'function') recordReflection(full);
    } catch {
      // 注入的记录钩子自己出错也不影响主流程
    }
    if (db) {
      try {
        persistToAiSuggestions(db, { projectId, model, record: full });
      } catch {
        // 沉淀失败不影响主流程
      }
    } else {
      pushMemoryRecord(full);
    }
    return full;
  };
}
