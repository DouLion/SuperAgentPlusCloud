// 统一命名路由跳转。项目页一律带 id；详情页额外带 requirementId/taskId。
// 全局页（today/inbox/search）不带 id，直接按名字跳转。
export function go(router, name, params = {}) {
  return router.push({ name, params });
}

/** 面板基址；后端返回的 href 带这个前缀，router 推送时要去掉。 */
const BASE_PREFIX = '/sap-cloud';

/** 把后端返回的 href（/sap-cloud/project/prj_x/tasks）转成 router 可用的 path。 */
export function hrefToPath(href) {
  if (!href) return '';
  const text = String(href);
  if (!text.startsWith(BASE_PREFIX)) return text;
  const rest = text.slice(BASE_PREFIX.length);
  return rest.startsWith('/') ? rest : `/${rest}`;
}

/**
 * 短 ID 展示规则：前缀 + 8 位（P0-brief §4 / P0-spec AC-D6-1）。
 * 完整 ID 只用于 URL、API 参数与复制；页面展示一律走这里。
 */
const SHORT_ID_LENGTH = 8;

export function shortId8(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (!text) return '';
  const separator = text.indexOf('_');
  if (separator > 0 && separator < text.length - 1) {
    const prefix = text.slice(0, separator);
    return `${prefix}_${text.slice(separator + 1, separator + 1 + SHORT_ID_LENGTH)}`;
  }
  return text.slice(0, SHORT_ID_LENGTH);
}

/** kind/type → 命名路由；详情页额外带对象参数。 */
const KIND_ROUTE = {
  requirement: 'requirement-detail',
  task: 'task-detail',
  submission: 'review',
  review: 'review',
  impact: 'changes',
  impact_item: 'changes',
  change: 'changes',
  trunk_change: 'changes',
  trunk: 'trunk',
  trunk_item: 'trunk',
  artifact: 'contracts',
  event: 'timeline',
  project: 'dashboard',
};

const DETAIL_PARAM = { requirement: 'requirementId', task: 'taskId', submission: 'submissionId', review: 'submissionId' };

/**
 * 评审工作台位置（P1 §6）：/project/:id/review/:submissionId。
 * 入口是评审列表（P2 §7）、任务详情的「进入评审工作台」按钮与 Inbox 待评审项。
 */
export function reviewTarget(projectId, submissionId) {
  if (!projectId || !submissionId) return { name: 'tasks', params: { id: projectId } };
  return { name: 'review', params: { id: projectId, submissionId } };
}

/** 评审列表位置（P2 §7）：/project/:id/reviews，可带 ?status=&submitter= 深链。 */
export function reviewListTarget(projectId) {
  if (!projectId) return { name: 'projects' };
  return { name: 'reviews', params: { id: projectId } };
}

/**
 * 全局评审列表位置（P3 §5）：/reviews，可带
 * ?project_id=all&status=&submitter=&sort=&include_history= 深链。
 */
export function globalReviewListTarget(query = {}) {
  return { name: 'global-reviews', query };
}

/** 记忆健康页位置（P1 §6）：/project/:id/memory。 */
export function memoryTarget(projectId) {
  if (!projectId) return { name: 'projects' };
  return { name: 'memory', params: { id: projectId } };
}

/** 项目团队页位置（P4 §7）：/project/:id/team。 */
export function teamTarget(projectId) {
  if (!projectId) return { name: 'projects' };
  return { name: 'team', params: { id: projectId } };
}

/** 运营洞察页位置（P4 §7）：/project/:id/insights，可带 ?project_id= 深链。 */
export function insightsTarget(projectId, query = {}) {
  if (!projectId) return { name: 'projects' };
  return { name: 'insights', params: { id: projectId }, query };
}

/** 工作负载页位置（P7）：/project/:id/workload。 */
export function workloadTarget(projectId) {
  if (!projectId) return { name: 'projects' };
  return { name: 'workload', params: { id: projectId } };
}

/** 跨项目负载总览页位置（P9 §4）：/workload，可带 ?days= 深链。 */
export function workloadOverviewTarget(query = {}) {
  return { name: 'workload-overview', query };
}

/** 生命周期页位置（P15）：/project/:id/lifecycle。 */
export function lifecycleTarget(projectId) {
  if (!projectId) return { name: 'projects' };
  return { name: 'lifecycle', params: { id: projectId } };
}

/**
 * 反馈与迭代页位置（P5 §4.2）：/feedback，全局页不带 id。
 * 可带 ?project_id=&kind=&status=&severity=&q=&days= 深链（Insights 反馈指标组下钻用）。
 */
export function feedbackTarget(query = {}) {
  return { name: 'feedback', query };
}

/**
 * 把 Today / Inbox / Search 的条目解析成 router 位置。
 * 优先用后端给的 href；没有 href 时按 kind + project_id + id 回落。
 */
export function itemTarget(item, fallbackProjectId = '') {
  if (!item) return { name: 'projects' };
  const path = hrefToPath(item.href);
  if (path) return { path };

  const projectId = item.project_id || fallbackProjectId;
  const kind = item.kind || item.type || '';
  const name = KIND_ROUTE[kind];
  if (!projectId) return { name: 'projects' };
  if (!name) return { name: 'dashboard', params: { id: projectId } };

  const paramKey = DETAIL_PARAM[kind];
  if (paramKey) return { name, params: { id: projectId, [paramKey]: item.id } };
  return { name, params: { id: projectId } };
}

/** 全局导航分组：项目之外的系统级页面。 */
export function globalNavGroups() {
  return [
    {
      title: '今日',
      items: [
        { name: 'today', title: '今日待办', icon: 'Calendar' },
        { name: 'inbox', title: '收件箱', icon: 'Bell' },
        { name: 'search', title: '全局搜索', icon: 'Search' },
      ],
    },
    {
      title: '运行',
      items: [
        { name: 'agents', title: '主体与在线状态', icon: 'Connection' },
        { name: 'workload-overview', title: '跨项目负载', icon: 'Histogram' },
      ],
    },
    {
      title: '评审',
      items: [{ name: 'global-reviews', title: '全局评审', icon: 'DocumentChecked' }],
    },
    {
      title: '反馈',
      items: [{ name: 'feedback', title: '反馈与迭代', icon: 'ChatDotRound' }],
    },
  ];
}

/** 项目内导航分组：总览 / 项目认知 / 交付执行 / 治理追溯。 */
export function projectNavGroups(id) {
  return [
    { title: '总览', items: [{ name: 'dashboard', title: '项目驾驶舱', icon: 'Odometer' }] },
    {
      title: '项目认知',
      items: [
        { name: 'trunk', title: '主干地图', icon: 'Share' },
        { name: 'diagrams', title: '流程图', icon: 'Guide' },
        { name: 'requirements', title: '需求工作台', icon: 'Document' },
        { name: 'materials', title: '材料与提取', icon: 'FolderOpened' },
        { name: 'repositories', title: '代码仓库', icon: 'Coin' },
      ],
    },
    {
      title: '契约',
      items: [{ name: 'contracts', title: '契约与制品', icon: 'Files' }],
    },
    {
      title: '交付执行',
      items: [
        { name: 'tasks', title: '任务工作台', icon: 'List' },
        { name: 'reviews', title: '评审工作台', icon: 'DocumentChecked' },
        { name: 'lifecycle', title: '立项与发布', icon: 'Flag' },
        { name: 'memory', title: '记忆健康', icon: 'DataAnalysis' },
        { name: 'insights', title: '运营洞察', icon: 'TrendCharts' },
        { name: 'workload', title: '工作负载', icon: 'Histogram' },
      ],
    },
    {
      title: '治理追溯',
      items: [
        { name: 'team', title: '团队', icon: 'UserFilled' },
        { name: 'changes', title: '变更影响台', icon: 'RefreshRight' },
        { name: 'timeline', title: '事件时间线', icon: 'Clock' },
      ],
    },
  ].map((group) => ({ ...group, items: group.items.map((item) => ({ ...item, id })) }));
}
