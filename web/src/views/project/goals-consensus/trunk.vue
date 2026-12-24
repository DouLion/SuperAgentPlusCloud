<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime, OPTIONS, TRUNK_KIND_TEXT } from '../../../status.js';
import StatusTag from '../../../components/StatusTag.vue';
import EmptyState from '../../../components/EmptyState.vue';
import TrunkQuality from '../../../components/TrunkQuality.vue';
import IdText from '../../../components/IdText.vue';
import { shortId } from '../../../ids.js';
import { go, memoryTarget } from '../../../nav.js';

const route = useRoute();
const router = useRouter();
const projectId = route.query.project_id;

// 目标与共识分开：同一个组件按 scope 取不同类型的主干条目，URL 各自独立。
const props = defineProps({
  scope: { type: String, default: '' },
});
const SCOPE_KINDS = {
  goals: ['goal', 'scope', 'capability'],
  consensus: ['business_rule', 'architecture_decision', 'data_contract', 'interface'],
};
const SCOPE_META = {
  goals: { title: '目标', subtitle: '项目要达成什么：目标、范围、能力' },
  consensus: { title: '共识', subtitle: '大家认可怎么做：业务规则、架构决策、数据契约、接口' },
};
const scopeKinds = computed(() => SCOPE_KINDS[props.scope] || []);
const scopeMeta = computed(() => SCOPE_META[props.scope] || { title: '主干地图', subtitle: '' });

const loading = ref(false);
const items = ref([]);
const tasks = ref([]);
const requirements = ref([]);
const changes = ref([]);
const statusFilter = ref('');
const kindFilter = ref('');
const selectedItem = ref(null);
const stageScroll = ref(null);

const proposeVisible = ref(false);
const proposeSubmitting = ref(false);
const proposeForm = reactive({
  kind: 'goal',
  statement: '',
  rationale: '',
  source_refs: '',
  relations: '',
  created_by: '',
});
const proposeRules = {
  statement: [{ required: true, message: '请填写条目表述', trigger: 'blur' }],
};

const confirmVisible = ref(false);
const confirmSubmitting = ref(false);
const confirmForm = reactive({ confirmed_by: '', valid_from: '' });
const confirmRules = {
  confirmed_by: [{ required: true, message: '请填写确认人', trigger: 'blur' }],
};

const retireVisible = ref(false);
const retireSubmitting = ref(false);
const retireForm = reactive({ confirmed_by: '' });
const retireRules = {
  confirmed_by: [{ required: true, message: '请填写操作人', trigger: 'blur' }],
};

const changeVisible = ref(false);
const changeSubmitting = ref(false);
const changeForm = reactive({
  reason: '',
  old_item_ids: [],
  proposed_items: [{ kind: 'capability', statement: '' }],
  impact_assessment: '',
  created_by: '',
});

/**
 * 分层列表：按类型分层，每层一个标题 + 该层条目（按时间倒序）。
 * 原来这里是 SVG 多叉树画布，条目一多就横向拉长、要拖滚动条，改成列表。
 */
const layers = computed(() => {
  const order = OPTIONS.trunkKinds;
  const groups = new Map();
  for (const item of items.value) {
    const key = item.kind || 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.entries()]
    .sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia < 0 ? order.length : ia) - (ib < 0 ? order.length : ib);
    })
    .map(([kind, rows]) => ({
      kind,
      label: TRUNK_KIND_TEXT[kind] || kind,
      items: [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
    }));
});

/** 右侧：谁引用了它、谁会被它影响。 */
const references = computed(() => {
  const item = selectedItem.value;
  if (!item) return { tasks: [], requirements: [], changes: [] };
  const id = item.item_id;
  return {
    tasks: tasks.value.filter((task) => (task.serves_item_ids || []).includes(id)),
    requirements: requirements.value.filter((req) => (req.related_item_ids || []).includes(id)),
    changes: changes.value.filter(
      (change) => (change.old_item_ids || []).includes(id) || (change.proposed_item_ids || []).includes(id),
    ),
  };
});

const qualityItems = computed(() => items.value);

async function load() {
  loading.value = true;
  try {
    const query = { project_id: projectId };
    if (statusFilter.value) query.status = statusFilter.value;
    // 目标域 / 共识域按固定类型取数；全量视图才用下拉筛选
    if (scopeKinds.value.length) query.kind = scopeKinds.value.join(',');
    else if (kindFilter.value) query.kind = kindFilter.value;
    const [itemRows, taskRows, requirementRows, changeRows] = await Promise.all([
      api.listTrunkItems(query),
      api.listTasks({ project_id: projectId }).catch(() => []),
      api.listRequirements({ project_id: projectId }).catch(() => []),
      api.listTrunkChanges({ project_id: projectId }).catch(() => []),
    ]);
    items.value = itemRows;
    tasks.value = taskRows;
    requirements.value = requirementRows;
    changes.value = changeRows;
    if (!selectedItem.value && itemRows.length) selectedItem.value = itemRows[0];
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载主干地图失败'));
  } finally {
    loading.value = false;
  }
}

function parseList(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function openPropose() {
  Object.assign(proposeForm, {
    kind: scopeKinds.value[0] || 'goal',
    statement: '',
    rationale: '',
    source_refs: '',
    relations: '',
    created_by: '',
  });
  proposeVisible.value = true;
}

async function submitPropose() {
  proposeSubmitting.value = true;
  try {
    const relations = parseList(proposeForm.relations).map((line, index) => {
      const sep = line.indexOf(':');
      if (sep <= 0 || sep === line.length - 1) {
        throw new Error(`关系第 ${index + 1} 行格式应为 "type:item_id"：${line}`);
      }
      return { type: line.slice(0, sep).trim(), item_id: line.slice(sep + 1).trim() };
    });
    const created = await api.createTrunkItem({
      project_id: projectId,
      kind: proposeForm.kind,
      statement: proposeForm.statement,
      rationale: proposeForm.rationale || undefined,
      source_refs: parseList(proposeForm.source_refs),
      relations,
      created_by: proposeForm.created_by || undefined,
    });
    ElMessage.success(`主干条目已提出：${created.item_id}（proposed 仅为建议，确认后才生效）`);
    proposeVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '提出主干条目失败'));
  } finally {
    proposeSubmitting.value = false;
  }
}

function openConfirm(row) {
  selectedItem.value = row;
  Object.assign(confirmForm, { confirmed_by: '', valid_from: '' });
  confirmVisible.value = true;
}

async function submitConfirm() {
  confirmSubmitting.value = true;
  try {
    const updated = await api.confirmTrunkItem(selectedItem.value.item_id, {
      confirmed_by: confirmForm.confirmed_by,
      valid_from: confirmForm.valid_from || undefined,
    });
    ElMessage.success(`主干条目已确认：${updated.item_id}`);
    confirmVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '确认失败'));
  } finally {
    confirmSubmitting.value = false;
  }
}

function openRetire(row) {
  selectedItem.value = row;
  Object.assign(retireForm, { confirmed_by: '' });
  retireVisible.value = true;
}

async function submitRetire() {
  retireSubmitting.value = true;
  try {
    const updated = await api.retireTrunkItem(selectedItem.value.item_id, {
      confirmed_by: retireForm.confirmed_by,
    });
    ElMessage.success(`主干条目已退役：${updated.item_id}`);
    retireVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '退役失败'));
  } finally {
    retireSubmitting.value = false;
  }
}

function confirmRetire(row) {
  ElMessageBox.confirm(
    `确认退役主干条目 ${row.item_id}？退役后停止生效并保留历史。`,
    '退役确认',
    { type: 'warning', confirmButtonText: '退役', cancelButtonText: '取消' },
  ).then(() => openRetire(row)).catch(() => {});
}

/** 从当前条目一键发起变更，自动带入旧条目。 */
function startChange(row) {
  selectedItem.value = row;
  Object.assign(changeForm, {
    reason: '',
    old_item_ids: [row.item_id],
    proposed_items: [{ kind: row.kind, statement: '' }],
    impact_assessment: '',
    created_by: '',
  });
  changeVisible.value = true;
}

async function submitChange() {
  const proposed = changeForm.proposed_items
    .map((item) => ({ ...item, statement: item.statement.trim() }))
    .filter((item) => item.statement !== '');
  if (proposed.length === 0) {
    ElMessage.error('新条目表述不能为空');
    return;
  }
  if (!changeForm.reason.trim()) {
    ElMessage.error('请填写变更理由');
    return;
  }
  changeSubmitting.value = true;
  try {
    const created = await api.createTrunkChange({
      project_id: projectId,
      reason: changeForm.reason,
      old_item_ids: changeForm.old_item_ids,
      proposed_items: proposed,
      impact_assessment: changeForm.impact_assessment || undefined,
      created_by: changeForm.created_by || undefined,
    });
    ElMessage.success(`变更已提出：${created.change_id}（需确认并生效后才替代旧条目）`);
    changeVisible.value = false;
    go(router, 'changes', { id: projectId });
  } catch (err) {
    ElMessage.error(errorMessage(err, '发起变更失败'));
  } finally {
    changeSubmitting.value = false;
  }
}

function onTreeClick(node) {
  selectedItem.value = node;
}

/** 删除只对待确认条目开放；已生效的走退役，保留历史。 */
async function removeItem(row) {
  try {
    await ElMessageBox.confirm(
      `删除待确认条目「${row.statement}」？删除后不可恢复。`,
      '删除主干条目',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  try {
    await api.deleteTrunkItem(row.item_id);
    ElMessage.success('已删除');
    selectedItem.value = null;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '删除失败'));
  }
}

// ── 记忆深链（docs/p2/P2-spec.md §3 US-MD-G1/G4/G5、§6.7 F40、F44–F48）─────────
// 只滚动 + 高亮：不改 URL、不写 history；?item= 保留在地址栏，刷新后深链可复现。
// 高亮统一 3000ms，之后由 transition 淡出 300ms，类名统一 is-deep-link-target。
const HIGHLIGHT_MS = 3000;
const MEMORY_RETURN_KEY = 'sap.memoryReturn';
const deepLink = reactive({ item: '', quality: '' });
const deepLinkNotice = ref('');
const deepLinkActive = ref(false);
const flashItemId = ref('');
let flashTimer = null;

/** 与 center/src/db/memory.mjs 的缺口口径一致：缺理由 / 缺来源 / 仍为建议态。 */
const gapItemIds = computed(() => {
  const ids = new Set();
  for (const item of items.value) {
    if (item.status === 'proposed') {
      ids.add(item.item_id);
      continue;
    }
    if (item.status !== 'active') continue;
    if (String(item.rationale || '').trim() === '') ids.add(item.item_id);
    else if (!(item.source_refs || []).length) ids.add(item.item_id);
  }
  return ids;
});

function showGapMark(node) {
  return deepLink.quality === 'gap' && !node.synthetic && gapItemIds.value.has(node.item.item_id);
}

function clearFlash() {
  if (flashTimer) {
    clearTimeout(flashTimer);
    flashTimer = null;
  }
  flashItemId.value = '';
}

function applyDeepLink() {
  clearFlash();
  deepLinkActive.value = false;
  deepLinkNotice.value = '';
  deepLink.item = String(route.query.item ?? '').trim();
  deepLink.quality = String(route.query.quality ?? '').trim().toLowerCase();
  if (!deepLink.item && deepLink.quality !== 'gap') return;
  deepLinkActive.value = true;
  // F44：先按 item 定位，再按 quality 过滤缺口标记
  if (!deepLink.item) {
    const total = gapItemIds.value.size;
    deepLinkNotice.value = total
      ? `缺口模式：共 ${total} 条主干条目有缺口，已在图中标记。`
      : '缺口模式：当前没有缺口条目。';
    return;
  }
  const target = items.value.find((row) => row.item_id === deepLink.item);
  if (!target) {
    // 目标不存在：只给页内提示条，不弹 toast（F47）
    deepLinkNotice.value = `未找到该主干条目 ${deepLink.item}`;
    return;
  }
  selectedItem.value = target;
  flashItemId.value = target.item_id; // 已在视口内也执行高亮（AC-MD-G4-5）
  const inGap = gapItemIds.value.has(target.item_id);
  deepLinkNotice.value = !inGap && deepLink.quality === 'gap'
    ? '该条目当前不在缺口列表'
    : inGap
      ? `已定位到缺口条目 ${target.item_id}`
      : `已定位到主干条目 ${target.item_id}`;
  nextTick(() => {
    stageScroll.value
      ?.querySelector(`[data-item-id="${target.item_id}"]`)
      ?.scrollIntoView({ block: 'center' });
  });
  // 3000ms 后移除类名，由 transition 完成 300ms 淡出；不改 URL（AC-MD-G1-4）。
  flashTimer = setTimeout(() => {
    flashItemId.value = '';
    flashTimer = null;
  }, HIGHLIGHT_MS);
}

/** [清除定位]：只清高亮与提示，不动 URL（AC-MD-G4-2）。 */
function clearDeepLinkState() {
  clearFlash();
  deepLinkActive.value = false;
  deepLinkNotice.value = '';
}

/** [再次定位]：query 完全相同、路由 watch 不触发时的可见兜底（F45）。 */
function relocalize() {
  applyDeepLink();
}

// ── 返回记忆健康（AC-MD-G5-2 / G5-4）───────────────────────────────────────
function readMemoryReturn() {
  try {
    return sessionStorage.getItem(MEMORY_RETURN_KEY) || '';
  } catch {
    return '';
  }
}

/** 来源是记忆页时才显示：sessionStorage 标记 / ?from=memory / 浏览器历史。 */
const showMemoryReturn = computed(() => (
  String(route.query.from ?? '') === 'memory'
  || Boolean(readMemoryReturn())
  || String(window.history.state?.back ?? '').includes('/memory')
));

function backToMemory() {
  const from = readMemoryReturn();
  try {
    sessionStorage.removeItem(MEMORY_RETURN_KEY); // 返回后清除（AC-MD-G5-4）
  } catch {
    /* 隐私模式下 sessionStorage 不可用，忽略 */
  }
  const target = memoryTarget(from || projectId);
  // memoryTarget 已经返回完整 location（含 ?project_id=），直接推，别只取 params。
  router.push(target);
}

onMounted(async () => {
  if (!projectId) return;
  await load();
  applyDeepLink();
});

// 浏览器前进/后退切换 query 时重新定位；query 被清空时移除高亮（AC-MD-G4-4）。
watch(
  () => `${String(route.query.item ?? '')}|${String(route.query.quality ?? '')}`,
  () => {
    if (loading.value) return; // 首次加载未完成，onMounted 里会应用
    applyDeepLink();
  },
);

// KeepAlive 复用路由时 query 可能完全相同，watch 不触发：nextTick 后重放定位（F45）。
onActivated(() => {
  nextTick(applyDeepLink);
});

onBeforeUnmount(clearFlash);
</script>

<template>
  <div class="page" v-loading="loading">
    <div v-if="showMemoryReturn" class="deep-link-return">
      <el-button size="small" text type="primary" @click="backToMemory">← 返回记忆健康</el-button>
    </div>

    <div class="page-header">
      <div>
        <h2 class="page-title">{{ scopeMeta.title }}</h2>
        <div v-if="scopeMeta.subtitle" class="page-subtitle">{{ scopeMeta.subtitle }}</div>
      </div>
      <el-button type="primary" @click="openPropose">
        <el-icon><Plus /></el-icon>
        提出条目
      </el-button>
    </div>

    <div class="toolbar">
      <el-select v-model="statusFilter" clearable placeholder="状态（默认建议看 active）" style="width: 220px" @change="load">
        <el-option v-for="value in OPTIONS.trunkStatuses" :key="value" :label="value" :value="value" />
      </el-select>
      <el-select
        v-if="!scopeKinds.length"
        v-model="kindFilter"
        clearable
        placeholder="类型"
        style="width: 160px"
        @change="load"
      >
        <el-option
          v-for="value in OPTIONS.trunkKinds"
          :key="value"
          :label="TRUNK_KIND_TEXT[value] || value"
          :value="value"
        />
      </el-select>
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <div v-if="deepLinkActive" class="deep-link-bar" role="status">
      <span class="deep-link-bar__text">{{ deepLinkNotice }}</span>
      <span class="deep-link-bar__ops">
        <el-button v-if="deepLink.item" size="small" @click="relocalize">再次定位</el-button>
        <el-button size="small" text @click="clearDeepLinkState">清除定位</el-button>
      </span>
    </div>

    <TrunkQuality :items="qualityItems" />

    <div class="trunk-layout">
      <div class="panel trunk-layers">
        <div class="panel__head">
          <span class="panel__title">主干条目</span>
          <span class="panel__count">{{ items.length }}</span>
        </div>
        <EmptyState v-if="items.length === 0" description="无" :height="'200px'" />
        <div v-else ref="stageScroll" class="trunk-layers__body">
          <section v-for="layer in layers" :key="layer.kind" class="trunk-layer">
            <header class="trunk-layer__head">
              <span class="trunk-layer__title">{{ layer.label }}</span>
              <span class="trunk-layer__count">{{ layer.items.length }}</span>
            </header>
            <div
              v-for="item in layer.items"
              :key="item.item_id"
              class="trunk-row clickable"
              :class="{
                'is-selected': selectedItem && selectedItem.item_id === item.item_id,
                'is-deep-link-target': flashItemId === item.item_id,
                'is-gap': showGapMark({ item, synthetic: false }),
              }"
              :data-item-id="item.item_id"
              @click="onTreeClick(item)"
            >
              <span class="trunk-row__text">{{ item.statement }}</span>
              <span
                v-if="showGapMark({ item, synthetic: false })"
                class="trunk-row__gap"
                title="记忆缺口：缺理由、缺来源或仍为建议态"
              >缺口</span>
              <el-tag
                size="small"
                effect="plain"
                :type="item.status === 'active' ? 'success' : item.status === 'retired' ? 'info' : 'warning'"
              >
                {{ item.status === 'active' ? '生效' : item.status === 'retired' ? '退役' : '待确认' }}
              </el-tag>
            </div>
          </section>
        </div>
      </div>

      <div class="trunk-side">
        <div class="panel">
          <div class="panel__head">
            <span class="panel__title">操作</span>
          </div>
          <div class="trunk-actions">
            <el-button type="primary" @click="openPropose">
              <el-icon><Plus /></el-icon>
              提出条目
            </el-button>
            <el-button
              v-if="selectedItem && selectedItem.status === 'proposed'"
              type="primary"
              plain
              @click="openConfirm(selectedItem)"
            >
              确认生效
            </el-button>
            <el-button
              v-if="selectedItem && selectedItem.status === 'proposed'"
              type="danger"
              plain
              @click="removeItem(selectedItem)"
            >
              删除
            </el-button>
            <el-button
              v-if="selectedItem && selectedItem.status === 'active'"
              type="primary"
              plain
              @click="startChange(selectedItem)"
            >
              变更此约定
            </el-button>
            <el-button v-if="selectedItem && selectedItem.status === 'active'" plain @click="confirmRetire(selectedItem)">
              退役
            </el-button>
            <el-button plain @click="load">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
          </div>
        </div>

        <div class="panel">
          <div class="panel__head">
            <span class="panel__title">条目详情</span>
            <StatusTag v-if="selectedItem" group="trunk" :value="selectedItem.status" size="small" />
          </div>
          <EmptyState v-if="!selectedItem" description="未选择条目" :height="'120px'" />
          <div v-else>
            <div class="desc-grid">
              <span class="desc-label">表述</span>
              <span>{{ selectedItem.statement }}</span>
              <span class="desc-label">类型</span>
              <span>{{ TRUNK_KIND_TEXT[selectedItem.kind] || selectedItem.kind }}</span>
              <span class="desc-label">理由</span>
              <span>{{ selectedItem.rationale || '（缺失：无法被反驳）' }}</span>
              <span class="desc-label">来源</span>
              <span v-if="(selectedItem.source_refs || []).length">
                {{ (selectedItem.source_refs || []).join('，') }}
              </span>
              <span v-else>（缺失）</span>
              <span class="desc-label">确认人</span>
              <span>{{ selectedItem.confirmed_by || '—' }}</span>
              <span class="desc-label">生效时间</span>
              <span>{{ formatTime(selectedItem.valid_from) }}</span>
              <span class="desc-label">被替代为</span>
              <span v-if="selectedItem.superseded_by">
                <IdText :id="selectedItem.superseded_by" />
              </span>
              <span v-else>—</span>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel__head">
            <span class="panel__title">引用与影响</span>
          </div>
          <EmptyState v-if="!selectedItem" description="未选择条目" :height="'120px'" />
          <div v-else>
            <div class="panel__title" style="margin: 6px 0">服务它的任务（{{ references.tasks.length }}）</div>
            <div
              v-for="task in references.tasks"
              :key="task.task_id"
              class="queue-item clickable"
              @click="go(router, 'task-detail', { id: projectId, taskId: task.task_id })"
            >
              <div class="queue-item__title">{{ task.purpose }}</div>
              <div class="queue-item__meta"><StatusTag group="task" :value="task.status" size="small" /></div>
            </div>
            <div v-if="references.tasks.length === 0" class="muted">无</div>

            <div class="panel__title" style="margin: 12px 0 6px">关联需求（{{ references.requirements.length }}）</div>
            <div
              v-for="req in references.requirements"
              :key="req.requirement_id"
              class="queue-item clickable"
              @click="go(router, 'requirement-detail', { id: projectId, requirementId: req.requirement_id })"
            >
              <div class="queue-item__title">{{ req.raw_text }}</div>
              <div class="queue-item__meta"><StatusTag group="requirement" :value="req.status" size="small" /></div>
            </div>
            <div v-if="references.requirements.length === 0" class="muted">无</div>

            <div class="panel__title" style="margin: 12px 0 6px">相关变更（{{ references.changes.length }}）</div>
            <div
              v-for="change in references.changes"
              :key="change.change_id"
              class="queue-item clickable"
              @click="go(router, 'changes', { id: projectId })"
            >
              <div class="queue-item__title">{{ change.reason }}</div>
              <div class="queue-item__meta"><StatusTag group="change" :value="change.status" size="small" /></div>
            </div>
            <div v-if="references.changes.length === 0" class="muted">无</div>
          </div>
        </div>
      </div>
    </div>

    <el-dialog v-model="proposeVisible" title="提出主干条目（proposed，需确认后生效）" width="560px">
      <el-form :model="proposeForm" :rules="proposeRules" label-width="96px">
        <el-form-item label="类型">
          <el-select v-model="proposeForm.kind">
            <el-option
              v-for="value in OPTIONS.trunkKinds"
              :key="value"
              :label="TRUNK_KIND_TEXT[value] || value"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="表述" prop="statement">
          <el-input v-model="proposeForm.statement" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="理由">
          <el-input v-model="proposeForm.rationale" type="textarea" :rows="2" placeholder="为什么这样定；缺失则该条目无法被反驳" />
        </el-form-item>
        <el-form-item label="来源">
          <el-input v-model="proposeForm.source_refs" type="textarea" :rows="2" placeholder="每行一条：会议纪要 / 文档 / 需求 ID" />
        </el-form-item>
        <el-form-item label="关系">
          <el-input v-model="proposeForm.relations" type="textarea" :rows="2" placeholder='每行 "type:item_id"，例如 child:item_xxx' />
        </el-form-item>
        <el-form-item label="提出人">
          <el-input v-model="proposeForm.created_by" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="proposeVisible = false">取消</el-button>
        <el-button type="primary" :loading="proposeSubmitting" @click="submitPropose">提出</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="confirmVisible" title="确认主干条目生效" width="480px">
      <el-form :model="confirmForm" :rules="confirmRules" label-width="96px">
        <el-form-item label="确认人" prop="confirmed_by">
          <el-input v-model="confirmForm.confirmed_by" />
        </el-form-item>
        <el-form-item label="生效时间">
          <el-date-picker v-model="confirmForm.valid_from" type="datetime" value-format="YYYY-MM-DDTHH:mm:ssZ" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="confirmSubmitting" @click="submitConfirm">确认生效</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="retireVisible" title="退役主干条目" width="480px">
      <el-form :model="retireForm" :rules="retireRules" label-width="96px">
        <el-form-item label="操作人" prop="confirmed_by">
          <el-input v-model="retireForm.confirmed_by" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="retireVisible = false">取消</el-button>
        <el-button type="warning" :loading="retireSubmitting" @click="submitRetire">退役</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="changeVisible" title="变更此约定" width="640px">
      <el-form label-width="96px">
        <el-form-item label="变更理由">
          <el-input v-model="changeForm.reason" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="旧条目">
          <el-select v-model="changeForm.old_item_ids" multiple style="width: 100%">
            <el-option v-for="item in items" :key="item.item_id" :label="`${shortId(item.item_id)}｜${item.statement}`" :value="item.item_id" />
          </el-select>
        </el-form-item>
        <el-form-item label="新条目">
          <div v-for="(proposal, index) in changeForm.proposed_items" :key="index" style="display: flex; gap: 8px; margin-bottom: 8px">
            <el-select v-model="proposal.kind" style="width: 150px">
              <el-option
                v-for="value in OPTIONS.trunkKinds"
                :key="value"
                :label="TRUNK_KIND_TEXT[value] || value"
                :value="value"
              />
            </el-select>
            <el-input v-model="proposal.statement" placeholder="新条目的表述" />
            <el-button text type="danger" @click="changeForm.proposed_items.splice(index, 1)">删除</el-button>
          </div>
          <el-button size="small" text @click="changeForm.proposed_items.push({ kind: 'capability', statement: '' })">
            + 增加新条目
          </el-button>
        </el-form-item>
        <el-form-item label="影响评估">
          <el-input v-model="changeForm.impact_assessment" type="textarea" :rows="2" placeholder="留空会在关闭变更时被拒绝" />
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="changeForm.created_by" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="changeVisible = false">取消</el-button>
        <el-button type="primary" :loading="changeSubmitting" @click="submitChange">提出变更</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.trunk-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 16px;
  align-items: start;
}

.trunk-layers {
  min-height: 420px;
}

.trunk-layers__body {
  overflow: auto;
  max-height: calc(100vh - 260px);
  padding: 4px 2px 20px;
}

.trunk-layer {
  margin-bottom: 16px;
}

.trunk-layer__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 0 6px;
  border-bottom: 1px solid var(--sap-border-soft);
}

.trunk-layer__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--sap-text);
}

.trunk-layer__count {
  font-size: 12px;
  color: var(--sap-muted);
}

.trunk-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--sap-border-soft);
  border-left: 2px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.trunk-row:hover {
  background: var(--sap-bg-hover);
}

.trunk-row.is-selected {
  border-left-color: var(--sap-primary);
  background: var(--sap-primary-soft);
}

/* 记忆缺口（?quality=gap）：虚线左边框 + 淡红底，与深链高亮区分。 */
.trunk-row.is-gap {
  border-left: 2px dashed var(--el-color-danger-light-5);
  background-color: var(--el-color-danger-light-9);
}

/* 深链定位（?item=）：类名保留 3000ms，移除后由 transition 淡出 300ms。 */
.trunk-row.is-deep-link-target {
  border-left: 2px solid var(--el-color-warning);
  background-color: var(--el-color-warning-light-8);
  box-shadow: inset 0 0 0 2px var(--el-color-warning-light-6);
}

.trunk-row__text {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--sap-text);
}

.trunk-row__gap {
  flex: none;
  font-size: 11px;
  line-height: 1.2;
  padding: 0 3px;
  border-radius: 4px;
  color: var(--sap-bg-card);
  background: var(--el-color-danger);
}

.deep-link-return {
  margin-bottom: 8px;
}

.deep-link-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border: 1px solid var(--el-color-warning-light-5);
  border-radius: 6px;
  background: var(--el-color-warning-light-9);
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.deep-link-bar__text {
  flex: 1;
  min-width: 0;
}

.deep-link-bar__ops {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.trunk-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.trunk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
