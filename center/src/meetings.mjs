// 会议：音频录制 → Qwen3-ASR 转写 → 落文件。
//
// 约定（负责人 2026-12-25）：
// - 录制页**只做录音 + 转写**，不做任何分析；分析只在人「唤醒 AI」时发生。
// - 音频与转写文字都以文件保存，不用 SQLite：
//     data/meetings/<meeting_id>/meta.json
//     data/meetings/<meeting_id>/audio/0001.webm ...
//     data/meetings/<meeting_id>/segments.jsonl   （每块：seq/started_ms/duration_ms/text/audio）
//     data/meetings/<meeting_id>/transcript.md    （人看的完整文字）
// - 2-3 小时长会：浏览器每 ~15 秒切一块上传 → 服务端立刻转写并追加写文件；
//   内存里不攒整场音频，刷新/断线最多丢当前这一小块。

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { codedError } from './db/json.mjs';
import { resolveConfig } from './config.mjs';
import { createSession, startSessionMessage } from './ai/agent-session.mjs';

/** Qwen3-ASR（vLLM）在同一容器里监听 8000；宿主机经 8786 暴露同一服务。 */
export const ASR_BASE_URL = 'http://127.0.0.1:8000';
export const ASR_MODEL_NAME = 'Qwen3-ASR-1.7B';
/** 每块音频的转写超时（15 秒音频通常 1-3 秒出结果，给足余量）。 */
const ASR_TIMEOUT_MS = 180000;

const AUDIO_EXT = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
};

export function meetingsRoot() {
  return path.join(path.dirname(resolveConfig().db.path), 'meetings');
}

function nowIso() {
  return new Date().toISOString();
}

function newMeetingId() {
  return `mtg_${randomUUID().replace(/-/g, '')}`;
}

function meetingDir(id) {
  const value = String(id || '');
  if (!/^mtg_[0-9a-f]{32}$/.test(value)) {
    throw codedError('MEETING_NOT_FOUND', `会议不存在：${id}`, 404);
  }
  return path.join(meetingsRoot(), value);
}

function readMeta(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  } catch {
    throw codedError('MEETING_NOT_FOUND', '会议不存在或已删除', 404);
  }
}

function writeMeta(dir, meta) {
  const file = path.join(dir, 'meta.json');
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(meta), 'utf8');
  fs.renameSync(tmp, file);
}

function readSegments(dir) {
  const out = [];
  let text = '';
  try {
    text = fs.readFileSync(path.join(dir, 'segments.jsonl'), 'utf8');
  } catch {
    return out;
  }
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // 跳过损坏行
    }
  }
  return out;
}

function appendSegment(dir, segment) {
  fs.appendFileSync(path.join(dir, 'segments.jsonl'), `${JSON.stringify(segment)}\n`, 'utf8');
}

export function formatClock(ms) {
  const total = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const hh = String(Math.floor(total / 3600)).padStart(2, '0');
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** 列表：某个项目下的会议，按创建时间倒序。 */
export function listMeetings({ projectId = '' } = {}) {
  const root = meetingsRoot();
  let names = [];
  try {
    names = fs.readdirSync(root, { withFileTypes: true })
      .filter((one) => one.isDirectory() && /^mtg_[0-9a-f]{32}$/.test(one.name))
      .map((one) => one.name);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    try {
      const meta = readMeta(path.join(root, name));
      if (projectId && meta.project_id !== projectId) continue;
      out.push(meta);
    } catch {
      // 跳过坏目录
    }
  }
  return out.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export function createMeeting({ projectId = '', title = '' } = {}) {
  const pid = String(projectId || '').trim();
  if (!pid) throw codedError('PROJECT_REQUIRED', '缺少 project_id：会议要挂到一个项目下', 400);
  const id = newMeetingId();
  const dir = path.join(meetingsRoot(), id);
  fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
  const now = nowIso();
  const meta = {
    meeting_id: id,
    project_id: pid,
    title: String(title || '').trim().slice(0, 120) || `会议 ${now.slice(0, 16).replace('T', ' ')}`,
    status: 'recording',
    created_at: now,
    updated_at: now,
    ended_at: null,
    chunk_count: 0,
    duration_ms: 0,
    transcript_chars: 0,
    asr_model: ASR_MODEL_NAME,
  };
  writeMeta(dir, meta);
  fs.writeFileSync(path.join(dir, 'segments.jsonl'), '');
  fs.writeFileSync(path.join(dir, 'transcript.md'), `# ${meta.title}\n\n开始：${now}\n\n`);
  return meta;
}

export function getMeeting(id) {
  const dir = meetingDir(id);
  const meta = readMeta(dir);
  return { ...meta, segments: readSegments(dir) };
}

export function renameMeeting(id, patch = {}) {
  const dir = meetingDir(id);
  const meta = readMeta(dir);
  if (patch.title !== undefined) {
    const title = String(patch.title || '').trim().slice(0, 120);
    if (!title) throw codedError('MEETING_TITLE_REQUIRED', '标题不能为空', 400);
    meta.title = title;
  }
  meta.updated_at = nowIso();
  writeMeta(dir, meta);
  return meta;
}

export function deleteMeeting(id) {
  const dir = meetingDir(id);
  readMeta(dir); // 校验存在
  fs.rmSync(dir, { recursive: true, force: true });
  return { ok: true };
}

export function finishMeeting(id) {
  const dir = meetingDir(id);
  const meta = readMeta(dir);
  meta.status = 'ended';
  meta.ended_at = nowIso();
  meta.updated_at = nowIso();
  writeMeta(dir, meta);
  return meta;
}

export function transcriptText(id) {
  const dir = meetingDir(id);
  readMeta(dir);
  try {
    return fs.readFileSync(path.join(dir, 'transcript.md'), 'utf8');
  } catch {
    return '';
  }
}

/**
 * 调 Qwen3-ASR 转写一段音频（vLLM 的 OpenAI 兼容 /v1/audio/transcriptions）。
 * @returns {Promise<{ text: string, seconds: number }>}
 */
export async function transcribeAudio(buffer, { mime = 'audio/webm', filename = 'chunk.webm', timeoutMs = ASR_TIMEOUT_MS } = {}) {  if (!buffer || buffer.length === 0) throw codedError('AUDIO_EMPTY', '音频没有内容', 400);
  const form = new FormData();
  form.append('model', ASR_MODEL_NAME);
  form.append('file', new Blob([buffer], { type: mime || 'audio/webm' }), filename);

  let response;
  try {
    response = await fetch(`${ASR_BASE_URL}/v1/audio/transcriptions`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const reason = error?.name === 'TimeoutError' ? `ASR 转写超时（${timeoutMs}ms）` : `ASR 服务连不上：${error?.message || error}`;
    throw codedError('ASR_REQUEST_FAILED', reason, 502);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw codedError('ASR_REQUEST_FAILED', `ASR 服务返回 HTTP ${response.status}${detail ? `：${detail.slice(0, 300)}` : ''}`, 502);
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw codedError('ASR_BAD_RESPONSE', 'ASR 响应不是合法 JSON', 502);
  }
  return {
    text: String(payload?.text ?? '').trim(),
    seconds: Number(payload?.usage?.seconds || 0),
  };
}

/**
 * 探测 ASR 服务是否可用。页面右上角的小图标用它判断状态。
 * 只探活、不转写：超时 3 秒，避免探测本身拖慢页面。
 * @returns {Promise<{ ok: boolean, model: string, status?: number, error?: string }>}
 */
export async function asrHealth({ timeoutMs = 3000 } = {}) {
  try {
    const response = await fetch(`${ASR_BASE_URL}/v1/models`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { ok: false, model: ASR_MODEL_NAME, status: response.status, error: `HTTP ${response.status}` };
    }
    const payload = await response.json().catch(() => null);
    const served = payload?.data?.[0]?.id;
    return { ok: true, model: String(served || ASR_MODEL_NAME) };
  } catch (error) {
    const reason = error?.name === 'TimeoutError'
      ? `响应超时（${timeoutMs}ms）`
      : String(error?.message || error);
    return { ok: false, model: ASR_MODEL_NAME, error: reason };
  }
}

/** 同一场会议的 chunk 串行处理：转写顺序不能乱，也不并发打 ASR。 */
const queues = new Map();

function enqueue(meetingId, task) {
  const prev = queues.get(meetingId) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  const tail = next.finally(() => {
    if (queues.get(meetingId) === tail) queues.delete(meetingId);
  });
  queues.set(meetingId, tail);
  return next;
}

/**
 * 收一块音频：存文件 → 调 ASR → 把文字追加进 segments.jsonl / transcript.md。
 * 幂等：同一个 seq 重复上传（网络重试）返回已有结果。
 */
export function appendChunk(id, input = {}) {
  return enqueue(String(id), async () => {
    const dir = meetingDir(id);
    const meta = readMeta(dir);
    const seq = Number(input.seq);
    if (!Number.isInteger(seq) || seq < 1) throw codedError('MEETING_CHUNK_SEQ', 'seq 必须是正整数', 400);

    const existing = readSegments(dir).find((one) => one.seq === seq);
    if (existing) return existing;

    let buffer;
    try {
      buffer = Buffer.from(String(input.audio_base64 || ''), 'base64');
    } catch {
      buffer = Buffer.alloc(0);
    }
    if (!buffer.length) throw codedError('AUDIO_EMPTY', '音频没有内容', 400);
    if (buffer.length > 30 * 1024 * 1024) throw codedError('AUDIO_TOO_LARGE', '单块音频超过 30MB', 413);

    const mime = String(input.mime || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    const ext = AUDIO_EXT[mime] || 'webm';
    const audioName = `${String(seq).padStart(4, '0')}.${ext}`;
    fs.writeFileSync(path.join(dir, 'audio', audioName), buffer);

    const startedMs = Math.max(0, Number(input.started_ms) || 0);
    const durationMs = Math.max(0, Number(input.duration_ms) || 0);
    const startedAt = nowIso();

    let text = '';
    let asrError = null;
    try {
      const result = await transcribeAudio(buffer, { mime, filename: audioName });
      text = result.text;
    } catch (error) {
      // 转写失败也要留痕：这一块已存下来，页面上能看到错误、可以重试
      asrError = String(error?.message || error).slice(0, 500);
    }

    const segment = {
      seq,
      started_ms: startedMs,
      duration_ms: durationMs,
      audio: audioName,
      text,
      chars: text.length,
      ...(asrError ? { error: asrError } : {}),
      created_at: startedAt,
    };
    appendSegment(dir, segment);

    meta.chunk_count = Math.max(meta.chunk_count || 0, seq);
    meta.duration_ms = Math.max(meta.duration_ms || 0, startedMs + durationMs);
    meta.transcript_chars = (meta.transcript_chars || 0) + text.length;
    meta.updated_at = nowIso();
    if (asrError) meta.last_error = asrError;
    else delete meta.last_error;
    writeMeta(dir, meta);

    if (text) {
      fs.appendFileSync(
        path.join(dir, 'transcript.md'),
        `- [${formatClock(startedMs)}] ${text}\n\n`,
        'utf8',
      );
    }

    return segment;
  });
}

/**
 * 唤醒 AI：为这场会议开一个 AI 助手会话（项目侧），把 transcript.md 作为附件交给它。
 * 只有人点了「问 AI」才走这里 —— 录制/转写本身不做任何分析。
 */
export function askMeeting(db, id, { question = '', actorId = 'legacy', token = undefined } = {}) {
  const dir = meetingDir(id);
  const meta = readMeta(dir);
  const q = String(question || '').trim();
  if (!q) throw codedError('MEETING_QUESTION_REQUIRED', '要问 AI 什么？', 400);
  const transcript = transcriptText(id);
  if (!transcript.trim()) throw codedError('MEETING_TRANSCRIPT_EMPTY', '这场会议还没有转写文字，先录一段', 400);

  const session = createSession({
    actorId,
    projectId: meta.project_id,
    title: `会议「${meta.title}」：${q.slice(0, 40)}`,
  });
  const started = startSessionMessage(db, session.session_id, {
    content: `这是会议「${meta.title}」的转写（见附件 transcript.md，含每段时间戳）。请结合会议文字回答：\n\n${q}`,
    files: [{ name: 'transcript.md', text: transcript }],
  }, { token, actorId });
  return { meeting_id: id, session_id: session.session_id, run_id: started.run_id, status: started.status };
}