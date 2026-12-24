<script setup>
// 记忆分层：9 层的定义（存什么 / 谁写 / 何时读 / 边界 / 失效）+ 本项目每层存量与保留策略。
// 层数、名称、顺序全部由 registry 驱动（docs/memory-layers.json），前端不硬编码层数。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import EmptyState from '../../../components/EmptyState.vue';

const route = useRoute();
const projectId = computed(() => String(route.query.project_id || ''));

const loading = ref(false);
const registry = ref(null);
const overview = ref(null);
const policyRows = ref([]);
const error = ref('');

const policyDialog = ref(false);
const policySubmitting = ref(false);
const policyForm = reactive({
  layer_id: '',
  retention: '',
  archive_after_days: null,
  keep_count: null,
  note: '',
});

const layers = computed(() => {
  const list = Array.isArray(registry.value?.layers) ? registry.value.layers : [];
  return [...list].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0));
});

const readProfiles = computed(() => (
  Array.isArray(registry.value?.read_profiles) ? registry.value.read_profiles : []
));

const invariants = computed(() => (
  registry.value?.invariants && typeof registry.value.invariants === 'object'
    ? registry.value.invariants
    : {}
));

const statsByLayer = computed(() => {
  const map = new Map((overview.value?.layers ?? []).map((one) => [one.id, one]));
  return layers.value.map((layer) => ({ ...layer, ...(map.get(layer.id) ?? {}) }));
});

const layerLabels = computed(() => {
  const map = Object.create(null);
  for (const layer of layers.value) if (layer?.id) map[layer.id] = layer.label || layer.id;
  return map;
});

function labelOf(id) {
  return layerLabels.value[id] || id || '—';
}

function policyOf(layerId) {
  return policyRows.value.find((one) => one.layer_id === layerId) ?? null;
}

function scopeText(scope) {
  if (!Array.isArray(scope) || scope.length === 0) return '不限';
  return scope.join(' / ');
}

function limitText(limit) {
  return limit == null ? '不限' : `≤ ${limit} 条`;
}

function failureText(value) {
  const map = { block: '阻断任务', degrade: '降级', ignore: '忽略' };
  return map[value] || value || '—';
}

function ownerText(value) {
  const map = { human: '人', agent: 'Agent', rule: '规则' };
  return map[value] || value || '—';
}

async function load() {
  if (!projectId.value) return;
  loading.value = true;
  error.value = '';
  const [registryResult, overviewResult, policyResult] = await Promise.allSettled([
    api.getMemoryLayers(),
    api.getMemoryOverview({ project_id: projectId.value }),
    api.getMemoryPolicy({ project_id: projectId.value }),
  ]);
  if (registryResult.status === 'fulfilled') registry.value = registryResult.value;
  else error.value = errorMessage(registryResult.reason, '加载记忆分层失败');
  if (overviewResult.status === 'fulfilled') overview.value = overviewResult.value;
  if (policyResult.status === 'fulfilled') policyRows.value = policyResult.value?.policy ?? [];
  loading.value = false;
}

function openPolicy(layer) {
  const current = policyOf(layer.id);
  Object.assign(policyForm, {
    layer_id: layer.id,
    retention: current?.retention || layer.retention || '',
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
      project_id: projectId.value,
      layer_id: policyForm.layer_id,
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

onMounted(load);
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">记忆分层</h2>
        <div class="page-subtitle">
          九层记忆各自存什么、谁写、何时读、边界与失效方式
          <span v-if="overview">　本项目可管 {{ overview.totals.manageable_layers }} / {{ overview.totals.layers }} 层</span>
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
      class="card-gap"
    />

    <el-alert v-if="registry" type="info" show-icon :closable="false" class="card-gap">
      <template #title>
        层数、名称、顺序由 <span class="mono">docs/memory-layers.json</span> 决定：当前 profile
        <strong>{{ registry.profile }}</strong> 共 <strong>{{ layers.length }}</strong> 层。
      </template>
      <div class="muted">
        Center 只能管 center-api 落点的层（L4 领域 / L5 权威 / L6 反馈 / L7 团队约定）；
        Git、会话、MPAC、EntireContext、证据层只登记策略，写入仍走各自入口。
      </div>
    </el-alert>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">分层定义（{{ layers.length }} 层）</span>
        <span class="panel__count">层名 / 类型 / 存储 / 写入 / 读取 / 边界 / 失效 / 本项目存量</span>
      </div>
      <el-table v-if="layers.length" :data="statsByLayer" size="small" border>
        <el-table-column label="层" min-width="190">
          <template #default="{ row }">
            <div class="layer-name">{{ row.label || row.id }}</div>
            <div class="muted mono">{{ row.id }}</div>
            <div class="tag-row">
              <el-tag size="small" :type="row.required ? 'info' : 'warning'" effect="plain">
                {{ row.required ? '必需' : '可选' }}
              </el-tag>
              <el-tag size="small" effect="plain">{{ row.authority || '—' }}</el-tag>
              <el-tag size="small" :type="row.mutable ? 'warning' : 'info'" effect="plain">
                {{ row.mutable ? '可改' : '不可改' }}
              </el-tag>
              <el-tag size="small" :type="row.cross_project ? 'success' : 'info'" effect="plain">
                {{ row.cross_project ? '跨项目' : '仅本项目' }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="类型 / 存储" min-width="130">
          <template #default="{ row }">
            <div>{{ row.kind || '—' }}</div>
            <div class="muted mono">{{ row.storage || '—' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="本项目存量" width="110" align="right">
          <template #default="{ row }">
            <span v-if="row.manageable">{{ row.count ?? 0 }}</span>
            <span v-else class="muted">外部</span>
            <div v-if="row.gaps" class="muted">缺口 {{ row.gaps }}</div>
          </template>
        </el-table-column>
        <el-table-column label="最后更新" width="150">
          <template #default="{ row }">
            <span v-if="row.last_updated">{{ formatTime(row.last_updated) }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="写入" min-width="180">
          <template #default="{ row }">
            <div>{{ row.write?.when || '—' }}</div>
            <div class="muted">{{ row.write?.mechanism || '—' }}</div>
            <div class="muted">写入方：{{ ownerText(row.write?.owner) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="读取" min-width="170">
          <template #default="{ row }">
            <div>{{ row.read?.when || '—' }}</div>
            <div class="muted">范围：{{ scopeText(row.read?.scope) }}</div>
            <div class="muted">预算：{{ limitText(row.read?.limit) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="失效 / 保留" min-width="170">
          <template #default="{ row }">
            <div>{{ row.retention || '—' }}</div>
            <div class="muted">
              {{ row.retention_source === 'project' ? '本项目覆盖' : 'registry 默认' }}
            </div>
            <div class="muted">失败：{{ failureText(row.failure_mode) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="110">
          <template #default="{ row }">
            <el-button size="small" text type="primary" @click="openPolicy(row)">设置策略</el-button>
          </template>
        </el-table-column>
      </el-table>
      <EmptyState v-else description="registry 未返回分层" :height="'160px'" />
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">读取场景（{{ readProfiles.length }}）</span>
        <span class="panel__count">必读层 / 按需层</span>
      </div>
      <el-table v-if="readProfiles.length" :data="readProfiles" size="small" border>
        <el-table-column label="场景" min-width="160">
          <template #default="{ row }">
            <div>{{ row.label || row.id }}</div>
            <div class="muted mono">{{ row.id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="必读层" min-width="280">
          <template #default="{ row }">
            <div class="tag-row">
              <el-tag v-for="id in row.layers || []" :key="`r-${id}`" size="small" type="primary" effect="light">
                {{ labelOf(id) }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="按需层" min-width="240">
          <template #default="{ row }">
            <div class="tag-row">
              <el-tag
                v-for="id in row.optional_layers || []"
                :key="`o-${id}`"
                size="small"
                effect="plain"
                class="optional-tag"
              >
                {{ labelOf(id) }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="muted" style="padding: 8px 2px">registry 未返回读取场景</div>
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">读取预算</span>
        <span class="panel__count">硬边界：超了就不要读</span>
      </div>
      <div class="tag-row">
        <el-tag size="small" effect="plain">决策 ≤ {{ invariants.max_decision_items ?? '—' }}</el-tag>
        <el-tag size="small" effect="plain">协作 ≤ {{ invariants.max_coordination_items ?? '—' }}</el-tag>
        <el-tag size="small" effect="plain">领域 ≤ {{ invariants.max_domain_items ?? '—' }}</el-tag>
        <el-tag size="small" effect="plain">权威 ≤ {{ invariants.max_authority_items ?? '—' }}</el-tag>
        <el-tag size="small" effect="plain">经验 ≤ {{ invariants.max_experience_items ?? '—' }}</el-tag>
        <el-tag size="small" effect="plain">检索 ≤ {{ invariants.max_search_hits ?? '—' }}</el-tag>
        <el-tag size="small" effect="plain">单次文本 ≤ {{ invariants.max_text_chars ?? '—' }} 字符</el-tag>
        <el-tag size="small" effect="plain">默认只看 active：{{ invariants.default_fresh_only ? '是' : '否' }}</el-tag>
        <el-tag size="small" effect="plain">默认跨项目：{{ invariants.default_cross_project ? '是' : '否' }}</el-tag>
      </div>
    </div>

    <el-dialog v-model="policyDialog" title="设置保留策略" width="520px">
      <el-form label-width="96px">
        <el-form-item label="层">
          <span class="mono">{{ policyForm.layer_id }}</span>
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
.layer-name {
  font-size: 13px;
  font-weight: 600;
}

.tag-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.optional-tag {
  border-style: dashed;
}
</style>