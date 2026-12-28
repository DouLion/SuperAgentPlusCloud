<script setup>
// P1 §6 Review Workspace：三栏评审工作台。
// ① 任务与依据 / ② 证据与 diff / ③ 检查项与结论。
// 契约见 docs/p1/P1-brief.md §3、docs/p1/P1-spec.md §1–§3：
// - 建议与确认视觉分离：reviews 实线 + 「已确认」；agent 评论虚线 + 「建议」；
// - confirm 时未覆盖 / 未通过阻断；reject 必填理由；
// - patch 只读 pre，可复制；错误 / 截断 / 无 local_path 明确降级；
// - 深链 /project/:id/review/:submissionId，刷新后三栏一致。
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime, levelText } from '../../../status.js';
import StatusTag from '../../../components/StatusTag.vue';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import DiffViewer from '../../../components/DiffViewer.vue';
import { copyText, shortId } from '../../../ids.js';
import { go } from '../../../nav.js';
import { useActor } from '../../../actor.js';

const route = useRoute();
const router = useRouter();
const projectId = computed(() => String(route.query.project_id || ''));
// 路由是 /project/review/:submissionId，参数在路径上；query 只作旧链接兜底
const submissionId = computed(
  () => String(route.params.submissionId || route.query.submissionId || ''),
);

const { actorId, loadActors, autoSelectIfSingle } = useActor();

const loading = ref(false);
const loadError = ref('');
const loadErrorCode = ref('');
const context = ref(null);

const comments = ref([]);
const commentsTotal = ref(0);
const commentsLoading = ref(false);
const commentsError = ref('');
const commentBody = ref('');
const commentSubmitting = ref(false);

const patchState = reactive({ loading: false, data: null, error: '', code: '', sha: '' });

const form = reactive({
  conclusion: '',
  reason: '',
  reviewer_id: '',
  criteria: [],
});
const submitting = ref(false);

// 窄屏（<1200px）折叠为「依据 / 证据 / 结论」三个标签页；深链 ?tab=evidence 可定位中栏。
const narrow = ref(false);
const activeTab = ref('basis');
let mediaQuery = null;

const TASK_TAB = { basis: '依据', evidence: '证据', verdict: '结论' };

const submission = computed(() => context.value?.submission ?? null);
const task = computed(() => context.value?.task ?? null);
const requirement = computed(() => context.value?.requirement ?? null);
const trunkItems = computed(() => context.value?.trunk_items ?? []);
const conventions = computed(() => context.value?.conventions ?? []);
const artifacts = computed(() => context.value?.artifacts ?? []);
const claims = computed(() => context.value?.claims ?? []);
const submissions = computed(() => context.value?.submissions ?? []);
const reviews = computed(() => context.value?.reviews ?? []);
const boundary = computed(() => context.value?.boundary ?? null);
const canReview = computed(() => Boolean(context.value?.can_review));
const permission = computed(() => context.value?.can_review_detail ?? null);
const degraded = computed(() => context.value?.degraded ?? []);
const generatedAt = computed(() => context.value?.generated_at ?? '');

/** 相关提交里当前这一条，用于在「相关提交」列表里高亮。 */
const currentSubmissionId = computed(() => submission.value?.submission_id ?? submissionId.value);

/** 自评：提交人与当前主体相同。 */
const isSelfReview = computed(() => {
  const by = String(submission.value?.submitted_by ?? '');
  const me = String(actorId.value ?? '');
  return Boolean(by && me && (by === me));
});

const isOwner = computed(() =>
  (context.value?.reviewers ?? []).some(
    (row) => row.actor_id === actorId.value && (row.roles ?? []).includes('owner'),
  ));

const coveredCount = computed(
  () => form.criteria.filter((item) => item.source === 'done_when' && item.result).length,
);
const totalCount = computed(() => form.criteria.filter((item) => item.source === 'done_when').length);
const uncoveredCount = computed(
  () => form.criteria.filter((item) => item.source === 'done_when' && !item.result).length,
);
const failedCount = computed(
  () => form.criteria.filter((item) => item.source === 'done_when' && item.result === 'fail').length,
);

/** 确认通过的前置条件：全部覆盖且无未通过。 */
const canConfirm = computed(
  () => canReview.value && uncoveredCount.value === 0 && failedCount.value === 0,
);
const confirmHint = computed(() => {
  if (!canReview.value) return permission.value?.message || '当前主体不能记录评审';
  if (uncoveredCount.value > 0) return `还有 ${uncoveredCount.value} 条完成条件未覆盖`;
  if (failedCount.value > 0) return `有 ${failedCount.value} 条完成条件未通过`;
  return '';
});

const boundaryText = computed(() => {
  const status = boundary.value?.status;
  if (status === 'ok') return '改动都在允许路径内';
  if (status === 'outside') return `越界 ${boundary.value.outside.length} 个文件`;
  if (status === 'undeclared') return '任务未声明允许路径，边界无法判定';
  return '边界未知';
});

const deepLink = computed(() => {
  const resolved = router.resolve({
    name: 'review',
    params: { id: projectId.value, submissionId: submissionId.value },
  });
  return `${window.location.origin}${resolved.href}`;
});

/** 改动文件 + patch stat 的增删行数；没有 patch 时只列文件名。 */
const changedFiles = computed(() => {
  const files = submission.value?.changed_files ?? [];
  const stat = parseStat(patchState.data?.stat);
  const byPath = new Map(stat.map((item) => [item.path, item]));
  return files.map((path) => {
    const hit = byPath.get(path);
    return { path, adds: hit?.adds ?? null, dels: hit?.dels ?? null };
  });
});

/** 从 `git show --stat` 文本里解析每个文件的增删行数。 */
function parseStat(statText) {
  const out = [];
  for (const line of String(statText || '').split('\n')) {
    const match = /^\s*(.+?)\s+\|\s+(\d+)(?:\s+([+-]+))?\s*$/.exec(line);
    if (!match) continue;
    const marks = match[3] || '';
    out.push({
      path: match[1].trim(),
      total: Number(match[2]),
      adds: (marks.match(/\+/g) || []).length,
      dels: (marks.match(/-/g) || []).length,
    });
  }
  return out;
}

function evidenceLabel(list) {
  return (list || []).map((item) => item.label || item.ref || '').filter(Boolean).join('；');
}

/** 长文本截断；空值显示 —。 */
function truncate(text, max) {
  const value = String(text ?? '');
  if (value.length <= max) return value || '—';
  return `${value.slice(0, max)}…`;
}

/** 完成条件结果文案：空值显示「未覆盖」，不显示空白。 */
function resultText(result) {
  if (!result) return '未覆盖';
  return result === 'pass' ? '通过' : '未通过';
}

function resultType(result) {
  if (!result) return 'info';
  return result === 'pass' ? 'success' : 'danger';
}

/** 把 checklist 映射成可编辑的逐条结果；保留用户已填内容（按 criterion_id 对齐）。 */
function applyChecklist(list) {
  const previous = new Map(form.criteria.map((item) => [item.criterion_id, item]));
  form.criteria = (list || []).map((item) => {
    const old = previous.get(item.criterion_id);
    const seeded = item.latest_result === 'pass' || item.latest_result === 'fail'
      ? item.latest_result
      : '';
    return {
      criterion_id: item.criterion_id,
      criterion: item.criterion,
      check: item.check || { kind: 'manual' },
      source: item.source || 'done_when',
      result_source: item.result_source || null,
      latest_result: item.latest_result || 'uncovered',
      evidence: evidenceLabel(item.evidence),
      result: old ? old.result : seeded,
      evidence_input: old ? old.evidence_input : '',
      ran: old ? old.ran : (item.check?.kind === 'command' ? item.check.run || '' : ''),
    };
  });
}

async function loadContext() {
  loading.value = true;
  loadError.value = '';
  loadErrorCode.value = '';
  try {
    const query = actorId.value ? { actor_id: actorId.value } : {};
    const data = await api.getReviewContext(submissionId.value, query);
    context.value = data;
    applyChecklist(data.checklist);
    if (!form.reviewer_id) form.reviewer_id = actorId.value || '';
    // 首屏自动加载第一个 commit 的 patch；没有引用时保持「未选择」空态。
    const firstRef = data.submission?.commit_refs?.[0];
    if (firstRef?.hash) loadPatch(firstRef.hash);
  } catch (err) {
    context.value = null;
    loadError.value = errorMessage(err, '评审上下文加载失败');
    loadErrorCode.value = err?.code || '';
  } finally {
    loading.value = false;
  }
}

async function loadComments() {
  commentsLoading.value = true;
  commentsError.value = '';
  try {
    const page = await api.listSubmissionComments(submissionId.value, { limit: 50 });
    comments.value = page.items || [];
    commentsTotal.value = page.total ?? comments.value.length;
  } catch (err) {
    commentsError.value = errorMessage(err, '评论加载失败');
  } finally {
    commentsLoading.value = false;
  }
}

async function loadPatch(hash) {
  const sha = String(hash || '').trim();
  if (!sha) return;
  patchState.loading = true;
  patchState.error = '';
  patchState.code = '';
  patchState.sha = sha;
  try {
    patchState.data = await api.getSubmissionPatch(submissionId.value, sha);
  } catch (err) {
    patchState.data = null;
    patchState.error = errorMessage(err, '读取 diff 失败');
    patchState.code = err?.code || '';
  } finally {
    patchState.loading = false;
  }
}

function reload() {
  loadContext();
  loadComments();
  const first = submission.value?.commit_refs?.[0];
  if (first?.hash) loadPatch(first.hash);
}

async function submitReview() {
  if (!form.conclusion) {
    ElMessage.error('请选择评审结论');
    return;
  }
  if (!form.reviewer_id) {
    ElMessage.error('请填写评审人');
    return;
  }
  // 只提交 done_when 里的条目：自述检查项（cr_*）不在完成条件中，提交会被 CRITERION_UNKNOWN 拒绝。
  const criteria = form.criteria
    .filter((item) => item.source === 'done_when' && item.result)
    .map((item) => ({
      criterion: item.criterion,
      result: item.result,
      evidence: item.evidence_input.trim() || item.evidence || '',
      ran: item.ran?.trim() || undefined,
    }));

  if (form.conclusion === 'confirm') {
    const uncovered = form.criteria.filter((item) => item.source === 'done_when' && !item.result);
    if (uncovered.length > 0) {
      ElMessage.error(`还有 ${uncovered.length} 条完成条件未覆盖：${uncovered.map((item) => item.criterion).join('；')}`);
      return;
    }
    const failed = criteria.filter((item) => item.result !== 'pass');
    if (failed.length > 0) {
      ElMessage.error(`有 ${failed.length} 条完成条件未通过，不能确认：${failed.map((item) => item.criterion).join('；')}`);
      return;
    }
  }
  if (form.conclusion === 'reject' && !form.reason.trim()) {
    ElMessage.error('结论为打回时必须填写理由');
    return;
  }

  submitting.value = true;
  try {
    const created = await api.createReview(submissionId.value, {
      reviewer_id: form.reviewer_id,
      conclusion: form.conclusion,
      criterion_results: criteria,
      reason: form.reason.trim() || undefined,
    });
    ElMessage.success(`评审已记录：${created.review_id}`);
    form.conclusion = '';
    form.reason = '';
    await loadContext();
  } catch (err) {
    ElMessage.error(errorMessage(err, '记录评审失败'));
  } finally {
    submitting.value = false;
  }
}

async function addComment() {
  const body = commentBody.value.trim();
  const length = Array.from(body).length;
  if (length === 0) {
    ElMessage.error('评论内容不能为空');
    return;
  }
  if (length > 4000) {
    ElMessage.error(`评论内容不能超过 4000 字符（当前 ${length}）`);
    return;
  }
  commentSubmitting.value = true;
  try {
    const payload = { body };
    if (actorId.value) payload.author_id = actorId.value;
    const { comment } = await api.createSubmissionComment(submissionId.value, payload);
    // 追加到末尾，不整表重拉；失败时保留输入。
    comments.value = [...comments.value, comment];
    commentsTotal.value = comments.value.filter((item) => !item.deleted).length;
    commentBody.value = '';
    ElMessage.success('评论已追加');
  } catch (err) {
    ElMessage.error(errorMessage(err, '评论发送失败'));
  } finally {
    commentSubmitting.value = false;
  }
}

async function deleteComment(comment) {
  try {
    await ElMessageBox.confirm(
      '删除后正文替换为 [已删除]，作者与时间保留。',
      '删除评论',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  try {
    const payload = {};
    if (actorId.value) payload.author_id = actorId.value;
    await api.deleteSubmissionComment(submissionId.value, comment.comment_id, payload);
    await loadComments();
    ElMessage.success('评论已删除');
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除评论失败'));
  }
}

function canDelete(comment) {
  if (comment.deleted) return false;
  return comment.author_id === actorId.value || isOwner.value;
}

async function copyLink() {
  const ok = await copyText(deepLink.value);
  if (ok) ElMessage.success('已复制评审工作台深链');
  else ElMessage.error('复制失败');
}

function onMediaChange(event) {
  narrow.value = event.matches;
}

onMounted(() => {
  mediaQuery = window.matchMedia('(max-width: 1199px)');
  narrow.value = mediaQuery.matches;
  if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onMediaChange);
  else mediaQuery.addListener(onMediaChange);

  if (route.query.tab === 'evidence') activeTab.value = 'evidence';
  else if (route.query.tab === 'verdict') activeTab.value = 'verdict';

  loadActors().then(autoSelectIfSingle);
  loadContext();
  loadComments();
});

// 深链切换 submissionId 时整页重载，避免三栏残留上一次的数据。
watch(submissionId, () => {
  context.value = null;
  form.criteria = [];
  form.conclusion = '';
  form.reason = '';
  comments.value = [];
  patchState.data = null;
  loadContext();
  loadComments();
});

watch(actorId, (value) => {
  if (!form.reviewer_id) form.reviewer_id = value || '';
});

onBeforeUnmount(() => {
  if (!mediaQuery) return;
  if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', onMediaChange);
  else mediaQuery.removeListener(onMediaChange);
});
</script>

<template>
  <div class="page review-page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">评审工作台</h2>
        <div class="page-subtitle mono">{{ submissionId }}</div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button
          v-if="submission?.task_id"
          size="small"
          @click="go(router, 'task-detail', { id: projectId, taskId: submission.task_id })"
        >
          ← 任务详情
        </el-button>
        <el-button size="small" :disabled="!submission" @click="copyLink">复制深链</el-button>
        <el-button size="small" @click="reload">刷新</el-button>
      </div>
    </div>

    <EmptyState v-if="!loading && loadError" :description="loadError" :height="'200px'">
      <div class="review-error">
        <span class="mono muted">{{ loadErrorCode || 'REVIEW_CONTEXT_ERROR' }}</span>
        <el-button size="small" @click="reload">重试</el-button>
        <el-button size="small" @click="go(router, 'tasks', { id: projectId })">返回任务看板</el-button>
      </div>
    </EmptyState>

    <template v-else-if="context">
      <!-- 顶部状态条：边界 / 自评 / 评审资格 -->
      <div class="review-strip">
        <el-tag size="small" effect="plain" :type="boundary?.status === 'outside' ? 'danger' : 'info'">
          边界：{{ boundaryText }}
        </el-tag>
        <el-tag v-if="isSelfReview" size="small" type="warning" effect="plain">自评提交，需他人复核</el-tag>
        <el-tag v-if="degraded.length" size="small" type="warning" effect="plain">
          降级：{{ degraded.join('、') }}
        </el-tag>
        <span v-if="submission" class="muted">
          提交人 {{ submission.submitted_by || '—' }}　{{ formatTime(submission.submitted_at) }}
        </span>
        <span v-if="permission && !canReview" class="muted review-strip__hint">
          不能评审：{{ permission.message }}
        </span>
      </div>

      <div v-if="narrow" class="review-tabs">
        <el-radio-group v-model="activeTab" size="small">
          <el-radio-button v-for="(label, key) in TASK_TAB" :key="key" :value="key">{{ label }}</el-radio-button>
        </el-radio-group>
      </div>

      <div class="review-grid">
        <!-- ① 任务与依据 -->
        <section v-show="!narrow || activeTab === 'basis'" class="review-col">
          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">任务</span>
              <StatusTag v-if="task" group="task" :value="task.status" size="small" />
            </div>
            <div v-if="task" class="desc-grid">
              <span class="desc-label">目标</span>
              <span>{{ task.purpose || '—' }}</span>
              <span class="desc-label">关注点</span>
              <span>{{ task.concern || '—' }}</span>
              <span class="desc-label">服务主干</span>
              <span v-if="(task.serves_item_ids || []).length">
                <el-tag
                  v-for="id in task.serves_item_ids"
                  :key="id"
                  size="small"
                  class="mono"
                  style="margin-right: 4px"
                >{{ shortId(id) }}</el-tag>
              </span>
              <span v-else>探索任务（无主干关联）</span>
            </div>
            <EmptyState v-else description="任务已被删除或不可见" :height="'80px'" />
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">需求</span>
              <StatusTag v-if="requirement" group="requirement" :value="requirement.status" size="small" />
            </div>
            <div v-if="requirement" class="desc-grid">
              <span class="desc-label">原文</span>
              <span>{{ truncate(requirement.raw_text, 200) }}</span>
              <span class="desc-label">等级</span>
              <span>{{ levelText(requirement.final_level || requirement.claimed_level) }}</span>
            </div>
            <div v-else class="muted">该任务没有关联需求（探索任务）</div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">主干 / 约定 / 契约</span>
              <span class="panel__count">
                {{ trunkItems.length + conventions.length + artifacts.length }}
              </span>
            </div>
            <div v-if="trunkItems.length === 0 && conventions.length === 0 && artifacts.length === 0" class="muted">
              没有关联主干条目、约定或契约；探索任务可不关联。
            </div>
            <div v-for="item in trunkItems" :key="item.item_id" class="basis-item">
              <div class="basis-item__head">
                <el-tag size="small" effect="plain" class="mono">{{ shortId(item.item_id) }}</el-tag>
                <StatusTag group="trunk" :value="item.status" size="small" />
                <span class="muted">{{ item.kind }}</span>
              </div>
              <div class="basis-item__body">{{ item.statement }}</div>
            </div>
            <div v-for="pack in conventions" :key="pack.pack_id" class="basis-item">
              <div class="basis-item__head">
                <el-tag size="small" effect="plain">约定</el-tag>
                <span class="basis-item__title">{{ pack.name }}</span>
                <span class="muted">v{{ pack.version }}</span>
              </div>
              <div v-for="(rule, index) in pack.rules || []" :key="index" class="basis-item__body">
                {{ typeof rule === 'string' ? rule : (rule.text || rule.rule || JSON.stringify(rule)) }}
              </div>
            </div>
            <div v-for="artifact in artifacts" :key="artifact.artifact_id" class="basis-item">
              <div class="basis-item__head">
                <el-tag size="small" effect="plain">契约</el-tag>
                <span class="basis-item__title">{{ artifact.name }}</span>
                <span class="muted">v{{ artifact.version }}</span>
                <el-tag size="small" effect="plain" :type="artifact.status === 'published' ? 'success' : 'info'">
                  {{ artifact.status }}
                </el-tag>
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">相关提交</span>
              <span class="panel__count">{{ submissions.length }}</span>
            </div>
            <div v-if="submissions.length === 0" class="muted">这是该任务的第一次提交</div>
            <div
              v-for="row in submissions"
              :key="row.submission_id"
              class="basis-item"
              :class="{ 'basis-item--current': row.submission_id === currentSubmissionId }"
            >
              <div class="basis-item__head">
                <IdText :id="row.submission_id" />
                <span v-if="row.submission_id === currentSubmissionId" class="muted">当前</span>
                <span class="muted">{{ formatTime(row.submitted_at) }}</span>
              </div>
              <div class="basis-item__body">{{ truncate(row.summary, 80) }}</div>
            </div>
            <div v-if="claims.length" class="muted" style="margin-top: 6px">
              认领 {{ claims.length }} 次，最近：{{ claims[claims.length - 1].worker_id || '—' }}
            </div>
          </div>
        </section>

        <!-- ② 证据与 diff -->
        <section v-show="!narrow || activeTab === 'evidence'" class="review-col">
          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">提交摘要</span>
              <IdText :id="submission?.submission_id || ''" muted />
            </div>
            <div class="review-summary">{{ submission?.summary || '提交者没有写摘要' }}</div>
            <div v-if="(submission?.known_gaps || []).length" class="muted" style="margin-top: 6px">
              已知缺口：{{ submission.known_gaps.join('；') }}
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">commit 引用</span>
              <span class="panel__count">{{ (submission?.commit_refs || []).length }}</span>
            </div>
            <div v-if="(submission?.commit_refs || []).length === 0" class="muted">没有 commit 引用</div>
            <div v-for="(ref, index) in submission?.commit_refs || []" :key="index" class="ref-row">
              <span class="mono">{{ ref.repo ? `${ref.repo}@` : '' }}{{ ref.hash || '—' }}</span>
              <el-tag v-if="ref.verified === true" size="small" type="success" effect="plain">已核对</el-tag>
              <el-tag v-else-if="ref.verified === false" size="small" type="danger" effect="plain">未找到</el-tag>
              <el-tag v-else size="small" type="info" effect="plain">未核对</el-tag>
              <el-button
                size="small"
                text
                type="primary"
                :disabled="patchState.loading"
                @click="loadPatch(ref.hash)"
              >
                查看
              </el-button>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">改动文件</span>
              <span class="panel__count">{{ changedFiles.length }}</span>
            </div>
            <div v-if="changedFiles.length === 0" class="muted">
              没有改动文件记录（{{ submission?.changed_files_source || 'none' }}）
            </div>
            <div v-for="file in changedFiles" :key="file.path" class="file-row">
              <span class="mono file-row__path">{{ file.path }}</span>
              <span v-if="file.adds !== null" class="mono muted">
                <span class="file-row__add">+{{ file.adds }}</span>
                <span class="file-row__del">-{{ file.dels }}</span>
              </span>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">边界</span>
              <el-tag
                size="small"
                effect="plain"
                :type="boundary?.status === 'outside' ? 'danger' : (boundary?.status === 'undeclared' ? 'warning' : 'success')"
              >
                {{ boundary?.status || 'unknown' }}
              </el-tag>
            </div>
            <div class="muted">{{ boundaryText }}</div>
            <div v-if="(boundary?.outside || []).length" class="boundary-outside">
              <div v-for="file in boundary.outside.slice(0, 8)" :key="file.path" class="mono muted">
                {{ file.path }}
              </div>
              <div v-if="boundary.outside.length > 8" class="muted">等 {{ boundary.outside.length }} 个</div>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">patch（只读，可复制）</span>
              <span class="panel__count">{{ patchState.sha ? shortId(patchState.sha) : '未选择' }}</span>
            </div>
            <DiffViewer
              :patch="patchState.data"
              :loading="patchState.loading"
              :error="patchState.error"
              :error-code="patchState.code"
              :sha="patchState.sha"
              @retry="loadPatch(patchState.sha)"
              @configure="go(router, 'repositories', { id: projectId })"
            />
          </div>
        </section>

        <!-- ③ 检查项与结论 -->
        <section v-show="!narrow || activeTab === 'verdict'" class="review-col">
          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">完成条件</span>
              <span class="panel__count">{{ coveredCount }}/{{ totalCount }} 已覆盖</span>
            </div>
            <div v-if="form.criteria.length === 0" class="muted">该任务没有完成条件</div>
            <div
              v-for="item in form.criteria"
              :key="item.criterion_id"
              class="criterion"
              :class="{ 'criterion--extra': item.source !== 'done_when' }"
            >
              <div class="criterion__head">
                <span class="mono muted">{{ item.criterion_id }}</span>
                <span class="criterion__text">{{ item.criterion }}</span>
                <el-tag size="small" effect="plain" :type="resultType(item.result)">
                  {{ resultText(item.result) }}
                </el-tag>
              </div>
              <div class="muted">
                {{ item.check?.kind === 'command' ? `命令：${item.check.run}` : '手动检查' }}
                <span v-if="item.source !== 'done_when'">　自述检查项（不在完成条件中）</span>
                <span v-else-if="item.result_source === 'review'">　来源：评审</span>
                <span v-else-if="item.result_source === 'check_result'">　来源：提交自测</span>
              </div>
              <div class="muted" v-if="item.evidence">证据：{{ item.evidence }}</div>
              <div class="muted" v-else>证据：无证据</div>
              <div v-if="item.source === 'done_when'" class="criterion__form">
                <el-select v-model="item.result" size="small" placeholder="结果" style="width: 110px">
                  <el-option value="pass" label="通过" />
                  <el-option value="fail" label="未通过" />
                </el-select>
                <el-input v-model="item.evidence_input" size="small" placeholder="证据（可选）" />
                <el-input
                  v-if="item.check?.kind === 'command'"
                  v-model="item.ran"
                  size="small"
                  placeholder="实际执行命令"
                />
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">评审结论</span>
              <el-tag v-if="!canReview" size="small" type="warning" effect="plain">当前主体不可评审</el-tag>
            </div>
            <el-radio-group v-model="form.conclusion" :disabled="!canReview">
              <el-radio value="confirm">确认通过</el-radio>
              <el-radio value="reject">打回</el-radio>
              <el-radio value="needs_info">需要补充信息</el-radio>
            </el-radio-group>
            <div class="review-submit">
              <el-input
                v-model="form.reason"
                type="textarea"
                :rows="2"
                :placeholder="form.conclusion === 'reject' ? '打回理由（必填）' : '理由（可选）'"
              />
              <el-tooltip :disabled="!confirmHint" :content="confirmHint" placement="top">
                <span>
                  <el-button
                    type="primary"
                    :loading="submitting"
                    :disabled="!canReview || (form.conclusion === 'confirm' && !canConfirm)"
                    @click="submitReview"
                  >
                    记录评审
                  </el-button>
                </span>
              </el-tooltip>
            </div>
            <div v-if="confirmHint" class="muted" style="margin-top: 6px">{{ confirmHint }}</div>
            <div v-if="form.conclusion === 'reject' && !form.reason.trim()" class="muted" style="margin-top: 6px">
              打回必须填写理由，否则后端返回 422。
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">评审结论记录</span>
              <span class="panel__count">{{ reviews.length }}</span>
            </div>
            <div v-if="reviews.length === 0" class="muted">还没有评审结论</div>
            <!-- 已确认：实线卡片 + 「已确认」标签 -->
            <div v-for="review in reviews" :key="review.review_id" class="confirmed-card">
              <div class="confirmed-card__head">
                <el-tag size="small" type="success" effect="dark">已确认</el-tag>
                <StatusTag group="review" :value="review.conclusion" size="small" />
                <span class="muted">{{ review.reviewer_id }}</span>
                <span class="muted">{{ formatTime(review.reviewed_at) }}</span>
                <el-tag v-if="review.self_review" size="small" type="warning" effect="plain">自评</el-tag>
              </div>
              <ul v-if="(review.criterion_results || []).length" class="confirmed-card__list">
                <li v-for="(row, index) in review.criterion_results" :key="index">
                  {{ row.criterion }} → {{ row.result }}
                  <span v-if="row.evidence" class="muted">（{{ row.evidence }}）</span>
                </li>
              </ul>
              <div v-if="review.reason" class="muted">理由：{{ review.reason }}</div>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">评论</span>
              <span class="panel__count">{{ commentsTotal }}</span>
            </div>
            <div v-if="commentsLoading" class="muted">正在读取评论…</div>
            <el-alert
              v-else-if="commentsError"
              type="info"
              :closable="false"
              show-icon
              :title="commentsError"
            />
            <div v-else-if="comments.length === 0" class="muted">
              还没有评论。评审结论、补充证据和返工说明会留在这里。
            </div>
            <!-- 建议：虚线卡片 + 「建议」标签；与已确认结论分区显示 -->
            <div
              v-for="comment in comments"
              :key="comment.comment_id"
              class="comment-card"
              :class="{ 'comment-card--agent': comment.author_type === 'agent' }"
            >
              <div class="comment-card__head">
                <el-tag
                  v-if="comment.author_type === 'agent'"
                  size="small"
                  type="warning"
                  effect="plain"
                >建议</el-tag>
                <el-tag v-else size="small" effect="plain">讨论</el-tag>
                <span class="muted">{{ comment.author_id || '—' }}</span>
                <span class="muted">{{ formatTime(comment.created_at) }}</span>
                <el-button
                  v-if="canDelete(comment)"
                  size="small"
                  text
                  type="danger"
                  @click="deleteComment(comment)"
                >删除</el-button>
              </div>
              <div class="comment-card__body">{{ comment.body }}</div>
              <div v-if="comment.deleted" class="muted">已删除（正文与作者保留，供追溯）</div>
            </div>

            <div class="comment-form">
              <el-input
                v-model="commentBody"
                type="textarea"
                :rows="2"
                placeholder="写评论：补充证据、说明返工、提出疑问…"
                @keydown.ctrl.enter.prevent="addComment"
                @keydown.meta.enter.prevent="addComment"
              />
              <div class="comment-form__foot">
                <span class="muted">1–4000 字符，当前 {{ Array.from(commentBody.trim()).length }}</span>
                <el-button
                  type="primary"
                  size="small"
                  :loading="commentSubmitting"
                  @click="addComment"
                >发送</el-button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div class="review-footer muted">
        <span>生成时间：{{ formatTime(generatedAt) }}</span>
        <span>数据来源：Center</span>
        <el-button size="small" text @click="copyLink">复制深链</el-button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.review-error {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.review-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.review-strip__hint {
  color: var(--el-color-warning);
}

.review-tabs {
  margin-bottom: 10px;
}

/* 三栏：1366×768 同时可见，不出现横向滚动；<1200px 折叠为标签页。 */
.review-grid {
  display: grid;
  grid-template-columns: minmax(240px, 300px) minmax(0, 1fr) minmax(300px, 400px);
  gap: 12px;
  align-items: start;
}

@media (max-width: 1199px) {
  .review-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.review-col {
  min-width: 0;
}

.review-summary {
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.basis-item {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid transparent;
  margin-bottom: 4px;
}

.basis-item--current {
  background: var(--sap-bg-soft);
  border-color: var(--sap-border-soft);
}

.basis-item__head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
}

.basis-item__title {
  font-size: 13px;
}

.basis-item__body {
  font-size: 12px;
  color: var(--sap-text-secondary);
  margin-top: 2px;
  word-break: break-word;
}

.ref-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 4px 0;
  font-size: 12px;
}

.file-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
}

.file-row__path {
  word-break: break-all;
}

.file-row__add {
  color: var(--el-color-success);
}

.file-row__del {
  color: var(--el-color-danger);
  margin-left: 6px;
}

.boundary-outside {
  margin-top: 6px;
  padding: 6px 8px;
  background: var(--sap-bg-soft);
  border-radius: 6px;
}

.criterion {
  border: 1px solid var(--sap-border-soft);
  border-radius: 6px;
  padding: 8px 10px;
  margin-bottom: 8px;
}

.criterion--extra {
  border-style: dashed;
}

.criterion__head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.criterion__text {
  font-size: 13px;
  flex: 1;
  min-width: 120px;
}

.criterion__form {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  flex-wrap: wrap;
}

.review-submit {
  margin-top: 8px;
}

.review-submit .el-button {
  margin-top: 6px;
}

/* 建议与已确认视觉分离：已确认实线，建议虚线。 */
.confirmed-card {
  border: 1px solid var(--el-color-success);
  border-radius: 6px;
  padding: 8px 10px;
  margin-bottom: 8px;
  background: var(--el-color-success-light-9);
}

.confirmed-card__head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
}

.confirmed-card__list {
  margin: 6px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--sap-text-secondary);
}

.comment-card {
  border: 1px dashed var(--sap-border);
  border-radius: 6px;
  padding: 8px 10px;
  margin-bottom: 8px;
  background: var(--sap-bg-soft);
}

.comment-card--agent {
  border-color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
}

.comment-card__head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
}

.comment-card__body {
  font-size: 13px;
  margin-top: 4px;
  white-space: pre-wrap;
  word-break: break-word;
}

.comment-form {
  margin-top: 8px;
}

.comment-form__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
}

.review-footer {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  flex-wrap: wrap;
}
</style>
