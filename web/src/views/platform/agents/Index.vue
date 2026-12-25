<script setup>
// P3 Agent 控制台（docs/p3/P3-brief.md §7 / P3-spec §4.3）：
// 顶部 4 指标 + 主体/卡住/统计 三个只读标签 + MPAC 只读摘要 + 项目筛选。
// 主体管理动作（新建/启停/凭据/能力/角色/委派）保留在“管理”标签内，仅保存令牌后可见，
// 避免 P3-spec §0.8 指出的管理能力回退。
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage, getToken, setToken } from '../../../api.js';
import { formatTime } from '../../../status.js';
import { go } from '../../../nav.js';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';
import ProjectMetrics from '../../../components/ProjectMetrics.vue';
import { PRESENCE_TEXT, PRESENCE_TYPE, STUCK_KIND_TEXT } from '../../../agents-meta.js';

const ALL_PROJECTS = 'all';
const STUCK_ORDER = ['lease_expiring', 'heartbeat_stale', 'review_overdue'];
const ACTOR_TYPE_TEXT = { human: '人员', agent: 'Agent', service: '服务' };

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const error = ref('');
const overview = ref(null);
const projects = ref([]);
const projectId = ref(normalizeScope(route.query.project_id));
const activeTab = ref('actors');

const token = ref(getToken());
const tokenDialogVisible = ref(false);
const tokenRevealed = ref(false);

// 管理标签（只读控制台之外的管理动作）数据
const actors = ref([]);
const delegations = ref([]);
const managementLoading = ref(false);

const createVisible = ref(false);
const creating = ref(false);
const seedingActor = ref(false);
const createForm = reactive({
  type: 'human',
  display_name: '',
  on_behalf_of: '',
  created_by: '',
});

const credentialVisible = ref(false);
const issuing = ref(false);
const issuedToken = ref('');
const issuedActor = ref('');
const credentialForm = reactive({ actor_id: '', label: '' });

const credentialListVisible = ref(false);
const credentialListLoading = ref(false);
const credentialList = ref([]);
const credentialListActor = ref(null);

const roleVisible = ref(false);
const roleSaving = ref(false);
const roleForm = reactive({ actor_id: '', actor_name: '', project_id: '', roles: [] });
const PROJECT_ROLE_OPTIONS = [
  { value: 'owner', label: 'owner（项目负责人）' },
  { value: 'direction', label: 'direction（方向裁决）' },
  { value: 'reviewer', label: 'reviewer（评审）' },
  { value: 'publisher', label: 'publisher（发布契约）' },
  { value: 'contributor', label: 'contributor（执行）' },
  { value: 'observer', label: 'observer（只读）' },
];

const capabilityVisible = ref(false);
const capabilitySaving = ref(false);
const capabilityForm = reactive({ actor_id: '', actor_name: '', key: '', level: 'standard' });

const humanActors = computed(() => actors.value.filter((item) => item.type === 'human'));
const canManage = computed(() => Boolean(token.value.trim()));

const stats = computed(() => overview.value?.stats || null);
const scopeText = computed(() => {
  if (!overview.value) return '—';
  return overview.value.scope === 'project' ? `单项目：${projectName(projectId.value)}` : '全部项目';
});
const generatedAtText = computed(() => (overview.value?.generated_at ? formatTime(overview.value.generated_at) : '—'));

const metrics = computed(() => {
  const ready = Boolean(stats.value) && !loading.value && !error.value;
  const pick = (key) => (ready && stats.value[key] !== undefined && stats.value[key] !== null ? stats.value[key] : '—');
  const stuckValue = pick('stuck');
  const submittedValue = pick('submitted_tasks');
  return [
    { label: '主体', value: pick('actors'), hint: 'active 主体' },
    { label: '在线', value: pick('online'), hint: '15 分钟内活动' },
    { label: '卡住', value: stuckValue, tone: stuckValue !== '—' && stuckValue > 0 ? 'danger' : 'default', hint: '需人处理' },
    {
      label: '待评审',
      value: submittedValue,
      tone: submittedValue !== '—' && submittedValue > 0 ? 'warning' : 'default',
      hint: '与评审列表同口径',
    },
  ];
});

// MPAC 三态：未配置 / 配置但失败（稳定错误码）/ 成功（参与者、冲突数）。
const mpac = computed(() => {
  const value = overview.value?.mpac;
  if (!value) return { state: 'unknown', text: 'MPAC 摘要：—' };
  if (!value.configured) return { state: 'off', text: '未配置 MPAC_SIDECAR_URL' };
  if (!value.available) {
    return {
      state: 'error',
      code: value.code || 'MPAC_UNAVAILABLE',
      text: value.error || 'MPAC 摘要不可用',
    };
  }
  return {
    state: 'ok',
    participants: value.participants ?? 0,
    conflicts: value.conflicts ?? 0,
    sessionId: value.session_id || '',
  };
});

const stuckGroups = computed(() => {
  const items = overview.value?.stuck || [];
  const keys = [...STUCK_ORDER];
  for (const item of items) {
    if (item.reason && !keys.includes(item.reason)) keys.push(item.reason);
  }
  return keys
    .map((key) => ({
      key,
      label: STUCK_KIND_TEXT[key] || key,
      rows: items.filter((item) => item.reason === key),
    }))
    .filter((group) => group.rows.length > 0);
});

const statRows = computed(() => [
  { key: 'open_tasks', label: '可认领任务（open）', value: stats.value?.open_tasks },
  { key: 'submitted_tasks', label: '待评审任务（submitted）', value: stats.value?.submitted_tasks },
  { key: 'actors', label: '主体（actors）', value: stats.value?.actors },
  { key: 'online', label: '在线（online）', value: stats.value?.online },
  { key: 'stuck', label: '卡住（stuck）', value: stats.value?.stuck },
]);

function normalizeScope(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || ALL_PROJECTS;
}

function projectName(id) {
  if (!id || id === ALL_PROJECTS) return '全部项目';
  const found = projects.value.find((item) => item.project_id === id);
  return found ? found.name : id;
}

function syncQuery() {
  const query = projectId.value === ALL_PROJECTS ? {} : { project_id: projectId.value };
  router.replace({ query }).catch(() => {});
}

/** 读取概览；api.getAgentOverview 由 api.js 提供（P3 §4）。 */
async function fetchOverview(scope) {
  if (typeof api.getAgentOverview !== 'function') {
    const err = new Error('前端接口缺少 api.getAgentOverview，等待 api.js 同步 P3 §4');
    err.code = 'API_METHOD_MISSING';
    throw err;
  }
  return api.getAgentOverview({ project_id: scope });
}

async function load(allowFallback = true) {
  loading.value = true;
  error.value = '';
  try {
    const [result, projectRows] = await Promise.all([
      fetchOverview(projectId.value),
      projects.value.length > 0 ? Promise.resolve(projects.value) : api.listProjects().catch(() => projects.value),
    ]);
    overview.value = result;
    if (Array.isArray(projectRows) && projectRows.length > 0) projects.value = projectRows;
  } catch (err) {
    // 链接里的项目已不存在（或已删除）：回退到全部项目，不让整个控制台失败。
    if (allowFallback && err && err.code === 'PROJECT_NOT_FOUND' && projectId.value !== ALL_PROJECTS) {
      projectId.value = ALL_PROJECTS;
      syncQuery();
      loading.value = false;
      return load(false);
    }
    overview.value = null;
    error.value = errorMessage(err, '加载 Agent 概览失败');
  } finally {
    loading.value = false;
  }
}

async function loadManagement() {
  managementLoading.value = true;
  try {
    const [actorResult, delegationRows] = await Promise.all([
      api.observabilityActors(),
      api.listDelegations().catch(() => []),
    ]);
    actors.value = actorResult.actors || [];
    delegations.value = delegationRows;
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载主体管理数据失败'));
  } finally {
    managementLoading.value = false;
  }
}

async function reload() {
  await load();
  if (canManage.value) await loadManagement();
}

function onProjectChange() {
  syncQuery();
  load();
}

function openTask(row) {
  if (!row || !row.task_id || !row.project_id) return;
  go(router, 'task-detail', { id: row.project_id, taskId: row.task_id });
}

function ageText(row) {
  if (row.age_hours === null || row.age_hours === undefined) return '—';
  const hours = Number(row.age_hours);
  if (!Number.isFinite(hours)) return '—';
  if (hours < 1) {
    const minutes = row.age_seconds !== null && row.age_seconds !== undefined
      ? Math.max(1, Math.round(Number(row.age_seconds) / 60))
      : Math.round(hours * 60);
    return `${minutes} 分钟`;
  }
  if (hours < 48) return `${hours} 小时`;
  return `${(hours / 24).toFixed(1)} 天`;
}

function statValue(value) {
  return value === null || value === undefined ? '—' : value;
}

async function seedActor() {
  seedingActor.value = true;
  try {
    await api.createActor({ type: 'human', display_name: '示例负责人', created_by: '面板' });
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '创建示例主体失败'));
  } finally {
    seedingActor.value = false;
  }
}

function saveToken() {
  setToken(token.value.trim());
  tokenDialogVisible.value = false;
  ElMessage.success(token.value.trim() ? '已保存令牌，本页管理操作将带入身份' : '已清除令牌，管理操作将以匿名方式进行');
  reload();
}

function capabilityText(capabilities) {
  const entries = Object.entries(capabilities || {});
  return entries.length ? entries : [];
}

function openCreate() {
  Object.assign(createForm, {
    type: 'human',
    display_name: '',
    on_behalf_of: '',
    created_by: '',
  });
  createVisible.value = true;
}

async function submitCreate() {
  if (!createForm.display_name.trim()) {
    ElMessage.warning('请填写显示名');
    return;
  }
  if (createForm.type === 'agent' && !createForm.on_behalf_of) {
    ElMessage.warning('Agent 必须选择人员责任人');
    return;
  }
  creating.value = true;
  try {
    const payload = {
      type: createForm.type,
      display_name: createForm.display_name.trim(),
    };
    if (createForm.created_by.trim()) payload.created_by = createForm.created_by.trim();
    if (createForm.type === 'agent') payload.on_behalf_of = createForm.on_behalf_of;
    const created = await api.createActor(payload);
    ElMessage.success(`已创建主体：${created.actor_id}`);
    createVisible.value = false;
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '创建主体失败'));
  } finally {
    creating.value = false;
  }
}

function openCredential(row) {
  Object.assign(credentialForm, { actor_id: row.actor_id, label: '' });
  issuedToken.value = '';
  issuedActor.value = row.display_name;
  credentialVisible.value = true;
}

async function issueCredential() {
  issuing.value = true;
  try {
    const result = await api.issueCredential(credentialForm.actor_id, {
      label: credentialForm.label || undefined,
    });
    issuedToken.value = result.token;
    ElMessage.success('凭据已签发，明文只显示这一次');
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '签发凭据失败'));
  } finally {
    issuing.value = false;
  }
}

async function copyToken() {
  try {
    await navigator.clipboard.writeText(issuedToken.value);
    ElMessage.success('已复制');
  } catch {
    ElMessage.warning('浏览器拒绝剪贴板访问，请手动选中复制');
  }
}

function closeCredential() {
  issuedToken.value = '';
  credentialVisible.value = false;
}

async function disableActor(row) {
  try {
    const result = await api.disableActor(row.actor_id, { actor: row.actor_id, reason: '面板停用' });
    const released = result?.released_claims ?? 0;
    ElMessage.success(released > 0
      ? `已停用：${row.actor_id}，同时释放 ${released} 个认领`
      : `已停用：${row.actor_id}`);
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '停用主体失败'));
  }
}

async function enableActor(row) {
  try {
    await api.enableActor(row.actor_id, { actor: row.actor_id, reason: '面板启用' });
    ElMessage.success(`已启用：${row.actor_id}`);
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '启用主体失败'));
  }
}

async function toggleAdmin(row) {
  try {
    if (row.is_admin) await api.demoteActor(row.actor_id, { actor: row.actor_id, reason: '面板取消管理员' });
    else await api.promoteActor(row.actor_id, { actor: row.actor_id, reason: '面板设为管理员' });
    ElMessage.success(row.is_admin ? '已取消管理员' : '已设为管理员');
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '修改管理员失败'));
  }
}

async function openCredentials(row) {
  credentialListActor.value = row;
  credentialList.value = [];
  credentialListVisible.value = true;
  credentialListLoading.value = true;
  try {
    credentialList.value = await api.listCredentials(row.actor_id);
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载凭据失败'));
  } finally {
    credentialListLoading.value = false;
  }
}

async function revokeCredentialRow(item) {
  try {
    await api.revokeCredential(item.credential_id, { actor: item.actor_id, reason: '面板撤销凭据' });
    ElMessage.success('凭据已撤销');
    await openCredentials(credentialListActor.value);
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '撤销凭据失败'));
  }
}

async function openRoles(row) {
  roleForm.actor_id = row.actor_id;
  roleForm.actor_name = row.display_name;
  roleForm.project_id = '';
  roleForm.roles = [];
  roleVisible.value = true;
  if (projects.value.length === 0) {
    try {
      projects.value = await api.listProjects();
    } catch (err) {
      ElMessage.error(errorMessage(err, '加载项目失败'));
    }
  }
}

async function saveRoles() {
  if (!roleForm.project_id) {
    ElMessage.warning('请选择项目');
    return;
  }
  if (roleForm.roles.length === 0) {
    ElMessage.warning('请至少选择一个角色');
    return;
  }
  roleSaving.value = true;
  try {
    await api.addMember(roleForm.project_id, {
      actor_id: roleForm.actor_id,
      roles: roleForm.roles,
      created_by: 'panel',
    });
    ElMessage.success('项目角色已保存；角色强制开启后才会参与判定');
    roleVisible.value = false;
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存项目角色失败'));
  } finally {
    roleSaving.value = false;
  }
}

function openCapability(row) {
  Object.assign(capabilityForm, {
    actor_id: row.actor_id,
    actor_name: row.display_name,
    key: '',
    level: 'standard',
  });
  capabilityVisible.value = true;
}

async function saveCapability() {
  if (!capabilityForm.key.trim()) {
    ElMessage.warning('请填写能力 key');
    return;
  }
  capabilitySaving.value = true;
  try {
    await api.setCapability(capabilityForm.actor_id, {
      key: capabilityForm.key.trim(),
      level: capabilityForm.level,
    });
    ElMessage.success('能力已保存（只影响推荐，不产生授权）');
    capabilityVisible.value = false;
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '设置能力失败'));
  } finally {
    capabilitySaving.value = false;
  }
}

async function revoke(delegation) {
  try {
    await api.revokeDelegation(delegation.delegation_id, { actor: delegation.on_behalf_of, reason: '面板撤销' });
    ElMessage.success('委派已撤销');
    await reload();
  } catch (err) {
    ElMessage.error(errorMessage(err, '撤销委派失败'));
  }
}

function actorName(id) {
  return actors.value.find((item) => item.actor_id === id)?.display_name || id;
}

onMounted(() => {
  reload();
});
</script>

<template>
  <div class="page" v-loading="loading">
    <div class="page-header">
      <div>
        <h2 class="page-title">Agent 控制台</h2>
        <div class="muted">数据时间 {{ generatedAtText }} · 范围：{{ scopeText }}</div>
      </div>
      <div class="toolbar">
        <el-button size="small" @click="reload">
          <el-icon><Refresh /></el-icon>
          刷新
        </el-button>
        <el-button size="small" plain @click="tokenDialogVisible = true">
          {{ canManage ? '令牌（已保存）' : '令牌' }}
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      style="margin-bottom: 12px"
    >
      <template #default>
        <el-button size="small" style="margin-top: 6px" @click="reload">重试</el-button>
      </template>
    </el-alert>

    <ProjectMetrics :metrics="metrics" />

    <el-card shadow="never" class="mpac-card" :body-style="{ padding: '10px 14px' }">
      <div class="mpac-row">
        <el-tag size="small" effect="light" :type="mpac.state === 'ok' ? 'success' : mpac.state === 'error' ? 'danger' : 'info'">
          {{ mpac.state === 'ok' ? '已连接' : mpac.state === 'error' ? '不可用' : '未配置' }}
        </el-tag>
        <template v-if="mpac.state === 'ok'">
          <span>MPAC 摘要：参与者 {{ mpac.participants }} · 冲突 {{ mpac.conflicts }}</span>
          <span class="muted">拉取 {{ generatedAtText }}</span>
        </template>
        <template v-else-if="mpac.state === 'error'">
          <span>MPAC 摘要不可用（{{ mpac.code }}）</span>
          <span class="muted">{{ mpac.text }}</span>
        </template>
        <template v-else-if="mpac.state === 'off'">
          <span>{{ mpac.text }}</span>
          <span class="muted">设置后可显示参与者与冲突数（只读）</span>
        </template>
        <template v-else>
          <span class="muted">{{ mpac.text }}</span>
        </template>
        <el-button v-if="mpac.state === 'error'" size="small" text @click="load()">重试</el-button>
      </div>
    </el-card>

    <div class="toolbar" style="margin-top: 12px">
      <el-select v-model="projectId" style="width: 260px" @change="onProjectChange">
        <el-option :label="`全部项目`" :value="ALL_PROJECTS" />
        <el-option
          v-for="project in projects"
          :key="project.project_id"
          :label="`${project.name}（${project.project_id}）`"
          :value="project.project_id"
        />
      </el-select>
      <span class="muted">共 {{ stats ? stats.actors : '—' }} 个启用主体 · {{ stats ? stats.stuck : '—' }} 个卡住任务</span>
    </div>

    <el-tabs v-model="activeTab" style="margin-top: 8px">
      <el-tab-pane name="actors">
        <template #label>主体（{{ stats ? stats.actors : '—' }}）</template>
        <EmptyState v-if="!loading && !error && (!overview || overview.actors.length === 0)" description="当前范围内没有启用主体" :height="'140px'" />
        <el-table v-loading="loading" :data="overview ? overview.actors : []" size="small" row-key="actor_id">
          <el-table-column label="类型" width="90">
            <template #default="{ row }">
              <el-tag size="small" effect="plain" :type="row.type === 'human' ? 'success' : row.type === 'agent' ? 'primary' : 'info'">
                {{ ACTOR_TYPE_TEXT[row.type] || row.type }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="主体" min-width="150">
            <template #default="{ row }">
              <IdText :id="row.actor_id" />
            </template>
          </el-table-column>
          <el-table-column label="显示名" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.display_name || '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag size="small" :type="row.status === 'active' ? 'success' : 'info'" effect="plain">
                {{ row.status === 'active' ? '启用' : row.status || '—' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="在线" width="110">
            <template #default="{ row }">
              <el-tag size="small" :type="row.is_online ? 'success' : 'info'" effect="light">
                {{ row.is_online ? PRESENCE_TEXT.online : '离线' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最后活动" width="170">
            <template #default="{ row }">
              <span class="muted">{{ row.last_seen ? formatTime(row.last_seen) : '—' }}</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane name="stuck">
        <template #label>卡住（{{ stats ? stats.stuck : '—' }}）</template>
        <EmptyState
          v-if="!loading && !error && stuckGroups.length === 0"
          description="当前没有被判定为卡住的任务"
          :height="'140px'"
        />
        <div v-for="group in stuckGroups" :key="group.key" v-loading="loading">
          <div class="panel__head" style="margin-top: 10px">
            <span class="panel__title">{{ group.label }}</span>
            <span class="panel__count">{{ group.rows.length }}</span>
          </div>
          <el-table :data="group.rows" size="small" row-key="task_id" @row-click="openTask">
            <el-table-column label="任务" min-width="200">
              <template #default="{ row }">
                <a class="link" @click.stop="openTask(row)"><IdText :id="row.task_id" /></a>
              </template>
            </el-table-column>
            <el-table-column label="项目" min-width="160">
              <template #default="{ row }">
                <span>{{ row.project_name || projectName(row.project_id) }}</span>
                <IdText :id="row.project_id" muted />
              </template>
            </el-table-column>
            <el-table-column label="原因" min-width="150">
              <template #default="{ row }">
                <el-tag size="small" effect="plain" type="warning">
                  {{ STUCK_KIND_TEXT[row.reason] || row.reason || '—' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="等待时长" width="120">
              <template #default="{ row }">{{ ageText(row) }}</template>
            </el-table-column>
            <el-table-column label="detail" min-width="220" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="muted">{{ row.detail || '—' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="{ row }">
                <el-button size="small" text type="primary" @click.stop="openTask(row)">打开任务</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane name="stats">
        <template #label>统计</template>
        <div v-loading="loading">
          <ProjectMetrics
            :metrics="[
              { label: '可认领', value: statValue(stats && stats.open_tasks), hint: 'open_tasks' },
              { label: '待评审', value: statValue(stats && stats.submitted_tasks), hint: 'submitted_tasks' },
              { label: '主体', value: statValue(stats && stats.actors), hint: 'actors' },
              { label: '在线', value: statValue(stats && stats.online), hint: 'online' },
            ]"
          />
          <el-table :data="statRows" size="small" style="margin-top: 12px">
            <el-table-column prop="label" label="指标" min-width="220" />
            <el-table-column label="值" width="140">
              <template #default="{ row }">{{ statValue(row.value) }}</template>
            </el-table-column>
            <el-table-column label="说明" min-width="240">
              <template #default="{ row }">
                <span class="muted">{{ row.key }}</span>
              </template>
            </el-table-column>
          </el-table>
          <div class="muted" style="margin-top: 10px">
            数据时间 {{ generatedAtText }} · 范围：{{ scopeText }} · 只读聚合，不写事件
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="canManage" name="manage">
        <template #label>管理</template>
        <div v-loading="managementLoading">
          <el-alert
            v-if="!canManage"
            type="warning"
            show-icon
            :closable="false"
            title="未保存令牌：管理动作需要人员令牌"
            style="margin-bottom: 12px"
          />
          <el-card shadow="never">
            <div class="panel__head">
              <span class="panel__title">主体</span>
              <span class="panel__count">{{ actors.length }}</span>
            </div>
            <div class="toolbar" style="margin-bottom: 8px">
              <el-button type="primary" plain size="small" @click="openCreate">新建主体</el-button>
              <el-button size="small" plain :loading="seedingActor" @click="seedActor">填入示例主体</el-button>
            </div>
            <EmptyState v-if="!managementLoading && actors.length === 0" description="还没有主体" :height="'140px'" />
            <el-table v-else :data="actors" size="small" row-key="actor_id">
              <el-table-column label="类型" width="90">
                <template #default="{ row }">
                  <el-tag size="small" effect="plain" :type="row.type === 'human' ? 'success' : row.type === 'agent' ? 'primary' : 'info'">
                    {{ ACTOR_TYPE_TEXT[row.type] || row.type }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="显示名" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">
                  <span>{{ row.display_name }}</span>
                  <el-tag v-if="row.is_admin" size="small" type="warning" effect="plain" style="margin-left: 6px">
                    管理员
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="状态" width="90">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.status === 'active' ? 'success' : 'info'" effect="plain">
                    {{ row.status === 'active' ? '启用' : '停用' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="在线" width="110">
                <template #default="{ row }">
                  <el-tag size="small" :type="PRESENCE_TYPE[row.presence] || 'info'" effect="light">
                    {{ PRESENCE_TEXT[row.presence] || row.presence }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="active_claims" label="活跃认领" width="100" />
              <el-table-column label="能力" min-width="200">
                <template #default="{ row }">
                  <span v-if="capabilityText(row.capabilities).length === 0" class="muted">未声明</span>
                  <el-tag
                    v-for="[key, level] in capabilityText(row.capabilities)"
                    :key="`${row.actor_id}-${key}`"
                    size="small"
                    effect="plain"
                    style="margin-right: 4px"
                  >
                    {{ key }}·{{ level }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="最近活动" width="160">
                <template #default="{ row }">
                  <span class="muted">{{ row.last_used_at ? formatTime(row.last_used_at) : '—' }}</span>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="340" fixed="right">
                <template #default="{ row }">
                  <el-button size="small" text type="primary" @click="openCredential(row)">签发凭据</el-button>
                  <el-button size="small" text @click="openCredentials(row)">凭据</el-button>
                  <el-button size="small" text @click="openCapability(row)">能力</el-button>
                  <el-button size="small" text @click="openRoles(row)">项目角色</el-button>
                  <el-button size="small" text @click="toggleAdmin(row)">{{ row.is_admin ? '取消管理员' : '设为管理员' }}</el-button>
                  <el-button v-if="row.status === 'active'" size="small" text type="danger" @click="disableActor(row)">
                    停用
                  </el-button>
                  <el-button v-else size="small" text type="success" @click="enableActor(row)">启用</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-card>

          <el-card shadow="never" style="margin-top: 12px">
            <div class="panel__head">
              <span class="panel__title">委派</span>
              <span class="panel__count">{{ delegations.length }}</span>
            </div>
            <EmptyState v-if="delegations.length === 0" description="没有委派记录" :height="'110px'" />
            <el-table v-else :data="delegations" size="small">
              <el-table-column label="Agent" min-width="150">
                <template #default="{ row }">{{ actorName(row.agent_actor_id) }}</template>
              </el-table-column>
              <el-table-column label="人员责任人" min-width="150">
                <template #default="{ row }">{{ actorName(row.on_behalf_of) }}</template>
              </el-table-column>
              <el-table-column label="项目" min-width="140">
                <template #default="{ row }">
                  <IdText v-if="row.project_id" :id="row.project_id" muted />
                  <span v-else class="muted">全部项目</span>
                </template>
              </el-table-column>
              <el-table-column label="有效期至" width="160">
                <template #default="{ row }">
                  <span class="muted">{{ row.valid_until ? formatTime(row.valid_until) : '—' }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" width="100">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.revoked_at ? 'info' : 'success'" effect="plain">
                    {{ row.revoked_at ? '已撤销' : '生效中' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="100" fixed="right">
                <template #default="{ row }">
                  <el-button
                    size="small"
                    text
                    type="danger"
                    :disabled="Boolean(row.revoked_at)"
                    @click="revoke(row)"
                  >
                    撤销
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="tokenDialogVisible" title="访问令牌" width="560px">
      <el-input
        v-model="token"
        :type="tokenRevealed ? 'text' : 'password'"
        placeholder="sap_..."
        show-password
        clearable
      />
      <el-switch v-model="tokenRevealed" active-text="显示" inactive-text="隐藏" style="margin-top: 10px" />
      <div class="muted" style="margin-top: 10px">
        令牌只保存在本机浏览器（localStorage 的 sap.token），用于身份管理动作；控制台只读指标不需要令牌。
      </div>
      <template #footer>
        <el-button @click="tokenDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveToken">保存令牌</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="createVisible" title="新建主体" width="520px">
      <el-form :model="createForm" label-width="110px">
        <el-form-item label="类型">
          <el-radio-group v-model="createForm.type">
            <el-radio-button label="human">人员</el-radio-button>
            <el-radio-button label="agent">Agent</el-radio-button>
            <el-radio-button label="service">服务</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="显示名" required>
          <el-input v-model="createForm.display_name" placeholder="例如：张三 / 前端 Agent" />
        </el-form-item>
        <el-form-item v-if="createForm.type === 'agent'" label="人员责任人" required>
          <el-select v-model="createForm.on_behalf_of" placeholder="选择人员责任人" style="width: 100%">
            <el-option
              v-for="human in humanActors"
              :key="human.actor_id"
              :label="`${human.display_name}（${human.actor_id}）`"
              :value="human.actor_id"
            />
          </el-select>
          <div class="muted" style="margin-top: 4px">Agent 必须绑定人员责任人，否则不能创建。</div>
        </el-form-item>
        <el-form-item label="创建人">
          <el-input v-model="createForm.created_by" placeholder="可选，记录在事件里" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="credentialVisible" title="签发凭据" width="560px" @close="closeCredential">
      <el-form label-width="90px">
        <el-form-item label="主体">
          <span>{{ issuedActor }}</span>
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="credentialForm.label" placeholder="可选，例如：本地开发" />
        </el-form-item>
      </el-form>
      <el-alert
        v-if="issuedToken"
        type="success"
        show-icon
        :closable="false"
        title="关闭后无法再查看"
      />
      <div v-if="issuedToken" class="token-box">
        <span class="mono">{{ issuedToken }}</span>
        <el-button size="small" plain @click="copyToken">复制</el-button>
      </div>
      <template #footer>
        <el-button v-if="!issuedToken" @click="credentialVisible = false">取消</el-button>
        <el-button v-if="!issuedToken" type="primary" :loading="issuing" @click="issueCredential">签发</el-button>
        <el-button v-else type="primary" @click="closeCredential">我已保存</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="credentialListVisible"
      :title="`凭据：${credentialListActor?.display_name || ''}`"
      width="640px"
    >
      <div v-loading="credentialListLoading">
        <EmptyState v-if="!credentialListLoading && credentialList.length === 0" description="还没有凭据" :height="'120px'" />
        <el-table v-else :data="credentialList" size="small">
          <el-table-column prop="credential_id" label="编号" min-width="200" show-overflow-tooltip />
          <el-table-column prop="label" label="标签" min-width="120">
            <template #default="{ row }">{{ row.label || '—' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag size="small" :type="row.revoked_at ? 'info' : 'success'" effect="plain">
                {{ row.revoked_at ? '已撤销' : '有效' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近使用" width="160">
            <template #default="{ row }">{{ row.last_used_at ? formatTime(row.last_used_at) : '—' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="100" fixed="right">
            <template #default="{ row }">
              <el-button
                size="small"
                text
                type="danger"
                :disabled="Boolean(row.revoked_at)"
                @click="revokeCredentialRow(row)"
              >
                撤销
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <el-button @click="credentialListVisible = false">关闭</el-button>
        <el-button type="primary" plain @click="openCredential(credentialListActor)">签发新凭据</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="roleVisible" :title="`项目角色：${roleForm.actor_name}`" width="520px">
      <el-form label-width="90px">
        <el-form-item label="项目">
          <el-select v-model="roleForm.project_id" filterable placeholder="选择项目" style="width: 100%">
            <el-option
              v-for="project in projects"
              :key="project.project_id"
              :label="`${project.name}（${project.project_id}）`"
              :value="project.project_id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="角色">
          <el-checkbox-group v-model="roleForm.roles">
            <el-checkbox v-for="item in PROJECT_ROLE_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="roleVisible = false">取消</el-button>
        <el-button type="primary" :loading="roleSaving" @click="saveRoles">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="capabilityVisible" title="设置能力" width="480px">
      <el-form label-width="90px">
        <el-form-item label="主体">
          <span>{{ capabilityForm.actor_name }}</span>
        </el-form-item>
        <el-form-item label="能力 key" required>
          <el-input v-model="capabilityForm.key" placeholder="例如：frontend / backend / api-design" />
        </el-form-item>
        <el-form-item label="等级">
          <el-select v-model="capabilityForm.level" style="width: 100%">
            <el-option label="basic" value="basic" />
            <el-option label="standard" value="standard" />
            <el-option label="expert" value="expert" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="capabilityVisible = false">取消</el-button>
        <el-button type="primary" :loading="capabilitySaving" @click="saveCapability">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.mpac-card {
  margin-top: 12px;
}

.mpac-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.link {
  cursor: pointer;
}

.token-box {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: var(--sap-bg-soft);
  border: 1px solid var(--sap-border);
  border-radius: 6px;
  padding: 10px 12px;
  word-break: break-all;
}

.panel__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
}

.panel__title {
  font-size: 14px;
  font-weight: 600;
}

.panel__count {
  font-size: 12px;
  color: var(--sap-muted);
}
</style>
