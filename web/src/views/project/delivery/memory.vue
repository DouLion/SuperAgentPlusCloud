<script setup>
// P1 Memory Panel（docs/p1/P1-brief.md §4/§6，docs/p1/P1-spec.md §4）：
// 只读展示 docs/memory-layers.json 的分层与读取场景，以及本项目记忆健康与质量缺口。
// 层数、名称、顺序全部由 registry 驱动（可 5 / 7 / 9 层），前端不硬编码层数。
// 只读：不写 Center，不调用 EntireContext / MPAC；缺口深链走后端返回的 href。
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import { hrefToPath, shortId8 } from '../../../nav.js';
import { copyText } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';

const route = useRoute();
const router = useRouter();

/** 项目 ID 来自路由：/project/:id/memory 深链可直接刷新。 */
const projectId = computed(() => String(route.params?.id || ''));

const loading = ref(false);
const registry = ref(null);
const health = ref(null);
const layersError = ref('');
const healthError = ref('');
const issue = ref(readIssueFromUrl());

function readIssueFromUrl() {
  const value = route.query?.issue;
  if (Array.isArray(value)) return String(value[0] ?? '');
  return String(value ?? '');
}

// ── registry：分层与读取场景 ────────────────────────────────────────────────
const layers = computed(() => {
  const list = Array.isArray(registry.value?.layers) ? registry.value.layers : [];
  return [...list].sort((left, right) => (left?.order ?? 0) - (right?.order ?? 0));
});
const readProfiles = computed(() => (
  Array.isArray(registry.value?.read_profiles) ? registry.value.read_profiles : []
));
const invariants = computed(() => (
  registry.value?.invariants && typeof registry.value.invariants === 'object'
    ? registry.value.invariants
    : {}
));

const layerLabels = computed(() => {
  const map = Object.create(null);
  for (const layer of layers.value) {
    if (layer && layer.id) map[layer.id] = layer.label || layer.id;
  }
  return map;
});

function labelOf(id) {
  return layerLabels.value[id] || id || '—';
}

// ── health：质量数字与缺口 ─────────────────────────────────────────────────
const quality = computed(() => (
  health.value?.quality && typeof health.value.quality === 'object' ? health.value.quality : {}
));
const definitions = computed(() => (
  health.value?.quality_definitions && typeof health.value.quality_definitions === 'object'
    ? health.value.quality_definitions
    : {}
));
const ratios = computed(() => (
  health.value?.ratios && typeof health.value.ratios === 'object' ? health.value.ratios : {}
));
const gaps = computed(() => (Array.isArray(health.value?.gaps) ? health.value.gaps : []));
const gapsTotal = computed(() => (
  typeof health.value?.gaps_total === 'number' ? health.value.gaps_total : gaps.value.length
));
const gapsTruncated = computed(() => Boolean(health.value?.gaps_truncated));
const profile = computed(() => registry.value?.profile || health.value?.profile || '—');
const layerCount = computed(() => (
  typeof health.value?.layer_count === 'number' ? health.value.layer_count : layers.value.length
));

/** 8 个质量数字：0 显示 0；口径来自 quality_definitions，作为提示。 */
const QUALITY_FIELDS = [
  { key: 'active_trunk', title: 'active 主干', hint: '已生效的记忆骨架' },
  {
    key: 'missing_rationale', title: '缺理由', hint: 'active 主干缺 rationale', gap: true,
    ratio: 'missing_rationale_ratio', ratioLabel: '占 active 主干',
  },
  {
    key: 'missing_sources', title: '缺来源', hint: 'active 主干 source_refs 为空', gap: true,
    ratio: 'missing_sources_ratio', ratioLabel: '占 active 主干',
  },
  {
    key: 'proposed_trunk', title: '建议态主干', hint: 'proposed，尚未生效', gap: true,
    ratio: 'proposed_trunk_ratio', ratioLabel: '占主干（active+proposed）',
  },
  { key: 'active_conventions', title: 'active 约定', hint: '生效中的约定包' },
  { key: 'published_artifacts', title: '已发布制品', hint: 'published 状态的制品' },
  {
    key: 'open_tasks', title: '开放任务', hint: 'draft / open / claimed / rework', gap: true,
    ratio: 'open_task_ratio', ratioLabel: '占任务总数',
  },
  {
    key: 'submitted_tasks', title: '待评审任务', hint: 'submitted，等待评审', gap: true,
    ratio: 'submitted_task_ratio', ratioLabel: '占任务总数',
  },
];

function valueText(key) {
  const value = quality.value[key];
  if (value === undefined || value === null) return '—';
  return String(value);
}

/** 比例：分母为 0 时后端返回 null，前端显示 —，不显示 0%。 */
function ratioText(key) {
  const value = ratios.value[key];
  if (value === null || value === undefined) return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${(number * 100).toFixed(1)}%`;
}

const metrics = computed(() => QUALITY_FIELDS.map((field) => {
  const count = Number(quality.value[field.key] || 0);
  return {
    ...field,
    value: valueText(field.key),
    definition: definitions.value[field.key] || field.hint,
    ratioText: field.ratio ? ratioText(field.ratio) : '',
    tone: field.gap && count > 0 ? 'warning' : 'default',
  };
}));

// ── 缺口列表 ───────────────────────────────────────────────────────────────
const ISSUE_TEXT = {
  missing_rationale: '缺理由',
  missing_sources: '缺来源',
  open_task: '开放任务',
  proposed_trunk: '建议态主干',
  requirement_no_decision: '需求长期无决定',
  submitted_task: '待评审任务',
  task_no_done_when: '缺完成条件',
};

const ISSUE_TYPE = {
  missing_rationale: 'warning',
  missing_sources: 'warning',
  open_task: 'info',
  proposed_trunk: 'warning',
  requirement_no_decision: 'danger',
  submitted_task: 'primary',
  task_no_done_when: 'danger',
};

const KIND_TEXT = { trunk: '主干', requirement: '需求', task: '任务' };

function issueText(value) {
  return ISSUE_TEXT[value] || value || '—';
}

function issueType(value) {
  return ISSUE_TYPE[value] || 'info';
}

/** 筛选项来自 gaps 实际出现的枚举值，不硬编码（P1-spec AC-MP-G4-1）。 */
const issueOptions = computed(() => {
  const counts = new Map();
  for (const gap of gaps.value) {
    const key = gap?.issue || '';
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([value, count]) => ({ value, label: `${issueText(value)}（${count}）` }));
});

const filteredGaps = computed(() => {
  if (!issue.value) return gaps.value;
  return gaps.value.filter((gap) => gap?.issue === issue.value);
});

const hiddenGapCount = computed(() => Math.max(gapsTotal.value - gaps.value.length, 0));

function onIssueChange(value) {
  issue.value = value || '';
  const query = { ...route.query };
  if (issue.value) query.issue = issue.value;
  else delete query.issue;
  router.replace({ query });
}

/** 缺口深链：优先用后端 href（/sap-cloud/project/:id/trunk?item=...&quality=gap）。 */
function gapTarget(gap) {
  const path = hrefToPath(gap?.href);
  if (path) {
    const [pathname, search] = path.split('?');
    const query = {};
    if (search) {
      for (const [key, value] of new URLSearchParams(search)) query[key] = value;
    }
    return { path: pathname, query };
  }
  const id = gap?.project_id || projectId.value;
  if (!id) return null;
  if (gap?.kind === 'trunk') {
    return { name: 'trunk', params: { id }, query: { item: gap.id, quality: 'gap' } };
  }
  if (gap?.kind === 'requirement') {
    return { name: 'requirement-detail', params: { id, requirementId: gap.id }, query: { focus: 'decision', from: 'memory' } };
  }
  if (gap?.kind === 'task') {
    return { name: 'task-detail', params: { id, taskId: gap.id }, query: { focus: 'done_when', from: 'memory' } };
  }
  return { name: 'memory', params: { id } };
}

function openGap(gap) {
  const target = gapTarget(gap);
  if (!target) return;
  try {
    sessionStorage.setItem('sap.memoryReturn', gap?.project_id || projectId.value || '');
  } catch {
    // 隐私模式下不可写，忽略即可。
  }
  if (!target.query?.from) {
    target.query = { ...(target.query || {}), from: 'memory' };
  }
  router.push(target);
}

// ── 展示辅助 ───────────────────────────────────────────────────────────────
const FAILURE_TEXT = { block: '阻断', degrade: '降级', skip: '跳过' };
const OWNER_TEXT = {
  human: '人',
  agent: 'Agent',
  'agent/human': 'Agent / 人',
  'human/rule': '人 / 规则',
  system: '系统',
};

function scopeText(list) {
  return Array.isArray(list) && list.length ? list.join('、') : '不限';
}

function limitText(value) {
  return typeof value === 'number' ? `≤ ${value}` : '不限';
}

function filtersText(list) {
  return Array.isArray(list) && list.length ? `默认过滤：${list.join('、')}` : '';
}

function failureText(value) {
  return FAILURE_TEXT[value] || value || '—';
}

function ownerText(value) {
  return OWNER_TEXT[value] || value || '—';
}

async function copyLink() {
  const ok = await copyText(window.location.href);
  ElMessage[ok ? 'success' : 'error'](ok ? '深链已复制' : '复制失败，请手动复制地址栏');
}

function registryMessage(err) {
  if (err?.code === 'MEMORY_REGISTRY_MISSING') {
    return '记忆分层注册表缺失：后端找不到 docs/memory-layers.json';
  }
  return errorMessage(err, '加载记忆分层失败');
}

/** 两个请求独立失败：registry 缺失不该让项目记忆健康一起消失。 */
async function load() {
  const id = projectId.value;
  if (!id) return;
  loading.value = true;
  layersError.value = '';
  healthError.value = '';
  const [registryResult, healthResult] = await Promise.allSettled([
    api.getMemoryLayers(),
    api.getMemoryHealth({ project_id: id }),
  ]);
  if (registryResult.status === 'fulfilled') {
    registry.value = registryResult.value;
  } else {
    registry.value = null;
    layersError.value = registryMessage(registryResult.reason);
  }
  if (healthResult.status === 'fulfilled') {
    health.value = healthResult.value;
  } else {
    health.value = null;
    healthError.value = errorMessage(healthResult.reason, '加载记忆健康失败');
  }
  loading.value = false;
  await loadManage();
}

watch(() => route.query.issue, () => {
  issue.value = readIssueFromUrl();
});

// ── 管理面：分层总览 / 缺口处理 / 保留策略 / 导出与归档 ────────────────────────
const overview = ref(null);
const overviewError = ref('');
const policyRows = ref([]);
const fillDialog = ref(false);
const fillSubmitting = ref(false);
const fillForm = reactive({ item_id: '', rationale: '', source_refs: '' });
const archiving = ref(false);
const archiveResult = ref(null);

/** 主干类的缺口才能在页面上补理由/补来源；其余（任务/需求）走各自工作台。 */
const TRUNK_GAP_ISSUES = ['missing_rationale', 'missing_sources', 'proposed_trunk'];

function canFillGap(row) {
  return row?.kind === 'trunk' && TRUNK_GAP_ISSUES.includes(row.issue);
}

function openFill(row) {
  Object.assign(fillForm, { item_id: row.id, rationale: '', source_refs: '' });
  fillDialog.value = true;
}

async function submitFill() {
  if (!fillForm.rationale.trim() && !fillForm.source_refs.trim()) {
    ElMessage.warning('理由与来源至少填一项');
    return;
  }
  fillSubmitting.value = true;
  try {
    await api.fillMemoryGap({
      item_id: fillForm.item_id,
      rationale: fillForm.rationale.trim() || undefined,
      source_refs: fillForm.source_refs.trim() || undefined,
    });
    ElMessage.success('已补齐');
    fillDialog.value = false;
    await load();
    await loadManage();
  } catch (err) {
    ElMessage.error(errorMessage(err, '补齐失败'));
  } finally {
    fillSubmitting.value = false;
  }
}

async function supersedeGap(row) {
  try {
    await ElMessageBox.confirm(
      `把「${row.title || row.id}」标记为已被替代？历史保留，但不再作为当前上下文。`,
      '标记过期',
      { type: 'warning', confirmButtonText: '标记', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  try {
    await api.supersedeMemoryItem({ item_id: row.id, reason: '记忆健康页标记过期' });
    ElMessage.success('已标记 superseded');
    await load();
    await loadManage();
  } catch (err) {
    ElMessage.error(errorMessage(err, '标记失败'));
  }
}

async function loadManage() {
  const id = projectId.value;
  if (!id) return;
  const [overviewResult, policyResult] = await Promise.allSettled([
    api.getMemoryOverview({ project_id: id }),
    api.getMemoryPolicy({ project_id: id }),
  ]);
  if (overviewResult.status === 'fulfilled') {
    overview.value = overviewResult.value;
    overviewError.value = '';
  } else {
    overview.value = null;
    overviewError.value = errorMessage(overviewResult.reason, '加载分层总览失败');
  }
  policyRows.value = policyResult.status === 'fulfilled' ? (policyResult.value?.policy ?? []) : [];
}

/** 分层总览与 registry 合并：registry 给层定义，overview 给存量与策略。 */
const layerRows = computed(() => {
  const stats = new Map((overview.value?.layers ?? []).map((one) => [one.id, one]));
  return layers.value.map((layer) => ({ ...layer, ...(stats.get(layer.id) ?? {}) }));
});

function policyOf(layerId) {
  return policyRows.value.find((one) => one.layer_id === layerId) ?? null;
}

const policyDialog = ref(false);
const policySubmitting = ref(false);
const policyForm = reactive({
  layer_id: '',
  retention: '',
  archive_after_days: null,
  keep_count: null,
  note: '',
});

function openPolicy(layer) {
  const current = policyOf(layer.id);
  Object.assign(policyForm, {
    layer_id: layer.id,
    retention: current?.retention || layer.retention || '',
    archive_after_days: current?.archive_after_days ?? null,
    keep_count: current?.keep_count ?? null,
    note: current?.note || '',
  });
  policyDialog.value = true;
}

async function submitPolicy() {
  if (!policyForm.retention.trim()) {
    ElMessage.warning('请填写保留策略');
    return;
  }
  policySubmitting.value = true;
  try {
    await api.setMemoryPolicy({
      project_id: projectId.value,
      layer_id: policyForm.layer_id,
      retention: policyForm.retention.trim(),
      archive_after_days: policyForm.archive_after_days ?? null,
      keep_count: policyForm.keep_count ?? null,
      note: policyForm.note.trim() || undefined,
    });
    ElMessage.success('保留策略已保存');
    policyDialog.value = false;
    await loadManage();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    policySubmitting.value = false;
  }
}

async function exportMemoryFile() {
  try {
    const data = await api.exportMemory({ project_id: projectId.value });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `memory-${projectId.value}-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    ElMessage.success('已导出');
  } catch (err) {
    ElMessage.error(errorMessage(err, '导出失败'));
  }
}

async function runArchive(dryRun) {
  archiving.value = true;
  archiveResult.value = null;
  try {
    const result = await api.archiveMemory({
      project_id: projectId.value,
      layer_id: 'authority',
      dry_run: dryRun,
    });
    archiveResult.value = result;
    if (!dryRun) {
      ElMessage.success(`已归档 ${result.archived ?? 0} 条`);
      await load();
      await loadManage();
    }
  } catch (err) {
    ElMessage.error(errorMessage(err, '归档失败'));
  } finally {
    archiving.value = false;
  }
}

watch(projectId, load);

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">记忆健康</h2>
        <div class="page-subtitle">
          <span v-if="projectId" class="mono" :title="projectId">{{ shortId8(projectId) }}</span>
          <span v-if="profile"> · profile {{ profile }}</span>
          <span> · {{ layerCount }} 层</span>
          <span v-if="health?.generated_at"> · 生成于 {{ formatTime(health.generated_at) }}</span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button size="small" @click="copyLink">复制深链</el-button>
        <el-button size="small" @click="load">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="layersError"
      type="error"
      show-icon
      :closable="false"
      :title="layersError"
      class="card-gap"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="load">重试</el-button>
      </template>
    </el-alert>

    <el-alert
      v-if="healthError"
      type="error"
      show-icon
      :closable="false"
      :title="healthError"
      class="card-gap"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="load">重试</el-button>
      </template>
    </el-alert>

    <el-alert v-if="registry" type="info" show-icon :closable="false" class="card-gap">
      <template #title>
        层数、名称、顺序由 <span class="mono">docs/memory-layers.json</span> 决定：当前 profile
        <strong>{{ profile }}</strong> 共 <strong>{{ layerCount }}</strong> 层（registry 驱动，可 5 / 7 / 9 层）。
      </template>
      <div class="muted">
        来源：Center <span class="mono">GET /sap-cloud/api/memory/layers</span>；本页只读，不写 Center，也不调用
        EntireContext / MPAC。
      </div>
    </el-alert>

    <el-alert
      v-if="health"
      :type="gapsTotal > 0 ? 'warning' : 'success'"
      show-icon
      :closable="false"
      :title="gapsTotal > 0 ? `${gapsTotal} 处记忆缺口` : '记忆结构完整'"
      class="card-gap"
    />

    <!-- 管理面：看（分层存量/更新/缺口）→ 改（补理由/补来源/标记过期）→ 管（保留策略/导出/归档） -->
    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">分层总览（可管理 {{ overview?.totals?.manageable_layers ?? '—' }} / {{ overview?.totals?.layers ?? '—' }} 层）</span>
        <span class="panel__count">
          存量 {{ overview?.totals?.items ?? '—' }} 条 · 缺口 {{ overview?.totals?.gaps ?? '—' }} 处 ·
          外部存储 {{ overview?.totals?.external_layers ?? '—' }} 层
        </span>
      </div>
      <el-alert
        v-if="overviewError"
        type="error"
        show-icon
        :closable="false"
        :title="overviewError"
        style="margin-bottom: 10px"
      />
      <el-alert
        v-else-if="overview"
        type="info"
        show-icon
        :closable="false"
        style="margin-bottom: 10px"
      >
        <template #title>
          Center 只能管 center-api 落点的层（L4 领域 / L5 权威 / L6 反馈 / L7 团队约定）；
          Git、会话、MPAC、EntireContext、证据层只登记策略，写入仍走各自入口（MCP / Git）。
        </template>
      </el-alert>
      <el-table v-if="layerRows.length" :data="layerRows" size="small" border>
        <el-table-column label="层" min-width="200">
          <template #default="{ row }">
            <div class="layer-name">{{ row.label || row.id }}</div>
            <div class="muted mono">{{ row.id }} · {{ row.storage || '—' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="存量" width="90" align="right">
          <template #default="{ row }">
            <span v-if="row.manageable">{{ row.count ?? 0 }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="最后更新" min-width="150">
          <template #default="{ row }">
            <span v-if="row.last_updated">{{ formatTime(row.last_updated) }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="缺口" width="80" align="right">
          <template #default="{ row }">
            <el-tag v-if="row.gaps" size="small" type="warning" effect="light">{{ row.gaps }}</el-tag>
            <span v-else class="muted">0</span>
          </template>
        </el-table-column>
        <el-table-column label="保留策略" min-width="200">
          <template #default="{ row }">
            <div>{{ row.retention || '—' }}</div>
            <div class="muted">
              {{ row.retention_source === 'project' ? '本项目覆盖' : 'registry 默认' }}
              <span v-if="row.archive_after_days"> · 超 {{ row.archive_after_days }} 天可归档</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="管理" width="110">
          <template #default="{ row }">
            <el-tag v-if="row.manageable" size="small" type="success" effect="plain">可管</el-tag>
            <el-tag v-else size="small" effect="plain">外部</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="muted" style="padding: 8px 2px">暂无分层总览数据</div>
    </div>

    <EmptyState
      v-if="!loading && !health && !healthError"
      description="暂无记忆健康数据"
      :height="'180px'"
    />

    <template v-else>
      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">记忆健康指标</span>
          <span class="panel__count">悬停看口径；比例分母为 0 时显示 —</span>
        </div>
        <div class="metric-grid">
          <div
            v-for="metric in metrics"
            :key="metric.key"
            class="metric-card"
            :title="metric.definition"
          >
            <div class="metric-card__label">
              <el-tooltip :content="metric.definition" placement="top">
                <span class="metric-card__label-text">{{ metric.title }}</span>
              </el-tooltip>
            </div>
            <div
              class="metric-card__value"
              :class="{ 'is-warning': metric.tone === 'warning' }"
            >
              {{ metric.value }}
            </div>
            <div v-if="metric.ratioText" class="muted" style="margin-top: 4px">
              {{ metric.ratioLabel }} {{ metric.ratioText }}
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">记忆分层（{{ layers.length }} 层）</span>
          <span class="panel__count">层名 / 类型 / 存储 / 写入 / 读取 / 边界 / 失效</span>
        </div>
        <el-table v-if="layers.length" :data="layers" size="small" border>
          <el-table-column label="层" min-width="190">
            <template #default="{ row }">
              <div class="layer-name">{{ row.label || row.id }}</div>
              <div class="muted mono">{{ row.id }}</div>
              <div class="tag-row">
                <el-tag size="small" :type="row.required ? 'info' : 'warning'" effect="plain">
                  {{ row.required ? '必需' : '可选' }}
                </el-tag>
                <el-tag size="small" effect="plain">{{ row.authority || '—' }}</el-tag>
                <el-tag size="small" effect="plain">{{ row.persistence || '—' }}</el-tag>
                <el-tag size="small" :type="row.mutable ? 'warning' : 'info'" effect="plain">
                  {{ row.mutable ? '可改' : '不可改' }}
                </el-tag>
                <el-tag size="small" :type="row.cross_project ? 'success' : 'info'" effect="plain">
                  {{ row.cross_project ? '跨项目' : '仅本项目' }}
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="类型 / 存储" min-width="140">
            <template #default="{ row }">
              <div>{{ row.kind || '—' }}</div>
              <div class="muted mono">{{ row.storage || '—' }}</div>
            </template>
          </el-table-column>
          <el-table-column label="写入" min-width="190">
            <template #default="{ row }">
              <div>{{ row.write?.when || '—' }}</div>
              <div class="muted">{{ row.write?.mechanism || '—' }}</div>
              <div class="muted">写入方：{{ ownerText(row.write?.owner) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="读取" min-width="180">
            <template #default="{ row }">
              <div>{{ row.read?.when || '—' }}</div>
              <div class="muted">范围：{{ scopeText(row.read?.scope) }}</div>
              <div class="muted">预算：{{ limitText(row.read?.limit) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="边界" min-width="170">
            <template #default="{ row }">
              <div>{{ scopeText(row.read?.scope) }}</div>
              <div class="muted">{{ limitText(row.read?.limit) }}</div>
              <div class="muted">{{ filtersText(row.read?.default_filters) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="失效" min-width="160">
            <template #default="{ row }">
              <div>{{ row.retention || '—' }}</div>
              <div class="muted">失败：{{ failureText(row.failure_mode) }}</div>
            </template>
          </el-table-column>
        </el-table>
        <div v-else class="muted" style="padding: 8px 2px">registry 未返回分层</div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">读取场景（{{ readProfiles.length }}）</span>
          <span class="panel__count">按需层用虚线徽标区分</span>
        </div>
        <el-table v-if="readProfiles.length" :data="readProfiles" size="small" border>
          <el-table-column label="场景" min-width="180">
            <template #default="{ row }">
              <div>{{ row.label || row.id }}</div>
              <div class="muted mono">{{ row.id }}</div>
            </template>
          </el-table-column>
          <el-table-column label="必读层" min-width="300">
            <template #default="{ row }">
              <div class="tag-row">
                <el-tag
                  v-for="id in row.layers || []"
                  :key="`required-${id}`"
                  size="small"
                  type="primary"
                  effect="light"
                >
                  {{ labelOf(id) }}
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="按需层" min-width="260">
            <template #default="{ row }">
              <div class="tag-row">
                <el-tag
                  v-for="id in row.optional_layers || []"
                  :key="`optional-${id}`"
                  size="small"
                  effect="plain"
                  class="optional-tag"
                >
                  {{ labelOf(id) }}
                </el-tag>
                <span v-if="!(row.optional_layers || []).length" class="muted">无</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="说明" min-width="240">
            <template #default="{ row }">{{ row.note || '—' }}</template>
          </el-table-column>
        </el-table>
        <div v-else class="muted" style="padding: 8px 2px">registry 未返回读取场景</div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">读取预算（invariants）</span>
          <span class="panel__count">来自 registry，不硬编码</span>
        </div>
        <div class="tag-row">
          <el-tag size="small" effect="plain">决策 ≤ {{ invariants.max_decision_items ?? '—' }}</el-tag>
          <el-tag size="small" effect="plain">协作 ≤ {{ invariants.max_coordination_items ?? '—' }}</el-tag>
          <el-tag size="small" effect="plain">权威 ≤ {{ invariants.max_authority_items ?? '—' }}</el-tag>
          <el-tag size="small" effect="plain">检索 ≤ {{ invariants.max_search_hits ?? '—' }}</el-tag>
          <el-tag size="small" effect="plain">
            单次文本 ≤ {{ invariants.max_text_chars ?? '—' }} 字符
          </el-tag>
          <el-tag size="small" effect="plain">
            默认只看 active：{{ invariants.default_fresh_only ? '是' : '否' }}
          </el-tag>
          <el-tag size="small" effect="plain">
            默认跨项目：{{ invariants.default_cross_project ? '是' : '否' }}
          </el-tag>
        </div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">质量缺口（{{ filteredGaps.length }} / {{ gapsTotal }}）</span>
          <span class="panel__count">按 issue、id 升序；最多 50 条</span>
        </div>

        <div class="toolbar">
          <el-select
            :model-value="issue"
            clearable
            placeholder="按 issue 筛选"
            style="width: 220px"
            @update:model-value="onIssueChange"
          >
            <el-option
              v-for="option in issueOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
          <span v-if="issue" class="muted">当前筛选：{{ issueText(issue) }}</span>
          <span class="muted">深链参数 ?issue={{ issue || '（空）' }}</span>
        </div>

        <el-alert
          v-if="gapsTruncated"
          type="warning"
          show-icon
          :closable="false"
          :title="`还有 ${hiddenGapCount} 处缺口未显示（单次上限 50 条）：可按 issue 筛选查看`"
          style="margin-bottom: 10px"
        />

        <el-table
          v-if="filteredGaps.length"
          :data="filteredGaps"
          size="small"
          border
          class="clickable"
          @row-click="openGap"
        >
          <el-table-column label="issue" min-width="170">
            <template #default="{ row }">
              <el-tag size="small" :type="issueType(row.issue)" effect="light">
                {{ issueText(row.issue) }}
              </el-tag>
              <div class="muted mono">{{ row.issue }}</div>
            </template>
          </el-table-column>
          <el-table-column label="缺口" min-width="300">
            <template #default="{ row }">
              <div>{{ row.title || '（无标题）' }}</div>
              <div class="muted">
                {{ KIND_TEXT[row.kind] || row.kind || '—' }}
                <span class="mono">{{ shortId8(row.id) }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="项目" min-width="130">
            <template #default="{ row }">
              <span class="mono" :title="row.project_id">{{ shortId8(row.project_id) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="时间" min-width="150">
            <template #default="{ row }">{{ formatTime(row.detected_at) }}</template>
          </el-table-column>
          <el-table-column label="跳转" width="90">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click.stop="openGap(row)">打开</el-button>
            </template>
          </el-table-column>
          <el-table-column label="处理" width="180">
            <template #default="{ row }">
              <el-button
                v-if="canFillGap(row)"
                size="small"
                text
                type="primary"
                @click.stop="openFill(row)"
              >
                补理由/来源
              </el-button>
              <el-button
                v-if="canFillGap(row)"
                size="small"
                text
                @click.stop="supersedeGap(row)"
              >
                标记过期
              </el-button>
              <span v-if="!canFillGap(row)" class="muted">去对应工作台</span>
            </template>
          </el-table-column>
        </el-table>

        <EmptyState
          v-else
          :description="gapsTotal > 0 ? '当前筛选下没有缺口' : '记忆结构完整，没有质量缺口'"
          :height="'160px'"
        />
      </div>

      <!-- 管：按层保留策略 / 导出 / 批量归档 -->
      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">保留策略与归档</span>
          <span class="panel__count">只对 Center 持有的层生效；外部存储层仅登记</span>
        </div>
        <div class="toolbar">
          <el-button size="small" @click="exportMemoryFile">导出项目记忆（JSON）</el-button>
          <el-button size="small" :loading="archiving" @click="runArchive(true)">预览归档</el-button>
          <el-button size="small" type="warning" plain :loading="archiving" @click="runArchive(false)">
            按策略归档
          </el-button>
        </div>
        <el-table v-if="layerRows.length" :data="layerRows" size="small" border>
          <el-table-column label="层" min-width="200">
            <template #default="{ row }">
              <div class="layer-name">{{ row.label || row.id }}</div>
              <div class="muted mono">{{ row.id }}</div>
            </template>
          </el-table-column>
          <el-table-column label="保留策略" min-width="220">
            <template #default="{ row }">
              <div>{{ row.retention || '—' }}</div>
              <div class="muted">
                {{ row.retention_source === 'project' ? '本项目覆盖' : 'registry 默认' }}
              </div>
            </template>
          </el-table-column>
          <el-table-column label="归档天数" width="110" align="right">
            <template #default="{ row }">
              <span v-if="row.archive_after_days">{{ row.archive_after_days }} 天</span>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="120">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click="openPolicy(row)">设置策略</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-alert
          v-if="archiveResult"
          :type="archiveResult.dry_run ? 'info' : 'success'"
          show-icon
          :closable="false"
          :title="archiveResult.dry_run
            ? `预览：超过 ${archiveResult.days} 天的 active 主干条目 ${archiveResult.matched} 条将被标记 superseded`
            : `已归档 ${archiveResult.archived} 条（超过 ${archiveResult.days} 天）`"
          style="margin-top: 10px"
        />
      </div>
    </template>

    <el-dialog v-model="fillDialog" title="补齐记忆缺口" width="520px">
      <el-form label-width="88px">
        <el-form-item label="条目">
          <span class="mono">{{ fillForm.item_id }}</span>
        </el-form-item>
        <el-form-item label="理由">
          <el-input v-model="fillForm.rationale" type="textarea" :rows="3" placeholder="为什么这样定" />
        </el-form-item>
        <el-form-item label="来源">
          <el-input
            v-model="fillForm.source_refs"
            type="textarea"
            :rows="2"
            placeholder="会议 / 文档 / 链接，逗号或空格分隔"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="fillDialog = false">取消</el-button>
        <el-button type="primary" :loading="fillSubmitting" @click="submitFill">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="policyDialog" title="设置保留策略" width="520px">
      <el-form label-width="96px">
        <el-form-item label="层">
          <span class="mono">{{ policyForm.layer_id }}</span>
        </el-form-item>
        <el-form-item label="保留策略">
          <el-input v-model="policyForm.retention" placeholder="如：superseded/retired，历史保留" />
        </el-form-item>
        <el-form-item label="归档天数">
          <el-input-number v-model="policyForm.archive_after_days" :min="0" :step="30" style="width: 100%" />
          <div class="muted">超过该天数未更新的 active 条目可被批量标记 superseded；留空表示不自动归档</div>
        </el-form-item>
        <el-form-item label="保留条数">
          <el-input-number v-model="policyForm.keep_count" :min="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="policyForm.note" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="policyDialog = false">取消</el-button>
        <el-button type="primary" :loading="policySubmitting" @click="submitPolicy">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.layer-name {
  font-size: 13px;
  font-weight: 600;
}

.tag-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.optional-tag {
  border-style: dashed;
}
</style>
