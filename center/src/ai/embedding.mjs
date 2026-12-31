// 文本向量化：调用推理服务的 embedding 端点（bge-m3，1024 维）。
//
// 三处共用同一套调用与降级规则：写入领域知识时算向量、存量回填、语义检索时算查询向量。
//
// 配置（环境变量）：
//   SAP_EMBEDDING_BASE_URL   默认 http://models:8001（models 容器里的 bge-m3，vLLM）
//   SAP_EMBEDDING_MODEL      默认 bge-m3
//   SAP_EMBEDDING_TIMEOUT_MS 默认 15000
//
// 降级：服务不可用 / 超时 / 返回异常 → 返回 null（调用方决定跳过或保留旧向量）。
// 不抛错阻塞业务写入——向量是增强，缺了要能退回关键词检索。

const DEFAULT_BASE_URL = 'http://models:8001';
const DEFAULT_MODEL = 'bge-m3';
const DEFAULT_TIMEOUT_MS = 15000;

/** bge-m3 dense 向量维度，必须与 schema 的 vector(1024) 一致。 */
export const EMBEDDING_DIM = 1024;

export function embeddingConfig(env = process.env) {
  const raw = String(env?.SAP_EMBEDDING_BASE_URL ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const timeout = Number(env?.SAP_EMBEDDING_TIMEOUT_MS);
  return {
    baseUrl: raw,
    model: String(env?.SAP_EMBEDDING_MODEL || DEFAULT_MODEL).trim(),
    timeoutMs: Number.isInteger(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
  };
}

/** 向量化是否启用：显式把 base url 设为空串即关闭（测试/离线环境）。 */
export function embeddingEnabled(env = process.env) {
  return Boolean(embeddingConfig(env).baseUrl);
}

function validVector(vector) {
  return Array.isArray(vector) && vector.length === EMBEDDING_DIM && vector.every((n) => Number.isFinite(n));
}

async function requestEmbeddings(inputs, options = {}) {
  const config = options.config ?? embeddingConfig(options.env);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (!config.baseUrl) return null;
  try {
    const response = await fetchImpl(`${config.baseUrl}/v1/embeddings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: config.model, input: inputs }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(config.timeoutMs)
        : undefined,
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const data = Array.isArray(payload?.data) ? payload.data : [];
    if (data.length !== inputs.length) return null;
    const sorted = [...data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const vectors = sorted.map((one) => one.embedding);
    return vectors.every(validVector) ? vectors : null;
  } catch {
    return null;
  }
}

/**
 * 单条文本 → 向量；失败返回 null。
 * @param {string} text
 * @param {{config?: object, env?: object, fetchImpl?: Function}} [options]
 * @returns {Promise<number[]|null>}
 */
export async function embedText(text, options = {}) {
  const input = String(text ?? '').trim();
  if (!input) return null;
  const [vector] = (await requestEmbeddings([input], options)) ?? [null];
  return vector ?? null;
}

/**
 * 批量文本 → 向量数组；失败返回 null（整体失败，不返回半截）。
 * @param {string[]} texts
 * @returns {Promise<number[][]|null>}
 */
export async function embedTexts(texts, options = {}) {
  const inputs = (Array.isArray(texts) ? texts : []).map((one) => String(one ?? '').trim());
  if (inputs.length === 0) return [];
  if (inputs.some((one) => !one)) return null;
  return requestEmbeddings(inputs, options);
}

/** 领域知识的向量化文本：主题 + 陈述 + 依据，三处统一。 */
export function knowledgeEmbeddingText({ topic, statement, rationale } = {}) {
  return [topic, statement, rationale].filter((one) => one && String(one).trim() !== '').join('\n');
}
