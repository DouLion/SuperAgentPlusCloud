<script setup>
// 平台侧记忆分层：九层的定义（存什么 / 谁写 / 何时读 / 边界 / 失效）。
// 层数、名称、顺序由 docs/memory-layers.json 驱动，前端不硬编码。
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import PageShell from '../../../components/PageShell.vue';
import Panel from '../../../components/Panel.vue';
import EmptyState from '../../../components/EmptyState.vue';

const loading = ref(false);
const registry = ref(null);
const error = ref('');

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

const layerLabels = computed(() => {
  const map = Object.create(null);
  for (const layer of layers.value) if (layer?.id) map[layer.id] = layer.label || layer.id;
  return map;
});

function labelOf(id) {
  return layerLabels.value[id] || id || '—';
}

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
  try {
    registry.value = await api.getMemoryLayers();
  } catch (err) {
    error.value = errorMessage(err, '加载记忆分层失败');
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <PageShell title="记忆分层" subtitle="九层记忆的定义：存什么、谁写、何时读、边界与失效">
    <div v-loading="loading">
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
          Center 只持有 center-api 落点的层（L4 领域 / L5 权威 / L6 反馈 / L7 团队约定）；
          其余层由 Git、会话、MPAC、EntireContext、文件系统各自维护，这里只登记规则。
        </div>
      </el-alert>

      <Panel title="分层定义">
        <el-table v-if="layers.length" :data="layers" size="small" border>
          <el-table-column label="层" min-width="200">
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
          <el-table-column label="类型 / 存储" min-width="140">
            <template #default="{ row }">
              <div>{{ row.kind || '—' }}</div>
              <div class="muted mono">{{ row.storage || '—' }}</div>
            </template>
          </el-table-column>
          <el-table-column label="放什么" min-width="240">
            <template #default="{ row }">{{ row.description || '—' }}</template>
          </el-table-column>
          <el-table-column label="写入" min-width="190">
            <template #default="{ row }">
              <div>{{ row.write?.when || '—' }}</div>
              <div class="muted">{{ row.write?.mechanism || '—' }}</div>
              <div class="muted">写入方：{{ ownerText(row.write?.owner) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="读取" min-width="180">
            <template #default="{ row }">
              <div>{{ row.read?.when || '—' }}</div>
              <div class="muted">范围：{{ scopeText(row.read?.scope) }}</div>
              <div class="muted">预算：{{ limitText(row.read?.limit) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="失效" min-width="170">
            <template #default="{ row }">
              <div>{{ row.retention || '—' }}</div>
              <div class="muted">失败：{{ failureText(row.failure_mode) }}</div>
            </template>
          </el-table-column>
        </el-table>
        <EmptyState v-else description="registry 未返回分层" :height="'160px'" />
      </Panel>

      <Panel title="读取场景">
        <el-table v-if="readProfiles.length" :data="readProfiles" size="small" border>
          <el-table-column label="场景" min-width="170">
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
        <EmptyState v-else description="registry 未返回读取场景" :height="'120px'" />
      </Panel>

      <Panel title="读取预算">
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
      </Panel>
    </div>
  </PageShell>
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