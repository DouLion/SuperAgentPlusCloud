<script setup>
// P4 运营洞察（docs/p4/P4-brief.md §7、docs/p4/P4-spec.md §2/§5.2/§6.2）：
// 只读展示 4 组指标（评审 / 任务 / Agent / 记忆），数据源 GET /sap-cloud/api/insights。
// 规则：数字一律取响应字段，不在前端累加；空值显示 —，不显示 0；项目筛选与深链 ?project_id= 同步；
// 页面无写操作；短 ID 走 nav.shortId8。
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import { shortId8 } from '../../../nav.js';
import { copyText } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';

const route = useRoute();
const router = useRouter();

/** 跨项目哨兵值：与 Today / Agents 的 ?project_id=all 一致。 */
const ALL_PROJECTS = 'all';

const loading = ref(false);
const error = ref('');
const data = ref(null);
const projects = ref([]);
const projectId = ref(readProjectId());

function firstQuery(value) {
  if (Array.isArray(value)) return String(value[0] ?? '');
  return String(value ?? '');
}

/** 深链优先 ?project_id=，其次路由 :id，最后回落到本机上次选择。 */
function readProjectId() {
  const fromQuery = firstQuery(route.query.project_id);
  if (fromQuery) return fromQuery;
  const fromRoute = firstQuery(route.params?.id);
  if (fromRoute) return fromRoute;
  return localStorage.getItem('sap.projectId') || '';
}

const isAll = computed(() => !projectId.value || projectId.value === ALL_PROJECTS);

/** 路由名由 frontend-team 注册（/project/:id/insights）；未注册时只做 query 同步。 */
const INSIGHTS_ROUTE_NAMES = ['insights', 'project-insights'];

function canRoute(name) {
  if (!name) return false;
  return typeof router.hasRoute === 'function' ? router.hasRoute(name) : true;
}

function insightsRouteName() {
  return INSIGHTS_ROUTE_NAMES.find((name) => canRoute(name)) || '';
}

// ── 项目选择器 ─────────────────────────────────────────────────────────────
const activeProjectCount = computed(
  () => projects.value.filter((project) => !project.status || project.status === 'active').length,
);
const allProjectLabel = computed(() =>
  activeProjectCount.value ? `全部项目（${activeProjectCount.value}）` : '全部项目',
);
const projectName = computed(() => {
  const hit = projects.value.find((project) => project.project_id === projectId.value);
  return hit?.name || data.value?.project_name || '';
});
const scopeName = computed(() => {
  if (isAll.value) return '全部项目';
  return projectName.value || (projectId.value ? shortId8(projectId.value) : '未选择项目');
});

async function loadProjects() {
  try {
    const result = await api.listProjects();
    projects.value = Array.isArray(result) ? result : result?.items || [];
  } catch {
    projects.value = [];
  }
}

function queryWith(next) {
  const query = { ...route.query };
  if (next) query.project_id = next;
  else delete query.project_id;
  return query;
}

/** 切换项目：单项目写 ?project_id=<id> 并尽量落到该项目的 insights 路由；全部项目只写 query。 */
function onProjectChange(id) {
  const next = id || '';
  projectId.value = next;
  if (next) localStorage.setItem('sap.projectId', next);
  else localStorage.removeItem('sap.projectId');

  const name = insightsRouteName();
  if (name && next && next !== ALL_PROJECTS) {
    // 项目 ID 只走 query：项目侧路由没有 :id 参数，params 会被 vue-router 丢掉。
    router.push({ name, query: queryWith(next) });
  } else {
    router.replace({ path: route.path, query: queryWith(next) });
  }
  load();
}

// ── 数据加载 ───────────────────────────────────────────────────────────────
// 接口封装在 web/src/api.js（frontend-team 负责）：GET /sap-cloud/api/insights。
async function fetchInsights(query) {
  if (typeof api.getInsights !== 'function') {
    throw new Error('前端接口未就绪：api.getInsights 缺失');
  }
  return api.getInsights(query);
}

function insightsMessage(err) {
  if (err?.code === 'PROJECT_NOT_FOUND') return `项目不存在或已删除：${projectId.value || '（未选择）'}`;
  if (err?.code === 'PROJECT_SCOPE_FORBIDDEN') {
    return '当前主体无权查看「全部项目」洞察：请先选择单个项目，或由管理员授权全局视图';
  }
  return errorMessage(err, '加载运营洞察失败');
}

async function load() {
  if (!projectId.value) {
    // 与 Today 一致：没有项目时先落到第一个启用项目，不弹选择框阻断。
    const fallback =
      projects.value.find((project) => !project.status || project.status === 'active')
      || projects.value[0]
      || null;
    if (fallback) {
      projectId.value = fallback.project_id;
      localStorage.setItem('sap.projectId', fallback.project_id);
      router.replace({ path: route.path, query: queryWith(fallback.project_id) });
    }
  }
  loading.value = true;
  error.value = '';
  try {
    data.value = await fetchInsights({ project_id: projectId.value || ALL_PROJECTS });
  } catch (err) {
    error.value = insightsMessage(err);
    data.value = null;
  } finally {
    loading.value = false;
  }
}

// ── 指标配置 ───────────────────────────────────────────────────────────────
// hint 是后端未提供 metric_definitions 时的兜底口径；后端返回后以响应文案为准。
const METRIC_GROUPS = [
  {
    key: 'reviews',
    title: '评审',
    subtitle: '评审周期与 SLA（快照）',
    emptyText: '还没有评审记录',
    emptyActionText: '去评审工作台',
    metrics: [
      { key: 'awaiting', label: '待评审', hint: '等待评审的最新提交数（快照）' },
      { key: 'confirmed', label: '已确认', hint: '结论为确认的提交数（快照）' },
      { key: 'rejected', label: '已打回', hint: '结论为打回的提交数（快照）' },
      { key: 'needs_info', label: '需补充', hint: '结论为需补充信息的提交数（快照）' },
      { key: 'superseded', label: '已失效', hint: '任务已不在待评审状态且无评审记录的提交数（快照）' },
      {
        key: 'sla_breached',
        label: 'SLA 超时',
        hint: '待评审且已超 SLA 的提交数（快照）',
        warn: true,
        drill: 'reviews',
      },
      {
        key: 'avg_latency_hours',
        label: '平均评审耗时',
        format: 'hours',
        hint: '已评审提交的平均耗时（小时，1 位小数；无样本显示 —）',
      },
      {
        key: 'sla_breach_rate',
        label: 'SLA 超时率',
        format: 'percent',
        hint: 'SLA 超时 ÷（待评审 + 已评审）；分母为 0 显示 —',
        warn: true,
      },
    ],
  },
  {
    key: 'tasks',
    title: '任务',
    subtitle: '状态存量与 7 天吞吐',
    emptyText: '还没有任务',
    emptyActionText: '去任务工作台',
    metrics: [
      { key: 'open', label: '待认领', hint: 'status=open 的任务数（快照）', drill: 'tasks' },
      { key: 'claimed', label: '已认领', hint: 'status=claimed 的任务数（快照）' },
      { key: 'submitted', label: '待评审', hint: 'status=submitted 的任务数（快照）' },
      { key: 'accepted', label: '已接受', hint: 'status=accepted 的任务数（快照）' },
      {
        key: 'rework',
        label: '返工',
        hint: 'status=rework 的任务数（快照）',
        drill: 'tasks',
        drillQuery: { status: 'rework' },
      },
      {
        key: 'throughput_7d',
        label: '吞吐（7 天）',
        hint: '最近 7 天内评审确认的不同任务数（窗口指标）',
      },
    ],
  },
  {
    key: 'agents',
    title: 'Agent',
    subtitle: '在线与认领（快照）',
    emptyText: '还没有 Agent 成员',
    emptyActionText: '去团队页',
    metrics: [
      { key: 'actors', label: 'Agent 总数', hint: '该项目 active 主体数（全部项目视图为全部 active 主体）' },
      { key: 'online', label: '在线', hint: '最近 15 分钟内有活动的 Agent 数（快照）' },
      { key: 'active_claims', label: '活跃认领', hint: 'status=active 的认领数（快照）' },
      {
        key: 'stuck',
        label: '卡住',
        hint: '租约即将过期或心跳过期的任务数（不含评审超时）',
        warn: true,
        drill: 'agents',
      },
      {
        key: 'utilization_rate',
        label: '利用率',
        format: 'ratio',
        hint: '活跃认领 ÷ 在线 Agent；在线为 0 显示 —；一个 Agent 可持多个认领，故可超过 100%',
        optional: true,
      },
    ],
  },
  {
    key: 'memory',
    title: '记忆',
    subtitle: '主干存量与缺口（快照）',
    emptyText: '还没有主干条目',
    emptyActionText: '去主干地图',
    metrics: [
      { key: 'active_trunk', label: '有效主干', hint: 'status=active 的主干条目数（快照）' },
      {
        key: 'missing_rationale',
        label: '缺理由',
        hint: 'active 主干中 rationale 为空的数量（快照）',
      },
      {
        key: 'missing_sources',
        label: '缺来源',
        hint: 'active 主干中 source_refs 为空的数量（快照）',
      },
      {
        key: 'memory_health',
        label: '记忆健康',
        hint: '缺理由 + 缺来源（越小越健康，口径以后端为准）',
        warn: true,
        drill: 'memory',
        drillQuery: { quality: 'gap' },
      },
      {
        key: 'memory_issues_total',
        label: '缺口合计',
        hint: '记忆健康 + 缺来源（后端提供时显示）',
        optional: true,
      },
    ],
  },
  {
    key: 'feedback',
    title: '反馈',
    subtitle: '真实使用反馈（快照）',
    emptyText: '还没有反馈',
    emptyActionText: '去反馈与迭代',
    metrics: [
      { key: 'new', label: '新反馈', hint: 'status=new 的反馈数（快照）', drill: 'feedback', drillQuery: { status: 'new' } },
      { key: 'triaged', label: '待分诊', hint: 'status=triaged 的反馈数（快照）', drill: 'feedback', drillQuery: { status: 'triaged' } },
      { key: 'accepted', label: '已接受', hint: 'status=accepted 的反馈数（快照）', drill: 'feedback', drillQuery: { status: 'accepted' } },
      { key: 'implemented', label: '已实现', hint: 'status=implemented 的反馈数（快照）', drill: 'feedback', drillQuery: { status: 'implemented' } },
      { key: 'closed', label: '已关闭', hint: 'status=closed 的反馈数（快照）', drill: 'feedback', drillQuery: { status: 'closed' } },
      { key: 'total', label: '合计', hint: '全部状态的反馈总数（含 rejected / duplicate）', drill: 'feedback' },
    ],
  },
];

const definitions = computed(() => (
  data.value?.metric_definitions && typeof data.value.metric_definitions === 'object'
    ? data.value.metric_definitions
    : {}
));
const partialErrors = computed(() => (
  Array.isArray(data.value?.partial_errors) ? data.value.partial_errors : []
));

function metricHint(group, metric) {
  return definitions.value[`${group.key}.${metric.key}`] || metric.hint || '—';
}

function rawValue(groupKey, key) {
  const section = data.value?.[groupKey];
  if (!section || typeof section !== 'object') return undefined;
  // 后端未返回 utilization_rate 时按契约派生：活跃认领 ÷ 在线（online=0 → null）。
  if (key === 'utilization_rate' && section.utilization_rate === undefined) {
    const online = Number(section.online);
    const claims = Number(section.active_claims);
    if (!Number.isFinite(online) || online <= 0 || !Number.isFinite(claims)) return null;
    return claims / online;
  }
  return section[key];
}

function visibleMetrics(group) {
  return group.metrics.filter((metric) => !metric.optional || rawValue(group.key, metric.key) !== undefined);
}

/** 分母为 0 时超时率无意义：显示 —，不显示 0%。 */
function slaDenominator() {
  const section = data.value?.reviews;
  if (!section || typeof section !== 'object') return 0;
  return ['awaiting', 'confirmed', 'rejected', 'needs_info']
    .reduce((sum, key) => sum + (Number(section[key]) || 0), 0);
}

function trimNumber(value, digits = 1) {
  const fixed = Number(value).toFixed(digits);
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
}

function formatValue(group, metric) {
  const value = rawValue(group.key, metric.key);
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (metric.format === 'hours') return `${number.toFixed(1)} 小时`;
  if (metric.format === 'percent') {
    if (metric.key === 'sla_breach_rate' && slaDenominator() === 0) return '—';
    return `${trimNumber(number * 100)}%`;
  }
  if (metric.format === 'ratio') return `${trimNumber(number * 100, 0)}%`;
  return String(number);
}

function warnOf(metric, group) {
  if (!metric.warn) return false;
  const value = Number(rawValue(group.key, metric.key));
  if (!Number.isFinite(value)) return false;
  if (metric.key === 'sla_breach_rate') return value > 0 && slaDenominator() > 0;
  return value > 0;
}

/** 分组空态：该组所有关键数字都为 0 / 缺失。 */
function groupEmpty(group) {
  if (!data.value) return false;
  const section = data.value[group.key];
  if (!section || typeof section !== 'object') return true;
  const keys = {
    reviews: ['awaiting', 'confirmed', 'rejected', 'needs_info', 'superseded', 'sla_breached'],
    tasks: ['open', 'claimed', 'submitted', 'accepted', 'rework'],
    agents: ['actors'],
    memory: ['active_trunk'],
    feedback: ['new', 'triaged', 'accepted', 'implemented', 'closed', 'total'],
  }[group.key] || [];
  return keys.every((key) => !Number(section[key]));
}

// ── 下钻 ───────────────────────────────────────────────────────────────────
function reviewsTarget() {
  if (isAll.value) {
    return {
      name: 'global-reviews',
      query: { project_id: ALL_PROJECTS, status: 'awaiting', sort: 'sla' },
    };
  }
  if (!projectId.value) return null;
  return { name: 'reviews', params: { id: projectId.value }, query: { status: 'awaiting', sort: 'sla' } };
}

function tasksTarget(query = {}) {
  // 任务工作台是项目内页面，全部项目视图没有全局入口。
  if (isAll.value || !projectId.value) return null;
  return { name: 'tasks', params: { id: projectId.value }, query };
}

function agentsTarget() {
  return isAll.value
    ? { name: 'agents' }
    : { name: 'agents', query: { project_id: projectId.value } };
}

function memoryTarget(query = {}) {
  if (isAll.value || !projectId.value) return null;
  return { name: 'memory', params: { id: projectId.value }, query };
}

function teamTarget() {
  if (isAll.value || !projectId.value) return null;
  if (canRoute('team')) return { name: 'team', params: { id: projectId.value } };
  return canRoute('agents') ? { name: 'agents', query: { project_id: projectId.value } } : null;
}

/**
 * 反馈与迭代页（P5 §4.2，路由 /feedback）：下钻带 status，单项目时带 project_id。
 * 路由名由 frontend-feedback 注册；未注册时按 path 兜底，避免下钻 404。
 */
const FEEDBACK_ROUTE_NAMES = ['feedback'];

function feedbackTarget(query = {}) {
  const next = { ...query };
  if (!isAll.value && projectId.value) next.project_id = projectId.value;
  const name = FEEDBACK_ROUTE_NAMES.find((item) => canRoute(item)) || '';
  return name ? { name, query: next } : { path: '/feedback', query: next };
}

function groupTarget(group) {
  const target = {
    reviews: reviewsTarget,
    tasks: tasksTarget,
    agents: agentsTarget,
    memory: memoryTarget,
    feedback: feedbackTarget,
  }[group.key];
  return target ? target() : null;
}

function metricTarget(group, metric) {
  if (!metric.drill) return null;
  const query = metric.drillQuery || {};
  if (metric.drill === 'reviews') return reviewsTarget();
  if (metric.drill === 'tasks') return tasksTarget(query);
  if (metric.drill === 'agents') return agentsTarget();
  if (metric.drill === 'memory') return memoryTarget(query);
  if (metric.drill === 'feedback') return feedbackTarget(query);
  return null;
}

function emptyTarget(group) {
  if (group.key === 'agents') return teamTarget();
  return groupTarget(group);
}

function openTarget(target) {
  if (!target || !canRoute(target.name)) return;
  router.push(target);
}

function openGroup(group) {
  openTarget(groupTarget(group));
}

function openMetric(group, metric) {
  openTarget(metricTarget(group, metric));
}

// ── 深链 / 刷新 ────────────────────────────────────────────────────────────
async function copyLink() {
  const resolved = router.resolve({ path: route.path, query: queryWith(projectId.value) });
  const ok = await copyText(`${window.location.origin}${resolved.href}`);
  ElMessage[ok ? 'success' : 'error'](ok ? '深链已复制' : '复制失败，请手动复制地址栏');
}

watch(
  () => [route.query.project_id, route.params?.id],
  () => {
    const next = readProjectId();
    if (next === projectId.value) return;
    projectId.value = next;
    load();
  },
);

onMounted(async () => {
  await loadProjects();
  load();
});
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">运营洞察</h2>
        <div class="page-subtitle">
          <span>{{ scopeName }}</span>
          <span v-if="!isAll && projectId" class="mono" :title="projectId"> · {{ shortId8(projectId) }}</span>
          <span v-if="data?.generated_at"> · 生成于 {{ formatTime(data.generated_at) }}</span>
          <span> · 只读视图</span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button size="small" @click="copyLink">复制深链</el-button>
        <el-button size="small" :loading="loading" @click="load">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
      </div>
    </div>

    <div class="toolbar">
      <el-select
        v-model="projectId"
        filterable
        placeholder="选择项目"
        style="width: 260px"
        @change="onProjectChange"
      >
        <el-option :label="allProjectLabel" :value="ALL_PROJECTS" />
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="project.name"
          :value="project.project_id"
        />
      </el-select>
      <el-tag size="small" effect="plain" type="info">时间窗：最近 7 天（吞吐 / 平均耗时）</el-tag>
      <span class="muted">
        快照指标不随时间窗变化；「全部项目」视图下任务与记忆下钻需先选择单个项目
      </span>
    </div>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      class="card-gap"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="load">重试</el-button>
      </template>
    </el-alert>

    <el-alert
      v-if="partialErrors.length"
      type="warning"
      show-icon
      :closable="false"
      :title="`部分指标加载失败：${partialErrors.join('、')}（失败段显示 —，不显示 0）`"
      class="card-gap"
    />

    <el-alert
      v-else-if="data && data.has_data === false"
      type="info"
      show-icon
      :closable="false"
      title="当前范围内还没有可统计的数据"
      class="card-gap"
    />

    <div class="insight-grid">
      <section
        v-for="group in METRIC_GROUPS"
        :key="group.key"
        class="insight-card"
        :class="{ 'is-clickable': groupTarget(group) }"
        @click="openGroup(group)"
      >
        <header class="insight-card__head">
          <div>
            <div class="insight-card__title">{{ group.title }}</div>
            <div class="muted">{{ group.subtitle }}</div>
          </div>
          <el-tag v-if="groupEmpty(group) && !loading" size="small" type="info" effect="plain">
            暂无数据
          </el-tag>
        </header>

        <div v-if="groupEmpty(group) && !loading" class="insight-card__empty">
          <div class="muted">{{ group.emptyText }}</div>
          <el-button
            v-if="emptyTarget(group)"
            size="small"
            text
            type="primary"
            @click.stop="openTarget(emptyTarget(group))"
          >
            {{ group.emptyActionText }}
          </el-button>
        </div>

        <ul v-else class="insight-list">
          <li
            v-for="metric in visibleMetrics(group)"
            :key="metric.key"
            class="insight-item"
            :class="{ 'is-drillable': metricTarget(group, metric) }"
            @click.stop="openMetric(group, metric)"
          >
            <span class="insight-item__label">
              {{ metric.label }}
              <el-tooltip :content="metricHint(group, metric)" placement="top">
                <span class="insight-item__help">?</span>
              </el-tooltip>
              <span v-if="warnOf(metric, group)" class="insight-item__warn" title="异常指标">⚠</span>
            </span>
            <span
              class="insight-item__value"
              :class="{ 'is-warning': warnOf(metric, group) }"
            >
              {{ formatValue(group, metric) }}
            </span>
          </li>
          <li v-if="loading && !data" class="insight-skeleton">
            <el-skeleton :rows="2" animated />
          </li>
        </ul>
      </section>
    </div>

    <EmptyState
      v-if="!loading && !error && !data"
      description="暂无运营洞察数据"
      :height="'180px'"
    />
  </div>
</template>

<style scoped>
.insight-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

@media (max-width: 1280px) {
  .insight-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .insight-grid {
    grid-template-columns: 1fr;
  }
}

.insight-card {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: 12px 14px;
  min-width: 0;
}

.insight-card.is-clickable {
  cursor: pointer;
}

.insight-card.is-clickable:hover {
  border-color: var(--sap-primary);
}

.insight-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.insight-card__title {
  font-size: 13px;
  font-weight: 600;
}

.insight-card__empty {
  padding: 6px 2px;
}

.insight-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}

.insight-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}

.insight-item.is-drillable {
  cursor: pointer;
}

.insight-item.is-drillable:hover .insight-item__label {
  color: var(--sap-primary);
}

.insight-item__label {
  color: var(--sap-text-secondary);
  min-width: 0;
}

.insight-item__help {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  margin-left: 4px;
  border: 1px solid var(--sap-muted);
  border-radius: 50%;
  color: var(--sap-muted);
  font-size: 10px;
  line-height: 1;
  vertical-align: middle;
  cursor: help;
}

.insight-item__warn {
  color: var(--sap-warning);
  margin-left: 4px;
}

.insight-item__value {
  font-size: 16px;
  font-weight: 600;
  white-space: nowrap;
}

.insight-item__value.is-warning {
  color: var(--sap-warning);
}

.insight-skeleton {
  padding-top: 4px;
}
</style>
