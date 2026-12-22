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
import Contracts from './views/Contracts.vue';
import Repositories from './views/Repositories.vue';
import Diagrams from './views/Diagrams.vue';

// URL 契约见 docs/08 §3：页面统一在 /sap-cloud/* 下，项目内部嵌套在 /project/:id/*。
const routes = [
  { path: '/', redirect: '/projects' },
  { path: '/setup', name: 'setup', component: Setup, meta: { title: '初始化设置' } },
  { path: '/settings', name: 'settings', component: Settings, meta: { title: '系统设置' } },
  { path: '/projects', name: 'projects', component: ProjectList, meta: { title: '项目列表' } },
  // P0 全局页：跨项目聚合，深链直接可用（/today?project_id=prj_x、/search?q=...）。
  { path: '/today', name: 'today', component: Today, meta: { title: '今日待办' } },
  { path: '/inbox', name: 'inbox', component: Inbox, meta: { title: '收件箱' } },
  { path: '/search', name: 'search', component: Search, meta: { title: '全局搜索' } },
  { path: '/agents', name: 'agents', component: Agents, meta: { title: '主体与在线状态' } },
  // P9 跨项目负载总览：全局页，深链 ?days=14（docs/p9/P9-brief.md §4）。
  { path: '/workload', name: 'workload-overview', component: WorkloadOverview, meta: { title: '跨项目负载' } },
  // P15 立项/发布/运维：项目内生命周期页，不强制闭环（docs/p15/P15-brief.md）。
  {
    path: '/project/:id/lifecycle',
    name: 'lifecycle',
    component: Lifecycle,
    meta: { title: '立项与发布' },
  },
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
  {
    path: '/project/:id',
    redirect: (to) => `/project/${to.params.id}/overview`,
  },
  {
    path: '/project/:id/overview',
    name: 'dashboard',
    component: Dashboard,
    meta: { title: '项目驾驶舱' },
  },
  {
    path: '/project/:id/trunk',
    name: 'trunk',
    component: Trunk,
    meta: { title: '主干条目' },
  },
  {
    path: '/project/:id/contracts',
    name: 'contracts',
    component: Contracts,
    meta: { title: '契约与制品' },
  },
  {
    path: '/project/:id/requirements',
    name: 'requirements',
    component: Requirements,
    meta: { title: '需求队列' },
  },
  {
    path: '/project/:id/materials',
    name: 'materials',
    component: Materials,
    meta: { title: '材料与提取' },
  },
  {
    path: '/project/:id/repositories',
    name: 'repositories',
    component: Repositories,
    meta: { title: '代码仓库' },
  },
  {
    path: '/project/:id/diagrams',
    name: 'diagrams',
    component: Diagrams,
    meta: { title: '流程图' },
  },
  {
    path: '/project/:id/requirements/:requirementId',
    name: 'requirement-detail',
    component: RequirementDetail,
    meta: { title: '需求详情与决定' },
  },
  {
    path: '/project/:id/tasks',
    name: 'tasks',
    component: Tasks,
    meta: { title: '任务看板' },
  },
  {
    path: '/project/:id/tasks/:taskId',
    name: 'task-detail',
    component: TaskDetail,
    meta: { title: '任务详情' },
  },
  // P2 §7 Review List：项目内评审列表，筛选走深链 ?status=&submitter=（docs/p2/P2-brief.md §7）。
  {
    path: '/project/:id/reviews',
    name: 'reviews',
    component: Reviews,
    meta: { title: '评审工作台' },
  },
  // P1 Review Workspace：三栏评审工作台，深链可刷新（docs/p1/P1-brief.md §6）。
  {
    path: '/project/:id/review/:submissionId',
    name: 'review',
    component: Review,
    meta: { title: '评审工作台' },
  },
  // P1 Memory Panel：registry 驱动的记忆分层 + 项目记忆健康（docs/p1/P1-brief.md §6）。
  {
    path: '/project/:id/memory',
    name: 'memory',
    component: Memory,
    meta: { title: '记忆健康' },
  },
  {
    path: '/project/:id/changes',
    name: 'changes',
    component: Changes,
    meta: { title: '变更与影响' },
  },
  {
    path: '/project/:id/timeline',
    name: 'timeline',
    component: Timeline,
    meta: { title: '事件时间线' },
  },
  // P4 §7 项目团队页：成员列表 / 添加移除成员 / 角色模板 / 权限诊断（docs/p4/P4-brief.md §7）。
  {
    path: '/project/:id/team',
    name: 'team',
    component: Team,
    meta: { title: '团队' },
  },
  // P4 §7 运营洞察：4 组指标（评审 / 任务 / Agent / 记忆），深链 ?project_id=（docs/p4/P4-brief.md §7）。
  // 路由名 insights 由本文件注册，Insights.vue 只负责页面（见其 INSIGHTS_ROUTE_NAMES）。
  {
    path: '/project/:id/insights',
    name: 'insights',
    component: Insights,
    meta: { title: '运营洞察' },
  },
  // P7 工作负载：谁在处理、谁空闲、哪些指派超时（docs/p7/P7-brief.md）。
  {
    path: '/project/:id/workload',
    name: 'workload',
    component: Workload,
    meta: { title: '工作负载' },
  },
  { path: '/:pathMatch(.*)*', redirect: '/projects' },
];

const router = createRouter({
  history: createWebHistory('/sap-cloud/'),
  routes,
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title}｜SuperAgentPlus` : 'SuperAgentPlus 面板';
});

export default router;
