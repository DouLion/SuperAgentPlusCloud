<script setup>
// P0 Search：全局搜索需求、任务、主干、制品、事件。
// 契约见 docs/p0/P0-brief.md §1.1/§1.2/§3.3 与 docs/p0/P0-spec.md §2.3/§4.3。
// q 保留在 URL；空 query 不请求；total/offset/has_more 支持「加载更多」。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { itemTarget, shortId8 } from '../../../nav.js';
import { copyText } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';
import { loadProjectOptions } from '../../../project-list.js';

const route = useRoute();
const router = useRouter();

const LIMIT = 20;
const TYPE_ORDER = ['requirement', 'trunk', 'task', 'artifact', 'event'];
const TYPE_TEXT = {
  requirement: '需求',
  trunk: '主干',
  task: '任务',
  artifact: '制品',
  event: '事件',
};

const loading = ref(false);
const error = ref('');
const searched = ref(false);
const items = ref([]);
const total = ref(0);
const hasMore = ref(false);
const offset = ref(0);
const projects = ref([]);

const keyword = ref(readQuery('q'));
function normalizeProjectId(value) {
  const text = String(value || '').trim();
  return text === 'all' ? '' : text;
}

const projectId = ref(normalizeProjectId(readQuery('project_id') || localStorage.getItem('sap.projectId')));

let timer = null;

function readQuery(key) {
  const value = route.query[key];
  return Array.isArray(value) ? String(value[0] || '') : String(value || '');
}

const groups = computed(() => {
  const buckets = new Map();
  for (const item of items.value) {
    const type = item.type || 'other';
    if (!buckets.has(type)) buckets.set(type, []);
    buckets.get(type).push(item);
  }
  const ordered = [...buckets.keys()].sort((a, b) => {
    const ai = TYPE_ORDER.indexOf(a);
    const bi = TYPE_ORDER.indexOf(b);
    return (ai === -1 ? TYPE_ORDER.length : ai) - (bi === -1 ? TYPE_ORDER.length : bi);
  });
  return ordered.map((type) => ({
    type,
    label: TYPE_TEXT[type] || type,
    rows: buckets.get(type),
  }));
});

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (char) => {
    if (char === '&') return '&amp;';
    if (char === '<') return '&lt;';
    if (char === '>') return '&gt;';
    if (char === '"') return '&quot;';
    return '&#39;';
  });
}

/** 标题命中片段用 <mark>；先转义再包标签，避免把服务端文本当 HTML。 */
function highlight(text) {
  const raw = escapeHtml(text);
  const q = keyword.value.trim();
  if (!q) return raw;
  const pattern = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    return raw.replace(new RegExp(pattern, 'gi'), (match) => `<mark>${match}</mark>`);
  } catch {
    return raw;
  }
}

function open(item) {
  router.push(itemTarget(item, item.project_id || projectId.value));
}

async function copyId(id) {
  if (!id) return;
  const ok = await copyText(id);
  if (ok) ElMessage.success('已复制完整 ID');
  else ElMessage.error('复制失败');
}

async function loadProjects() {
  projects.value = await loadProjectOptions();
}

/** 项目 ID → 项目名；查不到时退回短 ID（至少能看出是哪条）。 */
function projectNameOf(projectId) {
  const hit = projects.value.find((one) => one.project_id === projectId || one.value === projectId);
  return hit?.name || hit?.label || shortId8(projectId);
}

/** reset=true 表示新查询（清空旧结果）；false 表示加载更多。 */
async function run(reset = true) {
  const q = keyword.value.trim();
  if (!q) {
    items.value = [];
    total.value = 0;
    hasMore.value = false;
    offset.value = 0;
    error.value = '';
    searched.value = false;
    return;
  }
  if (reset) offset.value = 0;
  loading.value = true;
  error.value = '';
  try {
    const res = await api.search({
      q,
      project_id: projectId.value || undefined,
      limit: LIMIT,
      offset: offset.value,
    });
    const rows = res?.items || [];
    total.value = typeof res?.total === 'number' ? res.total : rows.length;
    hasMore.value = Boolean(res?.has_more);
    items.value = reset ? rows : [...items.value, ...rows];
    searched.value = true;
    if (reset) syncQuery(q);
  } catch (err) {
    error.value = errorMessage(err, '搜索失败');
    if (reset) {
      items.value = [];
      total.value = 0;
      hasMore.value = false;
    }
  } finally {
    loading.value = false;
  }
}

function loadMore() {
  offset.value += LIMIT;
  run(false);
}

/** 把关键词写回 URL，刷新或分享链接后仍能复现同一次搜索。 */
function syncQuery(q) {
  const query = { ...route.query, q };
  if (projectId.value) query.project_id = projectId.value;
  else delete query.project_id;
  if (route.query.q === q && route.query.project_id === query.project_id) return;
  router.replace({ query });
}

/** 输入防抖：停止输入 300ms 后自动搜索；回车立即搜索。 */
function onInput() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    run(true);
  }, 300);
}

function onEnter() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  run(true);
}

function onProjectChange(id) {
  projectId.value = normalizeProjectId(id);
  if (id) localStorage.setItem('sap.projectId', id);
  if (keyword.value.trim()) run(true);
}

watch(
  () => route.query.q,
  (value) => {
    const next = Array.isArray(value) ? String(value[0] || '') : String(value || '');
    if (next === keyword.value.trim()) return;
    keyword.value = next;
    if (next) run(true);
  },
);

onMounted(() => {
  loadProjects();
  if (keyword.value.trim()) run(true);
});

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">全局搜索</h2>
        <div class="page-subtitle">
          搜索需求原文、任务目的、主干陈述与理由、制品名称、事件理由
          <span v-if="searched"> · 共 {{ total }} 条结果</span>
        </div>
      </div>
    </div>

    <div class="toolbar">
      <el-input
        v-model="keyword"
        clearable
        placeholder="输入关键词，回车或停止输入后自动搜索"
        style="width: 420px"
        @input="onInput"
        @keyup.enter="onEnter"
        @clear="run(true)"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <el-select
        v-model="projectId"
        clearable
        filterable
        placeholder="全部项目"
        style="width: 220px"
        @change="onProjectChange"
      >
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="project.name"
          :value="project.project_id"
        />
      </el-select>
      <el-button size="small" type="primary" :loading="loading" @click="onEnter">搜索</el-button>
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
        <el-button size="small" text type="primary" @click="run(true)">重试</el-button>
      </template>
    </el-alert>

    <EmptyState
      v-if="!loading && !error && !searched"
      description="输入关键词搜索需求、任务、主干、制品、事件"
      :height="'200px'"
    >
      <span class="muted">最少 1 个非空白字符；搜索词会保留在 URL</span>
    </EmptyState>

    <EmptyState
      v-else-if="!loading && !error && searched && total === 0"
      :description="`没有找到与「${keyword.trim()}」相关的结果`"
      :height="'200px'"
    >
      <span class="muted">建议：缩短关键词 / 切换项目范围 / 检查类型筛选</span>
    </EmptyState>

    <div v-else class="card-gap">
      <div v-for="group in groups" :key="group.type" class="panel">
        <div class="panel__head">
          <span class="panel__title">{{ group.label }}</span>
          <span class="panel__count">{{ group.rows.length }}</span>
        </div>

        <div
          v-for="item in group.rows"
          :key="`${item.type}-${item.id}`"
          class="queue-item clickable"
          role="button"
          :title="item.subtitle || item.title"
          @click="open(item)"
        >
          <div class="queue-item__title" v-html="highlight(item.title || '（无标题）')" />
          <div v-if="item.subtitle" class="muted">{{ item.subtitle }}</div>
          <div v-if="item.snippet" class="muted">{{ item.snippet }}</div>
          <div class="queue-item__meta">
            <el-tag size="small" effect="plain">{{ TYPE_TEXT[item.type] || item.type }}</el-tag>
            <span v-if="item.id" class="id-chip" :title="item.id">
              <span class="mono">{{ shortId8(item.id) }}</span>
              <el-button link size="small" @click.stop="copyId(item.id)">复制</el-button>
            </span>
            <span v-if="item.project_id" class="muted">项目 {{ projectNameOf(item.project_id) }}</span>
            <span v-if="item.score !== undefined && item.score !== null" class="muted">
              相关度 {{ item.score }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="hasMore" style="text-align: center; margin-top: 8px">
        <el-button size="small" :loading="loading" @click="loadMore">
          加载更多（已显示 {{ items.length }} / {{ total }}）
        </el-button>
      </div>
    </div>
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

:deep(mark) {
  background: var(--el-color-warning-light-7, var(--el-color-warning-light-9));
  color: inherit;
  padding: 0 1px;
  border-radius: 2px;
}
</style>
