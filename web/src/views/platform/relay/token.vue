<script setup>
// 令牌页：中转站视角的凭据与调用统计。
// 统一 sap_ 凭据：既能登录，也能调 API（提交任务、模型调用）。
// 统计接口未就绪，先落壳 + 本地汇总。
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';

const loading = ref(false);
const members = ref([]);
const models = ref([]);
const error = ref('');

const activeMembers = computed(() => members.value.filter((one) => one.credential));
const noCodeMembers = computed(() => members.value.filter((one) => !one.credential));

const stats = computed(() => ({
  total: members.value.length,
  withToken: activeMembers.value.length,
  withoutToken: noCodeMembers.value.length,
  models: models.value.length,
}));

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [memberData, modelData] = await Promise.all([
      api.listMembers({ page: 1, page_size: 100 }),
      api.listLlmModels().catch(() => ({ items: [] })),
    ]);
    members.value = memberData.items ?? [];
    models.value = modelData.items ?? [];
  } catch (err) {
    error.value = errorMessage(err, '加载令牌数据失败');
  } finally {
    loading.value = false;
  }
}

/** 复制某个成员的凭据提示（凭据明文只在发码时给一次，这里只提示去成员页） */
function guide() {
  ElMessage.info('凭据明文只在发码那一刻显示，请到「成员」页发码并立刻保存');
}

onMounted(load);
</script>

<template>
  <PageShell title="令牌" subtitle="sap_ 凭据 · 登录与 API 调用共用" v-loading="loading">
    <template #actions>
      <el-button size="small" @click="load">刷新</el-button>
      <el-button size="small" @click="guide">怎么发码</el-button>
    </template>

    <el-alert v-if="error" type="error" show-icon :closable="false" :title="error" class="token__alert" />

    <div class="token__stats">
      <div class="token__stat">
        <span class="token__stat-value">{{ stats.total }}</span>
        <span class="token__stat-label">成员总数</span>
      </div>
      <div class="token__stat">
        <span class="token__stat-value">{{ stats.withToken }}</span>
        <span class="token__stat-label">已发凭据</span>
      </div>
      <div class="token__stat">
        <span class="token__stat-value">{{ stats.withoutToken }}</span>
        <span class="token__stat-label">未发凭据</span>
      </div>
      <div class="token__stat">
        <span class="token__stat-value">{{ stats.models }}</span>
        <span class="token__stat-label">可用模型</span>
      </div>
    </div>

    <Panel title="凭据状态">
      <el-table :data="members" size="small" border>
        <el-table-column type="index" label="序号" width="56" />
        <el-table-column label="姓名" width="90" prop="display_name" show-overflow-tooltip />
        <el-table-column label="账号" width="110">
          <template #default="{ row }">{{ row.username || '—' }}</template>
        </el-table-column>
        <el-table-column label="组织" width="110">
          <template #default="{ row }">{{ row.org || '—' }}</template>
        </el-table-column>
        <el-table-column label="凭据" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.credential" size="small" type="success" effect="plain">已发</el-tag>
            <span v-else class="muted">未发</span>
          </template>
        </el-table-column>
        <el-table-column label="最后使用" width="140">
          <template #default="{ row }">{{ formatTime(row.credential?.last_used_at) }}</template>
        </el-table-column>
        <el-table-column label="签发时间" width="140">
          <template #default="{ row }">{{ formatTime(row.credential?.created_at) }}</template>
        </el-table-column>
      </el-table>
    </Panel>

    <Panel title="模型权限">
      <p class="token__hint">
        当前有 {{ models.length }} 个模型。成员能使用哪些模型，需要在模型配置里按成员授权——
        这部分接口还没就绪，先保留入口。
      </p>
      <el-table v-if="models.length" :data="models" size="small" border>
        <el-table-column label="模型名" min-width="160" prop="name" />
        <el-table-column label="服务商" width="120" prop="provider" />
        <el-table-column label="模型标识" min-width="180" prop="model" />
        <el-table-column label="当前" width="80">
          <template #default="{ row }">
            <el-tag v-if="row.is_default" size="small" type="success" effect="plain">当前</el-tag>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
      </el-table>
    </Panel>
  </PageShell>
</template>

<style scoped>
.token__alert {
  margin-bottom: var(--sap-gap);
}

.token__stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--sap-gap);
}

.token__stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--sap-pad);
  background: var(--sap-bg-card);
  border-radius: var(--sap-radius);
}

.token__stat-value {
  font-size: var(--sap-font-xl);
  font-weight: 600;
  color: var(--sap-text);
}

.token__stat-label {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.token__hint {
  margin: 0;
  font-size: var(--sap-font-sm);
  line-height: 1.6;
  color: var(--sap-text-secondary);
}

.muted {
  color: var(--sap-muted);
}

@media (max-width: 900px) {
  .token__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>