import { createRouter, createWebHistory } from 'vue-router';

import ProjectList from './views/ProjectList.vue';
import Dashboard from './views/Dashboard.vue';
import Today from './views/Today.vue';
import Inbox from './views/Inbox.vue';
import Search from './views/Search.vue';
import Trunk from './views/Trunk.vue';
import Requirements from './views/Requirements.vue';
import Materials from './views/Materials.vue';
import RequirementDetail from './views/RequirementDetail.vue';
import Tasks from './views/Tasks.vue';
import TaskDetail from './views/TaskDetail.vue';
import Reviews from './views/Reviews.vue';
import GlobalReviews from './views/GlobalReviews.vue';
import Review from './views/Review.vue';
import Feedback from './views/Feedback.vue';
import Memory from './views/Memory.vue';
import Changes from './views/Changes.vue';
import Timeline from './views/Timeline.vue';
import Setup from './views/Setup.vue';
import Settings from './views/Settings.vue';
import Agents from './views/Agents.vue';
import Team from './views/Team.vue';
import Insights from './views/Insights.vue';
import Workload from './views/Workload.vue';
import WorkloadOverview from './views/WorkloadOverview.vue';
import Lifecycle from './views/Lifecycle.vue';
import Members from './views/Members.vue';
import Login from './views/Login.vue';
import LlmModels from './views/LlmModels.vue';
import Contracts from './views/Contracts.vue';
import Repositories from './views/Repositories.vue';
import Diagrams from './views/Diagrams.vue';
import PlatformOverview from './views/PlatformOverview.vue';
import PlatformTimeline from './views/PlatformTimeline.vue';
import PlatformToken from './views/PlatformToken.vue';
import ModelGrants from './views/ModelGrants.vue';
import IpGuard from './views/IpGuard.vue';
import Consensus from './views/Consensus.vue';
import ProjectMissing from './views/ProjectMissing.vue';
import { isReservedProjectId } from './nav.js';

// URL 契约见 docs/08 §3：页面统一在 /sap-cloud/* 下，项目内部嵌套在 /project/:id/*。
const routes = [
  { path: '/', redirect: '/platform/overview' },
  { path: '/setup', name: 'setup', component: Setup, meta: { title: '初始化设置' } },
  // 平台侧：跨项目的整体视角。URL 形态 /platform/<主域>/<子域>
  // 平台侧主域一律单页，没有子域：/platform/<主域>
  { path: '/platform/overview', name: 'platform-overview', component: PlatformOverview, meta: { title: '项目总览' } },
  { path: '/platform/timeline', name: 'platform-timeline', component: PlatformTimeline, meta: { title: '日程' } },
  { path: '/platform/consensus', name: 'consensus', component: Consensus, meta: { title: '共识' } },
  { path: '/platform/members', name: 'members', component: Members, meta: { title: '成员' } },
  { path: '/platform/llm', name: 'llm-models', component: LlmModels, meta: { title: '模型' } },
  // 中转站：/grants 管「谁能用哪个模型」，/token 管「凭据与调用统计」
  { path: '/platform/llm-router/grants', name: 'relay-grants', component: ModelGrants, meta: { title: '模型授权' } },
  { path: '/platform/llm-router/token', name: 'relay-token', component: PlatformToken, meta: { title: '令牌' } },
  { path: '/platform/ip-guard', name: 'ip-guard', component: IpGuard, meta: { title: '来源管控' } },
  { path: '/platform/setting', name: 'settings', component: Settings, meta: { title: '设置' } },
  // P0 全局页：跨项目聚合，深链直接可用（/today?project_id=prj_x、/search?q=...）。
  { path: '/today', name: 'today', component: Today, meta: { title: '今日待办' } },
  { path: '/inbox', name: 'inbox', component: Inbox, meta: { title: '收件箱' } },
  { path: '/search', name: 'search', component: Search, meta: { title: '全局搜索' } },
  { path: '/agents', name: 'agents', component: Agents, meta: { title: '主体与在线状态' } },
  // 项目列表：项目侧「返回项目列表」等入口的目标。
  // 之前只 import 没注册，{ name: 'projects' } 解析失败，点击直接抛异常。
  { path: '/projects', name: 'projects', component: ProjectList, meta: { title: '项目列表' } },
  // P9 跨项目负载总览：全局页，深链 ?days=14（docs/p9/P9-brief.md §4）。
  { path: '/workload', name: 'workload-overview', component: WorkloadOverview, meta: { title: '跨项目负载' } },
  // P15 立项/发布/运维：项目内生命周期页，不强制闭环（docs/p15/P15-brief.md）。
  {
    path: '/project/:id/lifecycle',
    name: 'lifecycle',
    component: Lifecycle,
    meta: { title: '立项与发布' },
  },
  { path: '/login', name: 'login', component: Login, meta: { title: '登录', public: true } },
  // P3 §5 全局评审列表：跨项目入口，复用 Reviews.vue 的 global 模式；
  // 深链 ?project_id=all&status=&submitter=&sort=&include_history=（docs/p3/P3-brief.md §5）。
  {
    path: '/reviews',
    name: 'global-reviews',
    component: GlobalReviews,
    meta: { title: '评审工作台' },
  },
  // P5 §4.2 反馈与迭代：全局页，跨项目聚合 + 分诊 + 转需求；
  // 深链 ?project_id=&kind=&status=&severity=&q=&days=（docs/p5/P5-brief.md §4）。
  {
    path: '/feedback',
    name: 'feedback',
    component: Feedback,
    meta: { title: '反馈与迭代' },
  },
  // 项目侧：/project/<域>/<子域>?project_id=xxx
  // project_id 一律走 query，切换项目只换参数，URL 可分享、刷新不丢项目。
  { path: '/project', redirect: '/project/overview' },
  { path: '/project/overview', name: 'dashboard', component: Dashboard, meta: { title: '项目驾驶舱' } },
  { path: '/project/requirements', name: 'requirements', component: Requirements, meta: { title: '需求队列' } },
  { path: '/project/requirements/:requirementId', name: 'requirement-detail', component: RequirementDetail, meta: { title: '需求详情与决定' } },
  { path: '/project/tasks', name: 'tasks', component: Tasks, meta: { title: '任务看板' } },
  { path: '/project/tasks/:taskId', name: 'task-detail', component: TaskDetail, meta: { title: '任务详情' } },
  { path: '/project/reviews', name: 'reviews', component: Reviews, meta: { title: '评审工作台' } },
  { path: '/project/review/:submissionId', name: 'review', component: Review, meta: { title: '评审工作台' } },
  { path: '/project/trunk', name: 'trunk', component: Trunk, meta: { title: '主干条目' } },
  { path: '/project/repositories', name: 'repositories', component: Repositories, meta: { title: '代码仓库' } },
  { path: '/project/changes', name: 'changes', component: Changes, meta: { title: '变更与影响' } },
  { path: '/project/contracts', name: 'contracts', component: Contracts, meta: { title: '契约与制品' } },
  { path: '/project/materials', name: 'materials', component: Materials, meta: { title: '材料与提取' } },
  { path: '/project/diagrams', name: 'diagrams', component: Diagrams, meta: { title: '流程图' } },
  { path: '/project/lifecycle', name: 'lifecycle', component: Lifecycle, meta: { title: '立项与发布' } },
  { path: '/project/memory', name: 'memory', component: Memory, meta: { title: '记忆健康' } },
  { path: '/project/insights', name: 'insights', component: Insights, meta: { title: '运营洞察' } },
  { path: '/project/workload', name: 'workload', component: Workload, meta: { title: '工作负载' } },
  { path: '/project/team', name: 'team', component: Team, meta: { title: '团队' } },
  { path: '/project/timeline', name: 'timeline', component: Timeline, meta: { title: '事件时间线' } },
  // 项目侧保留字：'platform' 不是项目 ID。这里给一个明确的 404 页，
  // 既不允许把它当项目渲染，也不拿平台侧页面顶替。
  {
    path: '/project/platform',
    name: 'project-missing',
    component: ProjectMissing,
    meta: { title: '项目不存在' },
  },
  // 旧路径重定向：/project/:id/<section> → /project/<域>?project_id=
  { path: '/project/:id', redirect: (to) => ({ path: '/project/overview', query: { project_id: to.params.id } }) },
  ...[
    ['overview', 'dashboard'], ['requirements', 'requirements'], ['tasks', 'tasks'],
    ['reviews', 'reviews'], ['trunk', 'trunk'], ['repositories', 'repositories'],
    ['changes', 'changes'], ['contracts', 'contracts'], ['materials', 'materials'],
    ['diagrams', 'diagrams'], ['lifecycle', 'lifecycle'], ['memory', 'memory'],
    ['insights', 'insights'], ['workload', 'workload'], ['team', 'team'], ['timeline', 'timeline'],
  ].map(([section]) => ({
    path: `/project/:id/${section}`,
    redirect: (to) => ({ path: `/project/${section}`, query: { project_id: to.params.id } }),
  })),
  // 兜底：未匹配的地址回平台总览（不是旧路径重定向）
  { path: '/:pathMatch(.*)*', redirect: '/platform/overview' },
];

const router = createRouter({
  history: createWebHistory('/sap-cloud/'),
  routes,
});

// 未登录必须走独立登录页；登录后不应再回到登录页。
const PUBLIC_ROUTES = new Set(['login', 'setup']);

router.beforeEach((to) => {
  const token = localStorage.getItem('sap.token');
  if (!token && !PUBLIC_ROUTES.has(to.name)) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  if (token && to.name === 'login') {
    return { name: 'today' };
  }
  // 保留字：任何项目侧入口带 'platform'（路径段或 ?project_id=）都不许当项目渲染。
  if (isReservedProjectId(to.params?.id) || isReservedProjectId(to.query?.project_id)) {
    return { name: 'project-missing' };
  }
  return true;
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title}｜SuperAgentPlus` : 'SuperAgentPlus 面板';
});

export default router;
