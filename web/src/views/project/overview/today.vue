<script setup>
// P0 Today：单项目聚合「需要我处理 / 正在推进 / 最近变化」。
// 契约见 docs/p0/P0-brief.md §1.1/§1.2/§3.1 与 docs/p0/P0-spec.md §2.1/§4.1。
// 指标一律取响应 counts，不在前端累加；每段 { total, items }，可独立失败。
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime, statusText, statusType } from '../../../status.js';
import { go, itemTarget, shortId8 } from '../../../nav.js';
import { copyText } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';
import ProjectMetrics from '../../../components/ProjectMetrics.vue';
import QuickChangeDialog from '../../../components/QuickChangeDialog.vue';
import { loadProjectOptions } from '../../../project-list.js';

const route = useRoute();
const router = useRouter();

const FILTERS = ['needs_you', 'blocked', 'impacts', 'memory'];

const loading = ref(false);
const error = ref('');
const data = ref(null);
const projects = ref([]);
const projectId = ref(readProjectId());
const actorId = ref(localStorage.getItem('sap.actorId') || '');
const filter = ref(readFilter());
const quickVisible = ref(false);

/** P2-brief §7：项目选择器的「全部项目」取值；深链 ?project_id=all。 */
const ALL_PROJECTS = 'all';

function readProjectId() {
  const value = route.query.project_id;
  const fromQuery = Array.isArray(value) ? String(value[0] || '') : String(value || '');
  return fromQuery || localStorage.getItem('sap.projectId') || '';
}

function readFilter() {
  const value = route.query.filter;
  const text = Array.isArray(value) ? String(value[0] || '') : String(value || '');
  return FILTERS.includes(text) ? text : '';
}

/** 兼容 { total, items } 与旧数组形状；段失败时后端返回 { error }。 */
function section(name) {
  const value = data.value?.[name];
  if (!value) return { total: 0, items: [], error: '' };
  if (Array.isArray(value)) return { total: value.length, items: value, error: '' };
  return {
    total: typeof value.total === 'number' ? value.total : (value.items || []).length,
    items: value.items || [],
    error: value.error || '',
  };
}

const counts = computed(() => data.value?.counts || null);
const projectName = computed(() => data.value?.project?.name || '');

/** 无 project_id 的 item 统一归入「未归属」，不丢弃（P2-spec AC-CP-L4-5）。 */
const UNOWNED_LABEL = '未归属';

/** 跨项目模式（P2-spec §5）：项目摘要卡 + 每个 item 前缀项目名。 */
const isAll = computed(() => projectId.value === ALL_PROJECTS);
/** 跨项目模式不把 'all' 当项目 id 用；回落为空，交给 itemTarget 按 kind 处理。 */
const fallbackProjectId = computed(() =>
  projectId.value === ALL_PROJECTS ? '' : projectId.value,
);
/** 后端 project_id=all 返回的项目摘要数组（P2-spec F25）；单项目/旧后端没有该字段。 */
const projectSummaries = computed(() =>
  Array.isArray(data.value?.projects) ? data.value.projects : [],
);
/** 选择器第一项「全部项目（N）」：N = active 项目数（P2-spec AC-CP-L1-1）。 */
const activeProjectCount = computed(
  () => projects.value.filter((project) => !project.status || project.status === 'active').length,
);
const allProjectCount = computed(() =>
  projectSummaries.value.length ? projectSummaries.value.length : activeProjectCount.value,
);
const hasActiveProjects = computed(() => allProjectCount.value > 0);
/** 全部项目视图标题：单项目用项目名，all 用「全部项目」（P2-spec F24）。 */
const scopeName = computed(() => (isAll.value ? '全部项目' : projectName.value || projectId.value));

/** P2-spec F23：单项目 memory 是对象；all 模式是按项目聚合的数组。 */
const memoryRaw = computed(() => (data.value ? data.value.memory : null));
const memoryDetail = computed(() => {
  const value = memoryRaw.value;
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
});
const memoryList = computed(() => (Array.isArray(memoryRaw.value) ? memoryRaw.value : []));

/** 项目摘要卡按 needs_you 降序，最多 8 张；展开写 ?projects_limit=50（AC-CP-L1-4/5）。 */
const PROJECT_CARD_LIMIT = 8;

function readProjectsLimit() {
  const value = route.query.projects_limit;
  const text = Array.isArray(value) ? String(value[0] || '') : String(value || '');
  const num = Number(text);
  return num > 0 ? Math.trunc(num) : PROJECT_CARD_LIMIT;
}

const projectsLimit = ref(readProjectsLimit());
const sortedSummaries = computed(() =>
  projectSummaries.value
    .slice()
    .sort((a, b) => (Number(b.counts?.needs_you) || 0) - (Number(a.counts?.needs_you) || 0)),
);
const visibleSummaries = computed(() =>
  projectsLimit.value >= sortedSummaries.value.length
    ? sortedSummaries.value
    : sortedSummaries.value.slice(0, projectsLimit.value),
);
const hiddenProjectCount = computed(() =>
  Math.max(0, sortedSummaries.value.length - visibleSummaries.value.length),
);

/** 同名项目用短 ID 区分（AC-CP-L4-2）；无 project_id 归入「未归属」（AC-CP-L4-5）。 */
const projectNameCounts = computed(() => {
  const countsByName = new Map();
  for (const project of projects.value) {
    countsByName.set(project.name, (countsByName.get(project.name) || 0) + 1);
  }
  return countsByName;
});

function projectLabel(id, name) {
  if (!id) return UNOWNED_LABEL;
  const text = name || '';
  if (text && (projectNameCounts.value.get(text) || 0) > 1) {
    return `${text} · ${shortId8(id)}`;
  }
  return text || shortId8(id);
}

/** item 的项目前缀：`[项目A]`；project_id 为 NULL 时 `[未归属]`。 */
function rowProjectLabel(row) {
  return projectLabel(row.project_id, row.project_name);
}

function expandProjects() {
  projectsLimit.value = 50;
  router.replace({ query: { ...route.query, projects_limit: 50 } });
}

/** 空态三选一：无启用项目 / 全部项目无待办 / 单项目无待办（P2-spec AC-CP-N1）。 */
const emptyDescription = computed(() => {
  if (!isAll.value) return '当前没有需要你处理的事项';
  return hasActiveProjects.value ? '全部项目当前没有需要你处理的事项' : '还没有启用的项目';
});

function countOf(key) {
  const value = counts.value?.[key];
  return typeof value === 'number' ? value : null;
}

/** counts 缺失时显示 —，不显示 0（P0-spec §2.1 部分失败规则）。 */
function countText(key) {
  const value = countOf(key);
  return value === null ? '—' : value;
}

const memoryHref = computed(() => {
  const href = memoryDetail.value.href;
  return typeof href === 'string' ? href.replace(/^\/sap-cloud/, '') : '';
});

const KIND_TEXT = {
  requirement: '需求',
  task: '任务',
  impact: '影响',
  change: '变更',
  trunk: '主干',
  artifact: '制品',
  event: '事件',
  activity: '活动',
};

const STATUS_GROUP = {
  requirement: 'requirement',
  task: 'task',
  change: 'change',
  impact: 'impactAssessment',
  trunk: 'trunk',
};

/** 把后端元素统一成行对象；meta 统一为 { label, value }[]。 */
function toRow(item, group) {
  const id =
    item.id ||
    item.requirement_id ||
    item.task_id ||
    item.impact_item_id ||
    item.change_id ||
    item.event_id ||
    '';
  const kind = item.kind || item.type || item.object_type || '';
  const meta = Array.isArray(item.meta) ? item.meta : [];
  const extra = [];
  if (item.actor_name) extra.push({ label: '主体', value: item.actor_name });
  else if (item.actor) extra.push({ label: '操作者', value: item.actor });
  if (item.object_type) extra.push({ label: '对象', value: item.object_type });
  if (item.target_type) {
    extra.push({ label: '影响对象', value: `${item.target_type} ${item.target_id || ''}`.trim() });
  }
  if (item.change_id) extra.push({ label: '变更', value: item.change_id });
  if (item.reason) extra.push({ label: '理由', value: item.reason });

  return {
    key: `${group}-${id}-${item.status || ''}`,
    group,
    id,
    kind,
    title: item.title || item.event_type || item.action || item.reason || '（无标题）',
    status: item.status || '',
    meta: [...meta, ...extra],
    time: item.occurred_at || item.updated_at || item.created_at || '',
    project_id: item.project_id || fallbackProjectId.value,
    project_name: item.project_name || '',
    href: item.href || '',
  };
}

const columns = computed(() => [
  {
    key: 'need',
    title: '需要我处理',
    badge: { text: '待处理', type: 'warning' },
    section: section('needs_you'),
    rows: section('needs_you').items.map((item) => toRow(item, 'needs_you')),
    emptyText: '当前没有需要你处理的事项',
  },
  {
    key: 'progress',
    title: '正在推进',
    badge: { text: '进行中', type: 'primary' },
    section: section('blocked'),
    rows: [
      ...section('blocked').items.map((item) => toRow(item, 'blocked')),
      ...section('agent_activity').items.map((item) => toRow(item, 'activity')),
    ],
    emptyText: '没有在途任务或 Agent 活动',
  },
  {
    key: 'recent',
    title: '最近变化',
    badge: { text: '已记录', type: 'info' },
    section: section('recent_events'),
    rows: [
      ...section('impacts_to_check').items.map((item) => toRow(item, 'impacts')),
      ...section('recent_events').items.map((item) => toRow(item, 'event')),
    ],
    emptyText: '暂无最近事件',
  },
]);

/** 指标点击 → ?filter=；只保留对应分组，其他栏隐藏。 */
const GROUP_COLUMN = { needs_you: 'need', impacts: 'recent', blocked: 'progress', activity: 'progress' };

const visibleColumns = computed(() => {
  const active = filter.value;
  if (!active || active === 'memory') return columns.value;
  const key = GROUP_COLUMN[active];
  return columns.value
    .filter((column) => column.key === key)
    .map((column) => ({
      ...column,
      rows: column.rows.filter((row) => row.group === active),
      emptyText: '该筛选下没有条目',
    }));
});

const metrics = computed(() => [
  {
    key: 'needs_you',
    label: '需要我处理',
    value: countText('needs_you'),
    tone: countOf('needs_you') ? 'warning' : 'default',
    hint: '待评估需求、待评审任务、开放变更',
  },
  {
    key: 'blocked',
    label: '受阻',
    value: countText('blocked'),
    tone: countOf('blocked') ? 'danger' : 'default',
    hint: '打回任务与依赖未满足',
  },
  {
    key: 'impacts',
    label: '待检查影响',
    value: countText('impacts_to_check'),
    tone: 'default',
    hint: '契约或变更影响待确认',
  },
  {
    key: 'memory',
    label: '记忆健康',
    value: countText('memory_health'),
    tone: countOf('memory_health') ? 'warning' : 'default',
    hint: `profile ${memoryDetail.value.registry_profile || '—'} · ${
      memoryDetail.value.layer_count ?? '—'
    } 层`,
  },
]);

const hasAny = computed(() => visibleColumns.value.some((column) => column.rows.length > 0));

function kindText(kind) {
  return KIND_TEXT[kind] || kind || '条目';
}

function rowStatus(row) {
  const group = STATUS_GROUP[row.kind];
  if (!group || !row.status) return null;
  return { text: statusText(group, row.status), type: statusType(group, row.status) };
}

function open(row, event) {
  const target = itemTarget(row, fallbackProjectId.value);
  if (event && (event.ctrlKey || event.metaKey)) {
    window.open(router.resolve(target).href, '_blank', 'noopener');
    return;
  }
  router.push(target);
}

async function copyId(id) {
  if (!id) return;
  const ok = await copyText(id);
  if (ok) ElMessage.success('已复制完整 ID');
  else ElMessage.error('复制失败');
}

function onMetricClick(key) {
  const next = filter.value === key ? '' : key;
  filter.value = next;
  router.replace({
    query: { ...route.query, filter: next || undefined, project_id: projectId.value || undefined },
  });
}

function clearFilter() {
  filter.value = '';
  router.replace({
    query: { ...route.query, filter: undefined, project_id: projectId.value || undefined },
  });
}

async function loadProjects() {
  projects.value = await loadProjectOptions();
}

async function load() {
  if (!projectId.value) {
    // P0 只做单项目：没有项目时先自动落到第一个 active 项目，不弹选择框阻断。
    const fallback =
      projects.value.find((project) => project.status === 'active') || projects.value[0] || null;
    if (!fallback) {
      data.value = null;
      return;
    }
    projectId.value = fallback.project_id;
    localStorage.setItem('sap.projectId', fallback.project_id);
    router.replace({
      query: { ...route.query, project_id: fallback.project_id, filter: filter.value || undefined },
    });
  }
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.today({
      project_id: projectId.value,
      actor_id: actorId.value || undefined,
      limit: 20,
    });
  } catch (err) {
    error.value = errorMessage(err, '加载今日视图失败');
    data.value = null;
  } finally {
    loading.value = false;
  }
}

/**
 * 切换项目。'全部项目'（P2-brief §7）只写 URL ?project_id=all，不写 localStorage，
 * 避免 'all' 泄漏给其他仍按单项目过滤的页面。
 */
function onProjectChange(id) {
  const next = id || '';
  projectId.value = next;
  if (next) {
    // P2-spec AC-CP-L2-1：'all' 也写入 localStorage，刷新后保持。
    localStorage.setItem('sap.projectId', next);
  } else {
    localStorage.removeItem('sap.projectId');
  }
  router.replace({
    query: {
      ...route.query,
      // 'all' 也写进 URL，保证深链可分享、刷新可复现。
      project_id: next === ALL_PROJECTS ? ALL_PROJECTS : next || undefined,
      filter: filter.value || undefined,
    },
  });
  // projectId 已更新，route 监听会跳过，这里只加载一次。
  load();
}

/** 项目摘要卡：切到该项目的单项目今日视图。 */
function goProject(id) {
  if (id && id !== projectId.value) onProjectChange(id);
}

/** 项目摘要卡上的数字：进该项目今日视图并带 ?filter=<段名>（AC-CP-L5-2）。 */
function goProjectWithFilter(id, filterKey) {
  if (!id) return;
  filter.value = filterKey;
  onProjectChange(id);
}

/** 项目摘要卡 [进入项目]：项目驾驶舱（AC-CP-L5-1）。 */
function enterProject(id) {
  // 项目 ID 必须走 query：路由 /project/overview 没有 :id 参数，
  // 用 params 会被丢掉，落进「无项目」的项目页（侧栏随即可切成平台侧目录）。
  if (id) go(router, 'dashboard', { id });
}

watch(
  () => route.query.project_id,
  () => {
    const next = readProjectId();
    if (next === projectId.value) return;
    projectId.value = next;
    load();
  },
);

watch(
  () => route.query.projects_limit,
  () => {
    const next = readProjectsLimit();
    if (next !== projectsLimit.value) projectsLimit.value = next;
  },
);

watch(
  () => route.query.filter,
  () => {
    const next = readFilter();
    if (next === filter.value) return;
    filter.value = next;
  },
);

onMounted(async () => {
  await loadProjects();
  load();
});

function onQuickCreated(created) {
  const taskId = created?.task?.task_id;
  const pid = fallbackProjectId.value;
  if (taskId && pid) {
    go(router, 'task-detail', { id: pid, taskId });
  }
}
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">今日待办</h2>
        <div class="page-subtitle">
          <template v-if="isAll">
            全部项目 · 跨项目聚合<span v-if="sortedSummaries.length">
              （{{ sortedSummaries.length }} 个项目）</span>
          </template>
          <template v-else>
            {{ projectName ? `${projectName} · 单项目视图` : '单项目视图' }}
          </template>
          <span v-if="data?.generated_at"> · 生成于 {{ formatTime(data.generated_at) }}</span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button
          size="small"
          type="primary"
          plain
          :disabled="!projectId || isAll || !actorId"
          :title="isAll ? '「全部项目」视图不支持快速改动，请先选择单个项目' : ''"
          @click="quickVisible = true"
        >
          快速改动
        </el-button>
        <el-button size="small" @click="router.push({ name: 'inbox' })">收件箱</el-button>
        <el-button size="small" @click="router.push({ name: 'search' })">全局搜索</el-button>
        <el-button size="small" @click="load">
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
        <el-option
          :label="allProjectCount ? `全部项目（${allProjectCount}）` : '全部项目'"
          value="all"
        />
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="project.name"
          :value="project.project_id"
        />
      </el-select>
      <span class="muted">
        {{ actorId ? '当前主体已选择' : '未选择主体：部分操作不可用' }}
      </span>
      <el-button
        v-if="!actorId"
        size="small"
        text
        type="primary"
        @click="router.push({ name: 'agents' })"
      >
        去选择主体
      </el-button>
      <el-button v-if="filter" size="small" text @click="clearFilter">清除筛选：{{ filter }}</el-button>
    </div>

    <el-alert
      v-if="!projectId"
      type="warning"
      show-icon
      :closable="false"
      title="请先选择项目，或选择「全部项目」查看跨项目汇总"
      style="margin-bottom: 12px"
    />

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      style="margin-bottom: 12px"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="load">重试</el-button>
      </template>
    </el-alert>

    <QuickChangeDialog
      v-model="quickVisible"
      :project-id="fallbackProjectId"
      :actor-id="actorId"
      @created="onQuickCreated"
    />

    <ProjectMetrics :metrics="metrics" />

    <div v-if="isAll" class="panel" style="margin-bottom: 12px">
      <div class="panel__head">
        <span class="panel__title">项目摘要（{{ sortedSummaries.length }}）</span>
        <span class="muted">按「需要我处理」降序；点卡片进该项目今日待办，点数字带筛选</span>
      </div>

      <div v-if="visibleSummaries.length" class="project-grid">
        <div
          v-for="summary in visibleSummaries"
          :key="summary.project_id"
          class="project-card clickable"
          role="button"
          :title="`切换到 ${projectLabel(summary.project_id, summary.name)}`"
          @click="goProject(summary.project_id)"
        >
          <div class="project-card__name">
            {{ projectLabel(summary.project_id, summary.name) }}
          </div>
          <div class="project-card__counts">
            <span
              class="clickable"
              title="查看该项目「需要我处理」"
              @click.stop="goProjectWithFilter(summary.project_id, 'needs_you')"
            >
              需要你 <b>{{ summary.counts?.needs_you ?? '—' }}</b>
            </span>
            <span
              class="clickable"
              title="查看该项目「受阻」"
              @click.stop="goProjectWithFilter(summary.project_id, 'blocked')"
            >
              受阻 <b>{{ summary.counts?.blocked ?? '—' }}</b>
            </span>
            <span
              class="clickable"
              title="查看该项目「待检查影响」"
              @click.stop="goProjectWithFilter(summary.project_id, 'impacts')"
            >
              待检查 <b>{{ summary.counts?.impacts_to_check ?? '—' }}</b>
            </span>
            <span
              class="clickable"
              title="查看该项目「记忆健康」"
              @click.stop="goProjectWithFilter(summary.project_id, 'memory')"
            >
              记忆 <b>{{ summary.counts?.memory_health ?? '—' }}</b>
            </span>
          </div>
          <div class="project-card__actions">
            <el-button size="small" @click.stop="enterProject(summary.project_id)">
              进入项目
            </el-button>
          </div>
        </div>
      </div>

      <div v-else class="muted" style="padding: 8px 2px">
        <template v-if="hasActiveProjects">项目摘要暂不可用（响应缺少 projects[]）。</template>
        <template v-else>还没有启用的项目。</template>
        <el-button
          v-if="hasActiveProjects"
          size="small"
          text
          type="primary"
          style="margin-left: 8px"
          @click="load"
        >
          重试
        </el-button>
      </div>

      <div v-if="hiddenProjectCount > 0" style="margin-top: 8px">
        <el-button size="small" text type="primary" @click="expandProjects">
          还有 {{ hiddenProjectCount }} 个项目 [展开]
        </el-button>
      </div>
    </div>

    <template v-if="projectId">
      <EmptyState
        v-if="!loading && !error && !hasAny && !filter"
        :description="emptyDescription"
        :height="'200px'"
      >
        <el-button
          v-if="isAll"
          size="small"
          disabled
          title="「全部项目」视图不支持快速改动，请先选择单个项目"
        >
          快速改动
        </el-button>
        <el-button size="small" type="primary" plain @click="router.push({ name: 'platform-overview' })">
          去项目列表
        </el-button>
      </EmptyState>

      <div v-else class="workbench">
        <div v-for="column in visibleColumns" :key="column.key" class="workbench__col">
          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">{{ column.title }}</span>
              <span class="panel__count">
                {{ column.section.total }}
                <span v-if="column.section.total > column.rows.length">
                  （已显示 {{ column.rows.length }}）
                </span>
              </span>
            </div>

            <div class="toolbar" style="margin-bottom: 8px">
              <el-tag size="small" :type="column.badge.type" effect="plain">
                {{ column.badge.text }}
              </el-tag>
              <span class="muted">
                {{ isAll ? '跨项目待办，已标注项目' : '点击跳到对象详情，ctrl/⌘+点击开新标签' }}
              </span>
            </div>

            <el-alert
              v-if="column.section.error"
              type="error"
              :closable="false"
              show-icon
              :title="`本栏加载失败：${column.section.error}`"
              style="margin-bottom: 8px"
            >
              <template #default>
                <el-button size="small" text type="primary" @click="load">重试</el-button>
              </template>
            </el-alert>

            <div
              v-if="column.rows.length === 0 && !column.section.error"
              class="muted"
              style="padding: 8px 2px"
            >
              {{ column.emptyText }}
            </div>

            <div
              v-for="row in column.rows"
              :key="row.key"
              class="queue-item clickable"
              role="button"
              :title="row.title"
              @click="open(row, $event)"
            >
              <div class="queue-item__title">
                <span v-if="isAll" class="project-prefix">[{{ rowProjectLabel(row) }}]</span>
                {{ row.title }}
              </div>
              <div class="queue-item__meta">
                <el-tag size="small" effect="plain">{{ kindText(row.kind) }}</el-tag>
                <el-tag v-if="rowStatus(row)" size="small" :type="rowStatus(row).type" effect="light">
                  {{ rowStatus(row).text }}
                </el-tag>
                <span v-for="meta in row.meta" :key="meta.label + meta.value" class="muted">
                  {{ meta.label }} {{ meta.value }}
                </span>
                <span v-if="row.id" class="id-chip" :title="row.id">
                  <span class="mono">{{ shortId8(row.id) }}</span>
                  <el-button link size="small" @click.stop="copyId(row.id)">复制</el-button>
                </span>
                <span v-if="row.time" class="muted">{{ formatTime(row.time) }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-if="filter === 'memory'" class="workbench__col">
          <div class="panel">
            <div class="panel__head">
              <span class="panel__title">记忆健康</span>
              <span class="panel__count">{{ countText('memory_health') }}</span>
            </div>
            <template v-if="isAll">
              <div class="muted" style="padding: 8px 2px">
                全部项目视图：记忆健康按项目汇总（P2-spec F23）。
              </div>
              <div v-if="memoryList.length" class="desc-grid">
                <template v-for="row in memoryList" :key="row.project_id">
                  <span class="desc-label">{{ projectLabel(row.project_id, row.name) }}</span>
                  <span>
                    缺口 {{ row.memory_health ?? '—' }} · 过期 {{ row.stale_decisions ?? '—' }} ·
                    缺理由 {{ row.missing_rationale ?? '—' }}
                  </span>
                </template>
              </div>
              <div v-else class="muted">后端未返回按项目的记忆健康明细。</div>
            </template>
            <template v-else>
              <div class="desc-grid">
                <span class="desc-label">registry profile</span>
                <span>{{ memoryDetail.registry_profile || '—' }}</span>
                <span class="desc-label">层数</span>
                <span>{{ memoryDetail.layer_count ?? '—' }}</span>
                <span class="desc-label">过期决定</span>
                <span>{{ memoryDetail.stale_decisions ?? '—' }}</span>
                <span class="desc-label">缺理由</span>
                <span>{{ memoryDetail.missing_rationale ?? '—' }}</span>
              </div>
              <div v-if="memoryDetail.definitions" class="muted" style="margin-top: 8px">
                <div v-for="(text, key) in memoryDetail.definitions" :key="key">
                  {{ key }}：{{ text }}
                </div>
              </div>
              <el-alert
                v-if="memoryDetail.error"
                type="error"
                :closable="false"
                show-icon
                :title="`记忆健康加载失败：${memoryDetail.error}`"
                style="margin-top: 8px"
              />
              <div v-if="memoryHref" style="margin-top: 10px">
                <el-button size="small" @click="router.push(memoryHref)">去质量缺口</el-button>
              </div>
            </template>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.id-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}

.id-chip .el-button {
  font-size: 12px;
  opacity: 0.55;
}

.id-chip:hover .el-button {
  opacity: 1;
}

.project-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 8px;
}

.project-card {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border);
  border-radius: 6px;
  padding: 10px 12px;
}

.project-card:hover {
  border-color: var(--el-color-primary-light-5);
}

.project-card__name {
  font-weight: 600;
  margin-bottom: 6px;
}

.project-card__counts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
}

.project-card__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

.project-prefix {
  color: var(--el-color-primary);
  font-weight: 600;
}
</style>
