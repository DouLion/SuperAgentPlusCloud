<script setup>
// P5 §4.1 提交反馈对话框（低摩擦入口）。
// 契约见 docs/p5/P5-brief.md §3.1/§4.1 与 docs/p5/P5-spec.md §5.2：
// - 字段 kind/title/body/expected/actual/steps/severity/tags；kind+title 必填，其余可空；
// - 自动带入 project_id/actor_id/page_url/browser/app_version，只读展示；
// - page_url 去掉敏感 query（token/access_token/api_key/password/secret…）并截断 500；
// - 失败保留输入 + 顶部错误条（错误码 + 中文说明）；成功 emit('success') 后自行关闭；
// - 草稿只落 kind/title/body/expected/actual/steps/tags（不含 page_url/browser），存 localStorage；
// - 不新增依赖；不自己弹 success（由父级统一提示）。
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { shortId8 } from '../nav.js';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  projectId: { type: String, default: '' },
  actorId: { type: String, default: '' },
  pageUrl: { type: String, default: '' },
  browser: { type: String, default: '' },
  appVersion: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue', 'success']);

/** 草稿键：只存用户输入，不存自动上下文（P5-spec AC-F-U3-5）。 */
const DRAFT_KEY = 'sap.feedback.draft';
const MAX_TITLE = 200;
const MAX_BODY = 8000;
const MAX_STEPS = 4000;
const MAX_TAGS = 10;
const MAX_PAGE_URL = 500;

const KIND_OPTIONS = [
  { value: 'bug', label: '缺陷' },
  { value: 'feature', label: '新需求' },
  { value: 'improvement', label: '改进建议' },
  { value: 'question', label: '疑问' },
  { value: 'praise', label: '表扬' },
];
const SEVERITY_OPTIONS = [
  { value: 'low', label: '低（外观/文案）' },
  { value: 'normal', label: '中（一般缺陷/建议）' },
  { value: 'high', label: '高（主要功能受损）' },
  { value: 'critical', label: '严重（核心流程不可用）' },
];

/** 页面 URL 里需要剔除的敏感参数名片段（P5-spec AC-F-U2-3）。 */
const SENSITIVE_QUERY = [
  'token', 'access_token', 'refresh_token', 'api_key', 'apikey', 'key',
  'password', 'passwd', 'pwd', 'secret', 'authorization', 'signature', 'sig',
];

const narrow = ref(
  typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches,
);
let mediaQuery = null;

const submitting = ref(false);
const error = ref('');
const errorCode = ref('');
const fieldErrors = reactive({
  kind: '',
  title: '',
  body: '',
  steps: '',
  severity: '',
  tags: '',
});

const form = reactive({
  kind: 'bug',
  title: '',
  body: '',
  expected: '',
  actual: '',
  steps: '',
  severity: 'normal',
  tags: [],
});

/** 自动上下文（只读展示，不进入草稿）。 */
const context = reactive({
  projectId: '',
  pageUrl: '',
  browser: '',
  appVersion: '',
});

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const projects = ref([]);
const projectsLoaded = ref(false);

const kindLabel = computed(
  () => KIND_OPTIONS.find((one) => one.value === form.kind)?.label || form.kind,
);

/** 有未提交内容：用于关闭前二次确认。 */
const hasContent = computed(
  () => Boolean(
    form.title.trim()
    || form.body.trim()
    || form.expected.trim()
    || form.actual.trim()
    || form.steps.trim()
    || form.tags.length,
  ),
);

/** 去掉敏感 query 与 hash，保留 path + 其余 query，截断 500 字符。 */
function sanitizePageUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  let url;
  try {
    url = new URL(text, window.location.origin);
  } catch {
    return text.slice(0, MAX_PAGE_URL);
  }
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (SENSITIVE_QUERY.some((needle) => lower.includes(needle))) url.searchParams.delete(key);
  }
  url.hash = '';
  return `${url.pathname}${url.search}`.slice(0, MAX_PAGE_URL);
}

/** 当前页面 URL（去掉 hash）；调用方没传时回落到 location。 */
function currentUrl() {
  if (props.pageUrl) return props.pageUrl;
  if (typeof window === 'undefined') return '';
  return `${window.location.pathname}${window.location.search}`;
}

/** UA 精简为 `Chrome 131 / Windows 11`；无法识别时回落到原始 UA 前 120 字。 */
function detectBrowser() {
  if (props.browser) return props.browser;
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent || '';
  const browser = (ua.match(/Edg\/([\d.]+)/) && `Edge ${RegExp.$1}`)
    || (ua.match(/Chrome\/([\d.]+)/) && `Chrome ${RegExp.$1}`)
    || (ua.match(/Firefox\/([\d.]+)/) && `Firefox ${RegExp.$1}`)
    || (ua.match(/Safari\/([\d.]+)/) && `Safari ${RegExp.$1}`)
    || '';
  const os = (ua.match(/Windows NT ([\d.]+)/) && `Windows ${({ '10.0': '11', '6.3': '8.1', '6.2': '8', '6.1': '7' })[RegExp.$1] || RegExp.$1}`)
    || (ua.match(/Mac OS X/) && 'macOS')
    || (ua.match(/Android/) && 'Android')
    || (ua.match(/iPhone|iPad/) && 'iOS')
    || '';
  if (browser || os) return [browser, os].filter(Boolean).join(' / ');
  return ua.slice(0, 120);
}

function detectAppVersion() {
  if (props.appVersion) return props.appVersion;
  const fromEnv = import.meta.env?.VITE_APP_VERSION;
  if (fromEnv) return String(fromEnv);
  const fromWindow = typeof window !== 'undefined' ? window.__SAP_VERSION__ : '';
  return fromWindow ? String(fromWindow) : 'unknown';
}

function clearFieldErrors() {
  for (const key of Object.keys(fieldErrors)) fieldErrors[key] = '';
}

function resetForm() {
  Object.assign(form, {
    kind: 'bug',
    title: '',
    body: '',
    expected: '',
    actual: '',
    steps: '',
    severity: 'normal',
    tags: [],
  });
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 隐私模式下不可写，忽略。
  }
}

function saveDraft() {
  // 没有内容时不留空草稿（提交成功 / 放弃后 resetForm 会触发本监听）。
  if (!hasContent.value) {
    clearDraft();
    return;
  }
  try {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        kind: form.kind,
        title: form.title,
        body: form.body,
        expected: form.expected,
        actual: form.actual,
        steps: form.steps,
        tags: form.tags,
      }),
    );
  } catch {
    // 隐私模式下不可写，忽略。
  }
}

/** 恢复草稿：只恢复用户输入，不恢复自动上下文。 */
function restoreDraft() {
  let draft = null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) draft = JSON.parse(raw);
  } catch {
    draft = null;
  }
  if (!draft || typeof draft !== 'object') return;
  form.kind = KIND_OPTIONS.some((one) => one.value === draft.kind) ? draft.kind : 'bug';
  form.title = typeof draft.title === 'string' ? draft.title : '';
  form.body = typeof draft.body === 'string' ? draft.body : '';
  form.expected = typeof draft.expected === 'string' ? draft.expected : '';
  form.actual = typeof draft.actual === 'string' ? draft.actual : '';
  form.steps = typeof draft.steps === 'string' ? draft.steps : '';
  form.tags = Array.isArray(draft.tags) ? draft.tags.slice(0, MAX_TAGS) : [];
}

function applyContext() {
  context.projectId = props.projectId || '';
  context.pageUrl = sanitizePageUrl(currentUrl());
  context.browser = detectBrowser();
  context.appVersion = detectAppVersion();
}

async function loadProjects() {
  if (projectsLoaded.value) return;
  try {
    const result = await api.listProjects();
    projects.value = Array.isArray(result) ? result : result?.items || [];
  } catch {
    projects.value = [];
  } finally {
    projectsLoaded.value = true;
  }
}

/** 打开时预填上下文并恢复草稿；关闭时不清理（失败要保留输入）。 */
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    clearFieldErrors();
    error.value = '';
    errorCode.value = '';
    applyContext();
    restoreDraft();
    loadProjects();
  },
);

watch(
  () => [props.projectId, props.pageUrl, props.browser, props.appVersion],
  () => {
    if (props.modelValue) applyContext();
  },
);

// 草稿随输入变化写入；提交成功后清除。
watch(
  () => [form.kind, form.title, form.body, form.expected, form.actual, form.steps, form.tags],
  () => {
    if (props.modelValue) saveDraft();
  },
);

/** 有未提交内容时问一次；确认后清空输入与草稿（P5-spec AC-F-U3-4）。 */
async function confirmDiscard() {
  if (submitting.value || !hasContent.value) return true;
  try {
    await ElMessageBox.confirm('放弃未提交的反馈？已填内容会被清空。', '关闭确认', {
      type: 'warning',
      confirmButtonText: '放弃',
      cancelButtonText: '继续填写',
    });
  } catch {
    return false;
  }
  clearDraft();
  resetForm();
  return true;
}

/** 右上角 × 与 Esc 走这里。 */
async function requestClose(done) {
  if (await confirmDiscard()) done();
}

/** 底部「取消」按钮：与 × 同一套确认逻辑。 */
async function close() {
  if (await confirmDiscard()) visible.value = false;
}

function clearPageUrl() {
  context.pageUrl = '';
}

/** 提交：只发 1 个 POST；不发空字符串字段，不发送服务端专属字段。 */
async function submit() {
  if (submitting.value) return;
  clearFieldErrors();
  error.value = '';
  errorCode.value = '';

  const title = form.title.trim();
  if (!title) {
    fieldErrors.title = '请填写标题';
    ElMessage.warning('请填写标题');
    return;
  }
  if (title.length > MAX_TITLE) {
    fieldErrors.title = `标题最长 ${MAX_TITLE} 字`;
    return;
  }
  if (form.body.length > MAX_BODY) {
    fieldErrors.body = `详细描述最长 ${MAX_BODY} 字`;
    return;
  }
  if (form.steps.length > MAX_STEPS) {
    fieldErrors.steps = `复现步骤最长 ${MAX_STEPS} 字`;
    return;
  }
  if (form.tags.length > MAX_TAGS) {
    fieldErrors.tags = `标签最多 ${MAX_TAGS} 个`;
    return;
  }

  const payload = {
    kind: form.kind,
    title,
    severity: form.severity,
    source: 'web',
    tags: form.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, MAX_TAGS),
  };
  if (form.body.trim()) payload.body = form.body.trim();
  if (form.expected.trim()) payload.expected = form.expected.trim();
  if (form.actual.trim()) payload.actual = form.actual.trim();
  if (form.steps.trim()) payload.steps = form.steps.trim();
  if (context.projectId) payload.project_id = context.projectId;
  if (props.actorId) payload.actor_id = props.actorId;
  if (context.pageUrl) payload.page_url = context.pageUrl;
  if (context.browser) payload.browser = context.browser;
  if (context.appVersion) payload.app_version = context.appVersion;

  submitting.value = true;
  try {
    const created = await api.createFeedback(payload);
    clearDraft();
    resetForm();
    visible.value = false;
    emit('success', { feedback_id: created?.feedback_id || '', feedback: created || null });
  } catch (err) {
    // 失败保留输入：错误条显示错误码 + 中文说明，字段类错误标红。
    errorCode.value = err?.code || '';
    error.value = describeError(err);
    markFieldError(err?.code);
  } finally {
    submitting.value = false;
  }
}

function markFieldError(code) {
  if (code === 'FEEDBACK_TITLE_REQUIRED' || code === 'FEEDBACK_TITLE_INVALID') {
    fieldErrors.title = error.value;
  } else if (code === 'FEEDBACK_KIND_INVALID') {
    fieldErrors.kind = error.value;
  } else if (code === 'FEEDBACK_BODY_INVALID') {
    fieldErrors.body = error.value;
  } else if (code === 'FEEDBACK_STEPS_INVALID') {
    fieldErrors.steps = error.value;
  } else if (code === 'FEEDBACK_SEVERITY_INVALID') {
    fieldErrors.severity = error.value;
  } else if (code === 'FEEDBACK_TAGS_INVALID') {
    fieldErrors.tags = error.value;
  }
}

function describeError(err) {
  if (!err) return '提交失败';
  if (err.code === 'FEEDBACK_FIELD_FORBIDDEN') return '提交了服务端专属字段，已拦截：请重试';
  if (err.code === 'FEEDBACK_TITLE_REQUIRED') return '缺少必填字段：标题';
  if (err.code === 'FEEDBACK_TITLE_INVALID') return `标题超长：${err.message || ''}`.trim();
  if (err.code === 'FEEDBACK_KIND_INVALID') return '反馈类型非法，请重新选择';
  if (err.code === 'FEEDBACK_BODY_INVALID') return '详细描述超长';
  if (err.code === 'FEEDBACK_STEPS_INVALID') return '复现步骤超长';
  if (err.code === 'FEEDBACK_SEVERITY_INVALID') return '严重度非法，请重新选择';
  if (err.code === 'FEEDBACK_TAGS_INVALID') return '标签最多 10 个、每个 1–40 字';
  if (err.code === 'FEEDBACK_ATTACHMENTS_INVALID') return '附件格式非法';
  if (err.code === 'PROJECT_NOT_FOUND') return '所选项目不存在或已删除，可改为「无项目」提交';
  if (err.code === 'ACTOR_NOT_FOUND') return '所选主体不存在，请重新选择主体';
  if (err.status === 401) return '需要登录后才能提交反馈';
  if (err.status === 403) return '当前主体无权提交反馈';
  if (err.status === 429) return '提交过于频繁，请稍后再试';
  return errorMessage(err, '提交反馈失败');
}

/** PROJECT_NOT_FOUND 时一键改为「无项目」。 */
function useNoProject() {
  context.projectId = '';
  error.value = '';
  errorCode.value = '';
}

function onMediaChange(event) {
  narrow.value = event.matches;
}

onMounted(() => {
  mediaQuery = window.matchMedia('(max-width: 768px)');
  narrow.value = mediaQuery.matches;
  mediaQuery.addEventListener('change', onMediaChange);
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onMediaChange);
});
</script>

<template>
  <el-dialog
    v-model="visible"
    title="提交反馈"
    :width="narrow ? '100%' : '720px'"
    :top="narrow ? 0 : '6vh'"
    :z-index="2100"
    append-to-body
    :close-on-click-modal="false"
    :before-close="requestClose"
    class="feedback-dialog"
  >
    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      style="margin-bottom: 12px"
      :title="`${errorCode ? `${errorCode} ` : ''}${error}`"
    >
      <template #default>
        <el-button
          v-if="errorCode === 'PROJECT_NOT_FOUND'"
          size="small"
          text
          type="primary"
          @click="useNoProject"
        >
          改为无项目
        </el-button>
        <el-button size="small" text type="primary" @click="submit">重试</el-button>
      </template>
    </el-alert>

    <el-form label-width="88px" label-position="right">
      <el-form-item label="类型" required :error="fieldErrors.kind">
        <el-select v-model="form.kind" style="width: 220px">
          <el-option
            v-for="option in KIND_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
        <span class="muted" style="margin-left: 10px">当前：{{ kindLabel }}</span>
      </el-form-item>

      <el-form-item label="标题" required :error="fieldErrors.title">
        <el-input
          v-model="form.title"
          maxlength="200"
          show-word-limit
          placeholder="一句话说明问题或建议（必填）"
        />
      </el-form-item>

      <el-form-item label="严重度" :error="fieldErrors.severity">
        <el-select v-model="form.severity" style="width: 260px">
          <el-option
            v-for="option in SEVERITY_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
        <span class="muted" style="margin-left: 10px">提交人自报，分诊可调整</span>
      </el-form-item>

      <el-form-item label="详细描述" :error="fieldErrors.body">
        <el-input
          v-model="form.body"
          type="textarea"
          :rows="3"
          maxlength="8000"
          show-word-limit
          placeholder="发生了什么、影响范围，可空"
          @keydown.ctrl.enter.prevent="submit"
        />
      </el-form-item>

      <el-form-item label="期望">
        <el-input
          v-model="form.expected"
          type="textarea"
          :rows="2"
          placeholder="期望的结果，可空"
          @keydown.ctrl.enter.prevent="submit"
        />
      </el-form-item>

      <el-form-item label="实际">
        <el-input
          v-model="form.actual"
          type="textarea"
          :rows="2"
          placeholder="实际发生的结果，可空"
          @keydown.ctrl.enter.prevent="submit"
        />
      </el-form-item>

      <el-form-item label="复现步骤" :error="fieldErrors.steps">
        <el-input
          v-model="form.steps"
          type="textarea"
          :rows="3"
          maxlength="4000"
          show-word-limit
          placeholder="1. 打开…&#10;2. 点击…"
          @keydown.ctrl.enter.prevent="submit"
        />
      </el-form-item>

      <el-form-item label="标签" :error="fieldErrors.tags">
        <el-select
          v-model="form.tags"
          multiple
          filterable
          allow-create
          default-first-option
          :reserve-keyword="false"
          placeholder="输入后回车添加标签（最多 10 个）"
          style="width: 100%"
        />
      </el-form-item>

      <el-form-item label="上下文">
        <div class="context">
          <div class="context__row">
            <span class="context__label">项目</span>
            <el-select
              v-model="context.projectId"
              clearable
              filterable
              size="small"
              placeholder="无项目"
              style="width: 260px"
            >
              <el-option
                v-for="project in projects"
                :key="project.project_id"
                :label="project.name || project.project_id"
                :value="project.project_id"
              />
            </el-select>
            <span class="muted">{{ context.projectId || '无项目（不归属任何项目）' }}</span>
          </div>
          <div class="context__row">
            <span class="context__label">页面</span>
            <span class="mono context__value">{{ context.pageUrl || '（已清除）' }}</span>
            <el-button v-if="context.pageUrl" size="small" text @click="clearPageUrl">清除</el-button>
          </div>
          <div class="context__row">
            <span class="context__label">主体</span>
            <span class="mono context__value">{{ props.actorId ? shortId8(props.actorId) : '匿名提交' }}</span>
            <span class="context__label">浏览器</span>
            <span class="context__value">{{ context.browser || '—' }}</span>
            <span class="context__label">版本</span>
            <span class="mono context__value">{{ context.appVersion || 'unknown' }}</span>
          </div>
        </div>
      </el-form-item>
    </el-form>

    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="请勿粘贴密钥、Token 或个人信息；页面 URL 会自动去掉敏感参数。"
    />

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :loading="submitting" :disabled="submitting" @click="submit">
        提交反馈
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.context {
  display: grid;
  gap: 6px;
  font-size: 13px;
}

.context__row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.context__label {
  color: var(--sap-muted);
  font-size: 12px;
}

.context__value {
  color: var(--sap-text-secondary);
  word-break: break-all;
}

:deep(.el-dialog__body) {
  max-height: calc(100vh - 200px);
  overflow-y: auto;
}

@media (max-width: 768px) {
  :deep(.el-dialog) {
    margin: 0;
    border-radius: 0;
  }

  :deep(.el-dialog__body) {
    max-height: calc(100vh - 160px);
  }
}
</style>
