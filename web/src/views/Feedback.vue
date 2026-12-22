<script setup>
// P5 §4.2/§4.3 反馈与迭代页（全局路由 /feedback）。
// 契约见 docs/p5/P5-brief.md §3/§4 与 docs/p5/P5-spec.md §5.1/§5.3/§5.4：
// - 顶部统计取 GET /feedback 的 counts（同一响应，不在前端累加）；
// - 14 天趋势用 CSS 柱状（不引入图表库），hover 显示日期 + 条数；
// - 按类型 / 来源 / 页面 Top 5 分布；筛选 项目/类型/状态/严重度/关键词 + 我的反馈；
// - 列表 ≥1200px 表格、<1200px 卡片；详情抽屉（内容 + 上下文 + 事件 + 分诊表单 + 转需求）；
// - 空 / 加载 / 错误态；中文文案；短 ID（nav.shortId8）；筛选即 URL 深链。
// 说明：分诊 / 转需求是治理动作，需项目负责人权限；无权限时服务端返回 403，页面保留表单。
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { useActor } from '../actor.js';
import { formatTime } from '../status.js';
import { shortId8 } from '../nav.js';
import { copyText } from '../ids.js';
import EmptyState from '../components/EmptyState.vue';
import FeedbackDialog from '../components/FeedbackDialog.vue';

const route = useRoute();
const router = useRouter();

const { actorId } = useActor();

const PAGE_SIZE = 20;
/** 与 center/src/db/feedback.mjs MAX_OFFSET 一致：超过 1000 条无法再翻页。 */
const FEEDBACK_MAX_OFFSET = 1000;
const ALL_PROJECTS = 'all';
const DAYS_OPTIONS = [7, 14, 30, 90];

const STATUS_OPTIONS = [
  { value: 'new', label: '新反馈', type: 'primary' },
  { value: 'triaged', label: '待分诊', type: 'warning' },
  { value: 'accepted', label: '已接受', type: 'success' },
  { value: 'rejected', label: '已拒绝', type: 'danger' },
  { value: 'duplicate', label: '已标记重复', type: 'info' },
  { value: 'implemented', label: '已实现', type: 'success' },
  { value: 'closed', label: '已关闭', type: 'info' },
];
const STATUS_TEXT = Object.fromEntries(STATUS_OPTIONS.map((one) => [one.value, one.label]));
const STATUS_TYPE = Object.fromEntries(STATUS_OPTIONS.map((one) => [one.value, one.type]));

const KIND_OPTIONS = [
  { value: 'bug', label: '缺陷' },
  { value: 'feature', label: '新需求' },
  { value: 'improvement', label: '改进' },
  { value: 'question', label: '疑问' },
  { value: 'praise', label: '表扬' },
];
const KIND_TEXT = Object.fromEntries(KIND_OPTIONS.map((one) => [one.value, one.label]));

const SEVERITY_OPTIONS = [
  { value: 'low', label: '低' },
  { value: 'normal', label: '中' },
  { value: 'high', label: '高' },
  { value: 'critical', label: '严重' },
];
const SEVERITY_TEXT = Object.fromEntries(SEVERITY_OPTIONS.map((one) => [one.value, one.label]));
const SEVERITY_TYPE = { low: 'info', normal: 'info', high: 'warning', critical: 'danger' };

const SOURCE_OPTIONS = [
  { value: 'web', label: '面板' },
  { value: 'cli', label: '命令行' },
  { value: 'mcp', label: 'MCP' },
  { value: 'api', label: '接口' },
];
const SOURCE_TEXT = Object.fromEntries(SOURCE_OPTIONS.map((one) => [one.value, one.label]));

/** 转需求时反馈类型 → 需求类型（与 center/src/db/feedback.mjs 映射一致）。 */
const KIND_TO_REQUIREMENT = {
  bug: 'bug',
  feature: 'feature',
  improvement: 'optimization',
  question: 'other',
  praise: 'other',
};
const REQUIREMENT_KIND_OPTIONS = [
  { value: 'bug', label: '缺陷' },
  { value: 'optimization', label: '优化' },
  { value: 'feature', label: '新功能' },
  { value: 'direction', label: '方向性提案' },
  { value: 'constraint', label: '约束变更' },
  { value: 'other', label: '未分类' },
];

const EVENT_TEXT = {
  'feedback.created': '提交反馈',
  'feedback.updated': '分诊更新',
  'feedback.converted': '转为需求',
};

// ── 列表状态 ───────────────────────────────────────────────────────────────
const rows = ref([]);
const total = ref(0);
const counts = ref(null);
const hasMore = ref(false);
const loading = ref(false);
const loadingMore = ref(false);
const error = ref('');
const errorCode = ref('');
const projects = ref([]);
const projectsLoaded = ref(false);
const criticalDismissed = ref(false);

const narrow = ref(
  typeof window !== 'undefined' && window.matchMedia('(max-width: 1199px)').matches,
);
let mediaQuery = null;

// ── 统计状态 ───────────────────────────────────────────────────────────────
const stats = ref(null);
const statsLoading = ref(false);
const statsError = ref('');

// ── 提交对话框 ─────────────────────────────────────────────────────────────
const dialogVisible = ref(false);

// ── 详情抽屉 / 分诊 ────────────────────────────────────────────────────────
const drawerVisible = ref(false);
const detail = ref(null);
const drawerLoading = ref(false);
const drawerError = ref('');
const drawerErrorCode = ref('');
const triage = reactive({
  status: 'triaged',
  severity: 'normal',
  resolution_note: '',
  linked_requirement_id: '',
  linked_task_id: '',
});
const triageSaving = ref(false);
const triageError = ref('');
const triageErrorCode = ref('');
const requirementOptions = ref([]);
const taskOptions = ref([]);

// ── 转需求 ─────────────────────────────────────────────────────────────────
const convertVisible = ref(false);
const convertForm = reactive({ project_id: '', kind: 'bug', raw_text: '' });
const converting = ref(false);
const convertResult = ref(null);
const convertError = ref('');
const convertErrorCode = ref('');

function firstQuery(value) {
  if (Array.isArray(value)) return String(value[0] ?? '');
  return String(value ?? '');
}

// ── 筛选（即 URL 深链） ────────────────────────────────────────────────────
const projectFilter = computed(() => firstQuery(route.query.project_id) || ALL_PROJECTS);
const scopeAll = computed(() => projectFilter.value === ALL_PROJECTS);
const kindFilter = computed(() => (KIND_TEXT[firstQuery(route.query.kind)] ? firstQuery(route.query.kind) : ''));
const statusFilter = computed(() => (STATUS_TEXT[firstQuery(route.query.status)] ? firstQuery(route.query.status) : ''));
const severityFilter = computed(() => (SEVERITY_TEXT[firstQuery(route.query.severity)] ? firstQuery(route.query.severity) : ''));
const keyword = computed(() => firstQuery(route.query.q));
const mineOnly = computed(() => firstQuery(route.query.mine) === '1');
const days = computed(() => {
  const value = Number(firstQuery(route.query.days));
  return DAYS_OPTIONS.includes(value) ? value : 14;
});

const filtersActive = computed(
  () => Boolean(
    !scopeAll.value
    || kindFilter.value
    || statusFilter.value
    || severityFilter.value
    || keyword.value
    || mineOnly.value
    || days.value !== 14,
  ),
);

const scopeLabel = computed(() => {
  if (scopeAll.value) return '全部项目';
  const hit = projects.value.find((one) => one.project_id === projectFilter.value);
  return hit?.name || shortId8(projectFilter.value);
});

const emptyText = computed(() => {
  if (mineOnly.value) return '你还没有提交反馈';
  if (filtersActive.value) return '没有符合筛选条件的反馈';
  if (scopeAll.value) return '还没有反馈，团队可以随手提';
  return '该项目还没有反馈';
});

/** 列表总数：优先响应 total（已按 status 过滤重算）。 */
const totalCount = computed(() => (typeof total.value === 'number' ? total.value : rows.value.length));
const offsetLimitHit = computed(
  () => !hasMore.value && totalCount.value > FEEDBACK_MAX_OFFSET,
);

/** 顶部统计卡：数字取列表响应的 counts（不受 status 过滤影响）。 */
const statCards = computed(() => [
  { key: 'new', label: '新反馈', value: counts.value?.new },
  { key: 'triaged', label: '待分诊', value: counts.value?.triaged },
  { key: 'accepted', label: '已接受', value: counts.value?.accepted },
  { key: 'implemented', label: '已实现', value: counts.value?.implemented },
  { key: 'closed', label: '已关闭', value: counts.value?.closed },
]);

/** 严重反馈提示条（P5-spec AC-F-O2-1）：数字取统计的 by_severity.critical。 */
const criticalCount = computed(() => Number(stats.value?.by_severity?.critical) || 0);

// ── 趋势与分布（CSS 柱状，不引入图表库） ───────────────────────────────────
const trend = computed(() => (Array.isArray(stats.value?.trend) ? stats.value.trend : []));
const trendMax = computed(() => Math.max(1, ...trend.value.map((one) => Number(one.count) || 0)));
const trendTotal = computed(() => trend.value.reduce((sum, one) => sum + (Number(one.count) || 0), 0));
const trendAvg = computed(() => (trend.value.length ? (trendTotal.value / trend.value.length).toFixed(1) : '0'));
const trendPeak = computed(() => trend.value.reduce(
  (best, one) => ((Number(one.count) || 0) > (Number(best.count) || 0) ? one : best),
  { date: '—', count: 0 },
));

/** 柱高百分比；0 条给 2px 底噪，避免整行空白看不出有数据点。 */
function trendBarStyle(count) {
  const value = Number(count) || 0;
  if (value <= 0) return { height: '2px' };
  return { height: `${Math.max(4, Math.round((value / trendMax.value) * 100))}%` };
}

/** 日期标签只标首尾与等距几点，避免 14 根柱子挤爆。 */
function showTrendLabel(index) {
  const length = trend.value.length;
  if (length <= 8) return true;
  const step = Math.ceil(length / 7);
  return index === 0 || index === length - 1 || index % step === 0;
}

function trendLabel(date) {
  const text = String(date || '');
  return text.length >= 10 ? text.slice(5) : text;
}

function distribution(map, options) {
  const source = map && typeof map === 'object' ? map : {};
  const max = Math.max(1, ...Object.values(source).map((value) => Number(value) || 0));
  return options.map((option) => {
    const count = Number(source[option.value]) || 0;
    return {
      value: option.value,
      label: option.label,
      count,
      percent: `${Math.round((count / max) * 100)}%`,
    };
  });
}

const kindDist = computed(() => distribution(stats.value?.by_kind, KIND_OPTIONS));
const sourceDist = computed(() => distribution(stats.value?.by_source, SOURCE_OPTIONS));
const pageDist = computed(() => {
  const rowsIn = Array.isArray(stats.value?.by_page) ? stats.value.by_page : [];
  const max = Math.max(1, ...rowsIn.map((one) => Number(one.count) || 0));
  return rowsIn.slice(0, 5).map((one) => ({
    page_url: one.page_url,
    count: Number(one.count) || 0,
    percent: `${Math.round(((Number(one.count) || 0) / max) * 100)}%`,
  }));
});

// ── 加载 ───────────────────────────────────────────────────────────────────
function describeError(err) {
  if (err?.code === 'PROJECT_NOT_FOUND') return '项目不存在或已删除，已忽略该项目筛选';
  if (err?.code === 'FEEDBACK_STATUS_INVALID') return '状态筛选值无效，已忽略该筛选';
  if (err?.code === 'FEEDBACK_KIND_INVALID') return '类型筛选值无效，已忽略该筛选';
  if (err?.code === 'FEEDBACK_SEVERITY_INVALID') return '严重度筛选值无效，已忽略该筛选';
  if (err?.code === 'FEEDBACK_ACTOR_REQUIRED') return '请先登录或选择主体后再看「我的反馈」';
  if (err?.code === 'FEEDBACK_LIMIT_INVALID' || err?.code === 'FEEDBACK_OFFSET_OUT_OF_RANGE') {
    return '分页参数超出上限，请重置筛选';
  }
  if (err?.status === 404) return '反馈接口尚未上线（缺少 GET /sap-cloud/api/feedback）';
  return errorMessage(err, '加载反馈列表失败');
}

async function load({ append = false } = {}) {
  if (mineOnly.value && !actorId.value) {
    if (!append) {
      rows.value = [];
      total.value = 0;
      counts.value = null;
      hasMore.value = false;
    }
    errorCode.value = 'FEEDBACK_ACTOR_REQUIRED';
    error.value = '请先登录或选择主体后再看「我的反馈」';
    return;
  }
  if (append) loadingMore.value = true;
  else loading.value = true;
  error.value = '';
  errorCode.value = '';
  try {
    const data = await api.listFeedback({
      project_id: scopeAll.value ? undefined : projectFilter.value,
      kind: kindFilter.value || undefined,
      status: statusFilter.value || undefined,
      severity: severityFilter.value || undefined,
      actor_id: mineOnly.value ? actorId.value : undefined,
      q: keyword.value || undefined,
      limit: PAGE_SIZE,
      offset: append ? rows.value.length : 0,
    });
    const items = Array.isArray(data?.items) ? data.items : [];
    rows.value = append ? [...rows.value, ...items] : items;
    total.value = typeof data?.total === 'number' ? data.total : rows.value.length;
    // counts 只取响应值；缺失时显示 —，不用前端累加冒充。
    counts.value = data?.counts && typeof data.counts === 'object' ? data.counts : null;
    hasMore.value = data?.has_more !== undefined
      ? Boolean(data.has_more)
      : rows.value.length < total.value;
  } catch (err) {
    if (append && err?.code === 'FEEDBACK_OFFSET_OUT_OF_RANGE') {
      hasMore.value = false;
      ElMessage.info(`没有更多了（最多 ${FEEDBACK_MAX_OFFSET} 条）`);
      return;
    }
    if (!append) {
      rows.value = [];
      total.value = 0;
      counts.value = null;
      hasMore.value = false;
    }
    errorCode.value = err?.code || '';
    error.value = describeError(err);
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

async function loadStats() {
  statsLoading.value = true;
  statsError.value = '';
  try {
    stats.value = await api.getFeedbackStats({
      project_id: scopeAll.value ? undefined : projectFilter.value,
      days: days.value,
    });
  } catch (err) {
    stats.value = null;
    statsError.value = err?.code === 'PROJECT_NOT_FOUND'
      ? '项目不存在或已删除，统计不可用'
      : errorMessage(err, '加载反馈统计失败');
  } finally {
    statsLoading.value = false;
  }
}

async function loadProjects() {
  try {
    const result = await api.listProjects();
    projects.value = Array.isArray(result) ? result : result?.items || [];
  } catch {
    projects.value = [];
  } finally {
    projectsLoaded.value = true;
  }
}

// ── 筛选操作 ───────────────────────────────────────────────────────────────
function applyFilters(next = {}) {
  const query = { ...route.query };
  const project = next.project_id !== undefined ? next.project_id : projectFilter.value;
  const kind = next.kind !== undefined ? next.kind : kindFilter.value;
  const status = next.status !== undefined ? next.status : statusFilter.value;
  const severity = next.severity !== undefined ? next.severity : severityFilter.value;
  const q = next.q !== undefined ? next.q : keyword.value;
  const mine = next.mine !== undefined ? next.mine : mineOnly.value;
  const nextDays = next.days !== undefined ? next.days : days.value;

  if (project && project !== ALL_PROJECTS) query.project_id = project;
  else delete query.project_id;
  if (kind) query.kind = kind;
  else delete query.kind;
  if (status) query.status = status;
  else delete query.status;
  if (severity) query.severity = severity;
  else delete query.severity;
  if (q) query.q = q;
  else delete query.q;
  if (mine) query.mine = '1';
  else delete query.mine;
  if (nextDays && nextDays !== 14) query.days = String(nextDays);
  else delete query.days;

  router.replace({ query });
}

function resetFilters() {
  applyFilters({ project_id: ALL_PROJECTS, kind: '', status: '', severity: '', q: '', mine: false, days: 14 });
}

/** 顶部统计卡点击 = 按该状态筛选（再点一次取消）。 */
function filterByStatus(value) {
  applyFilters({ status: statusFilter.value === value ? '' : value });
}

function toggleMine() {
  if (!mineOnly.value && !actorId.value) {
    ElMessage.warning('请先登录或选择主体后再看「我的反馈」');
    return;
  }
  applyFilters({ mine: !mineOnly.value });
}

async function copyCurrentLink() {
  const ok = await copyText(window.location.href);
  if (ok) ElMessage.success('已复制当前反馈列表链接');
  else ElMessage.error('复制失败');
}

// ── 详情抽屉 ───────────────────────────────────────────────────────────────
function projectName(row) {
  if (row?.project_name) return row.project_name;
  if (row?.project_id) return shortId8(row.project_id);
  return '无项目';
}

function actorName(row) {
  if (row?.actor_name) return row.actor_name;
  if (row?.actor_id) return shortId8(row.actor_id);
  return '匿名';
}

function tagsOf(row) {
  return Array.isArray(row?.tags) ? row.tags : [];
}

function eventText(value) {
  return EVENT_TEXT[value] || value || '—';
}

/** 事件 actor 可能是 id 或名称；统一走短 ID。 */
function eventActor(event) {
  return event?.actor ? shortId8(event.actor) : '系统';
}

async function loadLinkOptions(projectId) {
  if (!projectId) {
    requirementOptions.value = [];
    taskOptions.value = [];
    return;
  }
  const [requirementRows, taskRows] = await Promise.all([
    api.listRequirements({ project_id: projectId }).catch(() => []),
    api.listTasks({ project_id: projectId }).catch(() => []),
  ]);
  requirementOptions.value = Array.isArray(requirementRows) ? requirementRows : [];
  taskOptions.value = Array.isArray(taskRows) ? taskRows : [];
}

function applyDetail(row) {
  detail.value = row;
  triage.status = row?.status && row.status !== 'new' ? row.status : 'triaged';
  triage.severity = row?.severity || 'normal';
  triage.resolution_note = row?.resolution_note || '';
  triage.linked_requirement_id = row?.linked_requirement_id || '';
  triage.linked_task_id = row?.linked_task_id || '';
  triageError.value = '';
  triageErrorCode.value = '';
}

async function openRow(row) {
  if (!row?.feedback_id) return;
  drawerVisible.value = true;
  drawerLoading.value = true;
  drawerError.value = '';
  drawerErrorCode.value = '';
  detail.value = null;
  try {
    const data = await api.getFeedback(row.feedback_id);
    applyDetail(data);
    loadLinkOptions(data?.project_id || '');
  } catch (err) {
    drawerErrorCode.value = err?.code || '';
    drawerError.value = err?.code === 'FEEDBACK_NOT_FOUND'
      ? '反馈不存在或已被删除'
      : errorMessage(err, '加载反馈详情失败');
  } finally {
    drawerLoading.value = false;
  }
}

/** 保存分诊：只发变更字段 + actor_id；拒绝/重复/关闭必须有处理说明。 */
async function saveTriage({ next = false } = {}) {
  if (!detail.value?.feedback_id) return;
  if (!actorId.value) {
    triageErrorCode.value = 'FEEDBACK_ACTOR_REQUIRED';
    triageError.value = '请先登录或选择主体后再分诊';
    return;
  }
  if (['rejected', 'duplicate', 'closed'].includes(triage.status) && !triage.resolution_note.trim()) {
    triageErrorCode.value = 'FEEDBACK_NOTE_REQUIRED';
    triageError.value = '拒绝 / 标记重复 / 关闭必须填写处理说明';
    return;
  }
  triageSaving.value = true;
  triageError.value = '';
  triageErrorCode.value = '';
  try {
    const updated = await api.updateFeedback(detail.value.feedback_id, {
      status: triage.status,
      severity: triage.severity,
      actor_id: actorId.value,
      resolution_note: triage.resolution_note.trim(),
      linked_requirement_id: triage.linked_requirement_id || null,
      linked_task_id: triage.linked_task_id || null,
    });
    applyDetail({ ...detail.value, ...(updated || {}) });
    ElMessage.success('分诊已保存');
    await Promise.all([load(), loadStats()]);
    if (next) await openNextNew();
  } catch (err) {
    triageErrorCode.value = err?.code || '';
    triageError.value = err?.code === 'FEEDBACK_STATUS_INVALID'
      ? '状态值非法，请重新选择'
      : err?.code === 'FEEDBACK_LINK_INVALID'
        ? '关联的需求或任务不存在，或不属于同一项目'
        : err?.code === 'ACTOR_REQUIRED'
          ? '缺少主体：请先选择主体'
          : err?.status === 403
            ? '当前主体无权分诊（需项目负责人）'
            : errorMessage(err, '保存分诊失败');
  } finally {
    triageSaving.value = false;
  }
}

/** 保存并下一条：在已加载行里找下一条 new。 */
async function openNextNew() {
  const index = rows.value.findIndex((one) => one.feedback_id === detail.value?.feedback_id);
  const next = rows.value.slice(index + 1).find((one) => one.status === 'new')
    || rows.value.find((one) => one.status === 'new' && one.feedback_id !== detail.value?.feedback_id);
  if (next) await openRow(next);
  else ElMessage.info('队列里没有其他新反馈了');
}

// ── 转需求 ─────────────────────────────────────────────────────────────────
function openConvert() {
  const row = detail.value;
  if (!row) return;
  convertForm.project_id = row.project_id || '';
  convertForm.kind = KIND_TO_REQUIREMENT[row.kind] || 'other';
  convertForm.raw_text = [row.title, row.body].filter(Boolean).join('\n');
  convertResult.value = null;
  convertError.value = '';
  convertErrorCode.value = '';
  convertVisible.value = true;
}

async function submitConvert() {
  if (!convertForm.project_id) {
    ElMessage.warning('转需求必须选择项目');
    return;
  }
  if (!actorId.value) {
    ElMessage.warning('请先选择主体后再转需求');
    return;
  }
  converting.value = true;
  convertError.value = '';
  convertErrorCode.value = '';
  try {
    const result = await api.convertFeedback(detail.value.feedback_id, {
      project_id: convertForm.project_id,
      kind: convertForm.kind,
      raw_text: convertForm.raw_text.trim() || detail.value.title,
      actor_id: actorId.value,
    });
    convertResult.value = result;
    if (result?.feedback) applyDetail({ ...detail.value, ...result.feedback });
    ElMessage.success(
      result?.deduplicated
        ? '该反馈已关联需求，未重复创建'
        : `已创建需求 ${shortId8(result?.requirement?.requirement_id)}`,
    );
    await Promise.all([load(), loadStats()]);
  } catch (err) {
    convertErrorCode.value = err?.code || '';
    convertError.value = err?.code === 'FEEDBACK_CONVERT_FORBIDDEN'
      ? '当前状态不能转需求（已拒绝 / 重复 / 已关闭）'
      : err?.code === 'PROJECT_REQUIRED'
        ? '转需求必须指定项目'
        : err?.code === 'PROJECT_NOT_FOUND'
          ? '项目不存在或已删除'
          : err?.status === 403
            ? '当前主体无权转需求（需项目负责人）'
            : errorMessage(err, '转需求失败');
  } finally {
    converting.value = false;
  }
}

function openRequirement() {
  const requirement = convertResult.value?.requirement || detail.value?.linked_requirement;
  const projectId = convertResult.value?.requirement?.project_id
    || detail.value?.project_id
    || convertForm.project_id;
  if (!requirement?.requirement_id || !projectId) return;
  convertVisible.value = false;
  router.push({ name: 'requirement-detail', params: { id: projectId, requirementId: requirement.requirement_id } });
}

/** 列表行直接转需求：先开抽屉拿到详情，再打开转需求弹窗（详情是转需求的数据源）。 */
async function openConvertFor(row) {
  await openRow(row);
  if (detail.value) openConvert();
}

function rowClassName() {
  return 'clickable';
}

function onMediaChange(event) {
  narrow.value = event.matches;
}

watch(
  () => [projectFilter.value, kindFilter.value, statusFilter.value, severityFilter.value, keyword.value, mineOnly.value, days.value, actorId.value],
  () => {
    load();
    loadStats();
  },
  { immediate: true },
);

onMounted(() => {
  loadProjects();
  mediaQuery = window.matchMedia('(max-width: 1199px)');
  narrow.value = mediaQuery.matches;
  mediaQuery.addEventListener('change', onMediaChange);
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onMediaChange);
});
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">反馈与迭代</h2>
        <div class="page-subtitle">
          {{ scopeLabel }} · 真实使用反馈闭环
          <span v-if="stats?.generated_at"> · 统计生成于 {{ formatTime(stats.generated_at) }}</span>
          <span> · 分诊与转需求需项目负责人权限</span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button size="small" type="primary" @click="dialogVisible = true">提交反馈</el-button>
        <el-button size="small" @click="copyCurrentLink">复制深链</el-button>
        <el-button size="small" :loading="loading" @click="load(); loadStats()">刷新</el-button>
      </div>
    </div>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      style="margin-bottom: 12px"
    >
      <template #default>
        <span v-if="errorCode" class="mono muted">{{ errorCode }}</span>
        <el-button
          v-if="errorCode === 'FEEDBACK_ACTOR_REQUIRED'"
          size="small"
          text
          type="primary"
          @click="router.push({ name: 'agents' })"
        >
          选择主体
        </el-button>
        <el-button size="small" text type="primary" @click="load()">重试</el-button>
        <el-button size="small" text type="primary" @click="resetFilters">重置筛选</el-button>
      </template>
    </el-alert>

    <el-alert
      v-if="criticalCount > 0 && !criticalDismissed"
      type="warning"
      show-icon
      :closable="false"
      :title="`有 ${criticalCount} 条严重反馈待处理`"
      style="margin-bottom: 12px"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="applyFilters({ severity: 'critical' })">
          只看严重
        </el-button>
        <el-button size="small" text @click="criticalDismissed = true">知道了</el-button>
      </template>
    </el-alert>

    <!-- 顶部统计：数字取列表响应 counts；点击卡片按状态筛选 -->
    <div class="stat-grid">
      <div
        v-for="card in statCards"
        :key="card.key"
        class="stat-card"
        :class="{ 'is-active': statusFilter === card.key }"
        role="button"
        @click="filterByStatus(card.key)"
      >
        <div class="stat-card__label">{{ card.label }}</div>
        <div class="stat-card__value">{{ card.value ?? '—' }}</div>
      </div>
      <div class="stat-card stat-card--total">
        <div class="stat-card__label">全部反馈</div>
        <div class="stat-card__value">{{ counts?.total ?? '—' }}</div>
      </div>
    </div>

    <div class="insight-grid">
      <section class="panel">
        <header class="panel__head">
          <div>
            <div class="panel__title">反馈趋势</div>
            <div class="muted">
              近 {{ days }} 天 {{ trendTotal }} 条 · 日均 {{ trendAvg }} · 峰值
              {{ trendLabel(trendPeak.date) }}（{{ trendPeak.count }}）
            </div>
          </div>
          <el-radio-group
            :model-value="days"
            size="small"
            @change="(value) => applyFilters({ days: Number(value) })"
          >
            <el-radio-button v-for="option in DAYS_OPTIONS" :key="option" :value="option">
              {{ option }} 天
            </el-radio-button>
          </el-radio-group>
        </header>
        <div v-if="statsError" class="muted">{{ statsError }}</div>
        <div v-else-if="!trend.length" class="muted">暂无趋势数据</div>
        <div v-else class="trend">
          <div
            v-for="(point, index) in trend"
            :key="point.date"
            class="trend__bar"
            :class="{ 'is-zero': !point.count }"
            :title="`${point.date}：${point.count} 条`"
          >
            <i :style="trendBarStyle(point.count)" />
            <span v-if="showTrendLabel(index)" class="trend__label">{{ trendLabel(point.date) }}</span>
          </div>
        </div>
      </section>

      <section class="panel">
        <header class="panel__head">
          <div>
            <div class="panel__title">按类型</div>
            <div class="muted">全量口径（不随趋势窗口变化）</div>
          </div>
        </header>
        <div class="dist">
          <div v-for="item in kindDist" :key="item.value" class="dist__row">
            <span class="dist__label">{{ item.label }}</span>
            <span class="dist__bar"><i :style="{ width: item.percent }" /></span>
            <span class="dist__count">{{ item.count }}</span>
          </div>
        </div>
      </section>

      <section class="panel">
        <header class="panel__head">
          <div>
            <div class="panel__title">按来源</div>
            <div class="muted">面板 / 命令行 / MCP / 接口</div>
          </div>
        </header>
        <div class="dist">
          <div v-for="item in sourceDist" :key="item.value" class="dist__row">
            <span class="dist__label">{{ item.label }}</span>
            <span class="dist__bar"><i :style="{ width: item.percent }" /></span>
            <span class="dist__count">{{ item.count }}</span>
          </div>
        </div>
      </section>

      <section class="panel">
        <header class="panel__head">
          <div>
            <div class="panel__title">按页面 Top 5</div>
            <div class="muted">反馈最集中的页面</div>
          </div>
        </header>
        <div v-if="!pageDist.length" class="muted">暂无页面数据</div>
        <div v-else class="dist">
          <div v-for="item in pageDist" :key="item.page_url" class="dist__row">
            <span class="dist__label mono" :title="item.page_url">{{ item.page_url }}</span>
            <span class="dist__bar"><i :style="{ width: item.percent }" /></span>
            <span class="dist__count">{{ item.count }}</span>
          </div>
        </div>
      </section>
    </div>

    <div class="toolbar">
      <el-select
        :model-value="projectFilter"
        size="small"
        style="width: 190px"
        @change="(value) => applyFilters({ project_id: value || ALL_PROJECTS })"
      >
        <el-option label="全部项目" :value="ALL_PROJECTS" />
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="project.name || project.project_id"
          :value="project.project_id"
        />
      </el-select>
      <el-select
        :model-value="kindFilter"
        size="small"
        clearable
        placeholder="类型：全部"
        style="width: 130px"
        @change="(value) => applyFilters({ kind: value || '' })"
      >
        <el-option v-for="option in KIND_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
      </el-select>
      <el-select
        :model-value="statusFilter"
        size="small"
        clearable
        placeholder="状态：全部"
        style="width: 150px"
        @change="(value) => applyFilters({ status: value || '' })"
      >
        <el-option v-for="option in STATUS_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
      </el-select>
      <el-select
        :model-value="severityFilter"
        size="small"
        clearable
        placeholder="严重度：全部"
        style="width: 140px"
        @change="(value) => applyFilters({ severity: value || '' })"
      >
        <el-option v-for="option in SEVERITY_OPTIONS" :key="option.value" :label="option.label" :value="option.value" />
      </el-select>
      <el-input
        :model-value="keyword"
        size="small"
        clearable
        placeholder="关键词：标题 / 描述 / 步骤"
        style="width: 240px"
        @change="(value) => applyFilters({ q: value || '' })"
      />
      <el-button
        size="small"
        :type="mineOnly ? 'primary' : 'default'"
        :title="actorId ? '只看当前主体提交的反馈' : '请先选择主体'"
        @click="toggleMine"
      >
        我的反馈
      </el-button>
      <el-button v-if="filtersActive" size="small" text @click="resetFilters">重置</el-button>
      <span class="muted">共 {{ totalCount }} 条</span>
    </div>

    <EmptyState
      v-if="!loading && !error && rows.length === 0"
      :description="emptyText"
      :height="'220px'"
    >
      <div class="toolbar" style="margin-bottom: 0; justify-content: center">
        <el-button v-if="filtersActive" size="small" @click="resetFilters">重置筛选</el-button>
        <el-button size="small" type="primary" @click="dialogVisible = true">提交反馈</el-button>
      </div>
    </EmptyState>

    <!-- ≥1200px：表格模式 -->
    <el-table
      v-else-if="!narrow && !error"
      :data="rows"
      size="small"
      row-key="feedback_id"
      :row-class-name="rowClassName"
      @row-click="openRow"
    >
      <el-table-column label="标题" min-width="280" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="cell-main" :class="{ 'is-critical': row.severity === 'critical' }">
            {{ row.title }}
          </div>
          <div class="cell-sub">
            <span class="mono">{{ shortId8(row.feedback_id) }}</span>
            <span v-if="row.page_url" class="mono cell-sub__page" :title="row.page_url">
              {{ row.page_url }}
            </span>
            <span v-for="tag in tagsOf(row)" :key="tag" class="cell-sub__tag">{{ tag }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="90">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="row.kind === 'bug' ? 'danger' : 'info'">
            {{ KIND_TEXT[row.kind] || row.kind }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110">
        <template #default="{ row }">
          <el-tag size="small" effect="light" :type="STATUS_TYPE[row.status] || 'info'">
            {{ STATUS_TEXT[row.status] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="严重度" width="90">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="SEVERITY_TYPE[row.severity] || 'info'">
            {{ SEVERITY_TEXT[row.severity] || row.severity }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="项目" width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ projectName(row) }}</template>
      </el-table-column>
      <el-table-column label="提交人" width="110">
        <template #default="{ row }">{{ actorName(row) }}</template>
      </el-table-column>
      <el-table-column label="时间" width="140">
        <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
      </el-table-column>
      <el-table-column label="关联" width="150">
        <template #default="{ row }">
          <span v-if="row.linked_requirement_id" class="mono">
            需求 {{ shortId8(row.linked_requirement_id) }}
          </span>
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button size="small" text type="primary" @click.stop="openRow(row)">分诊</el-button>
          <el-button
            v-if="!['rejected', 'duplicate', 'closed'].includes(row.status)"
            size="small"
            text
            @click.stop="openConvertFor(row)"
          >
            转需求
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- <1200px：卡片模式 -->
    <div v-else-if="!error" class="feedback-cards">
      <div
        v-for="row in rows"
        :key="row.feedback_id"
        class="feedback-card clickable"
        :class="{ 'is-critical': row.severity === 'critical' }"
        role="button"
        @click="openRow(row)"
      >
        <div class="feedback-card__head">
          <el-tag size="small" effect="light" :type="STATUS_TYPE[row.status] || 'info'">
            {{ STATUS_TEXT[row.status] || row.status }}
          </el-tag>
          <el-tag size="small" effect="plain" :type="SEVERITY_TYPE[row.severity] || 'info'">
            {{ SEVERITY_TEXT[row.severity] || row.severity }}
          </el-tag>
          <span class="muted">{{ KIND_TEXT[row.kind] || row.kind }}</span>
          <span class="muted">{{ projectName(row) }}</span>
        </div>
        <div class="feedback-card__title">{{ row.title }}</div>
        <div class="feedback-card__meta muted">
          <span>提交人 {{ actorName(row) }}</span>
          <span>{{ formatTime(row.created_at) }}</span>
          <span>来源 {{ SOURCE_TEXT[row.source] || row.source }}</span>
          <span v-if="row.linked_requirement_id" class="mono">
            需求 {{ shortId8(row.linked_requirement_id) }}
          </span>
        </div>
        <div class="feedback-card__actions">
          <el-button size="small" text type="primary" @click.stop="openRow(row)">分诊</el-button>
          <el-button
            v-if="!['rejected', 'duplicate', 'closed'].includes(row.status)"
            size="small"
            text
            @click.stop="openConvertFor(row)"
          >
            转需求
          </el-button>
        </div>
      </div>
    </div>

    <div
      v-if="!loading && !error && rows.length > 0"
      class="toolbar"
      style="justify-content: center; margin-top: 12px"
    >
      <el-button
        v-if="hasMore"
        size="small"
        :loading="loadingMore"
        :disabled="loadingMore"
        @click="load({ append: true })"
      >
        加载更多（还有 {{ Math.max(0, totalCount - rows.length) }} 条）
      </el-button>
      <span class="muted">
        已加载 {{ rows.length }} / {{ totalCount }} 条
        <template v-if="offsetLimitHit">· 已到分页上限（{{ FEEDBACK_MAX_OFFSET }} 条），请用筛选缩小范围</template>
      </span>
    </div>

    <!-- 详情抽屉 -->
    <el-drawer
      v-model="drawerVisible"
      :size="narrow ? '100%' : '560px'"
      :z-index="2200"
      append-to-body
      class="feedback-drawer"
    >
      <template #header>
        <div class="drawer-head">
          <span class="drawer-head__title">
            反馈
            <span class="mono">{{ shortId8(detail?.feedback_id) }}</span>
          </span>
          <el-tag v-if="detail" size="small" effect="light" :type="STATUS_TYPE[detail.status] || 'info'">
            {{ STATUS_TEXT[detail.status] || detail.status }}
          </el-tag>
        </div>
      </template>

      <div v-loading="drawerLoading">
        <el-alert
          v-if="drawerError"
          type="error"
          show-icon
          :closable="false"
          :title="drawerError"
          style="margin-bottom: 12px"
        >
          <template #default>
            <span v-if="drawerErrorCode" class="mono muted">{{ drawerErrorCode }}</span>
            <el-button
              v-if="detail"
              size="small"
              text
              type="primary"
              @click="openRow(detail)"
            >
              重试
            </el-button>
          </template>
        </el-alert>

        <template v-if="detail">
          <div class="desc-grid">
            <span class="desc-label">类型</span>
            <span>{{ KIND_TEXT[detail.kind] || detail.kind }}</span>
            <span class="desc-label">严重度</span>
            <span>
              <el-tag size="small" effect="plain" :type="SEVERITY_TYPE[detail.severity] || 'info'">
                {{ SEVERITY_TEXT[detail.severity] || detail.severity }}
              </el-tag>
            </span>
            <span class="desc-label">提交人</span>
            <span>{{ actorName(detail) }} · {{ formatTime(detail.created_at) }}</span>
            <span class="desc-label">来源</span>
            <span>{{ SOURCE_TEXT[detail.source] || detail.source }}</span>
            <span class="desc-label">项目</span>
            <span>{{ projectName(detail) }}</span>
            <span class="desc-label">页面</span>
            <span class="mono" style="word-break: break-all">{{ detail.page_url || '—' }}</span>
            <span class="desc-label">环境</span>
            <span>{{ detail.browser || '—' }} · {{ detail.app_version || 'unknown' }}</span>
            <span class="desc-label">标签</span>
            <span>
              <el-tag v-for="tag in tagsOf(detail)" :key="tag" size="small" effect="plain" class="cell-sub__tag">
                {{ tag }}
              </el-tag>
              <span v-if="!tagsOf(detail).length" class="muted">—</span>
            </span>
          </div>

          <div class="drawer-section">
            <div class="drawer-section__title">内容</div>
            <div class="desc-grid">
              <span class="desc-label">标题</span>
              <span>{{ detail.title }}</span>
              <span class="desc-label">详细描述</span>
              <span class="pre-wrap">{{ detail.body || '—' }}</span>
              <span class="desc-label">期望</span>
              <span class="pre-wrap">{{ detail.expected || '—' }}</span>
              <span class="desc-label">实际</span>
              <span class="pre-wrap">{{ detail.actual || '—' }}</span>
              <span class="desc-label">复现步骤</span>
              <span class="pre-wrap">{{ detail.steps || '—' }}</span>
              <span class="desc-label">处理说明</span>
              <span class="pre-wrap">{{ detail.resolution_note || '—' }}</span>
            </div>
          </div>

          <div class="drawer-section">
            <div class="drawer-section__title">分诊</div>
            <el-form label-width="88px" label-position="right">
              <el-form-item label="状态">
                <el-select v-model="triage.status" style="width: 200px">
                  <el-option
                    v-for="option in STATUS_OPTIONS"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="严重度">
                <el-select v-model="triage.severity" style="width: 200px">
                  <el-option
                    v-for="option in SEVERITY_OPTIONS"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="处理说明">
                <el-input
                  v-model="triage.resolution_note"
                  type="textarea"
                  :rows="2"
                  maxlength="2000"
                  show-word-limit
                  placeholder="拒绝 / 标记重复 / 关闭时必填"
                />
              </el-form-item>
              <el-form-item label="关联需求">
                <el-select
                  v-model="triage.linked_requirement_id"
                  clearable
                  filterable
                  placeholder="选择同项目需求（可空）"
                  style="width: 100%"
                >
                  <el-option
                    v-for="item in requirementOptions"
                    :key="item.requirement_id"
                    :label="`${shortId8(item.requirement_id)} ${item.title || item.raw_text || ''}`"
                    :value="item.requirement_id"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="关联任务">
                <el-select
                  v-model="triage.linked_task_id"
                  clearable
                  filterable
                  placeholder="选择同项目任务（可空）"
                  style="width: 100%"
                >
                  <el-option
                    v-for="item in taskOptions"
                    :key="item.task_id"
                    :label="`${shortId8(item.task_id)} ${item.purpose || item.title || ''}`"
                    :value="item.task_id"
                  />
                </el-select>
              </el-form-item>
            </el-form>

            <el-alert
              v-if="triageError"
              type="error"
              show-icon
              :closable="false"
              :title="triageError"
              style="margin-bottom: 10px"
            >
              <template #default>
                <span v-if="triageErrorCode" class="mono muted">{{ triageErrorCode }}</span>
              </template>
            </el-alert>

            <div class="toolbar" style="margin-bottom: 0">
              <el-button type="primary" :loading="triageSaving" @click="saveTriage()">保存分诊</el-button>
              <el-button :loading="triageSaving" @click="saveTriage({ next: true })">保存并下一条</el-button>
              <el-button
                v-if="!['rejected', 'duplicate', 'closed'].includes(detail.status)"
                @click="openConvert"
              >
                转为需求
              </el-button>
            </div>
          </div>

          <div class="drawer-section">
            <div class="drawer-section__title">事件</div>
            <div v-if="!detail.events || !detail.events.length" class="muted">暂无事件</div>
            <ul v-else class="event-list">
              <li v-for="event in detail.events" :key="event.event_id" class="event-list__item">
                <span class="event-list__dot" />
                <span class="mono muted">{{ formatTime(event.occurred_at) }}</span>
                <span>{{ eventActor(event) }}</span>
                <span>{{ eventText(event.event_type) }}</span>
                <span class="muted">{{ event.reason }}</span>
              </li>
            </ul>
          </div>

          <div class="drawer-section">
            <div class="drawer-section__title">关联</div>
            <div class="desc-grid">
              <span class="desc-label">需求</span>
              <span>
                <template v-if="detail.linked_requirement">
                  <span class="mono">{{ shortId8(detail.linked_requirement.requirement_id) }}</span>
                  {{ detail.linked_requirement.title || detail.linked_requirement.raw_text || '' }}
                </template>
                <span v-else class="muted">—</span>
              </span>
              <span class="desc-label">任务</span>
              <span>
                <template v-if="detail.linked_task">
                  <span class="mono">{{ shortId8(detail.linked_task.task_id) }}</span>
                  {{ detail.linked_task.purpose || detail.linked_task.title || '' }}
                </template>
                <span v-else class="muted">—</span>
              </span>
            </div>
          </div>
        </template>

        <el-skeleton v-if="drawerLoading && !detail" :rows="8" animated />
      </div>

      <template #footer>
        <el-button @click="drawerVisible = false">关闭</el-button>
      </template>
    </el-drawer>

    <!-- 转需求确认弹窗 -->
    <el-dialog
      v-model="convertVisible"
      title="转为需求"
      width="640px"
      :z-index="2300"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="将创建需求草稿（submitted），不会自动确认；确认仍需走需求评估流程。"
        style="margin-bottom: 12px"
      />

      <div v-if="convertResult" class="convert-result">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="需求">
            <span class="mono">{{ shortId8(convertResult.requirement?.requirement_id) }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            {{ convertResult.requirement?.status || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="来源">
            反馈 <span class="mono">{{ shortId8(detail?.feedback_id) }}</span>
          </el-descriptions-item>
        </el-descriptions>
        <div class="toolbar" style="margin-top: 12px; margin-bottom: 0">
          <el-button type="primary" @click="openRequirement">查看需求</el-button>
          <el-button @click="convertResult = null">再转一次</el-button>
          <el-button @click="convertVisible = false">关闭</el-button>
        </div>
      </div>

      <el-form v-else :model="convertForm" label-width="88px">
        <el-form-item label="项目" required>
          <el-select v-model="convertForm.project_id" filterable placeholder="选择项目" style="width: 100%">
            <el-option
              v-for="project in projects"
              :key="project.project_id"
              :label="project.name || project.project_id"
              :value="project.project_id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="类型" required>
          <el-select v-model="convertForm.kind" style="width: 220px">
            <el-option
              v-for="option in REQUIREMENT_KIND_OPTIONS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="原始文本">
          <el-input v-model="convertForm.raw_text" type="textarea" :rows="4" maxlength="4000" show-word-limit />
        </el-form-item>
        <el-form-item label="来源">
          <span class="mono muted">反馈 {{ shortId8(detail?.feedback_id) }}</span>
        </el-form-item>
      </el-form>

      <el-alert
        v-if="convertError"
        type="error"
        show-icon
        :closable="false"
        :title="convertError"
        style="margin-bottom: 10px"
      >
        <template #default>
          <span v-if="convertErrorCode" class="mono muted">{{ convertErrorCode }}</span>
        </template>
      </el-alert>

      <template #footer>
        <el-button @click="convertVisible = false">取消</el-button>
        <el-button v-if="!convertResult" type="primary" :loading="converting" @click="submitConvert">
          创建需求
        </el-button>
      </template>
    </el-dialog>

    <FeedbackDialog
      v-model="dialogVisible"
      :project-id="scopeAll ? '' : projectFilter"
      :actor-id="actorId"
      :page-url="route.fullPath"
    />
  </div>
</template>

<style scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

@media (max-width: 1280px) {
  .stat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.stat-card {
  background: #fff;
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: 10px 12px;
  cursor: pointer;
  min-width: 0;
}

.stat-card:hover {
  border-color: var(--sap-primary);
}

.stat-card.is-active {
  border-color: var(--sap-primary);
  box-shadow: 0 0 0 2px rgba(64, 158, 255, 0.15);
}

.stat-card--total {
  cursor: default;
}

.stat-card--total:hover {
  border-color: var(--sap-border-soft);
}

.stat-card__label {
  font-size: 12px;
  color: var(--sap-muted);
}

.stat-card__value {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.2;
  margin-top: 4px;
}

.insight-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

@media (max-width: 1100px) {
  .insight-grid {
    grid-template-columns: 1fr;
  }
}

.panel {
  margin-bottom: 0;
}

/* CSS 柱状趋势：不引入图表库 */
.trend {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 132px;
  padding: 6px 0 0;
}

.trend__bar {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 4px;
}

.trend__bar i {
  display: block;
  width: 100%;
  background: var(--sap-primary);
  border-radius: 3px 3px 0 0;
}

.trend__bar.is-zero i {
  background: var(--sap-border);
}

.trend__label {
  font-size: 10px;
  color: var(--sap-muted);
  white-space: nowrap;
}

.dist {
  display: grid;
  gap: 6px;
}

.dist__row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr) 40px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.dist__label {
  color: var(--sap-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dist__bar {
  display: block;
  height: 8px;
  background: var(--sap-bg-soft);
  border-radius: 4px;
  overflow: hidden;
}

.dist__bar i {
  display: block;
  height: 100%;
  background: var(--sap-primary);
  border-radius: 4px;
}

.dist__count {
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--sap-muted);
}

.cell-main {
  font-size: 13px;
  line-height: 1.4;
}

.cell-main.is-critical {
  border-left: 3px solid var(--sap-danger);
  padding-left: 6px;
  font-weight: 600;
}

.cell-sub {
  font-size: 12px;
  color: var(--sap-muted);
  line-height: 1.5;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  align-items: center;
}

.cell-sub__page {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-sub__tag {
  border: 1px solid var(--sap-border-soft);
  border-radius: 3px;
  padding: 0 4px;
  font-size: 11px;
  line-height: 1.4;
}

:deep(.el-table__row.clickable) {
  cursor: pointer;
}

.feedback-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.feedback-card {
  background: #fff;
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: 12px 14px;
}

.feedback-card.is-critical {
  border-left: 3px solid var(--sap-danger);
}

.feedback-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.feedback-card__title {
  font-size: 13px;
  font-weight: 600;
}

.feedback-card__meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.feedback-card__actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.drawer-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.drawer-head__title {
  font-size: 15px;
  font-weight: 600;
}

.drawer-section {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--sap-border-soft);
}

.drawer-section__title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
}

.pre-wrap {
  white-space: pre-wrap;
  word-break: break-word;
}

.event-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.event-list__item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
}

.event-list__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sap-primary);
  flex: none;
  transform: translateY(-1px);
}

.convert-result {
  padding: 4px 0;
}
</style>
