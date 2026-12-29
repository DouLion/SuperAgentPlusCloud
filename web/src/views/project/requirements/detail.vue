<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import {
  formatTime,
  OPTIONS,
  TRUNK_KIND_TEXT,
  REQUIREMENT_KIND_TEXT,
  CONFIDENCE_TEXT,
  JUDGMENT_VERDICT_TEXT,
  JUDGMENT_VERDICT_TAG,
  TASK_CONCERN_TEXT,
  TASK_CONCERN_TAG,
  CONCLUSION_TEXT,
  LEVEL_TEXT,
  levelText,
  levelOption,
  statusText,
} from '../../../status.js';
import StatusTag from '../../../components/StatusTag.vue';
import SuggestionCard from '../../../components/SuggestionCard.vue';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import MemoryBriefPanel from '../../../components/MemoryBriefPanel.vue';
import { go, memoryTarget } from '../../../nav.js';
import { useMemoryReturn } from '../../../memory-link.js';

const route = useRoute();
const router = useRouter();

/** 风险等级：后端保证是 low/medium/high，缺省 medium。 */
const RISK_TEXT = { high: '高', medium: '中', low: '低' };
const RISK_TAG = { high: 'danger', medium: 'warning', low: 'info' };
const projectId = route.query.project_id;
// 路由是 /project/requirements/detail/:requirementId，参数在路径上；query 只作旧链接兜底
const requirementId = route.params.requirementId || route.query.requirementId;

const loading = ref(false);
const requirement = ref(null);
const assessments = ref([]);
const decisions = ref([]);
const timeline = ref([]);
const tasks = ref([]);
const activeItems = ref([]);

const advice = ref(null);
const adviceLoading = ref(false);
const adviceError = ref('');

const plan = ref(null);
const planLoading = ref(false);
const planError = ref('');
const planAdopting = ref(false);

// 判断点：方向性需求逐条裁决
const judgments = ref([]);
const judgmentSummary = ref({ total: 0, reasonable: 0, unreasonable: 0, undecided: 0 });
const judgmentLoading = ref(false);
const judgmentDraft = ref(null);
const judgmentAdopting = ref(false);
const judgeForm = reactive({ judgment_id: '', verdict: 'reasonable', reason: '', judged_by: '' });
const judgeDialog = ref(false);

// 按关注点的拆解覆盖
const coverage = ref(null);

const planGroups = computed(() => {
  const groups = new Map();
  for (const item of plan.value?.draft || []) {
    const concern = item.concern || 'other';
    if (!groups.has(concern)) groups.set(concern, []);
    groups.get(concern).push(item);
  }
  return [...groups.entries()].map(([concern, items]) => ({ concern, items }));
});

// P13：方向性提案已并入 change；旧数据仍是 direction 时继续显示判断点面板。
const isDirection = computed(() => requirement.value?.kind === 'direction');

const adoptForm = reactive({
  assessed_level: '',
  related_item_ids: [],
  impact_summary: '',
  uncertainties: '',
  proposed_action: '',
  assessor_id: '',
  kind_confirmed: '',
  impact_modules: '',
  options: [],
  risks: [],
  confidence: 'medium',
  needs_people: '',
});

const assessForm = reactive({
  assessed_level: 'undecided',
  proposed_action: '',
  related_item_ids: [],
  impact_summary: '',
  uncertainties: '',
  assessor_id: '',
  assessor_type: 'human',
  kind_confirmed: '',
  impact_modules: '',
  options: [
    { name: '不做', tradeoff: '' },
    { name: '', tradeoff: '', recommended: true },
  ],
  risks: [],
  confidence: 'medium',
  needs_people: '',
});
const assessSubmitting = ref(false);

const decisionForm = reactive({
  conclusion: '',
  final_level: '',
  reason: '',
  confirmed_by: '',
});
const decisionSubmitting = ref(false);

const levelMismatch = computed(() => {
  const claimed = requirement.value?.claimed_level;
  const final = requirement.value?.final_level;
  return Boolean(claimed && final && claimed !== final);
});

const relatedItemOptions = computed(() => {
  const ids = new Set(activeItems.value.map((item) => item.item_id));
  for (const id of adoptForm.related_item_ids) ids.add(id);
  for (const id of assessForm.related_item_ids) ids.add(id);
  for (const id of requirement.value?.related_item_ids || []) ids.add(id);
  return [...ids].map((id) => {
    const item = activeItems.value.find((entry) => entry.item_id === id);
    return {
      value: id,
      label: item ? `${id}（${TRUNK_KIND_TEXT[item.kind] || item.kind}）` : id,
    };
  });
});

const decisionReady = computed(() => {
  const { conclusion, final_level, reason, confirmed_by } = decisionForm;
  if (!conclusion || !confirmed_by) return false;
  if ((conclusion === 'accepted' || conclusion === 'relevelled') && !final_level) return false;
  if (conclusion === 'relevelled' && !reason.trim()) return false;
  return true;
});

const decisionHint = computed(() => {
  const { conclusion, final_level, reason, confirmed_by } = decisionForm;
  if (!conclusion) return '请选择决定结论';
  if (!confirmed_by) return '请填写确认人（决定必须由具名人员确认）';
  if ((conclusion === 'accepted' || conclusion === 'relevelled') && !final_level) {
    return '结论为接受/改级时必须给出最终等级';
  }
  if (conclusion === 'relevelled' && !reason.trim()) return '结论为改级时必须填写改级理由';
  return '';
});

async function load() {
  loading.value = true;
  try {
    const [requirementRow, assessmentRows, decisionRows, timelineRows, taskRows] = await Promise.all([
      api.getRequirement(requirementId),
      api.listAssessments(requirementId),
      api.listDecisions(requirementId),
      api.getRequirementTimeline(requirementId),
      api.listTasks({ requirement_id: requirementId }).catch(() => []),
    ]);
    requirement.value = requirementRow;
    assessments.value = assessmentRows;
    decisions.value = decisionRows;
    timeline.value = timelineRows;
    tasks.value = taskRows;
    judgments.value = requirementRow.judgments || [];
    judgmentSummary.value = requirementRow.judgment_summary
      || { total: 0, reasonable: 0, unreasonable: 0, undecided: 0 };
    coverage.value = await api.taskCoverage(requirementId).catch(() => null);
    activeItems.value = await api.listTrunkItems({
      project_id: requirementRow.project_id,
      status: 'active',
    }).catch(() => []);
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载需求详情失败'));
  } finally {
    loading.value = false;
  }
  loadWorkflowOptions();
}

function applyAdvice(draft) {
  if (!draft) return;
  adoptForm.assessed_level = draft.assessed_level || 'undecided';
  adoptForm.related_item_ids = [...(draft.related_item_ids || [])];
  adoptForm.impact_summary = draft.impact_summary || '';
  adoptForm.uncertainties = (draft.uncertainties || []).join('\n');
  adoptForm.proposed_action = draft.proposed_action || '';
  // 固定格式字段：直接填入表单，由人改后提交。
  adoptForm.kind_confirmed = draft.kind_confirmed || '';
  adoptForm.impact_modules = (draft.impact_modules || [])
    .map((one) => [one.type, one.ref, one.note].filter(Boolean).join('|'))
    .join('\n');
  adoptForm.options = (draft.options || []).map((one) => ({
    name: one.name,
    tradeoff: one.tradeoff,
    recommended: one.recommended === true,
  }));
  adoptForm.risks = (draft.risks || []).map((one) => ({ text: one.text, level: one.level || 'medium' }));
  adoptForm.confidence = draft.confidence || 'medium';
  adoptForm.needs_people = (draft.needs_people || []).join('、');
}

/** 方案行：只保留 name 与 tradeoff 都填了的行。 */
function cleanOptions(options) {
  return (options || [])
    .map((one) => ({
      name: String(one.name || '').trim(),
      tradeoff: String(one.tradeoff || '').trim(),
      recommended: one.recommended === true,
    }))
    .filter((one) => one.name && one.tradeoff);
}

/** 影响面：每行 `type|ref|note`。 */
function parseImpactModules(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [type, ref, note] = line.split('|').map((one) => (one || '').trim());
      return { type: type || 'module', ref: ref || '', note: note || '' };
    })
    .filter((one) => one.ref);
}

function parsePeople(text) {
  return String(text || '')
    .split(/[，,、\s]+/)
    .map((one) => one.trim())
    .filter(Boolean);
}

function assessmentPayload(form) {
  return {
    assessed_level: form.assessed_level || 'undecided',
    proposed_action: form.proposed_action || undefined,
    related_item_ids: form.related_item_ids,
    impact_summary: form.impact_summary || undefined,
    uncertainties: form.uncertainties.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    kind_confirmed: form.kind_confirmed || undefined,
    impact_modules: parseImpactModules(form.impact_modules),
    options: cleanOptions(form.options),
    risks: form.risks.filter((one) => String(one.text || '').trim()),
    confidence: form.confidence || undefined,
    needs_people: parsePeople(form.needs_people),
  };
}

async function generateAdvice() {
  adviceLoading.value = true;
  adviceError.value = '';
  try {
    const result = await api.adviseRequirement(requirementId);
    advice.value = result;
    applyAdvice(result.draft);
    ElMessage.success(`已生成评估建议：${result.suggestion.suggestion_id}（未生效）`);
  } catch (err) {
    adviceError.value = errorMessage(err, '生成评估建议失败');
  } finally {
    adviceLoading.value = false;
  }
}

async function adoptAdvice() {
  if (adoptForm.assessed_level !== 'undecided' && adoptForm.related_item_ids.length === 0) {
    ElMessage.error('评估必须引用相关主干条目；信息不足时请使用 assessed_level=undecided');
    return;
  }
  if (!cleanOptions(adoptForm.options).some((one) => one.name === '不做')) {
    ElMessage.error('方案必须包含「不做」');
    return;
  }
  assessSubmitting.value = true;
  try {
    await api.createAssessment(requirementId, {
      ...assessmentPayload(adoptForm),
      assessor_type: 'human',
      assessor_id: adoptForm.assessor_id || undefined,
    });
    ElMessage.success('已按建议记录人工评估（建议被采纳并转为已确认评估）');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '采纳建议失败'));
  } finally {
    assessSubmitting.value = false;
  }
}

async function submitAssessment() {
  if (assessForm.assessed_level !== 'undecided' && assessForm.related_item_ids.length === 0) {
    ElMessage.error('评估必须引用相关主干条目；信息不足时请使用 assessed_level=undecided');
    return;
  }
  if (!cleanOptions(assessForm.options).some((one) => one.name === '不做')) {
    ElMessage.error('方案必须包含「不做」');
    return;
  }
  assessSubmitting.value = true;
  try {
    await api.createAssessment(requirementId, {
      ...assessmentPayload(assessForm),
      assessor_type: assessForm.assessor_type,
      assessor_id: assessForm.assessor_id || undefined,
    });
    ElMessage.success('人工评估已记录');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '记录评估失败'));
  } finally {
    assessSubmitting.value = false;
  }
}

async function submitDecision() {
  decisionSubmitting.value = true;
  try {
    await api.createDecision(requirementId, {
      conclusion: decisionForm.conclusion,
      final_level: decisionForm.final_level || undefined,
      reason: decisionForm.reason || undefined,
      confirmed_by: decisionForm.confirmed_by,
    });
    ElMessage.success('决定已记录，需求状态已同步');
    Object.assign(decisionForm, { conclusion: '', final_level: '', reason: '', confirmed_by: '' });
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '记录决定失败'));
  } finally {
    decisionSubmitting.value = false;
  }
}

async function generatePlan() {
  planLoading.value = true;
  planError.value = '';
  try {
    const result = await api.planRequirement(requirementId);
    plan.value = result;
    ElMessage.success(`已生成任务草稿：${result.suggestion.suggestion_id}（未生效）`);
  } catch (err) {
    planError.value = errorMessage(err, '生成任务草稿失败');
  } finally {
    planLoading.value = false;
  }
}

// ------------------------------------------------------------ 判断点
async function reloadJudgments() {
  judgmentLoading.value = true;
  try {
    const result = await api.listJudgments(requirementId);
    judgments.value = result.items || [];
    judgmentSummary.value = result.summary;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载判断点失败'));
  } finally {
    judgmentLoading.value = false;
  }
}

async function addJudgmentRow() {
  const text = window.prompt('判断点主张');
  if (!text || !text.trim()) return;
  try {
    await api.addJudgments(requirementId, { text: text.trim(), created_by: '面板' });
    await reloadJudgments();
  } catch (err) {
    ElMessage.error(errorMessage(err, '登记判断点失败'));
  }
}

function openJudge(row) {
  Object.assign(judgeForm, {
    judgment_id: row.judgment_id,
    verdict: row.verdict === 'unreasonable' ? 'unreasonable' : 'reasonable',
    reason: row.reason || '',
    judged_by: row.judged_by || '面板',
  });
  judgeDialog.value = true;
}

async function submitJudge() {
  if (!judgeForm.reason.trim()) {
    ElMessage.warning('裁决必须说明理由');
    return;
  }
  try {
    await api.judgePoint(judgeForm.judgment_id, {
      verdict: judgeForm.verdict,
      reason: judgeForm.reason.trim(),
      judged_by: judgeForm.judged_by,
    });
    judgeDialog.value = false;
    await reloadJudgments();
  } catch (err) {
    ElMessage.error(errorMessage(err, '裁决失败'));
  }
}

async function dropJudgment(row) {
  try {
    await api.deleteJudgment(row.judgment_id);
    await reloadJudgments();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除判断点失败'));
  }
}

async function generateJudgmentDraft() {
  judgmentLoading.value = true;
  try {
    judgmentDraft.value = await api.judgmentDrafts(requirementId);
    ElMessage.success(`已生成判断点草稿：${judgmentDraft.value.suggestion.suggestion_id}（未生效）`);
  } catch (err) {
    ElMessage.error(errorMessage(err, '生成判断点草稿失败'));
  } finally {
    judgmentLoading.value = false;
  }
}

async function adoptJudgmentDraft() {
  if (!judgmentDraft.value) return;
  judgmentAdopting.value = true;
  try {
    await api.adoptJudgments(judgmentDraft.value.suggestion.suggestion_id, { created_by: '面板' });
    judgmentDraft.value = null;
    await reloadJudgments();
    ElMessage.success('判断点已采纳，全部待裁决');
  } catch (err) {
    ElMessage.error(errorMessage(err, '采纳判断点失败'));
  } finally {
    judgmentAdopting.value = false;
  }
}

async function adoptPlan() {
  if (!plan.value || plan.value.draft.length === 0) {
    ElMessage.warning('任务草稿为空，无可创建的任务');
    return;
  }
  planAdopting.value = true;
  try {
    const created = await api.createRequirementTasks(requirementId, {
      tasks: plan.value.draft.map((item) => ({ ...item })),
      created_by: adoptForm.assessor_id || undefined,
    });
    ElMessage.success(`已按草稿创建并开放 ${created.length} 个任务`);
    plan.value = null;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '采纳任务草稿失败'));
  } finally {
    planAdopting.value = false;
  }
}

/**
 * 手工建任务：AI 草稿失败时的兜底路径。
 * 没有这个入口时，AI 一旦超时或返回不合规，需求就永久卡在「已接受待安排」。
 */
async function openManualTask() {
  try {
    const { value } = await ElMessageBox.prompt(
      '任务要做什么？一行一条，可以一次建多个',
      '手工建任务',
      {
        confirmButtonText: '创建',
        cancelButtonText: '取消',
        inputType: 'textarea',
        inputPlaceholder: '例：修掉 GROUP BY 里的非聚合列\n补一条回归用例',
        inputValidator: (text) => (String(text || '').trim() ? true : '至少填一条任务'),
      },
    );
    const purposes = String(value || '')
      .split('\n')
      .map((one) => one.trim())
      .filter(Boolean);
    if (purposes.length === 0) return;
    const created = await api.createRequirementTasks(requirementId, {
      tasks: purposes.map((purpose) => ({
        purpose,
        // 手工建的没有 AI 的完成条件，给一条占位，后续在任务详情里补
        done_when: [{ text: '完成后在此补充可检验的验收条件', check: { kind: 'manual' } }],
      })),
      created_by: adoptForm.assessor_id || undefined,
    });
    ElMessage.success(`已创建并开放 ${created.length} 个任务`);
    await load();
  } catch (err) {
    if (err !== 'cancel') ElMessage.error(errorMessage(err, '手工建任务失败'));
  }
}

function openTask(row) {
  go(router, 'task-detail', { id: projectId, taskId: row.task_id });
}

// ------------------------------------------------------------ 契约编排建议（T14）
const orchestration = ref(null);
const orchestrationLoading = ref(false);
const orchestrationError = ref('');
const orchestrationAdopting = ref(false);
const orchestrationForm = reactive({ contract_name: '', created_by: '' });
const workflowOptions = ref([]);

const orchestrationChecks = computed(() => {
  const checks = orchestration.value?.draft?.convention_checks
    || orchestration.value?.validation?.violations
    || [];
  const groups = { must: [], should: [], preference: [] };
  for (const check of checks) {
    const severity = check.severity || 'must';
    if (!groups[severity]) continue;
    groups[severity].push(check);
  }
  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([severity, items]) => ({ severity, items }));
});

const orchestrationAdoptable = computed(() => orchestration.value?.draft?.adoptable !== false);

async function loadWorkflowOptions() {
  try {
    const rows = await api.listWorkflowTemplates({ project_id: projectId, status: 'active' });
    workflowOptions.value = rows;
  } catch {
    workflowOptions.value = [];
  }
}

async function generateOrchestration() {
  orchestrationLoading.value = true;
  orchestrationError.value = '';
  try {
    const result = await api.orchestrateRequirement(requirementId, {
      workflow_template_id: orchestrationForm.workflow_template_id || undefined,
    });
    orchestration.value = result;
    if (!orchestrationForm.contract_name) {
      orchestrationForm.contract_name = `${requirement.value?.raw_text?.slice(0, 20) || '需求'} 契约`;
    }
    ElMessage.success('已生成契约编排建议（未生效）');
  } catch (err) {
    orchestrationError.value = errorMessage(err, '生成契约编排建议失败');
  } finally {
    orchestrationLoading.value = false;
  }
}

async function adoptOrchestration() {
  if (!orchestration.value) return;
  if (!orchestrationAdoptable.value) {
    ElMessage.warning('存在 must 违规或未决项，暂不能采纳');
    return;
  }
  orchestrationAdopting.value = true;
  try {
    await api.adoptOrchestration(orchestration.value.suggestion.suggestion_id, {
      created_by: orchestrationForm.created_by || '面板',
      contract_name: orchestrationForm.contract_name || '接口契约',
    });
    ElMessage.success('已采纳：创建了契约草稿与任务');
    orchestration.value = null;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '采纳编排建议失败'));
  } finally {
    orchestrationAdopting.value = false;
  }
}

watch(
  () => advice.value,
  (value) => {
    if (value) applyAdvice(value.draft);
  },
);

// ── 记忆深链（docs/p2/P2-spec.md §3 US-MD-G2/G4/G5、§6.7 F41–F48）────────────
// ?focus=original|assessment|decision|tasks：滚动到对应区块并高亮。
// 只滚动 + 高亮：不改 URL、不写 history；非法值忽略并 console.warn（F42）。
// 高亮统一 3000ms，之后由 transition 淡出 300ms，类名统一 is-deep-link-target。
const HIGHLIGHT_MS = 3000;
const FOCUS_LABELS = {
  original: '原始表达区块',
  assessment: '人工评估区块',
  decision: '决定区块',
  tasks: '处理安排区块',
};
const focusTarget = ref('');
const focusNotice = ref('');
const focusActive = ref(false);
const pageRoot = ref(null);
let focusTimer = null;

/** 区块锚点用 data-focus 标记，避免为每个区块单独维护模板 ref。 */
function focusEl(key) {
  return pageRoot.value?.querySelector(`[data-focus~="${key}"]`) ?? null;
}

function clearFocus() {
  if (focusTimer) {
    clearTimeout(focusTimer);
    focusTimer = null;
  }
  focusTarget.value = '';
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
  focusTarget.value = focus;
  focusNotice.value = `已定位到${FOCUS_LABELS[focus]}`;
  nextTick(() => {
    const el = focusEl(focus);
    if (!el) {
      focusNotice.value = `未找到${FOCUS_LABELS[focus]}，无法定位`;
      return;
    }
    el.scrollIntoView({ block: 'center' }); // 已在视口内也执行高亮（AC-MD-G4-5）
  });
  // 3000ms 后移除类名，由 transition 完成 300ms 淡出；不改 URL（AC-MD-G4-2）。
  focusTimer = setTimeout(() => {
    focusTarget.value = '';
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

// ── 返回记忆健康（AC-MD-G5-2 / G5-4）：逻辑抽到 memory-link.js，三处共用 ──────
const { showMemoryReturn, backToMemory } = useMemoryReturn(route, router, projectId);

onMounted(async () => {
  if (!requirementId) {
    go(router, 'platform-overview');
    return;
  }
  await load();
  applyFocus();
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

onBeforeUnmount(clearFocus);
</script>

<template>
  <div ref="pageRoot" class="page" v-loading="loading">
    <div v-if="showMemoryReturn" class="deep-link-return">
      <el-button size="small" text type="primary" @click="backToMemory">← 返回记忆健康</el-button>
    </div>

    <div class="page-header">
      <div>
        <h2 class="page-title">需求详情与决定</h2>
        <div class="page-subtitle mono">{{ requirementId }}</div>
      </div>
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <div v-if="focusActive" class="deep-link-bar" role="status">
      <span class="deep-link-bar__text">{{ focusNotice }}</span>
      <span class="deep-link-bar__ops">
        <el-button v-if="focusTarget" size="small" @click="relocalize">再次定位</el-button>
        <el-button size="small" text @click="clearFocusState">清除定位</el-button>
      </span>
    </div>

    <EmptyState v-if="!loading && !requirement" description="需求不存在或加载失败" :height="'200px'">
      <el-button @click="go(router, 'platform-overview')">返回项目列表</el-button>
    </EmptyState>

    <template v-else-if="requirement">
      <!-- 原文置顶，不被摘要替代 -->
      <div
        class="panel original-panel"
        :class="{ 'is-deep-link-target': focusTarget === 'original' }"
        data-focus="original"
      >
        <div class="panel__head">
          <span class="panel__title">原始表达</span>
          <StatusTag group="requirement" :value="requirement.status" size="small" />
        </div>
        <div class="original-text">{{ requirement.raw_text }}</div>
        <div class="queue-item__meta" style="margin-top: 10px">
          <span class="muted">{{ requirement.author || '—' }}</span>
          <span class="muted">{{ formatTime(requirement.created_at) }}</span>
          <span class="muted">来源：{{ requirement.source_ref || '—' }}</span>
        </div>
        <div class="queue-item__meta" style="margin-top: 6px">
          <el-tag size="small" effect="plain" type="info">自报 {{ levelText(requirement.claimed_level) }}</el-tag>
          <el-tag size="small" effect="plain" type="info">最终 {{ levelText(requirement.final_level) }}</el-tag>
        </div>
        <el-alert
          v-if="levelMismatch"
          type="warning"
          :closable="false"
          show-icon
          style="margin-top: 10px"
          :title="`等级被调整：提交者自报 ${requirement.claimed_level}，最终 ${requirement.final_level}`"
        />
      </div>

      <!-- 记忆协同：接手人先看带出处的简报，再决定信不信、做什么 -->
      <MemoryBriefPanel :requirement-id="requirementId" />

      <el-row :gutter="16">
        <el-col :xs="24" :lg="14">
          <SuggestionCard
            class="card-gap"
            title="AI 评估建议，未生效"
            :loading="adviceLoading"
            :error="adviceError"
          >
            <template #actions>
              <el-button size="small" :loading="adviceLoading" @click="generateAdvice">
                生成评估建议
              </el-button>
              <el-button
                size="small"
                type="primary"
                plain
                :disabled="!advice"
                :loading="assessSubmitting"
                @click="adoptAdvice"
              >
                采纳为人工评估
              </el-button>
            </template>
            <template v-if="advice">
              <div class="row">
                <span>类型：<strong>{{ REQUIREMENT_KIND_TEXT[advice.draft.kind_confirmed] || advice.draft.kind_confirmed || '—' }}</strong></span>
                <span>建议等级：<strong>{{ levelText(advice.draft.assessed_level) }}</strong></span>
                <span>建议动作：{{ statusText('action', advice.draft.proposed_action) }}</span>
                <span>置信：{{ CONFIDENCE_TEXT[advice.draft.confidence] || advice.draft.confidence || '—' }}</span>
                <span class="muted mono">依据：</span><IdText :id="advice.suggestion.suggestion_id" muted />
              </div>
              <div v-if="advice.draft.related_item_ids.length" class="row">
                <span>依据条目：</span>
                <el-tag v-for="id in advice.draft.related_item_ids" :key="id" size="small" class="mono">
                  {{ id }}
                </el-tag>
              </div>
              <div v-if="(advice.draft.impact_modules || []).length">
                影响面：
                <el-tag
                  v-for="(one, index) in advice.draft.impact_modules"
                  :key="index"
                  size="small"
                  effect="plain"
                  style="margin-right: 6px"
                >
                  {{ one.type }}｜{{ one.ref }}
                </el-tag>
              </div>
              <div v-if="advice.draft.impact_summary">影响摘要：{{ advice.draft.impact_summary }}</div>
              <div v-if="(advice.draft.options || []).length">
                可选方案：
                <div v-for="(one, index) in advice.draft.options" :key="index" class="row">
                  <el-tag size="small" :type="one.recommended ? 'success' : 'info'">{{ one.name }}</el-tag>
                  <span class="muted">{{ one.tradeoff }}</span>
                </div>
              </div>
              <div v-if="(advice.draft.risks || []).length">
                风险：
                <div v-for="(one, index) in advice.draft.risks" :key="index" class="row">
                  <el-tag size="small" :type="RISK_TAG[one.level] || 'warning'" effect="plain">
                    {{ RISK_TEXT[one.level] || one.level }}
                  </el-tag>
                  <span>{{ one.text }}</span>
                </div>
              </div>
              <div v-if="(advice.draft.needs_people || []).length">
                需要谁参与：{{ advice.draft.needs_people.join('、') }}
              </div>
              <div v-if="(advice.draft.uncertainties || []).length">
                不确定项：{{ advice.draft.uncertainties.join('；') }}
              </div>
            </template>
            <div v-else class="muted">尚未生成建议。建议只是参考，采纳后会转成人工评估。</div>
          </SuggestionCard>

          <div
            class="panel"
            :class="{ 'is-deep-link-target': focusTarget === 'assessment' }"
            data-focus="assessment"
          >
            <div class="panel__head">
              <span class="panel__title">人工评估（已确认，生效）</span>
              <el-button size="small" type="primary" plain :loading="assessSubmitting" @click="submitAssessment">
                保存评估
              </el-button>
            </div>
            <el-form :model="assessForm" label-width="96px">
              <el-form-item label="评估等级">
                <el-select v-model="assessForm.assessed_level">
                  <el-option
                    v-for="value in OPTIONS.assessmentLevels"
                    :key="value"
                    :label="levelOption(value)"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="关联主干">
                <el-select v-model="assessForm.related_item_ids" multiple filterable style="width: 100%">
                  <el-option
                    v-for="option in relatedItemOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="影响摘要">
                <el-input v-model="assessForm.impact_summary" type="textarea" :rows="2" />
              </el-form-item>
              <el-form-item label="确认类型">
                <el-select v-model="assessForm.kind_confirmed" clearable placeholder="需求类型">
                  <el-option
                    v-for="value in OPTIONS.requirementKinds"
                    :key="value"
                    :label="REQUIREMENT_KIND_TEXT[value] || value"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="影响面">
                <el-input v-model="assessForm.impact_modules" type="textarea" :rows="2" placeholder="每行 type|ref|说明，type 取 module / contract / trunk" />
              </el-form-item>
              <el-form-item label="方案">
                <div style="width: 100%">
                  <div v-for="(one, index) in assessForm.options" :key="index" style="display: flex; gap: 8px; margin-bottom: 8px">
                    <el-input v-model="one.name" placeholder="方案名（至少一项为「不做」）" style="width: 180px" />
                    <el-input v-model="one.tradeoff" placeholder="代价 / 取舍" />
                    <el-checkbox v-model="one.recommended">推荐</el-checkbox>
                    <el-button text type="danger" @click="assessForm.options.splice(index, 1)">删除</el-button>
                  </div>
                  <el-button size="small" text @click="assessForm.options.push({ name: '', tradeoff: '', recommended: false })">
                    + 增加方案
                  </el-button>
                </div>
              </el-form-item>
              <el-form-item label="风险">
                <div style="width: 100%">
                  <div v-for="(one, index) in assessForm.risks" :key="index" style="display: flex; gap: 8px; margin-bottom: 8px">
                    <el-input v-model="one.text" placeholder="风险描述" />
                    <el-select v-model="one.level" style="width: 110px">
                      <el-option v-for="value in OPTIONS.confidenceLevels" :key="value" :label="value" :value="value" />
                    </el-select>
                    <el-button text type="danger" @click="assessForm.risks.splice(index, 1)">删除</el-button>
                  </div>
                  <el-button size="small" text @click="assessForm.risks.push({ text: '', level: 'medium' })">
                    + 增加风险
                  </el-button>
                </div>
              </el-form-item>
              <el-form-item label="置信">
                <el-select v-model="assessForm.confidence" style="width: 140px">
                  <el-option v-for="value in OPTIONS.confidenceLevels" :key="value" :label="CONFIDENCE_TEXT[value] || value" :value="value" />
                </el-select>
              </el-form-item>
              <el-form-item label="需要谁参与">
                <el-input v-model="assessForm.needs_people" placeholder="用逗号分隔，如 前端、数据、运维" />
              </el-form-item>
              <el-form-item label="不确定项">
                <el-input v-model="assessForm.uncertainties" type="textarea" :rows="2" placeholder="每行一条" />
              </el-form-item>
              <el-form-item label="评估人">
                <el-input v-model="assessForm.assessor_id" />
              </el-form-item>
            </el-form>
          </div>

          <div
            class="panel"
            :class="{ 'is-deep-link-target': focusTarget === 'decision' }"
            data-focus="decision"
          >
            <div class="panel__head">
              <span class="panel__title">决定（人确认后才生效）</span>
            </div>
            <el-form :model="decisionForm" label-width="96px">
              <el-form-item label="结论">
                <el-select v-model="decisionForm.conclusion">
                  <el-option
                    v-for="value in OPTIONS.conclusions"
                    :key="value"
                    :label="CONCLUSION_TEXT[value] || value"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item v-if="['accepted', 'relevelled'].includes(decisionForm.conclusion)" label="最终等级">
                <el-select v-model="decisionForm.final_level">
                  <el-option
                    v-for="value in OPTIONS.levels"
                    :key="value"
                    :label="levelOption(value)"
                    :value="value"
                  />
                </el-select>
              </el-form-item>
              <el-form-item label="确认人">
                <el-input v-model="decisionForm.confirmed_by" />
              </el-form-item>
              <el-form-item label="理由">
                <el-input v-model="decisionForm.reason" type="textarea" :rows="2" />
              </el-form-item>
            </el-form>
            <el-tooltip :disabled="decisionReady" :content="decisionHint" placement="top">
              <span>
                <el-button type="primary" :disabled="!decisionReady" :loading="decisionSubmitting" @click="submitDecision">
                  记录决定
                </el-button>
              </span>
            </el-tooltip>
            <span v-if="decisionHint" class="muted" style="margin-left: 8px">{{ decisionHint }}</span>
          </div>

          <div v-if="isDirection" class="panel">
            <div class="panel__head">
              <span class="panel__title">判断点（合理 / 不合理 / 未决）</span>
              <span>
                <el-button size="small" :loading="judgmentLoading" @click="generateJudgmentDraft">
                  AI 拆分
                </el-button>
                <el-button size="small" :loading="judgmentLoading" @click="addJudgmentRow">新增判断点</el-button>
              </span>
            </div>

            <div class="muted" style="margin-bottom: 8px">
              合理 {{ judgmentSummary.reasonable }} / 不合理 {{ judgmentSummary.unreasonable }} / 未决 {{ judgmentSummary.undecided }}
            </div>

            <div v-if="judgmentDraft" class="panel" style="margin-bottom: 10px">
              <div class="panel__head">
                <span class="panel__title">判断点草稿（未生效）</span>
                <el-button size="small" type="primary" plain :loading="judgmentAdopting" @click="adoptJudgmentDraft">
                  采纳为判断点
                </el-button>
              </div>
              <div v-for="(item, index) in judgmentDraft.draft.items" :key="index" class="plan-item">
                <div class="plan-item__head">
                  <strong>{{ item.text }}</strong>
                  <el-tag size="small" effect="plain" type="info">
                    {{ JUDGMENT_VERDICT_TEXT[item.verdict_tendency] || item.verdict_tendency }}
                  </el-tag>
                </div>
                <div v-if="item.reason" class="muted">理由：{{ item.reason }}</div>
                <div class="muted">原文：{{ item.source_quote }}</div>
              </div>
            </div>

            <EmptyState v-if="judgments.length === 0" description="无" :height="'80px'" />
            <div v-for="row in judgments" :key="row.judgment_id" class="plan-item">
              <div class="plan-item__head">
                <strong>{{ row.text }}</strong>
                <el-tag size="small" :type="JUDGMENT_VERDICT_TAG[row.verdict] || 'info'">
                  {{ JUDGMENT_VERDICT_TEXT[row.verdict] || row.verdict }}
                </el-tag>
              </div>
              <div v-if="row.reason" class="muted">理由：{{ row.reason }}　裁决人：{{ row.judged_by || '—' }}</div>
              <div style="margin-top: 6px">
                <el-button size="small" text type="primary" @click="openJudge(row)">裁决</el-button>
                <el-button size="small" text type="danger" @click="dropJudgment(row)">删除</el-button>
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">任务草稿（未生效，采纳后才创建并开放）</span>
              <div class="panel__actions">
                <el-button size="small" @click="openManualTask">手工建任务</el-button>
                <el-button size="small" :loading="planLoading" @click="generatePlan">生成任务草稿</el-button>
              </div>
            </div>
            <el-alert
              v-if="planError"
              type="error"
              :closable="false"
              show-icon
              :title="planError"
              style="margin-bottom: 10px"
            />
            <EmptyState v-if="!plan" description="尚未生成任务草稿" :height="'80px'" />
            <div v-else>
              <div v-for="group in planGroups" :key="group.concern" style="margin-bottom: 10px">
                <el-tag size="small" :type="TASK_CONCERN_TAG[group.concern] || 'info'">
                  {{ TASK_CONCERN_TEXT[group.concern] || group.concern }}
                </el-tag>
                <div v-for="(item, index) in group.items" :key="index" class="plan-item">
                  <div class="plan-item__head">
                    <strong>{{ item.purpose }}</strong>
                    <el-tag size="small" effect="plain" type="info">服务 {{ (item.serves_item_ids || []).join('，') || '探索任务' }}</el-tag>
                  </div>
                  <div class="muted">范围：{{ item.scope || '—' }}　非目标：{{ item.non_scope || '—' }}</div>
                  <ul class="done-list">
                    <li v-for="(done, i) in item.done_when || []" :key="i">{{ done }}</li>
                  </ul>
                  <div v-if="(item.cross_module_impacts || []).length" class="muted">
                    跨模块：{{ item.cross_module_impacts.map((one) => `${one.module}（${one.why || '未说明'}）`).join('；') }}
                  </div>
                </div>
              </div>
              <el-alert
                v-if="coverage && coverage.missing && coverage.missing.length"
                type="warning"
                :closable="false"
                show-icon
                :title="`缺少关注点：${coverage.missing.map((one) => TASK_CONCERN_TEXT[one] || one).join('、')}`"
                style="margin-bottom: 10px"
              />
              <el-button type="primary" plain :loading="planAdopting" @click="adoptPlan">
                采纳并创建任务
              </el-button>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">契约编排建议（未生效）</span>
              <span>
                <el-select
                  v-model="orchestrationForm.workflow_template_id"
                  placeholder="编排模板（默认 contract-first-api）"
                  clearable
                  size="small"
                  style="width: 220px; margin-right: 8px"
                >
                  <el-option
                    v-for="item in workflowOptions"
                    :key="item.template_id"
                    :label="item.name"
                    :value="item.template_id"
                  />
                </el-select>
                <el-button size="small" :loading="orchestrationLoading" @click="generateOrchestration">
                  生成编排建议
                </el-button>
              </span>
            </div>
            <el-alert
              v-if="orchestrationError"
              type="error"
              :closable="false"
              show-icon
              :title="orchestrationError"
              style="margin-bottom: 10px"
            />
            <EmptyState v-if="!orchestration" description="尚未生成契约编排建议" :height="'80px'" />
            <div v-else>
              <div class="row">
                <el-tag size="small" type="info">
                  模板：{{ orchestration.draft.workflow_template_id || orchestration.draft.workflow_template?.name || '—' }}
                </el-tag>
                <el-tag v-if="!orchestrationAdoptable" size="small" type="danger">存在 must 违规，不可采纳</el-tag>
                <el-tag v-else size="small" type="success">可采纳</el-tag>
                <IdText :id="orchestration.suggestion.suggestion_id" muted />
              </div>

              <div v-if="orchestrationChecks.length" class="orchestration-checks">
                <div v-for="group in orchestrationChecks" :key="group.severity" class="check-group">
                  <el-tag
                    size="small"
                    :type="group.severity === 'must' ? 'danger' : (group.severity === 'should' ? 'warning' : 'info')"
                  >
                    {{ group.severity }}
                  </el-tag>
                  <ul>
                    <li v-for="(check, index) in group.items" :key="index">
                      {{ check.rule_key || check.key || '规则' }}：{{ check.reason || check.message }}
                      <span v-if="check.result" class="muted">（{{ check.result }}）</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div class="muted">
                契约接口：
                <span class="mono">
                  {{ Object.keys(orchestration.draft.api_contract_draft?.paths || {}).join('，') || '—' }}
                </span>
              </div>

              <div v-for="(task, index) in orchestration.draft.tasks || []" :key="index" class="plan-item">
                <div class="plan-item__head">
                  <strong>{{ task.node_key }} · {{ task.purpose }}</strong>
                  <el-tag size="small" effect="plain" type="info">
                    依赖 {{ (task.depends_on_node_keys || []).join('，') || '无' }}
                  </el-tag>
                </div>
                <div class="muted">
                  服务 {{ (task.serves_item_ids || []).join('，') || '—' }}
                  　产物 {{ (task.expected_outputs || []).join('，') || '—' }}
                </div>
                <ul class="done-list">
                  <li v-for="(done, i) in task.done_when || []" :key="i">{{ done }}</li>
                </ul>
              </div>

              <div v-if="(orchestration.draft.uncertainties || []).length" class="muted">
                未决项：{{ orchestration.draft.uncertainties.join('；') }}
              </div>

              <el-form inline size="small" style="margin-top: 8px">
                <el-form-item label="契约名称">
                  <el-input v-model="orchestrationForm.contract_name" style="width: 220px" />
                </el-form-item>
                <el-form-item label="采纳人">
                  <el-input v-model="orchestrationForm.created_by" placeholder="可选" style="width: 140px" />
                </el-form-item>
              </el-form>
              <el-tooltip
                :disabled="orchestrationAdoptable"
                content="存在 must 违规或未决项，需先修复或补充信息"
              >
                <span>
                  <el-button
                    type="primary"
                    plain
                    :disabled="!orchestrationAdoptable"
                    :loading="orchestrationAdopting"
                    @click="adoptOrchestration"
                  >
                    采纳（创建契约草稿与任务）
                  </el-button>
                </span>
              </el-tooltip>
            </div>
          </div>
        </el-col>

        <el-col :xs="24" :lg="10">
          <div
            class="panel"
            :class="{ 'is-deep-link-target': focusTarget === 'tasks' }"
            data-focus="tasks"
          >
            <div class="panel__head">
              <span class="panel__title">处理安排（{{ tasks.length }}）</span>
            </div>
            <div class="muted" style="margin-bottom: 8px">
              需求不一定要改代码：可以拆成任务，也可以只补文档/数据，或者直接关闭。
            </div>
            <EmptyState v-if="tasks.length === 0" description="尚未安排处理" :height="'100px'" />
            <div
              v-for="task in tasks"
              :key="task.task_id"
              class="queue-item clickable"
              @click="openTask(task)"
            >
              <div class="queue-item__title">{{ task.purpose }}</div>
              <div class="queue-item__meta">
                <StatusTag group="task" :value="task.status" size="small" />
                <el-tag size="small" :type="TASK_CONCERN_TAG[task.concern] || 'info'">
                  {{ TASK_CONCERN_TEXT[task.concern] || task.concern }}
                </el-tag>
                <span class="muted">服务 {{ (task.serves_item_ids || []).length }} 条主干</span>
              </div>
              <ul class="done-list">
                <li v-for="(done, i) in task.done_when || []" :key="i">{{ done }}</li>
              </ul>
            </div>
          </div>

          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">评估与决定记录</span>
            </div>
            <el-timeline>
              <el-timeline-item
                v-for="item in assessments"
                :key="item.assessment_id"
                :timestamp="formatTime(item.created_at)"
                placement="top"
              >
                <div class="event-head">
                  <el-tag size="small" effect="plain" type="warning">{{ item.assessor_type }}</el-tag>
                  <strong>{{ levelText(item.assessed_level) }}</strong>
                  <span v-if="item.kind_confirmed" class="muted">{{ REQUIREMENT_KIND_TEXT[item.kind_confirmed] || item.kind_confirmed }}</span>
                  <span class="muted">建议 {{ statusText('action', item.proposed_action) }}</span>
                  <span v-if="item.confidence" class="muted">置信 {{ CONFIDENCE_TEXT[item.confidence] || item.confidence }}</span>
                </div>
                <div v-if="item.impact_summary" class="muted">{{ item.impact_summary }}</div>
                <div v-if="(item.options || []).length" class="muted">
                  方案：{{ item.options.map((one) => `${one.name}（${one.tradeoff}）`).join('；') }}
                </div>
                <div v-if="(item.risks || []).length" class="muted">
                  风险：{{ item.risks.map((one) => `${one.text}［${one.level}］`).join('；') }}
                </div>
                <div v-if="(item.needs_people || []).length" class="muted">
                  需要谁参与：{{ item.needs_people.join('、') }}
                </div>
              </el-timeline-item>
              <el-timeline-item
                v-for="item in decisions"
                :key="item.decision_id"
                :timestamp="formatTime(item.confirmed_at)"
                placement="top"
              >
                <div class="event-head">
                  <strong>{{ CONCLUSION_TEXT[item.conclusion] || item.conclusion }}</strong>
                  <span v-if="item.final_level" class="muted">最终 {{ levelText(item.final_level) }}</span>
                  <span class="muted">{{ item.confirmed_by }}</span>
                </div>
                <div v-if="item.reason" class="muted">{{ item.reason }}</div>
              </el-timeline-item>
            </el-timeline>
            <el-empty v-if="!assessments.length && !decisions.length" description="暂无记录" :image-size="60" />
          </div>
        </el-col>
      </el-row>
    </template>

    <el-dialog v-model="judgeDialog" title="裁决判断点" width="520px">
      <el-form label-width="88px">
        <el-form-item label="裁决">
          <el-select v-model="judgeForm.verdict" style="width: 100%">
            <el-option label="合理" value="reasonable" />
            <el-option label="不合理" value="unreasonable" />
          </el-select>
        </el-form-item>
        <el-form-item label="理由">
          <el-input v-model="judgeForm.reason" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="裁决人">
          <el-input v-model="judgeForm.judged_by" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="judgeDialog = false">取消</el-button>
        <el-button type="primary" @click="submitJudge">确认裁决</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.original-text {
  font-size: 15px;
  line-height: 1.8;
  color: var(--sap-text);
}

.plan-item {
  border: 1px solid var(--sap-border-soft);
  border-radius: 6px;
  padding: 10px;
  margin-bottom: 10px;
}

.plan-item__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.done-list {
  margin: 6px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--sap-text-secondary);
}

.done-list li {
  margin-bottom: 2px;
}

/* 深链定位（P2-spec §3）：过渡用于高亮类名移除后的 300ms 淡出 */
.panel {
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
