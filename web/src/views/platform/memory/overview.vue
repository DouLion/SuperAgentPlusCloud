<script setup>
// 平台侧记忆总览：跨项目的记忆存量、缺口与全局检索。
// 项目侧看单个项目的九层；这里看所有项目加起来是什么样，并能一次查全部项目。
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import { hrefToPath } from '../../../nav.js';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import EmptyState from '../../../components/EmptyState.vue';

const router = useRouter();

const loading = ref(false);
const error = ref('');
const data = ref(null);
const queryText = ref('');
const queryResult = ref(null);
const querying = ref(false);

const layers = computed(() => data.value?.layers ?? []);
const projects = computed(() => data.value?.projects ?? []);
const totals = computed(() => data.value?.totals ?? {});

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.platformMemoryOverview();
  } catch (err) {
    error.value = errorMessage(err, '加载跨项目记忆失败');
  } finally {
    loading.value = false;
  }
}

async function runQuery() {
  if (!queryText.value.trim()) {
    queryResult.value = null;
    return;
  }
  querying.value = true;
  try {
    queryResult.value = await api.searchMemory({ q: queryText.value });
  } catch (err) {
    ElMessage.error(errorMessage(err, '检索失败'));
  } finally {
    querying.value = false;
  }
}

function goToMemoryItem(row) {
  const target = hrefToPath(row.href);
  if (target) router.push(target);
}

onMounted(load);
</script>

<template>
  <PageShell title="记忆总览" subtitle="跨项目的记忆存量、缺口与检索">
    <div v-loading="loading">
      <el-alert
        v-if="error"
        type="error"
        show-icon
        :closable="false"
        :title="error"
        class="card-gap"
      />

      <Panel title="检索全部项目的记忆">
        <div class="toolbar">
          <el-input
            v-model="queryText"
            clearable
            placeholder="想查什么直接输：比如「降雨绑定」「hru_psta」「RunModel.jar」"
            style="width: 420px"
            @keyup.enter="runQuery"
            @clear="runQuery"
          />
          <el-button size="small" type="primary" :loading="querying" @click="runQuery">查询</el-button>
        </div>
        <EmptyState
          v-if="!queryResult"
          description="跨平台检索主干 / 材料 / 需求 / 决定 / 任务 / 反馈 / 约定"
          :height="'100px'"
        />
        <el-table v-else-if="queryResult.items.length" :data="queryResult.items" size="small" border>
          <el-table-column label="层" width="150">
            <template #default="{ row }">
              <el-tag size="small" effect="plain">{{ row.layer }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="110">
            <template #default="{ row }">{{ row.type_label }}</template>
          </el-table-column>
          <el-table-column label="内容" min-width="320">
            <template #default="{ row }">
              <div>{{ row.title }}</div>
              <div class="muted">{{ row.snippet }}</div>
            </template>
          </el-table-column>
          <el-table-column label="更新" width="150">
            <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
          </el-table-column>
          <el-table-column label="打开" width="80">
            <template #default="{ row }">
              <el-button size="small" text type="primary" @click="goToMemoryItem(row)">打开</el-button>
            </template>
          </el-table-column>
        </el-table>
        <EmptyState v-else description="没有匹配的记忆" :height="'100px'" />
      </Panel>

      <div class="metric-grid">
        <div class="metric-card">
          <div class="metric-card__label">项目</div>
          <div class="metric-card__value">{{ totals.projects ?? 0 }}</div>
        </div>
        <div class="metric-card">
          <div class="metric-card__label">记忆条数</div>
          <div class="metric-card__value">{{ totals.items ?? 0 }}</div>
        </div>
        <div class="metric-card metric-card--warning">
          <div class="metric-card__label">缺口</div>
          <div class="metric-card__value">{{ totals.gaps ?? 0 }}</div>
        </div>
        <div class="metric-card">
          <div class="metric-card__label">层数</div>
          <div class="metric-card__value">{{ totals.layers ?? 0 }}</div>
        </div>
      </div>

      <Panel title="分层（跨项目）">
        <el-table v-if="layers.length" :data="layers" size="small" border>
          <el-table-column label="层" min-width="200">
            <template #default="{ row }">
              <div>{{ row.label }}</div>
              <div class="muted mono">{{ row.id }} · {{ row.storage }}</div>
            </template>
          </el-table-column>
          <el-table-column label="条数" width="100" align="right">
            <template #default="{ row }">{{ row.items }}</template>
          </el-table-column>
          <el-table-column label="缺口" width="90" align="right">
            <template #default="{ row }">
              <el-tag v-if="row.gaps" size="small" type="warning" effect="light">{{ row.gaps }}</el-tag>
              <span v-else class="muted">0</span>
            </template>
          </el-table-column>
          <el-table-column label="覆盖项目" width="110" align="right">
            <template #default="{ row }">{{ row.covered_projects }}</template>
          </el-table-column>
          <el-table-column label="保留" min-width="200">
            <template #default="{ row }">{{ row.retention || '—' }}</template>
          </el-table-column>
        </el-table>
        <EmptyState v-else description="暂无分层数据" :height="'140px'" />
      </Panel>

      <Panel title="各项目记忆">
        <el-table v-if="projects.length" :data="projects" size="small" border>
          <el-table-column label="项目" min-width="200">
            <template #default="{ row }">{{ row.name }}</template>
          </el-table-column>
          <el-table-column label="可管层" width="100" align="right">
            <template #default="{ row }">{{ row.manageable_layers }}</template>
          </el-table-column>
          <el-table-column label="条数" width="100" align="right">
            <template #default="{ row }">{{ row.items }}</template>
          </el-table-column>
          <el-table-column label="缺口" width="90" align="right">
            <template #default="{ row }">
              <el-tag v-if="row.gaps" size="small" type="warning" effect="light">{{ row.gaps }}</el-tag>
              <span v-else class="muted">0</span>
            </template>
          </el-table-column>
          <el-table-column label="外部层" width="100" align="right">
            <template #default="{ row }">{{ row.external_layers }}</template>
          </el-table-column>
        </el-table>
        <EmptyState v-else description="暂无项目" :height="'140px'" />
      </Panel>
    </div>
  </PageShell>
</template>