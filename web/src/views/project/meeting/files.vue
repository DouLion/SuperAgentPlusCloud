<script setup>
// 会议 · 会议文件：看录音与转写文件；只有在这里发问「唤醒 AI」才会去分析文字。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import Panel from '../../../components/Panel.vue';
import EmptyState from '../../../components/EmptyState.vue';

const route = useRoute();
const router = useRouter();
const projectId = computed(() => String(route.query?.project_id || ''));

const loading = ref(false);
const meetings = ref([]);
const currentId = ref('');
const detail = ref(null);
const detailLoading = ref(false);
const question = ref('');
const asking = ref(false);
const playingSeq = ref(0);
const audioEl = ref(null);

let pollTimer = null;

const current = computed(() => meetings.value.find((one) => one.meeting_id === currentId.value) || null);
const segments = computed(() => detail.value?.segments || []);
const transcriptUrl = computed(() => (detail.value
  ? `/sap-cloud/api/meetings/${detail.value.meeting_id}/transcript?download=1`
  : ''));

function formatClock(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hh = String(Math.floor(total / 3600)).padStart(2, '0');
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatDate(value) {
  return String(value || '').replace('T', ' ').slice(0, 16);
}

function durationText(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  if (total < 60) return `${total} 秒`;
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  if (mm < 60) return `${mm} 分 ${ss} 秒`;
  return `${Math.floor(mm / 60)} 小时 ${mm % 60} 分`;
}

function audioUrl(name) {
  if (!detail.value) return '';
  return `/sap-cloud/api/meetings/${detail.value.meeting_id}/audio/${encodeURIComponent(name)}`;
}

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPoll() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    if (!currentId.value) return;
    try {
      await open(currentId.value, true);
      if (detail.value?.status !== 'recording') stopPoll();
    } catch {
      // 下一轮再试
    }
  }, 4000);
}

async function load() {
  loading.value = true;
  try {
    const result = await api.listMeetings(projectId.value);
    meetings.value = result.meetings || [];
    if (!currentId.value || !meetings.value.some((one) => one.meeting_id === currentId.value)) {
      currentId.value = meetings.value[0]?.meeting_id || '';
    }
    if (currentId.value) await open(currentId.value);
    else detail.value = null;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载会议文件失败'));
  } finally {
    loading.value = false;
  }
}

async function open(id, silent = false) {
  if (!id) return;
  currentId.value = id;
  detailLoading.value = !silent;
  try {
    detail.value = await api.getMeeting(id);
    if (detail.value?.status === 'recording') startPoll();
    else stopPoll();
  } catch (err) {
    if (!silent) ElMessage.error(errorMessage(err, '打开会议失败'));
  } finally {
    detailLoading.value = false;
  }
}

function playSegment(seg) {
  if (!seg.audio) return;
  playingSeq.value = seg.seq;
  const el = audioEl.value;
  if (!el) return;
  el.src = audioUrl(seg.audio);
  el.play().catch(() => {});
}

async function removeMeeting() {
  if (!detail.value) return;
  try {
    await ElMessageBox.confirm(`删除会议「${detail.value.title}」？音频和转写文件都会删掉。`, '删除确认', { type: 'warning' });
  } catch {
    return;
  }
  try {
    await api.deleteMeeting(detail.value.meeting_id);
    ElMessage.success('已删除');
    currentId.value = '';
    detail.value = null;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  }
}

async function wakeAi() {
  const q = question.value.trim();
  if (!q) {
    ElMessage.warning('写下你要问 AI 什么，例如「帮我看看这个方案合理不合理」');
    return;
  }
  if (!detail.value) return;
  asking.value = true;
  try {
    const result = await api.askMeeting(detail.value.meeting_id, q);
    question.value = '';
    window.dispatchEvent(new CustomEvent('sap:assistant-open-session', { detail: { sessionId: result.session_id } }));
    ElMessage.success('已唤醒 AI 助手（右下角），它看过这场会议的转录后会回答');
  } catch (err) {
    ElMessage.error(errorMessage(err, '唤醒 AI 失败'));
  } finally {
    asking.value = false;
  }
}

onMounted(load);
onBeforeUnmount(stopPoll);
watch(projectId, () => {
  currentId.value = '';
  detail.value = null;
  load();
});
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">会议文件</h2>
        <p class="page-subtitle">
          每场会议的录音分块与转写文字都落成了文件。这里只存档；想让 AI 分析，在下面「唤醒 AI」里发问才会动。
        </p>
      </div>
      <div class="header-actions">
        <el-button size="small" @click="load">刷新</el-button>
        <el-button size="small" type="primary" plain @click="router.push({ name: 'meeting-record', query: { project_id: projectId } })">
          去录音
        </el-button>
      </div>
    </div>

    <EmptyState v-if="!loading && !meetings.length" description="这个项目还没有会议录音">
      <el-button type="primary" plain @click="router.push({ name: 'meeting-record', query: { project_id: projectId } })">
        开始第一场录音
      </el-button>
    </EmptyState>

    <div v-else class="meeting-layout">
      <aside class="meeting-list">
        <button
          v-for="one in meetings"
          :key="one.meeting_id"
          type="button"
          class="meeting-item"
          :class="{ 'is-active': one.meeting_id === currentId }"
          @click="open(one.meeting_id)"
        >
          <span class="meeting-item__title">{{ one.title }}</span>
          <span class="meeting-item__meta muted">
            {{ formatDate(one.created_at) }} · {{ durationText(one.duration_ms) }} ·
            {{ one.chunk_count || 0 }} 段
          </span>
          <span class="meeting-item__status" :class="{ 'is-recording': one.status === 'recording' }">
            {{ one.status === 'recording' ? '录音中' : '已结束' }}
          </span>
        </button>
      </aside>

      <div class="meeting-detail" v-if="detail">
        <div class="meeting-head">
          <div>
            <h3 class="meeting-head__title">{{ detail.title }}</h3>
            <div class="muted">
              {{ formatDate(detail.created_at) }} 开始 · {{ durationText(detail.duration_ms) }} ·
              {{ detail.transcript_chars || 0 }} 字 · {{ detail.chunk_count || 0 }} 段音频
            </div>
          </div>
          <div class="meeting-head__actions">
            <a class="meeting-download" :href="transcriptUrl" target="_blank" rel="noreferrer">下载 transcript.md</a>
            <el-button size="small" text type="danger" @click="removeMeeting">删除</el-button>
          </div>
        </div>

        <Panel title="唤醒 AI">
          <p class="muted wake-hint">
            录音和转写本身不做任何分析。只有在这里发问，AI 助手才会拿到这场会议的转写文字去思考、调工具。
          </p>
          <div class="wake-row">
            <el-input
              v-model="question"
              type="textarea"
              :rows="2"
              resize="none"
              placeholder="例如：帮我看看这个方案合理不合理 / 别人是怎么做的？"
              @keydown.enter.exact.prevent="wakeAi"
            />
            <el-button type="primary" :loading="asking" @click="wakeAi">唤醒 AI</el-button>
          </div>
        </Panel>

        <Panel :title="`转写文字（${segments.length} 段）`">
          <template #extra>
            <span class="muted">点某一段可以听那一段的录音</span>
            <audio ref="audioEl" controls class="meeting-audio" preload="none"></audio>
          </template>
          <div v-if="!segments.length" class="muted">这场会议还没有转写文字。</div>
          <div v-else class="meeting-lines">
            <div
              v-for="seg in segments"
              :key="seg.seq"
              class="meeting-line"
              :class="{ 'is-playing': playingSeq === seg.seq }"
              @click="playSegment(seg)"
            >
              <span class="meeting-line__time mono">{{ formatClock(seg.started_ms) }}</span>
              <span class="meeting-line__text">
                {{ seg.error ? `（第 ${seg.seq} 段转写失败：${seg.error}）` : seg.text || '（没听出文字）' }}
              </span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  </div>
</template>

<style scoped>
.meeting-layout {
  display: flex;
  gap: var(--sap-gap);
  align-items: flex-start;
}

.meeting-list {
  width: 288px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  max-height: calc(100vh - 180px);
  overflow-y: auto;
}

.meeting-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border: none;
  border-radius: var(--sap-radius);
  cursor: pointer;
}

.meeting-item.is-active {
  background: var(--sap-primary-soft);
}

.meeting-item__title {
  font-weight: 600;
  word-break: break-word;
}

.meeting-item__meta {
  font-size: var(--sap-font-xs);
}

.meeting-item__status {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.meeting-item__status.is-recording {
  color: var(--sap-danger);
}

.meeting-detail {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.meeting-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--sap-gap);
}

.meeting-head__title {
  margin: 0 0 4px;
  font-size: var(--sap-font-lg);
}

.meeting-head__actions {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
}

.meeting-download {
  color: var(--sap-link);
  font-size: var(--sap-font-sm);
}

.wake-hint {
  margin: 0 0 var(--sap-gap);
}

.wake-row {
  display: flex;
  gap: var(--sap-gap);
  align-items: flex-end;
}

.meeting-audio {
  height: 32px;
}

.meeting-lines {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  max-height: 46vh;
  overflow-y: auto;
}

.meeting-line {
  display: flex;
  gap: var(--sap-gap);
  padding: 4px 8px;
  border-radius: var(--sap-radius-sm);
  cursor: pointer;
  line-height: 1.6;
}

.meeting-line:hover,
.meeting-line.is-playing {
  background: var(--sap-bg-hover);
}

.meeting-line__time {
  flex: none;
  color: var(--sap-muted);
  font-size: var(--sap-font-xs);
  padding-top: 2px;
}

.meeting-line__text {
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
