// 页面功能清单：让 AI 知道系统里有哪些页面、当前在哪个页面、那个页面能干什么。
//
// 为什么需要：用户在需求页问「这个怎么弄」，AI 如果不知道当前页面是需求队列，
// 就只能泛泛回答。知道页面之后，它才能说「这个页面可以提交需求、按状态筛选、
// 批量评估」，而不是「你可以试试那个按钮」。
//
// 数据来源：
//   1. features 表（用户填的，带操作步骤、手册、录屏）—— 优先
//   2. 路由表（只有标题）—— 兜底，不编造描述
//
// 路由列表由调用方传入（不在这里 import server.mjs，避免循环依赖）。

/** 路由 name → 中文标题（从 router 的 meta.title 来，不手写） */
function routeTitles(routes = []) {
  const map = new Map();
  for (const route of routes) {
    if (route.meta?.title && route.name) map.set(route.name, route.meta.title);
  }
  return map;
}

/**
 * 当前页面的功能说明。
 * @param {object} db
 * @param {object} input { path, routeName, routes }
 * @returns {{ path: string, title: string, description: string, steps: string[] } | null}
 */
export function describeCurrentPage(db, { path = '', routeName = '', routes = [] } = {}) {
  if (!path && !routeName) return null;

  // 先按路由 name 找，再按 path 找
  let row = null;
  if (routeName) {
    row = db.prepare(
      "SELECT * FROM features WHERE frontend_route = ? AND status = 'published' LIMIT 1",
    ).get(routeName);
  }
  if (!row && path) {
    row = db.prepare(
      "SELECT * FROM features WHERE frontend_route = ? AND status = 'published' LIMIT 1",
    ).get(path);
  }

  if (row) {
    let steps = [];
    try {
      const parsed = JSON.parse(row.operation_steps || '[]');
      steps = Array.isArray(parsed) ? parsed : [];
    } catch {
      steps = [];
    }
    return {
      path,
      route: row.frontend_route,
      title: row.name,
      description: row.description || '',
      steps,
    };
  }

  // 没有 features 记录：只给路由标题，不编造
  const titles = routeTitles(routes);
  const title = routeName ? titles.get(routeName) : '';
  return title ? { path, route: routeName, title, description: '', steps: [] } : null;
}

/**
 * 系统里所有页面的简短清单（给 AI 一个「有哪些地方可以去」的概念）。
 * 只给 路径 + 标题，不编造描述。
 */
export function listAllPages(db, routes = []) {
  const rows = db.prepare(
    "SELECT frontend_route, name, description FROM features WHERE status = 'published'",
  ).all();
  const described = new Map(rows.map((one) => [one.frontend_route, one]));

  const seen = new Set();
  const pages = [];
  for (const route of routes) {
    if (!route.path || route.path === '/' || route.path.includes(':')) continue;
    if (route.meta?.public) continue; // /login /setup 这类系统页不列
    if (seen.has(route.path)) continue;
    seen.add(route.path);

    const feature = described.get(route.name);
    pages.push({
      path: route.path,
      title: feature?.name || route.meta?.title || '',
      description: feature?.description || '',
    });
  }
  return pages;
}

/** 拼成注入到上下文的文本块。 */
export function pageContextBlock({ current, pages, limit = 40 } = {}) {
  const lines = [];
  if (current) {
    lines.push(`【用户当前页面】${current.path}${current.title ? ` — ${current.title}` : ''}`);
    if (current.description) lines.push(`这个页面是做什么的：${current.description}`);
    if (current.steps && current.steps.length > 0) {
      lines.push('这个页面能做的操作：');
      current.steps.forEach((one, i) => lines.push(`  ${i + 1}. ${one}`));
    }
    lines.push('');
  }
  if (pages && pages.length > 0) {
    lines.push('【系统里的其他页面】（用户可能问到，或者你可以引导他去的）');
    for (const one of pages.slice(0, limit)) {
      lines.push(`  ${one.path} — ${one.title}${one.description ? `：${one.description}` : ''}`);
    }
    lines.push('');
  }
  return lines.length > 0 ? lines.join('\n') : '';
}
