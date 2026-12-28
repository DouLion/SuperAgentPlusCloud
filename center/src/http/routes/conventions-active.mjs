// 生效约定（只读）：给 AI 宿主一次取到项目当前有效的约定规则。
//
//   GET /conventions/active?project_id=<prj_…>&scope=<pack scope>&category=<规则分类>&limit=<≤20>
//
// 为什么单独开一个接口：/convention-packs 是管理列表，返回整包（含 description、
// supersedes 等治理字段），而且要调用方自己筛 status='active'、自己拆 rules。
// 这里只回 AI 真正要用的 { pack_id, name, scope, version, rules }。
// 只读：不写 events、不发 command_id。

import { listConventionPacks } from '../../db/conventions.mjs';

const MAX_LIMIT = 20;

/** 读正整数，非法或缺失用默认值。 */
function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/conventions/active',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      const scope = url.searchParams.get('scope') || undefined;
      const category = url.searchParams.get('category') || undefined;
      const limit = Math.min(positiveInt(url.searchParams.get('limit'), MAX_LIMIT), MAX_LIMIT);

      const query = { project_id: projectId, status: 'active' };
      if (scope) query.scope = scope;
      const packs = listConventionPacks(db, query)
        .map((pack) => ({
          pack_id: pack.pack_id,
          name: pack.name,
          scope: pack.scope,
          version: pack.version,
          // 规则缺省分类是 other（见 db/conventions.mjs 的 normalizeRules）。
          rules: pack.rules.filter((rule) => !category || (rule.category ?? 'other') === category),
        }))
        // 按 category 过滤后没有规则的包没有阅读价值，不返回。
        .filter((pack) => pack.rules.length > 0);

      const items = packs.slice(0, limit);
      return {
        status: 200,
        body: { items, truncated: packs.length > items.length, limit },
      };
    },
  },
];
