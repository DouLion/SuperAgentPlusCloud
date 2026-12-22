<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage } from './api.js';
import { appState, refreshAiHealth } from './appState.js';
import { useActor } from './actor.js';
import { projectNavGroups, globalNavGroups, go, shortId8 } from './nav.js';
import ActorPicker from './components/ActorPicker.vue';
import FeedbackDialog from './components/FeedbackDialog.vue';

const route = useRoute();
const router = useRouter();

const projects = ref([]);
function normalizeProjectId(value) {
  const text = String(value || '').trim();
  return text === 'all' ? '' : text;
}
const selectedProjectId = ref(normalizeProjectId(localStorage.getItem('sap.projectId')));
const ai = appState.ai;
const aiLoading = ref(false);
const collapsed = ref(false);

// 当前主体统一由 actor.js 读写；顶部选择器与通知共用同一份状态。
const { actorId, loadActors, autoSelectIfSingle } = useActor();
const notifications = ref([]);
const unreadCount = ref(0);
const notifyLoading = ref(false);
let notifyTimer = null;

const pageTitle = computed(() => route.meta.title || 'SuperAgentPlus');
const logoUrl = `${import.meta.env.BASE_URL}logo.svg`;
const currentProject = computed(
  () => projects.value.find((project) => project.project_id === selectedProjectId.value) || null,
);
const aiText = computed(() => (ai.configured ? `AI 已配置：${ai.model}` : 'AI 未配置'));

const navGroups = computed(() => {
  const id = selectedProjectId.value;
  if (!id) return [];
  return projectNavGroups(id);
});

const runGroups = computed(() => globalNavGroups());

/** 当前项目下哪个分组被点亮。 */
const activeMenu = computed(() => {
  const { path } = route;
  if (path === '/projects') return 'projects';
  if (path === '/today') return 'today';
  if (path === '/inbox') return 'inbox';
  if (path === '/search') return 'search';
  if (path === '/reviews') return 'global-reviews';
  if (path === '/agents') return 'agents';
  if (path === '/feedback') return 'feedback';
  if (path === '/settings') return 'settings';
  if (path === '/setup') return 'setup';
  if (path.includes('/review/')) return `tasks:${route.params.id}`;
  if (path.includes('/memory')) return `memory:${route.params.id}`;
  if (path.startsWith('/project/')) {
    // /project/:id/<section>；overview 对应命名路由 dashboard。
    const section = path.split('/')[3] || 'overview';
    const name = section === 'overview' ? 'dashboard' : section;
    return `${name}:${route.params.id}`;
  }
  return '';
});

function onMenuSelect(index) {
  if (index === 'projects' || index === 'settings' || index === 'agents'
    || index === 'today' || index === 'inbox' || index === 'search' || index === 'global-reviews'
    || index === 'feedback') {
    router.push({ name: index });
    return;
  }
  const [name, id] = String(index).split(':');
  if (name && id) go(router, name, { id });
}

async function loadProjects() {
  try {
    projects.value = await api.listProjects();
  } catch (err) {
    ElMessage.error(errorMessage(err, '加载项目失败'));
  }
}

async function reloadAiHealth() {
  aiLoading.value = true;
  try {
    await refreshAiHealth();
  } finally {
    aiLoading.value = false;
  }
}

async function loadSetupStatus() {
  try {
    const status = await api.setupStatus();
    if (!status.initialized && route.name !== 'setup') {
      router.replace({ name: 'setup' });
    }
  } catch {
    // 状态接口不可用时不打断面板。
  }
}

onMounted(() => {
  loadProjects();
  reloadAiHealth();
  loadSetupStatus();
  // 主体列表就绪后再拉通知；没有主体时 loadNotifications 自行跳过。
  loadActors().then(() => {
    autoSelectIfSingle();
    loadNotifications();
  });
  notifyTimer = setInterval(loadNotifications, 60000);
});

onBeforeUnmount(() => {
  if (notifyTimer) clearInterval(notifyTimer);
});

router.afterEach(() => {
  reloadAiHealth();
  loadNotifications();
});

watch(
  () => route.params.id,
  (id) => {
    if (!id) return;
    selectedProjectId.value = normalizeProjectId(id);
    localStorage.setItem('sap.projectId', selectedProjectId.value);
  },
  { immediate: true },
);

// 切换主体后立刻按新主体重载通知，避免顶部显示旧主体的未读数。
watch(actorId, () => {
  loadNotifications();
});

function onProjectChange(id) {
  selectedProjectId.value = normalizeProjectId(id);
  if (id) localStorage.setItem('sap.projectId', id);
  else localStorage.removeItem('sap.projectId');
}

function enterProject(id) {
  go(router, 'dashboard', { id });
}

/** 加载未读通知；没有选择主体时静默跳过，不打断面板。 */
async function loadNotifications() {
  if (!actorId.value) {
    notifications.value = [];
    unreadCount.value = 0;
    return;
  }
  notifyLoading.value = true;
  try {
    const [count, list] = await Promise.all([
      api.unreadNotificationCount({ actor_id: actorId.value }),
      api.listNotifications({ actor_id: actorId.value, unread: '1', limit: 8 }),
    ]);
    unreadCount.value = count.unread ?? 0;
    notifications.value = list.items ?? [];
  } catch {
    // 通知失败不影响主流程
  } finally {
    notifyLoading.value = false;
  }
}

/** 标记单条已读；能定位对象时跳过去。 */
async function openNotification(item) {
  try {
    await api.readNotification(item.notification_id, { actor_id: actorId.value });
  } catch {
    // 已读失败也允许继续跳转
  }
  await loadNotifications();

  const projectId = item.project_id || selectedProjectId.value;
  if (item.ref_type === 'requirement' && projectId) {
    go(router, 'requirement-detail', { id: projectId, requirementId: item.ref_id });
  } else if (item.ref_type === 'task' && projectId) {
    go(router, 'task-detail', { id: projectId, taskId: item.ref_id });
  } else if (item.ref_type === 'impact_item' && projectId) {
    go(router, 'changes', { id: projectId });
  }
}

async function markAllNotificationsRead() {
  if (!actorId.value) return;
  try {
    await api.readAllNotifications({ actor_id: actorId.value });
    await loadNotifications();
  } catch (err) {
    ElMessage.error(errorMessage(err, '标记已读失败'));
  }
}

// ── P5 §4.1 全局反馈入口 ──────────────────────────────────────────────────
// 浮标常驻右下角，任何页面可点；对话框自动带入项目 / 主体 / 页面 URL / 浏览器 / 版本。
// 提交动作由 FeedbackDialog.vue 负责（api.createFeedback），这里只做上下文注入与成功提示。
const feedbackOpen = ref(false);

/** 敏感 query 参数不进 page_url（P5-spec AC-F-U2-3）。 */
const SENSITIVE_QUERY_KEYS = [
  'token',
  'access_token',
  'api_key',
  'apikey',
  'password',
  'passwd',
  'secret',
  'authorization',
];

/** 页面 URL：route.fullPath 去掉 hash，去掉敏感 query，截断 500 字符。 */
function buildPageUrl() {
  const full = String(route.fullPath || (typeof window === 'undefined' ? '' : window.location.href) || '');
  const withoutHash = full.split('#')[0];
  const separator = withoutHash.indexOf('?');
  const path = separator >= 0 ? withoutHash.slice(0, separator) : withoutHash;
  const query = separator >= 0 ? withoutHash.slice(separator + 1) : '';
  const kept = query
    ? query
      .split('&')
      .filter((pair) => {
        const key = String(pair).split('=')[0].toLowerCase();
        return key && !SENSITIVE_QUERY_KEYS.includes(key);
      })
      .join('&')
    : '';
  return (kept ? `${path}?${kept}` : path).slice(0, 500);
}

/** 精简 UA 为 `Chrome 131 / Windows 11`；只保留浏览器与系统，不带设备细节。 */
function buildBrowserLabel() {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  if (!ua) return 'unknown';
  const pick = (regex, label) => {
    const hit = ua.match(regex);
    return hit ? `${label} ${String(hit[1]).split('.')[0]}` : '';
  };
  const browser =
    pick(/Edg\/([\d.]+)/, 'Edge')
    || pick(/OPR\/([\d.]+)/, 'Opera')
    || pick(/Chrome\/([\d.]+)/, 'Chrome')
    || pick(/Firefox\/([\d.]+)/, 'Firefox')
    || pick(/Version\/([\d.]+).*Safari/, 'Safari')
    || '其他浏览器';
  const os =
    (/Windows NT 10\.0/.test(ua) ? 'Windows 10/11' : '')
    || (/Windows NT 6\.3/.test(ua) ? 'Windows 8.1' : '')
    || (/Windows NT 6\.1/.test(ua) ? 'Windows 7' : '')
    || (ua.includes('Android') ? 'Android' : '')
    || (ua.includes('iPhone') || ua.includes('iPad') ? 'iOS' : '')
    || (ua.includes('Mac OS X') ? 'macOS' : '')
    || (ua.includes('Linux') ? 'Linux' : '');
  return os ? `${browser} / ${os}` : browser;
}

const appVersion = computed(
  () => import.meta.env.VITE_APP_VERSION
    || (typeof window !== 'undefined' && window.__SAP_VERSION__)
    || 'unknown',
);
const feedbackProjectId = computed(() => selectedProjectId.value || '');
const feedbackActorId = computed(() => actorId.value || '');
const feedbackPageUrl = computed(() => buildPageUrl());
const feedbackBrowser = computed(() => buildBrowserLabel());

function openFeedback() {
  feedbackOpen.value = true;
}

/** 提交成功：对话框自行关闭，这里只提示短 ID。 */
function onFeedbackSuccess(payload) {
  const id = payload && payload.feedback_id ? shortId8(payload.feedback_id) : '';
  ElMessage.success(id ? `反馈已提交 ${id}` : '反馈已提交');
}
</script>

<template>
  <el-container class="app-shell">
    <el-aside :width="collapsed ? '64px' : '232px'" class="app-aside">
      <div class="brand">
        <img class="brand-logo" :src="logoUrl" alt="SuperAgentPlus" />
        <span v-if="!collapsed" class="brand-text">
          <span class="brand-name">SuperAgentPlus</span>
          <span class="brand-sub">项目工作台</span>
        </span>
      </div>

      <el-menu
        :default-active="activeMenu"
        :collapse="collapsed"
        :collapse-transition="false"
        class="app-menu"
        @select="onMenuSelect"
      >
        <el-menu-item index="projects">
          <el-icon><FolderOpened /></el-icon>
          <template #title>项目列表</template>
        </el-menu-item>

        <template v-for="group in navGroups" :key="group.title">
          <el-menu-item-group :title="collapsed ? '' : group.title">
            <el-menu-item
              v-for="item in group.items"
              :key="item.name"
              :index="`${item.name}:${item.id}`"
            >
              <el-icon><component :is="item.icon" /></el-icon>
              <template #title>{{ item.title }}</template>
            </el-menu-item>
          </el-menu-item-group>
        </template>

        <template v-for="group in runGroups" :key="group.title">
          <el-menu-item-group :title="collapsed ? '' : group.title">
            <el-menu-item
              v-for="item in group.items"
              :key="item.name"
              :index="item.name"
            >
              <el-icon><component :is="item.icon" /></el-icon>
              <template #title>{{ item.title }}</template>
            </el-menu-item>
          </el-menu-item-group>
        </template>

        <el-menu-item index="settings">
          <el-icon><Setting /></el-icon>
          <template #title>设置</template>
        </el-menu-item>
      </el-menu>

      <div class="aside-foot">
        <el-button text size="small" @click="collapsed = !collapsed">
          <el-icon><component :is="collapsed ? 'Expand' : 'Fold'" /></el-icon>
          <span v-if="!collapsed">收起</span>
        </el-button>
      </div>
    </el-aside>

    <el-container>
      <el-header class="app-header" height="56px">
        <div class="header-left">
          <el-breadcrumb separator="/">
            <el-breadcrumb-item v-if="currentProject" :to="{ name: 'projects' }">
              {{ currentProject.name }}
            </el-breadcrumb-item>
            <el-breadcrumb-item>{{ pageTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>

        <div class="header-right">
          <el-select
            v-model="selectedProjectId"
            filterable
            clearable
            placeholder="选择项目"
            size="small"
            style="width: 240px"
            @change="onProjectChange"
          >
            <el-option
              v-for="project in projects"
              :key="project.project_id"
              :label="`${project.name}（${project.project_id}）`"
              :value="project.project_id"
            />
          </el-select>

          <el-button size="small" @click="enterProject(selectedProjectId)">进入项目</el-button>

          <ActorPicker />

          <el-popover placement="bottom-end" :width="360" trigger="click">
            <template #reference>
              <span class="notify-bell">
                <el-badge :value="unreadCount" :hidden="unreadCount === 0" :max="99">
                  <el-button size="small" text :loading="notifyLoading">
                    <el-icon><Bell /></el-icon>
                  </el-button>
                </el-badge>
              </span>
            </template>
            <div class="notify-panel">
              <div class="notify-head">
                <span>未读通知</span>
                <el-button
                  size="small"
                  text
                  :disabled="!actorId || unreadCount === 0"
                  @click="markAllNotificationsRead"
                >
                  全部已读
                </el-button>
              </div>
              <el-empty
                v-if="notifications.length === 0"
                :description="actorId ? '无未读通知' : '未选择主体（顶部可选择）'"
                :image-size="60"
              />
              <div v-else class="notify-list">
                <div
                  v-for="item in notifications"
                  :key="item.notification_id"
                  class="notify-item"
                  @click="openNotification(item)"
                >
                  <div class="notify-title">{{ item.title }}</div>
                  <div class="notify-meta">{{ item.kind }}　{{ item.created_at }}</div>
                </div>
              </div>
            </div>
          </el-popover>

          <el-tag
            v-loading="aiLoading"
            :type="ai.configured ? 'success' : 'info'"
            effect="light"
            size="small"
          >
            {{ aiText }}
          </el-tag>
          <el-button size="small" text @click="reloadAiHealth">
            <el-icon><Refresh /></el-icon>
          </el-button>
        </div>
      </el-header>

      <el-main class="app-main">
        <router-view />
      </el-main>
    </el-container>

    <!-- P5 §4.1：全局反馈浮标（任何页面可点，z-index 高于内容、低于对话框） -->
    <button type="button" class="feedback-fab" title="提交反馈" @click="openFeedback">
      <el-icon><ChatDotRound /></el-icon>
      <span class="feedback-fab__text">反馈</span>
    </button>

    <FeedbackDialog
      v-model="feedbackOpen"
      :project-id="feedbackProjectId"
      :actor-id="feedbackActorId"
      :page-url="feedbackPageUrl"
      :browser="feedbackBrowser"
      :app-version="appVersion"
      @success="onFeedbackSuccess"
    />
  </el-container>
</template>

<style scoped>
.app-shell {
  height: 100vh;
}

.app-aside {
  background: #fff;
  border-right: 1px solid var(--sap-border);
  overflow-y: auto;
  transition: width 0.2s ease;
  display: flex;
  flex-direction: column;
}

.brand {
  height: 56px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  border-bottom: 1px solid var(--sap-border-soft);
  flex-shrink: 0;
  overflow: hidden;
}

.brand-logo {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
  min-width: 0;
}

.brand-name {
  font-size: 15px;
  font-weight: 700;
}

.brand-sub {
  font-size: 12px;
  color: var(--sap-muted);
}

.app-menu {
  border-right: none;
  flex: 1;
}

.app-menu :deep(.el-menu-item-group__title) {
  font-size: 12px;
  color: var(--sap-muted);
  padding-left: 20px;
}

.aside-foot {
  border-top: 1px solid var(--sap-border-soft);
  padding: 6px 8px;
  flex-shrink: 0;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #fff;
  border-bottom: 1px solid var(--sap-border);
  padding: 0 16px;
  gap: 12px;
  flex-wrap: wrap;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.app-main {
  padding: 0;
  overflow-y: auto;
  background: var(--sap-bg);
}

.notify-bell {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}

.notify-panel {
  max-height: 360px;
  overflow-y: auto;
}

.notify-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--sap-border-soft);
  margin-bottom: 6px;
}

.notify-item {
  padding: 8px 6px;
  border-radius: 6px;
  cursor: pointer;
}

.notify-item:hover {
  background: var(--sap-bg);
}

.notify-title {
  font-size: 13px;
  line-height: 1.5;
}

.notify-meta {
  font-size: 12px;
  color: var(--sap-muted);
  margin-top: 2px;
}

/* P5 §4.1：右下角反馈浮标；z-index 2000 高于内容、低于全局对话框。 */
.feedback-fab {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2000;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 18px;
  border: none;
  border-radius: 999px;
  background: var(--sap-primary, #409eff);
  color: #fff;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
}

.feedback-fab:hover {
  filter: brightness(1.06);
}

/* 窄屏：收成 48px 圆形，避免遮挡移动端操作。 */
@media (max-width: 768px) {
  .feedback-fab {
    right: 16px;
    bottom: 16px;
    width: 48px;
    height: 48px;
    padding: 0;
    justify-content: center;
  }

  .feedback-fab__text {
    display: none;
  }
}
</style>
