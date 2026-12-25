<script setup>
// P0 Inbox：通知 + 待评审 + 待检查影响，一个入口。
// 契约见 docs/p0/P0-brief.md §1.1/§1.2/§3.2 与 docs/p0/P0-spec.md §2.2/§4.2。
// unread 只过滤通知；待评审/待检查影响没有「已读」，只有「已评审/已处置」。
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import { itemTarget, shortId8 } from '../../../nav.js';
import { copyText } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';
import { loadProjectOptions } from '../../../project-list.js';

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const error = ref('');
const data = ref(null);
const actorId = ref(localStorage.getItem('sap.actorId') || '');
const unreadOnly = ref(true);
const marking = ref('');
const projects = ref([]);

/** P2-brief §5/§7：项目筛选。「全部项目」是默认值，与旧版（未按项目过滤）行为一致。 */
const ALL_PROJECTS = 'all';

const projectId = ref(readProjectId());

function readProjectId() {
  // 只认 URL：?project_id=all 是深链；未带参数按「全部项目」，
  // 不回落 localStorage，避免被其他页面的项目选择意外收窄。
  const value = route.query.project_id;
  return (Array.isArray(value) ? String(value[0]) : String(value || '')) || ALL_PROJECTS;
}

const isAll = computed(() => projectId.value === ALL_PROJECTS);
/** 跨项目模式不把 'all' 当项目 id 用；回落为空，交给 itemTarget 按 kind 处理。 */
const fallbackProjectId = computed(() => (isAll.value ? '' : projectId.value));
const scopeName = computed(
  () =>
    (isAll.value
      ? '全部项目'
      : projects.value.find((project) => project.project_id === projectId.value)?.name) ||
    projectId.value,
);

/** 兼容 { total, items } 与旧数组形状；组失败时后端返回 { error }。 */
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

/** 行内项目名：优先后端 project_name，其次用项目列表按 project_id 兜底。 */
function projectNameOf(item) {
  if (item?.project_name) return item.project_name;
  const pid = item?.project_id;
  if (!pid || pid === ALL_PROJECTS) return '';
  return projects.value.find((project) => project.project_id === pid)?.name || '';
}

/** 无 project_id（如 scope_project_id 为 NULL 的影响项）归入「未归属」，不丢弃。 */
const UNOWNED_LABEL = '未归属';

function projectLabelOf(item) {
  if (!item?.project_id) return UNOWNED_LABEL;
  return projectNameOf(item) || shortId8(item.project_id);
}

/** 选择器第一项「全部项目（N）」：N = active 项目数（P2-spec §5.3）。 */
const allProjectCount = computed(
  () => projects.value.filter((project) => !project.status || project.status === 'active').length,
);

const notifications = computed(() => section('notifications'));
const reviewRequests = computed(() => section('review_requests'));
const impacts = computed(() => section('impacts_to_check'));

/** 未读徽标只统计通知（P0-brief Q3）。 */
const unreadCount = computed(() => {
  const value = data.value?.unread_count;
  if (typeof value === 'number') return value;
  return notifications.value.items.filter((item) => !item.read_at).length;
});

function notificationRows() {
  return notifications.value.items.map((item) => ({
    key: item.notification_id || `${item.ref_type}-${item.ref_id}`,
    id: item.notification_id || item.ref_id || '',
    kind: item.ref_type || 'notification',
    title: item.title || item.kind || '通知',
    subtitle: item.body || '',
    meta: item.kind || '',
    time: item.created_at || '',
    project_id: item.project_id || fallbackProjectId.value,
    project_name: projectNameOf(item),
    project_label: projectLabelOf(item),
    href: item.href || '',
    ref_type: item.ref_type || '',
    ref_id: item.ref_id || '',
    notification_id: item.notification_id || '',
    unread: !item.read_at,
  }));
}

function reviewRows() {
  return reviewRequests.value.items.map((item) => ({
    key: item.task_id || item.id,
    id: item.task_id || item.id || '',
    kind: 'task',
    title: item.title || `待评审：${item.purpose || '任务'}`,
    subtitle: [item.submitter ? `提交人 ${item.submitter}` : '', item.purpose || '']
      .filter(Boolean)
      .join(' · '),
    meta: item.status || 'submitted',
    time: item.submitted_at || item.updated_at || item.created_at || '',
    project_id: item.project_id || fallbackProjectId.value,
    project_name: projectNameOf(item),
    project_label: projectLabelOf(item),
    href: item.href || '',
  }));
}

function impactRows() {
  return impacts.value.items.map((item) => ({
    key: item.impact_item_id || item.id,
    id: item.impact_item_id || item.id || '',
    kind: 'impact',
    title: item.title || `待检查影响：${item.target_type || '对象'}`.trim(),
    subtitle: [item.target_type || '', item.change_id ? `变更 ${item.change_id}` : '']
      .filter(Boolean)
      .join(' · '),
    meta: item.assessment_status || 'to_check',
    time: item.updated_at || item.created_at || '',
    project_id: item.project_id || fallbackProjectId.value,
    project_name: projectNameOf(item),
    project_label: projectLabelOf(item),
    href: item.href || '',
  }));
}

const groups = computed(() => [
  {
    key: 'notifications',
    title: '通知',
    section: notifications.value,
    rows: notificationRows(),
    emptyText: unreadOnly.value ? '通知：没有未读' : '通知：暂无',
  },
  {
    key: 'reviews',
    title: '待评审',
    section: reviewRequests.value,
    rows: reviewRows(),
    emptyText: '待评审：没有待评审的任务',
  },
  {
    key: 'impacts',
    title: '待检查影响',
    section: impacts.value,
    rows: impactRows(),
    emptyText: '待检查影响：没有待检查项',
  },
]);

const hasAny = computed(() => groups.value.some((group) => group.rows.length > 0));

function open(row) {
  if (row.notification_id) {
    markRead(row);
    return;
  }
  router.push(itemTarget(row, fallbackProjectId.value));
}

/** 通知点击：先标记已读，再按 ref_type 跳转；已读失败也允许继续跳转。 */
async function markRead(row) {
  if (actorId.value && row.notification_id) {
    marking.value = row.notification_id;
    try {
      await api.readNotification(row.notification_id, { actor_id: actorId.value });
    } catch (err) {
      ElMessage.error(errorMessage(err, '标记已读失败'));
    } finally {
      marking.value = '';
    }
    await load();
  }
  const target = notificationTarget(row);
  if (target) router.push(target);
}

function notificationTarget(row) {
  const pid = row.project_id || fallbackProjectId.value;
  if (row.ref_type === 'requirement' && pid) {
    return { name: 'requirement-detail', params: { id: pid, requirementId: row.ref_id } };
  }
  if (row.ref_type === 'task' && pid) {
    return { name: 'task-detail', params: { id: pid, taskId: row.ref_id } };
  }
  if (row.ref_type === 'impact_item' && pid) {
    return { name: 'changes', params: { id: pid } };
  }
  if (row.href) return itemTarget(row, pid);
  return pid ? { name: 'dashboard', query: { project_id: pid } } : { name: 'platform-overview' };
}

/** 只影响通知，不影响待评审/待检查影响（P0-brief Q3）。 */
async function markAllRead() {
  if (!actorId.value) {
    ElMessage.warning('未选择主体，无法标记已读');
    return;
  }
  try {
    await api.readAllNotifications({ actor_id: actorId.value });
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '标记已读失败'));
  }
}

async function copyId(id) {
  if (!id) return;
  const ok = await copyText(id);
  if (ok) ElMessage.success('已复制完整 ID');
  else ElMessage.error('复制失败');
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.inbox({
      actor_id: actorId.value || undefined,
      project_id: projectId.value,
      unread: unreadOnly.value ? '1' : undefined,
      limit: 20,
    });
  } catch (err) {
    // 聚合接口尚未上线时给出可行动提示，而不是裸 HTTP 404。
    error.value =
      err?.status === 404
        ? '收件箱聚合接口尚未上线（缺少 GET /sap-cloud/api/inbox），请稍后重试或联系负责人'
        : errorMessage(err, '加载收件箱失败');
    data.value = null;
  } finally {
    loading.value = false;
  }
}

async function loadProjects() {
  projects.value = await loadProjectOptions();
}

/** 切换项目筛选：'全部项目' 也写进 URL（?project_id=all），保证深链可分享。 */
function onProjectChange(value) {
  projectId.value = value || ALL_PROJECTS;
  router.replace({ query: { ...route.query, project_id: projectId.value } });
  // projectId 已更新，route 监听会跳过，这里只加载一次。
  load();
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

onMounted(() => {
  loadProjects();
  load();
});
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">收件箱</h2>
        <div class="page-subtitle">
          {{ scopeName }} · 通知未读 {{ unreadCount }} · 待评审 {{ reviewRequests.total }} ·
          待检查影响 {{ impacts.total }}
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button size="small" :disabled="!actorId || unreadCount === 0" @click="markAllRead">
          通知全部已读
        </el-button>
        <el-button size="small" @click="load">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="!actorId"
      type="info"
      show-icon
      :closable="false"
      title="未选择主体：收件箱按当前主体过滤，部分操作不可用"
      style="margin-bottom: 12px"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="router.push({ name: 'agents' })">
          去选择主体
        </el-button>
      </template>
    </el-alert>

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

    <div class="toolbar">
      <el-select
        v-model="projectId"
        filterable
        placeholder="全部项目"
        style="width: 240px"
        @change="onProjectChange"
      >
        <el-option :label="allProjectCount ? `全部项目（${allProjectCount}）` : '全部项目'" value="all" />
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="project.name"
          :value="project.project_id"
        />
      </el-select>
      <el-checkbox v-model="unreadOnly" @change="load">只显示未读通知</el-checkbox>
      <span class="muted">
        项目筛选：{{ isAll ? '全部项目' : scopeName }}；未读只作用于通知，待评审/待检查影响没有「已读」
      </span>
    </div>

    <EmptyState
      v-if="!loading && !error && !hasAny"
      :description="`${scopeName}：${unreadOnly ? '没有未读事项' : '收件箱是空的'}`"
      :height="'200px'"
    >
      <el-button size="small" @click="router.push({ name: 'today' })">回到今日待办</el-button>
    </EmptyState>

    <div v-else class="obs-grid">
      <div v-for="group in groups" :key="group.key" class="panel">
        <div class="panel__head">
          <span class="panel__title">{{ group.title }}</span>
          <span class="panel__count">
            {{ group.section.total }}
            <span v-if="group.section.total > group.rows.length">
              （已显示 {{ group.rows.length }}）
            </span>
          </span>
        </div>

        <el-alert
          v-if="group.section.error"
          type="error"
          :closable="false"
          show-icon
          :title="`本组加载失败：${group.section.error}`"
          style="margin-bottom: 8px"
        >
          <template #default>
            <el-button size="small" text type="primary" @click="load">重试</el-button>
          </template>
        </el-alert>

        <div v-if="group.rows.length === 0 && !group.section.error" class="muted" style="padding: 8px 2px">
          {{ group.emptyText }}
        </div>

        <div
          v-for="row in group.rows"
          :key="row.key"
          class="queue-item clickable"
          role="button"
          :title="row.subtitle || row.title"
          @click="open(row)"
        >
          <div class="queue-item__title">
            <span v-if="isAll" class="project-prefix">[{{ row.project_label }}]</span>
            {{ row.title }}
            <el-tag v-if="row.unread" size="small" type="danger" effect="light">未读</el-tag>
          </div>
          <div v-if="row.subtitle" class="muted">{{ row.subtitle }}</div>
          <div class="queue-item__meta">
            <el-tag size="small" effect="plain">{{ row.meta || row.kind }}</el-tag>
            <span v-if="row.id" class="id-chip" :title="row.id">
              <span class="mono">{{ shortId8(row.id) }}</span>
              <el-button link size="small" @click.stop="copyId(row.id)">复制</el-button>
            </span>
            <span v-if="row.time" class="muted">{{ formatTime(row.time) }}</span>
            <el-button
              v-if="row.unread && row.notification_id"
              size="small"
              text
              :loading="marking === row.notification_id"
              @click.stop="markRead(row)"
            >
              标记已读
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.project-prefix {
  color: var(--el-color-primary);
  font-weight: 600;
}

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
</style>
