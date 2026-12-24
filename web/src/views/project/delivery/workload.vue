<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import { shortId } from '../../../ids.js';

const route = useRoute();
const router = useRouter();
const projectId = route.query.project_id;

const loading = ref(false);
const data = ref(null);
const error = ref('');

const summary = computed(() => data.value?.summary ?? {});
const actors = computed(() => data.value?.actors ?? []);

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

async function load() {
  if (!projectId) return;
  loading.value = true;
  error.value = '';
  try {
    // 只看成员负载：不再取趋势/指派分析那部分数据
    data.value = await api.getWorkload({ project_id: projectId });
  } catch (err) {
    error.value = errorMessage(err, '加载工作负载失败');
  } finally {
    loading.value = false;
  }
}

function openTasks(actorId) {
  router.push({
    name: 'tasks',
    params: { id: projectId },
    query: actorId ? { assignee_id: actorId } : {},
  });
}

function loadWidth(actor) {
  const ratio = Number(actor.load_ratio ?? 0);
  return `${Math.min(100, Math.round(ratio * 100))}%`;
}

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">工作负载</h2>
        <div class="page-subtitle">
          只看成员：谁在处理、谁空闲、谁指派超时
          <span v-if="data" class="muted">　指派 SLA：{{ data.assignment_sla_hours }} 小时</span>
        </div>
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

    <EmptyState v-if="!loading && !data" description="暂无工作负载数据" :height="'200px'" />

    <template v-else-if="data">
      <div class="metric-grid">
        <div class="metric-card">
          <div class="metric-card__label">成员</div>
          <div class="metric-card__value">{{ summary.actors ?? 0 }}</div>
        </div>
        <div class="metric-card metric-card--danger">
          <div class="metric-card__label">超载</div>
          <div class="metric-card__value">{{ summary.overloaded ?? 0 }}</div>
        </div>
        <div class="metric-card metric-card--warning">
          <div class="metric-card__label">指派超时</div>
          <div class="metric-card__value">{{ summary.overdue ?? 0 }}</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <span class="panel__title">成员负载</span>
          <span class="muted">负载 = 已指派 + 处理中 + 待评审；容量按 {{ data.capacity }} 计</span>
        </div>

        <EmptyState v-if="actors.length === 0" description="该项目还没有 active 成员" :height="'120px'" />
        <el-table v-else :data="actors" size="small" border>
          <el-table-column label="成员" min-width="180">
            <template #default="{ row }">
              <div>{{ row.display_name }}</div>
              <IdText :id="row.actor_id" muted />
            </template>
          </el-table-column>
          <el-table-column label="类型" width="90">
            <template #default="{ row }">{{ row.type === 'agent' ? 'Agent' : '人员' }}</template>
          </el-table-column>
          <el-table-column label="已指派" width="90" prop="assigned_open" />
          <el-table-column label="处理中" width="90" prop="claimed" />
          <el-table-column label="待评审" width="90" prop="submitted" />
          <el-table-column label="指派超时" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.overdue_assigned > 0" size="small" type="danger" effect="plain">
                {{ row.overdue_assigned }}
              </el-tag>
              <span v-else class="muted">0</span>
            </template>
          </el-table-column>
          <el-table-column label="负载" min-width="180">
            <template #default="{ row }">
              <div class="load-bar">
                <div class="load-bar__fill" :class="`load-bar__fill--${row.load_status}`" :style="{ width: loadWidth(row) }" />
              </div>
              <div class="muted">{{ row.total_load }} / {{ row.capacity }}（{{ row.load_ratio }}）</div>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="LOAD_TYPE[row.load_status] || 'info'" effect="plain">
                {{ LOAD_TEXT[row.load_status] || row.load_status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近活跃" width="150">
            <template #default="{ row }">{{ row.last_active ? formatTime(row.last_active) : '—' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="120">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click="openTasks(row.actor_id)">看任务</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

    </template>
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

.metric-unit {
  font-size: 14px;
  margin-left: 2px;
  color: var(--sap-muted);
}

.metric-grid--compact {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 12px;
}

.trend-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.trend-legend {
  display: flex;
  gap: 14px;
  font-size: 12px;
  color: var(--sap-muted);
  margin: 8px 0;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  margin-right: 4px;
}

.dot--assigned { background: #5b8ff9; }
.dot--claimed { background: #5ad8a6; }
.dot--submitted { background: #f6bd16; }
.dot--reassigned { background: #e8684a; }

.trend-chart {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 160px;
  padding-top: 8px;
  overflow-x: auto;
}

.trend-col {
  flex: 1 0 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 18px;
}

.trend-bars {
  display: flex;
  align-items: flex-end;
  gap: 1px;
  height: 130px;
  width: 100%;
}

.trend-bar {
  flex: 1;
  min-height: 1px;
  border-radius: 2px 2px 0 0;
}

.trend-bar--assigned { background: #5b8ff9; }
.trend-bar--claimed { background: #5ad8a6; }
.trend-bar--submitted { background: #f6bd16; }
.trend-bar--reassigned { background: #e8684a; }

.trend-date {
  font-size: 10px;
  color: var(--sap-muted);
  white-space: nowrap;
}

.top-reassigned {
  margin-top: 8px;
}

.top-reassigned__title {
  font-size: 12px;
  color: var(--sap-muted);
  margin-bottom: 6px;
}

.top-reassigned__row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: 13px;
}

.top-reassigned__row > span:first-child {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

@media (max-width: 768px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
