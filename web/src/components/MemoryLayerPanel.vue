<script setup>
// 记忆分层里的「一层」：定义 + 存量 + 这一层的内容清单 + 策略 + 该层检索。
// 九层各有自己的 URL 子域（/project/memory/<layer>、/platform/memory/<layer>），
// 页面文件只是薄壳，逻辑都在这里，避免九份重复代码。
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../api.js';
import { currentActor } from '../actor.js';
import { formatTime } from '../status.js';
import { hrefToPath } from '../nav.js';
import EmptyState from './EmptyState.vue';
import StatusTag from './StatusTag.vue';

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

// ---- L4 / L6 编辑 ----
// 只有这两层在 Center 里、且项目侧可写：L7 跨项目共享只读，其他层在外部存储。
const DOMAIN_KIND_OPTIONS = [
  { value: 'concept', label: '概念' },
  { value: 'rule', label: '业务规则' },
  { value: 'standard', label: '标准原文' },
  { value: 'process', label: '典型流程' },
  { value: 'term', label: '术语' },
  { value: 'constraint', label: '硬约束' },
];
const EXPERIENCE_CATEGORY_OPTIONS = [
  { value: 'pitfall', label: '踩坑' },
  { value: 'pattern', label: '可复用模式' },
  { value: 'rejected', label: '被否方案' },
  { value: 'discovery', label: '探查结论' },
  { value: 'other', label: '其他' },
];
const SCOPE_OPTIONS = [
  { value: 'project', label: '项目内' },
  { value: 'team', label: '团队共享' },
  { value: 'industry', label: '行业通用' },
];
/** 领域知识与项目经验在层清单里没有状态文案组，这里补中文。 */
const MEMORY_STATUS_TEXT = {
  active: '生效中',
  stale: '待复核',
  superseded: '已被替代',
  retired: '已退役',
};
const MEMORY_STATUS_TYPE = { active: 'success', stale: 'warning', superseded: 'info', retired: 'info' };

const editorDialog = ref(false);
const editorSaving = ref(false);
const editorLoading = ref(false);
const editorMode = ref('create');
const editorRowId = ref('');
const editorForm = reactive({
  topic: '',
  kind: 'concept',
  statement: '',
  rationale: '',
  title: '',
  lesson: '',
  exploration: '',
  category: 'pitfall',
  tags: '',
  scope: 'project',
});
const verifyingId = ref('');

/** 这一层在页面上能写的条目类型；L7 与其他外部层返回空。 */
const editableType = computed(() => {
  if (props.scope !== 'project' || !props.projectId) return '';
  if (props.layer === 'domain') return 'domain_knowledge';
  if (props.layer === 'experience') return 'experience';
  return '';
});

const canWrite = computed(() => Boolean(editableType.value));

const isDomainLayer = computed(() => props.layer === 'domain');

const editorTitle = computed(() => {
  const isDomain = editableType.value === 'domain_knowledge';
  if (editorMode.value === 'create') return isDomain ? '新建领域知识' : '新建项目经验';
  return isDomain ? '编辑领域知识' : '编辑项目经验';
});

function rowEditable(row) {
  return canWrite.value && row.type === editableType.value && row.status !== 'retired';
}

function memoryStatusText(value) {
  return MEMORY_STATUS_TEXT[value] || value || '';
}

function memoryStatusType(value) {
  return MEMORY_STATUS_TYPE[value] || 'info';
}

function splitTags(text) {
  return String(text || '')
    .split(/[,，、\s]+/)
    .map((one) => one.trim())
    .filter(Boolean);
}

function actorId() {
  return currentActor()?.actor_id || '';
}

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

/** 条目类型 → STATUS_MAPS 组；同一条目在各层显示的状态文案必须一致。 */
const STATUS_GROUP_BY_TYPE = {
  trunk_item: 'trunk',
  requirement: 'requirement',
  task: 'task',
  convention_pack: 'convention',
  artifact: 'artifact',
  feedback: 'feedback',
  repository: 'repository',
};

function statusGroupFor(type) {
  return STATUS_GROUP_BY_TYPE[type] || '';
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

/** 范围：project 项目内（权重最高）/ team 团队共享 / industry 行业标准 */
function scopeLabel(value) {
  const map = { platform: '平台', team: '团队', industry: '行业', project: '项目内' };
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

function openCreate() {
  Object.assign(editorForm, {
    topic: '',
    kind: 'concept',
    statement: '',
    rationale: '',
    title: '',
    lesson: '',
    exploration: '',
    category: 'pitfall',
    tags: '',
    scope: 'project',
  });
  editorMode.value = 'create';
  editorRowId.value = '';
  editorDialog.value = true;
}

async function openEdit(row) {
  editorMode.value = 'edit';
  editorRowId.value = row.id;
  editorDialog.value = true;
  editorLoading.value = true;
  try {
    if (editableType.value === 'experience') {
      const detail = await api.getExperience(row.id);
      Object.assign(editorForm, {
        title: detail.title || '',
        lesson: detail.lesson || '',
        exploration: detail.exploration || '',
        category: detail.category || 'pitfall',
        scope: detail.scope || 'project',
        tags: (detail.tags || []).join('，'),
      });
    } else {
      const detail = await api.getDomainKnowledge(row.id);
      Object.assign(editorForm, {
        topic: detail.topic || '',
        kind: detail.kind || 'concept',
        statement: detail.statement || '',
        rationale: detail.rationale || '',
        scope: detail.scope || 'project',
      });
    }
  } catch (err) {
    editorDialog.value = false;
    ElMessage.error(errorMessage(err, '读取这条内容失败'));
  } finally {
    editorLoading.value = false;
  }
}

async function submitEditor() {
  const isExperience = editableType.value === 'experience';
  if (isExperience) {
    if (!editorForm.title.trim()) {
      ElMessage.warning('请填标题：一句话说清这条经验讲什么');
      return;
    }
    if (!editorForm.lesson.trim()) {
      ElMessage.warning('请填结论：下次该怎么做');
      return;
    }
  } else {
    if (!editorForm.topic.trim()) {
      ElMessage.warning('请填主题：这条知识属于哪个主题');
      return;
    }
    if (!editorForm.statement.trim()) {
      ElMessage.warning('请填这条知识讲什么');
      return;
    }
  }

  const creating = editorMode.value === 'create';
  editorSaving.value = true;
  try {
    if (isExperience) {
      const payload = {
        title: editorForm.title.trim(),
        lesson: editorForm.lesson.trim(),
        exploration: editorForm.exploration.trim(),
        category: editorForm.category,
        scope: editorForm.scope,
        tags: splitTags(editorForm.tags),
      };
      if (creating) {
        const created = await api.createExperience({
          ...payload,
          project_id: props.projectId,
          created_by: actorId() || undefined,
        });
        if (created?.duplicate_of) {
          ElMessage.warning('同项目下已有标题相同的经验，没有重复新建');
        } else {
          ElMessage.success('经验已新建');
        }
      } else {
        await api.updateExperience(editorRowId.value, payload);
        ElMessage.success('经验已保存');
      }
    } else {
      const payload = {
        topic: editorForm.topic.trim(),
        kind: editorForm.kind,
        statement: editorForm.statement.trim(),
        rationale: editorForm.rationale.trim(),
        scope: editorForm.scope,
      };
      if (creating) {
        await api.createDomainKnowledge({
          ...payload,
          // scope=project 才需要归属项目；行业/团队级不传，由 Center 归平台侧系统项目，
          // 避免行业知识跟着业务项目归档而消失。
          ...(payload.scope === 'project' ? { project_id: props.projectId } : {}),
          created_by: actorId() || undefined,
        });
        ElMessage.success('领域知识已新建');
      } else {
        await api.updateDomainKnowledge(editorRowId.value, {
          ...payload,
          actor: actorId() || undefined,
        });
        ElMessage.success('领域知识已保存');
      }
    }
    editorDialog.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存失败'));
  } finally {
    editorSaving.value = false;
  }
}

/** 退役：状态置 retired，历史保留，不删行。 */
async function retireRow(row) {
  const isExperience = row.type === 'experience';
  try {
    await ElMessageBox.confirm(
      `退役「${row.title}」？这条内容不再作为当前上下文出现，历史与事件记录保留，可以随时恢复。`,
      '退役',
      {
        confirmButtonText: '退役',
        cancelButtonText: '取消',
        type: 'warning',
      },
    );
  } catch {
    return;
  }
  try {
    if (isExperience) {
      await api.updateExperience(row.id, { status: 'retired' });
    } else {
      await api.updateDomainKnowledge(row.id, {
        status: 'retired',
        actor: actorId() || undefined,
      });
    }
    ElMessage.success('已退役，历史保留');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '退役失败'));
  }
}

/** 确认有效：刷新这条经验的过期计时，不再算 stale。 */
async function verifyRow(row) {
  try {
    await ElMessageBox.confirm(
      `确认「${row.title}」现在仍然有效？确认后会重新计算它的复核时间。`,
      '确认有效',
      { confirmButtonText: '确认有效', cancelButtonText: '取消', type: 'info' },
    );
  } catch {
    return;
  }
  verifyingId.value = row.id;
  try {
    await api.verifyExperience(row.id);
    ElMessage.success('已确认有效，复核时间已刷新');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '确认失败'));
  } finally {
    verifyingId.value = '';
  }
}

watch(() => props.layer, load);
onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <!-- 检索放最上面：不用滚过层契约才看见 -->
    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">在这一层里查</span>
        <span class="panel__count">只搜这一层，不混其他层</span>
        <div class="panel__tools">
          <el-input
            v-model="queryText"
            clearable
            size="small"
            placeholder="关键词"
            style="width: 280px"
            @keyup.enter="runQuery"
            @clear="runQuery"
          />
          <el-button size="small" type="primary" :loading="querying" @click="runQuery">查询</el-button>
        </div>
      </div>
      <el-table v-if="queryResult && queryResult.items.length" :data="queryResult.items" size="small" border>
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
            <el-button size="small" text type="primary" @click="goToItem(row)">打开</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-else-if="queryResult" class="muted" style="padding: 4px 2px">
        这一层里没有匹配「{{ queryResult.query }}」的内容
      </div>
    </div>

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
    </el-alert>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">这一层的内容（{{ total }}）</span>
        <span class="panel__count">
          显示前 {{ items.length }} 条
          <template v-if="isDomainLayer"> · 其中领域知识条目可编辑</template>
        </span>
        <el-button v-if="canWrite" size="small" type="primary" @click="openCreate">新建</el-button>
      </div>
      <EmptyState
        v-if="!items.length"
        :description="isExternal
          ? '这一层在外部存储里（EntireContext / MPAC / Git），Center 只登记规则'
          : '这一层还没有内容'"
        :height="'96px'"
        :image-size="40"
      />
      <el-table v-else :data="items" size="small" border>
        <el-table-column label="范围" width="90">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="row.scope === 'project' ? 'success' : (row.scope === 'team' ? 'warning' : 'info')"
              effect="plain"
            >
              {{ scopeLabel(row.scope) }}
            </el-tag>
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
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <StatusTag v-if="row.status && statusGroupFor(row.type)" :group="statusGroupFor(row.type)" :value="row.status" size="small" />
            <el-tag v-else-if="row.status" size="small" effect="light" :type="memoryStatusType(row.status)">
              {{ memoryStatusText(row.status) }}
            </el-tag>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="更新" width="150">
          <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="230">
          <template #default="{ row }">
            <el-button v-if="rowEditable(row)" size="small" text type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button
              v-if="rowEditable(row) && row.type === 'experience'"
              size="small"
              text
              type="primary"
              :loading="verifyingId === row.id"
              @click="verifyRow(row)"
            >
              确认有效
            </el-button>
            <el-button v-if="rowEditable(row)" size="small" text type="warning" @click="retireRow(row)">退役</el-button>
            <el-button size="small" text type="primary" @click="goToItem(row)">打开</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div v-if="layer" class="panel">
      <div class="panel__head">
        <span class="panel__title">层契约</span>
        <span class="panel__count">
          {{ isExternal ? '外部存储：Center 只登记规则，不代写' : 'Center 持有：可直接管理' }}
        </span>
        <el-button
          v-if="manageable && scope === 'project'"
          size="small"
          text
          type="primary"
          @click="openPolicy"
        >
          设置策略
        </el-button>
      </div>
      <el-descriptions :column="3" size="small" border>
        <el-descriptions-item label="放什么">{{ layer.description || '—' }}</el-descriptions-item>
        <el-descriptions-item label="写入">{{ layer.write?.when || '—' }}</el-descriptions-item>
        <el-descriptions-item label="写入机制">{{ layer.write?.mechanism || '—' }}</el-descriptions-item>
        <el-descriptions-item label="写入方">{{ ownerText(layer.write?.owner) }}</el-descriptions-item>
        <el-descriptions-item label="何时读">{{ layer.read?.when || '—' }}</el-descriptions-item>
        <el-descriptions-item label="读取范围">{{ scopeText(layer.read?.scope) }}</el-descriptions-item>
        <el-descriptions-item label="读取预算">{{ limitText(layer.read?.limit) }}</el-descriptions-item>
        <el-descriptions-item label="失效">{{ layer.retention || '—' }}</el-descriptions-item>
        <el-descriptions-item label="失败模式">{{ failureText(layer.failure_mode) }}</el-descriptions-item>
        <el-descriptions-item :label="scope === 'project' ? '本项目存量' : '跨项目存量'">
          <span v-if="manageable">{{ stats?.count ?? 0 }}</span>
          <span v-else class="muted">外部</span>
        </el-descriptions-item>
        <el-descriptions-item label="最后更新">
          <span v-if="stats?.last_updated">{{ formatTime(stats.last_updated) }}</span>
          <span v-else class="muted">—</span>
        </el-descriptions-item>
        <el-descriptions-item label="缺口">
          <span v-if="stats?.gaps">{{ stats.gaps }} 处</span>
          <span v-else class="muted">0</span>
        </el-descriptions-item>
        <el-descriptions-item label="构成" :span="2">
          <span v-if="stats?.parts?.length">
            {{ stats.parts.map((one) => `${one.label} ${one.count}`).join(' · ') }}
          </span>
          <span v-else class="muted">—</span>
        </el-descriptions-item>
        <el-descriptions-item label="保留策略">
          <span v-if="manageable">
            {{ stats?.retention || '—' }}
            <span class="muted">{{ stats?.retention_source === 'project' ? '（本项目覆盖）' : '（registry 默认）' }}</span>
            <span v-if="stats?.archive_after_days" class="muted"> · 超 {{ stats.archive_after_days }} 天可归档</span>
          </span>
          <span v-else class="muted">—</span>
        </el-descriptions-item>
      </el-descriptions>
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

    <el-dialog
      v-model="editorDialog"
      :title="editorTitle"
      width="640px"
      :close-on-click-modal="false"
      v-loading="editorLoading"
    >
      <el-form v-if="editableType === 'domain_knowledge'" label-width="80px">
        <el-form-item label="主题" required>
          <el-input v-model="editorForm.topic" placeholder="这条知识属于哪个主题，如「雨水情库」" />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="editorForm.kind" style="width: 100%">
            <el-option
              v-for="one in DOMAIN_KIND_OPTIONS"
              :key="one.value"
              :label="one.label"
              :value="one.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="讲什么" required>
          <el-input
            v-model="editorForm.statement"
            type="textarea"
            :rows="3"
            placeholder="一句话说清这条知识本身是什么"
          />
        </el-form-item>
        <el-form-item label="依据">
          <el-input
            v-model="editorForm.rationale"
            type="textarea"
            :rows="3"
            placeholder="标准条款号、现场调研结论、为什么这么定"
          />
        </el-form-item>
        <el-form-item label="范围">
          <el-select v-model="editorForm.scope" style="width: 100%">
            <el-option
              v-for="one in SCOPE_OPTIONS"
              :key="one.value"
              :label="one.label"
              :value="one.value"
            />
          </el-select>
          <div class="muted">项目内优先读；团队共享要至少 2 个项目验证过；行业通用才写行业</div>
        </el-form-item>
      </el-form>

      <el-form v-else label-width="80px">
        <el-form-item label="标题" required>
          <el-input v-model="editorForm.title" placeholder="一句话说清这条经验讲什么" />
        </el-form-item>
        <el-form-item label="结论" required>
          <el-input
            v-model="editorForm.lesson"
            type="textarea"
            :rows="3"
            placeholder="下次该怎么做"
          />
        </el-form-item>
        <el-form-item label="探索过程">
          <el-input
            v-model="editorForm.exploration"
            type="textarea"
            :rows="3"
            placeholder="试过什么、碰了什么壁、关键转折点"
          />
        </el-form-item>
        <el-form-item label="类别">
          <el-select v-model="editorForm.category" style="width: 100%">
            <el-option
              v-for="one in EXPERIENCE_CATEGORY_OPTIONS"
              :key="one.value"
              :label="one.label"
              :value="one.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="范围">
          <el-select v-model="editorForm.scope" style="width: 100%">
            <el-option
              v-for="one in SCOPE_OPTIONS"
              :key="one.value"
              :label="one.label"
              :value="one.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="editorForm.tags" placeholder="多个标签用逗号分隔，如：构建, 部署" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="editorDialog = false">取消</el-button>
        <el-button type="primary" :loading="editorSaving" @click="submitEditor">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.panel__tools {
  display: flex;
  align-items: center;
  gap: var(--sap-gap);
}
</style>
