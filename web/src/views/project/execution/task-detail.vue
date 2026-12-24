<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import StatusTag from '../../../components/StatusTag.vue';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import { shortId } from '../../../ids.js';
import { go, memoryTarget } from '../../../nav.js';
import { useActor } from '../../../actor.js';

const route = useRoute();
const router = useRouter();
// 路由是 /project/execution/task-detail/:taskId，参数在路径上；query 只作旧链接兜底
const taskId = route.params.taskId || route.query.taskId;

const loading = ref(false);
const task = ref(null);
const question = ref(null);
const claims = ref([]);
const submissions = ref([]);
const reviewsMap = ref({});
const attribution = ref(null);
const attributionLoading = ref(false);
const actors = ref([]);

const { actorId, loadActors, autoSelectIfSingle } = useActor();
const claimSubmitting = ref(false);
const releaseSubmitting = ref(false);

const submitVisible = ref(false);
const submitSubmitting = ref(false);
const submitForm = reactive({
  commit_refs: '',
  summary: '',
  self_test: '',
  known_gaps: '',
  submitted_by: '',
  fencing_token: '',
});
const submitRules = {
  commit_refs: [{ required: true, message: '请至少填写一个 commit 引用（repo@hash）', trigger: 'blur' }],
  summary: [{ required: true, message: '请填写提交摘要', trigger: 'blur' }],
  submitted_by: [{ required: true, message: '请填写提交人', trigger: 'blur' }],
};

const reviewVisible = ref(false);
const reviewSubmitting = ref(false);
const reviewForm = reactive({
  submission_id: '',
  reviewer_id: '',
  conclusion: '',
  reason: '',
  criteria: [{ criterion: '', result: '', evidence: '' }],
});

const assignVisible = ref(false);
const assignSubmitting = ref(false);
const assignForm = reactive({ assignee_id: '', assigned_by: '' });

const simpleVisible = ref(false);
const simpleSubmitting = ref(false);
const simpleForm = reactive({
  purpose: '',
  scope: '',
  non_scope: '',
  done_when: '',
  simple_change: '',
  is_simple: true,
  assignee_id: '',
});

const activeClaim = computed(() => claims.value.find((claim) => claim.status === 'active') || null);

/** 租约倒计时：每秒刷新，组件卸载时清理。 */
const nowMs = ref(Date.now());
let ticker = null;

const activeClaimLease = computed(() => {
  const claim = activeClaim.value;
  if (!claim?.lease_expires_at) return null;
  const remainMs = Date.parse(claim.lease_expires_at) - nowMs.value;
  return {
    remainMs,
    expired: remainMs <= 0,
    text: remainMs <= 0
      ? '租约已过期'
      : `租约剩 ${Math.floor(remainMs / 60000)} 分 ${Math.floor((remainMs % 60000) / 1000)} 秒`,
  };
});

const contextBundle = ref(null);
const contextError = ref('');
const contextLoading = ref(false);

async function loadContext() {
  contextLoading.value = true;
  contextError.value = '';
  try {
    contextBundle.value = await api.getTaskContext(taskId);
  } catch (err) {
    contextBundle.value = null;
    contextError.value = errorMessage(err, '上下文暂不可用');
  } finally {
    contextLoading.value = false;
  }
}

const stepIndex = computed(() => {
  const status = task.value?.status;
  if (status === 'draft') return 0;
  if (status === 'open') return 1;
  if (status === 'claimed') return 2;
  if (status === 'submitted') return 3;
  if (status === 'rework') return 3;
  if (status === 'accepted') return 4;
  if (status === 'closed') return 5;
  return 0;
});

const canClaim = computed(() => ['open', 'rework'].includes(task.value?.status));
const canRelease = computed(() => Boolean(activeClaim.value));
const canSubmit = computed(() => task.value?.status === 'claimed' && Boolean(activeClaim.value));
const canReview = computed(() => submissions.value.length > 0);

const claimHint = computed(() => {
  if (!actorId.value) return '请先选择主体';
  if (!canClaim.value) return `当前状态 ${task.value?.status} 不可认领`;
  return '';
});

const deliveryChain = computed(() => {
  const events = [];
  for (const claim of claims.value) {
    events.push({
      key: claim.claim_id,
      time: claim.claimed_at,
      title: `认领：${claim.worker_id}`,
      detail: claim.released_at ? `释放于 ${formatTime(claim.released_at)}` : '当前持有任务',
      tag: { group: 'claim', value: claim.status },
    });
  }
  for (const submission of submissions.value) {
    events.push({
      key: submission.submission_id,
      time: submission.submitted_at,
      title: `提交：${submission.summary || submission.submission_id}`,
      detail: `提交人 ${submission.submitted_by}`,
      tag: { group: 'task', value: 'submitted' },
    });
    for (const review of reviewsMap.value[submission.submission_id] || []) {
      events.push({
        key: review.review_id,
        time: review.reviewed_at,
        title: `评审：${review.conclusion}（${review.reviewer_id}）`,
        detail: review.reason || (review.criterion_results || []).map((item) => `${item.criterion}=${item.result}`).join('；'),
        tag: { group: 'review', value: review.conclusion },
      });
    }
  }
  return events.sort((a, b) => (a.time < b.time ? 1 : -1));
});

/** 标记关联的待决问题已解决：结论写回问题，供后续探索复用。 */
async function resolveQuestion() {
  try {
    const { value } = await ElMessageBox.prompt('结论', '标记待决问题已解决', {
      inputPlaceholder: '一句话结论',
      inputValue: task.value?.purpose ?? '',
    });
    if (!value || !String(value).trim()) return;
    await api.answerQuestion(task.value.related_question_id, {
      answer: String(value).trim(),
      answered_by: actorId.value || '面板',
    });
    ElMessage.success('待决问题已解决');
    await load();
  } catch (err) {
    if (err === 'cancel' || err === 'close') return;
    ElMessage.error(errorMessage(err, '标记失败'));
  }
}

async function load() {  loading.value = true;  try {
    const [taskRow, claimRows, submissionRows] = await Promise.all([
      api.getTask(taskId),
      api.listClaims(taskId),
      api.listSubmissions(taskId),
    ]);
    task.value = taskRow;
    claims.value = claimRows;
    submissions.value = submissionRows;
    attributionLoading.value = true;
    try {
      attribution.value = await api.getTaskAttribution(taskId);
    } catch {
      attribution.value = null;
    } finally {
      attributionLoading.value = false;
    }
    try {
      actors.value = (await api.listActors({ status: 'active' })) || [];
    } catch {
      actors.value = [];
    }
    // 关联的待决问题：探索任务的合法锚点。
    if (taskRow.related_question_id) {
      try {
        const rows = await api.listQuestions({ project_id: taskRow.project_id, status: 'open' });
        question.value = rows.find((row) => row.question_id === taskRow.related_question_id) ?? null;
      } catch {
        question.value = null;
      }
    } else {
      question.value = null;
    }
    const reviews = await Promise.all(
      submissionRows.map((submission) => api.listReviews(submission.submission_id).catch(() => [])),
    );
    const map = {};
    submissionRows.forEach((submission, index) => {
      map[submission.submission_id] = reviews[index];
    });
    reviewsMap.value = map;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载任务详情失败'));
  } finally {
    loading.value = false;
  }
}

async function verifyCommits(submission) {
  try {
    const result = await api.verifySubmissionCommits(submission.submission_id);
    if (result.verified.length) {
      ElMessage.success(`已核对 ${result.verified.length} 条提交引用`);
    } else {
      ElMessage.warning('未找到对应的 git 提交事实，请先同步仓库');
    }
    submissions.value = await api.listSubmissions(taskId);
  } catch (err) {
    ElMessage.error(errorMessage(err, '核对提交失败'));
  }
}

async function claim() {
  if (!actorId.value) {
    ElMessage.warning('请先选择主体');
    return;
  }
  claimSubmitting.value = true;
  try {
    const result = await api.claimTask(taskId, { actor_id: actorId.value });
    ElMessage.success(`已认领：${result.claim.claim_id}`);
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '认领失败'));
  } finally {
    claimSubmitting.value = false;
  }
}

async function release() {
  if (!actorId.value) {
    ElMessage.warning('请先选择主体');
    return;
  }
  releaseSubmitting.value = true;
  try {
    const result = await api.releaseTask(taskId, { actor_id: actorId.value });
    ElMessage.success(`已释放，任务回到可认领：${result.claim.claim_id}`);
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '释放失败'));
  } finally {
    releaseSubmitting.value = false;
  }
}

function assigneeName(id) {
  if (!id) return '';
  return actors.value.find((actor) => actor.actor_id === id)?.display_name || id;
}

function openAssign() {
  if (!actorId.value.trim()) {
    ElMessage.warning('请先选择当前主体');
    return;
  }
  assignForm.assignee_id = task.value?.assignee_id || attribution.value?.suggested?.actor_id || '';
  assignForm.assigned_by = actorId.value.trim();
  assignVisible.value = true;
}

function applySuggestedAssignee() {
  if (attribution.value?.suggested?.actor_id) {
    assignForm.assignee_id = attribution.value.suggested.actor_id;
  }
}

async function submitAssign() {
  if (!assignForm.assignee_id) {
    ElMessage.warning('请选择负责人');
    return;
  }
  assignSubmitting.value = true;
  try {
    await api.assignTask(taskId, {
      assignee_id: assignForm.assignee_id,
      assigned_by: actorId.value.trim() || assignForm.assigned_by,
      source: 'manual',
    });
    ElMessage.success('已指派负责人');
    assignVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '指派失败'));
  } finally {
    assignSubmitting.value = false;
  }
}

function openSimpleEdit() {
  if (!actorId.value.trim()) {
    ElMessage.warning('请先选择当前主体');
    return;
  }
  simpleForm.purpose = task.value?.purpose || '';
  simpleForm.scope = task.value?.scope || '';
  simpleForm.non_scope = task.value?.non_scope || '';
  simpleForm.done_when = (task.value?.done_when || []).map((item) => item.text).join('\n');
  simpleForm.simple_change = task.value?.simple_change || '';
  simpleForm.is_simple = Boolean(task.value?.is_simple);
  simpleForm.assignee_id = task.value?.assignee_id || '';
  simpleVisible.value = true;
}

async function submitSimpleEdit() {
  if (!simpleForm.purpose.trim()) {
    ElMessage.warning('请填写任务目标');
    return;
  }
  simpleSubmitting.value = true;
  try {
    await api.updateTaskSimple(taskId, {
      actor_id: actorId.value.trim(),
      purpose: simpleForm.purpose.trim(),
      scope: simpleForm.scope.trim() || null,
      non_scope: simpleForm.non_scope.trim() || null,
      done_when: simpleForm.done_when.split('\n').map((line) => line.trim()).filter(Boolean),
      simple_change: simpleForm.simple_change.trim() || null,
      is_simple: simpleForm.is_simple,
      assignee_id: simpleForm.assignee_id || null,
    });
    ElMessage.success('已保存简单修改');
    simpleVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    simpleSubmitting.value = false;
  }
}

function openSubmit() {
  Object.assign(submitForm, {
    commit_refs: '',
    summary: '',
    self_test: '',
    known_gaps: '',
    submitted_by: activeClaim.value?.worker_id || actorId.value,
    fencing_token: activeClaim.value?.fencing_token ?? '',
  });
  submitVisible.value = true;
}

async function submitDelivery() {
  const refs = submitForm.commit_refs
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const at = line.indexOf('@');
      if (at <= 0 || at === line.length - 1) {
        throw new Error(`commit 第 ${index + 1} 行格式应为 repo@hash：${line}`);
      }
      return { repo: line.slice(0, at), hash: line.slice(at + 1) };
    });
  if (refs.length === 0) {
    ElMessage.error('请至少填写一个 commit 引用（repo@hash）');
    return;
  }
  submitSubmitting.value = true;
  try {
    const created = await api.createSubmission(taskId, {
      commit_refs: refs,
      summary: submitForm.summary,
      self_test: submitForm.self_test || undefined,
      known_gaps: submitForm.known_gaps.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
      submitted_by: submitForm.submitted_by,
      claim_id: activeClaim.value?.claim_id,
      fencing_token: submitForm.fencing_token === '' ? undefined : Number(submitForm.fencing_token),
    });
    ElMessage.success(`提交已登记：${created.submission_id}，任务进入待评审`);
    submitVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '登记提交失败'));
  } finally {
    submitSubmitting.value = false;
  }
}

function doneWhenItems() {
  return (task.value?.done_when || []).map((item) => {
    const text = typeof item === 'string' ? item : item.text;
    const check = typeof item === 'string' ? { kind: 'manual' } : (item.check || { kind: 'manual' });
    return { text, check };
  });
}

/** 最近一次提交，用于展示改动文件与边界判定。 */
const latestSubmission = computed(() => {
  const list = submissions.value || [];
  if (!list.length) return null;
  return list.reduce((latest, one) => (
    String(one.submitted_at || '') >= String(latest.submitted_at || '') ? one : latest
  ), list[0]);
});

const latestBoundary = computed(() => latestSubmission.value?.boundary || null);

/** 有提交才能进评审工作台；按钮跳最新一次提交的评审页。 */
const canOpenReview = computed(() => Boolean(latestSubmission.value?.submission_id));

/** 每条完成条件的最近一次评审结果，供列表徽标使用。 */
const lastResultByCriterion = computed(() => {
  const map = new Map();
  for (const submission of submissions.value) {
    for (const review of reviewsMap.value[submission.submission_id] || []) {
      for (const item of review.criterion_results || []) {
        map.set(item.criterion, item.result);
      }
    }
  }
  return map;
});

function resultText(raw) {
  if (!raw) return '未覆盖';
  return ['pass', 'ok', 'passed', '通过'].includes(String(raw).toLowerCase()) ? '通过' : '未通过';
}

/** 进入评审工作台：默认跳最新一次提交，也可指定某条提交。 */
function openReviewWorkspace(submission) {
  const target = submission || latestSubmission.value;
  if (!target?.submission_id) {
    ElMessage.warning('还没有可评审的提交');
    return;
  }
  go(router, 'review', {
    id: task.value?.project_id || route.query.project_id,
    submissionId: target.submission_id,
  });
}

function openReview() {
  const last = submissions.value[submissions.value.length - 1];
  Object.assign(reviewForm, {
    submission_id: last?.submission_id || '',
      reviewer_id: actorId.value || '',
    conclusion: '',
    reason: '',
    criteria: doneWhenItems().map((item) => ({
      criterion: item.text,
      result: '',
      evidence: '',
      ran: item.check.kind === 'command' ? item.check.run : '',
    })),
  });
  reviewVisible.value = true;
}

async function submitReview() {
  const criteria = reviewForm.criteria
    .map((item) => ({
      criterion: item.criterion.trim(),
      result: item.result.trim(),
      evidence: item.evidence.trim(),
      ran: item.ran?.trim() || undefined,
    }))
    .filter((item) => item.criterion && item.result);
  if (reviewForm.conclusion === 'confirm') {
    const uncovered = doneWhenItems()
      .map((item) => item.text)
      .filter((text) => !criteria.some((one) => one.criterion === text));
    if (uncovered.length > 0) {
      ElMessage.error(`还有 ${uncovered.length} 条完成条件未填写结果：${uncovered.join('；')}`);
      return;
    }
    const failed = criteria.filter((one) => !['pass', 'ok', 'passed', '通过'].includes(one.result.toLowerCase()));
    if (failed.length > 0) {
      ElMessage.error(`有 ${failed.length} 条完成条件未通过，不能确认：${failed.map((one) => one.criterion).join('；')}`);
      return;
    }
  }
  if (reviewForm.conclusion === 'reject' && !reviewForm.reason.trim()) {
    ElMessage.error('结论为 reject 时必须填写理由');
    return;
  }
  reviewSubmitting.value = true;
  try {
    const created = await api.createReview(reviewForm.submission_id, {
      reviewer_id: reviewForm.reviewer_id,
      conclusion: reviewForm.conclusion,
      criterion_results: criteria,
      reason: reviewForm.reason || undefined,
    });
    ElMessage.success(`评审已记录：${created.review_id}`);
    reviewVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '记录评审失败'));
  } finally {
    reviewSubmitting.value = false;
  }
}

// ── 记忆深链（docs/p2/P2-spec.md §3 US-MD-G3/G4/G5、§6.7 F41–F48）────────────
// ?focus=purpose|claims|submissions|review|done_when：滚动到对应区块并高亮。
// 只滚动 + 高亮：不改 URL、不写 history；非法值忽略并 console.warn（F42）。
// 高亮统一 3000ms，之后由 transition 淡出 300ms，类名统一 is-deep-link-target。
const HIGHLIGHT_MS = 3000;
const MEMORY_RETURN_KEY = 'sap.memoryReturn';
const FOCUS_LABELS = {
  purpose: '任务说明区块',
  claims: '认领历史区块',
  submissions: '提交与评审区块',
  review: '提交与评审区块',
  done_when: '完成条件区块',
};
const flashFocus = ref('');
const focusNotice = ref('');
const focusActive = ref(false);
const pageRoot = ref(null);
let focusTimer = null;

/** 区块锚点用 data-focus 标记（可空格分隔多个 key），避免为每个区块单独维护 ref。 */
function focusEl(key) {
  return pageRoot.value?.querySelector(`[data-focus~="${key}"]`) ?? null;
}

function clearFocus() {
  if (focusTimer) {
    clearTimeout(focusTimer);
    focusTimer = null;
  }
  flashFocus.value = '';
}

function applyFocus() {
  clearFocus();
  focusActive.value = false;
  focusNotice.value = '';
  const raw = String(route.query.focus ?? '').trim();
  if (!raw) return;
  const focus = raw.toLowerCase(); // F43：大小写归一
  if (!FOCUS_LABELS[focus]) {
    // F42：非法值忽略 + 控制台 warn，不报错、不改页面
    console.warn(`[memory-deep-link] 忽略非法 focus=${raw}，可用值：${Object.keys(FOCUS_LABELS).join('|')}`);
    return;
  }
  focusActive.value = true;
  flashFocus.value = focus;
  focusNotice.value = `已定位到${FOCUS_LABELS[focus]}`;
  nextTick(() => {
    const el = focusEl(focus);
    if (!el) {
      focusNotice.value = `未找到${FOCUS_LABELS[focus]}，无法定位`;
      return;
    }
    el.scrollIntoView({ block: 'center' }); // 已在视口内也执行高亮（AC-MD-G4-5）
  });
  // focus=review 且任务还没有提交：提示“还没有提交”（AC-MD-G3-3）
  if (focus === 'review' && !submissions.value.length) {
    focusNotice.value = '已定位到提交与评审区块：还没有提交';
  }
  // 3000ms 后移除类名，由 transition 完成 300ms 淡出；不改 URL（AC-MD-G4-2）。
  focusTimer = setTimeout(() => {
    flashFocus.value = '';
    focusTimer = null;
  }, HIGHLIGHT_MS);
}

/** [清除定位]：只清高亮与提示，不动 URL（AC-MD-G4-2）。 */
function clearFocusState() {
  clearFocus();
  focusActive.value = false;
  focusNotice.value = '';
}

/** [再次定位]：query 完全相同、路由 watch 不触发时的可见兜底（F45）。 */
function relocalize() {
  applyFocus();
}

// ── 返回记忆健康（AC-MD-G5-2 / G5-4）───────────────────────────────────────
function readMemoryReturn() {
  try {
    return sessionStorage.getItem(MEMORY_RETURN_KEY) || '';
  } catch {
    return '';
  }
}

/** 来源是记忆页时才显示：sessionStorage 标记 / ?from=memory / 浏览器历史。 */
const showMemoryReturn = computed(() => (
  String(route.query.from ?? '') === 'memory'
  || Boolean(readMemoryReturn())
  || String(window.history.state?.back ?? '').includes('/memory')
));

function backToMemory() {
  const from = readMemoryReturn();
  try {
    sessionStorage.removeItem(MEMORY_RETURN_KEY); // 返回后清除（AC-MD-G5-4）
  } catch {
    /* 隐私模式下 sessionStorage 不可用，忽略 */
  }
  const target = memoryTarget(from || route.query.project_id);
  // memoryTarget 已经返回完整 location（含 ?project_id=），直接推，别只取 params。
  router.push(target);
}

onMounted(async () => {
  if (!taskId) {
    go(router, 'platform-overview');
    return;
  }
  await load();
  applyFocus();
  loadContext();
  loadActors().then(autoSelectIfSingle);
  ticker = setInterval(() => { nowMs.value = Date.now(); }, 1000);
});

// 浏览器前进/后退切换 query 时重新定位；query 被清空时移除高亮（AC-MD-G4-4）。
watch(
  () => String(route.query.focus ?? ''),
  () => {
    if (loading.value) return; // 首次加载未完成，onMounted 里会应用
    applyFocus();
  },
);

// KeepAlive 复用路由时 query 可能完全相同，watch 不触发：nextTick 后重放定位（F45）。
onActivated(() => {
  nextTick(applyFocus);
});

onBeforeUnmount(() => {
  clearFocus();
  if (ticker) {
    clearInterval(ticker);
    ticker = null;
  }
});
</script>

<template>
  <div ref="pageRoot" class="page" v-loading="loading">
    <div v-if="showMemoryReturn" class="deep-link-return">
      <el-button size="small" text type="primary" @click="backToMemory">← 返回记忆健康</el-button>
    </div>

    <div class="page-header">
      <div>
        <h2 class="page-title">任务详情</h2>
        <div class="page-subtitle mono">{{ taskId }}</div>
      </div>
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <div v-if="focusActive" class="deep-link-bar" role="status">
      <span class="deep-link-bar__text">{{ focusNotice }}</span>
      <span class="deep-link-bar__ops">
        <el-button v-if="flashFocus" size="small" @click="relocalize">再次定位</el-button>
        <el-button size="small" text @click="clearFocusState">清除定位</el-button>
      </span>
    </div>

    <EmptyState v-if="!loading && !task" description="任务不存在或加载失败" :height="'200px'">
      <el-button @click="go(router, 'platform-overview')">返回项目列表</el-button>
    </EmptyState>

    <template v-else-if="task">
      <el-steps :active="stepIndex" align-center class="step-note" finish-status="success">
        <el-step title="草稿" description="未开放" />
        <el-step title="可认领" description="等待认领" />
        <el-step title="已认领" description="执行中" />
        <el-step title="待评审" description="提交后" />
        <el-step title="已通过" description="任务完成" />
        <el-step title="已关闭" description="流程结束" />
      </el-steps>

      <el-row :gutter="16" style="margin-top: 8px">
        <el-col :xs="24" :lg="14">
          <div
            class="panel"
            :class="{ 'is-deep-link-target': flashFocus === 'purpose' }"
            data-focus="purpose"
          >
            <div class="panel__head">
              <span class="panel__title">任务说明</span>
              <StatusTag group="task" :value="task.status" size="small" />
            </div>
            <div class="desc-grid">
              <span class="desc-label">目标</span>
              <span>{{ task.purpose }}</span>
              <span class="desc-label">范围</span>
              <span>{{ task.scope || '—' }}</span>
              <span class="desc-label">非目标</span>
              <span>{{ task.non_scope || '—' }}</span>
              <span class="desc-label">服务主干</span>
              <span v-if="(task.serves_item_ids || []).length">
                <el-tag v-for="id in task.serves_item_ids" :key="id" size="small" class="mono">
                  {{ id }}
                </el-tag>
              </span>
              <span v-else>探索任务（无主干关联）</span>
              <span class="desc-label">负责人</span>
              <span>
                <span v-if="task.assignee_id">
                  {{ task.assignee_name || assigneeName(task.assignee_id) }}
                  <span class="mono muted">（{{ shortId(task.assignee_id) }}）</span>
                </span>
                <span v-else class="muted">未指派</span>
                <el-tag v-if="task.is_simple" size="small" type="info" effect="plain" style="margin-left: 6px">简单任务</el-tag>
                <el-tag v-if="task.reassignment_count > 0" size="small" type="warning" effect="plain" style="margin-left: 6px">
                  改派 {{ task.reassignment_count }} 次
                </el-tag>
                <el-button size="small" text type="primary" @click="openAssign">指派</el-button>
                <el-button
                  v-if="task.is_simple || task.created_by === actorId"
                  size="small"
                  text
                  type="primary"
                  @click="openSimpleEdit"
                >
                  快速修改
                </el-button>
              </span>
              <span class="desc-label">待决问题</span>
              <span v-if="task.related_question_id">
                <span class="mono">{{ shortId(task.related_question_id) }}</span>
                <span v-if="question">　{{ question.text }}</span>
                <el-tag v-if="question" size="small" :type="question.status === 'open' ? 'warning' : 'success'" style="margin-left: 6px">
                  {{ question.status === 'open' ? '待解决' : '已解决' }}
                </el-tag>
                <el-button
                  v-if="question && question.status === 'open'"
                  size="small"
                  text
                  type="primary"
                  @click="resolveQuestion"
                >
                  标记已解决
                </el-button>
              </span>
              <span v-else>—</span>
            </div>
            <div
              class="done-block done-when-block"
              :class="{ 'is-deep-link-target': flashFocus === 'done_when' }"
              data-focus="done_when"
            >
              <div class="done-block__title">完成条件（评审逐条对照）</div>
              <ul class="done-list">
                <li v-for="(done, i) in doneWhenItems()" :key="i">
                  <span>{{ done.text }}</span>
                  <span class="muted">
                    {{ done.check.kind === 'command' ? `命令 ${done.check.run}` : '手动' }}
                  </span>
                  <el-tag
                    size="small"
                    :type="resultText(lastResultByCriterion.get(done.text)) === '通过'
                      ? 'success'
                      : resultText(lastResultByCriterion.get(done.text)) === '未通过' ? 'danger' : 'info'"
                  >
                    {{ resultText(lastResultByCriterion.get(done.text)) }}
                  </el-tag>
                </li>
              </ul>
            </div>
            <div class="done-block">
              <div class="done-block__title">边界</div>
              <div class="desc-grid">
                <span class="desc-label">允许改动</span>
                <span v-if="(task.allowed_paths || []).length">
                  <span v-for="path in task.allowed_paths" :key="path" class="mono" style="margin-right: 8px">{{ path }}</span>
                </span>
                <span v-else>未声明</span>
                <span class="desc-label">最近提交</span>
                <span v-if="latestSubmission">
                  改动 {{ (latestSubmission.changed_files || []).length }} 个文件
                  <span class="muted">
                    {{ { fact: '来自提交事实', self: '自报', mixed: '事实 + 自报', none: '无记录' }[latestSubmission.changed_files_source] || '' }}
                  </span>
                </span>
                <span v-else>—</span>
              </div>
              <div v-if="latestBoundary && latestBoundary.status === 'outside'" class="boundary-outside">
                <el-tag type="danger" size="small">越界 {{ latestBoundary.outside.length }} 个文件</el-tag>
                <div v-for="file in latestBoundary.outside.slice(0, 5)" :key="file" class="mono muted">{{ file }}</div>
                <div v-if="latestBoundary.outside.length > 5" class="muted">
                  等 {{ latestBoundary.outside.length }} 个
                </div>
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">交付链</span>
              <span class="panel__count">{{ deliveryChain.length }}</span>
            </div>
            <EmptyState v-if="deliveryChain.length === 0" description="还没有认领或提交" :height="'80px'" />
            <el-timeline v-else>
              <el-timeline-item
                v-for="event in deliveryChain"
                :key="event.key"
                :timestamp="formatTime(event.time)"
                placement="top"
              >
                <div class="event-head">
                  <StatusTag :group="event.tag.group" :value="event.tag.value" size="small" />
                  <strong>{{ event.title }}</strong>
                </div>
                <div class="muted">{{ event.detail }}</div>
              </el-timeline-item>
            </el-timeline>
          </div>

          <div
            v-if="submissions.length === 0"
            class="panel"
            :class="{ 'is-deep-link-target': flashFocus === 'submissions' || flashFocus === 'review' }"
            data-focus="submissions review"
          >
            <div class="panel__head">
              <span class="panel__title">提交与评审</span>
            </div>
            <div class="muted">还没有提交</div>
          </div>

          <div
            v-for="(submission, index) in submissions"
            :key="submission.submission_id"
            class="panel"
            :class="{
              'is-deep-link-target': index === 0 && (flashFocus === 'submissions' || flashFocus === 'review'),
            }"
            data-focus="submissions review"
          >
            <div class="panel__head">
              <span class="panel__title">提交版本</span>
              <span class="panel__head-actions">
                <el-button size="small" text type="primary" @click="openReviewWorkspace(submission)">
                  评审工作台
                </el-button>
                <IdText :id="submission.submission_id" muted />
              </span>
            </div>
            <div class="desc-grid">
              <span class="desc-label">摘要</span>
              <span>{{ submission.summary }}</span>
              <span class="desc-label">提交人</span>
              <span>{{ submission.submitted_by }}</span>
              <span class="desc-label">自测</span>
              <span>{{ submission.self_test || '—' }}</span>
              <span class="desc-label">已知缺口</span>
              <span v-if="(submission.known_gaps || []).length">{{ submission.known_gaps.join('；') }}</span>
              <span v-else>—</span>
              <span class="desc-label">commit</span>
              <span>
                <el-tag
                  v-for="(ref, i) in submission.commit_refs || []"
                  :key="i"
                  size="small"
                  class="mono"
                  style="margin-right: 6px"
                >
                  {{ ref.repo ? `${ref.repo}@` : '' }}{{ shortId(typeof ref === 'string' ? ref : (ref.hash || ref.sha || '')) }}
                  <el-tag
                    v-if="ref.verified === true"
                    size="small"
                    type="success"
                    effect="plain"
                    style="margin-left: 4px"
                  >已核对</el-tag>
                  <el-tag
                    v-else-if="ref.verified === false"
                    size="small"
                    type="danger"
                    effect="plain"
                    style="margin-left: 4px"
                  >未找到</el-tag>
                  <el-tag
                    v-else
                    size="small"
                    type="info"
                    effect="plain"
                    style="margin-left: 4px"
                  >未核对</el-tag>
                </el-tag>
                <el-button size="small" text @click="verifyCommits(submission)">核对提交</el-button>
              </span>
            </div>

            <div v-if="(reviewsMap[submission.submission_id] || []).length" class="review-block">
              <div class="done-block__title">评审结果</div>
              <div
                v-for="review in reviewsMap[submission.submission_id]"
                :key="review.review_id"
                class="queue-item"
              >
                <div class="queue-item__meta">
                  <StatusTag group="review" :value="review.conclusion" size="small" />
                  <span class="muted">{{ review.reviewer_id }}</span>
                  <span v-if="review.self_review" class="muted">自审</span>
                </div>
                <ul class="done-list">
                  <li v-for="(item, i) in review.criterion_results || []" :key="i">
                    {{ item.criterion }} → {{ item.result }}
                    <span v-if="item.evidence" class="muted">（{{ item.evidence }}）</span>
                  </li>
                </ul>
                <div v-if="review.reason" class="muted">理由：{{ review.reason }}</div>
              </div>
            </div>
          </div>
        </el-col>

        <el-col :xs="24" :lg="10">
          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">负责人建议</span>
              <span v-if="attributionLoading" class="muted">读取中…</span>
              <el-button v-else size="small" text @click="load">刷新</el-button>
            </div>
            <div v-if="attribution?.suggested" class="assign-suggest">
              <div>
                <strong>{{ attribution.suggested.display_name }}</strong>
                <el-tag size="small" effect="plain" style="margin-left: 6px">{{ attribution.suggested.type || '—' }}</el-tag>
              </div>
              <div class="muted">{{ attribution.suggested.reasons.join(' / ') }}</div>
              <div class="muted">历史贡献分：{{ attribution.suggested.score }}</div>
              <el-button size="small" type="primary" plain @click="openAssign">按建议指派</el-button>
            </div>
            <div v-else-if="attribution && attribution.candidates.length > 0" class="assign-suggest">
              <div v-for="candidate in attribution.candidates.slice(0, 3)" :key="candidate.actor_id" class="muted">
                {{ candidate.display_name }} · {{ candidate.reasons.join(' / ') }} · {{ candidate.score }} 分
              </div>
              <el-button size="small" plain @click="openAssign">手动指派</el-button>
            </div>
            <div v-else class="muted">暂无历史贡献，可手动指派</div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">操作区</span>
              <span v-if="activeClaim" class="muted">
                当前认领：{{ activeClaim.actor_id || activeClaim.worker_id }}
              </span>
            </div>

            <div v-if="activeClaim" class="claim-brief">
              <el-tag size="small" effect="plain">
                {{ activeClaim.role === 'collaborator' ? '协作者' : '负责人' }}
              </el-tag>
              <el-tag size="small" effect="plain" type="info" class="mono">
                fencing {{ activeClaim.fencing_token ?? '—' }}
              </el-tag>
              <el-tag
                v-if="activeClaimLease"
                size="small"
                :type="activeClaimLease.expired ? 'danger' : (activeClaimLease.remainMs < 300000 ? 'danger' : 'success')"
                effect="plain"
              >
                {{ activeClaimLease.text }}
              </el-tag>
            </div>
            <div class="suggestion-actions">
              <el-tooltip :disabled="!claimHint" :content="claimHint" placement="top">
                <span>
                  <el-button type="primary" :disabled="!canClaim || !actorId" :loading="claimSubmitting" @click="claim">
                    认领
                  </el-button>
                </span>
              </el-tooltip>
              <el-tooltip :disabled="canRelease" content="没有生效中的认领" placement="top">
                <span>
                  <el-button :disabled="!canRelease" :loading="releaseSubmitting" @click="release">
                    释放
                  </el-button>
                </span>
              </el-tooltip>
              <el-tooltip
                :disabled="canSubmit"
                :content="canSubmit ? '' : '任务需处于已认领且存在生效认领才能提交'"
                placement="top"
              >
                <span>
                  <el-button type="primary" plain :disabled="!canSubmit" @click="openSubmit">
                    提交成果
                  </el-button>
                </span>
              </el-tooltip>
              <el-tooltip :disabled="canReview" content="还没有可评审的提交" placement="top">
                <span>
                  <el-button :disabled="!canReview" @click="openReview">评审</el-button>
                </span>
              </el-tooltip>
              <el-tooltip
                :disabled="canOpenReview"
                :content="canOpenReview ? '' : '还没有可评审的提交'"
                placement="top"
              >
                <span>
                  <el-button
                    type="primary"
                    plain
                    :disabled="!canOpenReview"
                    @click="openReviewWorkspace()"
                  >
                    进入评审工作台
                  </el-button>
                </span>
              </el-tooltip>
            </div>
          </div>

          <div class="panel">
            <el-collapse>
              <el-collapse-item title="上下文摘要" name="context">
                <div v-if="contextLoading" class="muted">正在读取上下文…</div>
                <el-alert
                  v-else-if="contextError"
                  type="info"
                  show-icon
                  :closable="false"
                  :title="contextError"
                />
                <div v-else-if="contextBundle" class="context-block">
                  <div class="muted">
                    生成时间：{{ formatTime(contextBundle.generated_at) }}
                    <span v-if="contextBundle.staleness">　状态：{{ contextBundle.staleness }}</span>
                  </div>
                  <div class="digest-grid">
                    <template v-for="(value, key) in contextBundle.digests || {}" :key="key">
                      <span class="desc-label">{{ key }}</span>
                      <span class="mono muted">{{ value || '—' }}</span>
                    </template>
                  </div>
                  <div class="muted" style="margin-top: 6px">
                    认领与提交时引用这些摘要，可以说明当时基于哪一版约定与契约。
                  </div>
                </div>
                <div v-else class="muted">暂无上下文</div>
              </el-collapse-item>
            </el-collapse>
          </div>

          <div
            class="panel"
            :class="{ 'is-deep-link-target': flashFocus === 'claims' }"
            data-focus="claims"
          >
            <div class="panel__head">
              <span class="panel__title">认领历史</span>
            </div>
            <EmptyState v-if="claims.length === 0" description="还没有认领记录" :height="'60px'" />
            <div v-for="claim in claims" :key="claim.claim_id" class="queue-item">
              <div class="queue-item__meta">
                <StatusTag group="claim" :value="claim.status" size="small" />
                <span>{{ claim.worker_id }}</span>
                <span class="muted">{{ formatTime(claim.claimed_at) }}</span>
              </div>
            </div>
          </div>
        </el-col>
      </el-row>
    </template>

    <el-dialog v-model="submitVisible" title="提交成果" width="600px">
      <el-form :model="submitForm" :rules="submitRules" label-width="96px">
        <el-form-item label="commit 引用" prop="commit_refs">
          <el-input
            v-model="submitForm.commit_refs"
            type="textarea"
            :rows="3"
            placeholder="每行 repo@hash，例如 sap-center@a1b2c3d"
          />
        </el-form-item>
        <el-form-item label="摘要" prop="summary">
          <el-input v-model="submitForm.summary" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="自测">
          <el-input v-model="submitForm.self_test" type="textarea" :rows="2" placeholder="命令与结果" />
        </el-form-item>
        <el-form-item label="已知缺口">
          <el-input v-model="submitForm.known_gaps" type="textarea" :rows="2" placeholder="每行一条" />
        </el-form-item>
        <el-form-item label="提交人" prop="submitted_by">
          <el-input v-model="submitForm.submitted_by" />
        </el-form-item>
        <el-form-item label="fencing token">
          <el-input v-model="submitForm.fencing_token" placeholder="默认带入当前认领令牌" />
          <div class="muted" style="margin-top: 4px">令牌小于当前最大值会被拒绝：租约过期后不能用旧权利提交。</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="submitVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitSubmitting" @click="submitDelivery">登记提交</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reviewVisible" title="评审提交" width="640px">
      <el-form label-width="96px">
        <el-form-item label="评审提交">
          <el-select v-model="reviewForm.submission_id" style="width: 100%">
            <el-option
              v-for="submission in submissions"
              :key="submission.submission_id"
              :label="`${shortId(submission.submission_id)}｜${submission.summary}`"
              :value="submission.submission_id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="评审人">
          <el-input v-model="reviewForm.reviewer_id" />
        </el-form-item>
        <el-form-item label="结论">
          <el-select v-model="reviewForm.conclusion">
            <el-option value="confirm" label="confirm（通过）" />
            <el-option value="reject" label="reject（打回，需理由）" />
            <el-option value="needs_info" label="needs_info（待补充）" />
          </el-select>
        </el-form-item>
        <el-form-item label="完成条件结果">
          <div
            v-for="(item, index) in reviewForm.criteria"
            :key="index"
            class="review-row"
            :class="{ 'review-row--missing': !item.result }"
          >
            <span class="review-row__text">{{ item.criterion }}</span>
            <el-select v-model="item.result" placeholder="结果" style="width: 110px">
              <el-option value="pass" label="通过" />
              <el-option value="fail" label="未通过" />
            </el-select>
            <el-input v-model="item.evidence" placeholder="证据" style="width: 150px" />
            <el-input v-model="item.ran" placeholder="实际执行命令" style="width: 180px" />
            <el-button text type="danger" @click="reviewForm.criteria.splice(index, 1)">删除</el-button>
          </div>
          <el-button size="small" text @click="reviewForm.criteria.push({ criterion: '', result: '', evidence: '', ran: '' })">
            + 增加条件
          </el-button>
        </el-form-item>
        <el-form-item label="理由">
          <el-input v-model="reviewForm.reason" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="reviewSubmitting" @click="submitReview">记录评审</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="assignVisible" title="指派负责人" width="520px">
      <el-form label-width="96px">
        <el-form-item label="负责人">
          <el-select v-model="assignForm.assignee_id" filterable placeholder="选择负责人" style="width: 100%">
            <el-option v-for="actor in actors" :key="actor.actor_id" :label="actor.display_name" :value="actor.actor_id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="attribution?.suggested" label="建议">
          <div class="muted">
            {{ attribution.suggested.display_name }} · {{ attribution.suggested.reasons.join(' / ') }} · {{ attribution.suggested.score }} 分
          </div>
          <el-button size="small" text type="primary" @click="applySuggestedAssignee">采用建议</el-button>
        </el-form-item>
        <el-form-item label="指派来源">
          <el-tag size="small" effect="plain">manual</el-tag>
          <span class="muted" style="margin-left: 8px">指派不等于认领，负责人仍需自己认领任务</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assignVisible = false">取消</el-button>
        <el-button type="primary" :loading="assignSubmitting" @click="submitAssign">确认指派</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="simpleVisible" title="快速修改" width="640px">
      <el-form label-width="96px">
        <el-form-item label="任务目标" required>
          <el-input v-model="simpleForm.purpose" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="范围">
          <el-input v-model="simpleForm.scope" />
        </el-form-item>
        <el-form-item label="非目标">
          <el-input v-model="simpleForm.non_scope" />
        </el-form-item>
        <el-form-item label="完成条件">
          <el-input v-model="simpleForm.done_when" type="textarea" :rows="3" placeholder="每行一条" />
        </el-form-item>
        <el-form-item label="简单改动">
          <el-input v-model="simpleForm.simple_change" type="textarea" :rows="2" placeholder="例如：font-size 14px -> 16px；color #333 -> #111" />
        </el-form-item>
        <el-form-item label="负责人">
          <el-select v-model="simpleForm.assignee_id" clearable filterable placeholder="未指派" style="width: 100%">
            <el-option v-for="actor in actors" :key="actor.actor_id" :label="actor.display_name" :value="actor.actor_id" />
          </el-select>
        </el-form-item>
        <el-form-item label="简单任务">
          <el-switch v-model="simpleForm.is_simple" />
          <span class="muted" style="margin-left: 8px">开启后负责人可自行修改任务说明与完成条件</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="simpleVisible = false">取消</el-button>
        <el-button type="primary" :loading="simpleSubmitting" @click="submitSimpleEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.claim-brief {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.assign-suggest {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.context-block {
  font-size: 13px;
}

.digest-grid {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 4px 10px;
  margin-top: 8px;
  word-break: break-all;
}

.done-block {
  margin-top: 10px;
  background: var(--sap-bg-soft);
  border-radius: 6px;
  padding: 8px 10px;
}

.done-block__title {
  font-size: 12px;
  color: var(--sap-muted);
  margin-bottom: 4px;
}

.done-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--sap-text-secondary);
}

.done-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.review-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.review-row__text {
  width: 200px;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.review-row--missing .review-row__text {
  color: var(--el-color-danger);
}

.review-block {
  margin-top: 10px;
  border-top: 1px dashed var(--sap-border-soft);
  padding-top: 10px;
}

.panel__head-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

/* 深链定位（P2-spec §3）：过渡用于高亮类名移除后的 300ms 淡出 */
.panel,
.done-when-block {
  transition:
    border-color 0.3s ease,
    box-shadow 0.3s ease,
    background-color 0.3s ease;
}

/* 目标区块高亮：类名 is-deep-link-target 保留 3000ms */
.panel.is-deep-link-target {
  border-color: var(--el-color-warning);
  background-color: var(--el-color-warning-light-9);
  box-shadow: 0 0 0 4px var(--el-color-warning-light-6);
}

/* 完成条件块本身没有边框，用 inset 阴影模拟，避免 1px 边框引起布局位移 */
.done-when-block.is-deep-link-target {
  background-color: var(--el-color-warning-light-8);
  box-shadow:
    inset 0 0 0 2px var(--el-color-warning),
    0 0 0 4px var(--el-color-warning-light-6);
}

.deep-link-return {
  margin-bottom: 8px;
}

.deep-link-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border: 1px solid var(--el-color-warning-light-5);
  border-radius: 6px;
  background: var(--el-color-warning-light-9);
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.deep-link-bar__text {
  flex: 1;
  min-width: 0;
}

.deep-link-bar__ops {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
</style>
