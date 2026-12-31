// L4 领域知识的 HTTP 路由。
//
// 跟 L5 主干分开：这一层存的是「这个行业的知识是什么」（标准、术语、业务规则、
// 典型流程、硬约束），不是「这个项目定下来了什么」（那是 /trunk-items）。
//
// 路径用 /domain-knowledge-objects 而不是 /domain-knowledge：
// 后者已经被只读的 sap_domain_knowledge 占用（读 trunk_items 的领域相关条目，
// 见 ./domain-knowledge-trunk.mjs），两者语义不同，不能共用一条路径。
//
//   GET  /domain-knowledge-objects              列表 / 关键词检索
//   POST /domain-knowledge-objects              写一条领域知识
//   GET  /domain-knowledge-objects/:id          单条
//   PATCH /domain-knowledge-objects/:id         改（补依据、改范围、替代）
//   GET  /domain-knowledge-objects-stale        可能过时的领域知识，供人复核
import {
  createDomainKnowledge,
  getDomainKnowledge,
  listDomainKnowledge,
  listStaleDomainKnowledge,
  searchDomainKnowledge,
  updateDomainKnowledge,
} from '../../db/domain-knowledge.mjs';
import { embedText, knowledgeEmbeddingText } from '../../ai/embedding.mjs';

const MAX_LIMIT = 20;

/** 读正整数，非法或缺失用默认值。 */
function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export const ROUTES = [
  {
    method: 'GET',
    pattern: '/domain-knowledge-objects',
    handler: async ({ url, db }) => {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) {
        return { status: 400, body: { ok: false, code: 'INVALID_ARGUMENT', error: '缺少必填参数：project_id' } };
      }
      const limit = Math.min(positiveInt(url.searchParams.get('limit'), MAX_LIMIT), MAX_LIMIT);

      const q = url.searchParams.get('q');
      // 多取一条判断截断，避免额外 COUNT。
      let rows;
      if (q) {
        // 查询向量由 bge-m3 算（embedding.mjs）；服务不可用时为 null，
        // searchDomainKnowledge 自动退化为纯关键词。
        const queryVector = await embedText(q);
        rows = searchDomainKnowledge(db, {
          q,
          query_vector: queryVector ?? undefined,
          project_id: projectId,
          scope: url.searchParams.get('scope') || undefined,
          kind: url.searchParams.get('kind') || undefined,
          limit,
        });
      } else {
        rows = listDomainKnowledge(db, {
          project_id: projectId,
          kind: url.searchParams.get('kind') || undefined,
          scope: url.searchParams.get('scope') || undefined,
          topic: url.searchParams.get('topic') || undefined,
          status: url.searchParams.get('status') || undefined,
          limit,
        });
      }
      // 只回知识条目需要的字段，不把治理字段带进上下文。
      const items = rows.slice(0, limit).map((row) => ({
        knowledge_id: row.knowledge_id,
        topic: row.topic,
        kind: row.kind,
        statement: row.statement,
        rationale: row.rationale,
        scope: row.scope,
        status: row.status,
        // 语义召回的条目带相似度（0–1）；纯关键词命中的没有
        ...(row.similarity !== undefined ? { similarity: Number(row.similarity.toFixed(4)) } : {}),
      }));
      return { status: 200, body: { items, truncated: rows.length > items.length, limit } };
    },
  },
  {
    method: 'POST',
    pattern: '/domain-knowledge-objects',
    // 写入时算向量（bge-m3）：服务不可用时 embedText 返回 null，记录照写，
    // 之后由回填脚本补齐——向量是增强，不能阻塞写入。
    handler: async ({ db, body }) => {
      const input = { ...(body ?? {}) };
      const embedding = await embedText(knowledgeEmbeddingText(input));
      if (embedding) input.embedding = embedding;
      return { status: 201, body: createDomainKnowledge(db, input) };
    },
  },
  {
    method: 'GET',
    pattern: '/domain-knowledge-objects/:id',
    handler: ({ db, params }) => ({ status: 200, body: getDomainKnowledge(db, params.id) }),
  },
  {
    method: 'PATCH',
    pattern: '/domain-knowledge-objects/:id',
    // 改了 topic / statement / rationale 就重算向量；只改状态/范围等不动向量。
    handler: async ({ db, params, body }) => {
      const patch = { ...(body ?? {}) };
      const touchesText = ['topic', 'statement', 'rationale'].some((key) => patch[key] !== undefined);
      if (touchesText) {
        const existing = getDomainKnowledge(db, params.id);
        const next = { ...existing, ...patch };
        const embedding = await embedText(knowledgeEmbeddingText(next));
        if (embedding) patch.embedding = embedding;
      }
      return {
        status: 200,
        body: updateDomainKnowledge(db, params.id, patch),
      };
    },
  },
  {
    // 列出可能过时的领域知识（超过 stale_after_days 没被确认的）。
    method: 'GET',
    pattern: '/domain-knowledge-objects-stale',
    handler: ({ db, url }) => ({
      status: 200,
      body: {
        items: listStaleDomainKnowledge(db, {
          project_id: url.searchParams.get('project_id'),
          limit: url.searchParams.get('limit'),
        }),
      },
    }),
  },
];
