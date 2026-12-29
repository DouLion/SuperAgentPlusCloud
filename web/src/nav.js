// 统一命名路由跳转。项目页的 project_id 走 query（/project/<域>?project_id=）。
// 详情页的 requirementId/taskId/submissionId 是路由路径参数，必须走 params：
// 路由形如 /project/execution/task-detail/:taskId，放 query 会抛 Missing required param，点了没反应。

/** 命名路由的路径参数（其余键一律走 query）。 */
const ROUTE_PARAMS = ['requirementId', 'taskId', 'submissionId'];

function splitLocation(options) {
  const params = {};
  const query = {};
  for (const [key, value] of Object.entries(options)) {
    if (key === 'id') continue;
    if (ROUTE_PARAMS.includes(key)) params[key] = value;
    else query[key] = value;
  }
  return { params, query };
}

/**
 * 项目侧保留字：永远不是项目 ID。
 * 'platform' 是平台侧的名字，不允许被当成项目进项目侧——哪怕项目页会 404，
 * 也不拿平台侧页面顶替。目录、深链、后端 href 三处都要拦。
 */
const RESERVED_PROJECT_IDS = ['platform'];

export function isReservedProjectId(value) {
  const text = String(value ?? '').trim().toLowerCase();
  return text !== '' && RESERVED_PROJECT_IDS.includes(text);
}

/**
 * project_id 归一化：空、'all' 与保留字都表示「没有项目」。
 * 保留字必须变空，否则 /project/platform 会被当成一个真实项目渲染。
 */
export function normalizeProjectId(value) {
  const text = String(value ?? '').trim();
  if (!text || text === 'all') return '';
  return isReservedProjectId(text) ? '' : text;
}

export function go(router, name, options = {}) {
  const { params, query } = splitLocation(options);
  const projectId = isReservedProjectId(options.id) ? '' : options.id;
  if (projectId) query.project_id = projectId;
  return router.push({ name, params, query });
}

/** 面板基址；后端返回的 href 带这个前缀，router 推送时要去掉。 */
const BASE_PREFIX = '/sap-cloud';

/** 把后端返回的 href（/sap-cloud/project/prj_x/tasks）转成 router 可用的 path。 */
export function hrefToPath(href) {
  if (!href) return '';
  const text = String(href);
  if (!text.startsWith(BASE_PREFIX)) return text;
  const rest = text.slice(BASE_PREFIX.length);
  const path = rest.startsWith('/') ? rest : `/${rest}`;
  // 保留字不当项目：/sap-cloud/project/platform/... 一律拒绝，让页面走 404。
  const segments = path.split('/').filter(Boolean);
  if (segments[0] === 'project' && isReservedProjectId(segments[1])) return '';
  return path;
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
  if (!projectId || !submissionId) return { name: 'tasks', query: { project_id: projectId } };
  // submissionId 是路由路径参数（/project/review/:submissionId），走 params
  return { name: 'review', params: { submissionId }, query: { project_id: projectId } };
}

/** 评审列表位置（P2 §7）：/project/:id/reviews，可带 ?status=&submitter= 深链。 */
export function reviewListTarget(projectId) {
  if (!projectId) return { name: 'platform-overview' };
  return { name: 'reviews', query: { project_id: projectId } };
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
  if (!projectId) return { name: 'platform-overview' };
  return { name: 'memory', query: { project_id: projectId } };
}

/** 项目团队页位置（P4 §7）：/project/:id/team。 */
export function teamTarget(projectId) {
  if (!projectId) return { name: 'platform-overview' };
  return { name: 'team', query: { project_id: projectId } };
}

/** 运营洞察页位置（P4 §7）：/project/:id/insights，可带 ?project_id= 深链。 */
export function insightsTarget(projectId, query = {}) {
  if (!projectId) return { name: 'platform-overview' };
  return { name: 'insights', query: { ...query, project_id: projectId } };
}

/** 工作负载页位置（P7）：/project/:id/workload。 */
export function workloadTarget(projectId) {
  if (!projectId) return { name: 'platform-overview' };
  return { name: 'workload', query: { project_id: projectId } };
}

/** 跨项目负载总览页位置（P9 §4）：/workload，可带 ?days= 深链。 */
export function workloadOverviewTarget(query = {}) {
  return { name: 'workload-overview', query };
}

/** 生命周期页位置（P15）：/project/:id/lifecycle。 */
export function lifecycleTarget(projectId) {
  if (!projectId) return { name: 'platform-overview' };
  return { name: 'lifecycle', query: { project_id: projectId } };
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
  if (!item) return { name: 'platform-overview' };
  const path = hrefToPath(item.href);
  if (path) return { path };

  const projectId = item.project_id || fallbackProjectId;
  const kind = item.kind || item.type || '';
  const name = KIND_ROUTE[kind];
  if (!projectId) return { name: 'platform-overview' };
  if (!name) return { name: 'dashboard', query: { project_id: projectId } };

  const paramKey = DETAIL_PARAM[kind];
  // 详情页的 id 是路径参数，必须走 params
  if (paramKey) return { name, params: { [paramKey]: item.id }, query: { project_id: projectId } };
  return { name, query: { project_id: projectId } };
}

/**
 * 平台侧导航：跨项目的整体视角。
 * `route` 存在的域是「单页域」——点击标题直接跳转，不展开子域。
 */
export function globalNavGroups() {
  return [
    {
      title: '总览',
      icon: 'Odometer',
      route: 'platform-overview',
      items: [],
    },
    {
      title: '日程',
      icon: 'Calendar',
      route: 'platform-timeline',
      items: [],
    },
    {
      title: '共识',
      icon: 'Collection',
      route: 'consensus',
      items: [],
    },
    {
      title: '成员',
      icon: 'User',
      route: 'members',
      items: [],
    },
    {
      title: '模型',
      icon: 'Cpu',
      route: 'llm-models',
      items: [],
    },
    {
      title: '中转站',
      icon: 'Connection',
      route: 'relay-grants',
      items: [
        { name: 'relay-grants', title: '模型授权' },
        { name: 'relay-token', title: '令牌' },
        { name: 'ip-guard', title: '来源管控' },
      ],
    },
    {
      title: '设置',
      icon: 'Setting',
      route: 'settings',
      items: [],
    },
    {
      title: 'AI 习惯',
      icon: 'MagicStick',
      route: 'ai-behaviors',
      items: [],
    },
    {
      title: '自动化',
      icon: 'Timer',
      route: 'automation-platform',
      items: [],
    },
    {
      title: '待办',
      icon: 'Bell',
      route: 'workload-overview',
      items: [
        { name: 'workload-overview', path: 'overview/workload', title: '跨项目负载' },
        { name: 'global-reviews', path: 'reviews', title: '评审工作台' },
      ],
    },
    {
      title: '检索',
      icon: 'Search',
      route: 'search',
      items: [
        { name: 'search', path: 'search', title: '全局搜索' },
        { name: 'agents', path: 'agents', title: '主体与在线状态' },
      ],
    },
    {
      title: '反馈',
      icon: 'ChatDotRound',
      route: 'feedback',
      items: [],
    },
    {
      title: '记忆',
      icon: 'Collection',
      items: [
        { name: 'platform-memory-overview', path: 'overview', title: '总览' },
        { name: 'platform-memory-instruction', path: 'instruction', title: 'L0 指令入口' },
        { name: 'platform-memory-working', path: 'working', title: 'L1 会话工作记忆' },
        { name: 'platform-memory-coordination', path: 'coordination', title: 'L2 项目协作记忆' },
        { name: 'platform-memory-decision', path: 'decision', title: 'L3 项目决策记忆' },
        { name: 'platform-memory-domain', path: 'domain', title: 'L4 领域知识' },
        { name: 'platform-memory-authority', path: 'authority', title: 'L5 项目权威记录' },
        { name: 'platform-memory-experience', path: 'experience', title: 'L6 项目经验' },
        { name: 'platform-memory-shared', path: 'shared', title: 'L7 跨项目共享记忆' },
        { name: 'platform-memory-evidence', path: 'evidence', title: 'L8 证据层' },
      ],
    },
  ];
}

/**
 * 项目侧导航：选中某个具体项目后的工作区。
 *
 * 结构与 URL、目录三方一致：
 *   URL      /project/<域 path>/<子域 path>?project_id=xxx
 *   目录     web/src/views/project/<域 path>/<子域 path>.vue
 *   本页     path 字段（与上面两处同源，改一处就要改另外两处）
 */
export function projectNavGroups() {
  return [
    {
      title: '总览',
      path: 'overview',
      icon: 'HomeFilled',
      items: [
        { name: 'dashboard', path: 'dashboard', title: '项目驾驶舱' },
        { name: 'today', path: 'today', title: '今日待办' },
        { name: 'inbox', path: 'inbox', title: '收件箱' },
        { name: 'timeline', path: 'timeline', title: '事件时间线' },
        { name: 'insights', path: 'insights', title: '运营洞察' },
      ],
    },
    {
      title: '需求',
      path: 'requirements',
      icon: 'Document',
      items: [{ name: 'requirements', path: 'queue', title: '需求工作台' }],
    },
    {
      title: '执行',
      path: 'execution',
      icon: 'List',
      items: [
        { name: 'tasks', path: 'tasks', title: '任务工作台' },
        { name: 'reviews', path: 'reviews', title: '评审工作台' },
      ],
    },
    {
      title: '自动化',
      path: 'automation',
      icon: 'Timer',
      items: [{ name: 'automation-project', path: 'tasks', title: '任务' }],
    },
    {
      title: '目标与共识',
      path: 'goals-consensus',
      icon: 'Share',
      items: [
        // 目标与共识分开：同一个 Trunk 组件按 scope 取不同类型，URL 各自独立
        { name: 'goals', path: 'goals', title: '目标' },
        { name: 'project-consensus', path: 'consensus', title: '共识' },
        { name: 'repositories', path: 'repositories', title: '代码仓库' },
        { name: 'changes', path: 'changes', title: '变更影响台' },
      ],
    },
    {
      title: '方案与设计',
      path: 'design',
      icon: 'Files',
      items: [
        { name: 'contracts', path: 'contracts', title: '契约与制品' },
        { name: 'materials', path: 'materials', title: '材料与提取' },
        { name: 'diagrams', path: 'diagrams', title: '流程图' },
        { name: 'data-sources', path: 'data-sources', title: '数据源' },
      ],
    },
    {
      title: '成果与发布',
      path: 'delivery',
      icon: 'Flag',
      items: [
        { name: 'lifecycle', path: 'lifecycle', title: '立项与发布' },
        { name: 'workload', path: 'workload', title: '工作负载' },
      ],
    },
    {
      title: '记忆',
      path: 'memory',
      icon: 'Collection',
      items: [
        { name: 'memory', path: 'overview', title: '总览' },
        { name: 'memory-instruction', path: 'instruction', title: 'L0 指令入口' },
        { name: 'memory-working', path: 'working', title: 'L1 会话工作记忆' },
        { name: 'memory-coordination', path: 'coordination', title: 'L2 项目协作记忆' },
        { name: 'memory-decision', path: 'decision', title: 'L3 项目决策记忆' },
        { name: 'memory-domain', path: 'domain', title: 'L4 领域知识' },
        { name: 'memory-authority', path: 'authority', title: 'L5 项目权威记录' },
        { name: 'memory-experience', path: 'experience', title: 'L6 项目经验' },
        { name: 'memory-shared', path: 'shared', title: 'L7 跨项目共享记忆' },
        { name: 'memory-evidence', path: 'evidence', title: 'L8 证据层' },
      ],
    },
    {
      title: '成员',
      path: 'members',
      icon: 'UserFilled',
      items: [{ name: 'team', path: 'team', title: '团队' }],
    },
    {
      title: '会议',
      path: 'meeting',
      icon: 'Microphone',
      items: [
        { name: 'meeting-record', path: 'record', title: '音频录制' },
        { name: 'meeting-files', path: 'files', title: '会议文件' },
      ],
    },
  ];
}
