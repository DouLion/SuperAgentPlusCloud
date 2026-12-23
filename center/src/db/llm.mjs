// LLM 多模型管理：配置多个模型，并指定当前使用哪一个。
// 设计依据：负责人要求「允许配置多个模型，以及当前使用哪个模型」。

// LLM 模型是运行时配置，不属于业务对象：不写 definition_events（其 object_type 有 CHECK 约束），
// 变更历史由「谁在什么时候把哪个模型设为当前」的页面操作与 git 记录承担。
import { codedError, newId, nowIso, pick } from './json.mjs';

const PROVIDERS = ['openai', 'deepseek', 'anthropic', 'ollama', 'other'];
const STATUSES = ['active', 'disabled'];

/** 只暴露脱敏后的 api_key：保留前 6 位与长度，中间打码。 */
export function maskApiKey(value) {
  const text = String(value ?? '');
  if (!text) return '';
  if (text.length <= 10) return `${text.slice(0, 2)}***`;
  return `${text.slice(0, 6)}***${text.slice(-4)}`;
}

function parseRow(row, { reveal = false } = {}) {
  if (!row) return null;
  const { api_key: apiKey, ...rest } = row;
  return {
    ...rest,
    is_default: Boolean(row.is_default),
    api_key_masked: maskApiKey(apiKey),
    has_api_key: Boolean(apiKey),
    ...(reveal ? { api_key: apiKey } : {}),
  };
}

function requireModel(db, modelId) {
  const row = db.prepare('SELECT * FROM llm_models WHERE model_id = ?').get(modelId);
  if (!row) throw codedError('LLM_MODEL_NOT_FOUND', `模型不存在：${modelId}`, 404);
  return row;
}

function normalizeUrl(value) {
  const text = String(value ?? '').trim().replace(/\/+$/, '');
  if (!text) throw codedError('LLM_BASE_URL_REQUIRED', 'base_url 不能为空', 400);
  if (!/^https?:\/\//i.test(text)) {
    throw codedError('LLM_BASE_URL_INVALID', 'base_url 必须以 http:// 或 https:// 开头', 400);
  }
  return text;
}

export function listLlmModels(db, query = {}) {
  const status = pick(query, 'status');
  const where = status ? 'WHERE status = ?' : '';
  const params = status ? [status] : [];
  return db.prepare(`SELECT * FROM llm_models ${where}
    ORDER BY is_default DESC, created_at ASC`).all(...params).map((row) => parseRow(row));
}

export function getLlmModel(db, modelId, options = {}) {
  // options.reveal=true 时返回真实 api_key（只有中转站转发用得到）
  return parseRow(db.prepare('SELECT * FROM llm_models WHERE model_id = ?').get(modelId), options);
}

/** 按模型名取（中转站按客户端传的 model 名找配置），默认脱敏。 */
export function findLlmModelByName(db, name, options = {}) {
  const row = db.prepare('SELECT * FROM llm_models WHERE name = ?').get(String(name ?? '').trim());
  return parseRow(row, options);
}

export function getDefaultLlmModel(db) {
  const row = db.prepare(
    "SELECT * FROM llm_models WHERE is_default = 1 AND status = 'active' ORDER BY updated_at DESC LIMIT 1",
  ).get();
  return parseRow(row);
}

/** 内部用：返回含 api_key 明文的当前模型，只给运行时加载，不进 HTTP 响应。 */
export function getDefaultLlmModelWithSecret(db) {
  const row = db.prepare(
    "SELECT * FROM llm_models WHERE is_default = 1 AND status = 'active' ORDER BY updated_at DESC LIMIT 1",
  ).get();
  return parseRow(row, { reveal: true });
}

export function createLlmModel(db, input = {}) {
  const name = String(pick(input, 'name') ?? '').trim();
  if (!name) throw codedError('LLM_NAME_REQUIRED', 'name 不能为空', 400);
  const model = String(pick(input, 'model') ?? '').trim();
  if (!model) throw codedError('LLM_MODEL_NAME_REQUIRED', 'model 不能为空', 400);
  const baseUrl = normalizeUrl(pick(input, 'base_url', 'baseUrl'));
  const provider = pick(input, 'provider') ?? 'other';
  if (!PROVIDERS.includes(provider)) {
    throw codedError('LLM_PROVIDER_INVALID', `非法的 provider：${provider}`, 400);
  }
  const apiKey = pick(input, 'api_key', 'apiKey');
  if (apiKey !== undefined && apiKey !== null && typeof apiKey !== 'string') {
    throw codedError('LLM_API_KEY_INVALID', 'api_key 必须是字符串', 400);
  }

  const modelId = pick(input, 'model_id', 'modelId') ?? newId('llm');
  const now = nowIso();
  const makeDefault = pick(input, 'is_default', 'isDefault') === true;

  db.exec('BEGIN');
  try {
    if (makeDefault) db.prepare('UPDATE llm_models SET is_default = 0').run();
    db.prepare(`INSERT INTO llm_models (
      model_id, name, provider, base_url, api_key, model, is_default, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`).run(
      modelId, name, provider, baseUrl, apiKey ?? null, model, makeDefault ? 1 : 0, now, now,
    );
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return getLlmModel(db, modelId);
}

export function updateLlmModel(db, modelId, patch = {}) {
  const existing = requireModel(db, modelId);
  const name = pick(patch, 'name');
  const model = pick(patch, 'model');
  const provider = pick(patch, 'provider');
  if (provider !== undefined && !PROVIDERS.includes(provider)) {
    throw codedError('LLM_PROVIDER_INVALID', `非法的 provider：${provider}`, 400);
  }
  const status = pick(patch, 'status');
  if (status !== undefined && !STATUSES.includes(status)) {
    throw codedError('LLM_STATUS_INVALID', `非法的状态：${status}`, 400);
  }
  const apiKey = pick(patch, 'api_key', 'apiKey');
  const makeDefault = pick(patch, 'is_default', 'isDefault');

  const next = {
    name: name === undefined ? existing.name : String(name).trim(),
    provider: provider ?? existing.provider,
    base_url: pick(patch, 'base_url', 'baseUrl') === undefined
      ? existing.base_url
      : normalizeUrl(pick(patch, 'base_url', 'baseUrl')),
    api_key: apiKey === undefined || apiKey === null || apiKey === '' ? existing.api_key : String(apiKey),
    model: model === undefined ? existing.model : String(model).trim(),
    status: status ?? existing.status,
    updated_at: nowIso(),
  };
  if (!next.name) throw codedError('LLM_NAME_REQUIRED', 'name 不能为空', 400);
  if (!next.model) throw codedError('LLM_MODEL_NAME_REQUIRED', 'model 不能为空', 400);

  db.exec('BEGIN');
  try {
    if (makeDefault === true) db.prepare('UPDATE llm_models SET is_default = 0').run();
    db.prepare(`UPDATE llm_models SET
      name = ?, provider = ?, base_url = ?, api_key = ?, model = ?, status = ?,
      is_default = CASE WHEN ? = 1 THEN 1 WHEN ? = 0 THEN 0 ELSE is_default END,
      updated_at = ?
      WHERE model_id = ?`).run(
      next.name, next.provider, next.base_url, next.api_key, next.model, next.status,
      makeDefault === true ? 1 : 0, makeDefault === false ? 0 : -1,
      next.updated_at, modelId,
    );
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return getLlmModel(db, modelId);
}

/** 设为当前模型；同一时刻只有一个 is_default。 */
export function activateLlmModel(db, modelId, patch = {}) {
  const existing = requireModel(db, modelId);
  if (existing.status !== 'active') {
    throw codedError('LLM_MODEL_DISABLED', '已停用的模型不能设为当前模型', 409);
  }
  const now = nowIso();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE llm_models SET is_default = 0, updated_at = ? WHERE is_default = 1').run(now);
    db.prepare('UPDATE llm_models SET is_default = 1, updated_at = ? WHERE model_id = ?').run(now, modelId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return getLlmModel(db, modelId);
}

export function deleteLlmModel(db, modelId, patch = {}) {
  const existing = requireModel(db, modelId);
  db.prepare('DELETE FROM llm_models WHERE model_id = ?').run(modelId);
  return { deleted: true, model_id: modelId };
}

export { PROVIDERS as LLM_PROVIDERS, STATUSES as LLM_STATUSES };
