// Center 数据库连接与迁移（T7 归置）。
//
// 本文件只负责三件事：打开连接、执行迁移、重置。
// 建表来源是 schema.sql（唯一事实来源），方言差异由 dialect.mjs / schema-translate.mjs 处理。
//
// 三库兼容的关键约定：
//   · 迁移里的「判断现状」一律走方言接口（listColumns / findCheckConstraint / listTables），
//     不再直接查 sqlite_master 或 PRAGMA —— 那是 SQLite 专有。
//   · 需要改表结构时优先用标准 ALTER TABLE；只有 SQLite 不支持的（改 CHECK 约束）
//     才走方言自己的重建实现。
//   · 迁移必须幂等：同一个库反复执行不报错、不重复加列、不重复建约束。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDialect, createDialectAsync, createSyncDialect, parseDbConfig } from './dialect.mjs';
import { schemaStatements, findReservedWords } from './schema-translate.mjs';
import { nowIso } from './json.mjs';
import { PLATFORM_PROJECT_ID, PLATFORM_PROJECT_NAME, ensurePlatformProject } from './platform-project.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(HERE, 'schema.sql');

/** 默认数据库文件：center/data/center.db */

// reset() 按依赖倒序删表；表名硬编码以避免解析 SQL 文本。
const TABLES = [
  'feedback_items',
  'judgment_points',
  'question_comments',
  'questions',
  'diagrams',
  'notification_prefs',
  'notifications',
  'outbox_subscriptions',
  'outbox',
  'command_ledger',
  'task_fact_links',
  'external_facts',
  'project_repositories',
  'material_extractions',
  'materials',
  'actor_capabilities',
  'project_members',
  'delegations',
  'actor_credentials',
  'actors',
  'artifacts',
  'definition_events',
  'workflow_templates',
  'convention_packs',
  'ai_suggestions',
  'impact_items',
  'trunk_changes',
  'reviews',
  'submission_comments',
  'submissions',
  'claims',
  'tasks',
  'decisions',
  'assessments',
  'requirements',
  'trunk_items',
  'events',
  'project_glossary',
  'project_models',
  'projects',
];

/** 读 schema.sql；缓存起来，避免每次迁移都读盘。 */
let cachedSchema = null;
function readSchema() {
  if (!cachedSchema) cachedSchema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  return cachedSchema;
}

/**
 * 把「本库有哪些可选列」记在 db.features 上，供业务层同步判断。
 * 为什么要缓存：业务 SQL 需要知道某列是否存在（如 projects.review_sla_hours），
 * 但每次查询都去问元数据会把请求路径拖慢，而且异步方言下没法在同步函数里查。
 * 迁移是唯一会改表结构的地方，所以在这里记一次就够了。
 * @param {object} db 方言实例
 * @param {Record<string, string[]>} columns 表名 → 列名（同步方言直接给，异步方言已 await）
 */
function applyFeatures(db, columns) {
  db.features = {
    ...(db.features ?? {}),
    review_sla_hours: (columns.projects ?? []).includes('review_sla_hours'),
  };
  return db;
}

/**
 * 补齐旧库缺失的列（T1 → T2 增量）。仅新增可空列，不改动已有数据。
 * schema.sql 仍是唯一建表来源，这里只处理已存在的安全阀。
 * 同步版本：PG 走 sync-bridge 时用。
 */
function ensureColumn(db, table, column, definition) {
  const columns = db.listColumns(table);
  if (!columns.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/** 补齐旧库缺失的列（异步版本：PostgreSQL）。 */
async function ensureColumnAsync(db, table, column, definition) {
  const columns = await db.listColumns(table);
  if (!columns.includes(column)) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/**
 * 列改名（旧库安全阀）。
 *
 * 背景：`settings.key` / `actor_capabilities.key` 在 MySQL 上是保留字，
 * schema.sql 已改名（`setting_key` / `capability_key`），但已存在的旧库不会重建表，
 * 所以这里检测旧列名并就地改名，保证三库行为一致。
 *
 * 必须在建表之前调用：schema.sql 里依赖新列名的索引（如 idx_capabilities_key）
 * 在旧库上会因「no such column」而失败。
 * @param {object} db 方言实例
 * @param {string} table
 * @param {string} from 旧列名
 * @param {string} to 新列名
 */
function renameColumnIfNeeded(db, table, from, to) {
  if (!db.listTables().includes(table)) return;
  const columns = db.listColumns(table);
  if (!columns.includes(from) || columns.includes(to)) return;
  db.exec(`ALTER TABLE ${table} RENAME COLUMN ${from} TO ${to}`);
  db.migrationLog?.push(`${table}.${from} → ${to}（避开 MySQL 保留字）`);
}

/** 列改名（异步版本：PostgreSQL）。 */
async function renameColumnIfNeededAsync(db, table, from, to) {
  if (!(await db.listTables()).includes(table)) return;
  const columns = await db.listColumns(table);
  if (!columns.includes(from) || columns.includes(to)) return;
  await db.exec(`ALTER TABLE ${table} RENAME COLUMN ${from} TO ${to}`);
  db.migrationLog?.push(`${table}.${from} → ${to}（避开 MySQL 保留字）`);
}

/** 旧库列改名清单：必须在建表之前执行。 */
const COLUMN_RENAMES = [
  ['settings', 'key', 'setting_key'],
  ['actor_capabilities', 'key', 'capability_key'],
];

/** 改 CHECK 约束取值（异步版本：PostgreSQL）。 */
async function ensureCheckValuesAsync(db, table, column, values, label) {
  if (await db.checkConstraintHas(table, column, values)) return;
  const existing = await db.findCheckConstraint(table, column);
  if (existing) await db.dropCheckConstraint(table, existing);
  await db.addCheckConstraint(table, column, values);
  if (label) db.migrationLog?.push(`${label}：重建 ${table}.${column} 的 CHECK 约束`);
}

/** claims 角色/租约字段（异步版本：PostgreSQL）。 */
async function ensureClaimLeaseColumnsAsync(db) {
  const columns = await db.listColumns('claims');
  const additions = [
    ['actor_id', 'TEXT'],
    ['role', "TEXT NOT NULL DEFAULT 'owner'"],
    ['heartbeat_at', 'TEXT'],
    ['lease_expires_at', 'TEXT'],
    ['fencing_token', 'INTEGER NOT NULL DEFAULT 0'],
    ['attempt_no', 'INTEGER NOT NULL DEFAULT 1'],
    ['released_reason', 'TEXT'],
  ];
  for (const [column, definition] of additions) {
    if (!columns.includes(column)) await db.exec(`ALTER TABLE claims ADD COLUMN ${column} ${definition}`);
  }
  await db.prepare('UPDATE claims SET actor_id = worker_id WHERE actor_id IS NULL AND worker_id IS NOT NULL').run();
  await db.prepare('UPDATE claims SET fencing_token = 1 WHERE fencing_token = 0').run();
  const duplicates = await db.prepare(`SELECT task_id FROM claims WHERE status = 'active' AND role = 'owner'
    GROUP BY task_id HAVING COUNT(*) > 1`).all();
  for (const row of duplicates) {
    const keep = await db.prepare(`SELECT claim_id FROM claims WHERE task_id = ? AND status = 'active'
      AND role = 'owner' ORDER BY claimed_at ASC, claim_id ASC LIMIT 1`).get(row.task_id);
    if (!keep) continue;
    await db.prepare(`UPDATE claims SET status = 'expired', released_at = ?, released_reason = 'migration_dedupe'
      WHERE task_id = ? AND status = 'active' AND role = 'owner' AND claim_id != ?`)
      .run(new Date().toISOString(), row.task_id, keep.claim_id);
  }
  await db.defineIndex(`CREATE UNIQUE INDEX uq_claims_active_owner
    ON claims (task_id) WHERE status = 'active' AND role = 'owner'`);
}

/** 把「改 CHECK 约束取值」抽成一个动作：三库行为不同，由方言自己实现。 */
function ensureCheckValues(db, table, column, values, label) {
  if (db.checkConstraintHas(table, column, values)) return;
  // PG：先删旧约束再加新的。
  const existing = db.findCheckConstraint(table, column);
  if (existing) db.dropCheckConstraint(table, existing);
  db.addCheckConstraint(table, column, values);
  if (label) db.migrationLog?.push(`${label}：重建 ${table}.${column} 的 CHECK 约束`);
}

/**
 * ai_suggestions 的 kind 取值扩展：旧库只允许 assessment/task_plan/impact/contract_orchestration。
 * 现在要允许 judgment_split / memory_* / agent_draft。
 */
function ensureContractOrchestrationSuggestionKind(db) {
  const required = ['judgment_split', 'memory_brief', 'memory_lookup', 'memory_chat', 'agent_draft'];
  ensureCheckValues(db, 'ai_suggestions', 'kind', required, 'AI 建议类型扩展');
}

/**
 * 数据源类型扩展：http → http / sqlite / mysql / sqlserver / dm。
 */
function ensureDataSourceKinds(db) {
  ensureCheckValues(db, 'project_data_sources', 'kind',
    ['http', 'sqlite', 'mysql', 'sqlserver', 'dm'], '数据源类型扩展');
}

/**
 * 领域知识范围扩展：project / team / industry → 加上 platform（平台侧）。
 *
 * 平台侧指跨项目共享、由平台维护的资产：国家规范、通用工具经验（ArcGIS / QGIS）、
 * 平台自身约定。原来这些只能塞进 industry，语义不对（industry 是行业知识，不是归属）。
 */
function ensureTrunkScopeKinds(db) {
  ensureCheckValues(db, 'trunk_items', 'scope',
    ['platform', 'team', 'industry', 'project'], '领域知识范围扩展');
}

/**
 * definition_events 的 object_type 扩展：约定包/编排模板 → 加上身份事件。
 */
function ensureDefinitionEventTypes(db) {
  ensureCheckValues(db, 'definition_events', 'object_type',
    ['convention_pack', 'workflow_template', 'actor', 'credential', 'delegation', 'project_member'],
    '身份事件类型扩展');
}

/** P1：签署行记录操作者类型快照，历史数据不迁移。 */
const ACTOR_TYPE_COLUMNS = [
  ['decisions', 'confirmed_actor_type'],
  ['reviews', 'reviewer_actor_type'],
  ['trunk_items', 'confirmed_actor_type'],
  ['convention_packs', 'activated_actor_type'],
  ['artifacts', 'published_actor_type'],
  ['trunk_changes', 'confirmed_actor_type'],
];

/**
 * impact_items 并入契约来源：change_id 允许为空，并新增 source_type/source_id。
 *
 * 注意：重建必须保留 target_id——漏掉它会让登记影响项直接报错，且历史数据不可恢复。
 */
function ensureImpactSourceColumns(db) {
  const columns = db.listColumns('impact_items');
  const hasSource = columns.includes('source_type') && columns.includes('source_id');
  const hasTarget = columns.includes('target_id');
  if (hasSource && hasTarget) return;
  if (hasSource && !hasTarget) {
    db.exec('ALTER TABLE impact_items ADD COLUMN target_id TEXT');
    return;
  }

  // SQLite：重建表。列清单必须与 schema.sql 里的 impact_items 完全一致。
  const rebuild = `CREATE TABLE impact_items__rebuild (
      impact_item_id    TEXT PRIMARY KEY,
      change_id         TEXT REFERENCES trunk_changes (change_id),
      source_type       TEXT NOT NULL DEFAULT 'trunk_change'
                        CHECK (source_type IN ('trunk_change', 'artifact')),
      source_id         TEXT,
      target_type       TEXT NOT NULL
                        CHECK (target_type IN
                          ('task', 'submission', 'document', 'test', 'other')),
      target_id         TEXT,
      assessment_status TEXT NOT NULL DEFAULT 'to_check'
                        CHECK (assessment_status IN
                          ('to_check', 'affected', 'not_affected')),
      resolution        TEXT NOT NULL DEFAULT 'pending'
                        CHECK (resolution IN
                          ('continue', 'adjust', 'revalidate', 'obsolete', 'pending')),
      reason            TEXT,
      owner_id          TEXT,
      updated_at        TEXT NOT NULL,
      created_at        TEXT NOT NULL
    )`;
  // 旧库没有 source_type/source_id：按原语义补上——
  // source_type 默认 'trunk_change'，source_id 取原 change_id。
  const sourceExpr = columns.includes('source_type') ? 'source_type' : "'trunk_change'";
  const sourceIdExpr = columns.includes('source_id') ? 'source_id' : 'change_id';
  db.replaceTable('impact_items', rebuild, columns, { source_type: sourceExpr, source_id: sourceIdExpr });
}

/** impact_items 结构扩展（异步版本：PostgreSQL）。 */
async function ensureImpactSourceColumnsAsync(db) {
  const columns = await db.listColumns('impact_items');
  const hasSource = columns.includes('source_type') && columns.includes('source_id');
  const hasTarget = columns.includes('target_id');
  if (hasSource && hasTarget) return;
  if (hasSource && !hasTarget) {
    await db.exec('ALTER TABLE impact_items ADD COLUMN target_id TEXT');
    return;
  }

  // PG：放宽 change_id 的 NOT NULL，并补 source_type/source_id。
  if (db.type === 'postgres') {
    await db.exec('ALTER TABLE impact_items ALTER COLUMN change_id DROP NOT NULL');
  } else {
    await db.exec('ALTER TABLE impact_items MODIFY COLUMN change_id TEXT NULL');
  }
  if (!columns.includes('source_type')) {
    await db.exec("ALTER TABLE impact_items ADD COLUMN source_type TEXT NOT NULL DEFAULT 'trunk_change'");
    if (db.type === 'postgres') {
      await db.exec(`ALTER TABLE impact_items ADD CONSTRAINT impact_items_source_type_check
        CHECK (source_type IN ('trunk_change', 'artifact'))`);
    }
  }
  if (!columns.includes('source_id')) {
    await db.exec('ALTER TABLE impact_items ADD COLUMN source_id TEXT');
  }
  if (!hasTarget) await db.exec('ALTER TABLE impact_items ADD COLUMN target_id TEXT');
}

/**
 * 授权码内部 ID 统一前缀：历史库里 credential_id 形如 cred_xxx，现统一为 sap_xxx。
 * 同步改写 definition_events.object_id（object_type='credential'），保证事件仍能对回凭据。
 * 幂等：只处理仍以 cred_ 开头的行；改前缀后若撞主键则追加序号，保持唯一。
 * 同步版本：PG 走 sync-bridge 时用。
 */
function ensureCredentialIdPrefix(db) {
  const tables = db.listTables();
  if (!tables.includes('actor_credentials')) return;

  const rows = db.prepare("SELECT credential_id FROM actor_credentials WHERE substr(credential_id, 1, 5) = 'cred_'").all();
  if (rows.length === 0) return;

  const exists = db.prepare('SELECT 1 AS hit FROM actor_credentials WHERE credential_id = ?');
  const update = db.prepare('UPDATE actor_credentials SET credential_id = ? WHERE credential_id = ?');
  const updateEvent = db.prepare(
    "UPDATE definition_events SET object_id = ? WHERE object_type = 'credential' AND object_id = ?",
  );

  db.transaction(() => {
    for (const row of rows) {
      const suffix = row.credential_id.slice('cred_'.length);
      let nextId = `sap_${suffix}`;
      for (let n = 1; exists.get(nextId); n += 1) nextId = `sap_${suffix}_${n}`;
      update.run(nextId, row.credential_id);
      updateEvent.run(nextId, row.credential_id);
    }
  });
}

/**
 * L4 领域知识的归属迁移：team / industry 级的记录归到平台侧系统项目。
 *
 * 依据 dmem_ec91c2f9 —— project_id 只是归属，可见性由 scope 决定。行业知识不该跟着
 * 某个业务项目走：项目归档了，标准还在。同步版走迁移路径（生产默认同步外观）。
 * 幂等：只改尚未落在 prj_platform 的行。
 */
function ensurePlatformDomainKnowledge(db) {
  if (!db.listTables().includes('domain_knowledge')) return;
  ensurePlatformProject(db);
  const moved = db
    .prepare("UPDATE domain_knowledge SET project_id = ? WHERE scope IN ('team', 'industry') AND project_id <> ?")
    .run(PLATFORM_PROJECT_ID, PLATFORM_PROJECT_ID);
  const count = Number(moved?.changes ?? 0);
  if (count > 0) {
    db.migrationLog?.push(`领域知识归属：${count} 条 team / industry 记录 → ${PLATFORM_PROJECT_ID}`);
  }
}

/** 同上，异步方言版本（options.async: true 时走这里）。 */
async function ensurePlatformDomainKnowledgeAsync(db) {
  const tables = await db.listTables();
  if (!tables.includes('domain_knowledge')) return;
  const hit = await db.prepare('SELECT 1 AS hit FROM projects WHERE project_id = ?').get(PLATFORM_PROJECT_ID);
  if (!hit) {
    await db.prepare(
      `INSERT INTO projects (
         project_id, name, purpose, status, project_kind, created_at, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      PLATFORM_PROJECT_ID,
      PLATFORM_PROJECT_NAME,
      '承载平台侧共享资产：国家与行业规范、通用工具经验、平台约定、跨项目文档与数据登记。',
      'active', 'system', nowIso(), 'system',
    );
  }
  const moved = await db
    .prepare("UPDATE domain_knowledge SET project_id = ? WHERE scope IN ('team', 'industry') AND project_id <> ?")
    .run(PLATFORM_PROJECT_ID, PLATFORM_PROJECT_ID);
  const count = Number(moved?.changes ?? 0);
  if (count > 0) {
    db.migrationLog?.push(`领域知识归属：${count} 条 team / industry 记录 → ${PLATFORM_PROJECT_ID}`);
  }
}

/** 授权码内部 ID 统一前缀（异步版本：PostgreSQL）。 */
async function ensureCredentialIdPrefixAsync(db) {
  const tables = await db.listTables();
  if (!tables.includes('actor_credentials')) return;

  const rows = await db.prepare("SELECT credential_id FROM actor_credentials WHERE substr(credential_id, 1, 5) = 'cred_'").all();
  if (rows.length === 0) return;

  const exists = db.prepare('SELECT 1 AS hit FROM actor_credentials WHERE credential_id = ?');
  const update = db.prepare('UPDATE actor_credentials SET credential_id = ? WHERE credential_id = ?');
  const updateEvent = db.prepare(
    "UPDATE definition_events SET object_id = ? WHERE object_type = 'credential' AND object_id = ?",
  );

  await db.transaction(async () => {
    for (const row of rows) {
      const suffix = row.credential_id.slice('cred_'.length);
      let nextId = `sap_${suffix}`;
      for (let n = 1; await exists.get(nextId); n += 1) nextId = `sap_${suffix}_${n}`;
      await update.run(nextId, row.credential_id);
      await updateEvent.run(nextId, row.credential_id);
    }
  });
}

/**
 * 旧库的 claims 没有角色/租约字段。补列后可能存在同一任务多条 active 认领，
 * 直接建唯一索引会失败，因此先把多余的 active 认领标记为 expired。
 */
function ensureClaimLeaseColumns(db) {
  const columns = db.listColumns('claims');
  const additions = [
    ['actor_id', 'TEXT'],
    ['role', "TEXT NOT NULL DEFAULT 'owner'"],
    ['heartbeat_at', 'TEXT'],
    ['lease_expires_at', 'TEXT'],
    ['fencing_token', 'INTEGER NOT NULL DEFAULT 0'],
    ['attempt_no', 'INTEGER NOT NULL DEFAULT 1'],
    ['released_reason', 'TEXT'],
  ];
  for (const [column, definition] of additions) {
    if (!columns.includes(column)) db.exec(`ALTER TABLE claims ADD COLUMN ${column} ${definition}`);
  }

  // 历史数据：worker_id 同步到 actor_id；同一任务只保留最早一条 active owner。
  db.prepare('UPDATE claims SET actor_id = worker_id WHERE actor_id IS NULL AND worker_id IS NOT NULL').run();
  db.prepare('UPDATE claims SET fencing_token = 1 WHERE fencing_token = 0').run();
  const duplicates = db.prepare(`SELECT task_id FROM claims WHERE status = 'active' AND role = 'owner'
    GROUP BY task_id HAVING COUNT(*) > 1`).all();
  for (const row of duplicates) {
    const keep = db.prepare(`SELECT claim_id FROM claims WHERE task_id = ? AND status = 'active'
      AND role = 'owner' ORDER BY claimed_at ASC, claim_id ASC LIMIT 1`).get(row.task_id);
    if (!keep) continue;
    db.prepare(`UPDATE claims SET status = 'expired', released_at = ?, released_reason = 'migration_dedupe'
      WHERE task_id = ? AND status = 'active' AND role = 'owner' AND claim_id != ?`)
      .run(new Date().toISOString(), row.task_id, keep.claim_id);
  }

  // 唯一索引：用部分索引保证「每个任务只有一条 active owner 认领」。
  db.defineIndex(`CREATE UNIQUE INDEX uq_claims_active_owner
    ON claims (task_id) WHERE status = 'active' AND role = 'owner'`);
}

/** impact_items 的来源字段（B 枝并入契约来源后新增）。 */
function ensureImpactSourceColumnsLegacy(db) {
  ensureImpactSourceColumns(db);
}

/**
 * 执行建表迁移（同步路径）：PostgreSQL 通过 sync-bridge 提供同步外观，也走这里。
 * @param {object} db 同步外观的方言实例（openStoreAsync 返回的那个）
 * @returns {object} 同一个 db
 */
export function migrateSync(db, options = {}) {
  const handle = db;
  const schema = readSchema();

  // 启动自检：schema.sql 里用了目标库的保留字当列名，建表一定失败，提前报清楚。
  const reserved = findReservedWords(schema, handle.type);
  if (reserved.length > 0) {
    const detail = reserved.map((one) => `${one.token}（第 ${one.line} 行：${one.text}）`).join('；');
    throw Object.assign(new Error(`schema.sql 使用了 ${handle.type} 的保留字作为列名：${detail}`), {
      code: 'SCHEMA_RESERVED_WORD',
      status: 500,
    });
  }

  // 0) 旧库列改名：必须在建表之前，否则 schema.sql 里依赖新列名的索引会失败。
  for (const [table, from, to] of COLUMN_RENAMES) renameColumnIfNeeded(handle, table, from, to);

  // 0.5) 旧库安全阀：domain_knowledge.embedding（pgvector）也要在 schema 的 hnsw
  //      索引之前补上——旧表已存在，CREATE TABLE IF NOT EXISTS 不会加列，
  //      而 schema.sql 里的向量索引引用了它（新库由 CREATE TABLE 自己带）。
  if (handle.listTables().includes('domain_knowledge')) {
    ensureColumn(handle, 'domain_knowledge', 'embedding', 'vector(1024)');
  }

  // 1) 建表：schema.sql 翻译成目标库 DDL 后逐条执行（逐条执行才能定位到具体哪条失败）。
  for (const statement of schemaStatements(schema, handle.type)) {
    // 索引走 defineIndex：MySQL 没有 CREATE INDEX IF NOT EXISTS，由方言先查再建。
       if (/^\s*CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(statement)) handle.defineIndex(statement);
    else handle.exec(statement);
  }

  // 2) 增量补列（旧库安全阀）。
  // 全新库：schema.sql 已是最新结构，增量补列/约束升级只对旧库有意义。
  // 隔离测试库走 fresh，避免每个测试文件都跑几十次元数据查询。
  if (options.fresh) {
    // 全新库：schema.sql 已是最新结构，只有历史上「靠迁移补列」的那批要补
    // （schema.sql 里没有、但业务代码会写的列）。改完这里请同步跑一次
    // 「full 迁移 vs fresh 迁移」的列对比，确认没有遗漏。
    for (const [table, column] of ACTOR_TYPE_COLUMNS) ensureColumn(handle, table, column, 'TEXT');
    return handle;
  }

  ensureColumn(handle, 'requirements', 'final_level', 'TEXT');
  ensureColumn(handle, 'requirements', 'kind', "TEXT NOT NULL DEFAULT 'other'");
  for (const [column, type] of [
    ['kind_confirmed', 'TEXT'],
    ['impact_modules', "TEXT NOT NULL DEFAULT '[]'"],
    ['options', "TEXT NOT NULL DEFAULT '[]'"],
    ['risks', "TEXT NOT NULL DEFAULT '[]'"],
    ['confidence', 'TEXT'],
    ['needs_people', "TEXT NOT NULL DEFAULT '[]'"],
  ]) {
    ensureColumn(handle, 'assessments', column, type);
  }
  ensureColumn(handle, 'questions', 'raised_in', 'TEXT');
  ensureColumn(handle, 'questions', 'participants', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(handle, 'trunk_changes', 'policy_ref', 'TEXT');
  ensureColumn(handle, 'projects', 'review_sla_hours', 'INTEGER');
  ensureColumn(handle, 'projects', 'assignment_sla_hours', 'INTEGER');
  ensureColumn(handle, 'projects', 'workload_capacity', 'INTEGER');
  ensureColumn(handle, 'tasks', 'revision', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(handle, 'tasks', 'role_hint', 'TEXT');
  // 领域知识的范围与粒度：scope 决定「这是谁的」，topic/granularity 决定「属于哪个主题、多细」。
  ensureColumn(handle, 'trunk_items', 'scope', "TEXT NOT NULL DEFAULT 'project'");
  ensureColumn(handle, 'trunk_items', 'topic', 'TEXT');
  ensureColumn(handle, 'trunk_items', 'granularity', "TEXT NOT NULL DEFAULT 'topic'");
  // 项目类型：normal 普通 / system 系统（平台资产的归属落点）。
  // 不用 is_* 命名，避免 PG 方言按「is_* 即布尔」的约定改写。
  ensureColumn(handle, 'projects', 'project_kind', "TEXT NOT NULL DEFAULT 'normal'");
  ensureCheckValues(handle, 'projects', 'project_kind', ['normal', 'system'], '项目类型');
  // 可见性与归属：默认公开、默认个人项目（见 enums.mjs 的说明）。
  ensureColumn(handle, 'projects', 'visibility', "TEXT NOT NULL DEFAULT 'public'");
  ensureCheckValues(handle, 'projects', 'visibility', ['public', 'private'], '项目可见性');
  ensureColumn(handle, 'projects', 'owner_kind', "TEXT NOT NULL DEFAULT 'personal'");
  ensureCheckValues(handle, 'projects', 'owner_kind', ['company', 'personal'], '项目归属');
  for (const [table, column] of ACTOR_TYPE_COLUMNS) {
    ensureColumn(handle, table, column, 'TEXT');
  }

  // 3) 约束与结构扩展。
  ensureContractOrchestrationSuggestionKind(handle);
  ensureDataSourceKinds(handle);
  ensureTrunkScopeKinds(handle);
  // 任务进度：status 是流程态，progress 是完成度，两者正交。
  ensureColumn(handle, 'tasks', 'progress', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(handle, 'tasks', 'progress_note', 'TEXT');
  ensureColumn(handle, 'tasks', 'progress_updated_at', 'TEXT');
  ensureColumn(handle, 'tasks', 'progress_updated_by', 'TEXT');
  ensureDefinitionEventTypes(handle);
  ensureClaimLeaseColumns(handle);
  ensureImpactSourceColumns(handle);

  // 依赖 source_type/source_id 的索引必须在补列之后创建。
  handle.defineIndex('CREATE INDEX idx_impact_items_source ON impact_items (source_type, source_id)');
  handle.defineIndex('CREATE INDEX idx_trunk_items_scope ON trunk_items (project_id, scope, topic)');
  ensureColumn(handle, 'impact_items', 'owner_source', 'TEXT');
  ensureColumn(handle, 'command_ledger', 'replay_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(handle, 'actors', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
  // 账号密码登录（测试阶段）：username 唯一，password_hash 存 scrypt(salt:hash)。
  ensureColumn(handle, 'actors', 'username', 'TEXT');
  ensureColumn(handle, 'actors', 'password_hash', 'TEXT');
  // 组织归属：北京 / 河南分公司 / 湖南分公司，用于成员页分组查看。
  ensureColumn(handle, 'actors', 'org', 'TEXT');
  // 授权码明文：管理员需要随时查看并复制给成员（内网自用）。
  ensureColumn(handle, 'actor_credentials', 'token_plain', 'TEXT');
  handle.defineIndex('CREATE UNIQUE INDEX uq_actors_username ON actors (username) WHERE username IS NOT NULL');
  // LLM 多模型（P16）：建表语句在 schema.sql 里（唯一建表来源）。
  // 旧库没有这张表时，上面的 schema 迁移已经建好了；这里只补索引。
  handle.defineIndex('CREATE INDEX idx_llm_models_default ON llm_models (is_default)');
  ensureColumn(handle, 'submissions', 'external_fact_ids', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(handle, 'submissions', 'check_results', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(handle, 'tasks', 'allowed_paths', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(handle, 'tasks', 'concern', "TEXT NOT NULL DEFAULT 'other'");
  ensureColumn(handle, 'tasks', 'assignee_id', 'TEXT');
  // 索引依赖 assignee_id；旧库补列后才能创建，不能放在 schema.sql 的建表段里。
  handle.defineIndex('CREATE INDEX idx_tasks_assignee ON tasks (assignee_id)');
  ensureColumn(handle, 'tasks', 'assigned_by', 'TEXT');
  ensureColumn(handle, 'tasks', 'assigned_at', 'TEXT');
  ensureColumn(handle, 'tasks', 'assignment_source', 'TEXT');
  ensureColumn(handle, 'tasks', 'is_simple', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(handle, 'tasks', 'simple_change', 'TEXT');
  ensureColumn(handle, 'tasks', 'updated_at', 'TEXT');
  // 工作区快照：相对上游的落后/领先（客户端上报），用于「开工前先拉代码」提示。
  ensureColumn(handle, 'workspace_snapshots', 'behind_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(handle, 'workspace_snapshots', 'ahead_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(handle, 'submissions', 'changed_files', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(handle, 'submissions', 'changed_files_source', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumn(handle, 'external_facts', 'repository_id', 'TEXT');
  handle.defineIndex('CREATE INDEX idx_external_facts_repo ON external_facts (repository_id, received_at)');
  for (const [column, type] of [
    ['local_path', 'TEXT'],
    ['last_head', 'TEXT'],
    ['last_branch', 'TEXT'],
    ['last_synced_at', 'TEXT'],
    ['tracked_file_count', 'INTEGER'],
    ['tree_digest', 'TEXT'],
  ]) {
    ensureColumn(handle, 'project_repositories', column, type);
  }
  // 授权码内部 ID 统一为 sap_ 前缀（历史 cred_ 数据就地改写，幂等）。
  ensureCredentialIdPrefix(handle);
  // 行业/团队级领域知识归平台侧系统项目（归属，非可见性；见 dmem_ec91c2f9）。
  ensurePlatformDomainKnowledge(handle);
  applyFeatures(handle, { projects: handle.listColumns('projects') });
  return handle;
}

/**
 * 执行建表迁移；可重复执行（IF NOT EXISTS）。
 * @param {object} db 方言实例（openStore / openStoreAsync 返回的那个）
 * @returns {Promise<object>} 同一个 db
 */
export async function migrate(db = null, options = {}) {
  const handle = db ?? (await openStoreAsync());
  // 「同步桥接」的 PG 走同步路径：
  // 桥接实例的 prepare/get/all/run 与 listColumns 都是同步的。
  if (handle.bridged) {
    migrateSync(handle, options);
    return handle;
  }

  const schema = readSchema();
  const reserved = findReservedWords(schema, handle.type);
  if (reserved.length > 0) {
    const detail = reserved.map((one) => `${one.token}（第 ${one.line} 行：${one.text}）`).join('；');
    throw Object.assign(new Error(`schema.sql 使用了 ${handle.type} 的保留字作为列名：${detail}`), {
      code: 'SCHEMA_RESERVED_WORD',
      status: 500,
    });
  }

  // 旧库列改名：必须在建表之前，否则 schema.sql 里依赖新列名的索引会失败。
  for (const [table, from, to] of COLUMN_RENAMES) {
    await renameColumnIfNeededAsync(handle, table, from, to);
  }

  // 旧库安全阀：domain_knowledge.embedding 要在 hnsw 向量索引之前补上（同 migrateSync）。
  if ((await handle.listTables()).includes('domain_knowledge')) {
    await ensureColumnAsync(handle, 'domain_knowledge', 'embedding', 'vector(1024)');
  }

  for (const statement of schemaStatements(schema, handle.type)) {
    if (/^\s*CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(statement)) await handle.defineIndex(statement);
    else await handle.exec(statement);
  }

  // 增量补列与约束：异步方言下逐条 await。
  const ensure = (table, column, definition) => ensureColumnAsync(handle, table, column, definition);
  await ensure('requirements', 'final_level', 'TEXT');
  await ensure('requirements', 'kind', "TEXT NOT NULL DEFAULT 'other'");
  for (const [column, type] of [
    ['kind_confirmed', 'TEXT'],
    ['impact_modules', "TEXT NOT NULL DEFAULT '[]'"],
    ['options', "TEXT NOT NULL DEFAULT '[]'"],
    ['risks', "TEXT NOT NULL DEFAULT '[]'"],
    ['confidence', 'TEXT'],
    ['needs_people', "TEXT NOT NULL DEFAULT '[]'"],
  ]) {
    await ensure('assessments', column, type);
  }
  await ensure('questions', 'raised_in', 'TEXT');
  await ensure('questions', 'participants', "TEXT NOT NULL DEFAULT '[]'");
  await ensure('trunk_changes', 'policy_ref', 'TEXT');
  for (const [table, column] of ACTOR_TYPE_COLUMNS) await ensure(table, column, 'TEXT');

  // 约束扩展（PG 用 ALTER TABLE，不重建表）。
  await ensureCheckValuesAsync(handle, 'ai_suggestions', 'kind',
    ['judgment_split', 'memory_brief', 'memory_lookup', 'memory_chat', 'agent_draft']);
  await ensureCheckValuesAsync(handle, 'project_data_sources', 'kind',
    ['http', 'sqlite', 'mysql', 'sqlserver', 'dm']);
  await ensureCheckValuesAsync(handle, 'trunk_items', 'scope',
    ['platform', 'team', 'industry', 'project']);
  await ensureCheckValuesAsync(handle, 'definition_events', 'object_type',
    ['convention_pack', 'workflow_template', 'actor', 'credential', 'delegation', 'project_member']);

  // 任务进度：status 是流程态，progress 是完成度，两者正交。
  await ensure('tasks', 'progress', 'INTEGER NOT NULL DEFAULT 0');
  await ensure('tasks', 'progress_note', 'TEXT');
  await ensure('tasks', 'progress_updated_at', 'TEXT');
  await ensure('tasks', 'progress_updated_by', 'TEXT');
  await ensure('projects', 'project_kind', "TEXT NOT NULL DEFAULT 'normal'");
  await ensureCheckValuesAsync(handle, 'projects', 'project_kind', ['normal', 'system']);
  await ensure('projects', 'visibility', "TEXT NOT NULL DEFAULT 'public'");
  await ensureCheckValuesAsync(handle, 'projects', 'visibility', ['public', 'private'], '项目可见性');
  await ensure('projects', 'owner_kind', "TEXT NOT NULL DEFAULT 'personal'");
  await ensureCheckValuesAsync(handle, 'projects', 'owner_kind', ['company', 'personal'], '项目归属');

  await ensureClaimLeaseColumnsAsync(handle);
  await ensureImpactSourceColumnsAsync(handle);

  await handle.defineIndex('CREATE INDEX idx_impact_items_source ON impact_items (source_type, source_id)');
  await handle.defineIndex('CREATE INDEX idx_trunk_items_scope ON trunk_items (project_id, scope, topic)');
  await ensure('impact_items', 'owner_source', 'TEXT');
  await ensure('command_ledger', 'replay_count', 'INTEGER NOT NULL DEFAULT 0');
  await ensure('actors', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
  await ensure('actors', 'username', 'TEXT');
  await ensure('actors', 'password_hash', 'TEXT');
  await ensure('actors', 'org', 'TEXT');
  await ensure('actor_credentials', 'token_plain', 'TEXT');
  await handle.defineIndex('CREATE UNIQUE INDEX uq_actors_username ON actors (username) WHERE username IS NOT NULL');
  // LLM 多模型：建表语句在 schema.sql 里（唯一建表来源），这里只补索引。
  await handle.defineIndex('CREATE INDEX idx_llm_models_default ON llm_models (is_default)');
  await ensure('submissions', 'external_fact_ids', "TEXT NOT NULL DEFAULT '[]'");
  await ensure('submissions', 'check_results', "TEXT NOT NULL DEFAULT '[]'");
  await ensure('tasks', 'allowed_paths', "TEXT NOT NULL DEFAULT '[]'");
  await ensure('tasks', 'concern', "TEXT NOT NULL DEFAULT 'other'");
  await ensure('tasks', 'assignee_id', 'TEXT');
  await handle.defineIndex('CREATE INDEX idx_tasks_assignee ON tasks (assignee_id)');
  await ensure('tasks', 'assigned_by', 'TEXT');
  await ensure('tasks', 'assigned_at', 'TEXT');
  await ensure('tasks', 'assignment_source', 'TEXT');
  await ensure('tasks', 'is_simple', 'INTEGER NOT NULL DEFAULT 0');
  await ensure('tasks', 'simple_change', 'TEXT');
  await ensure('tasks', 'updated_at', 'TEXT');
  await ensure('submissions', 'changed_files', "TEXT NOT NULL DEFAULT '[]'");
  await ensure('submissions', 'changed_files_source', "TEXT NOT NULL DEFAULT 'none'");
  await ensure('external_facts', 'repository_id', 'TEXT');
  await handle.defineIndex('CREATE INDEX idx_external_facts_repo ON external_facts (repository_id, received_at)');
  for (const [column, type] of [
    ['local_path', 'TEXT'],
    ['last_head', 'TEXT'],
    ['last_branch', 'TEXT'],
    ['last_synced_at', 'TEXT'],
    ['tracked_file_count', 'INTEGER'],
    ['tree_digest', 'TEXT'],
  ]) {
    await ensure('project_repositories', column, type);
  }
  await ensureCredentialIdPrefixAsync(handle);
  await ensurePlatformDomainKnowledgeAsync(handle);
  applyFeatures(handle, { projects: await handle.listColumns('projects') });
  return handle;
}

/**
 * 打开数据库（异步，推荐）。
 * PostgreSQL 需要异步加载驱动与连接，服务启动一律走这里。
 * 迁移在返回前完成，因此拿到实例就可以直接查询。
 *
 * @param {string} [dbPath] 文件路径或连接串
 * @param {{type?: string, readOnly?: boolean, migrate?: boolean}} [options]
 * @returns {Promise<object>} 方言外观对象
 */
/**
 * 测试模式：设置了 SAP_TEST_PG_URL 时，把 `os.tmpdir()` 下的临时路径
 * 映射成 PostgreSQL 的隔离 schema（每次 DROP + CREATE 同名 schema）。
 *
 * 目的：让全量测试跑在真实 PostgreSQL 上。只在小库上验过不代表 PG 正确：
 * 方言转换、布尔类型、CHECK 约束命名这几处都只在真实 PG 上暴露过问题（见 docs/数据库适配层.md §4）。
 *
 * 生产路径不受影响：不设该变量时行为与从前完全一致。
 * @param {string} target openStoreAsync 收到的目标（路径或连接串）
 * @returns {Promise<object|null>} PG 方言实例；不启用测试模式时返回 null
 */
async function openTestSchema(target) {
  const base = process.env.SAP_TEST_PG_URL;
  if (!base || typeof target !== 'string') return null;
  if (!target.startsWith(os.tmpdir())) return null;

  // 去掉临时文件名尾部的 -<pid>-<时间戳>，让同一个测试文件每次复用同一个 schema。
  const leaf = path.basename(target, path.extname(target))
    .toLowerCase()
    .replace(/(-\d+)+$/, '')
    .replace(/[^a-z0-9_]/g, '_');
  const schema = `sap_test_${leaf.slice(0, 48)}`;
  const admin = await createDialectAsync({ type: 'postgres', connectionString: base });
  await admin.exec(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.exec(`CREATE SCHEMA "${schema}"`);
  await admin.close();

  // search_path 走连接参数，业务 SQL 里的 current_schema() 等查询也跟着落到该 schema。
  // 带上 public 是为了解析装在 public 的扩展类型（pgvector 的 vector）——
  // 隔离 schema 里建的表仍落在第一个 schema（该测试自己的隔离区）。
  const url = `${base}?options=${encodeURIComponent(`-c search_path=${schema},public`)}`;
  const dialect = await createSyncDialect({ type: 'postgres', connectionString: url });
  dialect.dialect = dialect;
  dialect.migrationLog = [];
  await migrate(dialect, { fresh: true });

  // 测试结束由 close() 清理 schema；测试中途失败时，下次跑同名 schema 会先 DROP 再建。
  const originalClose = dialect.close.bind(dialect);
  dialect.close = () => {
    try {
      dialect.exec('SET search_path TO public');
      dialect.exec(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } catch {
      // 清理失败不影响测试结论
    }
    return originalClose();
  };

  return dialect;
}

export async function openStoreAsync(dbPath, options = {}) {
  const testSchema = await openTestSchema(dbPath);
  if (testSchema) return testSchema;
  const config = typeof dbPath === 'object' && dbPath !== null
    ? { ...dbPath, type: dbPath.type ?? options.type }
    : parseDbConfig(dbPath, options);
  // 默认返回同步外观（业务层几百处 prepare().get() 是同步写法）；
  // 需要显式异步方言时传 async: true。
  const dialect = options.async
    ? await createDialectAsync({ ...config, readOnly: options.readOnly })
    : await createSyncDialect({ ...config, readOnly: options.readOnly });
  dialect.dialect = dialect;
  dialect.migrationLog = [];
  if (!options.readOnly && options.migrate !== false) await migrate(dialect);
  return dialect;
}

/**
 * 删除全部业务表并重新迁移，用于测试与本地重置。
 * @param {object} [db] 缺省时操作默认库
 */
export async function reset(db = null) {
  const handle = db ?? (await openStoreAsync());
  for (const table of TABLES) {
    await handle.dropTable(table);
  }
  return migrate(handle);
}
