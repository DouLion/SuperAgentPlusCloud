<script setup>
// P2 §7 Review List：项目内评审列表（提交维度，5 值状态）。
// 契约见 docs/p2/P2-spec.md §4、§6.1：
// - 行集 = 任务最新提交（提交维度）；状态 awaiting/confirmed/rejected/needs_info/superseded；
// - 顶部 counts 直接取响应 counts，不前端累加；
// - SLA 列用 sla_hours/sla_deadline/sla_remaining_seconds/sla_breached，默认 sort=sla（超时置顶）；
// - 行显示 reviewer_name/reviewer_type、review_latency_seconds、age_seconds、submitter_name/type；
// - 深链 ?status=&submitter=&sort=；点行进入 /project/:id/review/:submissionId；
// - 空 / 加载 / 错误态；短 ID；中文文案；≥1200px 表格、<1200px 卡片。
// P3 §5/§6：`global` 模式（/reviews，由 GlobalReviews.vue 传入）默认
// project_id=all + status=awaiting + sort=sla；include_history 开关；
// 跨项目分页“加载更多”（offset 累加，has_more 控制）。
// P4 §5/§7：submission_index 徽标（第 N 次 / 第 N/M 次 · 最新）；
// “我的提交”筛选（submitter=me + 当前 actor，缺 actor 提示去选择主体）；
// 全局分页边界文案（has_more=false → 已全部加载；offset 达上限 → 已到分页上限）。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { useActor } from '../../../actor.js';
import { formatTime } from '../../../status.js';
import { go, hrefToPath, shortId8 } from '../../../nav.js';
import { copyText } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import { loadProjectOptions } from '../../../project-list.js';

const route = useRoute();
const router = useRouter();

// 当前主体（actor）：`submitter=me` 需要它；缺主体时提示去 /agents 选择。
const { actorId, loadActors: loadSharedActors } = useActor();

// P3 §5：`global` 模式由 /reviews 路由（GlobalReviews.vue）传入，默认 project_id=all。
const props = defineProps({
  global: { type: Boolean, default: false },
});

const PAGE_SIZE = 20;
/** P4 §5：全局分页 offset 上限，与 center/src/db/reviews.mjs REVIEW_LIST_MAX_OFFSET 一致。 */
const REVIEW_MAX_OFFSET = 1000;

// 行状态 5 值（P2-spec §6.1 F2）：无 review 且任务非 submitted → superseded。
const STATUS_OPTIONS = [
  { value: 'awaiting', label: '待评审', type: 'warning' },
  { value: 'confirmed', label: '已通过', type: 'success' },
  { value: 'rejected', label: '已打回', type: 'danger' },
  { value: 'needs_info', label: '待补充信息', type: 'warning' },
  { value: 'superseded', label: '已失效', type: 'info' },
];
const STATUS_TEXT = Object.fromEntries(STATUS_OPTIONS.map((one) => [one.value, one.label]));
const STATUS_TYPE = Object.fromEntries(STATUS_OPTIONS.map((one) => [one.value, one.type]));

const SORT_OPTIONS = [
  { value: 'sla', label: 'SLA 优先（超时置顶）' },
  { value: 'submitted_at', label: '提交时间（最新优先）' },
];

const ACTOR_TYPE_TEXT = { human: '人', agent: 'Agent', service: '服务', legacy: '未知' };

const rows = ref([]);
const total = ref(0);
const counts = ref(null);
const slaConfig = ref(null);
const loading = ref(false);
const loadingMore = ref(false);
const error = ref('');
const errorCode = ref('');
const hasMore = ref(false);
/** P4 §5：total 超过 offset 上限（或后端 truncated=true）时，无法再翻页。 */
const truncated = ref(false);
const projectName = ref('');
const projects = ref([]);
const projectsLoaded = ref(false);
const actors = ref([]);

// 首屏即按宽度决定表格 / 卡片，避免窄屏先闪一下表格。
const narrow = ref(
  typeof window !== 'undefined' && window.matchMedia('(max-width: 1199px)').matches,
);
let mediaQuery = null;

const projectId = computed(() => String(route.query.project_id || ''));

/** 作用域：默认当前项目；?project_id=all 为跨项目视图（E9：all 与 project 不混传）。 */
const scopeParam = computed(() => {
  const fromQuery = firstQuery(route.query.project_id);
  if (fromQuery) return fromQuery;
  if (props.global) return 'all';
  return projectId.value || 'all';
});
const scopeAll = computed(() => scopeParam.value === 'all');
const scopeLabel = computed(() => {
  if (scopeAll.value) return '全部项目';
  const hit = projects.value.find((one) => one.project_id === scopeParam.value);
  return hit?.name || projectName.value || scopeParam.value;
});

const pageTitle = computed(() =>
  props.global ? `评审工作台（${scopeLabel.value}）` : '评审工作台',
);

/** 全局评审默认 status=awaiting（P3-spec §5）；显式 ?status= 空值表示“全部状态”。 */
const defaultStatus = computed(() => (props.global ? 'awaiting' : ''));
const statusFilter = computed(() => {
  const present = Object.prototype.hasOwnProperty.call(route.query, 'status');
  const value = firstQuery(route.query.status);
  if (present) return STATUS_TEXT[value] ? value : '';
  return defaultStatus.value;
});
const submitterFilter = computed(() => firstQuery(route.query.submitter));
/** P4 §5：`submitter=me` 等价于“我的提交”（需要当前 actor）。 */
const mySubmissions = computed(() => submitterFilter.value === 'me');
const sortFilter = computed(() => {
  const value = firstQuery(route.query.sort);
  return SORT_OPTIONS.some((one) => one.value === value) ? value : 'sla';
});

/** P3 §6：include_history=1 时返回该范围内全部提交（同一任务可多行）。 */
const includeHistory = computed(() => {
  const value = firstQuery(route.query.include_history);
  return value === '1' || value === 'true';
});

const filtersActive = computed(
  () =>
    Boolean(submitterFilter.value)
    || sortFilter.value !== 'sla'
    || statusFilter.value !== defaultStatus.value
    || includeHistory.value
    || (props.global && scopeParam.value !== 'all'),
);

/** 空态四种文案（P3-spec AC-GR-N1）：无项目 / 无提交 / 筛选无结果 / 项目内无提交。 */
const emptyText = computed(() => {
  if (props.global && projectsLoaded.value && projects.value.length === 0) return '还没有启用的项目';
  if (mySubmissions.value) return '你还没有提交记录';
  if (filtersActive.value) return '没有符合筛选条件的提交';
  if (props.global) return '所选项目还没有提交记录';
  return '该项目还没有提交记录';
});

/** 列表总数：优先 counts.total（与行集同筛选），缺失时回落到 total。 */
const totalCount = computed(() =>
  typeof counts.value?.total === 'number' ? counts.value.total : total.value,
);

/** P4 §5：已加载到 offset 上限，无法再翻页（total 超过 1000 条）。 */
const offsetLimitHit = computed(
  () => !hasMore.value && (truncated.value || totalCount.value > REVIEW_MAX_OFFSET),
);

/** P4 §5：分页边界文案（has_more / truncated 三种状态）。 */
const paginationText = computed(() => {
  if (offsetLimitHit.value) {
    return `已到分页上限：已加载前 ${REVIEW_MAX_OFFSET} 条，共 ${totalCount.value} 条；请用筛选缩小范围`;
  }
  if (hasMore.value) return `已加载 ${rows.value.length} / ${totalCount.value} 条`;
  if (rows.value.length === 0) return '';
  return `共 ${totalCount.value} 条，已全部加载`;
});

function firstQuery(value) {
  if (Array.isArray(value)) return String(value[0] ?? '');
  return String(value ?? '');
}

/** 提交人下拉：项目主体 + 当前列表里出现过的提交人（接口可能返回已停用主体）。 */
const submitterOptions = computed(() => {
  const map = new Map();
  for (const one of actors.value) {
    map.set(one.actor_id, one.display_name || shortId8(one.actor_id));
  }
  for (const row of rows.value) {
    const id = String(row.submitter || '');
    if (id && !map.has(id)) map.set(id, row.submitter_name || shortId8(id));
  }
  // P4 §5：“我的提交”固定放在最前，等价于 submitter=me + 当前 actor。
  const mine = [{ value: 'me', label: '我的提交' }];
  return [...mine, ...[...map.entries()].map(([value, label]) => ({ value, label }))];
});

function trimZero(value) {
  return value.toFixed(1).replace(/\.0$/, '');
}

/** 秒 → 中文时长；用于 age_seconds / review_latency_seconds / sla_remaining_seconds。 */
function formatSeconds(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs < 60) return `${Math.round(abs)} 秒`;
  if (abs < 3600) return `${trimZero(abs / 60)} 分钟`;
  if (abs < 86400) return `${trimZero(abs / 3600)} 小时`;
  const days = Math.floor(abs / 86400);
  const rest = Math.round((abs - days * 86400) / 3600);
  return rest > 0 ? `${days} 天 ${rest} 小时` : `${days} 天`;
}

function statusText(value) {
  return STATUS_TEXT[value] || value || '—';
}

function statusType(value) {
  return STATUS_TYPE[value] || 'info';
}

function actorTypeText(value) {
  return ACTOR_TYPE_TEXT[value] || '';
}

function submitterName(row) {
  if (row?.submitter_name) return row.submitter_name;
  return row?.submitter ? shortId8(row.submitter) : '—';
}

function reviewerName(row) {
  if (row?.reviewer_name) return row.reviewer_name;
  return row?.reviewer_id ? shortId8(row.reviewer_id) : '';
}

/** 状态列副行：评审人（类型）· 评审耗时；打回时给理由前 40 字。 */
function reviewMeta(row) {
  const parts = [];
  const name = reviewerName(row);
  if (name) {
    const type = actorTypeText(row.reviewer_type);
    parts.push(type ? `${name}(${type})` : name);
  }
  const latency = Number(row.review_latency_seconds);
  if (Number.isFinite(latency)) parts.push(`评审耗时 ${formatSeconds(latency)}`);
  return parts.join(' · ');
}

function slaText(row) {
  if (row.status !== 'awaiting') return '—';
  return row.sla_breached ? '已超时' : '正常';
}

function slaDetail(row) {
  if (row.status !== 'awaiting') return '';
  const remaining = Number(row.sla_remaining_seconds);
  if (!Number.isFinite(remaining)) return '';
  return remaining < 0 ? `+${formatSeconds(-remaining)}` : `剩 ${formatSeconds(remaining)}`;
}

function slaType(row) {
  if (row.status !== 'awaiting') return 'info';
  return row.sla_breached ? 'danger' : 'success';
}

/** can_review_detail 可能是布尔或 review-context 的权限对象。 */
function canReviewRow(row) {
  const value = row?.can_review_detail;
  if (value === undefined || value === null) return true;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'object') return value.allowed === true || value.code === 'ok';
  return Boolean(value);
}

function actionLabel(row) {
  return canReviewRow(row) ? '进入评审' : '查看结论';
}

/** P4 §5：该提交在任务提交历史中的序号（1 起）；缺失时返回 0。 */
function submissionIndex(row) {
  const value = Number(row?.submission_index);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * 已加载行里每个任务的最大 submission_index。
 * 后端暂未返回 submission_count 时，用已加载行推断“第 N/M 次”的 M（跨页时可能偏小）。
 */
const taskSubmissionMax = computed(() => {
  const map = new Map();
  for (const row of rows.value) {
    const taskId = row?.task_id;
    const index = submissionIndex(row);
    if (!taskId || !index) continue;
    if (!map.has(taskId) || index > map.get(taskId)) map.set(taskId, index);
  }
  return map;
});

/**
 * 该任务的总提交数：优先 submission_count；未开历史时每行都是最新提交，N 即总数。
 * 后端暂未返回 submission_count / is_latest 时也能退化到“第 N 次”。
 */
function submissionCount(row) {
  const value = Number(row?.submission_count);
  if (Number.isFinite(value) && value > 0) return value;
  const index = submissionIndex(row);
  if (!index) return 0;
  if (row?.is_latest === true) return index;
  if (!includeHistory.value) return index;
  return taskSubmissionMax.value.get(row?.task_id) || 0;
}

/** P4 §5：徽标文案 `第 N 次` / `第 N/M 次`（已知总数且 M>1 时）。 */
function submissionBadge(row) {
  const index = submissionIndex(row);
  if (!index) return '';
  const count = submissionCount(row);
  return count > 1 ? `第 ${index}/${count} 次` : `第 ${index} 次`;
}

/** P4 §5：是否该任务最新提交；后端 is_latest 优先，缺失时按序号推断。 */
function isLatestRow(row) {
  if (typeof row?.is_latest === 'boolean') return row.is_latest;
  // 含历史且后端没给 is_latest/submission_count 时不猜“最新”，避免跨页误标。
  if (includeHistory.value) {
    const index = submissionIndex(row);
    const count = Number(row?.submission_count);
    return Boolean(index && count && index === count);
  }
  return true;
}

function describeError(err) {
  if (err?.code === 'PROJECT_NOT_FOUND') return '项目不存在或当前主体不可见';
  if (err?.code === 'REVIEW_STATUS_INVALID') return '状态筛选值无效，已忽略该筛选';
  if (err?.code === 'REVIEW_SORT_INVALID') return '排序值无效，已按 SLA 排序';
  if (err?.code === 'REVIEW_SCOPE_INVALID') return '项目范围参数冲突，请重置筛选';
  if (err?.code === 'REVIEW_ACTOR_REQUIRED') return '请先登录或选择主体后再看“我的提交”';
  if (err?.code === 'ACTOR_NOT_FOUND') return '当前主体不存在，请重新选择主体';
  if (err?.code === 'ACTOR_INACTIVE') return '当前主体已停用，请重新选择主体';
  if (err?.code === 'REVIEW_LIMIT_INVALID' || err?.code === 'REVIEW_OFFSET_OUT_OF_RANGE') {
    return '分页参数超出上限，请重置后重试';
  }
  if (err?.status === 404) return '评审列表接口尚未上线（缺少 GET /sap-cloud/api/reviews）';
  return errorMessage(err, '加载评审列表失败');
}

async function load({ append = false } = {}) {
  if (!scopeParam.value) return;
  // P4 §5：`submitter=me` 必须有当前主体；缺 actor 时不发请求，直接提示去选择主体。
  if (mySubmissions.value && !actorId.value) {
    if (!append) {
      rows.value = [];
      total.value = 0;
      counts.value = null;
      hasMore.value = false;
      truncated.value = false;
    }
    errorCode.value = 'REVIEW_ACTOR_REQUIRED';
    error.value = '请先登录或选择主体后再看“我的提交”';
    return;
  }
  if (append) loadingMore.value = true;
  else loading.value = true;
  error.value = '';
  errorCode.value = '';
  try {
    const data = await api.listReviewQueue({
      project_id: scopeParam.value,
      status: statusFilter.value || undefined,
      submitter: submitterFilter.value || undefined,
      // P4 §5：submitter=me 时带上当前 actor（服务端据此解析“我的提交”）。
      actor_id: mySubmissions.value ? actorId.value : undefined,
      sort: sortFilter.value,
      include_history: includeHistory.value ? 1 : undefined,
      limit: PAGE_SIZE,
      offset: append ? rows.value.length : 0,
    });
    const items = Array.isArray(data?.items) ? data.items : [];
    rows.value = append ? [...rows.value, ...items] : items;
    total.value = typeof data?.total === 'number' ? data.total : rows.value.length;
    // counts 只取响应值；缺失时显示 —，不用前端累加冒充。
    counts.value = data?.counts && typeof data.counts === 'object' ? data.counts : null;
    slaConfig.value = data?.sla && typeof data.sla === 'object' ? data.sla : null;
    hasMore.value = data?.has_more !== undefined ? Boolean(data.has_more) : rows.value.length < total.value;
    // P4 §5：后端未返回 truncated 时按 offset 上限推断（total > 1000 即无法翻完）。
    truncated.value = typeof data?.truncated === 'boolean'
      ? data.truncated
      : total.value > REVIEW_MAX_OFFSET;
  } catch (err) {
    // AC-GR-N2-3：offset 越界不回退到第 1 页，只提示“没有更多了”并保留已加载行。
    if (append && err?.code === 'REVIEW_OFFSET_OUT_OF_RANGE') {
      hasMore.value = false;
      ElMessage.info(`没有更多了（最多 ${REVIEW_MAX_OFFSET} 条）`);
      return;
    }
    if (!append) {
      rows.value = [];
      total.value = 0;
      counts.value = null;
      hasMore.value = false;
      truncated.value = false;
    }
    errorCode.value = err?.code || '';
    error.value = describeError(err);
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

async function loadProject(id) {
  if (!id || id === 'all') {
    projectName.value = '';
    return;
  }
  try {
    const project = await api.getProject(id);
    projectName.value = project?.name || '';
  } catch {
    projectName.value = '';
  }
}

  async function loadActors() {
    try {
      // 负责人下拉只列本项目成员
      const data = await api.listProjectMembers(projectId.value);
      actors.value = data?.members || [];
    } catch {
      actors.value = [];
    }
}

async function loadProjects() {
  projects.value = await loadProjectOptions();
}

/** 筛选即 URL：深链 ?status=&submitter=&sort= 可直接分享与刷新。 */
function applyFilters(next = {}) {
  const query = { ...route.query };
  const status = next.status !== undefined ? next.status : statusFilter.value;
  const submitter = next.submitter !== undefined ? next.submitter : submitterFilter.value;
  const sort = next.sort !== undefined ? next.sort : sortFilter.value;
  const history = next.include_history !== undefined ? next.include_history : includeHistory.value;
  const scope = next.project_id !== undefined ? next.project_id : undefined;
  // 全局模式保留显式空值 ?status=（= 全部状态），否则会回落到默认 awaiting。
  if (status) query.status = status;
  else if (props.global) query.status = '';
  else delete query.status;
  // P4 §5：submitter=me 时把当前 actor 一起写进 URL（深链可分享、刷新后仍生效）。
  if (submitter) {
    query.submitter = submitter;
    if (submitter === 'me' && actorId.value) query.actor_id = actorId.value;
    else delete query.actor_id;
  } else {
    delete query.submitter;
    delete query.actor_id;
  }
  if (sort && sort !== 'sla') query.sort = sort;
  else delete query.sort;
  if (history) query.include_history = '1';
  else delete query.include_history;
  if (scope !== undefined) {
    if (props.global) {
      // 全局评审深链固定带 project_id（all 或具体项目），分享后筛选一致。
      query.project_id = scope && scope !== 'all' ? scope : 'all';
    } else if (scope && scope !== projectId.value) {
      query.project_id = scope;
    } else {
      delete query.project_id;
    }
  }
  router.replace({ query });
}

function resetFilters() {
  applyFilters({
    status: defaultStatus.value,
    submitter: '',
    sort: 'sla',
    include_history: false,
    project_id: props.global ? 'all' : undefined,
  });
}

/** P4 §5：“我的提交”开关；缺当前主体时提示去选择主体，不写入 URL。 */
function toggleMySubmissions() {
  if (mySubmissions.value) {
    applyFilters({ submitter: '' });
    return;
  }
  if (!actorId.value) {
    ElMessage.warning('请先登录或选择主体后再看“我的提交”');
    return;
  }
  applyFilters({ submitter: 'me' });
}

/** 项目选择：全部项目走 ?project_id=all；其他项目切到该项目的评审列表路由。 */
function changeScope(value) {
  // 全局评审页内切项目只改 query，不跳走（P3 §5：/reviews 跨项目入口）。
  if (props.global) {
    applyFilters({ project_id: value || 'all' });
    return;
  }
  if (value === 'all') {
    applyFilters({ project_id: 'all' });
    return;
  }
  if (value === projectId.value) {
    applyFilters({ project_id: '' });
    return;
  }
  router.push({ name: 'reviews', params: { id: value } });
}

function rowProject(row) {
  return row?.project_id || (scopeAll.value ? '' : scopeParam.value);
}

function openRow(row) {
  // 优先用后端给的 href（P2-spec §6.1 F11），跨项目行也不会拼错项目。
  const path = hrefToPath(row?.href);
  if (path) {
    router.push({ path });
    return;
  }
  const pid = rowProject(row);
  if (!pid || !row.submission_id) return;
  go(router, 'review', { id: pid, submissionId: row.submission_id });
}

function openTask(row) {
  const pid = rowProject(row);
  if (!pid || !row.task_id) return;
  go(router, 'task-detail', { id: pid, taskId: row.task_id });
}

function openRequirement(row) {
  const pid = rowProject(row);
  if (!pid || !row.requirement_id) return;
  go(router, 'requirement-detail', { id: pid, requirementId: row.requirement_id });
}

/** 复制评审工作台深链（含项目与提交 ID，不含令牌）。 */
async function copyReviewLink(row) {
  if (row?.href) {
    const ok = await copyText(`${window.location.origin}${hrefToPath(row.href)}`);
    if (ok) ElMessage.success('已复制评审工作台深链');
    else ElMessage.error('复制失败');
    return;
  }
  const pid = rowProject(row);
  if (!pid || !row.submission_id) return;
  const resolved = router.resolve({
    name: 'review',
    params: { id: pid, submissionId: row.submission_id },
  });
  const ok = await copyText(`${window.location.origin}${resolved.href}`);
  if (ok) ElMessage.success('已复制评审工作台深链');
  else ElMessage.error('复制失败');
}

async function copyCurrentLink() {
  const ok = await copyText(window.location.href);
  if (ok) ElMessage.success('已复制当前列表链接');
  else ElMessage.error('复制失败');
}

function rowClassName() {
  return 'clickable';
}

function onMediaChange(event) {
  narrow.value = event.matches;
}

watch(
  () => [
    scopeParam.value,
    statusFilter.value,
    submitterFilter.value,
    sortFilter.value,
    includeHistory.value,
    actorId.value,
  ],
  () => load(),
  { immediate: true },
);

// P4 §5：切换当前主体时同步 URL 里的 actor_id，避免深链带着旧主体。
watch(actorId, (id) => {
  if (!mySubmissions.value) return;
  const query = { ...route.query };
  if (id) query.actor_id = id;
  else delete query.actor_id;
  router.replace({ query });
});

watch(
  () => projectId.value,
  (id) => loadProject(id),
  { immediate: true },
);

onMounted(() => {
  loadActors();
  loadSharedActors();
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
        <h2 class="page-title">{{ pageTitle }}</h2>
        <div class="page-subtitle">
          {{ scopeLabel }} · 评审列表
          <span v-if="props.global" class="muted">· 只读视图</span>
          <span v-if="slaConfig">
            · SLA
            {{ slaConfig.source === 'per_project' ? '按项目配置' : `${slaConfig.hours} 小时（${slaConfig.source === 'project' ? '项目配置' : '默认'}）` }}
          </span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button size="small" @click="copyCurrentLink">复制深链</el-button>
        <el-button size="small" :loading="loading" @click="load()">刷新</el-button>
      </div>
    </div>

    <div class="review-counts">
      <span class="review-counts__item">
        待评审 <b>{{ counts?.awaiting ?? '—' }}</b>
      </span>
      <span class="review-counts__item">
        已超时 <b :class="{ 'is-danger': counts?.sla_breached > 0 }">{{ counts?.sla_breached ?? '—' }}</b>
      </span>
      <span class="muted">共 {{ totalCount }} 条</span>
      <span v-if="mySubmissions" class="muted">· 我的提交</span>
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
          v-if="errorCode === 'REVIEW_ACTOR_REQUIRED'"
          size="small"
          text
          type="primary"
          @click="router.push({ name: 'agents' })"
        >
          选择主体
        </el-button>
        <el-button size="small" text type="primary" @click="load()">重试</el-button>
        <el-button
          v-if="!props.global"
          size="small"
          text
          type="primary"
          @click="go(router, 'tasks', { id: projectId })"
        >
          返回任务工作台
        </el-button>
        <el-button v-else size="small" text type="primary" @click="go(router, 'platform-overview')">
          返回项目列表
        </el-button>
      </template>
    </el-alert>

    <div class="toolbar">
      <el-select
        :model-value="statusFilter"
        size="small"
        clearable
        placeholder="状态：全部"
        style="width: 150px"
        @change="(value) => applyFilters({ status: value || '' })"
      >
        <el-option
          v-for="option in STATUS_OPTIONS"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-select
        :model-value="submitterFilter"
        size="small"
        clearable
        filterable
        placeholder="提交人：全部"
        style="width: 200px"
        @change="(value) => applyFilters({ submitter: value || '' })"
      >
        <el-option
          v-for="option in submitterOptions"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-select
        :model-value="sortFilter"
        size="small"
        style="width: 190px"
        @change="(value) => applyFilters({ sort: value })"
      >
        <el-option
          v-for="option in SORT_OPTIONS"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-button
        size="small"
        :type="mySubmissions ? 'primary' : 'default'"
        :title="actorId ? '只看当前主体提交的记录' : '请先选择主体'"
        @click="toggleMySubmissions"
      >
        我的提交
      </el-button>
      <el-checkbox
        :model-value="includeHistory"
        size="small"
        @change="(value) => applyFilters({ include_history: Boolean(value) })"
      >
        包含历史提交
      </el-checkbox>
      <el-select
        :model-value="scopeAll ? 'all' : scopeParam"
        size="small"
        style="width: 170px"
        @change="changeScope"
      >
        <el-option label="全部项目" value="all" />
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="project.name || project.project_id"
          :value="project.project_id"
        />
      </el-select>
      <el-button v-if="filtersActive" size="small" text @click="resetFilters">重置</el-button>
      <span class="muted">共 {{ totalCount }} 条</span>
    </div>

    <EmptyState v-if="!loading && !error && rows.length === 0" :description="emptyText" :height="'220px'">
      <div class="toolbar" style="margin-bottom: 0; justify-content: center">
        <el-button v-if="filtersActive" size="small" @click="resetFilters">重置筛选</el-button>
        <el-button
          v-if="!props.global"
          size="small"
          @click="go(router, 'tasks', { id: projectId })"
        >
          返回任务工作台
        </el-button>
        <el-button v-else size="small" @click="go(router, 'platform-overview')">去项目列表</el-button>
      </div>
    </EmptyState>

    <!-- ≥1200px：表格模式（P2-spec §4.1） -->
    <el-table
      v-else-if="!narrow && !error"
      :data="rows"
      size="small"
      row-key="submission_id"
      :row-class-name="rowClassName"
      @row-click="openRow"
    >
      <el-table-column label="任务 / 需求" min-width="240" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="cell-main">{{ row.task_purpose || '（无任务目标）' }}</div>
          <div v-if="submissionBadge(row)" class="cell-sub submission-badge">
            <span class="submission-badge__index">{{ submissionBadge(row) }}</span>
            <span v-if="isLatestRow(row)" class="submission-badge__latest">最新</span>
          </div>
          <div class="cell-sub">
            <IdText v-if="row.task_id" :id="row.task_id" muted />
            <el-button
              v-if="row.requirement_id"
              link
              size="small"
              class="mono"
              :title="row.requirement_title || row.requirement_id"
              @click.stop="openRequirement(row)"
            >
              {{ row.requirement_title || shortId8(row.requirement_id) }}
            </el-button>
            <span v-else class="muted">无关联需求</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column v-if="scopeAll" label="项目" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="cell-main">{{ row.project_name || '—' }}</div>
          <IdText v-if="row.project_id" :id="row.project_id" muted />
        </template>
      </el-table-column>
      <el-table-column label="提交人" min-width="150">
        <template #default="{ row }">
          <div class="cell-main">
            {{ submitterName(row) }}
            <el-tag v-if="actorTypeText(row.submitter_type)" size="small" effect="plain" class="cell-tag">
              {{ actorTypeText(row.submitter_type) }}
            </el-tag>
          </div>
          <IdText v-if="row.submitter" :id="row.submitter" muted />
        </template>
      </el-table-column>
      <el-table-column label="提交时间" width="150">
        <template #default="{ row }">{{ formatTime(row.submitted_at) }}</template>
      </el-table-column>
      <el-table-column label="等待时长" width="110">
        <template #default="{ row }">{{ formatSeconds(row.age_seconds) }}</template>
      </el-table-column>
      <el-table-column label="SLA" width="130">
        <template #default="{ row }">
          <el-tag
            v-if="row.status === 'awaiting'"
            size="small"
            effect="light"
            :type="slaType(row)"
            :title="row.sla_deadline ? `截止 ${formatTime(row.sla_deadline)}` : ''"
          >
            {{ slaText(row) }}
          </el-tag>
          <span v-if="row.status === 'awaiting'" class="cell-sub">{{ slaDetail(row) }}</span>
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" min-width="190">
        <template #default="{ row }">
          <el-tag size="small" effect="light" :type="statusType(row.status)">
            {{ statusText(row.status) }}
          </el-tag>
          <div v-if="reviewMeta(row)" class="cell-sub">{{ reviewMeta(row) }}</div>
          <div v-if="row.status === 'rejected' && row.review_reason" class="cell-sub">
            打回：{{ row.review_reason }}
          </div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="230" fixed="right">
        <template #default="{ row }">
          <el-button size="small" text type="primary" @click.stop="openRow(row)">
            {{ actionLabel(row) }}
          </el-button>
          <el-button size="small" text @click.stop="copyReviewLink(row)">复制深链</el-button>
          <el-button v-if="row.task_id" size="small" text @click.stop="openTask(row)">任务</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- <1200px：卡片模式（P2-spec §4.2） -->
    <div v-else-if="!error" class="review-cards">
      <div
        v-for="row in rows"
        :key="row.submission_id"
        class="review-card clickable"
        role="button"
        @click="openRow(row)"
      >
        <div class="review-card__head">
          <el-tag
            v-if="row.status === 'awaiting'"
            size="small"
            effect="light"
            :type="slaType(row)"
          >
            {{ slaText(row) }} {{ slaDetail(row) }}
          </el-tag>
          <el-tag size="small" effect="plain" :type="statusType(row.status)">{{ statusText(row.status) }}</el-tag>
          <span v-if="submissionBadge(row)" class="muted">
            {{ submissionBadge(row) }}<template v-if="isLatestRow(row)"> · 最新</template>
          </span>
          <span v-if="scopeAll" class="muted">{{ row.project_name || '—' }}</span>
        </div>
        <div class="review-card__title">
          <span class="mono">{{ shortId8(row.task_id) }}</span>
          {{ row.task_purpose || '（无任务目标）' }}
        </div>
        <div class="review-card__meta muted">
          <span v-if="row.requirement_id">需求 {{ row.requirement_title || shortId8(row.requirement_id) }}</span>
          <span>提交人 {{ submitterName(row) }}{{ actorTypeText(row.submitter_type) ? `(${actorTypeText(row.submitter_type)})` : '' }}</span>
          <span>{{ formatTime(row.submitted_at) }}</span>
          <span>等待 {{ formatSeconds(row.age_seconds) }}</span>
          <span v-if="reviewMeta(row)">{{ reviewMeta(row) }}</span>
        </div>
        <div class="review-card__actions">
          <el-button size="small" text type="primary" @click.stop="openRow(row)">
            {{ actionLabel(row) }}
          </el-button>
          <el-button size="small" text @click.stop="copyReviewLink(row)">复制深链</el-button>
        </div>
      </div>
    </div>

    <!-- P4 §5：全局分页边界（has_more / truncated / offset 上限） -->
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
      <span class="muted">{{ paginationText }}</span>
    </div>
  </div>
</template>

<style scoped>
.review-counts {
  display: flex;
  align-items: baseline;
  gap: 18px;
  margin-bottom: 12px;
  font-size: 13px;
}

.review-counts__item b {
  font-size: 18px;
  font-weight: 600;
  margin-left: 4px;
}

.review-counts__item b.is-danger {
  color: var(--sap-danger);
}

.cell-main {
  font-size: 13px;
  line-height: 1.4;
}

.cell-sub {
  font-size: 12px;
  color: var(--sap-muted);
  line-height: 1.5;
}

.cell-tag {
  margin-left: 4px;
}

/* P4 §5：submission_index 徽标（第 N 次 / 第 N/M 次 · 最新），不依赖颜色也能分辨。 */
.submission-badge {
  display: flex;
  align-items: center;
  gap: 6px;
}

.submission-badge__index {
  font-variant-numeric: tabular-nums;
}

.submission-badge__latest {
  padding: 0 4px;
  border: 1px solid var(--sap-border-soft);
  border-radius: 3px;
  font-size: 11px;
  line-height: 1.4;
}

:deep(.el-table__row.clickable) {
  cursor: pointer;
}

.review-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.review-card {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: 12px 14px;
}

.review-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.review-card__title {
  font-size: 13px;
  font-weight: 600;
}

.review-card__meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.review-card__actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
</style>
