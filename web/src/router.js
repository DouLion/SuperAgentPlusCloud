import { createRouter, createWebHistory } from 'vue-router';

// 页面文件位置与 URL 一一对应：web/src/views/<侧>/<域>/<子域>.vue
//   项目侧 /project/<域>/<子域>?project_id=xxx
//   平台侧 /platform/<域>[/<子域>]
//   全局页 /<页>、系统页 /<页>
import Dashboard from './views/project/overview/dashboard.vue';
import Timeline from './views/project/overview/timeline.vue';
import Insights from './views/project/overview/insights.vue';
import Requirements from './views/project/requirements/queue.vue';
import RequirementDetail from './views/project/requirements/detail.vue';
import Tasks from './views/project/execution/tasks.vue';
import TaskDetail from './views/project/execution/task-detail.vue';
import Reviews from './views/project/execution/reviews.vue';
import Review from './views/project/execution/review.vue';
import Trunk from './views/project/goals-consensus/trunk.vue';
import Repositories from './views/project/goals-consensus/repositories.vue';
import Changes from './views/project/goals-consensus/changes.vue';
import Contracts from './views/project/design/contracts.vue';
import Materials from './views/project/design/materials.vue';
import DataSources from './views/project/design/data-sources.vue';
import Diagrams from './views/project/design/diagrams.vue';
import MeetingRecord from './views/project/meeting/record.vue';
import MeetingFiles from './views/project/meeting/files.vue';
import Lifecycle from './views/project/delivery/lifecycle.vue';
import MemoryOverview from './views/project/memory/overview.vue';
import PlatformMemoryOverview from './views/platform/memory/overview.vue';
import ProjectMemoryInstruction from './views/project/memory/instruction.vue';
import PlatformMemoryInstruction from './views/platform/memory/instruction.vue';
import ProjectMemoryWorking from './views/project/memory/working.vue';
import PlatformMemoryWorking from './views/platform/memory/working.vue';
import ProjectMemoryCoordination from './views/project/memory/coordination.vue';
import PlatformMemoryCoordination from './views/platform/memory/coordination.vue';
import ProjectMemoryDecision from './views/project/memory/decision.vue';
import PlatformMemoryDecision from './views/platform/memory/decision.vue';
import ProjectMemoryDomain from './views/project/memory/domain.vue';
import PlatformMemoryDomain from './views/platform/memory/domain.vue';
import ProjectMemoryAuthority from './views/project/memory/authority.vue';
import PlatformMemoryAuthority from './views/platform/memory/authority.vue';
import ProjectMemoryExperience from './views/project/memory/experience.vue';
import PlatformMemoryExperience from './views/platform/memory/experience.vue';
import ProjectMemoryShared from './views/project/memory/shared.vue';
import PlatformMemoryShared from './views/platform/memory/shared.vue';
import ProjectMemoryEvidence from './views/project/memory/evidence.vue';
import PlatformMemoryEvidence from './views/platform/memory/evidence.vue';
import Workload from './views/project/delivery/workload.vue';
import Team from './views/project/members/team.vue';
import ProjectAutomation from './views/project/automation/tasks.vue';

import PlatformOverview from './views/platform/overview/Index.vue';
import PlatformTimeline from './views/platform/timeline/Index.vue';
import Consensus from './views/platform/consensus/Index.vue';
import Members from './views/platform/members/Index.vue';
import LlmModels from './views/platform/llm/Index.vue';
import ModelGrants from './views/platform/relay/grants.vue';
import PlatformToken from './views/platform/relay/token.vue';
import IpGuard from './views/platform/relay/ip-guard.vue';
import Settings from './views/platform/setting/Index.vue';
import AiBehaviors from './views/platform/ai-behaviors/Index.vue';
import Guide from './views/system/guide.vue';
import PlatformAutomation from './views/platform/automation/Index.vue';

import Today from './views/project/overview/today.vue';
import Inbox from './views/project/overview/inbox.vue';
import Search from './views/platform/search/Index.vue';
import Agents from './views/platform/agents/Index.vue';
import WorkloadOverview from './views/platform/overview/workload.vue';
import Feedback from './views/platform/feedback/Index.vue';
import GlobalReviews from './views/platform/reviews/Index.vue';

import Login from './views/system/login.vue';
import Setup from './views/system/setup.vue';
import ProjectMissing from './views/system/project-missing.vue';
import NotFound from './views/system/not-found.vue';

import { isReservedProjectId } from './nav.js';

const routes = [
  { path: '/', redirect: '/platform/overview' },
  { path: '/setup', name: 'setup', component: Setup, meta: { title: '初始化设置' } },

  // ── 平台侧：/platform/<域>[/<子域>] ──────────────────────────────────────
  { path: '/platform/overview', name: 'platform-overview', component: PlatformOverview, meta: { title: '项目总览' } },
  { path: '/platform/timeline', name: 'platform-timeline', component: PlatformTimeline, meta: { title: '日程' } },
  { path: '/platform/consensus', name: 'consensus', component: Consensus, meta: { title: '团队共识' } },
  { path: '/platform/members', name: 'members', component: Members, meta: { title: '成员' } },
  { path: '/platform/llm', name: 'llm-models', component: LlmModels, meta: { title: '模型' } },
  // 中转站：父路径没有 index，直接访问 /platform/relay 会 404。
  // 侧边栏实际指向 /relay/grants，这里补一条 redirect 让深链也能进。
  { path: '/platform/relay', redirect: () => ({ path: '/platform/relay/grants' }) },
  { path: '/platform/relay/grants', name: 'relay-grants', component: ModelGrants, meta: { title: '模型授权' } },
  { path: '/platform/relay/token', name: 'relay-token', component: PlatformToken, meta: { title: '令牌' } },
  { path: '/platform/relay/ip-guard', name: 'ip-guard', component: IpGuard, meta: { title: '来源管控' } },
  { path: '/platform/setting', name: 'settings', component: Settings, meta: { title: '设置' } },
  { path: '/platform/ai-behaviors', name: 'ai-behaviors', component: AiBehaviors, meta: { title: 'AI 行为习惯' } },
  { path: '/platform/automation', name: 'automation-platform', component: PlatformAutomation, meta: { title: '自动化任务' } },
  // 记忆（平台侧）：跨项目总览 + 九层各一个子域
  { path: '/platform/memory/overview', name: 'platform-memory-overview', component: PlatformMemoryOverview, meta: { title: '记忆总览' } },
  { path: '/platform/memory/instruction', name: 'platform-memory-instruction', component: PlatformMemoryInstruction, meta: { title: 'L0 指令入口' } },
  { path: '/platform/memory/working', name: 'platform-memory-working', component: PlatformMemoryWorking, meta: { title: 'L1 会话工作记忆' } },
  { path: '/platform/memory/coordination', name: 'platform-memory-coordination', component: PlatformMemoryCoordination, meta: { title: 'L2 项目协作记忆' } },
  { path: '/platform/memory/decision', name: 'platform-memory-decision', component: PlatformMemoryDecision, meta: { title: 'L3 项目决策记忆' } },
  { path: '/platform/memory/domain', name: 'platform-memory-domain', component: PlatformMemoryDomain, meta: { title: 'L4 领域知识' } },
  { path: '/platform/memory/authority', name: 'platform-memory-authority', component: PlatformMemoryAuthority, meta: { title: 'L5 项目权威记录' } },
  { path: '/platform/memory/experience', name: 'platform-memory-experience', component: PlatformMemoryExperience, meta: { title: 'L6 项目经验' } },
  { path: '/platform/memory/shared', name: 'platform-memory-shared', component: PlatformMemoryShared, meta: { title: 'L7 跨项目共享记忆' } },
  { path: '/platform/memory/evidence', name: 'platform-memory-evidence', component: PlatformMemoryEvidence, meta: { title: 'L8 证据层' } },

  // ── 统一前缀：所有页面只允许 /platform/<域>/<子域> 或 /project/<域>/<子域> ──
  // 以前有一批顶层页（/today、/inbox、/search…），地址不成体系、也无法表达归属。
  // 现在全部归位，旧路径在文件末尾的 redirect 表里保留，深链不会 404：
  //   项目侧（需要 project_id）：today / inbox
  //   平台侧（跨项目）        ：search / agents / workload / reviews / feedback

  // 平台侧：跨项目页
  { path: '/platform/search', name: 'search', component: Search, meta: { title: '全局搜索' } },
  { path: '/platform/agents', name: 'agents', component: Agents, meta: { title: '主体与在线状态' } },
  { path: '/platform/overview/workload', name: 'workload-overview', component: WorkloadOverview, meta: { title: '跨项目负载' } },
  { path: '/platform/reviews', name: 'global-reviews', component: GlobalReviews, meta: { title: '评审工作台' } },
  { path: '/platform/feedback', name: 'feedback', component: Feedback, meta: { title: '反馈与迭代' } },

  // ── 项目侧：/project/<域>/<子域>?project_id=xxx ─────────────────────────
  // project_id 一律走 query：切换项目只换参数，URL 可分享、刷新不丢项目。
  { path: '/project', redirect: '/project/overview/dashboard' },

  // 总览
  { path: '/project/overview/dashboard', name: 'dashboard', component: Dashboard, meta: { title: '项目驾驶舱' } },
  { path: '/project/overview/today', name: 'today', component: Today, meta: { title: '今日待办' } },
  { path: '/project/overview/inbox', name: 'inbox', component: Inbox, meta: { title: '收件箱' } },
  { path: '/project/overview/timeline', name: 'timeline', component: Timeline, meta: { title: '事件时间线' } },
  { path: '/project/overview/insights', name: 'insights', component: Insights, meta: { title: '运营洞察' } },

  // 需求
  { path: '/project/requirements/queue', name: 'requirements', component: Requirements, meta: { title: '需求队列' } },
  {
    path: '/project/requirements/detail/:requirementId',
    name: 'requirement-detail',
    component: RequirementDetail,
    meta: { title: '需求详情与决定' },
  },

  // 执行
  { path: '/project/execution/tasks', name: 'tasks', component: Tasks, meta: { title: '任务看板' } },
  { path: '/project/execution/task-detail/:taskId', name: 'task-detail', component: TaskDetail, meta: { title: '任务详情' } },
  { path: '/project/execution/reviews', name: 'reviews', component: Reviews, meta: { title: '评审工作台' } },
  { path: '/project/execution/review/:submissionId', name: 'review', component: Review, meta: { title: '评审工作台' } },

  // 目标与共识
  { path: '/project/goals-consensus/goals', name: 'goals', component: Trunk, props: { scope: 'goals' }, meta: { title: '目标' } },
  {
    path: '/project/goals-consensus/consensus',
    name: 'project-consensus',
    component: Trunk,
    props: { scope: 'consensus' },
    meta: { title: '共识' },
  },
  // 全量主干视图：旧深链与「全部类型」入口保留
  { path: '/project/goals-consensus/trunk', name: 'trunk', component: Trunk, meta: { title: '主干条目' } },
  { path: '/project/goals-consensus/repositories', name: 'repositories', component: Repositories, meta: { title: '代码仓库' } },
  { path: '/project/goals-consensus/changes', name: 'changes', component: Changes, meta: { title: '变更与影响' } },

  // 方案与设计
  { path: '/project/design/contracts', name: 'contracts', component: Contracts, meta: { title: '契约与制品' } },
  { path: '/project/design/materials', name: 'materials', component: Materials, meta: { title: '材料与提取' } },
  { path: '/project/design/diagrams', name: 'diagrams', component: Diagrams, meta: { title: '流程图' } },
  { path: '/project/design/data-sources', name: 'data-sources', component: DataSources, meta: { title: '数据源' } },

  // 会议
  { path: '/project/meeting/record', name: 'meeting-record', component: MeetingRecord, meta: { title: '音频录制' } },
  { path: '/project/meeting/files', name: 'meeting-files', component: MeetingFiles, meta: { title: '会议文件' } },

  // 成果与发布
  { path: '/project/delivery/lifecycle', name: 'lifecycle', component: Lifecycle, meta: { title: '立项与发布' } },
  // 记忆（项目侧）：总览 + 九层各一个子域
  { path: '/project/memory/overview', name: 'memory', component: MemoryOverview, meta: { title: '记忆总览' } },
  { path: '/project/memory/instruction', name: 'memory-instruction', component: ProjectMemoryInstruction, meta: { title: 'L0 指令入口' } },
  { path: '/project/memory/working', name: 'memory-working', component: ProjectMemoryWorking, meta: { title: 'L1 会话工作记忆' } },
  { path: '/project/memory/coordination', name: 'memory-coordination', component: ProjectMemoryCoordination, meta: { title: 'L2 项目协作记忆' } },
  { path: '/project/memory/decision', name: 'memory-decision', component: ProjectMemoryDecision, meta: { title: 'L3 项目决策记忆' } },
  { path: '/project/memory/domain', name: 'memory-domain', component: ProjectMemoryDomain, meta: { title: 'L4 领域知识' } },
  { path: '/project/memory/authority', name: 'memory-authority', component: ProjectMemoryAuthority, meta: { title: 'L5 项目权威记录' } },
  { path: '/project/memory/experience', name: 'memory-experience', component: ProjectMemoryExperience, meta: { title: 'L6 项目经验' } },
  { path: '/project/memory/shared', name: 'memory-shared', component: ProjectMemoryShared, meta: { title: 'L7 跨项目共享记忆' } },
  { path: '/project/memory/evidence', name: 'memory-evidence', component: ProjectMemoryEvidence, meta: { title: 'L8 证据层' } },
  { path: '/project/delivery/workload', name: 'workload', component: Workload, meta: { title: '工作负载' } },

  // 成员
  { path: '/project/members/team', name: 'team', component: Team, meta: { title: '团队' } },

  // 自动化任务（项目侧）：定时运行 / 临时手动运行
  { path: '/project/automation/tasks', name: 'automation-project', component: ProjectAutomation, meta: { title: '自动化任务' } },

  { path: '/login', name: 'login', component: Login, meta: { title: '登录', public: true } },
  // 接入指引：不需要登录，给 AI 客户端和新人看
  { path: '/guide', name: 'guide', component: Guide, meta: { title: '接入指引', public: true } },

  // 项目侧保留字：'platform' 不是项目 ID。给明确的 404 页。
  {
    path: '/project/platform',
    name: 'project-missing',
    component: ProjectMissing,
    meta: { title: '项目不存在' },
  },

  // ── 旧路径重定向：单段 /project/<子域> → 新的 /project/<域>/<子域> ───────
  ...[
    ['overview', 'overview/dashboard'],
    ['timeline', 'overview/timeline'],
    ['insights', 'overview/insights'],
    ['requirements', 'requirements/queue'],
    ['tasks', 'execution/tasks'],
    ['reviews', 'execution/reviews'],
    ['goals', 'goals-consensus/goals'],
    ['consensus', 'goals-consensus/consensus'],
    ['trunk', 'goals-consensus/trunk'],
    ['repositories', 'goals-consensus/repositories'],
    ['changes', 'goals-consensus/changes'],
    ['contracts', 'design/contracts'],
    ['materials', 'design/materials'],
    ['diagrams', 'design/diagrams'],
    ['lifecycle', 'delivery/lifecycle'],
    ['memory', 'memory/overview'],
    ['workload', 'delivery/workload'],
    ['team', 'members/team'],
  ].map(([from, to]) => ({
    path: `/project/${from}`,
    redirect: (to2) => ({
      path: `/project/${to}`,
      query: to2.query?.project_id ? { project_id: String(to2.query.project_id) } : {},
    }),
  })),

  // 旧路径重定向：/project/:id/<子域> → /project/<域>/<子域>?project_id=
  { path: '/project/:id', redirect: (to) => ({ path: '/project/overview/dashboard', query: { project_id: to.params.id } }) },
  ...[
    ['overview', 'overview/dashboard'], ['requirements', 'requirements/queue'],
    ['tasks', 'execution/tasks'], ['reviews', 'execution/reviews'],
    ['trunk', 'goals-consensus/trunk'], ['repositories', 'goals-consensus/repositories'],
    ['changes', 'goals-consensus/changes'], ['contracts', 'design/contracts'],
    ['materials', 'design/materials'], ['diagrams', 'design/diagrams'],
    ['lifecycle', 'delivery/lifecycle'], ['memory', 'delivery/memory'],
    ['insights', 'overview/insights'], ['workload', 'delivery/workload'],
    ['team', 'members/team'], ['timeline', 'overview/timeline'],
  ].map(([section, to]) => ({
    path: `/project/:id/${section}`,
    redirect: (to2) => ({ path: `/project/${to}`, query: { project_id: to2.params.id } }),
  })),

  // 兜底：未匹配的地址就是 404，不静默跳平台总览
  // 旧顶层页重定向：/today 等不再作为独立地址，统一归到 /platform 或 /project 下。
  ...[
    ['today', 'project/overview/today'],
    ['inbox', 'project/overview/inbox'],
    ['search', 'platform/search'],
    ['agents', 'platform/agents'],
    ['workload', 'platform/overview/workload'],
    ['reviews', 'platform/reviews'],
    ['feedback', 'platform/feedback'],
  ].map(([from, to]) => ({
    path: `/${from}`,
    redirect: (to2) => ({
      path: `/${to}`,
      // 项目侧页面需要保留 project_id，否则跳过去拿不到项目。
      query: to2.query?.project_id ? { project_id: String(to2.query.project_id) } : {},
    }),
  })),

  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFound,
    meta: { title: '页面不存在' },
  },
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
    // 登录后回项目侧今日待办（today 已归到 /project/overview/today）。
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
