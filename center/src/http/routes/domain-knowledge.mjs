// 领域知识（只读）：给 AI 宿主按项目取行业背景、业务规则、接口与数据契约。
//
//   GET /domain-knowledge?project_id=<prj_…>&kind=<goal,scope,…>&q=<关键词>&limit=<≤20>
//
// 数据来自 trunk_items（L4 领域知识层），固定只取 status='active'。
// kind 支持逗号分隔多值；q 匹配 statement / rationale。
// 只读：不写 events、不发 command_id。

import { listDomainKnowledge } from '../../db/trunk.mjs';

const MAX_LIMIT = 20;

/** 读正整数，非法或缺失用默认值。 */
function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/domain-knowledge',
    handler: ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      const limit = Math.min(positiveInt(url.searchParams.get('limit'), MAX_LIMIT), MAX_LIMIT);

      // 多取一条判断截断，避免额外 COUNT。
      const rows = listDomainKnowledge(db, {
        project_id: projectId,
        kind: url.searchParams.get('kind') || undefined,
        q: url.searchParams.get('q') || undefined,
        limit,
      });
      // 只回知识条目需要的字段，不把 relations / source_refs 等治理字段带进上下文。
      const items = rows.slice(0, limit).map((row) => ({
        item_id: row.item_id,
        kind: row.kind,
        statement: row.statement,
        rationale: row.rationale,
        status: row.status,
        scope: row.scope,
      }));
      return { status: 200, body: { items, truncated: rows.length > items.length, limit } };
    },
  },
];
