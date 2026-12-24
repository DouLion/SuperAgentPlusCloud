<script setup>
import { nextTick, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { hrefToPath } from '../nav.js';

const props = defineProps({
  projectId: { type: String, required: true },
});

const router = useRouter();
// 只保存成功的对话轮次；pending 是正在回答/失败待重试的那句用户提问
const messages = ref([]);
const pending = ref('');
const input = ref('');
const loading = ref(false);
const error = ref('');
const listRef = ref(null);

function scrollToBottom() {
  nextTick(() => {
    const el = listRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

function refSource(message, ref) {
  return (message.sources || []).find((source) => source.ref === ref) || null;
}

function refLabel(message, ref) {
  const source = refSource(message, ref);
  return source ? `${source.type_label}：${source.title}` : ref;
}

function refTitle(message, ref) {
  const source = refSource(message, ref);
  return source ? `${source.layer_label} · ${source.title}` : ref;
}

function openRef(message, ref) {
  const source = refSource(message, ref);
  const target = hrefToPath(source?.href);
  if (target) router.push(target);
}

async function ask(text) {
  if (!text || loading.value || !props.projectId) return;
  pending.value = text;
  error.value = '';
  loading.value = true;
  scrollToBottom();
  try {
    const payload = [
      ...messages.value.map((message) => ({ role: message.role, content: message.content })),
      { role: 'user', content: text },
    ];
    const result = await api.chatWithMemory({ project_id: props.projectId, messages: payload });
    messages.value.push({ role: 'user', content: text });
    messages.value.push({
      role: 'assistant',
      content: result.answer,
      used_refs: result.used_refs || [],
      sources: result.sources || [],
      context: result.context || null,
      tool_steps: result.tool_steps || [],
      tool_notes: result.tool_notes || [],
    });
    pending.value = '';
    scrollToBottom();
  } catch (err) {
    error.value = errorMessage(err, 'AI 回答失败');
  } finally {
    loading.value = false;
  }
}

function send() {
  const text = input.value.trim();
  if (!text) {
    ElMessage.warning('先输入想问 AI 的问题');
    return;
  }
  input.value = '';
  ask(text);
}

function retry() {
  if (pending.value) ask(pending.value);
}

function clearChat() {
  if (loading.value) return;
  messages.value = [];
  pending.value = '';
  error.value = '';
}
</script>

<template>
  <section class="panel chat">
    <div class="panel__head">
      <span class="panel__title">AI 记忆对话</span>
      <span class="chat__hint">
        和平台配置的模型多轮对话；可按需调用 MCP / git 只读工具查需求、任务、评审、记忆与代码仓库，并标出依据
      </span>
      <el-button
        v-if="messages.length || pending"
        size="small"
        text
        :disabled="loading"
        @click="clearChat"
      >
        清空对话
      </el-button>
    </div>

    <div ref="listRef" class="chat__list">
      <div v-if="!messages.length && !pending" class="chat__empty muted">
        <p>新接手、忘了需求在哪、想确认之前怎么定的，都可以直接问。</p>
        <p>
          比如：「把页面和接口迁移到 /sap-cloud 的需求做了吗？谁提的？」
          「导出按钮是谁做的？还缺什么？」
        </p>
        <p>回答里的每条依据都能点开原文核对；记忆里没记录的，它会明确说没记录。</p>
        <p>
          它会按需调用只读工具：用 MCP 查 Center 的需求 / 任务 / 评审 / 记忆，
          用 git 工具查看项目仓库的提交、源码与文件。每次调用了什么都会列在回答下方。
        </p>
      </div>

      <div
        v-for="(message, index) in messages"
        :key="index"
        class="chat__msg"
        :class="`chat__msg--${message.role}`"
      >
        <div v-if="message.role === 'user'" class="chat__bubble">{{ message.content }}</div>
        <div v-else class="chat__bubble">
          <div class="chat__answer">{{ message.content }}</div>
          <div v-if="message.tool_steps.length" class="chat__tools">
            <details>
              <summary>
                调用了 {{ message.tool_steps.length }} 次工具：
                {{ message.tool_steps.map((step) => step.name).join('、') }}
              </summary>
              <ol class="chat__tool-list">
                <li
                  v-for="(step, stepIndex) in message.tool_steps"
                  :key="stepIndex"
                  class="chat__tool-step"
                  :class="{ 'is-failed': !step.ok }"
                >
                  <div class="chat__tool-head">
                    <strong class="mono">{{ step.name }}</strong>
                    <span class="muted">{{ step.duration_ms }}ms</span>
                    <span v-if="step.ok" class="chat__tool-summary">{{ step.summary }}</span>
                    <span v-else class="chat__tool-error">失败：{{ step.error }}</span>
                  </div>
                  <code class="chat__tool-args">{{ JSON.stringify(step.arguments) }}</code>
                </li>
              </ol>
            </details>
          </div>
          <div v-for="(note, noteIndex) in message.tool_notes" :key="`note-${noteIndex}`" class="chat__tool-note">
            {{ note }}
          </div>
          <div v-if="message.used_refs.length" class="chat__refs">
            <span class="muted">依据</span>
            <button
              v-for="ref in message.used_refs"
              :key="ref"
              type="button"
              class="chat__ref"
              :title="refTitle(message, ref)"
              @click="openRef(message, ref)"
            >
              {{ refLabel(message, ref) }}
            </button>
          </div>
          <div v-if="message.context && message.context.total" class="chat__meta muted">
            检索到 {{ message.context.total }} 条相关记忆，引用 {{ message.used_refs.length }} 条
            <span v-if="message.context.layers.length">
              （{{ message.context.layers.map((layer) => `${layer.label} ${layer.count}`).join(' · ') }}）
            </span>
          </div>
        </div>
      </div>

      <div v-if="pending" class="chat__msg chat__msg--user">
        <div class="chat__bubble">{{ pending }}</div>
      </div>
      <div v-if="loading" class="chat__typing muted">AI 正在检索记忆、按需调用工具并回答…</div>

      <div v-if="error" class="chat__error">
        <el-alert type="warning" show-icon :closable="false" :title="error" />
        <el-button
          v-if="pending && !loading"
          size="small"
          type="primary"
          plain
          @click="retry"
        >
          重试上一条
        </el-button>
      </div>
    </div>

    <div class="chat__composer">
      <el-input
        v-model="input"
        type="textarea"
        :rows="2"
        resize="none"
        :disabled="loading"
        placeholder="问项目里的事，例如：迁移到 /sap-cloud 的需求做了吗？谁提的？"
        @keydown.enter.exact.prevent="send"
      />
      <el-button type="primary" :loading="loading" :disabled="!input.trim()" @click="send">
        发送
      </el-button>
    </div>
    <div class="chat__foot muted">
      Enter 发送，Shift+Enter 换行。回答是 AI 建议，事实以点开的原文为准。
    </div>
  </section>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.chat__hint {
  color: var(--sap-text-3);
  font-size: var(--sap-font-xs);
  flex: 1;
  min-width: 180px;
}
.chat__list {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  max-height: 420px;
  overflow-y: auto;
  padding: var(--sap-pad);
  background: var(--sap-bg-inset);
  border-radius: var(--sap-radius);
}
.chat__empty {
  font-size: var(--sap-font-sm);
  line-height: 1.8;
}
.chat__empty p {
  margin: 0;
}
.chat__msg {
  display: flex;
}
.chat__msg--user {
  justify-content: flex-end;
}
.chat__msg--assistant {
  justify-content: flex-start;
}
.chat__bubble {
  max-width: 88%;
  padding: var(--sap-pad);
  border-radius: var(--sap-radius-lg);
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.chat__msg--user .chat__bubble {
  background: var(--sap-primary-soft);
  color: var(--sap-text);
}
.chat__msg--assistant .chat__bubble {
  background: var(--sap-bg-card);
  color: var(--sap-text);
}
.chat__refs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sap-gap);
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
}
.chat__ref {
  border: 1px solid var(--sap-border);
  background: var(--sap-bg-card);
  color: var(--sap-link);
  border-radius: var(--sap-radius-sm);
  padding: 0 var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 22px;
  cursor: pointer;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chat__ref:hover {
  background: var(--sap-bg-hover);
}
.chat__meta {
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 1.6;
}
.chat__typing {
  font-size: var(--sap-font-sm);
}
.chat__tools {
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
  line-height: 1.6;
}
.chat__tools summary {
  cursor: pointer;
  color: var(--sap-text-3);
  user-select: none;
}
.chat__tools summary:hover {
  color: var(--sap-link);
}
.chat__tool-list {
  margin: var(--sap-gap) 0 0;
  padding-left: var(--sap-pad);
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}
.chat__tool-step {
  padding: var(--sap-gap);
  border-radius: var(--sap-radius-sm);
  background: var(--sap-bg-inset);
}
.chat__tool-step.is-failed {
  background: var(--sap-bg-soft);
}
.chat__tool-head {
  display: flex;
  gap: var(--sap-gap);
  flex-wrap: wrap;
  align-items: center;
}
.chat__tool-summary {
  color: var(--sap-text);
}
.chat__tool-error {
  color: var(--sap-danger);
}
.chat__tool-args {
  display: block;
  margin-top: var(--sap-gap);
  color: var(--sap-text-2);
  white-space: pre-wrap;
  word-break: break-all;
  font-size: var(--sap-font-xs);
}
.chat__tool-note {
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-xs);
  color: var(--sap-warning);
}
.chat__error {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  align-items: flex-start;
}
.chat__composer {
  display: flex;
  gap: var(--sap-gap);
  align-items: flex-end;
}
.chat__composer :deep(.el-textarea) {
  flex: 1;
}
.chat__foot {
  font-size: var(--sap-font-xs);
}
</style>
