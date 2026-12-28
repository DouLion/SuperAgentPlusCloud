// Center HTTP 路由：会议（音频录制 + 转写 + 会议文件 + 唤醒 AI）。
// 存储全部是文件（center/src/meetings.mjs），不走 SQLite。

import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import {
  appendChunk,
  askMeeting,
  asrHealth,
  createMeeting,
  deleteMeeting,
  finishMeeting,
  getMeeting,
  listMeetings,
  meetingsRoot,
  renameMeeting,
  subscribeMeeting,
  transcribeAudio,
  transcriptText,
} from '../../meetings.mjs';
import { bearerToken } from '../../auth/policy.mjs';
import { actorIdForRequest } from '../../protocol/idempotency.mjs';

function meetingIdFrom(params) {
  const id = String(params?.id || '');
  if (!/^mtg_[0-9a-f]{32}$/.test(id)) {
    return { error: { status: 404, body: { ok: false, code: 'MEETING_NOT_FOUND', error: `会议不存在：${id}` } } };
  }
  return { id };
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/meetings',
    handler: ({ url }) => {
      const projectId = url.searchParams.get('project_id') ?? url.searchParams.get('projectId') ?? '';
      return { meetings: listMeetings({ projectId }) };
    },
  },
  {
    method: 'POST',
    pattern: '/meetings',
    handler: ({ body }) => ({
      status: 201,
      body: createMeeting({ projectId: body?.project_id ?? body?.projectId ?? '', title: body?.title ?? '' }),
    }),
  },
  {
    method: 'GET',
    pattern: '/meetings/:id',
    handler: ({ params }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      return getMeeting(got.id);
    },
  },
  {
    method: 'PATCH',
    pattern: '/meetings/:id',
    handler: ({ params, body }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      return renameMeeting(got.id, body ?? {});
    },
  },
  {
    method: 'DELETE',
    pattern: '/meetings/:id',
    handler: ({ params }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      return deleteMeeting(got.id);
    },
  },
  {
    // 收一块音频：只存盘就返回（201），转写在后台跑，结果走下面的 SSE
    method: 'POST',
    pattern: '/meetings/:id/chunks',
    handler: async ({ params, body }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      const segment = await appendChunk(got.id, body ?? {});
      return { status: 201, body: segment };
    },
  },
  {
    // 实时转写事件流：pending → partial（累积全文）→ done / error
    // 浏览器用 fetch + ReadableStream 读（EventSource 带不了 Authorization）
    method: 'GET',
    pattern: '/meetings/:id/stream',
    handler: ({ params }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      const out = new PassThrough();
      out.write(': connected\n\n');
      const off = subscribeMeeting(got.id, (event) => {
        out.write(`data: ${JSON.stringify(event)}\n\n`);
      });
      const close = () => {
        off();
        out.end();
      };
      // 连接断开要退订，否则监听器会一直堆到进程重启
      out.on('close', close);
      out.on('error', close);
      return {
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        },
        stream: out,
      };
    },
  },
  {
    method: 'POST',
    pattern: '/meetings/:id/finish',
    handler: async ({ params }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      // finishMeeting 会先等后台转写跑完，所以必须 await
      return finishMeeting(got.id);
    },
  },
  {
    // 下载转录文字（transcript.md）
    method: 'GET',
    pattern: '/meetings/:id/transcript',
    handler: ({ params, url }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      const text = transcriptText(got.id);
      if (url.searchParams.get('download') === '1') {
        return {
          status: 200,
          headers: {
            'content-type': 'text/markdown; charset=utf-8',
            'content-disposition': `attachment; filename="transcript-${got.id}.md"`,
          },
          stream: fs.Readable.from([text]),
        };
      }
      return { text };
    },
  },
  {
    // 播放/下载某一块音频
    method: 'GET',
    pattern: '/meetings/:id/audio/:file',
    handler: ({ params }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      const name = String(params.file || '');
      if (!/^[0-9]{1,6}\.(webm|ogg|wav|mp3|m4a)$/.test(name)) {
        return { status: 400, body: { ok: false, code: 'AUDIO_NAME_INVALID', error: '音频文件名不合法' } };
      }
      const file = path.join(meetingsRoot(), got.id, 'audio', name);
      if (!fs.existsSync(file)) {
        return { status: 404, body: { ok: false, code: 'AUDIO_NOT_FOUND', error: `音频不存在：${name}` } };
      }
      const ext = name.split('.').pop();
      const type = ext === 'webm' ? 'audio/webm' : ext === 'ogg' ? 'audio/ogg'
        : ext === 'wav' ? 'audio/wav' : ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
      return {
        status: 200,
        headers: { 'content-type': type, 'accept-ranges': 'none' },
        stream: fs.createReadStream(file),
      };
    },
  },
  {
    // 唤醒 AI：给这场会议开一个 AI 助手会话，把 transcript.md 当附件交给它
    method: 'POST',
    pattern: '/meetings/:id/ask',
    handler: ({ params, body, db, req }) => {
      const got = meetingIdFrom(params);
      if (got.error) return got.error;
      return askMeeting(db, got.id, {
        question: body?.question ?? body?.content ?? '',
        actorId: actorIdForRequest(db, req) || 'legacy',
        token: bearerToken(req) || undefined,
      });
    },
  },
  {
    // ASR 服务探活：页面上的小图标用它显示「可用 / 连不上」，悬浮看模型名
    method: 'GET',
    pattern: '/ai/asr/health',
    handler: async () => asrHealth(),
  },
  {
    // AI 助手的语音输入：把浏览器录的音频交给同一个 Qwen3-ASR
    method: 'POST',
    pattern: '/ai/asr',
    handler: async ({ body }) => {
      const buffer = Buffer.from(String(body?.audio_base64 || ''), 'base64');
      if (!buffer.length) {
        return { status: 400, body: { ok: false, code: 'AUDIO_EMPTY', error: '没有收到音频' } };
      }
      const mime = String(body?.mime || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      const result = await transcribeAudio(buffer, { mime, filename: 'voice.webm' });
      return { ok: true, text: result.text };
    },
  },
];