// 列表分页：与 requirements.mjs 的口径一致。
//
// 契约（重要）：**给了 page + page_size 才返回信封** `{ items, total, page, page_size }`；
// 没给就返回数组。现有调用方（跨页查询、下拉、映射表）都按数组用，不能因为加 pagination 被打断。
// 前端列表页传 page/page_size，其余调用方不传。

import { pick } from './json.mjs';

/** 读分页参数；没给全返回 null（表示不分页）。 */
export function readPage(query = {}) {
  const page = Number(pick(query, 'page') || 0);
  const pageSize = Number(pick(query, 'page_size', 'pageSize') || 0);
  if (!(page > 0) || !(pageSize > 0)) return null;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/**
 * 分页执行。
 * @param {object} db
 * @param {object} input
 * @param {object} input.query 原始 query（读 page / page_size）
 * @param {string} input.listSql 不含 LIMIT 的列表 SQL
 * @param {string} input.countSql 计数 SQL（与 listSql 同 WHERE / JOIN）
 * @param {Array} input.params 两者的共用参数
 * @param {(row: object) => object} [input.parse] 行解析
 */
export function paginate(db, { query, listSql, countSql, params = [], parse }) {
  const map = parse || ((row) => row);
  const paging = readPage(query);
  if (!paging) {
    return db.prepare(listSql).all(...params).map(map);
  }
  const total = Number(db.prepare(countSql).get(...params)?.n ?? 0);
  const rows = db
    .prepare(`${listSql} LIMIT ? OFFSET ?`)
    .all(...params, paging.pageSize, paging.offset);
  return {
    items: rows.map(map),
    total,
    page: paging.page,
    page_size: paging.pageSize,
  };
}