<script setup>
// 全局 AI 助手：像桌面宠物一样常驻右下角——没事趴着打瞌睡，点一下就能对话、
// 上传会议记录、生成/更新操作手册、把意见整理成需求草稿。
// 形象是 Q 版看板娘 GIF：护眼主题用暖色小太阳娘，醒目主题用蓝白鲸鱼娘；
// 三态 = 打瞌睡（没事）/ 思考（干活）/ 邪魅笑（干完）。素材见 web/public/pets/。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Close, Delete, FullScreen, Plus } from '@element-plus/icons-vue';
import { api, errorMessage, getToken } from '../api.js';
import { hrefToPath, normalizeProjectId } from '../nav.js';
import AssistantPetSprite from './AssistantPetSprite.vue';

const props = defineProps({
  projectId: { type: String, default: '' },
  projectName: { type: String, default: '' },
});

const route = useRoute();

const POS_KEY = 'sap.assistant.pos';
const POS_VERSION = 2;
const SUPPORTED_EXT = ['docx', 'txt', 'md', 'markdown', 'json', 'csv', 'log', 'yaml', 'yml', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];

const open = ref(false);
const busy = ref(false);
const input = ref('');
const messages = ref([]);
const error = ref('');
const drafts = ref([]);
const loadingDrafts = ref(false);
const pending = ref('');
const fileInput = ref(null);
const files = ref([]);
const listRef = ref(null);
const happyUntil = ref(0);
const failUntil = ref(0);
const menuOpen = ref(false);
const menuPos = ref({ x: 0, y: 0 });
const petRef = ref(null);

// 宠物位置：拖过就记住，没拖过用默认右下角
const petPos = ref(readPos());
const dragging = ref(false);
const dragStart = ref({ x: 0, y: 0, left: 0, top: 0 });
const dragMoved = ref(0);

// 面板位置：拖过就记住，没拖过用默认右下角（与宠物共用一套「拖完记住」的规则）
const PANEL_KEY = 'sap.assistant.panelPos';
const panelRef = ref(null);
const panelPos = ref(readPanelPos());
const panelDragging = ref(false);
const panelDragStart = ref({ x: 0, y: 0, left: 0, top: 0 });
const maximized = ref(false);

function readPanelPos() {
  try {
    const raw = localStorage.getItem(PANEL_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && parsed.v === POS_VERSION && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
      return parsed;
    }
  } catch {
    // 忽略损坏的本地记录
  }
  return null;
}

function savePanelPos(pos) {
  panelPos.value = pos;
  try {
    localStorage.setItem(PANEL_KEY, JSON.stringify({ ...pos, v: POS_VERSION }));
  } catch {
    // 位置存不下不影响使用
  }
}

const panelStyle = computed(() => {
  const pos = panelPos.value
    ? {
        left: `${panelPos.value.left}px`,
        top: `${panelPos.value.top}px`,
        right: 'auto',
        bottom: 'auto',
      }
    : {};
  if (!maximized.value) return pos;
  return {
    ...pos,
    width: 'min(800px, calc(100vw - 32px))',
    height: 'min(800px, calc(100vh - 120px))',
  };
});

// 最大化后可能顶出屏幕：按新尺寸把位置夹回来
function toggleMaximize() {
  maximized.value = !maximized.value;
  if (!maximized.value) return;
  nextTick(() => {
    if (!panelPos.value) return;
    const w = panelRef.value?.offsetWidth ?? 800;
    const h = panelRef.value?.offsetHeight ?? 800;
    savePanelPos({
      left: Math.min(Math.max(panelPos.value.left, 8), Math.max(8, window.innerWidth - w - 8)),
      top: Math.min(Math.max(panelPos.value.top, 8), Math.max(8, window.innerHeight - h - 8)),
    });
  });
}

// 按住标题栏拖整个面板；点到按钮 / 输入框 / 聊天文字不拖
const NO_DRAG = 'button, a, input, textarea, select, .el-select, .el-input, .el-textarea, .el-tag, .el-pagination, .assistant__list';

function onPanelPointerDown(event) {
  if (event.button !== 0) return;
  if (event.target.closest(NO_DRAG)) return;
  const rect = panelRef.value?.getBoundingClientRect();
  if (!rect) return;
  panelDragging.value = true;
  panelDragStart.value = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
  window.addEventListener('pointermove', onPanelPointerMove);
  window.addEventListener('pointerup', onPanelPointerUp);
}

function onPanelPointerMove(event) {
  if (!panelDragging.value) return;
  const width = panelRef.value?.offsetWidth ?? 520;
  const height = panelRef.value?.offsetHeight ?? 640;
  const left = Math.min(
    Math.max(panelDragStart.value.left + (event.clientX - panelDragStart.value.x), 8),
    window.innerWidth - width - 8,
  );
  const top = Math.min(
    Math.max(panelDragStart.value.top + (event.clientY - panelDragStart.value.y), 8),
    window.innerHeight - height - 8,
  );
  panelPos.value = { left, top };
}

function onPanelPointerUp() {
  if (!panelDragging.value) return;
  panelDragging.value = false;
  window.removeEventListener('pointermove', onPanelPointerMove);
  window.removeEventListener('pointerup', onPanelPointerUp);
  if (panelPos.value) savePanelPos(panelPos.value);
}

function readPos() {
  try {
    const raw = localStorage.getItem(POS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    // 带版本：旧版本记的位置可能是在元素被拉宽时算出来的，直接弃用
    if (parsed && parsed.v === POS_VERSION && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
      return parsed;
    }
  } catch {
    // 忽略损坏的本地记录
  }
  return null;
}

function savePos(pos) {
  petPos.value = pos;
  try {
    localStorage.setItem(POS_KEY, JSON.stringify({ ...pos, v: POS_VERSION }));
  } catch {
    // 位置存不下不影响使用
  }
}

const activeProjectId = computed(
  () => normalizeProjectId(props.projectId || route.query?.project_id) || '',
);

const storageKey = computed(() => `sap.assistant.${activeProjectId.value || 'global'}`);

// 四态：干活中 → 思考；刚干完 → 邪魅笑；刚失败 → 垂头丧气；其余时间 → 打瞌睡
const mood = computed(() => {
  if (busy.value) return 'busy';
  if (Date.now() < failUntil.value) return 'fail';
  if (Date.now() < happyUntil.value) return 'happy';
  return 'idle';
});

// 宠物身上的提示语：不说「AI」，就说人话
const petLabel = computed(() => {
  if (busy.value) return '稍等…';
  return '问问我';
});

function onPetClick() {
  if (dragMoved.value > 6) {
    dragMoved.value = 0;
    return;
  }
  toggle();
}

function toggle() {
  open.value = !open.value;
  menuOpen.value = false;
  if (open.value) {
    loadHistory();
    loadDrafts();
    scrollToBottom();
  }
}

// ── 拖拽：像桌宠一样能拖着走，松手记住位置 ─────────────────────────
function onPointerDown(event) {
  if (event.button !== 0 || open.value) return;
  const rect = petRef.value?.getBoundingClientRect();
  if (!rect) return;
  dragging.value = true;
  dragMoved.value = 0;
  dragStart.value = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
  savePos({ left: rect.left, top: rect.top });
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
}

function onPointerMove(event) {
  if (!dragging.value) return;
  const dx = event.clientX - dragStart.value.x;
  const dy = event.clientY - dragStart.value.y;
  dragMoved.value = Math.max(dragMoved.value, Math.abs(dx) + Math.abs(dy));
  const width = petRef.value?.offsetWidth ?? 56;
  const height = petRef.value?.offsetHeight ?? 56;
  const left = Math.min(Math.max(dragStart.value.left + dx, 8), window.innerWidth - width - 8);
  const top = Math.min(Math.max(dragStart.value.top + dy, 8), window.innerHeight - height - 8);
  petPos.value = { left, top };
}

function onPointerUp() {
  if (!dragging.value) return;
  dragging.value = false;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  if (petPos.value) savePos(petPos.value);
  setTimeout(() => {
    dragMoved.value = 0;
  }, 0);
}

function resetPos() {
  try {
    localStorage.removeItem(POS_KEY);
    localStorage.removeItem(PANEL_KEY);
  } catch {
    // 忽略
  }
  petPos.value = null;
  panelPos.value = null;
  menuOpen.value = false;
  ElMessage.success('助手已回到右下角');
}

function onContextMenu(event) {
  event.preventDefault();
  menuPos.value = { x: event.clientX, y: event.clientY };
  menuOpen.value = !menuOpen.value;
}

// 窗口变小后，之前记住的位置可能跑到屏幕外：夹回可视范围
function clampAll() {
  if (petPos.value) {
    const w = petRef.value?.offsetWidth ?? 120;
    const h = petRef.value?.offsetHeight ?? 120;
    savePos({
      left: Math.min(Math.max(petPos.value.left, 8), Math.max(8, window.innerWidth - w - 8)),
      top: Math.min(Math.max(petPos.value.top, 8), Math.max(8, window.innerHeight - h - 8)),
    });
  }
  if (panelPos.value) {
    const w = panelRef.value?.offsetWidth ?? 760;
    const h = panelRef.value?.offsetHeight ?? 340;
    savePanelPos({
      left: Math.min(Math.max(panelPos.value.left, 8), Math.max(8, window.innerWidth - w - 8)),
      top: Math.min(Math.max(panelPos.value.top, 8), Math.max(8, window.innerHeight - h - 8)),
    });
  }
}

// ── 对话：服务端会话（文件存储，一人多会话）────────────────────────
// 会话文件在 data/agent-sessions/<session_id>/ 下；消息、运行状态、实时步骤都在服务端。
// 浏览器只记「当前打开的是哪个会话」这个指针。
const runningSteps = ref([]);
const sessions = ref([]);
const currentSessionId = ref('');
let pollTimer = null;
let celebrateTimer = null;
let sulkTimer = null;

// 干完活让看板娘得意几秒（邪魅笑那套动画），到点再回到打瞌睡
function celebrate(ms = 20000) {
  happyUntil.value = Date.now() + ms;
  if (celebrateTimer) clearTimeout(celebrateTimer);
  if (sulkTimer) clearTimeout(sulkTimer);
  celebrateTimer = setTimeout(() => {
    celebrateTimer = null;
    happyUntil.value = 0;
  }, ms);
}

// 搞砸了让看板娘蔫几秒（垂头丧气那套动画），到点再回到打瞌睡
function sulk(ms = 20000) {
  failUntil.value = Date.now() + ms;
  if (sulkTimer) clearTimeout(sulkTimer);
  sulkTimer = setTimeout(() => {
    sulkTimer = null;
    failUntil.value = 0;
  }, ms);
}

const sessionPointerKey = computed(
  () => `sap.assistant.session.${activeProjectId.value || 'platform'}`,
);

function rememberSession(id) {
  try {
    if (id) localStorage.setItem(sessionPointerKey.value, id);
    else localStorage.removeItem(sessionPointerKey.value);
  } catch {
    // 隐私模式下不可写，忽略
  }
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function applySession(session) {
  const wasRunning = busy.value;
  const list = Array.isArray(session?.messages) ? session.messages : [];
  messages.value = list.map((m) => ({
    role: m.role,
    content: m.content,
    used_refs: m.used_refs,
    sources: m.sources,
    context: m.context,
    tool_steps: m.tool_steps,
    tool_notes: m.tool_notes,
    attachments: m.attachments,
  }));
  runningSteps.value = session?.status === 'running' ? (session.steps || []) : [];
  busy.value = session?.status === 'running';
  if (session?.status === 'error') error.value = session.error || 'AI 回答失败';
  else if (session?.status !== 'running') error.value = '';
  // 刚跑完（不是打开页面时读到的历史）才庆祝；失败就换成蔫一会儿
  if (wasRunning && session?.status !== 'running') {
    if (session?.status === 'error') sulk();
    else celebrate();
  }
}

async function refreshSession() {
  if (!currentSessionId.value) return null;
  const session = await api.getAgentSession(currentSessionId.value);
  applySession(session);
  if (session.status === 'running') startPolling();
  else stopPolling();
  return session;
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    try {
      if (!currentSessionId.value) {
        stopPolling();
        return;
      }
      const session = await api.getAgentSession(currentSessionId.value);
      applySession(session);
      if (session.status !== 'running') stopPolling();
    } catch {
      // 网络抖动：下一轮再试
    }
  }, 1500);
}

async function loadSessions() {
  const result = await api.listAgentSessions(activeProjectId.value || undefined);
  sessions.value = result.sessions || [];
  return sessions.value;
}

async function openSession(id) {
  stopPolling();
  currentSessionId.value = id;
  rememberSession(id);
  const session = await api.getAgentSession(id);
  applySession(session);
  if (session.status === 'running') startPolling();
  scrollToBottom();
}

async function newSession() {
  const meta = await api.createAgentSession(activeProjectId.value || '');
  await loadSessions();
  await openSession(meta.session_id);
}

function rememberedSession() {
  try {
    return localStorage.getItem(sessionPointerKey.value) || '';
  } catch {
    return '';
  }
}

async function loadHistory() {
  stopPolling();
  try {
    const list = await loadSessions();
    const pick = list.find((one) => one.session_id === rememberedSession()) || list[0];
    if (pick) await openSession(pick.session_id);
    else await newSession();
  } catch {
    // 会话读不到就先空着
  }
}

async function stopRun() {
  if (!currentSessionId.value) return;
  try {
    await api.stopAgentSession(currentSessionId.value);
    ElMessage.info('已请求停止');
  } catch (err) {
    ElMessage.error(errorMessage(err, '停止失败'));
  }
}

watch(storageKey, () => {
  stopPolling();
  loadHistory();
  if (open.value) loadDrafts();
});

async function loadDrafts() {
  if (!activeProjectId.value) return;
  loadingDrafts.value = true;
  try {
    const result = await api.listAgentDrafts(activeProjectId.value);
    drafts.value = (result.drafts || []).slice(0, 6);
  } catch {
    drafts.value = [];
  } finally {
    loadingDrafts.value = false;
  }
}

function scrollToBottom() {
  nextTick(() => {
    const el = listRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

// ── 附件 ────────────────────────────────────────────────────────
function pickFile() {
  fileInput.value?.click();
}

function addFilesFromList(list) {
  const selected = [...(list || [])];
  if (selected.length === 0) return;
  for (const file of selected) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!SUPPORTED_EXT.includes(ext)) {
      ElMessage.warning(`${file.name} 暂不支持`);
      continue;
    }
    if (file.size > 8 * 1024 * 1024) {
      ElMessage.warning(`${file.name} 超过 8MB`);
      continue;
    }
    if (files.value.length >= 5) {
      ElMessage.warning('一次最多 5 个附件');
      break;
    }
    files.value.push(file);
  }
}

function onFileChange(event) {
  addFilesFromList(event.target.files);
  event.target.value = '';
}

/** 拖拽文件进面板 → 当附件（和点「附件」按钮等价）。 */
function onDrop(event) {
  addFilesFromList(event.dataTransfer?.files);
}

/** 粘贴剪贴板里的图片 / 文件 → 当附件。 */
function onPaste(event) {
  const items = event.clipboardData?.items || [];
  const picked = [];
  for (const item of items) {
    if (item.kind !== 'file') continue;
    const file = item.getAsFile?.();
    if (file) picked.push(file);
  }
  if (picked.length === 0) return;
  event.preventDefault();
  addFilesFromList(picked);
}

// ── 语音输入：浏览器录音 → Qwen3-ASR 转文字（走 /ai/asr）──────────────
const listening = ref(false);
const transcribing = ref(false);
let voiceRecorder = null;
let voiceStream = null;
let voiceChunks = [];

async function toggleVoice() {
  if (transcribing.value) return;
  if (listening.value) {
    try {
      voiceRecorder?.stop();
    } catch {
      // 忽略
    }
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    ElMessage.warning('当前浏览器不支持录音（需要 localhost 或 HTTPS）');
    return;
  }
  try {
    voiceStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    if (err?.name === 'NotFoundError') ElMessage.warning('没有找到麦克风设备（这台机器没检测到录音设备）');
    else if (err?.name === 'NotAllowedError') ElMessage.warning('麦克风权限被拒绝：请在浏览器地址栏里允许使用麦克风');
    else ElMessage.warning(`麦克风不可用：${err.message}`);
    return;
  }
  voiceChunks = [];
  voiceRecorder = new MediaRecorder(voiceStream);
  voiceRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size) voiceChunks.push(event.data);
  };
  voiceRecorder.onstop = async () => {
    listening.value = false;
    try {
      voiceStream?.getTracks?.().forEach((track) => track.stop());
    } catch {
      // 忽略
    }
    voiceStream = null;
    const blob = new Blob(voiceChunks, { type: voiceRecorder?.mimeType || 'audio/webm' });
    if (blob.size < 600) return;
    transcribing.value = true;
    try {
      const base64 = await readFileBase64(blob);
      const result = await api.transcribeVoice({ audio_base64: base64, mime: 'audio/webm' });
      const text = String(result.text || '').trim();
      if (!text) {
        ElMessage.info('没听出文字，再说一次试试');
        return;
      }
      input.value = `${input.value}${input.value ? ' ' : ''}${text}`;
    } catch (err) {
      ElMessage.warning(errorMessage(err, '语音识别失败'));
    } finally {
      transcribing.value = false;
    }
  };
  voiceRecorder.start();
  listening.value = true;
}

/** 会议文件页「唤醒 AI」→ 在助手面板里打开那个会话 */
async function openAssistantSession(sessionId) {
  if (!sessionId) return;
  open.value = true;
  try {
    await loadSessions();
    await openSession(sessionId);
  } catch (err) {
    ElMessage.warning(errorMessage(err, '打开 AI 会话失败'));
  }
}

function onAssistantSessionEvent(event) {
  const sessionId = event?.detail?.sessionId;
  if (sessionId) openAssistantSession(sessionId);
}

function removeFile(index) {
  files.value.splice(index, 1);
}

async function readFileBase64(file) {
  const buffer = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

/**
 * 当前页面属于哪个阶段，用来挑对应的 AI 行为习惯。
 * 用户不用手动选，看到哪个页面就用哪套思考方式。
 */
function currentPhase() {
  const path = String(route.path || '');
  if (/requirements|judgment/.test(path)) return 'requirement';
  if (/design|contracts|materials|diagrams/.test(path)) return 'design';
  if (/execution|tasks|submissions/.test(path)) return 'development';
  if (/reviews|review/.test(path)) return 'review';
  if (/memory|consensus|trunk|goals/.test(path)) return 'exploration';
  return 'all';
}

/**
 * 当前页面上下文。带上它，助手才知道用户在看什么，
 * 不会从项目记忆里挑「最新一条」当成当前对象（实测会答错还答得很笃定）。
 */
function currentPageContext() {
  const query = route.query || {};
  const params = route.params || {};
  const path = String(route.path || '');
  // 路由没配 params 时从路径兜底解析：/project/requirements/detail/<req_xx>
  const fromPath = path.match(/^\/(?:project|platform)\/(?:requirements\/detail|tasks)\/([a-z]+_[0-9a-f]+)/i);

  return {
    page: String(route.name || ''),
    path,
    phase: currentPhase(),
    project_id: activeProjectId.value || '',
    requirement_id: String(params.id || query.requirement_id || query.req_id || (fromPath ? fromPath[1] : '')),
    task_id: String(params.taskId || query.task_id || ''),
  };
}

async function send() {
  const text = input.value.trim();
  if (!text && files.value.length === 0) {
    ElMessage.warning('先输入问题，或丢一份会议记录进来');
    return;
  }
  if (!getToken()) {
    ElMessage.warning('请先登录，AI 才能按你的权限读取项目');
    return;
  }

  const question = text || '（见下面附件）';
  error.value = '';
  const attached = files.value;
  files.value = [];
  input.value = '';

  try {
    const payloadFiles = [];
    for (const file of attached) {
      payloadFiles.push({ name: file.name, content_base64: await readFileBase64(file) });
    }
    // 发到服务端会话：立刻返回 run_id，模型循环在后台跑；页面轮询进度
    busy.value = true;
    if (!currentSessionId.value) await newSession();
    // 带上当前页面上下文：否则助手只能从项目记忆里猜「用户在看什么」，
    // 实测会把最新一条需求当成当前需求，答错对象还答得很笃定。
    await api.sendAgentMessage(currentSessionId.value, {
      content: question,
      files: payloadFiles,
      page_context: currentPageContext(),
    });
    await refreshSession();
    await loadSessions();
    scrollToBottom();
  } catch (err) {
    error.value = errorMessage(err, 'AI 回答失败');
    busy.value = false;
    files.value = attached;
    input.value = text;
    sulk();
  }
}

function retry() {
  if (!pending.value) return;
  input.value = pending.value;
  pending.value = '';
  send();
}

async function clearChat() {
  if (busy.value) return;
  try {
    stopPolling();
    if (currentSessionId.value) await api.deleteAgentSession(currentSessionId.value);
    currentSessionId.value = '';
    rememberSession('');
    messages.value = [];
    error.value = '';
    pending.value = '';
    runningSteps.value = [];
    await newSession();
  } catch (err) {
    ElMessage.error(errorMessage(err, '清空失败'));
  }
}

async function adopt(draft) {
  if (!activeProjectId.value) return;
  busy.value = true;
  try {
    const result = await api.adoptAgentDraft(draft.draft_id, {
      project_id: activeProjectId.value,
    });
    if (result.action === 'manual') {
      ElMessage.success(`已生成操作手册文档 v${result.version}（草稿状态，可在契约与制品页发布）`);
    } else {
      ElMessage.success(`已录入 ${result.created?.length || 0} 条需求`);
    }
    drafts.value = drafts.value.filter((one) => one.draft_id !== draft.draft_id);
    messages.value.push({
      role: 'assistant',
      content: result.action === 'manual'
        ? `已按草稿生成操作手册文档 v${result.version}（draft）。需要发布的话，去「契约与制品」页点发布。`
        : `已把 ${result.created?.length || 0} 条需求草稿录入项目：${(result.created || []).map((one) => one.raw_text).join('；')}`,
      used_refs: [],
      sources: [],
      tool_steps: [],
      tool_notes: [],
    });
    happyUntil.value = Date.now() + 2600;
    scrollToBottom();
  } catch (err) {
    ElMessage.error(errorMessage(err, '采纳草稿失败'));
  } finally {
    busy.value = false;
  }
}

function openRef(message, ref) {
  const source = (message.sources || []).find((one) => one.ref === ref);
  const target = hrefToPath(source?.href);
  if (target) {
    open.value = false;
    window.location.assign(target);
  }
}

function refLabel(message, ref) {
  const source = (message.sources || []).find((one) => one.ref === ref);
  return source ? `${source.type_label}：${source.title}` : ref;
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    if (menuOpen.value) menuOpen.value = false;
    else if (open.value) open.value = false;
  }
}

onMounted(() => {
  loadHistory();
  window.addEventListener('keydown', onKeydown);
  window.addEventListener('sap:assistant-open-session', onAssistantSessionEvent);
  window.addEventListener('resize', clampAll);
  nextTick(clampAll);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('sap:assistant-open-session', onAssistantSessionEvent);
  window.removeEventListener('resize', clampAll);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  if (celebrateTimer) clearTimeout(celebrateTimer);
  stopPolling();
});
</script>

<template>
  <!-- 趴着的时候：右下角一只会呼吸、会打瞌睡的小鲸鲨 Maid -->
  <template v-if="!open">
    <div class="pet-layer">
      <div
        ref="petRef"
        class="pet"
        :class="{ 'pet--dragging': dragging }"
        :style="petPos ? { left: `${petPos.left}px`, top: `${petPos.top}px`, right: 'auto', bottom: 'auto' } : {}"
        :title="busy ? 'AI 助手正在干活…' : 'AI 助手：点我聊聊'"
        @pointerdown="onPointerDown"
        @click="onPetClick"
        @contextmenu="onContextMenu"
      >
        <div class="pet__bubble" :class="{ 'is-busy': busy }">{{ petLabel }}</div>
        <AssistantPetSprite :mood="mood" :size="120" />
      </div>
    </div>

    <!-- 右键菜单 -->
    <div
      v-if="menuOpen"
      class="pet-menu"
      :style="{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }"
      @pointerdown.stop
    >
      <button type="button" class="pet-menu__item" @click="toggle">打开对话</button>
      <button type="button" class="pet-menu__item" @click="resetPos">回到右下角</button>
    </div>
  </template>

  <!-- 点开：助手面板 -->
  <section
    v-else
    ref="panelRef"
    class="assistant"
    :class="{ 'assistant--dragging': panelDragging }"
    :style="panelStyle"
    role="dialog"
    aria-label="AI 助手"
    @dragover.prevent
    @drop.prevent="onDrop"
    @paste="onPaste"
    @pointerdown="onPanelPointerDown"
  >
    <div class="assistant__chat">
      <div class="assistant__sessions">
        <el-select
          :model-value="currentSessionId"
          size="small"
          placeholder="选择会话"
          style="flex: 1"
          @change="openSession"
        >
          <el-option
            v-for="one in sessions"
            :key="one.session_id"
            :label="one.title || '新会话'"
            :value="one.session_id"
          />
        </el-select>
      </div>

      <div ref="listRef" class="assistant__list">
      <div v-if="!messages.length && !pending" class="assistant__empty">
        <template v-if="activeProjectId">
          <p>我是这个项目的 AI 助手，能替你跑腿：</p>
          <ul>
            <li>查需求、任务、评审、记忆：「迁移到 /sap-cloud 的需求做了吗？谁提的？」</li>
            <li>看代码仓库：最近提交、某个文件、源码里搜关键字</li>
            <li>写操作手册：先看有没有旧版本，有功能改动就只改对应章节</li>
            <li>整理会议记录：把 docx 丢进来，我拆成需求草稿，你确认后录入</li>
            <li>装软件、跑命令、写脚本、读写文件、查数据库</li>
          </ul>
        </template>
        <template v-else>
          <p>我是平台侧的 AI 助手，不选项目也能干活：</p>
          <ul>
            <li>跑命令、装软件、写脚本、读写文件</li>
            <li>查环境：GPU、版本、端口、日志</li>
            <li>问某个项目的需求、任务、代码时，先选中项目</li>
          </ul>
        </template>
      </div>

      <div
        v-for="(message, index) in messages"
        :key="index"
        class="assistant__msg"
        :class="`assistant__msg--${message.role}`"
      >
        <div class="assistant__bubble">
          <div v-if="message.attachments?.length" class="assistant__files">
            <el-tag
              v-for="name in message.attachments"
              :key="name"
              size="small"
              effect="plain"
              type="info"
            >
              {{ name }}
            </el-tag>
          </div>
          <div class="assistant__answer">{{ message.content }}</div>
          <div v-if="message.tool_steps?.length" class="assistant__tools">
            <details>
              <summary>调用了 {{ message.tool_steps.length }} 次工具</summary>
              <ol>
                <li
                  v-for="(step, stepIndex) in message.tool_steps"
                  :key="stepIndex"
                  :class="{ 'is-failed': !step.ok }"
                >
                  <span class="mono">{{ step.name }}</span>
                  <span v-if="step.ok" class="muted">{{ step.summary }}</span>
                  <span v-else class="assistant__tool-error">{{ step.error }}</span>
                </li>
              </ol>
            </details>
          </div>
          <div v-if="message.used_refs?.length" class="assistant__refs">
            <span class="muted">依据</span>
            <button
              v-for="ref in message.used_refs"
              :key="ref"
              type="button"
              class="assistant__ref"
              :title="refLabel(message, ref)"
              @click="openRef(message, ref)"
            >
              {{ refLabel(message, ref) }}
            </button>
          </div>
          <div v-for="(note, noteIndex) in message.tool_notes || []" :key="`n-${noteIndex}`" class="assistant__note">
            {{ note }}
          </div>
        </div>
      </div>

      <div v-if="pending" class="assistant__msg assistant__msg--user">
        <div class="assistant__bubble">{{ pending }}</div>
      </div>
      <div v-if="busy" class="assistant__typing">AI 正在查记忆、调用工具并回答…</div>

      <div v-if="error" class="assistant__error">
        <el-alert type="warning" show-icon :closable="false" :title="error" />
        <el-button v-if="pending && !busy" size="small" plain type="primary" @click="retry">
          重试
        </el-button>
      </div>

      <!-- 待确认草稿：手册 / 需求，人点确认才真正写入 -->
      <div v-if="drafts.length" class="assistant__drafts">
        <div class="assistant__drafts-title">待你确认（{{ drafts.length }}）</div>
        <div v-for="draft in drafts" :key="draft.draft_id" class="assistant__draft">
          <div class="assistant__draft-head">
            <el-tag size="small" effect="plain" type="warning">
              {{ draft.action === 'manual' ? '操作手册' : '需求' }}
            </el-tag>
            <strong>{{ draft.summary }}</strong>
          </div>
          <div class="assistant__draft-body">
            <template v-if="draft.action === 'manual'">
              <div class="muted">{{ draft.payload.data?.summary }}</div>
              <div v-if="draft.payload.data?.reason" class="muted">
                改动原因：{{ draft.payload.data.reason }}
              </div>
              <div class="assistant__draft-sections">
                <span
                  v-for="section in draft.payload.data?.sections || []"
                  :key="section.title"
                  class="assistant__draft-section"
                >
                  {{ section.title }}
                </span>
              </div>
            </template>
            <template v-else>
              <ul class="assistant__draft-list">
                <li v-for="(item, index) in draft.payload.data?.items || []" :key="index">
                  {{ item.raw_text }}
                </li>
              </ul>
            </template>
          </div>
          <el-button size="small" type="primary" plain @click="adopt(draft)">确认采纳</el-button>
        </div>
      </div>
      <div v-else-if="loadingDrafts" class="assistant__typing muted">正在检查待确认草稿…</div>
      <div v-if="busy && runningSteps.length" class="assistant__running">
        <div
          v-for="(step, stepIndex) in runningSteps.slice(-3)"
          :key="stepIndex"
          class="assistant__running-step"
        >
          <span class="mono">{{ step.name }}</span>
          <span v-if="step.ok" class="muted">{{ step.summary }}</span>
          <span v-else class="assistant__tool-error">{{ step.error }}</span>
        </div>
      </div>
    </div>
    </div>

    <div class="assistant__actions">
      <el-tooltip content="新会话" placement="top" :show-after="200">
        <el-button size="small" text :disabled="busy" @click="newSession">
          <el-icon><Plus /></el-icon>
        </el-button>
      </el-tooltip>
      <el-tooltip content="清空当前会话" placement="top" :show-after="200">
        <el-button size="small" text :disabled="busy" @click="clearChat">
          <el-icon><Delete /></el-icon>
        </el-button>
      </el-tooltip>
      <el-tooltip :content="maximized ? '缩小' : '最大化'" placement="top" :show-after="200">
        <el-button size="small" type="primary" plain @click="toggleMaximize">
          <el-icon><FullScreen /></el-icon>
        </el-button>
      </el-tooltip>
      <el-tooltip content="收起" placement="top" :show-after="200">
        <el-button size="small" text @click="open = false">
          <el-icon><Close /></el-icon>
        </el-button>
      </el-tooltip>
    </div>

    <aside class="assistant__pet" title="按住拖动面板">
      <AssistantPetSprite :mood="mood" :size="176" />
      <span class="assistant__pet-label">{{ petLabel }}</span>
    </aside>

    <div class="assistant__composer">
      <div v-if="files.length" class="assistant__attachments">
        <el-tag
          v-for="(file, index) in files"
          :key="`${file.name}-${index}`"
          closable
          size="small"
          @close="removeFile(index)"
        >
          {{ file.name }}
        </el-tag>
      </div>
      <div class="assistant__input-row">
        <el-button
          class="assistant__icon"
          plain
          title="附件"
          :disabled="busy"
          @click="pickFile"
        >
          <el-icon><Paperclip /></el-icon>
        </el-button>
        <el-input
          v-model="input"
          type="textarea"
          :rows="2"
          resize="none"
          :disabled="busy"
          placeholder="问项目里的事，或把会议记录 docx 丢进来…"
          @keydown.enter.exact.prevent="send"
        />
        <el-button
          v-if="busy"
          class="assistant__icon"
          type="danger"
          title="停止"
          @click="stopRun"
        >
          <el-icon><VideoPause /></el-icon>
        </el-button>
        <el-button
          v-else
          class="assistant__icon"
          :type="listening || transcribing ? 'primary' : 'default'"
          :plain="!(listening || transcribing)"
          :title="transcribing ? '转写中…' : listening ? '停止语音' : '语音输入'"
          :disabled="busy"
          @click="toggleVoice"
        >
          <el-icon :class="{ 'is-spin': transcribing }">
            <Loading v-if="transcribing" />
            <Microphone v-else />
          </el-icon>
        </el-button>
        <el-button
          class="assistant__icon assistant__icon--send"
          type="primary"
          title="发送"
          @click="send"
        >
          <el-icon><Promotion /></el-icon>
        </el-button>
      </div>
      <input
        ref="fileInput"
        class="assistant__file-input"
        type="file"
        multiple
        accept=".docx,.txt,.md,.markdown,.json,.csv,.log,.yaml,.yml,.png,.jpg,.jpeg,.webp,.gif,.bmp"
        @change="onFileChange"
      >
    </div>
  </section>
</template>

<style scoped>
/* ── 宠物 ─────────────────────────────────────────────────────── */
.pet-layer {
  position: fixed;
  inset: 0;
  z-index: 1999;
  pointer-events: none;
}

.pet {
  position: fixed;
  right: 20px;
  bottom: 84px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 2px;
  border: none;
  background: transparent;
  cursor: grab;
  pointer-events: auto;
  touch-action: none;
  transition: filter 0.2s ease;
}

.pet:hover {
  filter: drop-shadow(0 6px 14px rgba(57, 69, 127, 0.28));
}

.pet--dragging {
  cursor: grabbing;
  filter: drop-shadow(0 10px 18px rgba(57, 69, 127, 0.34));
}

.pet__bubble {
  position: absolute;
  right: 0;
  bottom: 126px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--sap-bg-card);
  color: var(--sap-text);
  font-size: var(--sap-font-sm);
  font-weight: 600;
  line-height: 1.6;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(46, 42, 36, 0.12);
  pointer-events: none;
  animation: pet-bubble-float 3.2s ease-in-out infinite;
}

.pet__bubble::after {
  content: '';
  position: absolute;
  right: 22px;
  bottom: -4px;
  width: 8px;
  height: 8px;
  background: inherit;
  transform: rotate(45deg);
}

.pet__bubble.is-busy {
  color: var(--sap-warning);
}

@keyframes pet-bubble-float {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-3px);
  }
}

.pet-menu {
  position: fixed;
  z-index: 2002;
  min-width: 132px;
  padding: 4px;
  border-radius: var(--sap-radius);
  background: var(--sap-bg-card);
  box-shadow: 0 2px 8px rgba(46, 42, 36, 0.1);
}

.pet-menu__item {
  display: block;
  width: 100%;
  padding: 6px 10px;
  border: none;
  border-radius: var(--sap-radius-sm);
  background: transparent;
  color: var(--sap-text);
  font-size: var(--sap-font-sm);
  text-align: left;
  cursor: pointer;
}

.pet-menu__item:hover {
  background: var(--sap-bg-hover);
}

/* ── 助手面板：扁平化，白底细边，无圆角卡片感 ─────────────────────── */
.assistant {
  position: fixed;
  right: 24px;
  bottom: 84px;
  z-index: 2001;
  display: grid;
  /* 以看板娘 180×180 方块为锚点：右列 180 宽，其余围绕它排 */
  grid-template-columns: minmax(0, 1fr) 180px;
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'chat actions'
    'chat pet'
    'composer composer';
  gap: var(--sap-gap);
  padding: var(--sap-gap);
  /* 扁长：宽大于高，只有一条细边 */
  width: min(760px, calc(100vw - 32px));
  height: min(340px, calc(100vh - 120px));
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius);
  background: var(--sap-bg-card);
  box-shadow: 0 1px 4px rgba(46, 42, 36, 0.08);
  overflow: hidden;
}

.assistant--dragging {
  box-shadow: 0 6px 20px rgba(46, 42, 36, 0.12);
}

.assistant__actions {
  grid-area: actions;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  cursor: move;
  user-select: none;
}

.assistant__chat {
  grid-area: chat;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius-sm);
  background: var(--sap-bg-inset);
  overflow: hidden;
}

/* 看板娘：180×180 正方形，布局以它为锚点 */
.assistant__pet {
  grid-area: pet;
  position: relative;
  align-self: center;
  width: 180px;
  height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius-sm);
  background: var(--sap-bg-soft);
  cursor: move;
  user-select: none;
}

.assistant__pet-label {
  position: absolute;
  bottom: 4px;
  left: 50%;
  transform: translateX(-50%);
  padding: 0 8px;
  border-radius: 999px;
  background: var(--sap-bg-card);
  font-size: var(--sap-font-xs);
  color: var(--sap-text-3);
  white-space: nowrap;
}

.assistant__list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.assistant__empty {
  font-size: var(--sap-font-sm);
  line-height: 1.8;
}

.assistant__empty ul {
  margin: var(--sap-gap) 0 0;
  padding-left: var(--sap-pad);
}

.assistant__msg {
  display: flex;
}

.assistant__msg--user {
  justify-content: flex-end;
}

.assistant__bubble {
  max-width: 90%;
  padding: var(--sap-pad);
  border-radius: var(--sap-radius-lg);
  line-height: 1.7;
  font-size: var(--sap-font-sm);
  word-break: break-word;
}

.assistant__msg--user .assistant__bubble {
  background: var(--sap-primary-soft);
}

.assistant__msg--assistant .assistant__bubble {
  background: var(--sap-bg-card);
}

.assistant__answer {
  white-space: pre-wrap;
}

.assistant__files {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
  margin-bottom: var(--sap-gap);
}

.assistant__tools {
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
  color: var(--sap-text-3);
}

.assistant__tools summary {
  cursor: pointer;
}

.assistant__tools ol {
  margin: var(--sap-gap) 0 0;
  padding-left: var(--sap-pad);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.assistant__tools li.is-failed {
  color: var(--sap-danger);
}

.assistant__tool-error {
  color: var(--sap-danger);
  margin-left: var(--sap-gap);
}

.assistant__refs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
  align-items: center;
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
}

.assistant__ref {
  border: 1px solid var(--sap-border);
  background: var(--sap-bg-card);
  color: var(--sap-link);
  border-radius: var(--sap-radius-sm);
  padding: 0 var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 22px;
  cursor: pointer;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assistant__note {
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
  color: var(--sap-warning);
}

.assistant__typing {
  font-size: var(--sap-font-sm);
  color: var(--sap-text-3);
}

.assistant__error {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  align-items: flex-start;
}

.assistant__drafts {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  border-radius: var(--sap-radius);
  background: var(--sap-bg-card);
}

.assistant__drafts-title {
  font-weight: 600;
  font-size: var(--sap-font-sm);
}

.assistant__draft {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-gap);
  border-radius: var(--sap-radius-sm);
  background: var(--sap-bg-inset);
}

.assistant__draft-head {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  font-size: var(--sap-font-sm);
}

.assistant__draft-body {
  font-size: var(--sap-font-xs);
  line-height: 1.7;
}

.assistant__draft-sections {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: var(--sap-gap);
}

.assistant__draft-section {
  padding: 0 6px;
  border-radius: var(--sap-radius-sm);
  background: var(--sap-bg-soft);
  font-size: var(--sap-font-xs);
  line-height: 20px;
}

.assistant__draft-list {
  margin: 0;
  padding-left: var(--sap-pad);
}

.assistant__composer {
  grid-area: composer;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.assistant__attachments {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
}

/* 输入框 + 图标按钮装进同一个圆角框：发送 / 麦克风在框内右端 */
.assistant__input-row {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  padding: 2px 4px;
  border: 1px solid var(--sap-border);
  border-radius: var(--sap-radius);
  background: var(--sap-bg-card);
}

.assistant__input-row :deep(.el-textarea) {
  flex: 1;
  min-width: 0;
}

.assistant__input-row :deep(.el-textarea__inner) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding: 6px 8px;
  font-size: var(--sap-font-sm);
}

/* 输入框里的图标按钮：给足尺寸 + 对比色，别缩成小灰点 */
.assistant__icon {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  padding: 0;
  font-size: 18px;
}

.assistant__icon--send {
  width: 48px;
}

.assistant__icon :deep(.el-icon) {
  font-size: 18px;
}

.assistant__icon :deep(.is-spin) {
  animation: assistant-spin 1s linear infinite;
}

@keyframes assistant-spin {
  to {
    transform: rotate(360deg);
  }
}

.assistant__file-input {
  display: none;
}

@media (max-width: 768px) {
  .pet {
    right: 12px;
    bottom: 78px;
  }

  .assistant {
    right: 16px;
    bottom: 76px;
    width: calc(100vw - 32px);
    height: calc(100vh - 140px);
  }
}

.assistant__sessions {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  padding: 8px 8px 0;
}

.assistant__running {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-gap) var(--sap-pad);
  border-top: 1px solid var(--sap-border-soft);
  font-size: var(--sap-font-xs);
}

.assistant__running-step {
  display: flex;
  gap: var(--sap-gap);
  align-items: baseline;
  overflow-wrap: anywhere;
}
</style>
