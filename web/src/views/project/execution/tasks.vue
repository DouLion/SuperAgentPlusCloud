<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import StatusTag from '../../../components/StatusTag.vue';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import ActorPicker from '../../../components/ActorPicker.vue';
import PageShell from '../../../components/PageShell.vue';
import FilterBar from '../../../components/FilterBar.vue';
import { useActor } from '../../../actor.js';
import { go } from '../../../nav.js';

const route = useRoute();
const router = useRouter();
const projectId = route.query.project_id;

const tasks = ref([]);
const claimMap = ref({});
const loading = ref(false);
const activeTab = ref('claimable');
// 当前主体由 actor.js 统一提供；本页不再手工填 worker ID。
const { actorId, loadActors } = useActor();

const claimVisible = ref(false);
const claimSubmitting = ref(false);
const claimForm = reactive({ task: null, role: 'owner', ttl: 60 });

const actors = ref([]);
const assigneeFilter = ref('');
const selectedIds = ref(new Set());
const assignVisible = ref(false);
const assignLoading = ref(false);
const assignSubmitting = ref(false);
const assignRows = ref([]);
const assignAllId = ref('');
const assignMode = ref('assign');
const assignReason = ref('');

const TTL_OPTIONS = [30, 60, 120];

const TABS = [
  { key: 'claimable', label: '可认领' },
  { key: 'mine', label: '我在处理' },
  { key: 'review', label: '待评审' },
  { key: 'rework', label: '返工' },
  { key: 'done', label: '已完成' },
];

const grouped = computed(() => {
  const me = actorId.value.trim();
  const source = assigneeFilter.value === '__none__'
    ? tasks.value.filter((task) => !task.assignee_id)
    : assigneeFilter.value
      ? tasks.value.filter((task) => task.assignee_id === assigneeFilter.value)
      : tasks.value;
  return TABS.map((tab) => {
    let rows = [];
    if (tab.key === 'claimable') rows = source.filter((task) => task.status === 'open');
    if (tab.key === 'mine') {
      rows = source.filter((task) => {
        if (task.status !== 'claimed' || !me) return false;
        return (claimMap.value[task.task_id] || []).some(
          (claim) => claim.status === 'active' && claim.worker_id === me,
        );
      });
    }
    if (tab.key === 'review') rows = source.filter((task) => task.status === 'submitted');
    if (tab.key === 'rework') rows = source.filter((task) => task.status === 'rework');
    if (tab.key === 'done') {
      rows = source.filter((task) => ['accepted', 'closed', 'cancelled'].includes(task.status));
    }
    return { ...tab, rows };
  });
});

const counts = computed(() => Object.fromEntries(grouped.value.map((group) => [group.key, group.rows.length])));

async function loadClaims(taskId) {
  try {
    const rows = await api.listClaims(taskId);
    claimMap.value = { ...claimMap.value, [taskId]: rows };
  } catch {
    claimMap.value = { ...claimMap.value, [taskId]: [] };
  }
}

/** 完成条件可能是对象数组（{text, check}）或旧数据的字符串数组，统一取可读文本。 */
function doneText(done) {
  if (typeof done === 'string') return done;
  return done?.text || '';
}

/** 只有命令验证才标一下；人工确认是默认，不额外打扰。 */
function isCommandCheck(done) {
  return !!done && typeof done === 'object' && done.check?.kind === 'command';
}

/** 该任务当前 active 的 owner 认领。 */
function ownerClaim(taskId) {
  return (claimMap.value[taskId] || []).find((claim) => claim.status === 'active' && claim.role === 'owner') || null;
}

/** 我在该任务上的 active 认领（owner 或 collaborator）。 */
function myClaim(taskId) {
  const me = actorId.value.trim();
  if (!me) return null;
  return (claimMap.value[taskId] || []).find(
    (claim) => claim.status === 'active' && (claim.actor_id === me || claim.worker_id === me),
  ) || null;
}

/** 租约剩余分钟；无租约返回 null。 */
function leaseMinutes(claim) {
  if (!claim?.lease_expires_at) return null;
  const remain = Date.parse(claim.lease_expires_at) - Date.now();
  return Math.round(remain / 60000);
}

function leaseTone(claim) {
  const minutes = leaseMinutes(claim);
  if (minutes === null) return 'info';
  if (minutes <= 0) return 'info';
  return minutes < 5 ? 'danger' : 'success';
}

function leaseText(claim) {
  const minutes = leaseMinutes(claim);
  if (minutes === null) return '无租约';
  if (minutes <= 0) return '租约已过期';
  return `租约剩 ${minutes} 分钟`;
}

async function load() {
  if (!projectId) return;
  loading.value = true;
  try {
    tasks.value = await api.listTasks({ project_id: projectId });
    await Promise.all(
      tasks.value
        .filter((task) => ['claimed', 'submitted'].includes(task.status))
        .map((task) => loadClaims(task.task_id)),
    );
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载任务失败'));
  } finally {
    loading.value = false;
  }
}

  async function loadActorsList() {
    try {
      // 负责人下拉只列本项目成员：不能把任务派给项目外的人
      const data = await api.listProjectMembers(projectId);
      actors.value = data?.members || [];
    } catch {
      actors.value = [];
    }
}

function toggleSelect(taskId) {
  const next = new Set(selectedIds.value);
  if (next.has(taskId)) next.delete(taskId);
  else next.add(taskId);
  selectedIds.value = next;
}

function isSelected(taskId) {
  return selectedIds.value.has(taskId);
}

const allVisibleSelected = computed(() => {
  const rows = grouped.value.flatMap((group) => group.rows);
  return rows.length > 0 && rows.every((task) => selectedIds.value.has(task.task_id));
});

function toggleSelectAll() {
  const rows = grouped.value.flatMap((group) => group.rows);
  const next = new Set(selectedIds.value);
  if (allVisibleSelected.value) rows.forEach((task) => next.delete(task.task_id));
  else rows.forEach((task) => next.add(task.task_id));
  selectedIds.value = next;
}

function assigneeName(id) {
  if (!id) return '';
  return actors.value.find((actor) => actor.actor_id === id)?.display_name || id;
}

async function openBatchAssign(mode = 'assign') {
  const selected = tasks.value.filter((task) => selectedIds.value.has(task.task_id));
  if (selected.length === 0) {
    ElMessage.warning('请先选择要指派的任务');
    return;
  }
  assignVisible.value = true;
  assignMode.value = mode;
  assignReason.value = '';
  assignLoading.value = true;
  assignRows.value = selected.map((task) => ({
    task,
    assignee_id: task.assignee_id || '',
    suggested: null,
    candidates: [],
  }));
  assignAllId.value = '';
  try {
    const result = await api.getTaskAttributions(selected.map((task) => task.task_id));
    const byId = new Map((result.items || []).map((item) => [item.task_id, item]));
    assignRows.value = assignRows.value.map((row) => {
      const attribution = byId.get(row.task.task_id);
      return {
        ...row,
        suggested: attribution?.suggested ?? null,
        candidates: attribution?.candidates ?? [],
        assignee_id: row.assignee_id || attribution?.suggested?.actor_id || '',
      };
    });
  } catch (err) {
    ElMessage.error(errorMessage(err, '读取归因建议失败'));
  } finally {
    assignLoading.value = false;
  }
}

function applySuggested() {
  assignRows.value = assignRows.value.map((row) => ({
    ...row,
    assignee_id: row.suggested?.actor_id || row.assignee_id,
  }));
}

function assignAll() {
  if (!assignAllId.value) return;
  assignRows.value = assignRows.value.map((row) => ({ ...row, assignee_id: assignAllId.value }));
}

async function submitBatchAssign() {
  if (!actorId.value.trim()) {
    ElMessage.warning('请先选择当前主体');
    return;
  }
  const assignments = assignRows.value
    .filter((row) => row.assignee_id)
    .map((row) => ({ task_id: row.task.task_id, assignee_id: row.assignee_id }));
  if (assignments.length === 0) {
    ElMessage.warning('请至少为一条任务选择负责人');
    return;
  }
  assignSubmitting.value = true;
  try {
    const result = await api.batchAssignTasks({
      assignments,
      assigned_by: actorId.value.trim(),
      source: assignMode.value === 'reassign' ? 'reassign' : 'batch',
      reason: assignReason.value.trim() || undefined,
    });
    ElMessage.success(`${assignMode.value === 'reassign' ? '已改派' : '已指派'} ${result.assigned} 个任务${result.failed ? `，失败 ${result.failed} 个` : ''}`);
    assignVisible.value = false;
    selectedIds.value = new Set();
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '批量指派失败'));
  } finally {
    assignSubmitting.value = false;
  }
}

function openDetail(row) {
  go(router, 'task-detail', { id: projectId, taskId: row.task_id });
}

function openClaim(row, role) {
  if (!actorId.value) {
    ElMessage.warning('请先选择当前主体，再认领任务');
    return;
  }
  Object.assign(claimForm, { task: row, role, ttl: 60 });
  claimVisible.value = true;
}

async function submitClaim() {
  if (!actorId.value.trim()) {
    ElMessage.warning('请先选择当前主体，再认领任务');
    return;
  }
  claimSubmitting.value = true;
  try {
    const taskId = claimForm.task.task_id;
    if (claimForm.role === 'collaborator') {
      await api.joinTask(taskId, { actor_id: actorId.value.trim(), ttl_seconds: claimForm.ttl * 60 });
      ElMessage.success('已作为协作者加入');
    } else {
      const result = await api.claimTask(taskId, {
        actor_id: actorId.value.trim(),
        role: 'owner',
        ttl_seconds: claimForm.ttl * 60,
      });
      ElMessage.success(`已认领：${result.claim.claim_id}`);
    }
    claimVisible.value = false;
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '认领失败'));
  } finally {
    claimSubmitting.value = false;
  }
}

async function heartbeat(row) {
  if (!actorId.value.trim()) {
    ElMessage.warning('请先选择当前主体，再续租');
    return;
  }
  const claim = myClaim(row.task_id);
  if (!claim) {
    ElMessage.warning('你在该任务上没有活跃认领');
    return;
  }
  try {
    await api.heartbeatClaim(claim.claim_id, { actor_id: claimFormActorValue(claim) });
    ElMessage.success('已续租');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '续租失败'));
  }
}

function claimFormActorValue(claim) {
  return claim.actor_id || claim.worker_id || actorId.value.trim();
}

onMounted(() => {
  // 直接深链到任务页时也要保证主体列表就绪。
  loadActors();
  loadActorsList();
  load();
});
</script>

<template>
  <PageShell title="任务工作台" v-loading="loading">
    <template #actions>
      <el-button size="small" @click="load">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </template>

    <FilterBar>
      <ActorPicker />
      <el-select v-model="assigneeFilter" clearable placeholder="全部负责人" style="width: 180px">
        <el-option label="未指派" value="__none__" />
        <el-option v-for="actor in actors" :key="actor.actor_id" :label="actor.display_name" :value="actor.actor_id" />
      </el-select>
      <el-button size="small" plain :disabled="selectedIds.size === 0" @click="openBatchAssign">
        批量指派（{{ selectedIds.size }}）
      </el-button>
      <el-button size="small" plain :disabled="selectedIds.size === 0" @click="openBatchAssign('reassign')">
        批量改派（{{ selectedIds.size }}）
      </el-button>
    </FilterBar>

    <el-alert
      v-if="!actorId"
      type="warning"
      :closable="false"
      show-icon
      title="未选择主体：认领、协作与续租都需要先选择当前主体"
      class="actor-alert"
    >
      <template #default>
        <el-button size="small" link type="primary" @click="go(router, 'agents')">
          前往主体与在线状态
        </el-button>
      </template>
    </el-alert>

    <EmptyState v-if="!loading && tasks.length === 0" description="该项目还没有任务" :height="'160px'" />

    <el-tabs v-else v-model="activeTab">
      <el-tab-pane
        v-for="group in grouped"
        :key="group.key"
        :name="group.key"
        :label="`${group.label}（${group.rows.length}）`"
      >
        <EmptyState v-if="group.rows.length === 0" description="该分组暂无任务" :height="'120px'" />
        <el-card
          v-for="task in group.rows"
          :key="task.task_id"
          class="card-gap task-card clickable"
          shadow="never"
          @click="openDetail(task)"
        >
          <div class="card-head">
            <div class="card-head__main">
              <el-checkbox
                :model-value="isSelected(task.task_id)"
                class="task-check"
                @click.stop
                @change="toggleSelect(task.task_id)"
              />
              <div class="task-purpose">{{ task.purpose }}</div>
              <IdText :id="task.task_id" muted />
            </div>
            <div class="card-head__tags">
              <el-tag v-if="task.is_simple" size="small" type="info" effect="plain">简单</el-tag>
              <StatusTag group="task" :value="task.status" />
            </div>
          </div>

          <div class="queue-item__meta">
            <span class="muted">服务主干：{{ (task.serves_item_ids || []).join('，') || '探索任务' }}</span>
            <span class="muted">
              负责人：{{ task.assignee_id ? (task.assignee_name || task.assignee_id) : '未指派' }}
            </span>
            <el-tag v-if="task.assignment_overdue" size="small" type="danger" effect="plain">
              指派超时
            </el-tag>
            <el-tag v-if="task.reassignment_count > 0" size="small" type="warning" effect="plain">
              改派 {{ task.reassignment_count }} 次
            </el-tag>
            <span class="muted">{{ formatTime(task.created_at) }}</span>
          </div>

          <div v-if="task.blocked_by && task.blocked_by.length" class="queue-item__meta">
            <el-tag size="small" type="warning" effect="plain">依赖 {{ task.blocked_by.join('，') }}</el-tag>
          </div>

          <div v-if="ownerClaim(task.task_id)" class="queue-item__meta">
            <span class="muted">负责人：{{ ownerClaim(task.task_id).actor_id || ownerClaim(task.task_id).worker_id }}</span>
            <el-tag size="small" :type="leaseTone(ownerClaim(task.task_id))" effect="plain">
              {{ leaseText(ownerClaim(task.task_id)) }}
            </el-tag>
          </div>

          <div class="done-block">
            <div class="done-block__title">完成条件</div>
            <ul class="done-list">
              <li v-for="(done, i) in task.done_when || []" :key="i">
                {{ doneText(done) }}
                <el-tag v-if="isCommandCheck(done)" size="small" effect="plain" type="info">
                  命令验证
                </el-tag>
              </li>
            </ul>
          </div>

          <div class="task-actions" @click.stop>
            <el-button
              v-if="['open', 'rework'].includes(task.status)"
              size="small"
              type="primary"
              plain
              :disabled="!actorId"
              @click="openClaim(task, 'owner')"
            >
              认领
            </el-button>
            <el-button
              v-if="task.status === 'claimed' && !myClaim(task.task_id)"
              size="small"
              plain
              :disabled="!actorId"
              @click="openClaim(task, 'collaborator')"
            >
              作为协作者加入
            </el-button>
            <el-button
              v-if="myClaim(task.task_id)"
              size="small"
              plain
              @click="heartbeat(task)"
            >
              心跳续租
            </el-button>
            <el-button size="small" text @click="openDetail(task)">详情</el-button>
          </div>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="claimVisible" :title="claimForm.role === 'collaborator' ? '作为协作者加入' : '认领任务'" width="480px">
      <el-form label-width="96px">
        <el-form-item label="任务">
          <IdText :id="claimForm.task?.task_id || ''" />
        </el-form-item>
        <el-form-item label="当前主体" required>
          <ActorPicker />
          <span class="muted claim-actor-hint">切换主体会同步到顶部与设置页</span>
        </el-form-item>
        <el-form-item label="角色">
          <el-tag size="small" effect="plain">{{ claimForm.role === 'collaborator' ? '协作者（不改任务状态）' : '负责人（唯一）' }}</el-tag>
        </el-form-item>
        <el-form-item label="租约时长">
          <el-select v-model="claimForm.ttl" style="width: 160px">
            <el-option v-for="minute in TTL_OPTIONS" :key="minute" :label="`${minute} 分钟`" :value="minute" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="claimVisible = false">取消</el-button>
        <el-button type="primary" :loading="claimSubmitting" @click="submitClaim">
          {{ claimForm.role === 'collaborator' ? '加入' : '认领' }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="assignVisible" :title="assignMode === 'reassign' ? '批量改派' : '批量指派'" width="860px">
      <div v-loading="assignLoading" class="assign-body">
        <div class="assign-toolbar">
          <el-select v-model="assignAllId" clearable placeholder="统一指派给…" style="width: 220px">
            <el-option v-for="actor in actors" :key="actor.actor_id" :label="actor.display_name" :value="actor.actor_id" />
          </el-select>
          <el-button size="small" @click="assignAll">应用到全部</el-button>
          <el-button size="small" plain @click="applySuggested">按建议分别指派</el-button>
          <span class="muted">建议来自本任务、同需求、同主干、同关注点与同路径的历史贡献</span>
        </div>
        <el-alert
          v-if="assignMode === 'reassign'"
          type="warning"
          :closable="false"
          show-icon
          title="改派会保留原负责人记录，并写 task.reassigned 事件"
          class="assign-alert"
        />
        <el-input
          v-if="assignMode === 'reassign'"
          v-model="assignReason"
          placeholder="改派原因（可选，例如：A 请假，转给 B）"
          style="margin-bottom: 12px"
        />
        <el-table :data="assignRows" size="small" border>
          <el-table-column label="任务" min-width="220">
            <template #default="{ row }">
              <div class="assign-task">{{ row.task.purpose }}</div>
              <IdText :id="row.task.task_id" muted />
            </template>
          </el-table-column>
          <el-table-column label="建议" min-width="180">
            <template #default="{ row }">
              <div v-if="row.suggested" class="assign-suggest">
                <strong>{{ row.suggested.display_name }}</strong>
                <span class="muted">{{ row.suggested.reasons.join(' / ') }}</span>
              </div>
              <span v-else class="muted">暂无历史贡献</span>
            </template>
          </el-table-column>
          <el-table-column label="负责人" width="220">
            <template #default="{ row }">
              <el-select v-model="row.assignee_id" clearable placeholder="选择负责人" style="width: 100%">
                <el-option v-for="actor in actors" :key="actor.actor_id" :label="actor.display_name" :value="actor.actor_id" />
              </el-select>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <el-button @click="assignVisible = false">取消</el-button>
        <el-button type="primary" :loading="assignSubmitting" :disabled="assignLoading" @click="submitBatchAssign">
          确认指派
        </el-button>
      </template>
    </el-dialog>
  </PageShell>
</template>

<style scoped>
.actor-alert {
  margin-bottom: 0;
}

.claim-actor-hint {
  margin-left: 8px;
  font-size: 12px;
}

.task-card {
  transition: border-color 0.15s ease;
}

.task-card:hover {
  border-color: var(--sap-primary);
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.card-head__main {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.card-head__tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.task-check {
  margin-top: 2px;
  flex-shrink: 0;
}

.task-purpose {
  font-size: 14px;
  line-height: 1.6;
}

.done-block {
  margin-top: 10px;
  background: var(--sap-bg-soft);
  border-radius: 6px;
  padding: 8px 10px;
}

.done-block__title {
  font-size: 12px;
  color: var(--sap-muted);
  margin-bottom: 4px;
}

.done-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--sap-text-secondary);
}

.done-list li {
  margin-bottom: 2px;
}

.task-actions {
  margin-top: 10px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.assign-body {
  min-height: 120px;
}

.assign-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.assign-alert {
  margin-bottom: 12px;
}

.assign-task {
  font-size: 13px;
  line-height: 1.5;
  margin-bottom: 2px;
}

.assign-suggest {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}
</style>
