<script setup>
// 记忆分层里的「一层」：定义 + 存量 + 这一层的内容清单 + 策略 + 该层检索。
// 九层各有自己的 URL 子域（/project/memory/<layer>、/platform/memory/<layer>），
// 页面文件只是薄壳，逻辑都在这里，避免九份重复代码。
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { formatTime } from '../status.js';
import { hrefToPath } from '../nav.js';
import EmptyState from './EmptyState.vue';

const props = defineProps({
  /** 层 id：instruction / working / coordination / decision / domain / authority / experience / shared / evidence */
  layer: { type: String, required: true },
  /** project：本项目视角；platform：跨项目视角 */
  scope: { type: String, default: 'project' },
  projectId: { type: String, default: '' },
});

const loading = ref(false);
const error = ref('');
const registry = ref(null);
const overview = ref(null);
const layerData = ref(null);
const policy = ref(null);

const queryText = ref('');
const queryResult = ref(null);
const querying = ref(false);

const policyDialog = ref(false);
const policySubmitting = ref(false);
const policyForm = reactive({
  retention: '',
  archive_after_days: null,
  keep_count: null,
  note: '',
});

const layer = computed(() => (
  (registry.value?.layers ?? []).find((one) => one.id === props.layer) ?? null
));

const stats = computed(() => (
  (overview.value?.layers ?? []).find((one) => one.id === props.layer) ?? null
));

const items = computed(() => layerData.value?.items ?? []);
const total = computed(() => layerData.value?.total ?? 0);
const manageable = computed(() => Boolean(stats.value?.manageable));
const isExternal = computed(() => layer.value && !manageable.value);

function scopeText(scope) {
  if (!Array.isArray(scope) || scope.length === 0) return '不限';
  return scope.join(' / ');
}

function limitText(limit) {
  return limit == null ? '不限' : `≤ ${limit} 条`;
}

function ownerText(value) {
  const map = { human: '人', agent: 'Agent', rule: '规则' };
  return map[value] || value || '—';
}

function failureText(value) {
  const map = { block: '阻断任务', degrade: '降级', ignore: '忽略' };
  return map[value] || value || '—';
}

async function load() {
  loading.value = true;
  error.value = '';
  const projectIdValue = props.scope === 'project' ? props.projectId : null;
  const [registryResult, overviewResult, layerResult] = await Promise.allSettled([
    api.getMemoryLayers(),
    props.scope === 'project'
      ? api.getMemoryOverview({ project_id: props.projectId })
      : api.platformMemoryOverview(),
    api.getMemoryLayerItems({ layer: props.layer, project_id: projectIdValue }),
  ]);
  if (registryResult.status === 'fulfilled') registry.value = registryResult.value;
  else error.value = errorMessage(registryResult.reason, '加载记忆分层失败');
  if (overviewResult.status === 'fulfilled') overview.value = overviewResult.value;
  if (layerResult.status === 'fulfilled') layerData.value = layerResult.value;
  else layerData.value = null;
  loading.value = false;
}

async function runQuery() {
  if (!queryText.value.trim()) {
    queryResult.value = null;
    return;
  }
  querying.value = true;
  try {
    queryResult.value = await api.searchMemory({
      q: queryText.value,
      project_id: props.scope === 'project' ? props.projectId : null,
      layer: props.layer,
    });
  } catch (err) {
    ElMessage.error(errorMessage(err, '检索失败'));
  } finally {
    querying.value = false;
  }
}

function goToItem(row) {
  const target = hrefToPath(row.href);
  if (target) window.location.assign(`/sap-cloud${target}`);
}

function openPolicy() {
  const current = stats.value;
  Object.assign(policyForm, {
    retention: current?.retention || layer.value?.retention || '',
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
      project_id: props.projectId,
      layer_id: props.layer,
      retention: policyForm.retention.trim(),
      archive_after_days: policyForm.archive_after_days ?? null,
      keep_count: policyForm.keep_count ?? null,
      note: policyForm.note.trim() || undefined,
    });
    ElMessage.success('保留策略已保存');
    policyDialog.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    policySubmitting.value = false;
  }
}

watch(() => props.layer, load);
onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <el-alert v-if="error" type="error" show-icon :closable="false" :title="error" class="card-gap" />

    <el-alert v-if="layer" type="info" show-icon :closable="false" class="card-gap">
      <template #title>
        {{ layer.label }}（<span class="mono">{{ layer.id }}</span>）· 存储 {{ layer.storage }}
        <el-tag size="small" effect="plain" style="margin-left: 8px">{{ layer.kind }}</el-tag>
        <el-tag size="small" effect="plain" style="margin-left: 4px">{{ layer.authority }}</el-tag>
        <el-tag size="small" effect="plain" style="margin-left: 4px">
          {{ layer.mutable ? '可改' : '不可改' }}
        </el-tag>
        <el-tag size="small" effect="plain" style="margin-left: 4px">
          {{ layer.cross_project ? '跨项目' : '仅本项目' }}
        </el-tag>
      </template>
      <div class="muted">{{ layer.description }}</div>
    </el-alert>

    <div v-if="layer" class="panel">
      <div class="panel__head">
        <span class="panel__title">层契约</span>
        <span class="panel__count">
          {{ isExternal ? '外部存储：Center 只登记规则，不代写' : 'Center 持有：可直接管理' }}
        </span>
      </div>
      <el-row :gutter="16">
        <el-col :xs="24" :md="8">
          <div class="fact">
            <div class="fact__label">放什么</div>
            <div>{{ layer.description || '—' }}</div>
          </div>
          <div class="fact">
            <div class="fact__label">写入</div>
            <div>{{ layer.write?.when || '—' }}</div>
            <div class="muted">{{ layer.write?.mechanism || '—' }}</div>
            <div class="muted">写入方：{{ ownerText(layer.write?.owner) }}</div>
          </div>
        </el-col>
        <el-col :xs="24" :md="8">
          <div class="fact">
            <div class="fact__label">读取</div>
            <div>{{ layer.read?.when || '—' }}</div>
            <div class="muted">范围：{{ scopeText(layer.read?.scope) }}</div>
            <div class="muted">预算：{{ limitText(layer.read?.limit) }}</div>
          </div>
          <div class="fact">
            <div class="fact__label">失效</div>
            <div>{{ layer.retention || '—' }}</div>
            <div class="muted">失败：{{ failureText(layer.failure_mode) }}</div>
          </div>
        </el-col>
        <el-col :xs="24" :md="8">
          <div class="fact">
            <div class="fact__label">{{ scope === 'project' ? '本项目存量' : '跨项目存量' }}</div>
            <div class="fact__value">{{ manageable ? (stats?.count ?? 0) : '外部' }}</div>
            <div v-if="stats?.last_updated" class="muted">最后更新 {{ formatTime(stats.last_updated) }}</div>
            <div v-if="stats?.gaps" class="muted">缺口 {{ stats.gaps }} 处</div>
            <div v-if="stats?.parts?.length" class="muted">
              {{ stats.parts.map((one) => `${one.label} ${one.count}`).join(' · ') }}
            </div>
          </div>
          <div v-if="manageable && scope === 'project'" class="fact">
            <div class="fact__label">保留策略</div>
            <div>{{ stats?.retention || '—' }}</div>
            <div class="muted">
              {{ stats?.retention_source === 'project' ? '本项目覆盖' : 'registry 默认' }}
              <span v-if="stats?.archive_after_days"> · 超 {{ stats.archive_after_days }} 天可归档</span>
            </div>
            <el-button size="small" text type="primary" @click="openPolicy">设置策略</el-button>
          </div>
        </el-col>
      </el-row>
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">这一层的内容（{{ total }}）</span>
        <span class="panel__count">显示前 {{ items.length }} 条</span>
      </div>
      <EmptyState v-if="!items.length" :description="isExternal ? '这一层不在 Center 里（外部存储）' : '这一层还没有内容'" :height="'140px'" />
      <el-table v-else :data="items" size="small" border>
        <el-table-column label="类型" width="110">
          <template #default="{ row }">{{ row.type_label }}</template>
        </el-table-column>
        <el-table-column label="内容" min-width="320">
          <template #default="{ row }">
            <div>{{ row.title }}</div>
            <div class="muted">{{ row.snippet }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.status" size="small" effect="plain">{{ row.status }}</el-tag>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="更新" width="150">
          <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
        </el-table-column>
        <el-table-column label="打开" width="80">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="goToItem(row)">打开</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">在这一层里查</span>
        <span class="panel__count">只搜这一层，不混其他层</span>
      </div>
      <div class="toolbar">
        <el-input
          v-model="queryText"
          clearable
          placeholder="关键词"
          style="width: 320px"
          @keyup.enter="runQuery"
          @clear="runQuery"
        />
        <el-button size="small" type="primary" :loading="querying" @click="runQuery">查询</el-button>
      </div>
      <EmptyState v-if="!queryResult" description="输入关键词，只在这一层里找" :height="'90px'" />
      <el-table v-else-if="queryResult.items.length" :data="queryResult.items" size="small" border>
        <el-table-column label="类型" width="110">
          <template #default="{ row }">{{ row.type_label }}</template>
        </el-table-column>
        <el-table-column label="内容" min-width="360">
          <template #default="{ row }">
            <div>{{ row.title }}</div>
            <div class="muted">{{ row.snippet }}</div>
          </template>
        </el-table-column>
        <el-table-column label="更新" width="150">
          <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
        </el-table-column>
      </el-table>
      <EmptyState v-else description="这一层里没有匹配的内容" :height="'90px'" />
    </div>

    <el-dialog v-model="policyDialog" title="设置保留策略" width="520px">
      <el-form label-width="96px">
        <el-form-item label="层">
          <span class="mono">{{ layer }}</span>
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
.fact {
  margin-bottom: 16px;
}

.fact__label {
  font-size: 12px;
  color: var(--sap-muted);
  margin-bottom: 4px;
}

.fact__value {
  font-size: 20px;
  font-weight: 600;
}
</style>