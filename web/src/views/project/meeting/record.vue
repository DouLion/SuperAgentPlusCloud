<script setup>
// 会议 · 音频录制：只录音 + 转写，不做任何分析。
// 长会议策略：每 15 秒切成一小块 → 立刻上传 → 服务端存音频 + 调 Qwen3-ASR 转文字 → 追加文件。
// 浏览器内存里只有当前这一小块；刷新 / 断线最多丢当前这一块（已传的都在服务端）。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage, openStream } from '../../../api.js';
import Panel from '../../../components/Panel.vue';
import AsrStatusIcon from '../../../components/AsrStatusIcon.vue';

const route = useRoute();
const router = useRouter();
const projectId = computed(() => String(route.query?.project_id || ''));

const CHUNK_MS = 2000;

const title = ref('');
const recording = ref(false);
const starting = ref(false);
const meetingId = ref('');
const segments = ref([]);
const elapsedMs = ref(0);
const pending = ref(0);
const lastError = ref('');
const asrStatus = ref(null);

let stream = null;
let currentRecorder = null;
let elapsedTimer = null;
let wakeLock = null;
let seq = 0;
let startedAt = 0;
let uploadChain = Promise.resolve();
let runToken = 0;
/** SSE 连接的 AbortController：停止录音时关掉 */
let streamAbort = null;

const clockText = computed(() => formatClock(elapsedMs.value));
const totalChars = computed(() => segments.value.reduce((sum, one) => sum + (one.chars || 0), 0));
/** 还在后台转写的段数：pending（已上传未开始）+ partial（正在出字）。 */
const transcribingCount = computed(
  () => segments.value.filter((one) => one.status === 'pending' || one.status === 'partial').length,
);

function formatClock(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hh = String(Math.floor(total / 3600)).padStart(2, '0');
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function blobToBase64(blob) {
  return blob.arrayBuffer().then((buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 按 seq 找到或占位一段，返回可写的对象（Vue 响应式数组里的元素）。 */
function upsertSegment(patch) {
  const index = segments.value.findIndex((one) => one.seq === patch.seq);
  if (index >= 0) {
    segments.value[index] = { ...segments.value[index], ...patch };
  } else {
    segments.value.push(patch);
  }
  segments.value.sort((a, b) => a.seq - b.seq);
}

/**
 * 订阅实时转写。用 fetch + ReadableStream 而不是 EventSource：
 * EventSource 带不了 Authorization 头，而 Center 的接口要 Bearer。
 */
async function subscribeStream(targetMeetingId) {
  const controller = new AbortController();
  streamAbort = controller;
  try {
    const response = await openStream(`/meetings/${encodeURIComponent(targetMeetingId)}/stream`, {
      signal: controller.signal,
    });
    if (!response.ok || !response.body) return;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pendingText = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pendingText += decoder.decode(value, { stream: true });
      let boundary = pendingText.indexOf('\n\n');
      while (boundary >= 0) {
        const chunk = pendingText.slice(0, boundary);
        pendingText = pendingText.slice(boundary + 2);
        boundary = pendingText.indexOf('\n\n');
        for (const line of chunk.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const body = trimmed.slice(5).trim();
          if (!body) continue;
          let event = null;
          try {
            event = JSON.parse(body);
          } catch {
            continue;
          }
          applyStreamEvent(event);
        }
      }
    }
  } catch (err) {
    if (err?.name !== 'AbortError') {
      lastError.value = `实时转写连接断开：${errorMessage(err, '网络异常')}`;
    }
  }
}

function applyStreamEvent(event) {
  if (!event) return;
  // seq 在顶层；pending 事件早期的 seq 只在 segment 里，兜底取一下
  const seq = event.seq ?? event.segment?.seq;
  if (!seq) return;
  const base = { seq };
  if (event.type === 'pending') {
    upsertSegment({ ...base, ...event.segment, status: 'pending', chars: 0, text: '' });
    return;
  }
  if (event.type === 'partial') {
    upsertSegment({ ...base, text: event.text || '', chars: (event.text || '').length, status: 'partial' });
    return;
  }
  if (event.type === 'done' || event.type === 'error') {
    upsertSegment({ ...base, ...event.segment, status: event.type });
    if (event.type === 'error' && event.segment?.error) {
      lastError.value = `第 ${seq} 段转写失败：${event.segment.error}`;
    }
  }
}

function micErrorMessage(err) {
  if (err?.name === 'NotFoundError') return '没有找到麦克风设备（这台机器没检测到录音设备）';
  if (err?.name === 'NotAllowedError') return '麦克风权限被拒绝：请在浏览器地址栏里允许使用麦克风';
  if (err?.name === 'NotReadableError') return '麦克风被别的程序占用了';
  return errorMessage(err, '开始录音失败');
}

async function acquireWakeLock() {
  try {
    wakeLock = navigator.wakeLock ? await navigator.wakeLock.request('screen') : null;
  } catch {
    wakeLock = null;
  }
}

function releaseWakeLock() {
  try {
    wakeLock?.release?.();
  } catch {
    // 忽略
  }
  wakeLock = null;
}

function stopStream() {
  try {
    stream?.getTracks?.().forEach((track) => track.stop());
  } catch {
    // 忽略
  }
  stream = null;
}

/** 录一小块（默认 15 秒，或用户点了停止），resolve 一个完整可播放的 webm。 */
function recordPiece() {
  return new Promise((resolve) => {
    const chunks = [];
    let rec;
    try {
      rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      resolve(null);
      return;
    }
    currentRecorder = rec;
    const pieceStartedAt = Date.now() - startedAt;
    let killTimer = null;
    rec.ondataavailable = (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    rec.onstop = () => {
      if (currentRecorder === rec) currentRecorder = null;
      if (killTimer) clearTimeout(killTimer);
      resolve({
        blob: new Blob(chunks, { type: rec.mimeType || 'audio/webm' }),
        startedMs: pieceStartedAt,
        durationMs: Math.max(0, Date.now() - startedAt - pieceStartedAt),
      });
    };
    rec.start();
    killTimer = setTimeout(() => {
      if (rec.state === 'recording') rec.stop();
    }, CHUNK_MS);
  });
}

let mimeType = '';

/**
 * 上传一块音频。服务端只存盘就返回（转写在后台跑），所以这里很快；
 * 真正的文字由 SSE 推回来。服务端返回的是占位段，先按它占位。
 */
async function uploadPiece(mySeq, piece) {
  pending.value += 1;
  try {
    let base64 = '';
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        if (!base64) base64 = await blobToBase64(piece.blob);
        const seg = await api.uploadMeetingChunk(meetingId.value, {
          seq: mySeq,
          audio_base64: base64,
          mime: 'audio/webm',
          started_ms: piece.startedMs,
          duration_ms: piece.durationMs,
        });
        // 只存盘、不含文字；文字等 SSE 的 partial / done
        if (seg && seg.status !== 'done') {
          upsertSegment({
            seq: seg.seq,
            started_ms: seg.started_ms,
            duration_ms: seg.duration_ms,
            text: seg.text || '',
            chars: seg.chars || 0,
            status: seg.status || 'pending',
          });
        }
        return;
      } catch (err) {
        lastErr = err;
        await sleep(1500);
      }
    }
    lastError.value = `第 ${mySeq} 段上传失败：${errorMessage(lastErr, '网络异常')}`;
  } finally {
    pending.value -= 1;
  }
}

async function recordingLoop(token) {
  while (recording.value && token === runToken) {
    const piece = await recordPiece();
    if (token !== runToken) break;
    if (!piece || piece.blob.size < 600) continue;
    seq += 1;
    const mySeq = seq;
    uploadChain = uploadChain.then(() => uploadPiece(mySeq, piece)).catch(() => {});
  }
  await uploadChain;
  if (token === runToken) await finishRecording();
}

async function startRecording() {
  if (recording.value || starting.value) return;
  if (!projectId.value) {
    ElMessage.warning('请先选择一个项目');
    return;
  }
  // 开录前先探一次：转写服务不可用就说清楚是「还在启动」还是「真挂了」
  await asrStatus.value?.check?.();
  const asrState = asrStatus.value?.state;
  if (asrState === 'starting') {
    ElMessage.warning('转写服务正在启动（首次或重建后约 4 分钟），仍可录音，文字会在就绪后补上');
  } else if (asrState === 'down') {
    ElMessage.warning(`转写服务不可用（${asrStatus.value.model || 'ASR'}），仍可录音，但暂时不会出文字`);
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    ElMessage.warning('当前浏览器不支持录音（需要 localhost 或 HTTPS）');
    return;
  }
  starting.value = true;
  lastError.value = '';
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    const meeting = await api.createMeeting({ project_id: projectId.value, title: title.value });
    meetingId.value = meeting.meeting_id;
    title.value = meeting.title;
    segments.value = [];
    seq = 0;
    elapsedMs.value = 0;
    startedAt = Date.now();
    recording.value = true;
    // 先挂实时流，再开录：否则第一批增量会丢掉
    subscribeStream(meeting.meeting_id);
    const token = ++runToken;
    elapsedTimer = setInterval(() => {
      elapsedMs.value = Date.now() - startedAt;
    }, 500);
    acquireWakeLock();
    recordingLoop(token);
  } catch (err) {
    ElMessage.error(micErrorMessage(err));
    stopStream();
  } finally {
    starting.value = false;
  }
}

function stopRecording() {
  if (!recording.value) return;
  recording.value = false;
  try {
    if (currentRecorder?.state === 'recording') currentRecorder.stop();
  } catch {
    // 忽略
  }
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
  releaseWakeLock();
}

async function finishRecording() {
  try {
    // 服务端会等最后几块转写完才返回，所以拿到结果时文字已经齐了
    if (meetingId.value) await api.finishMeeting(meetingId.value);
  } catch (err) {
    lastError.value = errorMessage(err, '收尾失败');
  }
  streamAbort?.abort();
  streamAbort = null;
  stopStream();
  recording.value = false;
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
  releaseWakeLock();
  ElMessage.success(`录音结束：${segments.value.length} 段，转写 ${totalChars.value} 字`);
}

function goFiles() {
  router.push({ name: 'meeting-files', query: { project_id: projectId.value } });
}

function onBeforeUnload(event) {
  if (!recording.value) return;
  event.preventDefault();
  event.returnValue = '';
}

onBeforeRouteLeave(async () => {
  if (!recording.value) return true;
  try {
    await ElMessageBox.confirm('正在录音，离开页面会停止录音。确定离开？', '离开确认', { type: 'warning' });
    return true;
  } catch {
    return false;
  }
});

watch(projectId, () => {
  if (recording.value) stopRecording();
  recordsReset();
});

function recordsReset() {
  recording.value = false;
  meetingId.value = '';
  segments.value = [];
  elapsedMs.value = 0;
  lastError.value = '';
  seq = 0;
  runToken += 1;
  stopStream();
}

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload);
});

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload);
  recording.value = false;
  runToken += 1;
  stopStream();
  if (elapsedTimer) clearInterval(elapsedTimer);
  releaseWakeLock();
});
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">音频录制</h2>
        <p class="page-subtitle">
          只录音、只转写，不做分析。每 15 秒存一块音频并立刻用 Qwen3-ASR 转成文字，长会议能一直录。
        </p>
      </div>
      <div class="header-actions">
        <AsrStatusIcon ref="asrStatus" />
        <el-input
          v-model="title"
          size="small"
          placeholder="会议标题（可选）"
          :disabled="recording"
          class="rec-title"
        />
        <el-button v-if="!recording" type="primary" size="small" :loading="starting" @click="startRecording">
          开始录音
        </el-button>
        <el-button v-else type="danger" size="small" @click="stopRecording">停止录音</el-button>
      </div>
    </div>

    <div class="rec-status">
      <span class="rec-dot" :class="{ 'is-on': recording }" />
      <span class="rec-clock mono">{{ clockText }}</span>
      <span class="muted">{{ recording ? '正在录音 · 每 2 秒转写一块' : meetingId ? '已停止' : '还没开始' }}</span>
      <span class="muted">{{ segments.length }} 段 · {{ totalChars }} 字</span>
      <span v-if="transcribingCount > 0" class="muted">转写中 {{ transcribingCount }} 段…</span>
      <el-button v-if="meetingId && !recording" size="small" text type="primary" @click="goFiles">
        去会议文件看 →
      </el-button>
    </div>

    <el-alert v-if="lastError" :title="lastError" type="warning" show-icon :closable="false" />

    <Panel title="实时转写">
      <div v-if="!segments.length" class="rec-empty muted">
        {{ recording ? '正在录第一块… 说话即可' : '点「开始录音」后，这里会实时出现转写的文字。' }}
      </div>
      <div v-else class="rec-lines">
        <div
          v-for="seg in segments"
          :key="seg.seq"
          class="rec-line"
          :class="{ 'is-error': seg.error, 'is-pending': seg.status === 'pending', 'is-partial': seg.status === 'partial' }"
        >
          <span class="rec-line__time mono">{{ formatClock(seg.started_ms) }}</span>
          <span v-if="seg.error" class="rec-line__text">（转写失败：{{ seg.error }}）</span>
          <span v-else-if="seg.status === 'pending' && !seg.text" class="rec-line__text muted">转写中…</span>
          <span v-else class="rec-line__text">{{ seg.text || '（这一段没听出文字）' }}</span>
        </div>
      </div>
    </Panel>
  </div>
</template>

<style scoped>
.rec-title {
  width: 240px;
}

.rec-status {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
}

.rec-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--sap-text-4);
}

.rec-dot.is-on {
  background: var(--sap-danger);
  box-shadow: 0 0 0 4px var(--sap-bg-soft);
}

.rec-clock {
  font-size: var(--sap-font-lg);
  font-weight: 600;
}

.rec-empty {
  padding: var(--sap-pad);
  text-align: center;
}

.rec-lines {
  max-height: 60vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.rec-line {
  display: flex;
  gap: var(--sap-gap);
  line-height: 1.6;
}

.rec-line__time {
  flex: none;
  color: var(--sap-muted);
  font-size: var(--sap-font-xs);
  padding-top: 2px;
}

.rec-line__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.rec-line.is-error .rec-line__text {
  color: var(--sap-danger);
}

.rec-line.is-pending .rec-line__text {
  color: var(--sap-muted);
}

/* 正在出字的段：淡一点，让人看出「还没定稿」 */
.rec-line.is-partial .rec-line__text {
  color: var(--sap-text-2);
}
</style>
