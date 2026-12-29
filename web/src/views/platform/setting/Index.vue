<script setup>
// 系统设置（T10）：查看并修改端口、监听、数据库与模型配置。
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { refreshAiHealth } from '../../../appState.js';
import ActorPicker from '../../../components/ActorPicker.vue';
import EmptyState from '../../../components/EmptyState.vue';
import RuntimeSettingsPanel from '../../../components/RuntimeSettingsPanel.vue';
import { copyText, shortId } from '../../../ids.js';
import {
  PROJECT_INIT_COMMAND,
  PROJECT_MANIFEST_FILE,
  PROJECT_WORKSPACE_FIELDS,
  actorLabel,
  actorTypeText,
  projectManifestTemplate,
  useActor,
} from '../../../actor.js';

const loading = ref(false);
const submitting = ref(false);
const formRef = ref(null);
const needsRestart = ref([]);
const status = ref(null);
const route = useRoute();
const router = useRouter();
/** 实际生效的模型（来自 llm_models 的 is_default），与 settings.llm.model 是两套配置。 */
const activeLlmName = ref('读取中…');

/** 跳到模型管理页，那边才能切换实际生效的模型。 */
function goLlmModels() {
  router.push({ name: 'llm-models' });
}

// 当前主体与通知偏好（E 枝）：主体统一由 actor.js 读写，面板不强制登录。
const { actorId, actor, loadActors } = useActor();
const prefs = ref([]);
const health = ref(null);
const healthLoading = ref(false);

// 项目工作区（P0 §3.5）：与项目列表共用同一份模板与字段说明。
const workspaceVisible = ref(false);
const manifestFile = PROJECT_MANIFEST_FILE;
const initCommand = PROJECT_INIT_COMMAND;
const manifestFields = PROJECT_WORKSPACE_FIELDS;
const manifestPreview = projectManifestTemplate();

async function copyManifest() {
  const ok = await copyText(manifestPreview);
  if (ok) ElMessage.success(`已复制 ${PROJECT_MANIFEST_FILE} 模板`);
  else ElMessage.error('复制失败，请手动选择文本');
}

// 评审 SLA（P3 §7）：项目选择器 + review_sla_hours（整数 1–720，留空 = 默认 24）。
// 保存只发 PATCH /projects/:id，body 仅含 review_sla_hours；失败保留输入。
// 权限降级：P3 只按「主体存在 + 人员」判断可编辑，完整 owner/direction 由后端 403 兜底。
const SLA_DEFAULT_HOURS = 24;
const SLA_MIN_HOURS = 1;
const SLA_MAX_HOURS = 720;

const slaCardRef = ref(null);
const slaProjects = ref([]);
const slaProjectId = ref('');
const slaProject = ref(null);
const slaInput = ref('');
const assignmentSlaInput = ref('');
const capacityInput = ref('');
// P10 角色容量：按角色覆盖项目容量；留空表示沿用项目容量。
const ROLE_CAPACITY_ROLES = [
  { role: 'owner', label: '负责人' },
  { role: 'contributor', label: '执行者' },
  { role: 'reviewer', label: '评审者' },
  { role: 'direction', label: '方向负责人' },
  { role: 'publisher', label: '发布者' },
  { role: 'observer', label: '观察者' },
];
const roleCapacityInputs = reactive(
  Object.fromEntries(ROLE_CAPACITY_ROLES.map(({ role }) => [role, ''])),
);
const slaLoading = ref(false);
const slaSaving = ref(false);
const slaError = ref('');
const slaErrorCode = ref('');
const slaForbiddenReason = ref('');
const slaReviewStats = ref(null);

const actorType = computed(() => actor.value?.type || '');
const slaCanEdit = computed(() => actorType.value === 'human' && !slaForbiddenReason.value);
const slaReadOnlyReason = computed(() => {
  if (slaForbiddenReason.value) return slaForbiddenReason.value;
  if (!actorId.value) {
    return '未选择主体：评审时限只读，只有项目负责人（owner / direction）可以修改。';
  }
  if (!actor.value) {
    return '当前主体不可用（可能已停用）：评审时限只读，只有项目负责人（owner / direction）可以修改。';
  }
  if (actorType.value !== 'human') {
    return `当前主体类型为${actorTypeText(actor.value) || actorType.value}：只有人员主体可以修改评审时限（只读）。`;
  }
  return '';
});
const slaIsDefault = computed(() => {
  if (!slaProject.value) return false;
  const hours = slaProject.value.review_sla_hours;
  return hours === null || hours === undefined;
});
const slaEffectiveText = computed(() => {
  if (!slaProject.value) return '—';
  return slaIsDefault.value
    ? `${SLA_DEFAULT_HOURS} 小时（默认）`
    : `${slaProject.value.review_sla_hours} 小时（项目配置）`;
});
const assignmentSlaIsDefault = computed(() => {
  if (!slaProject.value) return false;
  const hours = slaProject.value.assignment_sla_hours;
  return hours === null || hours === undefined;
});
const assignmentSlaEffectiveText = computed(() => {
  if (!slaProject.value) return '—';
  return assignmentSlaIsDefault.value
    ? `${SLA_DEFAULT_HOURS} 小时（默认）`
    : `${slaProject.value.assignment_sla_hours} 小时（项目配置）`;
});
const capacityIsDefault = computed(() => {
  if (!slaProject.value) return false;
  const value = slaProject.value.workload_capacity;
  return value === null || value === undefined;
});
const capacityEffectiveText = computed(() => {
  if (!slaProject.value) return '—';
  return capacityIsDefault.value
    ? '5 人（默认）'
    : `${slaProject.value.workload_capacity} 人（项目配置）`;
});

function firstQuery(value) {
  if (Array.isArray(value)) return String(value[0] ?? '');
  return String(value ?? '');
}

/** 项目下选项文案：项目名 + 短 ID；非 active 项目补状态，避免选到已归档项目。 */
function projectOptionLabel(project) {
  const base = `${project.name}（${shortId(project.project_id)}）`;
  return project.status && project.status !== 'active' ? `${base} · ${project.status}` : base;
}

function readStoredProjectId() {
  try {
    return localStorage.getItem('sap.projectId') || '';
  } catch {
    return '';
  }
}

async function loadSlaProjects() {
  try {
    slaProjects.value = (await api.listProjects()) || [];
  } catch (err) {
    slaProjects.value = [];
    slaError.value = errorMessage(err, '加载项目列表失败');
    slaErrorCode.value = err?.code || '';
  }
  return slaProjects.value;
}

/** 评审统计：只取响应 counts，失败显示「暂不可用」，不前端估算。 */
async function loadSlaReviewStats() {
  if (!slaProjectId.value) {
    slaReviewStats.value = null;
    return;
  }
  try {
    const data = await api.listReviewQueue({
      project_id: slaProjectId.value,
      sort: 'sla',
      limit: 1,
      offset: 0,
    });
    slaReviewStats.value = data?.counts && typeof data.counts === 'object' ? data.counts : null;
  } catch {
    slaReviewStats.value = null;
  }
}

async function loadSlaProjectDetail() {
  const id = slaProjectId.value;
  if (!id) {
    slaProject.value = null;
    slaInput.value = '';
    assignmentSlaInput.value = '';
    capacityInput.value = '';
    resetRoleCapacityInputs();
    return;
  }
  slaLoading.value = true;
  slaError.value = '';
  slaErrorCode.value = '';
  try {
    // 注意：Center 目前只注册了 GET /projects（列表）与 PATCH /projects/:id，
    // 没有 GET /projects/:id；因此这里从列表取完整行，避免 404 被误读成「项目不存在」。
    let project = slaProjects.value.find((one) => one.project_id === id) || null;
    if (!project) {
      await loadSlaProjects();
      project = slaProjects.value.find((one) => one.project_id === id) || null;
    }
    slaProject.value = project;
    if (!project) {
      slaError.value = '项目不存在或已归档（不在项目列表中）';
      slaErrorCode.value = 'PROJECT_NOT_FOUND';
      slaReviewStats.value = null;
      return;
    }
    const hours = project?.review_sla_hours;
    slaInput.value = hours === null || hours === undefined ? '' : String(hours);
    const assignmentHours = project?.assignment_sla_hours;
    assignmentSlaInput.value = assignmentHours === null || assignmentHours === undefined ? '' : String(assignmentHours);
    const capacity = project?.workload_capacity;
    capacityInput.value = capacity === null || capacity === undefined ? '' : String(capacity);
    fillRoleCapacityInputs(project?.role_capacities ?? {});
    await loadSlaReviewStats();
  } catch (err) {
    slaProject.value = null;
    slaReviewStats.value = null;
    slaErrorCode.value = err?.code || '';
    slaError.value = errorMessage(err, '加载项目评审时限失败');
  } finally {
    slaLoading.value = false;
  }
}

/** 深链：选择项目写回 ?project_id=，刷新/分享后仍是同一项目。 */
function syncSlaQuery() {
  const query = { ...route.query };
  if (slaProjectId.value) query.project_id = slaProjectId.value;
  else delete query.project_id;
  router.replace({ query });
}

async function selectSlaProject(id) {
  slaProjectId.value = String(id || '');
  slaError.value = '';
  slaErrorCode.value = '';
  slaForbiddenReason.value = '';
  slaProject.value = null;
  slaReviewStats.value = null;
  slaInput.value = '';
  assignmentSlaInput.value = '';
  capacityInput.value = '';
  resetRoleCapacityInputs();
  if (slaProjectId.value) await loadSlaProjectDetail();
  syncSlaQuery();
}

/** 前端先拦非法值：非整数 / 越界 / 空串（空串 = 恢复默认）。 */
function parseSlaInput() {
  const raw = String(slaInput.value ?? '').trim();
  if (raw === '') return { value: null };
  const num = Number(raw);
  if (!Number.isInteger(num) || num < SLA_MIN_HOURS || num > SLA_MAX_HOURS) {
    return { error: `请输入 ${SLA_MIN_HOURS}–${SLA_MAX_HOURS} 的整数（收到：${raw}）` };
  }
  return { value: num };
}

function parseAssignmentSlaInput() {
  const raw = String(assignmentSlaInput.value ?? '').trim();
  if (raw === '') return { value: null };
  const num = Number(raw);
  if (!Number.isInteger(num) || num < SLA_MIN_HOURS || num > SLA_MAX_HOURS) {
    return { error: `请输入 ${SLA_MIN_HOURS}–${SLA_MAX_HOURS} 的整数（收到：${raw}）` };
  }
  return { value: num };
}

function parseCapacityInput() {
  const raw = String(capacityInput.value ?? '').trim();
  if (raw === '') return { value: null };
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 50) {
    return { error: `请输入 1–50 的整数（收到：${raw}）` };
  }
  return { value: num };
}

function resetRoleCapacityInputs() {
  for (const { role } of ROLE_CAPACITY_ROLES) roleCapacityInputs[role] = '';
}

function fillRoleCapacityInputs(capacities = {}) {
  for (const { role } of ROLE_CAPACITY_ROLES) {
    const value = capacities[role];
    roleCapacityInputs[role] = value === null || value === undefined ? '' : String(value);
  }
}

function parseRoleCapacities() {
  const result = {};
  for (const { role, label } of ROLE_CAPACITY_ROLES) {
    const raw = String(roleCapacityInputs[role] ?? '').trim();
    if (raw === '') {
      result[role] = null;
      continue;
    }
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 1 || num > 50) {
      return { error: `${label}容量请输入 1–50 的整数（收到：${raw}）` };
    }
    result[role] = num;
  }
  return { value: result };
}

function describeSlaError(err) {
  if (!err) return '保存失败';
  if (err.code === 'NETWORK_ERROR') return `${err.message}（输入值已保留）`;
  if (err.code === 'PROJECT_SLA_INVALID') {
    return `保存失败：${err.message}（允许范围 ${SLA_MIN_HOURS}–${SLA_MAX_HOURS} 的整数）`;
  }
  if (err.code === 'PROJECT_ASSIGNMENT_SLA_INVALID') {
    return `保存失败：${err.message}（允许范围 ${SLA_MIN_HOURS}–${SLA_MAX_HOURS} 的整数）`;
  }
  if (err.code === 'PROJECT_FIELD_READONLY') return err.message || '该字段只读';
  if (err.status === 404 || err.code === 'PROJECT_NOT_FOUND') return '项目不存在或已归档，无法保存';
  if (err.status === 403
    || err.code === 'PROJECT_ROLE_REQUIRED'
    || err.code === 'HUMAN_ACTION_REQUIRED') {
    return '只有项目负责人（owner / direction）可以修改评审时限';
  }
  return errorMessage(err, '保存评审时限失败');
}

/** 保存：只发 { review_sla_hours }；成功回显服务端值，失败保留输入。返回是否成功。 */
async function saveSla() {
  const id = slaProjectId.value;
  if (!id || slaSaving.value) return false;
  const parsed = parseSlaInput();
  if (parsed.error) {
    slaError.value = parsed.error;
    slaErrorCode.value = 'SLA_INVALID_INPUT';
    return false;
  }
  const parsedAssignment = parseAssignmentSlaInput();
  if (parsedAssignment.error) {
    slaError.value = parsedAssignment.error;
    slaErrorCode.value = 'ASSIGNMENT_SLA_INVALID_INPUT';
    return false;
  }
  const parsedCapacity = parseCapacityInput();
  if (parsedCapacity.error) {
    slaError.value = parsedCapacity.error;
    slaErrorCode.value = 'CAPACITY_INVALID_INPUT';
    return false;
  }
  const parsedRoles = parseRoleCapacities();
  if (parsedRoles.error) {
    slaError.value = parsedRoles.error;
    slaErrorCode.value = 'ROLE_CAPACITY_INVALID_INPUT';
    return false;
  }
  slaSaving.value = true;
  slaError.value = '';
  slaErrorCode.value = '';
  try {
    const project = await api.updateProject(id, {
      review_sla_hours: parsed.value,
      assignment_sla_hours: parsedAssignment.value,
      workload_capacity: parsedCapacity.value,
      role_capacities: parsedRoles.value,
    });
    slaProject.value = project && Object.hasOwn(project, 'review_sla_hours') ? project : null;
    if (!slaProject.value) {
      await loadSlaProjectDetail();
    } else {
      const hours = slaProject.value.review_sla_hours;
      slaInput.value = hours === null || hours === undefined ? '' : String(hours);
      const assignmentHours = slaProject.value.assignment_sla_hours;
      assignmentSlaInput.value = assignmentHours === null || assignmentHours === undefined ? '' : String(assignmentHours);
      const capacity = slaProject.value.workload_capacity;
      capacityInput.value = capacity === null || capacity === undefined ? '' : String(capacity);
      fillRoleCapacityInputs(slaProject.value.role_capacities ?? {});
      await loadSlaReviewStats();
    }
    ElMessage.success(`已保存：评审 ${parsed.value ?? SLA_DEFAULT_HOURS}h，指派 ${parsedAssignment.value ?? SLA_DEFAULT_HOURS}h，容量 ${parsedCapacity.value ?? 5}`);
    return true;
  } catch (err) {
    slaErrorCode.value = err?.code || '';
    slaError.value = describeSlaError(err);
    if (err?.status === 403) slaForbiddenReason.value = describeSlaError(err);
    return false;
  } finally {
    slaSaving.value = false;
  }
}

async function resetSlaDefault() {
  const before = slaInput.value;
  slaInput.value = '';
  const ok = await saveSla();
  if (!ok) slaInput.value = before;
}

async function resetAssignmentSlaDefault() {
  const before = assignmentSlaInput.value;
  assignmentSlaInput.value = '';
  const ok = await saveSla();
  if (!ok) assignmentSlaInput.value = before;
}

async function resetCapacityDefault() {
  const before = capacityInput.value;
  capacityInput.value = '';
  const ok = await saveSla();
  if (!ok) capacityInput.value = before;
}

async function resetRoleCapacities() {
  const before = { ...roleCapacityInputs };
  resetRoleCapacityInputs();
  const ok = await saveSla();
  if (!ok) Object.assign(roleCapacityInputs, before);
}

function focusSlaCard() {
  nextTick(() => {
    slaCardRef.value?.$el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  });
}

function goProjects() {
  router.push({ name: 'platform-overview' });
}

async function initSla() {
  const fromQuery = firstQuery(route.query.project_id);
  await loadSlaProjects();
  const stored = fromQuery || readStoredProjectId();
  const hit = slaProjects.value.find((one) => one.project_id === stored);
  if (hit) await selectSlaProject(hit.project_id);
  if (firstQuery(route.query.sla) === '1') focusSlaCard();
}

const KIND_TEXT = {
  task_available: '可认领任务',
  review_requested: '待评审',
  decision_required: '待判断需求',
  impact_to_check: '待检查影响',
  lease_expiring: '租约临期',
  system: '系统消息',
};

async function loadPrefs() {
  if (!actorId.value) {
    prefs.value = [];
    return;
  }
  try {
    const result = await api.listNotificationPrefs({ actor_id: actorId.value });
    prefs.value = result.prefs ?? [];
  } catch {
    prefs.value = [];
  }
}

async function togglePref(kind, enabled) {
  if (!actorId.value) return;
  try {
    const result = await api.saveNotificationPrefs({
      actor_id: actorId.value,
      prefs: [{ kind, enabled }],
    });
    prefs.value = result.prefs ?? [];
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存通知偏好失败'));
  }
}

async function loadHealth() {
  healthLoading.value = true;
  try {
    health.value = await api.adminHealth();
  } catch (err) {
    ElMessage.error(errorMessage(err, '读取运行健康失败'));
  } finally {
    healthLoading.value = false;
  }
}

async function backupNow() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = `backup-sap-${stamp}.db`;
  try {
    const result = await api.createBackup({ target });
    ElMessage.success(`备份完成：${result.target}`);
    await loadHealth();
  } catch (err) {
    ElMessage.error(errorMessage(err, '备份失败'));
  }
}

const form = reactive({
  port: 8787,
  host: '127.0.0.1',
  db_type: 'sqlite',
  db_path: 'center/data/center.db',
  llm_base_url: '',
  llm_api_key: '',
  llm_model: 'deepseek-chat',
  llm_timeout_ms: 30000,
  auth_mode: 'optional',
  role_enforcement: 'off',
});

const rules = {
  port: [
    { required: true, message: '请填写监听端口', trigger: 'blur' },
    { type: 'integer', min: 1, max: 65535, message: '端口需在 1–65535 之间', trigger: 'blur' },
  ],
  host: [{ required: true, message: '请填写监听地址', trigger: 'blur' }],
  db_path: [{ required: true, message: '请填写数据库路径', trigger: 'blur' }],
  llm_timeout_ms: [
    { type: 'integer', min: 1, message: '超时时间需为正数', trigger: 'blur' },
  ],
};

async function load() {
  loading.value = true;
  try {
    const current = await api.setupStatus();
    status.value = current;
    form.port = current.port;
    form.host = current.host;
    form.db_type = current.db_type;
    form.llm_base_url = current.llm.base_url || '';
    form.llm_model = current.llm.model || 'deepseek-chat';
    form.auth_mode = current.security?.auth_mode || 'optional';
    form.role_enforcement = current.security?.role_enforcement || 'off';
    // db_path 回显为当前生效路径，便于查看。
    form.db_path = current.db_path;
    // 实际生效的模型在 llm_models 表里（is_default），不在 settings.llm.model。
    // 两处不一致时用户会以为设置没生效，所以这里显式标出来。
    try {
      const active = await api.getActiveLlm();
      activeLlmName.value = active?.name
        ? `${active.name}（${active.model}）`
        : '未指定，AI 会用下面的旧配置';
    } catch {
      activeLlmName.value = '读取失败';
    }
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载设置失败'));
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  // 深链：/settings?workspace=1 直接打开工作区模板对话框。
  if (route.query.workspace === '1') workspaceVisible.value = true;
  loadActors();
  load();
  loadPrefs();
  loadHealth();
  // 深链：/settings?project_id=prj_x 预选项目；?sla=1 滚动到评审 SLA 分区。
  initSla();
});

// 切换主体后重载该主体的通知偏好；SLA 只读原因随主体重算。
watch(actorId, () => {
  loadPrefs();
  slaForbiddenReason.value = '';
});

// 外部深链改 ?project_id= 时同步选中项目（自己写回的同值不重复加载）。
watch(
  () => route.query.project_id,
  (value) => {
    const id = firstQuery(value);
    if (id && id !== slaProjectId.value) selectSlaProject(id);
  },
);

async function submit() {
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  submitting.value = true;
  try {
    const payload = {
      port: form.port,
      host: form.host,
      db: { type: form.db_type, path: form.db_path },
      llm: {
        base_url: form.llm_base_url,
        model: form.llm_model,
        timeout_ms: form.llm_timeout_ms,
      },
      security: {
        auth_mode: form.auth_mode,
        role_enforcement: form.role_enforcement,
      },
    };
    // 密钥留空表示不修改，避免误清空已保存的密钥。
    if (form.llm_api_key.trim()) payload.llm.api_key = form.llm_api_key;

    const result = await api.updateSetup(payload);
    needsRestart.value = result.needs_restart || [];
    // 保存后立即刷新侧边栏 AI 徽标，不用等路由跳转。
    await refreshAiHealth();
    ElMessage.success('设置已保存');
    await load();
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存设置失败'));
  } finally {
    submitting.value = false;
  }
}

const restartHint = () => {
  const labels = { port: '端口', host: '监听地址', db: '数据库' };
  return needsRestart.value.map((key) => labels[key] || key).join('、');
};
</script>

<template>
  <div class="settings-page">
    <RuntimeSettingsPanel />

    <el-card class="settings-card card-gap" shadow="never">
      <h2 class="settings-title">项目工作区</h2>
      <div class="settings-hint">
        用 <span class="mono">{{ manifestFile }}</span>
        把 Center 项目、代码仓库、记忆 registry/profile 与 Agent 绑定到本地仓库；由
        <span class="mono">npm run init:project</span> 生成，已有文件不会被覆盖。
      </div>

      <el-descriptions :column="1" size="small" border class="settings-desc">
        <el-descriptions-item
          v-for="field in manifestFields"
          :key="field.key"
          :label="field.key"
        >
          {{ field.label }}：{{ field.note }}
        </el-descriptions-item>
      </el-descriptions>

      <pre class="workspace-code">{{ manifestPreview }}</pre>

      <div class="settings-actions">
        <el-button size="small" @click="copyManifest">
          <el-icon><DocumentCopy /></el-icon>
          复制模板
        </el-button>
        <el-button size="small" text @click="workspaceVisible = true">查看完整模板</el-button>
      </div>
    </el-card>

    <el-card
      ref="slaCardRef"
      class="settings-card card-gap"
      shadow="never"
      v-loading="slaLoading"
    >
      <h2 class="settings-title">评审与指派 SLA</h2>
      <div class="settings-hint">
        为项目设置评审时限与指派时限（小时）：整数 {{ SLA_MIN_HOURS }}–{{ SLA_MAX_HOURS }}，留空表示使用默认
        {{ SLA_DEFAULT_HOURS }} 小时。保存后立即按新时限重算进行中的评审与指派超时。
      </div>

      <el-alert
        v-if="slaReadOnlyReason"
        type="info"
        :closable="false"
        show-icon
        :title="slaReadOnlyReason"
        class="settings-alert sla-alert"
      />

      <el-form label-width="130px" class="settings-form">
        <el-form-item label="当前项目">
          <div class="actor-row">
            <el-select
              v-model="slaProjectId"
              placeholder="选择项目"
              filterable
              clearable
              class="sla-project-select"
              @change="selectSlaProject"
            >
              <el-option
                v-for="one in slaProjects"
                :key="one.project_id"
                :label="projectOptionLabel(one)"
                :value="one.project_id"
              />
            </el-select>
            <span v-if="slaProject" class="muted">
              {{ slaProject.name }}（{{ shortId(slaProject.project_id) }}）
            </span>
          </div>
        </el-form-item>
      </el-form>

      <template v-if="slaProjectId">
        <el-form label-width="130px" class="settings-form">
          <el-form-item label="评审时限（小时）">
            <div class="sla-row">
              <el-input
                v-model="slaInput"
                type="number"
                :min="SLA_MIN_HOURS"
                :max="SLA_MAX_HOURS"
                :step="1"
                placeholder="24"
                class="sla-input"
                :disabled="!slaCanEdit || slaSaving"
                @keyup.enter="saveSla"
              />
              <el-button
                type="primary"
                :loading="slaSaving"
                :disabled="!slaCanEdit"
                @click="saveSla"
              >
                保存
              </el-button>
              <el-tooltip
                :content="slaIsDefault ? '当前已是默认值' : `恢复默认 ${SLA_DEFAULT_HOURS} 小时`"
                placement="top"
              >
                <span>
                  <el-button
                    :disabled="!slaCanEdit || slaIsDefault"
                    @click="resetSlaDefault"
                  >
                    恢复默认 {{ SLA_DEFAULT_HOURS }} 小时
                  </el-button>
                </span>
              </el-tooltip>
            </div>
            <div class="sla-meta">
              <span>当前生效：{{ slaEffectiveText }}</span>
              <span v-if="slaReviewStats">
                进行中评审 {{ slaReviewStats.awaiting ?? 0 }} 条，其中
                {{ slaReviewStats.sla_breached ?? 0 }} 条已超时
              </span>
              <span v-else class="muted">进行中评审统计暂不可用</span>
            </div>
            <el-alert
              v-if="slaError"
              type="error"
              :closable="false"
              show-icon
              :title="slaError"
              class="sla-alert"
            >
              <template #default>
                <el-button
                  v-if="slaErrorCode === 'NETWORK_ERROR'"
                  size="small"
                  @click="saveSla"
                >
                  重试
                </el-button>
              </template>
            </el-alert>
          </el-form-item>
          <el-form-item label="指派时限（小时）">
            <div class="sla-row">
              <el-input
                v-model="assignmentSlaInput"
                type="number"
                :min="SLA_MIN_HOURS"
                :max="SLA_MAX_HOURS"
                :step="1"
                placeholder="24"
                class="sla-input"
                :disabled="!slaCanEdit || slaSaving"
                @keyup.enter="saveSla"
              />
              <el-button
                type="primary"
                :loading="slaSaving"
                :disabled="!slaCanEdit"
                @click="saveSla"
              >
                保存
              </el-button>
              <el-tooltip
                :content="assignmentSlaIsDefault ? '当前已是默认值' : `恢复默认 ${SLA_DEFAULT_HOURS} 小时`"
                placement="top"
              >
                <span>
                  <el-button
                    :disabled="!slaCanEdit || assignmentSlaIsDefault"
                    @click="resetAssignmentSlaDefault"
                  >
                    恢复默认 {{ SLA_DEFAULT_HOURS }} 小时
                  </el-button>
                </span>
              </el-tooltip>
            </div>
            <div class="sla-meta">
              <span>当前生效：{{ assignmentSlaEffectiveText }}</span>
              <span class="muted">已指派但超过该时长仍未认领的任务，会在任务列表和工作负载页标为指派超时。</span>
            </div>
          </el-form-item>
          <el-form-item label="工作负载容量">
            <div class="sla-row">
              <el-input
                v-model="capacityInput"
                type="number"
                :min="1"
                :max="50"
                :step="1"
                placeholder="5"
                class="sla-input"
                :disabled="!slaCanEdit || slaSaving"
                @keyup.enter="saveSla"
              />
              <el-button
                type="primary"
                :loading="slaSaving"
                :disabled="!slaCanEdit"
                @click="saveSla"
              >
                保存
              </el-button>
              <el-tooltip
                :content="capacityIsDefault ? '当前已是默认值' : '恢复默认 5 人'"
                placement="top"
              >
                <span>
                  <el-button
                    :disabled="!slaCanEdit || capacityIsDefault"
                    @click="resetCapacityDefault"
                  >
                    恢复默认 5 人
                  </el-button>
                </span>
              </el-tooltip>
            </div>
            <div class="sla-meta">
              <span>当前生效：{{ capacityEffectiveText }}</span>
              <span class="muted">工作负载页按该容量计算负载率；超过容量显示“超载”。</span>
            </div>
          </el-form-item>
          <el-form-item label="角色容量">
            <div class="role-capacity-grid">
              <div v-for="item in ROLE_CAPACITY_ROLES" :key="item.role" class="role-capacity-row">
                <span class="role-capacity-label">{{ item.label }}</span>
                <el-input
                  v-model="roleCapacityInputs[item.role]"
                  type="number"
                  :min="1"
                  :max="50"
                  :step="1"
                  :placeholder="`默认 ${capacityEffectiveText}`"
                  class="sla-input"
                  :disabled="!slaCanEdit || slaSaving"
                  @keyup.enter="saveSla"
                />
              </div>
            </div>
            <div class="sla-meta">
              <span class="muted">按角色覆盖项目容量；留空表示沿用项目容量。成员同时有多个角色时取最大容量。</span>
              <el-button
                :disabled="!slaCanEdit || slaSaving"
                @click="resetRoleCapacities"
              >
                清空角色容量
              </el-button>
            </div>
          </el-form-item>
        </el-form>
      </template>

      <EmptyState
        v-else
        description="未选择项目：选择项目后可配置评审时限"
        height="140px"
      >
        <el-button size="small" type="primary" plain @click="goProjects">去项目列表</el-button>
      </EmptyState>
    </el-card>

    <el-card class="settings-card" shadow="never" v-loading="loading">
      <h2 class="settings-title">系统设置</h2>

      <el-alert
        v-if="needsRestart.length > 0"
        type="error"
        :closable="false"
        show-icon
        :title="`需重启：${restartHint()}`"
        class="settings-alert"
      />

      <el-alert
        v-if="status && !status.llm.configured"
        type="info"
        :closable="false"
        show-icon
        title="AI 未配置"
        class="settings-alert"
      />

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="110px"
        class="settings-form"
      >
        <el-divider content-position="left">基础</el-divider>
        <el-form-item label="监听端口" prop="port">
          <el-input-number v-model="form.port" :min="1" :max="65535" :step="1" />
        </el-form-item>
        <el-form-item label="监听地址" prop="host">
          <el-input v-model="form.host" placeholder="127.0.0.1" />
        </el-form-item>
        <el-form-item label="数据库类型" prop="db_type">
          <el-radio-group v-model="form.db_type">
            <el-radio value="sqlite">SQLite</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="数据库路径" prop="db_path">
          <el-input v-model="form.db_path" placeholder="center/data/center.db" />
        </el-form-item>

        <el-divider content-position="left">模型</el-divider>
        <el-form-item label="接口地址" prop="llm_base_url">
          <el-input v-model="form.llm_base_url" placeholder="https://api.example.com/v1" />
        </el-form-item>
        <el-form-item label="API Key" prop="llm_api_key">
          <el-input
            v-model="form.llm_api_key"
            type="password"
            show-password
            placeholder="留空表示不修改已保存的密钥"
          />
        </el-form-item>
        <el-form-item label="模型名称" prop="llm_model">
          <el-input v-model="form.llm_model" placeholder="deepseek-chat" />
          <div class="form-hint">
            这里是旧版单模型配置。实际生效的是「模型管理」里标为默认的那个：
            <strong>{{ activeLlmName }}</strong>
            <el-button link size="small" type="primary" @click="goLlmModels">去模型管理</el-button>
          </div>
        </el-form-item>
        <el-form-item label="超时（毫秒）" prop="llm_timeout_ms">
          <el-input-number v-model="form.llm_timeout_ms" :min="1" :step="1000" />
        </el-form-item>

        <el-divider content-position="left">安全</el-divider>
        <el-form-item label="认证模式">
          <el-radio-group v-model="form.auth_mode">
            <el-radio value="optional">可选（保留无凭据调用）</el-radio>
            <el-radio value="required">必须带凭据</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="项目角色">
          <el-radio-group v-model="form.role_enforcement">
            <el-radio value="off">不强制</el-radio>
            <el-radio value="on">强制</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="submitting" @click="submit">
            保存设置
          </el-button>
          <el-button @click="load">重置</el-button>
        </el-form-item>
      </el-form>

      <el-divider content-position="left">通知</el-divider>
      <el-form label-width="110px" class="settings-form">
        <el-form-item label="当前主体">
          <div class="actor-row">
            <ActorPicker />
            <span v-if="actor" class="muted">{{ actorLabel(actor) }}</span>
            <span v-else class="muted">未选择主体</span>
          </div>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="!actorId"
        type="info"
        :closable="false"
        show-icon
        title="未选择主体：顶部选择器或“主体与在线状态”页面可以切换当前主体"
        class="settings-alert"
      />
      <el-table v-else :data="prefs" size="small">
        <el-table-column label="类型" min-width="160">
          <template #default="{ row }">{{ KIND_TEXT[row.kind] || row.kind }}</template>
        </el-table-column>
        <el-table-column label="接收" width="120">
          <template #default="{ row }">
            <el-switch
              :model-value="row.enabled"
              @update:model-value="(value) => togglePref(row.kind, value)"
            />
          </template>
        </el-table-column>
      </el-table>

      <el-divider content-position="left">运行健康</el-divider>
      <div v-loading="healthLoading">
        <el-alert
          v-if="health && !health.ok"
          type="error"
          :closable="false"
          show-icon
          :title="`数据库完整性异常：${health.integrity.join(', ')}`"
          class="settings-alert"
        />
        <el-descriptions v-if="health" :column="2" border size="small">
          <el-descriptions-item label="完整性">
            {{ health.ok ? '正常' : '异常' }}
          </el-descriptions-item>
          <el-descriptions-item label="Outbox 待投递">
            {{ health.outbox.pending }}
          </el-descriptions-item>
          <el-descriptions-item label="过期未回收租约">
            {{ health.expired_leases }}
          </el-descriptions-item>
          <el-descriptions-item label="24h 错误">
            {{ health.errors_24h }}
          </el-descriptions-item>
          <el-descriptions-item label="任务数">
            {{ health.tables.tasks }}
          </el-descriptions-item>
          <el-descriptions-item label="通知数">
            {{ health.tables.notifications }}
          </el-descriptions-item>
        </el-descriptions>
      <div class="settings-actions">
          <el-button size="small" @click="loadHealth">
            <el-icon><Refresh /></el-icon>
            刷新
          </el-button>
          <el-tooltip content="需要管理员 human 凭据（SAP_AUTH_TOKEN）" placement="top">
            <el-button size="small" type="primary" plain @click="backupNow">
              立即备份
            </el-button>
          </el-tooltip>
        </div>
      </div>
    </el-card>

    <el-dialog
      v-model="workspaceVisible"
      :title="`项目工作区模板（${manifestFile}）`"
      width="640px"
      append-to-body
    >
      <el-alert type="info" :closable="false" show-icon class="settings-alert">
        <template #title>
          生成命令：<span class="mono">{{ initCommand }}</span>
        </template>
      </el-alert>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="project_id 为 null 表示尚未关联 Center 项目；--id 为空时按契约保留 null，后续再关联。"
        class="settings-alert"
      />
      <pre class="workspace-code workspace-code--dialog">{{ manifestPreview }}</pre>
      <template #footer>
        <el-button @click="workspaceVisible = false">关闭</el-button>
        <el-button type="primary" @click="copyManifest">复制模板</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.settings-page {
  max-width: 760px;
  margin: 0 auto;
  padding: 24px 16px;
}

.form-hint {
  margin-top: 4px;
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
  line-height: 1.5;
}

.form-hint strong {
  color: var(--sap-text-2);
  font-weight: 600;
}

.settings-card {
  border: 1px solid var(--sap-border);
}

.settings-title {
  margin: 0 0 16px;
  font-size: 20px;
}

.settings-hint {
  font-size: 13px;
  color: var(--sap-muted);
  line-height: 1.6;
}

.settings-desc {
  margin-top: 12px;
}

.workspace-code {
  margin: 12px 0 0;
  padding: 10px 12px;
  max-height: 240px;
  overflow: auto;
  background: var(--sap-bg-soft);
  border: 1px solid var(--sap-border-soft);
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: var(--sap-text-secondary);
}

.workspace-code--dialog {
  max-height: 320px;
  margin-top: 0;
}

.actor-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.settings-alert {
  margin-bottom: 14px;
}

.settings-form {
  margin-top: 8px;
}

.settings-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.sla-project-select {
  width: 280px;
}

.sla-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sla-input {
  width: 140px;
}

.role-capacity-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 12px;
}

.role-capacity-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.role-capacity-label {
  font-size: 12px;
  color: var(--sap-muted);
  white-space: nowrap;
}

.sla-meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 12px;
  color: var(--sap-muted);
}

.sla-alert {
  margin-top: 10px;
  margin-bottom: 0;
}
</style>
