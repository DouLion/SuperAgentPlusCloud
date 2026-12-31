// L4 领域知识：行业背景、业务概念、业务规则、典型流程、领域术语、硬约束。
//
// 跟另外几处的分工：
//   L5 trunk_items —— 「这个项目定下来了什么」：目标、范围、能力、接口、数据契约、架构决定。
//     本表是「这个行业的知识是什么」：标准原文、术语、业务规则、典型流程、硬约束。
//     例：SL323-2011 的 77 张表结构是 L4；「本项目按 SL323-2011 建库」是 L5。
//   L6 experiences —— 「怎么摸清楚的」（过程、踩坑、被否方案），不是「知识本身是什么」。
//   project_glossary —— 单个词的定义；本表放的是概念、规则、标准、流程这类成段的领域知识。
//
// project_id 与 scope 是两件事，不能混用：
//   project_id —— 归属（谁维护、记账落在哪个项目），不决定能不能被读到；
//   scope      —— 可见范围，读取权重从高到低：
//       project  —— 只属于当前项目（项目实际结构、本项目与标准的差异）
//       team     —— 至少 2 个项目验证过，跨项目只读
//       industry —— 行业通用标准与领域知识（如 SL323-2011 雨水情库），跨项目只读
//
// 行业知识只存一份：scope 非 project 时写入默认挂平台侧系统项目 prj_platform，
// 项目归档/删除不影响它。同类资产的处理见 platform-project.mjs。
//
// 为什么单独建表而不是复用 trunk_items：trunk_items 的 kind 枚举是项目治理词
// （goal/scope/capability/business_rule/…），L4 的 kind 是知识类型词
// （concept/rule/standard/process/term/constraint），两者混在一张表里
// 会让「这个项目定下来了什么」和「行业知识是什么」分不开，读 L5 时会把标准原文
// 当成项目权威记录带进上下文。
import { appendEvent } from './events.mjs';
import { getProject } from './projects.mjs';
import { codedError, decodeJson, encodeJson, newId, nowIso, pick } from './json.mjs';
import { resolveAssetProjectId } from './platform-project.mjs';

const KINDS = ['concept', 'rule', 'standard', 'process', 'term', 'constraint'];
const SCOPES = ['project', 'team', 'industry'];
const STATUSES = ['active', 'superseded', 'retired'];

// 跨项目只读的可见范围：team / industry 的记录对任何项目可读，project 的只在本项目内。
const SHARED_SCOPE_FILTER = "scope IN ('team', 'industry')";

// 清单查询显式列字段：不读 embedding（1024 维向量文本，清单/关键词检索用不到，读出来纯浪费）。
// export 出去给 memory-assist / memory-manage 复用，避免它们再写 SELECT * 把向量读出来。
export const KNOWLEDGE_COLS = 'knowledge_id, project_id, topic, kind, statement, rationale, scope, source_refs, status, superseded_by, created_by, created_at, updated_at';

function requireField(source, ...keys) {
  const value = pick(source, ...keys);
  if (value === undefined || String(value).trim() === '') {
    throw codedError('DOMAIN_KNOWLEDGE_FIELD_REQUIRED', `缺少必填字段：${keys[0]}`, 400);
  }
  return String(value).trim();
}

function requireProject(db, projectId) {
  if (!getProject(db, projectId)) {
    throw codedError('PROJECT_NOT_FOUND', `项目不存在：${projectId}`, 404);
  }
}

/** 来源引用归一化成字符串数组；同时接受数组与 JSON 字符串。 */
function normalizeRefs(value, key) {
  if (value === undefined || value === null) return [];
  const list = typeof value === 'string' ? decodeJson(value, null) : value;
  if (list === null || list === undefined) return [];
  if (!Array.isArray(list)) {
    throw codedError('DOMAIN_KNOWLEDGE_REFS_INVALID', `${key} 必须是字符串数组`, 400);
  }
  return list.map((one) => String(one).trim()).filter(Boolean);
}

function parseRow(row) {
  if (!row) return null;
  return {
    knowledge_id: row.knowledge_id,
    project_id: row.project_id,
    topic: row.topic,
    kind: row.kind,
    statement: row.statement,
    rationale: row.rationale ?? null,
    scope: row.scope,
    source_refs: decodeJson(row.source_refs, []),
    status: row.status,
    superseded_by: row.superseded_by ?? null,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    // 只有语义召回那一路会带 similarity（余弦相似度，1 - 距离）；关键词查询没有这个字段
    ...(row.similarity !== undefined ? { similarity: Number(row.similarity) } : {}),
  };
}

/**
 * 列领域知识。可见范围 = 本项目自己的记录 ∪ 所有 team / industry 的行业知识。
 * @param {object} db
 * @param {object} [query]
 * @param {string} query.project_id 必填（当前项目）
 * @param {string} [query.topic] 主题精确匹配
 * @param {string} [query.kind] 知识类型，逗号分隔多值
 * @param {string} [query.scope] project / team / industry
 * @param {string} [query.status] 默认 active
 * @param {number} [query.limit]
 */
export function listDomainKnowledge(db, query = {}) {
  const projectId = requireField(query, 'project_id', 'projectId');
  requireProject(db, projectId);

  const clauses = [`(project_id = ? OR ${SHARED_SCOPE_FILTER})`];
  const params = [projectId];

  const status = pick(query, 'status') ?? 'active';
  if (status !== 'all') {
    if (!STATUSES.includes(status)) {
      throw codedError('DOMAIN_KNOWLEDGE_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
    }
    clauses.push('status = ?');
    params.push(status);
  }

  const topic = pick(query, 'topic');
  if (topic) {
    clauses.push('topic = ?');
    params.push(String(topic).trim());
  }

  const scope = pick(query, 'scope');
  if (scope) {
    if (!SCOPES.includes(scope)) {
      throw codedError('DOMAIN_KNOWLEDGE_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
    }
    clauses.push('scope = ?');
    params.push(scope);
  }

  const kind = pick(query, 'kind');
  if (kind) {
    const kinds = String(kind).split(',').map((one) => one.trim()).filter(Boolean);
    const invalid = kinds.filter((one) => !KINDS.includes(one));
    if (invalid.length > 0) {
      throw codedError(
        'DOMAIN_KNOWLEDGE_KIND_INVALID',
        `非法的领域知识类型：${invalid.join(',')}（可选 ${KINDS.join(' / ')}）`,
        400,
      );
    }
    if (kinds.length > 0) {
      clauses.push(`kind IN (${kinds.map(() => '?').join(', ')})`);
      params.push(...kinds);
    }
  }

  const limit = Math.min(Number(pick(query, 'limit')) || 50, 200);
  const rows = db
    .prepare(
      `SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge WHERE ${clauses.join(' AND ')}
       ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                created_at DESC LIMIT ?`,
    )
    .all(...params, limit);
  return rows.map(parseRow);
}

export function getDomainKnowledge(db, knowledgeId) {
  const row = db
    .prepare(`SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge WHERE knowledge_id = ?`)
    .get(String(knowledgeId));
  if (!row) {
    throw codedError('DOMAIN_KNOWLEDGE_NOT_FOUND', `领域知识不存在：${knowledgeId}`, 404);
  }
  return parseRow(row);
}

export function createDomainKnowledge(db, input = {}) {
  const topic = requireField(input, 'topic');
  const statement = requireField(input, 'statement');
  const kind = pick(input, 'kind') ?? 'concept';
  if (!KINDS.includes(kind)) {
    throw codedError('DOMAIN_KNOWLEDGE_KIND_INVALID', `知识类型只能是 ${KINDS.join(' / ')}`, 400);
  }
  const scope = pick(input, 'scope') ?? 'industry';
  if (!SCOPES.includes(scope)) {
    throw codedError('DOMAIN_KNOWLEDGE_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
  }
  // project_id 只是归属。项目侧必须有归属项目；行业/团队级省略时挂平台侧系统项目，
  // 这样项目归档了行业知识还在（可见性由 scope 决定，不看 project_id）。
  const requestedProjectId = pick(input, 'project_id', 'projectId') ?? null;
  if (scope === 'project' && !requestedProjectId) {
    throw codedError('DOMAIN_KNOWLEDGE_FIELD_REQUIRED', '缺少必填字段：project_id', 400);
  }
  const projectId = resolveAssetProjectId(db, { scope, project_id: requestedProjectId });
  requireProject(db, projectId);
  const status = pick(input, 'status') ?? 'active';
  if (!STATUSES.includes(status)) {
    throw codedError('DOMAIN_KNOWLEDGE_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
  }

  const knowledgeId = pick(input, 'knowledge_id', 'knowledgeId') ?? newId('dk');
  const now = pick(input, 'created_at', 'createdAt') ?? nowIso();
  // 向量由调用方算好传入（center/src/ai/embedding.mjs）；没有就留 NULL，之后由回填补齐。
  const embeddingParam = Array.isArray(input.embedding) && input.embedding.length > 0
    ? JSON.stringify(input.embedding)
    : null;

  db.prepare(
    `INSERT INTO domain_knowledge (
       knowledge_id, project_id, topic, kind, statement, rationale, scope, source_refs,
       status, superseded_by, created_by, created_at, updated_at, embedding
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    knowledgeId,
    projectId,
    topic,
    kind,
    statement,
    pick(input, 'rationale') ?? null,
    scope,
    encodeJson(normalizeRefs(pick(input, 'source_refs', 'sourceRefs'), 'source_refs')),
    status,
    pick(input, 'superseded_by', 'supersededBy') ?? null,
    pick(input, 'created_by', 'createdBy') ?? null,
    now,
    now,
    embeddingParam,
  );

  appendEvent(db, {
    project_id: projectId,
    object_type: 'domain_knowledge',
    object_id: knowledgeId,
    event_type: 'domain_knowledge.created',
    actor: pick(input, 'created_by', 'createdBy') ?? 'system',
    occurred_at: now,
    reason: `写入领域知识：${topic} / ${kind}`,
    refs: [scope],
  });

  return getDomainKnowledge(db, knowledgeId);
}

export function updateDomainKnowledge(db, knowledgeId, patch = {}) {
  const existing = getDomainKnowledge(db, knowledgeId);
  const sets = [];
  const params = [];

  if (pick(patch, 'topic') !== undefined) {
    sets.push('topic = ?');
    params.push(requireField(patch, 'topic'));
  }
  if (pick(patch, 'statement') !== undefined) {
    sets.push('statement = ?');
    params.push(requireField(patch, 'statement'));
  }
  if (pick(patch, 'rationale') !== undefined) {
    sets.push('rationale = ?');
    params.push(pick(patch, 'rationale') ?? null);
  }
  if (pick(patch, 'kind') !== undefined) {
    const kind = pick(patch, 'kind');
    if (!KINDS.includes(kind)) {
      throw codedError('DOMAIN_KNOWLEDGE_KIND_INVALID', `知识类型只能是 ${KINDS.join(' / ')}`, 400);
    }
    sets.push('kind = ?');
    params.push(kind);
  }
  if (pick(patch, 'scope') !== undefined) {
    const scope = pick(patch, 'scope');
    if (!SCOPES.includes(scope)) {
      throw codedError('DOMAIN_KNOWLEDGE_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
    }
    sets.push('scope = ?');
    params.push(scope);
  }
  if (pick(patch, 'source_refs', 'sourceRefs') !== undefined) {
    sets.push('source_refs = ?');
    params.push(encodeJson(normalizeRefs(pick(patch, 'source_refs', 'sourceRefs'), 'source_refs')));
  }
  // 向量重算后传入；不传 = 保持旧向量
  if (Array.isArray(patch.embedding) && patch.embedding.length > 0) {
    sets.push('embedding = ?');
    params.push(JSON.stringify(patch.embedding));
  }

  let superseded = false;
  if (pick(patch, 'status') !== undefined) {
    const status = pick(patch, 'status');
    if (!STATUSES.includes(status)) {
      throw codedError('DOMAIN_KNOWLEDGE_STATUS_INVALID', `状态只能是 ${STATUSES.join(' / ')}`, 400);
    }
    sets.push('status = ?');
    params.push(status);
    superseded = status === 'superseded' && existing.status !== 'superseded';
  }
  if (pick(patch, 'superseded_by', 'supersededBy') !== undefined) {
    sets.push('superseded_by = ?');
    params.push(pick(patch, 'superseded_by', 'supersededBy') ?? null);
  }

  if (sets.length === 0) return existing;
  const now = nowIso();
  sets.push('updated_at = ?');
  params.push(now);
  params.push(knowledgeId);
  db.prepare(`UPDATE domain_knowledge SET ${sets.join(', ')} WHERE knowledge_id = ?`).run(...params);

  appendEvent(db, {
    project_id: existing.project_id,
    object_type: 'domain_knowledge',
    object_id: knowledgeId,
    event_type: superseded ? 'domain_knowledge.superseded' : 'domain_knowledge.updated',
    actor: pick(patch, 'actor') ?? 'system',
    occurred_at: now,
    reason: superseded ? `领域知识被替代：${existing.topic}` : `更新领域知识：${existing.topic}`,
    refs: pick(patch, 'superseded_by', 'supersededBy')
      ? [String(pick(patch, 'superseded_by', 'supersededBy'))]
      : [],
  });

  return getDomainKnowledge(db, knowledgeId);
}

/**
 * 列出可能过时的领域知识：active 且超过 stale_after_days 没被确认/更新过的。
 * 领域知识是「行业知识」，标准会换版，长期没人确认就该复核。
 */
export function listStaleDomainKnowledge(db, query = {}) {
  const projectId = pick(query, 'project_id', 'projectId');
  const staleDays = Math.min(Number(pick(query, 'stale_after_days', 'staleAfterDays')) || 90, 3650);
  const limit = Math.min(Number(pick(query, 'limit')) || 50, 100);
  const cutoff = new Date(Date.now() - staleDays * 86400000).toISOString();

  let sql = `SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge
    WHERE status = 'active' AND updated_at < ?`;
  const params = [cutoff];
  if (projectId) {
    sql += ` AND (project_id = ? OR ${SHARED_SCOPE_FILTER})`;
    params.push(projectId);
  }
  sql += ' ORDER BY updated_at ASC LIMIT ?';
  params.push(limit);
  return db.prepare(sql).all(...params).map(parseRow);
}

/** 构造 scope / kind 过滤（关键词与向量两路共用，口径必须一致）。 */
function buildSearchFilters(query) {
  const clauses = [];
  const params = [];
  const projectId = pick(query, 'project_id', 'projectId');
  if (projectId) {
    clauses.push(`(project_id = ? OR ${SHARED_SCOPE_FILTER})`);
    params.push(projectId);
  }
  const scope = pick(query, 'scope');
  if (scope) {
    if (!SCOPES.includes(scope)) {
      throw codedError('DOMAIN_KNOWLEDGE_SCOPE_INVALID', `范围只能是 ${SCOPES.join(' / ')}`, 400);
    }
    clauses.push('scope = ?');
    params.push(scope);
  }
  const kind = pick(query, 'kind');
  if (kind) {
    const kinds = String(kind).split(',').map((one) => one.trim()).filter(Boolean);
    const invalid = kinds.filter((one) => !KINDS.includes(one));
    if (invalid.length > 0) {
      throw codedError('DOMAIN_KNOWLEDGE_KIND_INVALID', `非法的领域知识类型：${invalid.join(',')}`, 400);
    }
    if (kinds.length > 0) {
      clauses.push(`kind IN (${kinds.map(() => '?').join(', ')})`);
      params.push(...kinds);
    }
  }
  return { clauses, params };
}

/** 关键词一路：按空白拆词，每个词都要命中（LIKE，AND）。 */
function keywordSearchRows(db, q, query, limit) {
  const terms = q.split(/\s+/).filter(Boolean).slice(0, 8);
  const { clauses, params: filterParams } = buildSearchFilters(query);
  const params = [];
  let sql = `SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge WHERE status = 'active'`;
  for (const term of terms) {
    const like = `%${term.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    sql += ` AND (topic LIKE ? ESCAPE '\\' OR statement LIKE ? ESCAPE '\\' OR rationale LIKE ? ESCAPE '\\')`;
    params.push(like, like, like);
  }
  for (const clause of clauses) sql += ` AND ${clause}`;
  // 占位符顺序：先 LIKE 的三个词，再过滤条件，最后 LIMIT——参数必须按同一顺序压入
  params.push(...filterParams);
  sql += ` ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                   created_at DESC LIMIT ?`;
  params.push(limit);
  return db.prepare(sql).all(...params).map(parseRow);
}

/** 语义一路：query 向量与各条 embedding 的余弦距离排序（pgvector HNSW 索引加速）。 */
function semanticSearchRows(db, vector, query, limit) {
  const { clauses, params } = buildSearchFilters(query);
  const vectorText = JSON.stringify(vector);
  let sql = `SELECT ${KNOWLEDGE_COLS}, 1 - (embedding <=> ?::vector) AS similarity
    FROM domain_knowledge
    WHERE status = 'active' AND embedding IS NOT NULL`;
  for (const clause of clauses) sql += ` AND ${clause}`;
  sql += ` ORDER BY embedding <=> ?::vector LIMIT ?`;
  const rows = db.prepare(sql).all(vectorText, ...params, vectorText, limit);
  return rows.map(parseRow);
}

/** RRF 融合（Reciprocal Rank Fusion）：只看名次不看原始分数，两路尺度不同也能合并。 */
function fuseByRrf(lists, limit) {
  const K = 60;
  const scores = new Map();
  const rows = new Map();
  for (const list of lists) {
    list.forEach((row, index) => {
      const id = row.knowledge_id;
      if (!rows.has(id)) rows.set(id, row);
      scores.set(id, (scores.get(id) ?? 0) + 1 / (K + index + 1));
    });
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => rows.get(id));
}

function normalizeQueryVector(value) {
  if (value === undefined || value === null) return null;
  let arr = value;
  if (typeof value === 'string') {
    try {
      arr = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(arr) || arr.length === 0) return null;
  const nums = arr.map(Number);
  return nums.every(Number.isFinite) ? nums : null;
}

/**
 * 混合检索：关键词（LIKE，拆词 AND）+ 语义（query_vector 的向量近邻），RRF 融合。
 *
 * 向量是原文的派生表示：只负责把语义相近的条目召回，返回的仍是 statement/rationale 原文。
 * 没有 query_vector（embedding 服务不可用 / 调用方没传）或库里还没有向量时，
 * 自动退化为纯关键词——和加向量之前的行为一致。
 *
 * @param {object} query
 * @param {string} [query.q]
 * @param {number[]} [query.query_vector] 查询向量（由调用方用 embedding.mjs 算好传入）
 */
export function searchDomainKnowledge(db, query = {}) {
  const q = String(pick(query, 'q') ?? '').trim();
  const limit = Math.min(Number(pick(query, 'limit')) || 20, 50);
  if (!q) return listDomainKnowledge(db, { ...query, limit });

  const keywordRows = keywordSearchRows(db, q, query, 50);
  const vector = normalizeQueryVector(pick(query, 'query_vector', 'queryVector'));
  if (!vector) return keywordRows.slice(0, limit);

  const semanticRows = semanticSearchRows(db, vector, query, 50);
  if (semanticRows.length === 0) return keywordRows.slice(0, limit);
  return fuseByRrf([keywordRows, semanticRows], limit);
}

/* ── 向量化（回填与统计） ───────────────────────────────────────────── */

/**
 * 列出还没有向量的领域知识（回填用，按创建时间升序）。
 * 只取三列文本，够算 embedding 了。
 */
export function listMissingEmbedding(db, limit = 50) {
  const n = Math.min(Number(limit) || 50, 500);
  return db.prepare(
    `SELECT knowledge_id, topic, statement, rationale FROM domain_knowledge
     WHERE embedding IS NULL ORDER BY created_at ASC LIMIT ?`,
  ).all(n);
}

/** 回填：给单条记录写入向量（JSON 数组文本，pgvector 的 vector 直接接受）。 */
export function updateEmbedding(db, knowledgeId, vector) {
  if (!Array.isArray(vector) || vector.length === 0) return;
  db.prepare('UPDATE domain_knowledge SET embedding = ? WHERE knowledge_id = ?')
    .run(JSON.stringify(vector), knowledgeId);
}

/** 向量化覆盖情况：总条数 / 已有向量 / 仍缺。 */
export function embeddingStats(db) {
  const row = db.prepare(
    `SELECT COUNT(*) AS total, COUNT(embedding) AS embedded FROM domain_knowledge`,
  ).get();
  const total = Number(row?.total ?? 0);
  const embedded = Number(row?.embedded ?? 0);
  return { total, embedded, missing: total - embedded };
}
