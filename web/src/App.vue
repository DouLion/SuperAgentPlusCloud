<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api, errorMessage, getToken, setToken } from './api.js';
import { appState, refreshAiHealth } from './appState.js';
import { clearCurrentActor, setCurrentActor, useActor } from './actor.js';
import { projectNavGroups, globalNavGroups, go, shortId8, normalizeProjectId } from './nav.js';
import { THEMES, currentTheme, toggleTheme } from './theme.js';
import ActorPicker from './components/ActorPicker.vue';
import FeedbackDialog from './components/FeedbackDialog.vue';
import AssistantPet from './components/AssistantPet.vue';

const route = useRoute();
const router = useRouter();

const projects = ref([]);
const selectedProjectId = ref(normalizeProjectId(localStorage.getItem('sap.projectId')));
// 当前是平台侧还是项目侧：只看路径。/sap-cloud/project/* 就是项目侧，
// 即使 project_id 丢了也不切成平台侧目录——项目页可以报错，但不许跳平台。
const inProject = computed(() => route.path === '/project' || route.path.startsWith('/project/'));
// 项目侧目录用的项目 ID：URL 上的优先，其次本地记住的项目。
const navProjectId = computed(() => {
  const wanted = normalizeProjectId(route.query.project_id) || selectedProjectId.value;
  if (!wanted) return '';
  // 项目列表加载完后，不认一个已经不存在的项目（换库 / 项目被删后 localStorage 里的旧 ID）
  if (projects.value.length > 0 && !projects.value.some((one) => one.project_id === wanted)) return '';
  return wanted;
});
// 必须用 computed：appState.ai 会被 refreshAiHealth 整体替换，
// 直接解构会拿到旧对象快照，导致「AI 未配置」永远不更新。
const ai = computed(() => appState.ai);
const aiLoading = ref(false);
const collapsed = ref(false);

// 当前主体统一由 actor.js 读写；顶部选择器与通知共用同一份状态。
const { actorId, loadActors, autoSelectIfSingle } = useActor();
const notifications = ref([]);
const unreadCount = ref(0);
const notifyLoading = ref(false);
let notifyTimer = null;

const pageTitle = computed(() => route.meta.title || 'SuperAgentPlus');
// 独立页：登录 / 初始化，不带侧栏与顶栏，全屏只有内容。
const bareLayout = computed(() => route.name === 'login' || route.name === 'setup');
const logoUrl = `${import.meta.env.BASE_URL}logo.svg`;
const currentProject = computed(
  () => projects.value.find((project) => project.project_id === selectedProjectId.value) || null,
);
const projectKeyword = ref('');
const filteredProjects = computed(() => {
  const keyword = projectKeyword.value.trim().toLowerCase();
  if (!keyword) return projects.value;
  return projects.value.filter((project) => project.name.toLowerCase().includes(keyword));
});
// ai 是 computed，在 JS 里访问必须带 .value（模板里才会自动解包）
const aiText = computed(() => (ai.value.configured ? `AI 已配置：${ai.value.model}` : 'AI 未配置'));

const navGroups = computed(() => {
  const id = selectedProjectId.value;
  if (!id) return [];
  return projectNavGroups(id);
});

const runGroups = computed(() => globalNavGroups());

/** 侧栏只显示当前侧的主域：平台侧 4 个 / 项目侧 8 个，不混在一起 */
const visibleGroups = computed(() => (inProject.value ? navGroups.value : runGroups.value));

// URL 里的 project_id 同步到当前项目（切换项目只换 query）
watch(
  () => route.query.project_id,
  (id) => {
    const next = normalizeProjectId(id);
    if (!next) return;
    selectedProjectId.value = next;
    try {
      localStorage.setItem('sap.projectId', next);
    } catch {
      // 隐私模式下不可写，忽略
    }
  },
  { immediate: true },
);

// 分组折叠：默认只展开当前页所在的域，其余自动折叠。
// 手动展开只保留在本次会话内，不持久化——下次进来仍然自动折叠。
const groupState = ref({});

/** 分组是否展开：本次会话手动点过优先；否则只有当前页所在的域展开。 */
function isGroupOpen(group) {
  if (!group) return true;
  if (Object.prototype.hasOwnProperty.call(groupState.value, group.title)) {
    return groupState.value[group.title];
  }
  const menu = activeMenu.value;
  return group.items.some((item) => menu === item.name || menu.startsWith(`${item.name}:`));
}

function toggleGroup(group) {
  const next = !isGroupOpen(group);
  groupState.value = { ...groupState.value, [group.title]: next };
}

/**
 * 主域是否处于选中态：点主域自己，或点了它下面任何一个子域。
 * 之前只比对 group.route，导致点「令牌」时「中转站」不高亮。
 */
function isGroupCurrent(group) {
  const menu = activeMenu.value;
  if (group.route && menu === group.route) return true;
  // 项目侧的 menu 是 `${name}:${projectId}`，这里只比路由名。
  const name = menu.split(':')[0];
  return (group.items || []).some((item) => item.name === name);
}

  /** 域标题点击：单页域（有 route）直接跳转，分组域展开/折叠。 */
  function onGroupClick(group) {
    if (group.route) {
      router.push({ name: group.route });
      return;
    }
    // 收起状态点域：先把侧栏展开并打开这个域，否则点了看不到子域
    if (collapsed.value) {
      collapsed.value = false;
      if (!isGroupOpen(group)) toggleGroup(group);
      return;
    }
    toggleGroup(group);
  }

/** 当前项目下哪个分组被点亮。 */
const activeMenu = computed(() => {
  const { path } = route;
  // 用路由名而不是切路径：URL 现在是 /project/<域>/<子域>，切段会取到「域」而不是子域。
  const name = String(route.name || '');
  const PLATFORM_SECTIONS = new Set([
    'platform-overview', 'platform-timeline', 'consensus', 'members', 'llm-models',
    'relay-grants', 'relay-token', 'ip-guard', 'settings',
  ]);
  if (PLATFORM_SECTIONS.has(name)) return name;
  if (name === 'today') return 'today';
  if (name === 'inbox') return 'inbox';
  if (name === 'search') return 'search';
  if (name === 'global-reviews') return 'global-reviews';
  if (name === 'agents') return 'agents';
  if (name === 'feedback') return 'feedback';
  if (name === 'setup') return 'setup';
  if (path === '/project' || path.startsWith('/project/')) {
    // 详情页归属到它的列表子域
    const DETAIL_TO_SECTION = {
      'requirement-detail': 'requirements',
      'task-detail': 'tasks',
      review: 'reviews',
    };
    const section = DETAIL_TO_SECTION[name] || name || 'dashboard';
    // query 丢了就用本地记住的项目，至少让目录高亮与点击都落回同一个项目。
    return `${section}:${navProjectId.value}`;
  }
  return '';
});

/** 项目侧目录项带上项目 ID，点了才不会丢 project_id、也不会把侧栏切成平台侧目录。 */
function menuIndex(item) {
  const id = inProject.value ? navProjectId.value : '';
  return id ? `${item.name}:${id}` : item.name;
}

function onMenuSelect(index) {
  const text = String(index);
  // 全局页的 index 就是路由名（不带 :id）；项目页是 `${name}:${id}`。
  if (!text.includes(':')) {
    router.push({ name: text });
    return;
  }
  const [name, id] = text.split(':');
  if (name && id) go(router, name, { id });
}

/** 退出登录：清 token、当前主体与登录态，回登录页。 */
function logout() {
  setToken('');
  clearCurrentActor();
  try {
    localStorage.removeItem('sap.identity');
    localStorage.removeItem('sap.login.remember');
  } catch {
    // 隐私模式下不可写，忽略
  }
  ElMessage.success('已退出登录');
  router.push({ name: 'login' });
}

function goLogin() {
  router.push({ name: 'login' });
}

async function loadProjects() {
  try {
    projects.value = await api.listProjects();
    // 本地记住的项目可能已经不存在：清掉，别拿一个不存在的 ID 去问助手
    if (selectedProjectId.value
      && !projects.value.some((one) => one.project_id === selectedProjectId.value)) {
      selectedProjectId.value = '';
      try {
        localStorage.removeItem('sap.projectId');
      } catch {
        // 隐私模式下不可写，忽略
      }
    }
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
    // 已登录但本地还没选主体：用 token 解析出的身份自动选中，
    // 否则设置页会一直提示「未选择主体」，owner/direction 判断也全部失效。
    if (!actorId.value && getToken()) {
      api.authMe()
        .then((me) => setCurrentActor(me.actor.actor_id))
        .catch(() => { /* token 失效时交给登录页处理 */ });
    }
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

/** 回平台侧：清掉 URL 上的 project_id */
function goPlatform() {
  router.push({ name: 'platform-overview' });
}

/** 弹窗里选项目：设定当前项目并进入项目侧 */
function pickProject(project) {
  selectedProjectId.value = project.project_id;
  try {
    localStorage.setItem('sap.projectId', project.project_id);
  } catch {
    // 隐私模式下不可写，忽略
  }
  enterProject(project.project_id);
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
/** 主题：两套变量在 styles.css，切换只改 <html data-theme>（theme.js）。 */
const themeLabel = computed(
  () => THEMES.find((one) => one.value === currentTheme.value)?.label || '护眼',
);
/** 助手面板要显示项目名，不能把 prj_xxx 甩到界面上（web/AGENTS.md §10.1） */
const navProjectName = computed(
  () => projects.value.find((project) => project.project_id === navProjectId.value)?.name || '',
);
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
  <!-- 独立页：登录 / 初始化，不带侧栏与顶栏 -->
  <router-view v-if="bareLayout" />

<el-container class="app-shell">
    <el-aside :width="collapsed ? '64px' : '232px'" class="app-aside">
      <div class="brand">
        <img class="brand-logo" :src="logoUrl" alt="SuperAgentPlus" />
        <span v-if="!collapsed" class="brand-text">
          <span class="brand-name">SuperAgentPlus</span>
        </span>
      </div>

      <el-menu
        :default-active="activeMenu"
        :collapse="collapsed"
        :collapse-transition="false"
        class="app-menu"
        @select="onMenuSelect"
      >
        <!-- 侧栏只显示当前侧的主域：平台侧 4 个 / 项目侧 8 个 -->
        <template v-for="group in visibleGroups" :key="group.title">
          <!-- 收起时域标题也要留着（只显图标）：否则侧栏只剩一排没字的空盒子 -->
          <el-tooltip :disabled="!collapsed" :content="group.title" placement="right">
            <div
              class="nav-group"
              :class="{ 'is-current': isGroupCurrent(group), 'is-collapsed': collapsed }"
              @click="onGroupClick(group)"
            >
              <el-icon v-if="group.icon" class="nav-group__icon"><component :is="group.icon" /></el-icon>
              <template v-if="!collapsed">
                <span class="nav-group__title">{{ group.title }}</span>
                <span v-if="group.items.length" class="nav-group__count">{{ group.items.length }}</span>
                <el-icon v-if="group.items.length" class="nav-group__arrow" :class="{ 'is-open': isGroupOpen(group) }">
                  <ArrowDown />
                </el-icon>
              </template>
            </div>
          </el-tooltip>
          <!-- 收起时不渲染子域：el-menu 收起后子域只剩空盒子，还一路把所有域的子域都列出来 -->
          <div v-if="!collapsed && isGroupOpen(group)" class="nav-group__children">
            <el-menu-item
              v-for="item in group.items"
              :key="item.name"
              :index="menuIndex(item)"
            >
              <el-icon v-if="item.icon"><component :is="item.icon" /></el-icon>
              <template #title>{{ item.title }}</template>
            </el-menu-item>
          </div>
        </template>

      </el-menu>

      <div class="aside-foot">
        <el-button text size="small" @click="collapsed = !collapsed">
          <el-icon><component :is="collapsed ? 'Expand' : 'Fold'" /></el-icon>
          <span v-if="!collapsed">收起</span>
        </el-button>
      </div>
    </el-aside>

    <el-container class="app-body">
      <el-header class="app-header" height="56px">
        <div class="header-left">
        <el-breadcrumb separator="/">
          <!-- 平台侧不显示项目名：成员/模型/共识都属于平台，不隶属任何项目 -->
          <el-breadcrumb-item v-if="inProject && currentProject" :to="{ name: 'dashboard', query: { project_id: currentProject.project_id } }">
            {{ currentProject.name }}
          </el-breadcrumb-item>
          <el-breadcrumb-item>{{ pageTitle }}</el-breadcrumb-item>
        </el-breadcrumb>
        </div>

        <div class="header-right">
          <!-- 项目侧才有「平台」按钮，点了回平台总览 -->
          <el-button v-if="inProject" size="small" @click="goPlatform">
            <el-icon><Grid /></el-icon>
            平台
          </el-button>

          <!-- 项目切换：只在项目侧显示（平台侧不需要选项目） -->
          <el-popover v-if="inProject" placement="bottom-start" :width="300" trigger="click">
            <template #reference>
              <el-button size="small">
                <el-icon><FolderOpened /></el-icon>
                {{ currentProject?.name || '选择项目' }}
                <el-icon><ArrowDown /></el-icon>
              </el-button>
            </template>
            <div class="project-picker">
              <el-input v-model="projectKeyword" size="small" placeholder="搜索项目" clearable />
              <div class="project-picker__list">
                <button
                  v-for="project in filteredProjects"
                  :key="project.project_id"
                  type="button"
                  class="project-picker__item"
                  :class="{ 'is-active': project.project_id === selectedProjectId }"
                  @click="pickProject(project)"
                >
                  {{ project.name }}
                </button>
                <p v-if="filteredProjects.length === 0" class="project-picker__empty">没有匹配的项目</p>
              </div>
            </div>
          </el-popover>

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

          <!-- 主题：护眼 / 醒目，两套变量在 styles.css 里 -->
          <el-tooltip :content="`主题：${themeLabel}（点击切换）`" placement="bottom">
            <el-button size="small" text @click="toggleTheme">
              <el-icon><Sunny v-if="currentTheme === 'paper'" /><Moon v-else /></el-icon>
              {{ themeLabel }}
            </el-button>
          </el-tooltip>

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

          <!-- 退出登录放最右边（AI 状态之后） -->
          <el-button v-if="getToken()" size="small" text @click="logout">
            <el-icon><SwitchButton /></el-icon>
            退出登录
          </el-button>
          <el-button v-else size="small" text type="primary" @click="goLogin">
            <el-icon><Key /></el-icon>
            登录
          </el-button>
        </div>
      </el-header>

      <el-main class="app-main">
        <router-view />
      </el-main>
    </el-container>

<!-- P5 §4.1：全局反馈浮标（任何页面可点，z-index 高于内容、低于对话框） -->
<button v-if="!bareLayout" type="button" class="feedback-fab" title="提交反馈" @click="openFeedback">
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

    <!-- 全局 AI 助手：所有页面常驻右下角，点开可对话 / 传会议记录 / 写手册 / 录需求 -->
<AssistantPet
  v-if="!bareLayout"
  :project-id="inProject ? navProjectId : ''"
  :project-name="inProject ? navProjectName : ''"
/>
  </el-container>
</template>

<style scoped>
.app-shell {
  height: 100vh;
  padding: var(--sap-gap);
  gap: var(--sap-gap);
  background: var(--sap-bg-canvas);
}

.app-body {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
  min-width: 0;
}

.app-aside {
  /* el-menu 默认白底会盖掉侧栏的宣纸色，这里交给父容器 */
  --el-menu-bg-color: transparent;
  --el-menu-hover-bg-color: var(--sap-bg-hover);
  background: var(--sap-bg);
  border: none;
  border-radius: var(--sap-radius);
  /* 可以滚，但不显示滚动条 */
  overflow-y: auto;
  scrollbar-width: none;
}

.app-aside::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.app-aside {
  transition: width 0.2s ease;
  display: flex;
  flex-direction: column;
}

/* 分组标题：可点击折叠，像 GitLab 侧栏 */
.nav-group {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 8px 0;
  padding: 7px 8px;
  border-radius: 5px;
  font-size: 12.5px;
  font-weight: 500;
  color: #6b7280;
  cursor: pointer;
  user-select: none;
  transition: background 0.15s ease, color 0.15s ease;
}

.nav-group:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.nav-group__icon {
  flex: 0 0 auto;
  /* 域是更高层级，图标比子域大一号，层级一眼能看出来 */
  font-size: 15px;
}

/* 收起状态：域标题只剩图标，居中显示 */
.nav-group.is-collapsed {
  justify-content: center;
  margin: 6px 0 0;
  padding: 7px 0;
}

.nav-group__title {
  flex: 1;
  letter-spacing: 0.2px;
  /* 主域标题：原本的 1.2 倍 + 加粗，和子域拉开层级 */
  font-size: 15px;
  font-weight: 700;
}

/* 选中的主域：凸起效果（浅色底 + 主色文字 + 左侧竖条） */
.nav-group.is-current {
  color: var(--sap-primary);
  background: var(--sap-primary-soft);
  box-shadow: inset 3px 0 0 var(--sap-primary);
}

.nav-group__count {
  min-width: 16px;
  padding: 0 5px;
  border-radius: 8px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}

.nav-group__arrow {
  font-size: 11px;
  transition: transform 0.2s ease;
  transform: rotate(-90deg);
}

.nav-group__arrow.is-open {
  transform: rotate(0deg);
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
  font-size: 22px;
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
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

/* 子域：比主域矮、缩进一档、间距收紧，展开时整块有底色 */
.app-menu :deep(.el-menu-item) {
  height: 32px;
  line-height: 32px;
  min-height: 32px;
  margin: 0;
  padding-left: 40px !important;
  /* 子域比主域（15px）小一号 */
  font-size: 13px;
  border-radius: var(--sap-radius);
}

.app-menu :deep(.el-menu-item.is-active) {
  background: var(--sap-primary-soft);
  color: var(--sap-primary);
  font-weight: 600;
}

/* 展开的子域块整体给一层底色，和主域拉开 */
.nav-group__children {
  background: var(--sap-bg-hover);
  border-radius: var(--sap-radius);
  padding: 2px 0;
  /* 收窄到与主域选中态同宽，不超出它 */
  /* 比主域再收窄 4px，色块边界更内收 */
  margin: 0 12px var(--sap-gap);
}

/* 子域图标比域小一号，避免层级倒置 */
.app-menu :deep(.el-menu-item) .el-icon {
  font-size: 13px;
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
  background: var(--sap-bg);
  border-bottom: none;
  border-radius: var(--sap-radius);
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

.project-picker {
  display: flex;
  flex-direction: column;
  gap: var(--sap-gap);
}

.project-picker__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 280px;
  overflow-y: auto;
}

.project-picker__item {
  padding: 6px 8px;
  font-size: var(--sap-font-sm);
  color: var(--sap-text);
  text-align: left;
  background: none;
  border: none;
  border-radius: var(--sap-radius-sm);
  cursor: pointer;
}

.project-picker__item:hover {
  background: var(--sap-bg-hover);
}

.project-picker__item.is-active {
  font-weight: 600;
  color: var(--sap-primary);
  background: var(--sap-primary-soft);
}

.project-picker__empty {
  margin: 0;
  padding: 6px 8px;
  font-size: var(--sap-font-sm);
  color: var(--sap-muted);
}

.app-main {
  padding: 0;
  overflow-y: auto;
  background: var(--sap-bg-main);
  border-radius: var(--sap-radius);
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
  background: var(--sap-primary, var(--el-color-primary));
  color: var(--sap-bg-card);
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
