// 记忆分层的管理面（看 / 改 / 管）。
//
// 与 memory.mjs 的分工：memory.mjs 是只读健康口径（不动数据）；
// 本文件做管理动作，只碰 Center 自己持有的层（L4 领域知识 / L5 权威记录 / L6 反馈 / L7 团队约定），
// 其余层（L0 Git、L1 会话、L2 MPAC、L3 决策、L8 证据）只做展示与策略登记，不代写。
//
// 为什么这样切：AGENTS.md 规定公共记忆只通过 MCP 维护，Center 不是记忆库；
// Center 能管的只有 center-api 落点的层。越界的层在这里显示「外部存储」，不给写入口。

import { appendEvent } from './events.mjs';
import { doneWhenTexts } from './checklist.mjs';
import { codedError, decodeJson, nowIso, pick } from './json.mjs';
import { buildMemoryHealth, readMemoryRegistry } from './memory.mjs';
import { getTrunkItem } from './trunk.mjs';
import { KNOWLEDGE_COLS } from './domain-knowledge.mjs';

/** L6 经验的类别 → 中文（页面标签用） */
const EXPERIENCE_CATEGORY_TEXT = {
  pitfall: '踩坑',
  pattern: '可复用模式',
  rejected: '被否方案',
  discovery: '探查结论',
  other: '其他',
};

/** L4 领域知识的类型 → 中文（页面标签用） */
const DOMAIN_KIND_TEXT = {
  concept: '业务概念',
  rule: '业务规则',
  standard: '行业标准',
  process: '典型流程',
  term: '领域术语',
  constraint: '硬约束',
};

/** 每层在 Center 里的落点；external 表示不落在 Center，只展示。 */
const LAYER_SOURCES = {
  instruction: { external: 'Git：AGENTS.md 与目录约定，随代码版本' },
  working: { external: '会话内：任务结束即失效，不落库' },
  coordination: { external: 'MPAC：协作记忆（意图/冲突/文件状态）' },
  decision: { external: 'EntireContext：决策记忆（决定/理由/被否方案）' },
  domain: {
    unit: '条',
    sources: [
      { table: 'materials', label: '材料', time: 'created_at' },
      {
        table: 'trunk_items',
        label: '领域主干（业务规则/能力）',
        where: "kind IN ('business_rule', 'capability')",
        time: 'created_at',
      },
      // L4 领域知识：行业标准、术语、业务规则、典型流程、硬约束。
      // 与上面的「领域主干」分工：主干是项目治理词（business_rule/capability），
      // 本表是知识类型词（concept/rule/standard/process/term/constraint）。
      { table: 'domain_knowledge', label: '领域知识（标准/术语/规则/流程）', time: 'updated_at' },
    ],
  },
  authority: {
    unit: '条',
    sources: [
      { table: 'trunk_items', label: '主干条目', time: 'created_at' },
      { table: 'convention_packs', label: '约定包', time: 'created_at' },
      { table: 'artifacts', label: '制品', time: 'created_at' },
      { table: 'requirements', label: '需求', time: 'created_at' },
      { table: 'tasks', label: '任务', time: 'created_at' },
      {
        table: 'decisions d',
        label: '决定',
        time: 'd.created_at',
        join: 'JOIN requirements r ON r.requirement_id = d.requirement_id',
        projectColumn: 'r.project_id',
      },
    ],
  },
  experience: {
    unit: '条',
    sources: [{ table: 'experiences', label: '项目经验', time: 'created_at' }],
  },
  // L7 跨项目共享：两个来源都不按 project_id 过滤（global）。
  // 团队约定包本来就没有 project_id；experiences 里 scope 非 project 的
  // （platform/team/industry）是跨项目共享的，也不该只算某个项目名下的。
  shared: {
    unit: '条',
    sources: [
      {
        table: 'convention_packs',
        label: '团队约定包',
        where: "scope = 'team'",
        time: 'created_at',
        global: true,
      },
      {
        table: 'experiences',
        label: '共享经验',
        where: "scope != 'project' AND status != 'retired'",
        time: 'updated_at',
        global: true,
      },
    ],
  },
  evidence: {
    unit: '条',
    sources: [
      { table: 'events', label: '事件', time: 'created_at' },
      { table: 'project_repositories', label: '代码仓库', time: 'created_at' },
    ],
  },
};

/**
 * 任务完成条件的人话摘要：库里存的是 JSON（`[{text, check}]`），直接截断会把原始 JSON 摆到页面上。
 * 兼容旧数据的字符串数组与纯文本，超长截断。
 */
function doneWhenText(raw) {
  const list = typeof raw === 'string' ? decodeJson(raw, null) : raw;
  if (!Array.isArray(list)) return String(raw ?? '').slice(0, 200);
  return doneWhenTexts(list).join('；').slice(0, 200);
}

/**
 * 某个来源的存量与最后更新时间。
 * source.global=true 表示这一层是跨项目的（L7），不按 project_id 过滤。
 */
function countSource(db, projectId, source) {
  const join = source.join ? ` ${source.join}` : '';
  const scopeSql = source.global ? '1 = 1' : `${source.projectColumn || 'project_id'} = ?`;
  const params = source.global ? [] : [projectId];
  const where = source.where ? ` AND ${source.where}` : '';
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n, MAX(${source.time}) AS last_at
       FROM ${source.table}${join}
       WHERE ${scopeSql}${where}`,
    )
    .get(...params);
  return { count: Number(row?.n ?? 0), last_at: row?.last_at ?? null };
}

/** 单层在 Center 里的存量与最后更新时间。 */
function layerStats(db, projectId, layerId) {
  const source = LAYER_SOURCES[layerId];
  if (!source || source.external) {
    return {
      manageable: false,
      count: null,
      last_updated: null,
      parts: [],
      note: source?.external ?? '',
    };
  }
  const parts = source.sources.map((one) => ({
    label: one.label,
    ...countSource(db, projectId, one),
  }));
  const count = parts.reduce((sum, one) => sum + one.count, 0);
  const lastUpdated = parts
    .map((one) => one.last_at)
    .filter(Boolean)
    .sort()
    .pop() ?? null;
  return { manageable: true, count, last_updated: lastUpdated, parts, note: '' };
}

/** 每层的缺口数：领域层看材料、领域主干与领域知识的来源/理由缺口，权威层用统一健康口径。 */
function layerGaps(db, projectId, layerId, healthGaps) {
  if (layerId === 'domain') {
    const materials = db
      .prepare(
        `SELECT COUNT(*) AS n FROM materials
         WHERE project_id = ? AND (source_ref IS NULL OR TRIM(source_ref) = '')`,
      )
      .get(projectId);
    const trunk = db
      .prepare(
        `SELECT COUNT(*) AS n FROM trunk_items
         WHERE project_id = ? AND status = 'active'
           AND kind IN ('business_rule', 'capability')
           AND (rationale IS NULL OR TRIM(rationale) = '')`,
      )
      .get(projectId);
    // 领域知识：没有依据（rationale）或没有来源引用（source_refs 为空数组）都算缺口。
    // 可见范围同读取口径：本项目 + 跨项目的 team / industry 行业知识都算（dmem_ec91c2f9）。
    const knowledge = db
      .prepare(
        `SELECT COUNT(*) AS n FROM domain_knowledge
         WHERE (project_id = ? OR scope IN ('team', 'industry')) AND status = 'active'
           AND (rationale IS NULL OR TRIM(rationale) = ''
                OR source_refs IS NULL OR TRIM(source_refs) IN ('', '[]'))`,
      )
      .get(projectId);
    return Number(materials?.n ?? 0) + Number(trunk?.n ?? 0) + Number(knowledge?.n ?? 0);
  }
  if (layerId === 'authority') return healthGaps.length;
  if (layerId === 'experience') {
    const row = db
      .prepare(`SELECT COUNT(*) AS n FROM experiences WHERE project_id = ? AND status = 'active'`)
      .get(projectId);
    return Number(row?.n ?? 0);
  }
  return 0;
}

/** 读取项目的分层保留策略。 */
export function getMemoryPolicy(db, projectId) {
  return db
    .prepare('SELECT * FROM project_memory_policy WHERE project_id = ? ORDER BY layer_id')
    .all(projectId);
}

/**
 * 记忆分层总览：每层存量、最后更新、缺口数、保留策略、能不能在 Center 里管。
 * @returns {{profile: string, generated_at: string, layers: object[], totals: object}}
 */
export function buildMemoryOverview(db, { project_id: projectId } = {}) {
  if (!projectId) throw codedError('MEMORY_PROJECT_REQUIRED', '需要 project_id', 400);
  const registry = readMemoryRegistry();
  const health = buildMemoryHealth(db, { project_id: projectId });
  const policy = getMemoryPolicy(db, projectId);
  const policyByLayer = new Map(policy.map((row) => [row.layer_id, row]));

  const layers = (registry.layers || []).map((layer) => {
    const stats = layerStats(db, projectId, layer.id);
    const override = policyByLayer.get(layer.id) ?? null;
    return {
      id: layer.id,
      label: layer.label,
      order: layer.order,
      kind: layer.kind,
      storage: layer.storage,
      retention: override?.retention || layer.retention || '',
      retention_source: override ? 'project' : 'registry',
      archive_after_days: override?.archive_after_days ?? null,
      keep_count: override?.keep_count ?? null,
      note: override?.note || '',
      ...stats,
      gaps: layerGaps(db, projectId, layer.id, health.gaps || []),
    };
  });

  const manageable = layers.filter((one) => one.manageable);
  return {
    profile: registry.profile ?? 'default',
    generated_at: nowIso(),
    layers,
    totals: {
      layers: layers.length,
      manageable_layers: manageable.length,
      items: manageable.reduce((sum, one) => sum + (one.count ?? 0), 0),
      gaps: layers.reduce((sum, one) => sum + (one.gaps ?? 0), 0),
      external_layers: layers.length - manageable.length,
    },
    health: {
      gaps_total: health.gaps_total ?? 0,
      quality: health.quality ?? {},
    },
  };
}

/** 写入（覆盖）某一层在本项目的保留策略。 */
export function setMemoryPolicy(db, projectId, layerId, input = {}) {
  if (!projectId) throw codedError('MEMORY_PROJECT_REQUIRED', '需要 project_id', 400);
  if (!layerId) throw codedError('MEMORY_LAYER_REQUIRED', '需要 layer_id', 400);
  const retention = String(pick(input, 'retention') ?? '').trim();
  if (!retention) throw codedError('MEMORY_RETENTION_REQUIRED', '需要 retention（保留策略）', 400);
  const archiveAfterDays = pick(input, 'archive_after_days', 'archiveAfterDays');
  const keepCount = pick(input, 'keep_count', 'keepCount');
  db.prepare(
    `INSERT INTO project_memory_policy
       (project_id, layer_id, retention, archive_after_days, keep_count, note, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (project_id, layer_id) DO UPDATE SET
       retention = excluded.retention,
       archive_after_days = excluded.archive_after_days,
       keep_count = excluded.keep_count,
       note = excluded.note,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`,
  ).run(
    projectId,
    layerId,
    retention,
    archiveAfterDays == null || archiveAfterDays === '' ? null : Number(archiveAfterDays),
    keepCount == null || keepCount === '' ? null : Number(keepCount),
    pick(input, 'note') ?? null,
    pick(input, 'updated_by', 'updatedBy') ?? null,
    nowIso(),
  );
  return getMemoryPolicy(db, projectId).find((row) => row.layer_id === layerId) ?? null;
}

/**
 * 补理由 / 补来源：记忆缺口的「一键补」。
 * 只对 Center 持有的记录开放；改的是元数据，不改状态。
 */
export function fillMemoryGap(db, input = {}) {
  const itemId = pick(input, 'item_id', 'itemId');
  if (!itemId) throw codedError('MEMORY_ITEM_REQUIRED', '需要 item_id', 400);
  const item = db.prepare('SELECT * FROM trunk_items WHERE item_id = ?').get(itemId);
  if (!item) throw codedError('TRUNK_ITEM_NOT_FOUND', `主干条目不存在：${itemId}`, 404);
  const rationale = pick(input, 'rationale');
  const sourceRefs = pick(input, 'source_refs', 'sourceRefs');
  const nextRationale = rationale == null ? item.rationale : String(rationale).trim();
  const nextSources = sourceRefs == null
    ? decodeJson(item.source_refs, [])
    : (Array.isArray(sourceRefs)
      ? sourceRefs
      : String(sourceRefs).split(/[\s,，、]+/).filter(Boolean));
  if (!nextRationale && !nextSources.length) {
    throw codedError('MEMORY_GAP_EMPTY', '理由与来源至少要填一项', 400);
  }
  db.prepare('UPDATE trunk_items SET rationale = ?, source_refs = ? WHERE item_id = ?').run(
    nextRationale,
    JSON.stringify(nextSources),
    itemId,
  );
  appendEvent(db, {
    project_id: item.project_id,
    object_type: 'trunk_item',
    object_id: itemId,
    event_type: 'trunk_item.memory_filled',
    actor: pick(input, 'actor', 'by') ?? null,
    reason: '补齐记忆缺口（理由/来源）',
    refs: nextSources,
  });
  return getTrunkItem(db, itemId);
}

/** 标记过期：主干条目 superseded（保留历史，不再作为当前上下文）。 */
export function supersedeMemoryItem(db, input = {}) {
  const itemId = pick(input, 'item_id', 'itemId');
  if (!itemId) throw codedError('MEMORY_ITEM_REQUIRED', '需要 item_id', 400);
  const item = db.prepare('SELECT * FROM trunk_items WHERE item_id = ?').get(itemId);
  if (!item) throw codedError('TRUNK_ITEM_NOT_FOUND', `主干条目不存在：${itemId}`, 404);
  if (item.status === 'superseded') return item;
  if (item.status === 'retired') {
    throw codedError('MEMORY_ITEM_RETIRED', '已退役的条目不能再标记 superseded', 409);
  }
  const supersededBy = pick(input, 'superseded_by', 'supersededBy') ?? null;
  db.prepare(
    `UPDATE trunk_items SET status = 'superseded', superseded_by = ?, valid_until = ? WHERE item_id = ?`,
  ).run(supersededBy, nowIso(), itemId);
  appendEvent(db, {
    project_id: item.project_id,
    object_type: 'trunk_item',
    object_id: itemId,
    event_type: 'trunk_item.superseded',
    actor: pick(input, 'actor', 'by') ?? null,
    reason: pick(input, 'reason') || '标记为已被替代',
    refs: supersededBy ? [supersededBy] : [],
  });
  return getTrunkItem(db, itemId);
}

/** 导出项目记忆（Center 持有的层）：主干 / 约定 / 制品 / 决定 / 需求 / 任务 / 材料 / 反馈。 */
export function exportMemory(db, projectId) {
  if (!projectId) throw codedError('MEMORY_PROJECT_REQUIRED', '需要 project_id', 400);
  const all = (sql, ...params) => db.prepare(sql).all(...params);
  return {
    exported_at: nowIso(),
    project_id: projectId,
    layers: {
      domain: {
        materials: all('SELECT * FROM materials WHERE project_id = ?', projectId),
        domain_trunk: all(
          `SELECT * FROM trunk_items
           WHERE project_id = ? AND kind IN ('business_rule', 'capability')`,
          projectId,
        ),
        domain_knowledge: all(`SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge WHERE project_id = ?`, projectId),
      },
      authority: {
        trunk_items: all('SELECT * FROM trunk_items WHERE project_id = ?', projectId),
        convention_packs: all('SELECT * FROM convention_packs WHERE project_id = ?', projectId),
        artifacts: all('SELECT * FROM artifacts WHERE project_id = ?', projectId),
        requirements: all('SELECT * FROM requirements WHERE project_id = ?', projectId),
        tasks: all('SELECT * FROM tasks WHERE project_id = ?', projectId),
        decisions: all(
          `SELECT d.* FROM decisions d
           JOIN requirements r ON r.requirement_id = d.requirement_id
           WHERE r.project_id = ?`,
          projectId,
        ),
      },
      experience: {
        feedback_items: all('SELECT * FROM feedback_items WHERE project_id = ?', projectId),
      },
      shared: {
        team_convention_packs: all(
          `SELECT * FROM convention_packs WHERE project_id = ? AND scope = 'team'`,
          projectId,
        ),
      },
    },
    policy: getMemoryPolicy(db, projectId),
  };
}

/**
 * 批量归档：按层把超过 archive_after_days 的 active 主干条目标记 superseded。
 * dry_run=true 只返回将要处理的条目，不写库。
 */
export function archiveMemory(db, input = {}) {
  const projectId = pick(input, 'project_id', 'projectId');
  if (!projectId) throw codedError('MEMORY_PROJECT_REQUIRED', '需要 project_id', 400);
  const layerId = pick(input, 'layer_id', 'layerId') || 'authority';
  const policy = getMemoryPolicy(db, projectId).find((row) => row.layer_id === layerId);
  const days = Number(policy?.archive_after_days ?? 0);
  if (!days || days <= 0) {
    throw codedError('MEMORY_POLICY_MISSING', '该层没有设置归档天数，先在保留策略里配', 409);
  }
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const rows = db
    .prepare(
      `SELECT * FROM trunk_items
       WHERE project_id = ? AND status = 'active' AND created_at < ?
       ORDER BY created_at ASC`,
    )
    .all(projectId, cutoff);
  if (pick(input, 'dry_run', 'dryRun')) {
    return { dry_run: true, layer_id: layerId, days, cutoff, matched: rows.length, items: rows };
  }
  for (const row of rows) {
    supersedeMemoryItem(db, {
      item_id: row.item_id,
      reason: `按保留策略归档：超过 ${days} 天未更新`,
    });
  }
  return { dry_run: false, layer_id: layerId, days, cutoff, archived: rows.length, items: rows };
}

/**
 * 跨记忆检索：一次查全部记忆来源，按层归类。
 * 用途：记忆域「总览」页的查询框——想找什么直接搜，不用先知道它在哪一层。
 */
export function searchMemory(db, input = {}) {
  const keyword = String(pick(input, 'q', 'keyword') ?? '').trim();
  const projectId = pick(input, 'project_id', 'projectId') ?? null;
  const layer = pick(input, 'layer') ?? '';
  const scope = String(pick(input, 'scope') ?? '')
    .split(',').map((one) => one.trim()).filter(Boolean);
  const topic = pick(input, 'topic') ?? '';
  const limit = Math.min(Number(pick(input, 'limit') ?? 30) || 30, 100);
  if (!keyword) return { query: '', total: 0, items: [] };

  const like = `%${keyword}%`;
  const projectSql = projectId ? ' AND project_id = ?' : '';
  const projectParams = projectId ? [projectId] : [];
  // L4 领域知识：project_id 只是归属，team / industry 对任何项目可读（dmem_ec91c2f9）。
  const domainScopeSql = projectId ? " AND (project_id = ? OR scope IN ('team', 'industry'))" : '';
  const domainScopeParams = projectId ? [projectId] : [];
  const scopeSql = scope.length > 0 ? ` AND scope IN (${scope.map(() => '?').join(', ')})` : '';
  const topicSql = topic ? ' AND topic = ?' : '';
  const topicParams = topic ? [String(topic)] : [];
  const items = [];

  const push = (rows, mapper) => {
    for (const row of rows) items.push(mapper(row));
  };

  // L4/L5 主干条目
  if (!layer || layer === 'authority' || layer === 'domain') {
    push(
      db.prepare(
        `SELECT * FROM trunk_items
         WHERE (statement LIKE ? OR rationale LIKE ?)${projectSql}${topicSql}${scopeSql}
         ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                  created_at DESC LIMIT ?`,
      ).all(like, like, ...projectParams, ...topicParams, ...scope, limit),
      (row) => ({
        layer: row.kind === 'business_rule' || row.kind === 'capability' ? 'domain' : 'authority',
        type: 'trunk_item',
        type_label: '主干条目',
        id: row.item_id,
        title: row.statement,
        snippet: String(row.rationale || '').slice(0, 200),
        status: row.status,
        scope: row.scope,
        topic: row.topic,
        granularity: row.granularity,
        project_id: row.project_id,
        updated_at: row.created_at,
        href: `/sap-cloud/project/goals-consensus/consensus?project_id=${row.project_id}&item=${row.item_id}`,
      }),
    );
  }

  // L4 材料
  if (!layer || layer === 'domain') {
    push(
      db.prepare(
        `SELECT * FROM materials
         WHERE (title LIKE ? OR content LIKE ? OR source_ref LIKE ?)${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(like, like, like, ...projectParams, limit),
      (row) => ({
        layer: 'domain',
        type: 'material',
        type_label: '材料',
        id: row.material_id,
        title: row.title,
        snippet: String(row.content || '').slice(0, 200),
        status: '',
        project_id: row.project_id,
        updated_at: row.created_at,
        href: `/sap-cloud/project/design/materials?project_id=${row.project_id}`,
      }),
    );
    // L4 领域知识：行业标准、术语、业务规则、典型流程、硬约束
    push(
      db.prepare(
        `SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge
         WHERE (topic LIKE ? OR statement LIKE ? OR rationale LIKE ?)
           AND status = 'active'${domainScopeSql}${topicSql}${scopeSql}
         ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                  created_at DESC LIMIT ?`,
      ).all(like, like, like, ...domainScopeParams, ...topicParams, ...scope, limit),
      (row) => ({
        layer: 'domain',
        type: 'domain_knowledge',
        type_label: DOMAIN_KIND_TEXT[row.kind] || row.kind,
        id: row.knowledge_id,
        title: row.statement,
        snippet: String(row.rationale || '').slice(0, 200),
        status: row.status,
        scope: row.scope,
        topic: row.topic,
        granularity: 'topic',
        project_id: row.project_id,
        updated_at: row.updated_at,
        href: `/sap-cloud/project/memory/domain?project_id=${row.project_id}`,
      }),
    );
  }

  // L5 需求 / 决定 / 任务
  if (!layer || layer === 'authority') {
    push(
      db.prepare(
        `SELECT * FROM requirements
         WHERE (raw_text LIKE ? OR claimed_reason LIKE ?)${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(like, like, ...projectParams, limit),
      (row) => ({
        layer: 'authority',
        type: 'requirement',
        type_label: '需求',
        id: row.requirement_id,
        title: row.raw_text,
        snippet: String(row.claimed_reason || '').slice(0, 200),
        status: row.status,
        project_id: row.project_id,
        updated_at: row.created_at,
        href: `/sap-cloud/project/requirements/detail/${row.requirement_id}?project_id=${row.project_id}`,
      }),
    );
    push(
      db.prepare(
        `SELECT d.*, r.project_id AS project_id FROM decisions d
         JOIN requirements r ON r.requirement_id = d.requirement_id
         WHERE (d.reason LIKE ? OR d.conclusion LIKE ?)${projectSql ? ' AND r.project_id = ?' : ''}
         ORDER BY d.created_at DESC LIMIT ?`,
      ).all(like, like, ...projectParams, limit),
      (row) => ({
        layer: 'authority',
        type: 'decision',
        type_label: '决定',
        id: row.decision_id,
        title: row.conclusion,
        snippet: String(row.reason || '').slice(0, 200),
        status: '',
        project_id: row.project_id,
        updated_at: row.created_at,
        href: `/sap-cloud/project/requirements/queue?project_id=${row.project_id}`,
      }),
    );
    push(
      db.prepare(
        `SELECT * FROM tasks
         WHERE (purpose LIKE ? OR done_when LIKE ?)${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(like, like, ...projectParams, limit),
      (row) => ({
        layer: 'authority',
        type: 'task',
        type_label: '任务',
        id: row.task_id,
        title: row.purpose,
        snippet: doneWhenText(row.done_when),
        status: row.status,
        project_id: row.project_id,
        updated_at: row.updated_at || row.created_at,
        href: `/sap-cloud/project/execution/task-detail/${row.task_id}?project_id=${row.project_id}`,
      }),
    );
  }

  // L6 反馈
  if (!layer || layer === 'experience') {
    push(
      db.prepare(
        `SELECT * FROM feedback_items
         WHERE (title LIKE ? OR body LIKE ?)${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(like, like, ...projectParams, limit),
      (row) => ({
        layer: 'experience',
        type: 'feedback',
        type_label: '反馈',
        id: row.feedback_id,
        title: row.title,
        snippet: String(row.body || '').slice(0, 200),
        status: row.status,
        project_id: row.project_id,
        updated_at: row.updated_at || row.created_at,
        href: `/sap-cloud/feedback?project_id=${row.project_id}`,
      }),
    );
  }

  // L5 约定包（L7 的团队约定在下面单独查，避免项目约定包混进共享层）
  if (!layer || layer === 'authority') {
    push(
      db.prepare(
        `SELECT * FROM convention_packs
         WHERE (name LIKE ? OR description LIKE ? OR rules LIKE ?)${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(like, like, like, ...projectParams, limit),
      (row) => ({
        layer: row.scope === 'team' ? 'shared' : 'authority',
        type: 'convention_pack',
        type_label: row.scope === 'team' ? '团队约定' : '约定包',
        id: row.pack_id,
        title: row.name,
        snippet: String(row.description || row.rules || '').slice(0, 200),
        status: row.status,
        project_id: row.project_id,
        updated_at: row.created_at,
        href: row.scope === 'team'
          ? '/sap-cloud/platform/consensus'
          : `/sap-cloud/project/design/contracts?project_id=${row.project_id}`,
      }),
    );
  }

  // L7 跨项目共享：团队约定包 + 共享经验（experiences 里 scope 非 project 的）。
  // 两个来源都跨项目，不按 project_id 过滤。
  if (layer === 'shared') {
    push(
      db.prepare(
        `SELECT * FROM convention_packs
         WHERE scope = 'team' AND (name LIKE ? OR description LIKE ? OR rules LIKE ?)
         ORDER BY created_at DESC LIMIT ?`,
      ).all(like, like, like, limit),
      (row) => ({
        layer: 'shared',
        type: 'convention_pack',
        type_label: '团队约定',
        id: row.pack_id,
        title: row.name,
        snippet: String(row.description || row.rules || '').slice(0, 200),
        status: row.status,
        scope: row.scope,
        project_id: row.project_id,
        updated_at: row.created_at,
        href: '/sap-cloud/platform/consensus',
      }),
    );
    push(
      db.prepare(
        `SELECT * FROM experiences
         WHERE (title LIKE ? OR lesson LIKE ? OR exploration LIKE ?)
           AND scope != 'project' AND status NOT IN ('retired')
         ORDER BY updated_at DESC LIMIT ?`,
      ).all(like, like, like, limit),
      (row) => ({
        layer: 'shared',
        type: 'experience',
        type_label: EXPERIENCE_CATEGORY_TEXT[row.category] || row.category,
        id: row.experience_id,
        title: row.title,
        snippet: String(row.lesson || row.exploration || '').slice(0, 200),
        status: row.status,
        scope: row.scope,
        project_id: row.project_id,
        updated_at: row.updated_at || row.created_at,
        href: `/sap-cloud/project/memory/experience?project_id=${row.project_id}`,
      }),
    );
  }

  const sorted = items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  return {
    query: keyword,
    layer: layer || 'all',
    total: sorted.length,
    items: sorted.slice(0, limit),
  };
}

/** 平台侧：跨项目记忆统计（每层总量 + 覆盖项目数）。 */
export function buildPlatformMemoryOverview(db) {
  const projects = db.prepare('SELECT project_id, name FROM projects ORDER BY created_at').all();
  // 每个项目只算一次总览，再汇总到层
  const overviews = projects.map((project) => ({
    project,
    overview: buildMemoryOverview(db, { project_id: project.project_id }),
  }));
  const perProject = overviews.map(({ project, overview }) => ({
    project_id: project.project_id,
    name: project.name,
    ...overview.totals,
  }));
  const layers = (readMemoryRegistry().layers || []).map((layer) => {
    // 跨项目层（L7）：内容不随项目变，按项目累加会把同一批内容重复计数，只取一次
    if (layer.cross_project) {
      const row = overviews[0]?.overview.layers.find((one) => one.id === layer.id) ?? null;
      const manageable = Boolean(row?.manageable);
      const items = manageable ? (row.count ?? 0) : 0;
      return {
        id: layer.id,
        label: layer.label,
        storage: layer.storage,
        retention: layer.retention,
        items,
        gaps: manageable ? (row.gaps ?? 0) : 0,
        covered_projects: items > 0 ? projects.length : 0,
      };
    }
    let items = 0;
    let gaps = 0;
    let covered = 0;
    for (const { overview } of overviews) {
      const row = overview.layers.find((one) => one.id === layer.id);
      if (!row) continue;
      if (row.manageable) {
        items += row.count ?? 0;
        gaps += row.gaps ?? 0;
        if ((row.count ?? 0) > 0) covered += 1;
      }
    }
    return {
      id: layer.id,
      label: layer.label,
      storage: layer.storage,
      retention: layer.retention,
      items,
      gaps,
      covered_projects: covered,
    };
  });
  return {
    generated_at: nowIso(),
    projects: perProject,
    layers,
    totals: {
      projects: projects.length,
      layers: layers.length,
      items: layers.reduce((sum, one) => sum + one.items, 0),
      gaps: layers.reduce((sum, one) => sum + one.gaps, 0),
    },
  };
}

/** 单层的内容清单：记忆域按层分子域时，每个子域列自己那一层的东西。 */
export function listLayerItems(db, input = {}) {
  const layerId = String(pick(input, 'layer', 'layer_id') ?? '').trim();
  const projectId = pick(input, 'project_id', 'projectId') ?? null;
  // 页面浏览用：给到 200，别让 77 张表只显示前 50 条
  const limit = Math.min(Number(pick(input, 'limit') ?? 200) || 200, 500);
  const projectSql = projectId ? ' AND project_id = ?' : '';
  const projectParams = projectId ? [projectId] : [];
  // L4 领域知识：project_id 只是归属，team / industry 对任何项目可读（dmem_ec91c2f9）。
  const domainScopeSql = projectId ? " AND (project_id = ? OR scope IN ('team', 'industry'))" : '';
  const domainScopeParams = projectId ? [projectId] : [];
  const items = [];

  const add = (rows, mapper) => {
    for (const row of rows) items.push(mapper(row));
  };

  if (layerId === 'domain') {
    add(
      db.prepare(
        `SELECT * FROM materials WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'material', type_label: '材料', id: row.material_id, title: row.title,
        snippet: String(row.content || '').slice(0, 200), status: '',
        scope: 'project', topic: null, granularity: 'topic',
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/design/materials?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM trunk_items
         WHERE kind IN ('business_rule', 'capability', 'data_contract')
           AND granularity IN ('topic', 'table', 'rule')
           AND status NOT IN ('retired', 'superseded')${projectSql}
         ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                  created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'trunk_item', type_label: '领域主干', id: row.item_id, title: row.statement,
        snippet: String(row.rationale || '').slice(0, 200), status: row.status,
        scope: row.scope, topic: row.topic, granularity: row.granularity,
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/goals-consensus/consensus?project_id=${row.project_id}`,
      }),
    );
    // L4 领域知识：行业标准、术语、业务规则、典型流程、硬约束（独立于 L5 主干）
    add(
      db.prepare(
        `SELECT ${KNOWLEDGE_COLS} FROM domain_knowledge
         WHERE status NOT IN ('retired', 'superseded')${domainScopeSql}
         ORDER BY CASE scope WHEN 'project' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
                  created_at DESC LIMIT ?`,
      ).all(...domainScopeParams, limit),
      (row) => ({
        type: 'domain_knowledge', type_label: DOMAIN_KIND_TEXT[row.kind] || row.kind,
        id: row.knowledge_id, title: row.statement,
        snippet: String(row.rationale || '').slice(0, 200), status: row.status,
        scope: row.scope, topic: row.topic, granularity: 'topic',
        project_id: row.project_id, updated_at: row.updated_at,
        href: `/sap-cloud/project/memory/domain?project_id=${row.project_id}`,
      }),
    );
  }

  if (layerId === 'authority') {
    add(
      db.prepare(
        `SELECT * FROM trunk_items
         WHERE granularity NOT IN ('topic', 'table', 'rule', 'experience')
           AND status NOT IN ('retired', 'superseded')${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'trunk_item', type_label: '主干条目', id: row.item_id, title: row.statement,
        snippet: String(row.rationale || '').slice(0, 200), status: row.status,
        scope: row.scope, topic: row.topic, granularity: row.granularity,
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/goals-consensus/trunk?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM requirements WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'requirement', type_label: '需求', id: row.requirement_id, title: row.raw_text,
        snippet: String(row.claimed_reason || '').slice(0, 200), status: row.status,
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/requirements/detail/${row.requirement_id}?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT d.*, r.project_id AS project_id FROM decisions d
         JOIN requirements r ON r.requirement_id = d.requirement_id
         WHERE 1 = 1${projectSql ? ' AND r.project_id = ?' : ''}
         ORDER BY d.created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'decision', type_label: '决定', id: row.decision_id, title: row.conclusion,
        snippet: String(row.reason || '').slice(0, 200), status: '',
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/requirements/queue?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM tasks WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'task', type_label: '任务', id: row.task_id, title: row.purpose,
        snippet: doneWhenText(row.done_when), status: row.status,
        project_id: row.project_id, updated_at: row.updated_at || row.created_at,
        href: `/sap-cloud/project/execution/task-detail/${row.task_id}?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM artifacts WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'artifact', type_label: '制品', id: row.artifact_id, title: row.name,
        snippet: `${row.type} v${row.version}`, status: row.status,
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/design/contracts?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM convention_packs WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'convention_pack', type_label: '约定包', id: row.pack_id, title: row.name,
        snippet: String(row.description || '').slice(0, 200), status: row.status,
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/design/contracts?project_id=${row.project_id}`,
      }),
    );
  }

  if (layerId === 'experience') {
    // L6 项目经验：读 experiences 表（不是 trunk_items 的 granularity='experience'）
    add(
      db.prepare(
        `SELECT * FROM experiences WHERE status NOT IN ('retired')${projectSql}
         ORDER BY recall_count DESC, created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'experience', type_label: EXPERIENCE_CATEGORY_TEXT[row.category] || row.category,
        id: row.experience_id,
        title: row.title,
        snippet: String(row.lesson || '').slice(0, 200),
        status: row.is_stale ? 'stale' : row.status,
        scope: row.scope,
        recall_count: row.recall_count ?? 0,
        project_id: row.project_id,
        updated_at: row.updated_at || row.created_at,
        href: `/sap-cloud/project/memory/experience?project_id=${row.project_id}`,
      }),
    );
  }

  if (layerId === 'shared') {
    // L7 跨项目共享 = 团队约定包 + 共享经验（experiences 里 scope 非 project 的）。
    // 两个来源都跨项目，不按 project_id 过滤：团队包本来就没有 project_id，
    // 共享经验是别的/所有项目都适用的，只算当前项目会漏掉大部分。
    add(
      db.prepare(
        `SELECT * FROM convention_packs WHERE scope = 'team'
         ORDER BY created_at DESC LIMIT ?`,
      ).all(limit),
      (row) => ({
        type: 'convention_pack', type_label: '团队约定', id: row.pack_id, title: row.name,
        snippet: String(row.description || '').slice(0, 200), status: row.status,
        scope: row.scope, project_id: row.project_id, updated_at: row.created_at,
        href: '/sap-cloud/platform/consensus',
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM experiences
         WHERE scope != 'project' AND status NOT IN ('retired')
         ORDER BY updated_at DESC LIMIT ?`,
      ).all(limit),
      (row) => ({
        type: 'experience',
        type_label: EXPERIENCE_CATEGORY_TEXT[row.category] || row.category,
        id: row.experience_id, title: row.title,
        snippet: String(row.lesson || '').slice(0, 200), status: row.status,
        scope: row.scope, recall_count: row.recall_count ?? 0,
        project_id: row.project_id, updated_at: row.updated_at || row.created_at,
        href: `/sap-cloud/project/memory/experience?project_id=${row.project_id}`,
      }),
    );
  }

  if (layerId === 'evidence') {
    add(
      db.prepare(
        `SELECT * FROM events WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'event', type_label: '事件', id: row.event_id, title: row.event_type,
        snippet: `${row.object_type ?? ''} ${row.object_id ?? ''}`.trim(), status: '',
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/overview/timeline?project_id=${row.project_id}`,
      }),
    );
    add(
      db.prepare(
        `SELECT * FROM project_repositories WHERE 1 = 1${projectSql}
         ORDER BY created_at DESC LIMIT ?`,
      ).all(...projectParams, limit),
      (row) => ({
        type: 'repository', type_label: '代码仓库', id: row.repository_id, title: row.name,
        snippet: String(row.url || row.local_path || '').slice(0, 200), status: row.status,
        project_id: row.project_id, updated_at: row.created_at,
        href: `/sap-cloud/project/goals-consensus/repositories?project_id=${row.project_id}`,
      }),
    );
  }

  const sorted = items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  const registryLayer = (readMemoryRegistry().layers || []).find((one) => one.id === layerId) ?? null;
  return {
    layer: layerId,
    label: registryLayer?.label ?? layerId,
    storage: registryLayer?.storage ?? '',
    definition: registryLayer ?? null,
    total: sorted.length,
    items: sorted.slice(0, limit),
  };
}
