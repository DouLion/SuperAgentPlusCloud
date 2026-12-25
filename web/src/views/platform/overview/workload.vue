<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, errorMessage } from '../../../api.js';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import { go } from '../../../nav.js';

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const data = ref(null);
const error = ref('');
const loadDays = ref(Number(route.query.days) || 14);
const loadGranularity = ref(String(route.query.granularity) || 'day');
const loadSort = ref(String(route.query.sort) || 'load');

const totals = computed(() => data.value?.totals ?? {});
const projects = computed(() => data.value?.projects ?? []);

const LOAD_TEXT = {
  overloaded: '超载',
  balanced: '饱和',
  free: '空闲',
};

const LOAD_TYPE = {
  overloaded: 'danger',
  balanced: 'warning',
  free: 'success',
};

const ROLE_LABELS = {
  owner: '负责人',
  contributor: '执行者',
  reviewer: '评审者',
  direction: '方向负责人',
  publisher: '发布者',
  observer: '观察者',
};

function roleLabel(role) {
  return ROLE_LABELS[role] ?? role;
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.getWorkloadOverview({
      days: loadDays.value,
      granularity: loadGranularity.value,
      sort: loadSort.value,
    });
  } catch (err) {
    error.value = errorMessage(err, '加载跨项目负载失败');
  } finally {
    loading.value = false;
  }
}

function changeDays(days) {
  loadDays.value = days;
  router.replace({
    query: { ...route.query, days, granularity: loadGranularity.value, sort: loadSort.value },
  });
  load();
}

function changeGranularity(value) {
  loadGranularity.value = value;
  router.replace({
    query: { ...route.query, days: loadDays.value, granularity: value, sort: loadSort.value },
  });
  load();
}

function changeSort(value) {
  loadSort.value = value;
  router.replace({
    query: { ...route.query, days: loadDays.value, granularity: loadGranularity.value, sort: value },
  });
  load();
}

function loadWidth(row) {
  const ratio = Number(row.load_ratio ?? 0);
  return `${Math.min(100, Math.round(ratio * 100))}%`;
}

function openWorkload(projectId) {
  go(router, 'workload', { id: projectId });
}

watch(() => route.query.days, (value) => {
  const days = Number(value) || 14;
  if (days !== loadDays.value) {
    loadDays.value = days;
    load();
  }
});

watch(() => route.query.granularity, (value) => {
  const granularity = String(value || 'day');
  if (granularity !== loadGranularity.value) {
    loadGranularity.value = granularity;
    load();
  }
});

watch(() => route.query.sort, (value) => {
  const sort = String(value || 'load');
  if (sort !== loadSort.value) {
    loadSort.value = sort;
    load();
  }
});

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">跨项目负载</h2>
        <div class="page-subtitle">所有项目的容量占用、超载、超时与改派</div>
      </div>
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      class="error-alert"
    >
      <template #default>
        <el-button size="small" @click="load">重试</el-button>
      </template>
    </el-alert>

    <template v-if="data">
      <div class="metric-grid">
        <div class="metric-card">
          <div class="metric-card__label">项目数</div>
          <div class="metric-card__value">{{ totals.projects ?? 0 }}</div>
        </div>
        <div class="metric-card">
          <div class="metric-card__label">总容量</div>
          <div class="metric-card__value">{{ totals.capacity ?? 0 }}</div>
        </div>
        <div
          class="metric-card"
          :class="{ 'metric-card--warning': (totals.total_load ?? 0) > (totals.capacity ?? 0) }"
        >
          <div class="metric-card__label">总负载</div>
          <div class="metric-card__value">{{ totals.total_load ?? 0 }}</div>
        </div>
        <div class="metric-card metric-card--danger">
          <div class="metric-card__label">超载项目</div>
          <div class="metric-card__value">{{ totals.overloaded_projects ?? 0 }}</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel__head panel__head--wrap">
          <span class="panel__title">项目负载</span>
          <div class="trend-actions">
            <el-radio-group v-model="loadDays" size="small" @change="changeDays">
              <el-radio-button :value="7">7 天</el-radio-button>
              <el-radio-button :value="14">14 天</el-radio-button>
              <el-radio-button :value="30">30 天</el-radio-button>
              <el-radio-button :value="90">90 天</el-radio-button>
            </el-radio-group>
            <el-radio-group v-model="loadGranularity" size="small" @change="changeGranularity">
              <el-radio-button value="day">按日</el-radio-button>
              <el-radio-button value="week">按周</el-radio-button>
              <el-radio-button value="month">按月</el-radio-button>
            </el-radio-group>
            <el-radio-group v-model="loadSort" size="small" @change="changeSort">
              <el-radio-button value="load">按负载率</el-radio-button>
              <el-radio-button value="capacity">按角色容量</el-radio-button>
            </el-radio-group>
          </div>
        </div>

        <EmptyState v-if="projects.length === 0" description="还没有 active 项目" :height="'160px'" />
        <el-table v-else :data="projects" size="small" border>
          <el-table-column label="项目" min-width="200">
            <template #default="{ row }">
              <div>{{ row.project_name }}</div>
              <IdText :id="row.project_id" muted />
            </template>
          </el-table-column>
          <el-table-column label="容量" width="110">
            <template #default="{ row }">
              {{ row.capacity }}
              <span class="muted">（{{ row.capacity_source === 'project' ? '项目' : '默认' }}）</span>
            </template>
          </el-table-column>
          <el-table-column label="负载" min-width="200">
            <template #default="{ row }">
              <div class="load-bar">
                <div
                  class="load-bar__fill"
                  :class="`load-bar__fill--${row.load_status}`"
                  :style="{ width: loadWidth(row) }"
                />
              </div>
              <div class="muted">{{ row.total_load }} / {{ row.capacity }}（{{ row.load_ratio }}）</div>
            </template>
          </el-table-column>
          <el-table-column label="指派超时" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.overdue_total > 0" size="small" type="danger" effect="plain">
                {{ row.overdue_total }}
              </el-tag>
              <span v-else class="muted">0</span>
            </template>
          </el-table-column>
          <el-table-column label="改派" width="80" prop="reassignment_total" />
          <el-table-column label="超载成员" width="100" prop="overloaded_actors" />
          <el-table-column label="角色容量" min-width="220">
            <template #default="{ row }">
              <template v-if="row.role_capacities && Object.keys(row.role_capacities).length">
                <el-tag
                  v-for="(cap, role) in row.role_capacities"
                  :key="role"
                  size="small"
                  effect="plain"
                  class="role-tag"
                >
                  {{ roleLabel(role) }} {{ cap }}
                </el-tag>
              </template>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="LOAD_TYPE[row.load_status] || 'info'" effect="plain">
                {{ LOAD_TEXT[row.load_status] || row.load_status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="110">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click="openWorkload(row.project_id)">看负载</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </template>

    <EmptyState v-else-if="!loading" description="暂无跨项目负载数据" :height="'200px'" />
  </div>
</template>

<style scoped>
.error-alert {
  margin-bottom: 12px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.metric-card {
  background: var(--sap-bg-soft);
  border: 1px solid var(--sap-border);
  border-radius: 8px;
  padding: 14px 16px;
}

.metric-card--danger {
  border-color: var(--sap-danger, #d9534f);
}

.metric-card--warning {
  border-color: var(--sap-warning, #d48806);
}

.metric-card__label {
  font-size: 12px;
  color: var(--sap-muted);
  margin-bottom: 6px;
}

.metric-card__value {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.2;
}

.load-bar {
  height: 8px;
  background: var(--sap-bg-soft);
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 4px;
}

.load-bar__fill {
  height: 100%;
  background: var(--sap-success, #52c41a);
  transition: width 0.2s ease;
}

.load-bar__fill--balanced {
  background: var(--sap-warning, #d48806);
}

.load-bar__fill--overloaded {
  background: var(--sap-danger, #d9534f);
}

.role-tag {
  margin-right: 4px;
  margin-bottom: 2px;
}

.panel__head--wrap {
  flex-wrap: wrap;
}

.trend-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

@media (max-width: 768px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
