// P4 §7 项目团队页：/sap-cloud/project/:id/team
// - 成员列表：主体 / 类型 / 角色 / 加入时间 / 操作（docs/p4/P4-brief.md §7）；
// - 添加成员：选主体 + 角色（owner/direction/reviewer/contributor/publisher/observer），
//   走 POST /projects/:id/members；改角色复用同一 upsert 端点；
// - 移除成员：二次确认后 DELETE /projects/:id/members/:actorId；
// - 角色模板：负责人 / 评审者 / 执行者 / 观察者 / 发布者，只是 UI 快捷，提交仍发显式 roles；
// - 权限诊断：优先用后端 permissions 段，缺失时按 role → action 映射兜底（与
//   center/src/auth/policy.mjs 的 PROJECT_ROLE_ACTIONS 同口径）。
// 数据源：GET /projects/:id/members（{project_id,members,total,can_manage}）
//         GET /actors?status=active
<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, errorMessage } from '../../../api.js';
import { formatTime } from '../../../status.js';
import { shortId } from '../../../ids.js';
import EmptyState from '../../../components/EmptyState.vue';
import IdText from '../../../components/IdText.vue';

const route = useRoute();
const router = useRouter();
const projectId = computed(() => String(route.query.project_id || ''));

// 角色中文文案：与 center/src/db/actors.mjs 的 PROJECT_ROLE_LABELS 一致。
const ROLE_LABELS = {
  owner: '负责人',
  direction: '方向负责人',
  reviewer: '评审者',
  contributor: '执行者',
  publisher: '发布者',
  observer: '观察者',
};

// 角色 → 可执行动作：与 center/src/auth/policy.mjs 的 PROJECT_ROLE_ACTIONS 同口径。
// 后端返回 permissions.effective_actions 时以它为准，这里只做兜底。
const ROLE_ACTIONS = {
  owner: [
    'decision.confirm', 'review.record',
    'trunk_item.confirm', 'trunk_item.retire',
    'trunk_change.confirm', 'trunk_change.activate',
    'artifact.publish', 'impact_item.resolve',
    'project.update', 'project.member.manage',
  ],
  direction: [
    'decision.confirm',
    'trunk_item.confirm', 'trunk_item.retire',
    'trunk_change.confirm', 'trunk_change.activate',
    'project.update', 'project.member.manage',
  ],
  reviewer: ['review.record'],
  contributor: [],
  publisher: ['artifact.publish'],
  observer: [],
};

const ACTION_LABELS = {
  'decision.confirm': '确认决定',
  'review.record': '记录评审',
  'trunk_item.confirm': '确认主干条目',
  'trunk_item.retire': '退役主干条目',
  'trunk_change.confirm': '确认主干变更',
  'trunk_change.activate': '激活主干变更',
  'artifact.publish': '发布制品',
  'impact_item.resolve': '处置影响项',
  'project.update': '修改项目（含 SLA）',
  'project.member.manage': '管理成员',
};

// 权限诊断必须覆盖的动作（P4-spec AC-T-O5-3）。
const DIAGNOSED_ACTIONS = [
  'decision.confirm',
  'review.record',
  'trunk_item.confirm',
  'trunk_change.confirm',
  'artifact.publish',
  'project.update',
  'project.member.manage',
];

// 角色模板（后端未返回 role_templates 时的兜底；模板只作用于当前选择，不落库）。
const DEFAULT_ROLE_TEMPLATES = [
  { key: 'owner', label: '负责人', roles: ['owner', 'direction'], note: '可管理成员、确认决定与项目设置' },
  { key: 'reviewer', label: '评审者', roles: ['reviewer'], note: '记录评审结论' },
  { key: 'contributor', label: '执行者', roles: ['contributor'], note: '认领与交付任务' },
  { key: 'observer', label: '观察者', roles: ['observer'], note: '只读关注，不执行动作' },
  { key: 'publisher', label: '发布者', roles: ['publisher'], note: '发布制品' },
];

// 角色按「能干什么」呈现：owner/reviewer 这类角色名太绕，直接写能做的事。
// 提交仍写显式 roles，后端契约与 policy.mjs 的映射不变。
const ROLE_OPTIONS = [
  { role: 'owner', label: '管理项目', desc: '改成员与角色、确认决定、改项目设置' },
  { role: 'direction', label: '管主干', desc: '确认或退役主干条目与变更' },
  { role: 'reviewer', label: '做评审', desc: '记录评审结论' },
  { role: 'contributor', label: '做任务', desc: '认领任务、提交成果' },
  { role: 'publisher', label: '发制品', desc: '发布契约与制品' },
  { role: 'observer', label: '只读关注', desc: '不执行动作，只看' },
];

// 人不再标注主体类型；只有非人主体才在名称后面加括号（用户反馈：标注类型很诡异）。
const ACTOR_TYPE_TEXT = { human: '', agent: 'Agent', service: '服务', system: '系统' };

const loading = ref(false);
const members = ref([]);
const total = ref(0);
const canManage = ref(false);
const roleTemplates = ref(DEFAULT_ROLE_TEMPLATES);
const permissions = ref(null);
const projectName = ref('');
const error = ref('');
const errorCode = ref('');
const notFound = ref(false);

const actors = ref([]);
const actorsLoading = ref(false);
const actorSearch = ref('');

const dialogVisible = ref(false);
const saving = ref(false);
const editingActorId = ref('');
// 一次可以添加多个主体：actor_ids 是数组，提交时逐个 upsert。
const form = reactive({ actor_ids: [], roles: [], reason: '' });

const removing = ref(false);
const diagActorId = ref('');

// 首屏即按宽度决定表格 / 卡片，避免窄屏先闪一下表格。
const narrow = ref(
  typeof window !== 'undefined' && window.matchMedia('(max-width: 1199px)').matches,
);
let mediaQuery = null;

function onViewportChange(event) {
  narrow.value = event.matches;
}

function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

function typeText(type) {
  if (!type || type === 'human') return '';
  return ACTOR_TYPE_TEXT[type] || type;
}

/** 名称 + 非人主体标注：只在非人主体后面加括号，人不加。 */
function nameWithType(name, type) {
  const suffix = typeText(type);
  return suffix ? `${name}（${suffix}）` : name;
}

/** 下拉项、成员列表统一用：名称（非人主体带括号标注）。 */
function actorLabel(actor) {
  if (!actor) return '';
  const name = actor.display_name || actor.username || actor.actor_id || '';
  return nameWithType(name, actor.type);
}

function actionLabel(action) {
  return ACTION_LABELS[action] || action;
}

/** 成员角色标签：优先后端 role_labels，缺失时本地映射。 */
function normalizeMember(row) {
  const roles = Array.isArray(row.roles) ? row.roles : [];
  const labels = Array.isArray(row.role_labels) && row.role_labels.length
    ? row.role_labels
    : roles.map(roleLabel);
  return {
    actor_id: String(row.actor_id || ''),
    display_name: row.display_name || row.actor_id || '',
    type: row.type || '',
    status: row.status || '',
    is_admin: Boolean(row.is_admin),
    roles,
    role_labels: labels,
    added_at: row.added_at || '',
    is_self: Boolean(row.is_self),
    can_manage: row.can_manage !== false,
    permissions: row.permissions || null,
  };
}

/** 可执行动作：后端 permissions 优先，否则按角色映射展开。 */
function effectiveActions(member) {
  const fromServer = member?.permissions?.effective_actions;
  if (Array.isArray(fromServer)) return fromServer;
  const set = new Set();
  for (const role of member?.roles || []) {
    for (const action of ROLE_ACTIONS[role] || []) set.add(action);
  }
  return [...set];
}

/** 某动作需要哪些角色（用于诊断里的拒绝原因）。 */
function neededRoles(action) {
  return Object.entries(ROLE_ACTIONS)
    .filter(([, actions]) => actions.includes(action))
    .map(([role]) => roleLabel(role));
}

function actionLabels(member) {
  const actions = effectiveActions(member);
  if (!actions.length) return '';
  return actions.map((action) => `${actionLabel(action)}（${action}）`).join('、');
}

function blockedActions(member) {
  const allowed = new Set(effectiveActions(member));
  return DIAGNOSED_ACTIONS.filter((action) => !allowed.has(action)).map((action) => {
    const needed = neededRoles(action);
    let reason = needed.length ? `需要 ${needed.join(' / ')} 角色` : '当前角色不覆盖该动作';
    if (member.type === 'agent') reason = `Agent 只能执行委派授予的动作；${reason}`;
    return { action, label: actionLabel(action), reason };
  });
}

const sortedMembers = computed(() => [...members.value].sort((a, b) => {
  const ownerRank = (one) => (one.roles.includes('owner') ? 0 : 1);
  const rank = ownerRank(a) - ownerRank(b);
  if (rank !== 0) return rank;
  return String(a.added_at).localeCompare(String(b.added_at)) || a.actor_id.localeCompare(b.actor_id);
}));

const memberIds = computed(() => new Set(members.value.map((one) => one.actor_id)));

const selfMember = computed(() => members.value.find((one) => one.is_self) || null);

const diagMember = computed(() => members.value.find((one) => one.actor_id === diagActorId.value) || null);

const ownerCount = computed(() => members.value.filter((one) => one.roles.includes('owner')).length);
const reviewerCount = computed(() => members.value.filter((one) => one.roles.includes('reviewer')).length);
const contributorCount = computed(() => members.value.filter((one) => one.roles.includes('contributor')).length);

const roleEnforcement = computed(() => permissions.value?.role_enforcement || '');

/** 最后一位负责人不能被移除（P4-spec AC-T-O3-3 / F18）。 */
function canRemove(member) {
  if (member.roles.includes('owner') && ownerCount.value <= 1) return false;
  return true;
}

/**
 * 搜索匹配姓名 / 拼音账号 / actor_id / 单位。
 * 输入 li 要能匹配 lijiawang、lixiaokun；输入 renwenjia 要能匹配任文嘉。
 */
function actorMatches(actor, keyword) {
  if (!keyword) return true;
  return [actor.display_name, actor.username, actor.actor_id, actor.org]
    .some((value) => String(value || '').toLowerCase().includes(keyword));
}

const actorOptions = computed(() => {
  const keyword = actorSearch.value.trim().toLowerCase();
  // 已经在项目里的人不再出现（之前是置灰 + 「已在项目中」标签）。
  return actors.value.filter(
    (one) => !memberIds.value.has(one.actor_id) && actorMatches(one, keyword),
  );
});

/** 改角色时固定显示这个人，不给改主体。 */
const editingActorName = computed(() => {
  const member = members.value.find((one) => one.actor_id === editingActorId.value);
  return member ? nameWithType(member.display_name, member.type) : editingActorId.value;
});

async function loadMembers() {
  loading.value = true;
  error.value = '';
  errorCode.value = '';
  notFound.value = false;
  try {
const data = await api.listProjectMembers(projectId.value);
    members.value = (data?.members || []).map(normalizeMember);
    total.value = Number(data?.total ?? members.value.length);
    canManage.value = Boolean(data?.can_manage);
    if (Array.isArray(data?.role_templates) && data.role_templates.length) {
      roleTemplates.value = data.role_templates;
    }
    permissions.value = data?.permissions || null;
    if (diagActorId.value && !members.value.some((one) => one.actor_id === diagActorId.value)) {
      diagActorId.value = '';
    }
  } catch (err) {
    errorCode.value = err?.code || '';
    if (err?.status === 404 || err?.code === 'PROJECT_NOT_FOUND') {
      notFound.value = true;
      members.value = [];
      total.value = 0;
    } else {
      error.value = errorMessage(err, '加载成员失败');
    }
  } finally {
    loading.value = false;
  }
}

async function loadProjectName() {
  try {
    const project = await api.getProject(projectId.value);
    projectName.value = project?.name || '';
  } catch {
    projectName.value = '';
  }
}

async function loadActors() {
  actorsLoading.value = true;
  try {
    actors.value = (await api.listActors({ status: 'active' })) || [];
  } catch (err) {
    actors.value = [];
    ElMessage.error(errorMessage(err, '加载主体失败'));
  } finally {
    actorsLoading.value = false;
  }
}

async function loadAll() {
  await Promise.all([loadMembers(), loadProjectName(), loadActors()]);
}

function openAdd() {
  editingActorId.value = '';
  Object.assign(form, { actor_ids: [], roles: [], reason: '' });
  actorSearch.value = '';
  dialogVisible.value = true;
}

function openAddWithTemplate(template) {
  openAdd();
  form.roles = [...(template.roles || [])];
}

function openEdit(member) {
  editingActorId.value = member.actor_id;
  Object.assign(form, {
    actor_ids: [member.actor_id],
    roles: [...member.roles],
    reason: '',
  });
  dialogVisible.value = true;
}

async function submit() {
  const ids = editingActorId.value ? [editingActorId.value] : [...form.actor_ids];
  if (!ids.length) {
    ElMessage.warning('请选择要添加的主体');
    return;
  }
  if (!form.roles.length) {
    ElMessage.warning('至少选择一项角色');
    return;
  }
  saving.value = true;
  const done = [];
  const failed = [];
  try {
    for (const actorId of ids) {
      const name = actorLabel(actors.value.find((one) => one.actor_id === actorId)) || actorId;
      try {
        const payload = { actor_id: actorId, roles: [...form.roles] };
        if (form.reason.trim()) payload.reason = form.reason.trim();
        const result = await api.addMember(projectId.value, payload);
        if (result?.unchanged) failed.push(`${name}：角色未变化`);
        else done.push(name);
      } catch (err) {
        failed.push(`${name}：${errorMessage(err, '添加失败')}`);
      }
    }
    if (done.length) {
      ElMessage.success(editingActorId.value
        ? `已更新 ${done.join('、')} 的角色`
        : `已添加 ${done.length} 位成员：${done.join('、')}`);
    }
    if (failed.length) ElMessage.warning(`未处理 ${failed.length} 个：${failed.join('；')}`);
    // 一个都没加成功时保留对话框与已选项，方便改了原因/角色再点一次。
    if (done.length) {
      dialogVisible.value = false;
      await loadMembers();
    }
  } catch (err) {
    ElMessage.error(errorMessage(err, '保存成员失败'));
  } finally {
    saving.value = false;
  }
}

async function removeMember(member) {
  if (!canRemove(member)) {
    ElMessage.warning('最后一位负责人不能被移除：请先为其他成员分配负责人角色');
    return;
  }
  const name = member.display_name || shortId(member.actor_id);
  const roles = member.role_labels.join('、') || '无角色';
  try {
    await ElMessageBox.confirm(
      `将从项目中移除「${name}」（角色：${roles}）。移除后他将失去该项目权限，但不会删除他的账号、任务和评审历史。`,
      '移除成员',
      { type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  removing.value = true;
  try {
    await api.removeMember(projectId.value, member.actor_id);
    ElMessage.success(`已移除 ${name}`);
    await loadMembers();
  } catch (err) {
    if (err?.code === 'MEMBER_NOT_FOUND') {
      ElMessage.info('该成员已不在项目中');
      await loadMembers();
      return;
    }
    if (err?.code === 'LAST_OWNER_REQUIRED') {
      ElMessage.warning('最后一位负责人不能被移除：请先为其他成员分配负责人角色');
      return;
    }
    ElMessage.error(errorMessage(err, '移除成员失败'));
  } finally {
    removing.value = false;
  }
}

function toggleDiag(member) {
  diagActorId.value = diagActorId.value === member.actor_id ? '' : member.actor_id;
}

function goSettings() {
  router.push({ name: 'settings' });
}

function goAgents() {
  router.push({ name: 'agents' });
}

function goProjects() {
  router.push({ name: 'platform-overview' });
}

onMounted(() => {
  loadAll();
  if (typeof window !== 'undefined' && window.matchMedia) {
    mediaQuery = window.matchMedia('(max-width: 1199px)');
    mediaQuery.addEventListener('change', onViewportChange);
  }
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onViewportChange);
});
</script>

<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h2 class="page-title">团队</h2>
        <div class="page-subtitle">
          <span>{{ projectName || projectId }}</span>
          <span class="muted">
            　（{{ shortId(projectId) }}）　成员 {{ total }}　负责人 {{ ownerCount }}　评审者
            {{ reviewerCount }}　执行者 {{ contributorCount }}
          </span>
        </div>
      </div>
      <div class="toolbar" style="margin-bottom: 0">
        <el-button
          v-if="canManage"
          type="primary"
          plain
          :disabled="loading"
          @click="openAdd"
        >
          添加成员
        </el-button>
        <el-button size="small" :loading="loading" @click="loadAll">刷新</el-button>
      </div>
    </div>

    <el-alert
      v-if="notFound"
      type="error"
      show-icon
      :closable="false"
      title="项目不存在或已归档"
      class="card-gap"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="goProjects">返回项目列表</el-button>
      </template>
    </el-alert>

    <el-alert
      v-if="error"
      type="error"
      show-icon
      :closable="false"
      :title="error"
      class="card-gap"
    >
      <template #default>
        <span v-if="errorCode" class="mono muted">{{ errorCode }}</span>
        <el-button size="small" text type="primary" @click="loadMembers">重试</el-button>
      </template>
    </el-alert>

    <el-alert
      v-if="roleEnforcement === 'off'"
      type="warning"
      show-icon
      :closable="false"
      title="角色校验未开启：当前只记录角色，不拦截动作"
      class="card-gap"
    >
      <template #default>
        <el-button size="small" text type="primary" @click="goSettings">去系统设置</el-button>
      </template>
    </el-alert>

    <el-alert
      v-else-if="!notFound && !error && !roleEnforcement"
      type="info"
      show-icon
      :closable="false"
      title="角色校验开关未由后端返回：下方诊断按「角色 → 动作」映射展示，实际拦截以 Center 为准"
      class="card-gap"
    />

    <el-card v-if="selfMember" shadow="never" class="card-gap">
      <div class="perm-head">
        <span class="perm-head__title">我的权限</span>
        <el-tag
          v-for="label in selfMember.role_labels"
          :key="label"
          size="small"
          effect="plain"
        >
          {{ label }}
        </el-tag>
        <el-tag v-if="!selfMember.role_labels.length" size="small" type="info" effect="plain">
          无角色
        </el-tag>
      </div>
      <div class="perm-line">
        <span class="muted">可执行：</span>
        <span>{{ actionLabels(selfMember) || '无' }}</span>
      </div>
      <div class="perm-line">
        <span class="muted">角色校验：</span>
        <span>{{
          roleEnforcement === 'on' ? '已开启' : roleEnforcement === 'off' ? '未开启' : '未返回'
        }}</span>
      </div>
    </el-card>

    <el-alert
      v-if="!notFound && !error && !canManage && !loading"
      type="info"
      show-icon
      :closable="false"
      title="只读视图：只有负责人 / 方向负责人 / 系统管理员可以管理成员"
      class="card-gap"
    />

    <el-card v-if="loading" shadow="never" class="card-gap">
      <el-skeleton :rows="5" animated />
    </el-card>

    <template v-else-if="!notFound">
      <el-table
        v-if="!narrow && members.length"
        :data="sortedMembers"
        :row-class-name="({ row }) => (row.is_self ? 'is-self-row' : '')"
      >
        <el-table-column label="主体" min-width="200">
          <template #default="{ row }">
            <div class="member-name">
              <span>{{ nameWithType(row.display_name, row.type) }}</span>
              <el-tag v-if="row.is_self" size="small" type="primary" effect="plain">我</el-tag>
              <el-tag v-if="row.is_admin" size="small" type="warning" effect="plain">系统管理员</el-tag>
            </div>
            <IdText :id="row.actor_id" muted />
          </template>
        </el-table-column>
        <el-table-column label="角色" min-width="220">
          <template #default="{ row }">
            <el-tag
              v-for="label in row.role_labels"
              :key="label"
              size="small"
              class="role-tag"
            >
              {{ label }}
            </el-tag>
            <span v-if="!row.role_labels.length" class="muted">无角色</span>
            <el-tag v-if="row.status === 'disabled'" size="small" type="info" effect="plain">
              已停用
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="加入时间" width="160">
          <template #default="{ row }">{{ formatTime(row.added_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="230">
          <template #default="{ row }">
            <el-button v-if="canManage" size="small" text type="primary" @click="openEdit(row)">
              改角色
            </el-button>
            <el-button size="small" text @click="toggleDiag(row)">
              {{ diagActorId === row.actor_id ? '收起诊断' : '诊断' }}
            </el-button>
            <el-button
              v-if="canManage"
              size="small"
              text
              type="danger"
              :disabled="!canRemove(row)"
              :loading="removing"
              @click="removeMember(row)"
            >
              移除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div v-else-if="narrow" class="member-cards">
        <div
          v-for="member in sortedMembers"
          :key="member.actor_id"
          class="member-card"
          :class="{ 'member-card--self': member.is_self }"
        >
          <div class="member-card__head">
            <div>
              <div class="member-name">
                <span>{{ nameWithType(member.display_name, member.type) }}</span>
                <el-tag v-if="member.is_self" size="small" type="primary" effect="plain">我</el-tag>
              </div>
              <IdText :id="member.actor_id" muted />
            </div>
          </div>
          <div class="member-card__roles">
            <el-tag v-for="label in member.role_labels" :key="label" size="small" class="role-tag">
              {{ label }}
            </el-tag>
            <span v-if="!member.role_labels.length" class="muted">无角色</span>
            <el-tag v-if="member.status === 'disabled'" size="small" type="info" effect="plain">
              已停用
            </el-tag>
          </div>
          <div class="muted">加入时间：{{ formatTime(member.added_at) }}</div>
          <div class="member-card__actions">
            <el-button v-if="canManage" size="small" text type="primary" @click="openEdit(member)">
              改角色
            </el-button>
            <el-button size="small" text @click="toggleDiag(member)">
              {{ diagActorId === member.actor_id ? '收起诊断' : '诊断' }}
            </el-button>
            <el-button
              v-if="canManage"
              size="small"
              text
              type="danger"
              :disabled="!canRemove(member)"
              :loading="removing"
              @click="removeMember(member)"
            >
              移除
            </el-button>
          </div>
        </div>
      </div>

      <EmptyState
        v-if="!members.length"
        :description="canManage ? '还没有成员' : '项目还没有成员，请联系系统管理员'"
        :height="'180px'"
      >
        <el-button v-if="canManage" type="primary" plain @click="openAdd">添加第一位成员</el-button>
      </EmptyState>

      <el-card v-if="diagMember" shadow="never" class="card-gap diag-card">
        <template #header>
          <div class="diag-head">
            <span>{{ nameWithType(diagMember.display_name, diagMember.type) }} · 权限诊断</span>
            <el-button size="small" text @click="diagActorId = ''">收起</el-button>
          </div>
        </template>
        <div class="desc-grid">
          <span class="desc-label">有效角色</span>
          <span>
            <el-tag
              v-for="label in diagMember.role_labels"
              :key="label"
              size="small"
              class="role-tag"
            >
              {{ label }}
            </el-tag>
            <span v-if="!diagMember.role_labels.length" class="muted">无角色（只读）</span>
          </span>

          <span class="desc-label">可执行动作</span>
          <span>{{ actionLabels(diagMember) || '无' }}</span>

          <span class="desc-label">被拒绝动作</span>
          <span>
            <div v-for="item in blockedActions(diagMember)" :key="item.action" class="blocked-line">
              <span class="mono">{{ item.action }}</span>
              <span class="muted">{{ item.label }} → {{ item.reason }}</span>
            </div>
            <span v-if="!blockedActions(diagMember).length" class="muted">
              无（当前角色覆盖全部诊断动作）
            </span>
          </span>

          <template v-if="diagMember.type === 'agent'">
            <span class="desc-label">Agent 说明</span>
            <span class="muted">
              Agent 只能执行委派授予的动作；添加成员不等于授权。
              <el-button size="small" text type="primary" @click="goAgents">去 Agent 控制台</el-button>
            </span>
          </template>
        </div>
      </el-card>

      <div class="toolbar template-bar">
        <span class="muted">角色模板：</span>
        <el-button
          v-for="template in roleTemplates"
          :key="template.key"
          size="small"
          plain
          :disabled="!canManage"
          :title="template.note || ''"
          @click="openAddWithTemplate(template)"
        >
          {{ template.label }}（{{ (template.roles || []).map(roleLabel).join(' + ') }}）
        </el-button>
      </div>
      <div class="muted">
        提示：移除最后一位负责人会被拦截；Agent 需要委派才能执行动作；模板只是快捷方式，保存时仍写入显式角色数组。
      </div>
    </template>

    <el-dialog
      v-model="dialogVisible"
      :title="editingActorId ? '改角色' : '添加成员'"
      width="560px"
    >
      <el-form label-width="96px">
        <el-form-item :label="editingActorId ? '成员' : '主体'">
          <span v-if="editingActorId" class="actor-fixed">{{ editingActorName }}</span>
          <!-- 小团队：不用下拉，直接铺开成复选框；已在项目里的人不出现 -->
          <div v-else class="actor-picker" v-loading="actorsLoading">
            <el-input
              v-model="actorSearch"
              size="small"
              clearable
              placeholder="搜索姓名、拼音账号或 actor_id"
            />
            <el-checkbox-group v-model="form.actor_ids" class="actor-picker__list">
              <el-checkbox
                v-for="actor in actorOptions"
                :key="actor.actor_id"
                :value="actor.actor_id"
                class="actor-option"
              >
                <span class="actor-option__name">{{ actorLabel(actor) }}</span>
                <span v-if="actor.username" class="actor-option__account">{{ actor.username }}</span>
                <span class="actor-option__id mono muted">{{ shortId(actor.actor_id) }}</span>
              </el-checkbox>
              <p v-if="!actorOptions.length" class="actor-empty">
                {{ actors.length ? '没有匹配的主体' : '系统里还没有可选主体' }}
              </p>
            </el-checkbox-group>
          </div>
        </el-form-item>

        <el-form-item label="角色">
          <el-checkbox-group v-model="form.roles" class="role-picker">
            <el-checkbox
              v-for="option in ROLE_OPTIONS"
              :key="option.role"
              :value="option.role"
              class="role-option"
            >
              <span class="role-option__label">{{ option.label }}</span>
              <span class="role-option__desc">{{ option.desc }}</span>
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>

        <el-form-item label="原因（可选）">
          <el-input v-model="form.reason" placeholder="例如：新同学加入项目" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          {{ editingActorId ? '保存角色' : '确认添加' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.member-name {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.role-tag {
  margin-right: 4px;
  margin-bottom: 2px;
}

.perm-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.perm-head__title {
  font-size: 13px;
  font-weight: 600;
}

.perm-line {
  font-size: 13px;
  line-height: 1.8;
}

.member-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.member-card {
  background: var(--sap-bg-card);
  border: 1px solid var(--sap-border-soft);
  border-radius: var(--sap-radius);
  padding: 12px 14px;
}

.member-card--self {
  border-color: var(--sap-primary);
}

.member-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.member-card__roles {
  margin: 8px 0 4px;
}

.member-card__actions {
  margin-top: 8px;
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.diag-card {
  margin-top: 4px;
}

.diag-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
}

.blocked-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  line-height: 1.9;
  flex-wrap: wrap;
}

.template-bar {
  margin-top: 12px;
}

.actor-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-height: 40px;
}

.actor-picker__list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  max-height: 260px;
  overflow-y: auto;
  padding: 4px 0;
}

.actor-option {
  height: auto;
  margin-right: 0;
}

.actor-option__account {
  margin-left: 8px;
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

.actor-option__id {
  margin-left: 8px;
}

.actor-fixed {
  font-weight: 600;
  color: var(--sap-text);
}

.actor-empty {
  margin: 0;
  padding: 8px 0;
  font-size: var(--sap-font-sm);
  color: var(--sap-muted);
}

.role-picker {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.role-option {
  height: auto;
  margin-right: 0;
}

.role-option__label {
  margin-right: 6px;
  font-weight: 600;
}

.role-option__desc {
  font-size: var(--sap-font-xs);
  color: var(--sap-muted);
}

:deep(.is-self-row) {
  background: var(--sap-primary-soft);
}
</style>
