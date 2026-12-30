// 前端统一 HTTP 封装：BASE 只表示 origin（VITE_CENTER_URL），接口统一加 /sap-cloud/api 前缀。
// 非 2xx 抛出带服务端 error/code 的错误；网络失败抛「结果待核对，请重试」。

const BASE = (import.meta.env.VITE_CENTER_URL || '').replace(/\/+$/, '');
const API_PREFIX = '/sap-cloud/api';
const TOKEN_KEY = 'sap.token';
const TOKEN_EXPIRES_KEY = 'sap.token.expires_at';
// 剩余有效期小于 1 小时就提前续期，避免请求发出去之后才过期。
const REFRESH_AHEAD_MS = 60 * 60 * 1000;

/** 读取面板保存的访问令牌（用于需要人员签署/身份管理的动作）。 */
export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

/** 读取令牌的到期时间（ISO 8601）；老登录态没存过就是空串，此时不做自动续期。 */
export function getTokenExpiresAt() {
  try {
    return localStorage.getItem(TOKEN_EXPIRES_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * 保存或清除访问令牌；空值表示匿名。
 * 同时存到期时间：登录返回的 credential.expires_at 要落库，静默续期才知道该不该换。
 */
export function setToken(token, expiresAt = '') {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    if (token && expiresAt) localStorage.setItem(TOKEN_EXPIRES_KEY, expiresAt);
    else localStorage.removeItem(TOKEN_EXPIRES_KEY);
  } catch {
    // 隐私模式下不可写，忽略即可。
  }
}

/** 清掉本地登录态并跳登录页（401 与续期失败共用）。 */
function logoutToLogin() {
  setToken('');
  try {
    localStorage.removeItem('sap.identity');
  } catch {
    // 隐私模式下不可写，忽略
  }
  if (typeof window !== 'undefined' && !window.location.pathname.endsWith('/login')) {
    window.location.assign('/sap-cloud/login');
  }
}

/** 到期时间是否在续期窗口内（剩余不足 1 小时，含已过期）。 */
function needsRefresh(expiresAt) {
  const expires = Date.parse(expiresAt || '');
  if (!Number.isFinite(expires)) return false;
  return expires - Date.now() < REFRESH_AHEAD_MS;
}

let refreshPromise = null;

/**
 * 静默续期：用当前 token 调 /auth/refresh 换新。并发请求共用同一次续期。
 * 续期本身失败分两种：网络问题只是暂时代价，保留旧 token 让本次请求自己报错；
 * 服务端 401（过期超 7 天、被撤销、主体停用）则只能重新登录。
 */
function refreshSession(token) {
  return fetch(`${BASE}${API_PREFIX}/auth/refresh`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ token }),
  })
    .then(async (response) => {
      if (!response.ok) {
        logoutToLogin();
        const error = new Error('登录已过期，请重新登录');
        error.status = 401;
        error.code = 'AUTH_REFRESH_FAILED';
        throw error;
      }
      const data = await response.json().catch(() => null);
      if (!data || !data.token) {
        const error = new Error('续期没有返回新 token，请重新登录');
        error.status = 401;
        error.code = 'AUTH_REFRESH_FAILED';
        throw error;
      }
      setToken(data.token, data.credential?.expires_at ?? '');
      return data.token;
    })
    .catch((err) => {
      if (err && err.status === 401) throw err;
      // 网络异常：不踢下线，继续用旧 token 发请求
      return token;
    });
}

/** 取当前可用的 token；在续期窗口内先换新再返回。 */
function currentToken() {
  const token = getToken();
  if (!token || !needsRefresh(getTokenExpiresAt())) return Promise.resolve(token);
  if (!refreshPromise) {
    refreshPromise = refreshSession(token).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}


/** 把查询对象编码为 querystring；空值忽略。 */
function queryString(query) {  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/**
 * 打开一个流式响应（SSE）。EventSource 带不了 Authorization 头，只能用 fetch。
 * 调用方自己读 body、自己 abort。
 */
export async function openStream(path, { signal } = {}) {
  const headers = {};
  const token = await currentToken();
  if (token) headers.authorization = `Bearer ${token}`;
  return fetch(`${BASE}${API_PREFIX}${path}`, { headers, signal });
}

/** 发起一次 JSON 请求。 */
async function request(method, path, body) {  const init = { method, headers: {} };
  const token = await currentToken();
  if (token) init.headers.authorization = `Bearer ${token}`;
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${BASE}${API_PREFIX}${path}`, init);
  } catch (err) {
    const error = new Error(`无法连接 Center，结果待核对，请重试（${err.message}）`);
    error.code = 'NETWORK_ERROR';
    throw error;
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
    // token 失效/缺失：清掉本地登录态并回登录页，避免页面反复报「需要登录」
    if (response.status === 401 && getToken()) {
      logoutToLogin();
    }
    const message = data && data.error ? data.error : `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    if (data && typeof data.code === 'string') error.code = data.code;
    // 服务端附带的计数等信息（如删除项目时的 counts）留给调用方判断，不塞进 message。
    if (data && typeof data === 'object') error.payload = data;
    throw error;
  }
  return data;
}

/** P5 反馈统计：GET /feedback/stats（getFeedbackStats 与 feedbackStats 同一实现）。 */
const feedbackStatsRequest = (query) => request('GET', `/feedback/stats${queryString(query)}`);

/** Center 接口封装；与 client/src/api.mjs 保持同一语义。 */
export const api = {
  healthz: () => request('GET', '/healthz'),

  // 设置向导与配置（T10）
  setupStatus: () => request('GET', '/setup/status'),
  initSetup: (input) => request('POST', '/setup/init', input),
  updateSetup: (input) => request('POST', '/setup', input),

  listProjects: (query) => request('GET', `/projects${queryString(query)}`),
  createProject: (input) => request('POST', '/projects', input),
  getProject: (id) => request('GET', `/projects/${encodeURIComponent(id)}`),
  // P3 §3：只改 review_sla_hours（整数 1–720，null 恢复默认 24）；返回完整 project 行
  // + sla_effective_hours / sla_source。错误码 PROJECT_NOT_FOUND / PROJECT_SLA_INVALID。
  updateProject: (id, input) =>
    request('PATCH', `/projects/${encodeURIComponent(id)}`, input),
  // 物理删除：默认只删「没有需求/任务/主干条目」的项目，否则 409 PROJECT_NOT_EMPTY。
  // 连带删除传 { force: '1', confirm: 项目名 }，会一并删掉项目里所有记录（不可恢复）。
  deleteProject: (id, query) =>
    request('DELETE', `/projects/${encodeURIComponent(id)}${queryString(query)}`),

  listTrunkItems: (query) => request('GET', `/trunk-items${queryString(query)}`),
  createTrunkItem: (input) => request('POST', '/trunk-items', input),
  getTrunkItem: (id) => request('GET', `/trunk-items/${encodeURIComponent(id)}`),
  confirmTrunkItem: (id, input) =>
    request('POST', `/trunk-items/${encodeURIComponent(id)}/confirm`, input),
  retireTrunkItem: (id, input) =>
    request('POST', `/trunk-items/${encodeURIComponent(id)}/retire`, input),
  deleteTrunkItem: (id) => request('DELETE', `/trunk-items/${encodeURIComponent(id)}`),

  listRequirements: (query) => request('GET', `/requirements${queryString(query)}`),
  createRequirement: (input) => request('POST', '/requirements', input),
  getRequirement: (id) => request('GET', `/requirements/${encodeURIComponent(id)}`),
  updateRequirement: (id, input) =>
    request('PATCH', `/requirements/${encodeURIComponent(id)}`, input),
  listAssessments: (id) =>
    request('GET', `/requirements/${encodeURIComponent(id)}/assessments`),
  createAssessment: (id, input) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/assessments`, input),
  listDecisions: (id) =>
    request('GET', `/requirements/${encodeURIComponent(id)}/decisions`),
  createDecision: (id, input) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/decision`, input),
  getRequirementTimeline: (id) =>
    request('GET', `/requirements/${encodeURIComponent(id)}/timeline`),
  createRequirementTasks: (id, input) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/tasks`, input),

  listTasks: (query) => request('GET', `/tasks${queryString(query)}`),
  createTask: (input) => request('POST', '/tasks', input),
  getTask: (id) => request('GET', `/tasks/${encodeURIComponent(id)}`),
  updateTaskSimple: (id, input) => request('PATCH', `/tasks/${encodeURIComponent(id)}`, input),
  assignTask: (id, input) => request('POST', `/tasks/${encodeURIComponent(id)}/assign`, input),
  batchAssignTasks: (input) => request('POST', '/tasks/batch-assign', input),
  getTaskAttribution: (id) => request('GET', `/tasks/${encodeURIComponent(id)}/attribution`),
  getTaskAttributions: (taskIds) => request('POST', '/tasks/attribution', { task_ids: taskIds }),
  claimTask: (id, input) => request('POST', `/tasks/${encodeURIComponent(id)}/claim`, input),
  releaseTask: (id, input) =>
    request('POST', `/tasks/${encodeURIComponent(id)}/release`, input),
  listClaims: (id) => request('GET', `/tasks/${encodeURIComponent(id)}/claims`),
  heartbeatClaim: (claimId, input) =>
    request('POST', `/claims/${encodeURIComponent(claimId)}/heartbeat`, input),
  releaseClaim: (claimId, input) =>
    request('POST', `/claims/${encodeURIComponent(claimId)}/release`, input),
  joinTask: (id, input) => request('POST', `/tasks/${encodeURIComponent(id)}/join`, input),
  getTaskContext: (id) => request('GET', `/tasks/${encodeURIComponent(id)}/context`),
  listTaskCandidates: (id) => request('GET', `/tasks/${encodeURIComponent(id)}/candidates`),

  // 身份与能力（P1/P4）
  listActors: (query) => request('GET', `/actors${queryString(query)}`),
  createActor: (input) => request('POST', '/actors', input),
  getActor: (id) => request('GET', `/actors/${encodeURIComponent(id)}`),
  disableActor: (id, input) => request('POST', `/actors/${encodeURIComponent(id)}/disable`, input),
  enableActor: (id, input) => request('POST', `/actors/${encodeURIComponent(id)}/enable`, input),
  promoteActor: (id, input) => request('POST', `/actors/${encodeURIComponent(id)}/promote`, input),
  demoteActor: (id, input) => request('POST', `/actors/${encodeURIComponent(id)}/demote`, input),
  listCredentials: (id) => request('GET', `/actors/${encodeURIComponent(id)}/credentials`),
  issueCredential: (id, input) =>
    request('POST', `/actors/${encodeURIComponent(id)}/credentials`, input),
  revokeCredential: (id, input) =>
    request('DELETE', `/credentials/${encodeURIComponent(id)}`, input),
  // 换码：该主体所有旧码立即失效，返回新码（明文只出现一次）。
  rotateCredential: (id, input) =>
    request('POST', `/actors/${encodeURIComponent(id)}/credentials/rotate`, input),
  // 当前身份：主体 + 项目角色；未认证返回 401。
  authMe: () => request('GET', '/auth/me'),
  /**
   * 登录。标识以 sap_ 开头按授权码登录（成员），否则按账号密码（管理员）。
   * 两种方式都拿到 24 小时短期 token：token 与到期时间一起落 localStorage，
   * 之后由 request() 在剩余不足 1 小时时静默续期。
   */
  login: async (identifier, password) => {
    const name = String(identifier ?? '').trim();
    const payload = name.startsWith('sap_') ? { token: name } : { username: name, password };
    const result = await request('POST', '/auth/login', payload);
    setToken(result.token, result.credential?.expires_at ?? '');
    return result;
  },
  // 成员管理分页查询：keyword/status/type/role/project_id/credential + page/page_size。
  listMembers: (query) => request('GET', `/members${queryString(query)}`),
  updateActor: (id, input) => request('PATCH', `/actors/${encodeURIComponent(id)}`, input),

  // LLM 多模型：配置多个模型，指定当前使用哪一个。
  listLlmModels: () => request('GET', '/llm/models'),
  createLlmModel: (input) => request('POST', '/llm/models', input),
  updateLlmModel: (id, input) =>
    request('PATCH', `/llm/models/${encodeURIComponent(id)}`, input),
  activateLlmModel: (id) =>
    request('POST', `/llm/models/${encodeURIComponent(id)}/activate`, {}),
  deleteLlmModel: (id) =>
    request('DELETE', `/llm/models/${encodeURIComponent(id)}`, {}),
  getActiveLlm: () => request('GET', '/llm/active'),

  // 模型授权：限制成员能用哪些模型。写操作管理员专属；成员读自己的可用模型。
  // 授权列表每行带 actor_name / model_name；授权本身幂等（重复授权返回原记录）。
  listModelGrants: (query) => request('GET', `/llm/grants${queryString(query)}`),
  grantModel: (input) => request('POST', '/llm/grants', input),
  revokeGrant: (modelId, actorId) =>
    request(
      'DELETE',
      `/llm/grants/${encodeURIComponent(modelId)}/${encodeURIComponent(actorId)}`,
    ),
  // 当前登录者可用模型：管理员拿全部，普通成员只拿被授权的。
  listMyModels: () => request('GET', '/llm/grants/mine'),

  // 成员内网 IP 白名单：登记/删除管理员专属；同一成员最多 2 个（ACTOR_IP_LIMIT）。
  // 每行带 display_name / org；重复登记同一 IP 幂等。
  listActorIps: (query) => request('GET', `/actor-ips${queryString(query)}`),
  addActorIp: (input) => request('POST', '/actor-ips', input),
  removeActorIp: (id) => request('DELETE', `/actor-ips/${encodeURIComponent(id)}`),
  // 中转站调用统计：按成员 / 模型聚合调用次数、token 数与最近调用时间。days 省略=全部。
  getLlmUsage: (query) => request('GET', `/llm/usage${queryString(query)}`),
  // 中转站转发前核对来源 IP：未登记过的成员首次自动登记，之后非白名单返回 allowed=false。
  checkLlmUsageIp: (input) => request('POST', '/llm/usage/check', input),
  listDelegations: (query) => request('GET', `/delegations${queryString(query)}`),
  createDelegation: (input) => request('POST', '/delegations', input),
  revokeDelegation: (id, input) =>
    request('POST', `/delegations/${encodeURIComponent(id)}/revoke`, input),
  listCapabilities: (id) => request('GET', `/actors/${encodeURIComponent(id)}/capabilities`),
  setCapability: (id, input) =>
    request('POST', `/actors/${encodeURIComponent(id)}/capabilities`, input),
  // 项目成员（注意：全局成员是上面的 listMembers，两者不能同名，否则后者会覆盖前者）
  listProjectMembers: (projectId) =>
    request('GET', `/projects/${encodeURIComponent(projectId)}/members`),
  addMember: (projectId, input) =>
    request('POST', `/projects/${encodeURIComponent(projectId)}/members`, input),
  // P4 §3：移除项目成员（只删成员关系，不删 actor/任务/评审历史）。
  // 返回 { removed: true, project_id, actor_id }；成员不存在 404 MEMBER_NOT_FOUND。
  removeMember: (projectId, actorId) =>
    request(
      'DELETE',
      `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(actorId)}`,
    ),

  // P4 §4 运营洞察（只读）：project_id 省略或 all 为跨项目；返回
  // generated_at/scope/reviews/tasks/agents/memory。错误码 PROJECT_NOT_FOUND（404）。
  getInsights: (query) => request('GET', `/insights${queryString(query)}`),
  getWorkload: (query) => request('GET', `/workload${queryString(query)}`),
  // P9 §3 跨项目负载总览（只读）：days 默认 14，最大 90；返回 totals/projects。
  getWorkloadOverview: (query) => request('GET', `/workload/overview${queryString(query)}`),

  // P15 生命周期：立项 / 发布 / 故障（都不强制闭环）。
  getInitiation: (projectId) =>
    request('GET', `/projects/${encodeURIComponent(projectId)}/initiation`),
  saveInitiation: (projectId, input) =>
    request('PUT', `/projects/${encodeURIComponent(projectId)}/initiation`, input),
  listReleases: (projectId) =>
    request('GET', `/projects/${encodeURIComponent(projectId)}/releases`),
  createRelease: (projectId, input) =>
    request('POST', `/projects/${encodeURIComponent(projectId)}/releases`, input),
  updateRelease: (releaseId, input) =>
    request('PATCH', `/releases/${encodeURIComponent(releaseId)}`, input),
  listIncidents: (query) => request('GET', `/incidents${queryString(query)}`),
  createIncident: (input) => request('POST', '/incidents', input),
  updateIncident: (incidentId, input) =>
    request('PATCH', `/incidents/${encodeURIComponent(incidentId)}`, input),
  getOpsOverview: (projectId) =>
    request('GET', `/projects/${encodeURIComponent(projectId)}/ops`),

  // 观测（P5）
  observabilityActors: () => request('GET', '/observability/actors'),
  observabilityStuck: (query) => request('GET', `/observability/stuck${queryString(query)}`),
  observabilityStats: (query) => request('GET', `/observability/stats${queryString(query)}`),

  // P3 §4 Agent 控制台概览（只读）：project_id 省略或 all 为跨项目；返回
  // generated_at/scope/actors/stuck/stats/mpac。错误码 PROJECT_NOT_FOUND（404）。
  getAgentOverview: (query) => request('GET', `/agents/overview${queryString(query)}`),

  listSubmissions: (taskId) => request('GET', `/tasks/${encodeURIComponent(taskId)}/submissions`),
  createSubmission: (taskId, input) =>
    request('POST', `/tasks/${encodeURIComponent(taskId)}/submissions`, input),

  // 待决问题
  listQuestions: (query) => request('GET', `/questions${queryString(query)}`),
  createQuestion: (input) => request('POST', '/questions', input),
  getQuestion: (id) => request('GET', `/questions/${encodeURIComponent(id)}`),
  addQuestionComment: (id, input) =>
    request('POST', `/questions/${encodeURIComponent(id)}/comments`, input),
  listQuestionComments: (id) =>
    request('GET', `/questions/${encodeURIComponent(id)}/comments`),
  answerQuestion: (id, input) =>
    request('POST', `/questions/${encodeURIComponent(id)}/answer`, input),
  dropQuestion: (id, input) =>
    request('POST', `/questions/${encodeURIComponent(id)}/drop`, input),
  getSubmission: (id) => request('GET', `/submissions/${encodeURIComponent(id)}`),
  listReviews: (id) => request('GET', `/submissions/${encodeURIComponent(id)}/reviews`),
  createReview: (id, input) =>
    request('POST', `/submissions/${encodeURIComponent(id)}/review`, input),

  // P1 Review Workspace（契约见 docs/p1/P1-brief.md §3）
  // 评审上下文：任务/需求/主干/约定/契约/相关提交/评审/评论/边界/完成条件，一次批量查询。
  getReviewContext: (submissionId, query) =>
    request('GET', `/submissions/${encodeURIComponent(submissionId)}/review-context${queryString(query)}`),
  // 只读 commit patch：需要仓库 local_path，缺失时后端返回 409 REPOSITORY_PATH_MISSING。
  getSubmissionPatch: (submissionId, hash) =>
    request('GET', `/submissions/${encodeURIComponent(submissionId)}/patch${queryString({ hash })}`),
  // 提交评论：只追加不编辑，允许软删除（正文替换 [已删除]）。
  listSubmissionComments: (submissionId, query) =>
    request('GET', `/submissions/${encodeURIComponent(submissionId)}/comments${queryString(query)}`),
  createSubmissionComment: (submissionId, input) =>
    request('POST', `/submissions/${encodeURIComponent(submissionId)}/comments`, input),
  deleteSubmissionComment: (submissionId, commentId, input) =>
    request(
      'DELETE',
      `/submissions/${encodeURIComponent(submissionId)}/comments/${encodeURIComponent(commentId)}`,
      input,
    ),

  // P1 Memory Panel（契约见 docs/p1/P1-brief.md §4）
  // 记忆分层 registry：profile / layers / read_profiles / invariants；缺失时后端 503 MEMORY_REGISTRY_MISSING。
  getMemoryLayers: () => request('GET', '/memory/layers'),
  // 项目记忆健康：quality 8 项 + quality_definitions + ratios（分母 0 为 null）+ gaps（≤ 50）。
  getMemoryHealth: (query) => request('GET', `/memory/health${queryString(query)}`),
  // 记忆管理面：分层总览 / 缺口处理 / 保留策略 / 导出与归档。
  getMemoryOverview: (query) => request('GET', `/memory/overview${queryString(query)}`),
  searchMemory: (query) => request('GET', `/memory/search${queryString(query)}`),
  // AI 记忆协同：用一句话描述，从各记忆层找回可能已存在的需求（候选不依赖模型，模型判断后落建议）。
  findMemoryByDescription: (input) => request('POST', '/memory/assist/find', input),
  // AI 记忆问答：多轮对话，回答只基于项目记忆并带引用（历史由前端保存）。
  chatWithMemory: (input) => request('POST', '/memory/assist/chat', input),
  // AI 助手会话（服务端文件存储，一人多会话）：列表 / 新建 / 读 / 发消息 / 停止 / 删除
  listAgentSessions: (projectId) =>
    request('GET', `/ai/agent/sessions${queryString({ project_id: projectId || undefined })}`),
  createAgentSession: (projectId) => request('POST', '/ai/agent/sessions', { project_id: projectId || '' }),
  getAgentSession: (id) => request('GET', `/ai/agent/sessions/${encodeURIComponent(id)}`),
  sendAgentMessage: (id, input) =>
    request('POST', `/ai/agent/sessions/${encodeURIComponent(id)}/messages`, input),
  stopAgentSession: (id) =>
    request('POST', `/ai/agent/sessions/${encodeURIComponent(id)}/stop`, {}),
  deleteAgentSession: (id) => request('DELETE', `/ai/agent/sessions/${encodeURIComponent(id)}`),
  // 会议：音频录制（分块上传 → Qwen3-ASR 转写）+ 会议文件 + 唤醒 AI
  listMeetings: (projectId) => request('GET', `/meetings${queryString({ project_id: projectId })}`),
  createMeeting: (input) => request('POST', '/meetings', input),
  getMeeting: (id) => request('GET', `/meetings/${encodeURIComponent(id)}`),
  renameMeeting: (id, input) => request('PATCH', `/meetings/${encodeURIComponent(id)}`, input),
  deleteMeeting: (id) => request('DELETE', `/meetings/${encodeURIComponent(id)}`),
  uploadMeetingChunk: (id, input) => request('POST', `/meetings/${encodeURIComponent(id)}/chunks`, input),
  finishMeeting: (id) => request('POST', `/meetings/${encodeURIComponent(id)}/finish`, {}),
  askMeeting: (id, question) => request('POST', `/meetings/${encodeURIComponent(id)}/ask`, { question }),
  // AI 助手语音输入：浏览器录音 → Qwen3-ASR 转文字
  transcribeVoice: (input) => request('POST', '/ai/asr', input),
  // ASR 服务探活：页面上的状态图标用
  asrHealth: () => request('GET', '/ai/asr/health'),
  // 项目数据源：AI 助手能查的业务数据（连接信息 + 白名单动作）
  listDataSources: (projectId) =>
    request('GET', `/ai/data/sources${queryString({ project_id: projectId })}`),
  createDataSource: (input) => request('POST', '/ai/data/sources', input),
  updateDataSource: (id, input) =>
    request('PATCH', `/ai/data/sources/${encodeURIComponent(id)}`, input),
  deleteDataSource: (id) =>
    request('DELETE', `/ai/data/sources/${encodeURIComponent(id)}`),
  createDataEndpoint: (sourceId, input) =>
    request('POST', `/ai/data/sources/${encodeURIComponent(sourceId)}/endpoints`, input),
  updateDataEndpoint: (id, input) =>
    request('PATCH', `/ai/data/endpoints/${encodeURIComponent(id)}`, input),
  deleteDataEndpoint: (id) =>
    request('DELETE', `/ai/data/endpoints/${encodeURIComponent(id)}`),
  listDataEndpoints: (projectId) =>
    request('GET', `/ai/data/endpoints${queryString({ project_id: projectId })}`),
  queryData: (input) => request('POST', '/ai/data/query', input),
  // 运行期配置：除 SAP_CENTER_PORT/HOST/DB 之外的配置都在数据库里
  listSettings: () => request('GET', '/settings'),
  updateSettings: (values) => request('PATCH', '/settings', { values }),
  // AI 助手草稿（操作手册 / 需求草稿）：列出与人工采纳
  listAgentDrafts: (projectId) =>
    request('GET', `/ai/agent/drafts${queryString({ project_id: projectId })}`),
  adoptAgentDraft: (draftId, input) =>
    request('POST', `/ai/agent/drafts/${encodeURIComponent(draftId)}/adopt`, input),
  getMemoryLayerItems: (query) => request('GET', `/memory/layer-items${queryString(query)}`),
  platformMemoryOverview: () => request('GET', '/memory/platform-overview'),
  getMemoryPolicy: (query) => request('GET', `/memory/policy${queryString(query)}`),
  setMemoryPolicy: (input) => request('PUT', '/memory/policy', input),
  fillMemoryGap: (input) => request('POST', '/memory/gaps/fill', input),
  supersedeMemoryItem: (input) => request('POST', '/memory/items/supersede', input),
  exportMemory: (query) => request('GET', `/memory/export${queryString(query)}`),
  archiveMemory: (input) => request('POST', '/memory/archive', input),

  // L4 领域知识：/memory/layer-items 只给摘要（标题截断、类型是文案），编辑前取全量字段
  getDomainKnowledge: (id) =>
    request('GET', `/domain-knowledge-objects/${encodeURIComponent(id)}`),
  createDomainKnowledge: (input) => request('POST', '/domain-knowledge-objects', input),
  updateDomainKnowledge: (id, input) =>
    request('PATCH', `/domain-knowledge-objects/${encodeURIComponent(id)}`, input),

  // L6 项目经验：退役走 PATCH status=retired（保留历史），不删行
  getExperience: (id) => request('GET', `/experiences/${encodeURIComponent(id)}`),
  createExperience: (input) => request('POST', '/experiences', input),
  updateExperience: (id, input) =>
    request('PATCH', `/experiences/${encodeURIComponent(id)}`, input),
  verifyExperience: (id) => request('POST', `/experiences/${encodeURIComponent(id)}/verify`, {}),

  // L3 项目决策记忆：/memory/layer-items 不返回这一层，走独立接口
  listDecisionMemories: (query) => request('GET', `/decision-memories${queryString(query)}`),
  createDecisionMemory: (input) => request('POST', '/decision-memories', input),
  updateDecisionMemory: (id, input) =>
    request('PATCH', `/decision-memories/${encodeURIComponent(id)}`, input),

  listTrunkChanges: (query) => request('GET', `/trunk-changes${queryString(query)}`),
  createTrunkChange: (input) => request('POST', '/trunk-changes', input),
  getTrunkChange: (id) => request('GET', `/trunk-changes/${encodeURIComponent(id)}`),
  confirmTrunkChange: (id, input) =>
    request('POST', `/trunk-changes/${encodeURIComponent(id)}/confirm`, input),
  activateTrunkChange: (id, input) =>
    request('POST', `/trunk-changes/${encodeURIComponent(id)}/activate`, input),
  closeTrunkChange: (id) =>
    request('POST', `/trunk-changes/${encodeURIComponent(id)}/close`),
  addImpactItem: (changeId, input) =>
    request('POST', `/trunk-changes/${encodeURIComponent(changeId)}/impacts`, input),
  listImpactItems: (changeId) =>
    request('GET', `/trunk-changes/${encodeURIComponent(changeId)}/impacts`),
  updateImpactItem: (impactId, patch) =>
    request('PATCH', `/impact-items/${encodeURIComponent(impactId)}`, patch),

  listEvents: (query) => request('GET', `/events${queryString(query)}`),

  getAiHealth: () => request('GET', '/ai/health'),
  adviseRequirement: (id) => request('POST', `/requirements/${encodeURIComponent(id)}/advice`, {}),
  memoryBriefRequirement: (id) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/memory-brief`, {}),
  planRequirement: (id) => request('POST', `/requirements/${encodeURIComponent(id)}/plan`, {}),

  // 判断点（方向性需求逐条裁决）
  listJudgments: (id) => request('GET', `/requirements/${encodeURIComponent(id)}/judgments`),
  addJudgments: (id, input) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/judgments`, input),
  judgePoint: (judgmentId, input) =>
    request('POST', `/judgment-points/${encodeURIComponent(judgmentId)}/judge`, input),
  deleteJudgment: (judgmentId) =>
    request('DELETE', `/judgment-points/${encodeURIComponent(judgmentId)}`),
  judgmentDrafts: (id) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/judgment-drafts`, {}),
  adoptJudgments: (suggestionId, input = {}) =>
    request('POST', `/ai/suggestions/${encodeURIComponent(suggestionId)}/adopt-judgments`, input),
  taskCoverage: (id) => request('GET', `/requirements/${encodeURIComponent(id)}/task-coverage`),
  adviseTrunkChange: (id) =>
    request('POST', `/trunk-changes/${encodeURIComponent(id)}/advice`, {}),
  listAiSuggestions: (query) => request('GET', `/ai/suggestions${queryString(query)}`),

  // 材料与提取（C 枝）
  listMaterials: (query) => request('GET', `/materials${queryString(query)}`),
  createMaterial: (input) => request('POST', '/materials', input),
  getMaterial: (id) => request('GET', `/materials/${encodeURIComponent(id)}`),
  extractMaterial: (id, input = {}) =>
    request('POST', `/materials/${encodeURIComponent(id)}/extract`, input),
  listExtractions: (query) => request('GET', `/material-extractions${queryString(query)}`),
  acceptExtraction: (id, input) =>
    request('POST', `/material-extractions/${encodeURIComponent(id)}/accept`, input),
  rejectExtraction: (id, input) =>
    request('POST', `/material-extractions/${encodeURIComponent(id)}/reject`, input),

  // 约定包（T12）
  listConventionPacks: (query) => request('GET', `/convention-packs${queryString(query)}`),
  createConventionPack: (input) => request('POST', '/convention-packs', input),
  getConventionPack: (id) => request('GET', `/convention-packs/${encodeURIComponent(id)}`),
  activateConventionPack: (id, input) =>
    request('POST', `/convention-packs/${encodeURIComponent(id)}/activate`, input),
  retireConventionPack: (id, input) =>
    request('POST', `/convention-packs/${encodeURIComponent(id)}/retire`, input),
  importConventionPack: (id, input) =>
    request('POST', `/convention-packs/${encodeURIComponent(id)}/import`, input),

  // 编排模板（T12）
  listWorkflowTemplates: (query) => request('GET', `/workflow-templates${queryString(query)}`),
  createWorkflowTemplate: (input) => request('POST', '/workflow-templates', input),
  getWorkflowTemplate: (id) => request('GET', `/workflow-templates/${encodeURIComponent(id)}`),
  activateWorkflowTemplate: (id, input) =>
    request('POST', `/workflow-templates/${encodeURIComponent(id)}/activate`, input),
  retireWorkflowTemplate: (id, input) =>
    request('POST', `/workflow-templates/${encodeURIComponent(id)}/retire`, input),
  seedWorkflowTemplates: (input) => request('POST', '/workflow-templates/seed', input),

  // 制品与契约（T13）
  listArtifacts: (query) => request('GET', `/artifacts${queryString(query)}`),
  createArtifact: (input) => request('POST', '/artifacts', input),
  getArtifact: (id) => request('GET', `/artifacts/${encodeURIComponent(id)}`),
  validateArtifact: (id) => request('GET', `/artifacts/${encodeURIComponent(id)}/validate`),
  publishArtifact: (id, input) =>
    request('POST', `/artifacts/${encodeURIComponent(id)}/publish`, input),
  retireArtifact: (id, input) =>
    request('POST', `/artifacts/${encodeURIComponent(id)}/retire`, input),
  artifactDocumentUrl: (id) => `${BASE}${API_PREFIX}/artifacts/${encodeURIComponent(id)}/document`,
  artifactReferences: (id) => request('GET', `/artifacts/${encodeURIComponent(id)}/references`),

  // 契约变更影响（B 枝）
  listArtifactImpacts: (id, query) =>
    request('GET', `/artifacts/${encodeURIComponent(id)}/impacts${queryString(query)}`),
  addArtifactImpact: (id, input) =>
    request('POST', `/artifacts/${encodeURIComponent(id)}/impacts`, input),

  // 代码仓库
  listRepositories: (projectId, query) =>
    request('GET', `/projects/${encodeURIComponent(projectId)}/repositories${queryString(query)}`),
  createRepository: (projectId, input) =>
    request('POST', `/projects/${encodeURIComponent(projectId)}/repositories`, input),
  getRepository: (id) => request('GET', `/repositories/${encodeURIComponent(id)}`),
  updateRepository: (id, patch) => request('PATCH', `/repositories/${encodeURIComponent(id)}`, patch),
  archiveRepository: (id, input) =>
    request('POST', `/repositories/${encodeURIComponent(id)}/archive`, input),
  listRepositoryFacts: (id, query) =>
    request('GET', `/repositories/${encodeURIComponent(id)}/facts${queryString(query)}`),
  syncRepository: (id, input) =>
    request('POST', `/repositories/${encodeURIComponent(id)}/sync`, input),
  listRepositoryCommits: (id, query) =>
    request('GET', `/repositories/${encodeURIComponent(id)}/commits${queryString(query)}`),
  verifySubmissionCommits: (submissionId) =>
    request('POST', `/submissions/${encodeURIComponent(submissionId)}/verify-commits`, {}),
  listImpacts: (query) => request('GET', `/impacts${queryString(query)}`),

  // 契约优先编排（T14）
  orchestrateRequirement: (id, input = {}) =>
    request('POST', `/requirements/${encodeURIComponent(id)}/orchestrate`, input),
  adoptOrchestration: (suggestionId, input) =>
    request('POST', `/ai/suggestions/${encodeURIComponent(suggestionId)}/adopt-orchestration`, input),

  // 通知（E 枝）
  listNotifications: (query) => request('GET', `/notifications${queryString(query)}`),
  unreadNotificationCount: (query) =>
    request('GET', `/notifications/unread-count${queryString(query)}`),
  readNotification: (id, input) =>
    request('POST', `/notifications/${encodeURIComponent(id)}/read`, input),
  readAllNotifications: (input) => request('POST', '/notifications/read-all', input),
  scanNotifications: () => request('POST', '/notifications/scan', {}),
  listNotificationPrefs: (query) => request('GET', `/notification-prefs${queryString(query)}`),
  saveNotificationPrefs: (input) => request('PUT', '/notification-prefs', input),

  // P0：今日聚合 / 收件箱 / 全局搜索（契约见 docs/p0/P0-brief.md §3.1–§3.3）
  today: (query) => request('GET', `/today${queryString(query)}`),
  inbox: (query) => request('GET', `/inbox${queryString(query)}`),
  search: (query) => request('GET', `/search${queryString(query)}`),
  quickChange: (input) => request('POST', '/quick-changes', input),

  // P2：评审列表（项目内 / project_id=all 跨项目；契约见 docs/p2/P2-brief.md §3）。
  // 命名避开 P1 的 listReviews(submissionId)（/submissions/:id/reviews），否则会覆盖同名键。
  listReviewQueue: (query) => request('GET', `/reviews${queryString(query)}`),

  // P5：真实使用反馈闭环（契约见 docs/p5/P5-brief.md §3）。
  // POST 拒绝客户端 status/linked_*/triaged_*/resolution_note/created_at/feedback_id
  // （400 FEEDBACK_FIELD_FORBIDDEN）；actor_id 有 token 时以服务端解析的认证主体为准。
  createFeedback: (input) => request('POST', '/feedback', input),
  // 列表：project_id 省略或 all = 跨项目；counts 不受 status 影响；
  // total/has_more 按 status 过滤重算；limit 默认 20 最大 50，offset 上限 1000。
  listFeedback: (query) => request('GET', `/feedback${queryString(query)}`),
  // 详情：完整行 + events + project_name + actor_name + linked_requirement + linked_task。
  getFeedback: (id) => request('GET', `/feedback/${encodeURIComponent(id)}`),
  // 分诊：status/severity 必须是合法枚举；无 token 时 actor_id 必须由 body 提供。
  updateFeedback: (id, patch) =>
    request('PATCH', `/feedback/${encodeURIComponent(id)}`, patch),
  // 转需求：幂等（已有 linked_requirement_id 直接返回原需求）；
  // rejected/duplicate/closed 返回 409 FEEDBACK_CONVERT_FORBIDDEN。
  convertFeedback: (id, input) =>
    request('POST', `/feedback/${encodeURIComponent(id)}/convert`, input),
  // 统计：days 默认 14 最大 90；counts/by_* 为全量口径，trend 为窗口口径；by_page 最多 20 条。
  getFeedbackStats: feedbackStatsRequest,
  // 别名：与 Insights.vue 的反馈指标组命名保持一致。
  feedbackStats: feedbackStatsRequest,

  // 运行可靠性（E 枝）
  adminHealth: () => request('GET', '/admin/health'),
  createBackup: (input) => request('POST', '/admin/backup', input),
  verifyBackup: (query) => request('GET', `/admin/backup/verify${queryString(query)}`),

  // 流程图
  listDiagrams: (projectId, query) =>
    request('GET', `/projects/${encodeURIComponent(projectId)}/diagrams${queryString(query)}`),
  createDiagram: (projectId, input) =>
    request('POST', `/projects/${encodeURIComponent(projectId)}/diagrams`, input),
  seedDiagrams: (projectId, input = {}) =>
    request('POST', `/projects/${encodeURIComponent(projectId)}/diagrams/seed`, input),
  getDiagram: (id) => request('GET', `/diagrams/${encodeURIComponent(id)}`),
  updateDiagram: (id, input) => request('PATCH', `/diagrams/${encodeURIComponent(id)}`, input),
  archiveDiagram: (id) => request('POST', `/diagrams/${encodeURIComponent(id)}/archive`, {}),
  addDiagramNode: (id, input) => request('POST', `/diagrams/${encodeURIComponent(id)}/nodes`, input),
  updateDiagramNode: (id, nodeId, input) =>
    request('PATCH', `/diagrams/${encodeURIComponent(id)}/nodes/${encodeURIComponent(nodeId)}`, input),
  deleteDiagramNode: (id, nodeId) =>
    request('DELETE', `/diagrams/${encodeURIComponent(id)}/nodes/${encodeURIComponent(nodeId)}`),
  addDiagramEdge: (id, input) => request('POST', `/diagrams/${encodeURIComponent(id)}/edges`, input),
  deleteDiagramEdge: (id, edgeId) =>
    request('DELETE', `/diagrams/${encodeURIComponent(id)}/edges/${encodeURIComponent(edgeId)}`),
  createSubDiagram: (id, input) => request('POST', `/diagrams/${encodeURIComponent(id)}/sub`, input),

  // 自动化任务：定时运行 / 临时手动运行，平台侧与项目侧各一套
  listAutomationTasks: (query) => request('GET', `/automation/tasks${queryString(query)}`),
  createAutomationTask: (input) => request('POST', '/automation/tasks', input),
  getAutomationTask: (id) => request('GET', `/automation/tasks/${encodeURIComponent(id)}`),
  updateAutomationTask: (id, input) =>
    request('PATCH', `/automation/tasks/${encodeURIComponent(id)}`, input),
  deleteAutomationTask: (id) => request('DELETE', `/automation/tasks/${encodeURIComponent(id)}`),
  // 立即运行一次：定时任务与手动任务都允许
  runAutomationTask: (id) => request('POST', `/automation/tasks/${encodeURIComponent(id)}/run`),
  listAutomationRuns: (id, query) =>
    request('GET', `/automation/tasks/${encodeURIComponent(id)}/runs${queryString(query)}`),
  previewAutomation: (input) => request('POST', '/automation/preview', input),

  // AI 行为习惯：对话迭代出来的思考约束，按阶段注入到 AI 上下文。
  listBehaviors: () => request('GET', '/ai/behaviors'),
  createBehavior: (input) => request('POST', '/ai/behaviors', input),
  updateBehavior: (id, input) => request('PATCH', `/ai/behaviors/${encodeURIComponent(id)}`, input),
  deleteBehavior: (id) => request('DELETE', `/ai/behaviors/${encodeURIComponent(id)}`),
  draftBehavior: (input) => request('POST', '/ai/behaviors/draft', input),

  // 接入指引：公开接口，不需要 token
  getGuide: () => request('GET', '/guide'),
};

/** 统一错误文案：网络错误与 AI 未配置给出可操作提示，其余透出服务端中文错误。 */
export function errorMessage(err, fallback = '操作失败') {
  if (!err) return fallback;
  if (err.code === 'NETWORK_ERROR') return err.message;
  if (err.code === 'AI_NOT_CONFIGURED') return 'Center 未配置模型：请设置 SAP_LLM_BASE_URL 与 SAP_LLM_API_KEY';
  if (err.code === 'SEARCH_QUERY_REQUIRED') return '请输入搜索内容';
  return err.message || fallback;
}
