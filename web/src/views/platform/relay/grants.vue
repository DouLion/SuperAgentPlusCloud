<script setup>
// 模型授权：选一个模型，勾选哪些成员能用。管理员始终可用全部模型。
// 交互是「选模型 → 勾选成员」：授权/取消立即落库，不做批量暂存。
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import EmptyState from '../../../components/EmptyState.vue';

const loading = ref(false);
const saving = ref(false);
const error = ref('');

const models = ref([]);
const actors = ref([]);
const grants = ref([]);
const modelId = ref('');

const TYPE_TEXT = { human: '成员', agent: 'Agent', service: '服务账号' };

const selectedModel = computed(
  () => models.value.find((one) => one.model_id === modelId.value) || null,
);

/** 当前模型已授权的成员：actor_id → 授权行。 */
const grantedByActor = computed(() => {
  const map = new Map();
  for (const grant of grants.value) {
    if (grant.model_id === modelId.value) map.set(grant.actor_id, grant);
  }
  return map;
});

const grantedCount = computed(() => grantedByActor.value.size);

function isGranted(actorId) {
  return grantedByActor.value.has(actorId);
}

function formatTime(value) {
  if (!value) return '';
  return String(value).slice(0, 16).replace('T', ' ');
}

async function loadModels() {
  const data = await api.listLlmModels();
  models.value = data?.items ?? [];
  if (!modelId.value || !models.value.some((one) => one.model_id === modelId.value)) {
    modelId.value = models.value[0]?.model_id ?? '';
  }
}

async function loadActors() {
  const data = await api.listActors({});
  actors.value = Array.isArray(data) ? data : (data?.items ?? []);
}

async function loadGrants() {
  const data = await api.listModelGrants(modelId.value ? { model_id: modelId.value } : {});
  grants.value = data?.items ?? [];
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    await loadModels();
    await Promise.all([loadActors(), loadGrants()]);
  } catch (err) {
    error.value = errorMessage(err, '加载模型授权失败');
  } finally {
    loading.value = false;
  }
}

async function switchModel(value) {
  modelId.value = value;
  try {
    await loadGrants();
  } catch (err) {
    error.value = errorMessage(err, '加载授权失败');
  }
}

/** 勾选 = 授权，取消勾选 = 收回；立即生效，失败时回滚勾选状态。 */
async function toggle(actor, checked) {
  if (!modelId.value) {
    ElMessage.warning('请先选择模型');
    return;
  }
  saving.value = true;
  try {
    if (checked) {
      await api.grantModel({ model_id: modelId.value, actor_id: actor.actor_id });
      ElMessage.success(`已允许「${actor.display_name}」使用「${selectedModel.value?.name ?? ''}」`);
    } else {
      await api.revokeGrant(modelId.value, actor.actor_id);
      ElMessage.success(`已收回「${actor.display_name}」的「${selectedModel.value?.name ?? ''}」权限`);
    }
    await loadGrants();
  } catch (err) {
    error.value = errorMessage(err, checked ? '授权失败' : '取消授权失败');
    await loadGrants();
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <PageShell
    title="模型授权"
    subtitle="选一个模型，勾选哪些成员可以使用；管理员始终可用全部模型"
    v-loading="loading"
  >
    <template #actions>
      <el-button size="small" :loading="loading" @click="load">刷新</el-button>
    </template>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      class="grant-alert"
    />

    <div class="grant-grid">
      <Panel title="选择模型">
        <el-select
          :model-value="modelId"
          size="small"
          filterable
          placeholder="选择模型"
          style="width: 100%"
          @update:model-value="switchModel"
        >
          <el-option
            v-for="one in models"
            :key="one.model_id"
            :label="one.name"
            :value="one.model_id"
          />
        </el-select>

        <div v-if="selectedModel" class="model-summary">
          <div class="model-summary__name">{{ selectedModel.name }}</div>
          <div class="model-summary__meta">
            {{ selectedModel.model }} · {{ selectedModel.base_url }}
          </div>
          <div class="model-summary__count">已授权 {{ grantedCount }} 位成员</div>
        </div>

        <EmptyState v-else description="还没有配置模型，请先到「模型管理」新增" />
      </Panel>

      <Panel title="成员授权">
        <template #extra>
          <span class="muted">勾选表示该成员可以使用这个模型</span>
        </template>

        <el-table :data="actors" size="small" v-loading="saving">
          <el-table-column label="可用" width="72">
            <template #default="{ row }">
              <el-checkbox
                :model-value="isGranted(row.actor_id)"
                :disabled="!modelId"
                @change="(value) => toggle(row, value)"
              />
            </template>
          </el-table-column>
          <el-table-column label="成员" min-width="130" prop="display_name" />
          <el-table-column label="账号" min-width="120">
            <template #default="{ row }">
              <span class="muted">{{ row.username || '未设置' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="110">
            <template #default="{ row }">{{ TYPE_TEXT[row.type] || row.type }}</template>
          </el-table-column>
          <el-table-column label="管理员" width="88">
            <template #default="{ row }">
              <el-tag v-if="row.is_admin" size="small" type="primary" effect="plain">是</el-tag>
              <span v-else class="muted">否</span>
            </template>
          </el-table-column>
          <el-table-column label="授权时间" width="150">
            <template #default="{ row }">
              <span class="muted">{{ formatTime(grantedByActor.get(row.actor_id)?.granted_at) || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="110">
            <template #default="{ row }">
              <el-button
                v-if="isGranted(row.actor_id)"
                size="small"
                text
                type="danger"
                @click="toggle(row, false)"
              >
                收回
              </el-button>
              <span v-else class="muted">—</span>
            </template>
          </el-table-column>
          <template #empty>
            <EmptyState description="还没有成员，请先到「成员管理」新增" />
          </template>
        </el-table>
      </Panel>
    </div>
  </PageShell>
</template>

<style scoped>
.grant-alert {
  margin-bottom: var(--sap-gap);
}

.grant-grid {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: var(--sap-gap);
  align-items: start;
}

.model-summary {
  padding: var(--sap-pad);
  background: var(--sap-bg-hover);
  border-radius: var(--sap-radius);
}

.model-summary__name {
  font-size: var(--sap-font-md);
  font-weight: 600;
  color: var(--sap-text);
}

.model-summary__meta {
  margin-top: 4px;
  font-size: var(--sap-font-xs);
  color: var(--sap-text-3);
  word-break: break-all;
}

.model-summary__count {
  margin-top: var(--sap-gap);
  font-size: var(--sap-font-sm);
  color: var(--sap-primary);
}

.muted {
  font-size: var(--sap-font-sm);
  color: var(--sap-text-3);
}
</style>