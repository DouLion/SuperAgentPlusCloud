// Center HTTP 客户端（T2）：客户端唯一发出请求的地方。
// 零第三方依赖，使用 Node 26 内置 fetch；非 2xx 抛错并携带服务端 error 文本。

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CENTER_URL } from './help.mjs';

/** 接口统一前缀（见 docs/08 §1）；CENTER_URL 只表示 origin。 */
export const API_PREFIX = '/sap-cloud/api';

/** 当前协议版本；与 Center 的 SUPPORTED_PROTOCOL_VERSIONS 对齐。 */
export const PROTOCOL_VERSION = 1;

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** 解析 Center 地址；CENTER_URL 可覆盖，默认 http://127.0.0.1:8787。 */
export function resolveCenterUrl(env = process.env) {
  const raw = env.CENTER_URL || DEFAULT_CENTER_URL;
  return raw.replace(/\/+$/, '');
}

/** manifest 文件名（见 P0 §3.5）。 */
export const PROJECT_MANIFEST_FILE = 'sap.project.json';

let manifestCache = null;

/**
 * 读取仓库根 sap.project.json（Q7：作为默认 project_id 来源）。
 * 文件缺失或非法 JSON 时返回 null；结果按路径缓存。
 * @param {{dir?:string}} [options]
 * @returns {object|null}
 */
export function readProjectManifest(options = {}) {
  const dir = path.resolve(options.dir ?? process.cwd());
  const file = path.join(dir, PROJECT_MANIFEST_FILE);
  if (manifestCache && manifestCache.file === file) return manifestCache.data;
  let data = null;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    data = null;
  }
  manifestCache = { file, data };
  return data;
}

/** 清空 manifest 缓存（测试用）。 */
export function clearProjectManifestCache() {
  manifestCache = null;
}

/** 默认 project_id；manifest 缺失或未关联时返回 null。 */
export function defaultProjectId(options = {}) {
  const manifest = readProjectManifest(options);
  const projectId = manifest && typeof manifest === 'object' ? manifest.project_id : null;
  return typeof projectId === 'string' && projectId ? projectId : null;
}

/**
 * 请求体/查询缺 project_id 时，用 manifest 的默认项目补齐。
 * 已有 project_id 时原样返回，不覆盖显式入参。
 */
function withDefaultProject(payload, options) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  const current = payload.project_id ?? payload.projectId;
  if (current !== undefined && current !== null && current !== '') return payload;
  const fallback = options?.projectId ?? defaultProjectId(options);
  return fallback ? { ...payload, project_id: fallback } : payload;
}

/** 把查询对象编码为 URLSearchParams；空值忽略。 */
function queryString(query) {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/**
 * 发起一次 JSON 请求。
 * @param {string} method
 * @param {string} path
 * @param {object} [body]
 * @param {object} [options] { url, env, fetchImpl }
 * @returns {Promise<any>} 解析后的 JSON
 */
export async function apiRequest(method, path, body, options = {}) {
  const base = options.url || resolveCenterUrl(options.env);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const env = options.env || process.env;

  const init = { method, headers: {} };
  // token 优先级：显式 options.token > 环境变量 SAP_AUTH_TOKEN > 旧名 SAP_TOKEN（迁移期兼容）。
  // 缺失时不发送该头（兼容 legacy 模式）。
  const token = options.token ?? env.SAP_AUTH_TOKEN ?? env.SAP_TOKEN ?? '';
  if (token) init.headers.authorization = `Bearer ${token}`;

  // 协议版本与幂等键：写操作默认生成 command_id，便于超时后查询而不是盲目重试。
  const methodUpper = String(method).toUpperCase();
  init.headers['x-sap-protocol-version'] = String(options.protocolVersion ?? PROTOCOL_VERSION);
  if (WRITE_METHODS.has(methodUpper)) {
    const explicit = options.commandId ?? env.SAP_COMMAND_ID
      ?? body?.command_id ?? body?.commandId;
    init.headers['x-sap-command-id'] = explicit || crypto.randomUUID();
  }

  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetchImpl(`${base}${API_PREFIX}${path}`, init);
  } catch (err) {
    throw new Error(`无法连接 Center（${base}）：${err.message}`);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message = data && data.error ? data.error : `HTTP ${response.status}`;
    const error = new Error(`Center 返回错误（${response.status}）：${message}`);
    // 保留服务端 code（如 CHANGE_IMPACT_UNRESOLVED / INVALID_TRANSITION）供命令层识别。
    if (data && typeof data.code === 'string') error.code = data.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

/** Center 接口封装；所有方法返回 Promise。 */
export const api = {
  healthz: (options) => apiRequest('GET', '/healthz', undefined, options),

  listProjects: (query, options) =>
    apiRequest('GET', `/projects${queryString(query)}`, undefined, options),
  createProject: (input, options) => apiRequest('POST', '/projects', input, options),

  listTrunkItems: (query, options) =>
    apiRequest('GET', `/trunk-items${queryString(withDefaultProject(query, options))}`, undefined, options),
  createTrunkItem: (input, options) =>
    apiRequest('POST', '/trunk-items', withDefaultProject(input, options), options),
  getTrunkItem: (itemId, options) =>
    apiRequest('GET', `/trunk-items/${encodeURIComponent(itemId)}`, undefined, options),
  confirmTrunkItem: (itemId, input, options) =>
    apiRequest('POST', `/trunk-items/${encodeURIComponent(itemId)}/confirm`, input, options),
  retireTrunkItem: (itemId, input, options) =>
    apiRequest('POST', `/trunk-items/${encodeURIComponent(itemId)}/retire`, input, options),

  listRequirements: (query, options) =>
    apiRequest('GET', `/requirements${queryString(withDefaultProject(query, options))}`, undefined, options),
  getRequirement: (requirementId, options) =>
    apiRequest('GET', `/requirements/${encodeURIComponent(requirementId)}`, undefined, options),
  createRequirement: (input, options) =>
    apiRequest('POST', '/requirements', withDefaultProject(input, options), options),

  // 快速改动（P0 §3.4）：一条请求走完需求→评估→决定→任务，低影响通道。
  createQuickChange: (input, options) =>
    apiRequest('POST', '/quick-changes', withDefaultProject(input, options), options),

  listAssessments: (requirementId, options) =>
    apiRequest(
      'GET',
      `/requirements/${encodeURIComponent(requirementId)}/assessments`,
      undefined,
      options,
    ),
  createAssessment: (requirementId, input, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/assessments`,
      input,
      options,
    ),

  listDecisions: (requirementId, options) =>
    apiRequest(
      'GET',
      `/requirements/${encodeURIComponent(requirementId)}/decisions`,
      undefined,
      options,
    ),
  createDecision: (requirementId, input, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/decision`,
      input,
      options,
    ),

  getTimeline: (requirementId, options) =>
    apiRequest(
      'GET',
      `/requirements/${encodeURIComponent(requirementId)}/timeline`,
      undefined,
      options,
    ),

  listTasks: (query, options) =>
    apiRequest('GET', `/tasks${queryString(withDefaultProject(query, options))}`, undefined, options),
  getTask: (taskId, options) =>
    apiRequest('GET', `/tasks/${encodeURIComponent(taskId)}`, undefined, options),
  createTask: (input, options) =>
    apiRequest('POST', '/tasks', withDefaultProject(input, options), options),
  createRequirementTasks: (requirementId, input, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/tasks`,
      input,
      options,
    ),

  claimTask: (taskId, input, options) =>
    apiRequest('POST', `/tasks/${encodeURIComponent(taskId)}/claim`, input, options),
  joinTask: (taskId, input, options) =>
    apiRequest('POST', `/tasks/${encodeURIComponent(taskId)}/join`, input, options),
  releaseTask: (taskId, input, options) =>
    apiRequest('POST', `/tasks/${encodeURIComponent(taskId)}/release`, input, options),
  heartbeatClaim: (claimId, input, options) =>
    apiRequest('POST', `/claims/${encodeURIComponent(claimId)}/heartbeat`, input, options),
  releaseClaim: (claimId, input, options) =>
    apiRequest('POST', `/claims/${encodeURIComponent(claimId)}/release`, input, options),
  sweepLeases: (input, options) => apiRequest('POST', '/leases/sweep', input ?? {}, options),
  listClaims: (taskId, options) =>
    apiRequest('GET', `/tasks/${encodeURIComponent(taskId)}/claims`, undefined, options),

  listSubmissions: (taskId, options) =>
    apiRequest(
      'GET',
      `/tasks/${encodeURIComponent(taskId)}/submissions`,
      undefined,
      options,
    ),
  getSubmission: (submissionId, options) =>
    apiRequest(
      'GET',
      `/submissions/${encodeURIComponent(submissionId)}`,
      undefined,
      options,
    ),
  createSubmission: (taskId, input, options) =>
    apiRequest(
      'POST',
      `/tasks/${encodeURIComponent(taskId)}/submissions`,
      input,
      options,
    ),
  listQuestions: (query, options) =>
    apiRequest('GET', `/questions${queryString(query)}`, undefined, options),
  createQuestion: (input, options) => apiRequest('POST', '/questions', input, options),
  getQuestion: (questionId, options) =>
    apiRequest('GET', `/questions/${encodeURIComponent(questionId)}`, undefined, options),
  addQuestionComment: (questionId, input, options) =>
    apiRequest('POST', `/questions/${encodeURIComponent(questionId)}/comments`, input, options),
  listQuestionComments: (questionId, options) =>
    apiRequest('GET', `/questions/${encodeURIComponent(questionId)}/comments`, undefined, options),
  answerQuestion: (questionId, input, options) =>
    apiRequest('POST', `/questions/${encodeURIComponent(questionId)}/answer`, input, options),
  dropQuestion: (questionId, input, options) =>
    apiRequest('POST', `/questions/${encodeURIComponent(questionId)}/drop`, input, options),
  listReviews: (submissionId, options) =>
    apiRequest(
      'GET',
      `/submissions/${encodeURIComponent(submissionId)}/reviews`,
      undefined,
      options,
    ),
  createReview: (submissionId, input, options) =>
    apiRequest(
      'POST',
      `/submissions/${encodeURIComponent(submissionId)}/review`,
      input,
      options,
    ),

  listTrunkChanges: (query, options) =>
    apiRequest('GET', `/trunk-changes${queryString(query)}`, undefined, options),
  getTrunkChange: (changeId, options) =>
    apiRequest(
      'GET',
      `/trunk-changes/${encodeURIComponent(changeId)}`,
      undefined,
      options,
    ),
  createTrunkChange: (input, options) => apiRequest('POST', '/trunk-changes', input, options),
  confirmTrunkChange: (changeId, input, options) =>
    apiRequest(
      'POST',
      `/trunk-changes/${encodeURIComponent(changeId)}/confirm`,
      input,
      options,
    ),
  activateTrunkChange: (changeId, input, options) =>
    apiRequest(
      'POST',
      `/trunk-changes/${encodeURIComponent(changeId)}/activate`,
      input,
      options,
    ),
  closeTrunkChange: (changeId, options) =>
    apiRequest(
      'POST',
      `/trunk-changes/${encodeURIComponent(changeId)}/close`,
      undefined,
      options,
    ),
  addImpactItem: (changeId, input, options) =>
    apiRequest(
      'POST',
      `/trunk-changes/${encodeURIComponent(changeId)}/impacts`,
      input,
      options,
    ),
  listImpactItems: (changeId, options) =>
    apiRequest(
      'GET',
      `/trunk-changes/${encodeURIComponent(changeId)}/impacts`,
      undefined,
      options,
    ),
  updateImpactItem: (impactItemId, patch, options) =>
    apiRequest(
      'PATCH',
      `/impact-items/${encodeURIComponent(impactItemId)}`,
      patch,
      options,
    ),

  // AI 建议（T8）：只读/生成建议，不改变业务状态。
  getAiHealth: (options) => apiRequest('GET', '/ai/health', undefined, options),
  adviseRequirement: (requirementId, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/advice`,
      {},
      options,
    ),
  planRequirement: (requirementId, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/plan`,
      {},
      options,
    ),

  // 判断点（方向性需求逐条裁决）
  listJudgments: (requirementId, options) =>
    apiRequest(
      'GET',
      `/requirements/${encodeURIComponent(requirementId)}/judgments`,
      undefined,
      options,
    ),
  addJudgments: (requirementId, input, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/judgments`,
      input,
      options,
    ),
  judgePoint: (judgmentId, input, options) =>
    apiRequest(
      'POST',
      `/judgment-points/${encodeURIComponent(judgmentId)}/judge`,
      input,
      options,
    ),
  deleteJudgment: (judgmentId, options) =>
    apiRequest('DELETE', `/judgment-points/${encodeURIComponent(judgmentId)}`, undefined, options),
  judgmentDrafts: (requirementId, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/judgment-drafts`,
      {},
      options,
    ),
  adoptJudgments: (suggestionId, input = {}, options) =>
    apiRequest(
      'POST',
      `/ai/suggestions/${encodeURIComponent(suggestionId)}/adopt-judgments`,
      input,
      options,
    ),
  taskCoverage: (requirementId, options) =>
    apiRequest(
      'GET',
      `/requirements/${encodeURIComponent(requirementId)}/task-coverage`,
      undefined,
      options,
    ),
  adviseTrunkChange: (changeId, options) =>
    apiRequest(
      'POST',
      `/trunk-changes/${encodeURIComponent(changeId)}/advice`,
      {},
      options,
    ),
  listAiSuggestions: (query, options) =>
    apiRequest('GET', `/ai/suggestions${queryString(query)}`, undefined, options),
  orchestrateRequirement: (requirementId, input = {}, options) =>
    apiRequest(
      'POST',
      `/requirements/${encodeURIComponent(requirementId)}/orchestrate`,
      input,
      options,
    ),
  adoptOrchestration: (suggestionId, input, options) =>
    apiRequest(
      'POST',
      `/ai/suggestions/${encodeURIComponent(suggestionId)}/adopt-orchestration`,
      input,
      options,
    ),

  // 身份与授权（P1）
  createActor: (input, options) => apiRequest('POST', '/actors', input, options),
  listActors: (query, options) =>
    apiRequest('GET', `/actors${queryString(query)}`, undefined, options),
  getActor: (id, options) => apiRequest('GET', `/actors/${encodeURIComponent(id)}`, undefined, options),
  disableActor: (id, input, options) =>
    apiRequest('POST', `/actors/${encodeURIComponent(id)}/disable`, input, options),
  issueCredential: (id, input, options) =>
    apiRequest('POST', `/actors/${encodeURIComponent(id)}/credentials`, input, options),
  revokeCredential: (id, options) =>
    apiRequest('DELETE', `/credentials/${encodeURIComponent(id)}`, undefined, options),
  createDelegation: (input, options) => apiRequest('POST', '/delegations', input, options),
  listDelegations: (query, options) =>
    apiRequest('GET', `/delegations${queryString(query)}`, undefined, options),
  revokeDelegation: (id, input, options) =>
    apiRequest('POST', `/delegations/${encodeURIComponent(id)}/revoke`, input, options),
  listMembers: (projectId, options) =>
    apiRequest('GET', `/projects/${encodeURIComponent(projectId)}/members`, undefined, options),
  addMember: (projectId, input, options) =>
    apiRequest('POST', `/projects/${encodeURIComponent(projectId)}/members`, input, options),

  listConventionPacks: (query, options) =>
    apiRequest('GET', `/convention-packs${queryString(query)}`, undefined, options),
  getConventionPack: (id, options) =>
    apiRequest('GET', `/convention-packs/${encodeURIComponent(id)}`, undefined, options),
  createConventionPack: (input, options) =>
    apiRequest('POST', '/convention-packs', input, options),
  activateConventionPack: (id, input, options) =>
    apiRequest('POST', `/convention-packs/${encodeURIComponent(id)}/activate`, input, options),
  retireConventionPack: (id, input, options) =>
    apiRequest('POST', `/convention-packs/${encodeURIComponent(id)}/retire`, input, options),
  importConventionPack: (id, input, options) =>
    apiRequest('POST', `/convention-packs/${encodeURIComponent(id)}/import`, input, options),

  listWorkflowTemplates: (query, options) =>
    apiRequest('GET', `/workflow-templates${queryString(query)}`, undefined, options),
  getWorkflowTemplate: (id, options) =>
    apiRequest('GET', `/workflow-templates/${encodeURIComponent(id)}`, undefined, options),
  createWorkflowTemplate: (input, options) =>
    apiRequest('POST', '/workflow-templates', input, options),
  activateWorkflowTemplate: (id, input, options) =>
    apiRequest('POST', `/workflow-templates/${encodeURIComponent(id)}/activate`, input, options),
  retireWorkflowTemplate: (id, input, options) =>
    apiRequest('POST', `/workflow-templates/${encodeURIComponent(id)}/retire`, input, options),
  seedWorkflowTemplates: (input = {}, options) =>
    apiRequest('POST', '/workflow-templates/seed', input, options),

  listArtifacts: (query, options) =>
    apiRequest('GET', `/artifacts${queryString(query)}`, undefined, options),
  getArtifact: (id, options) =>
    apiRequest('GET', `/artifacts/${encodeURIComponent(id)}`, undefined, options),
  createArtifact: (input, options) => apiRequest('POST', '/artifacts', input, options),
  validateArtifact: (id, options) =>
    apiRequest('GET', `/artifacts/${encodeURIComponent(id)}/validate`, undefined, options),
  publishArtifact: (id, input, options) =>
    apiRequest('POST', `/artifacts/${encodeURIComponent(id)}/publish`, input, options),
  retireArtifact: (id, input, options) =>
    apiRequest('POST', `/artifacts/${encodeURIComponent(id)}/retire`, input, options),

  // 协议层（P3）：未知结果查询与事件投递。
  getCommandResult: (id, options) =>
    apiRequest('GET', `/command-results/${encodeURIComponent(id)}`, undefined, options),
  listOutbox: (query, options) =>
    apiRequest('GET', `/outbox${queryString(query)}`, undefined, options),
  dispatchOutbox: (input = {}, options) => apiRequest('POST', '/outbox/dispatch', input, options),

  // 能力（P4）：只影响推荐，不产生授权。
  listCapabilities: (actorId, options) =>
    apiRequest('GET', `/actors/${encodeURIComponent(actorId)}/capabilities`, undefined, options),
  setCapability: (actorId, input, options) =>
    apiRequest('POST', `/actors/${encodeURIComponent(actorId)}/capabilities`, input, options),

  // 任务上下文与候选（P4）
  getTaskContext: (taskId, options) =>
    apiRequest('GET', `/tasks/${encodeURIComponent(taskId)}/context`, undefined, options),
  listTaskCandidates: (taskId, options) =>
    apiRequest('GET', `/tasks/${encodeURIComponent(taskId)}/candidates`, undefined, options),

  // 观测（P5）：只读，不改变业务状态。
  observabilityActors: (options) =>
    apiRequest('GET', '/observability/actors', undefined, options),
  observabilityStuck: (query, options) =>
    apiRequest('GET', `/observability/stuck${queryString(query)}`, undefined, options),
  observabilityStats: (query, options) =>
    apiRequest('GET', `/observability/stats${queryString(query)}`, undefined, options),

  // Agent 接入（P4）：拉取为主，claim/heartbeat/deliver/release。
  agentInbox: (query, options) =>
    apiRequest('GET', `/agent/inbox${queryString(query)}`, undefined, options),
  agentClaim: (input, options) => apiRequest('POST', '/agent/claim', input, options),
  agentHeartbeat: (input, options) => apiRequest('POST', '/agent/heartbeat', input, options),
  agentDeliver: (input, options) => apiRequest('POST', '/agent/deliver', input, options),
  agentRelease: (input, options) => apiRequest('POST', '/agent/release', input, options),

  // 材料与提取（C 枝）
  createMaterial: (input, options) => apiRequest('POST', '/materials', input, options),
  listMaterials: (query, options) =>
    apiRequest('GET', `/materials${queryString(query)}`, undefined, options),
  getMaterial: (materialId, options) =>
    apiRequest('GET', `/materials/${encodeURIComponent(materialId)}`, undefined, options),
  extractMaterial: (materialId, input = {}, options) =>
    apiRequest('POST', `/materials/${encodeURIComponent(materialId)}/extract`, input, options),
  listExtractions: (query, options) =>
    apiRequest('GET', `/material-extractions${queryString(query)}`, undefined, options),
  acceptExtraction: (extractionId, input, options) =>
    apiRequest('POST', `/material-extractions/${encodeURIComponent(extractionId)}/accept`, input, options),
  rejectExtraction: (extractionId, input, options) =>
    apiRequest('POST', `/material-extractions/${encodeURIComponent(extractionId)}/reject`, input, options),

  // 通知（E 枝）：提醒不改变业务状态。
  listNotifications: (query, options) =>
    apiRequest('GET', `/notifications${queryString(query)}`, undefined, options),
  unreadNotificationCount: (query, options) =>
    apiRequest('GET', `/notifications/unread-count${queryString(query)}`, undefined, options),
  readNotification: (notificationId, input, options) =>
    apiRequest('POST', `/notifications/${encodeURIComponent(notificationId)}/read`, input, options),
  readAllNotifications: (input, options) =>
    apiRequest('POST', '/notifications/read-all', input, options),
  scanNotifications: (input, options) => apiRequest('POST', '/notifications/scan', input, options),
  listNotificationPrefs: (query, options) =>
    apiRequest('GET', `/notification-prefs${queryString(query)}`, undefined, options),
  saveNotificationPrefs: (input, options) =>
    apiRequest('PUT', '/notification-prefs', input, options),

  // 运行可靠性（E 枝）
  createBackup: (input, options) => apiRequest('POST', '/admin/backup', input, options),
  verifyBackup: (query, options) =>
    apiRequest('GET', `/admin/backup/verify${queryString(query)}`, undefined, options),
  adminHealth: (options) => apiRequest('GET', '/admin/health', undefined, options),

  // 外部工具只读适配（G 枝）：事实只作证据，不改变任务状态。
  createFact: (source, input, options) =>
    apiRequest('POST', `/integrations/${encodeURIComponent(source)}/facts`, input, options),
  listRepositories: (projectId, query, options) =>
    apiRequest('GET', `/projects/${encodeURIComponent(projectId)}/repositories${queryString(query)}`, undefined, options),
  createRepository: (projectId, input, options) =>
    apiRequest('POST', `/projects/${encodeURIComponent(projectId)}/repositories`, input, options),
  getRepository: (repositoryId, options) =>
    apiRequest('GET', `/repositories/${encodeURIComponent(repositoryId)}`, undefined, options),
  updateRepository: (repositoryId, patch, options) =>
    apiRequest('PATCH', `/repositories/${encodeURIComponent(repositoryId)}`, patch, options),
  archiveRepository: (repositoryId, input, options) =>
    apiRequest('POST', `/repositories/${encodeURIComponent(repositoryId)}/archive`, input, options),
  listRepositoryFacts: (repositoryId, query, options) =>
    apiRequest('GET', `/repositories/${encodeURIComponent(repositoryId)}/facts${queryString(query)}`, undefined, options),
  syncRepository: (repositoryId, input, options) =>
    apiRequest('POST', `/repositories/${encodeURIComponent(repositoryId)}/sync`, input, options),
  listRepositoryCommits: (repositoryId, query, options) =>
    apiRequest('GET', `/repositories/${encodeURIComponent(repositoryId)}/commits${queryString(query)}`, undefined, options),
  verifySubmissionCommits: (submissionId, options) =>
    apiRequest('POST', `/submissions/${encodeURIComponent(submissionId)}/verify-commits`, {}, options),
  listFacts: (query, options) =>
    apiRequest('GET', `/integrations/facts${queryString(query)}`, undefined, options),
  getFact: (factId, options) =>
    apiRequest('GET', `/integrations/facts/${encodeURIComponent(factId)}`, undefined, options),
  linkTaskFacts: (taskId, input, options) =>
    apiRequest('POST', `/tasks/${encodeURIComponent(taskId)}/link-facts`, input, options),
  listTaskFacts: (taskId, options) =>
    apiRequest('GET', `/tasks/${encodeURIComponent(taskId)}/facts`, undefined, options),
  createSubscription: (input, options) =>
    apiRequest('POST', '/outbox/subscriptions', input, options),
  listSubscriptions: (query, options) =>
    apiRequest('GET', `/outbox/subscriptions${queryString(query)}`, undefined, options),
  deleteSubscription: (subscriptionId, options) =>
    apiRequest('DELETE', `/outbox/subscriptions/${encodeURIComponent(subscriptionId)}`, undefined, options),
};
