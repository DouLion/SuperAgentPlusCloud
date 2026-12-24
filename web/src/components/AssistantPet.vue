<script setup>
// 全局 AI 助手：像桌面宠物一样常驻右下角——没事趴着打瞌睡，点一下就能对话、
// 上传会议记录、生成/更新操作手册、把意见整理成需求草稿。
// 形象是原创 Q 版鲸鲨 Maid（参考 dsh-pet 的大肥鱼形象语言重绘，未使用其素材）。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage, getToken } from '../api.js';
import { hrefToPath, normalizeProjectId } from '../nav.js';
import AssistantMascot from './AssistantMascot.vue';
import AssistantMascotClaude from './AssistantMascotClaude.vue';
import { currentTheme } from '../theme.js';

const props = defineProps({
  projectId: { type: String, default: '' },
  projectName: { type: String, default: '' },
});

const route = useRoute();

const POS_KEY = 'sap.assistant.pos';
const SUPPORTED_EXT = ['docx', 'txt', 'md', 'markdown', 'json', 'csv', 'log', 'yaml', 'yml'];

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
const menuOpen = ref(false);
const menuPos = ref({ x: 0, y: 0 });
const petRef = ref(null);

// 形象跟着主题走：浅宣纸 → Claude 风橘发少女（暖色系）；高对比度 → 鲸鲨 Maid（蓝白）
const mascot = computed(() => (currentTheme.value === 'contrast' ? AssistantMascot : AssistantMascotClaude));

// 宠物位置：拖过就记住，没拖过用默认右下角
const petPos = ref(readPos());
const dragging = ref(false);
const dragStart = ref({ x: 0, y: 0, left: 0, top: 0 });
const dragMoved = ref(0);

function readPos() {
  try {
    const raw = localStorage.getItem(POS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) return parsed;
  } catch {
    // 忽略损坏的本地记录
  }
  return null;
}

function savePos(pos) {
  petPos.value = pos;
  try {
    localStorage.setItem(POS_KEY, JSON.stringify(pos));
  } catch {
    // 位置存不下不影响使用
  }
}

const activeProjectId = computed(
  () => normalizeProjectId(props.projectId || route.query?.project_id) || '',
);

const storageKey = computed(() => `sap.assistant.${activeProjectId.value || 'global'}`);

const mood = computed(() => {
  if (busy.value) return 'busy';
  if (Date.now() < happyUntil.value) return 'happy';
  if (messages.value.length === 0) return 'sleep';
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
  } catch {
    // 忽略
  }
  petPos.value = null;
  menuOpen.value = false;
  ElMessage.success('宠物已回到右下角');
}

function onContextMenu(event) {
  event.preventDefault();
  menuPos.value = { x: event.clientX, y: event.clientY };
  menuOpen.value = !menuOpen.value;
}

// ── 对话历史（每个项目一份） ──────────────────────────────────────
function saveHistory() {
  try {
    localStorage.setItem(storageKey.value, JSON.stringify(messages.value.slice(-40)));
  } catch {
    // 历史只是便利，存不下不影响对话
  }
}

function loadHistory() {
  if (!storageKey.value) return;
  try {
    const raw = localStorage.getItem(storageKey.value);
    const parsed = raw ? JSON.parse(raw) : [];
    messages.value = Array.isArray(parsed) ? parsed : [];
  } catch {
    messages.value = [];
  }
}

watch(storageKey, () => {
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

function onFileChange(event) {
  const selected = [...(event.target.files || [])];
  if (selected.length === 0) return;
  if (files.value.length + selected.length > 5) {
    ElMessage.warning('一次最多 5 个附件');
    return;
  }
  for (const file of selected) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!SUPPORTED_EXT.includes(ext)) {
      ElMessage.warning(`${file.name} 暂不支持，可用 docx / txt / md`);
      continue;
    }
    if (file.size > 8 * 1024 * 1024) {
      ElMessage.warning(`${file.name} 超过 8MB`);
      continue;
    }
    files.value.push(file);
  }
  event.target.value = '';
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
  busy.value = true;
  error.value = '';
  pending.value = question;
  const attached = files.value;
  files.value = [];
  input.value = '';
  scrollToBottom();

  try {
    const payloadFiles = [];
    for (const file of attached) {
      payloadFiles.push({ name: file.name, content_base64: await readFileBase64(file) });
    }
    const history = messages.value.map((message) => ({
      role: message.role,
      content: message.content,
    }));
    const result = await api.chatWithMemory({
      project_id: activeProjectId.value || undefined,
      messages: [...history, { role: 'user', content: question }],
      files: payloadFiles,
    });

    messages.value.push({
      role: 'user',
      content: question,
      attachments: attached.map((file) => file.name),
    });
    messages.value.push({
      role: 'assistant',
      content: result.answer,
      used_refs: result.used_refs || [],
      sources: result.sources || [],
      context: result.context || null,
      tool_steps: result.tool_steps || [],
      tool_notes: result.tool_notes || [],
    });
    happyUntil.value = Date.now() + 2600;
    pending.value = '';
    saveHistory();
    await loadDrafts();
    scrollToBottom();
  } catch (err) {
    error.value = errorMessage(err, 'AI 回答失败');
    files.value = attached;
    input.value = text;
  } finally {
    busy.value = false;
  }
}

function retry() {
  if (!pending.value) return;
  input.value = pending.value;
  pending.value = '';
  send();
}

function clearChat() {
  if (busy.value) return;
  messages.value = [];
  error.value = '';
  pending.value = '';
  try {
    localStorage.removeItem(storageKey.value);
  } catch {
    // 忽略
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
    saveHistory();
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
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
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
        :style="petPos ? { left: `${petPos.left}px`, top: `${petPos.top}px` } : {}"
        :title="busy ? 'AI 助手正在干活…' : 'AI 助手：点我聊聊'"
        @pointerdown="onPointerDown"
        @click="onPetClick"
        @contextmenu="onContextMenu"
      >
        <div class="pet__bubble" :class="{ 'is-busy': busy }">{{ petLabel }}</div>
        <component :is="mascot" :mood="mood" :size="120" />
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
  <section v-else class="assistant" role="dialog" aria-label="AI 助手">
    <header class="assistant__head">
      <component :is="mascot" :mood="mood" :size="40" />
      <div class="assistant__title">
        <strong>AI 助手</strong>
        <span class="assistant__sub">
          {{ activeProjectId ? `${projectName || '当前项目'} · 项目里的事都能问我` : '先选项目，我才能干活' }}
        </span>
      </div>
      <el-button size="small" text :disabled="busy" @click="clearChat">清空</el-button>
      <el-button size="small" text @click="open = false">收起</el-button>
    </header>

    <div ref="listRef" class="assistant__list">
      <div v-if="!messages.length && !pending" class="assistant__empty">
        <p>我是这个项目的 AI 助手，能替你跑腿：</p>
        <ul>
          <li>查需求、任务、评审、记忆：「迁移到 /sap-cloud 的需求做了吗？谁提的？」</li>
          <li>看代码仓库：最近提交、某个文件、源码里搜关键字</li>
          <li>写操作手册：先看有没有旧版本，有功能改动就只改对应章节</li>
          <li>整理会议记录：把 docx 丢进来，我拆成需求草稿，你确认后录入</li>
        </ul>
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
    </div>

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
        <el-input
          v-model="input"
          type="textarea"
          :rows="2"
          resize="none"
          :disabled="busy"
          placeholder="问项目里的事，或把会议记录 docx 丢进来…"
          @keydown.enter.exact.prevent="send"
        />
        <div class="assistant__send">
          <el-button size="small" :disabled="busy" @click="pickFile">附件</el-button>
          <el-button size="small" type="primary" :loading="busy" @click="send">发送</el-button>
        </div>
      </div>
      <input
        ref="fileInput"
        class="assistant__file-input"
        type="file"
        multiple
        accept=".docx,.txt,.md,.markdown,.json,.csv,.log,.yaml,.yml"
        @change="onFileChange"
      >
      <div class="assistant__foot muted">Enter 发送 · Shift+Enter 换行 · 草稿需你确认才生效</div>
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
  bottom: 118px;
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

/* ── 助手面板 ─────────────────────────────────────────────────── */
.assistant {
  position: fixed;
  right: 24px;
  bottom: 84px;
  z-index: 2001;
  display: flex;
  flex-direction: column;
  width: min(420px, calc(100vw - 32px));
  height: min(640px, calc(100vh - 120px));
  border-radius: var(--sap-radius-lg);
  background: var(--sap-bg-card);
  box-shadow: 0 8px 28px rgba(46, 42, 36, 0.22);
  overflow: hidden;
}

.assistant__head {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-soft);
}

.assistant__title {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.assistant__sub {
  font-size: var(--sap-font-xs);
  color: var(--sap-text-3);
  /* 项目名长短不一：单行省略，不许把头部撑成三行 */
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assistant__list {
  flex: 1;
  overflow-y: auto;
  padding: var(--sap-pad);
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  background: var(--sap-bg-inset);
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
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-top: 1px solid var(--sap-border-soft);
}

.assistant__attachments {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sap-gap);
}

.assistant__input-row {
  display: flex;
  gap: var(--sap-gap);
  align-items: flex-end;
}

.assistant__input-row :deep(.el-textarea) {
  flex: 1;
}

.assistant__send {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.assistant__file-input {
  display: none;
}

.assistant__foot {
  font-size: var(--sap-font-xs);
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
</style>
