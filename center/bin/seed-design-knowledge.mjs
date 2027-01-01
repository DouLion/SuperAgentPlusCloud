#!/usr/bin/env node
// 设计规范知识化：把 web/AGENTS.md 的规范条文 + web/src/styles.css 的令牌清单
// 写入 L4 领域知识（domain_knowledge，scope=team，跨项目只读）。
//
// 用法（仓库根，需 Center 数据库可用）：
//   node center/bin/seed-design-knowledge.mjs                    # 写库（幂等：同 statement 跳过）
//   node center/bin/seed-design-knowledge.mjs --dry-run          # 只打印将写入的条目，不连库
//   node center/bin/seed-design-knowledge.mjs --agents <path> --styles <path>
//
// embedding 留 NULL，之后跑 center/bin/backfill-embeddings.mjs 回填向量。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveConfig } from '../src/config.mjs';
import { openStoreAsync } from '../src/store.mjs';
import { createDomainKnowledge, updateDomainKnowledge } from '../src/db/domain-knowledge.mjs';
import { newId } from '../src/db/json.mjs';
import {
  DESIGN_ACTOR,
  buildDesignKnowledgeEntries,
  planDesignKnowledgeSeed,
} from '../src/design/knowledge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const agentsPath = path.resolve(ROOT, opt('agents') ?? 'web/AGENTS.md');
const stylesPath = path.resolve(ROOT, opt('styles') ?? 'web/src/styles.css');
const dryRun = flag('dry-run');

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new Error(`读取 ${file} 失败：${err.message}`);
  }
}

let entries;
try {
  entries = buildDesignKnowledgeEntries({
    stylesCss: readText(stylesPath),
    agentsMd: readText(agentsPath),
  });
} catch (err) {
  console.error(`[seed-design] ${err.message}`);
  process.exit(1);
}

if (dryRun) {
  console.log(`[seed-design] --dry-run：计划写入 ${entries.length} 条（未连库）`);
  entries.forEach((entry, index) => {
    const preview = entry.statement.length > 100 ? `${entry.statement.slice(0, 100)}…` : entry.statement;
    console.log(`  ${index + 1}. [${entry.kind}] ${preview}`);
  });
  process.exit(0);
}

let db;
try {
  db = await openStoreAsync(resolveConfig().db);
} catch (err) {
  console.error(`[seed-design] 连库失败：${err.message}`);
  console.error('[seed-design] 请确认 SAP_CENTER_DB 指向的 PostgreSQL 已启动（可先跑 npm run db:doctor）');
  process.exit(1);
}

try {
  // 幂等：按 statement 去重（不限 topic / scope / status，已有同 statement 就不重复插）。
  const statements = entries.map((entry) => entry.statement.trim());
  let existing = [];
  if (statements.length > 0) {
    const placeholders = statements.map(() => '?').join(', ');
    existing = db
      .prepare(`SELECT statement FROM domain_knowledge WHERE statement IN (${placeholders})`)
      .all(...statements)
      .map((row) => String(row.statement).trim());
  }
  const { toInsert, skipped } = planDesignKnowledgeSeed(entries, existing);

  let created = 0;
  let superseded = 0;
  for (const entry of toInsert) {
    const knowledgeId = newId('dk');
    createDomainKnowledge(db, { ...entry, knowledge_id: knowledgeId, created_by: DESIGN_ACTOR });
    created += 1;
    // 令牌清单按 keyPrefix 识别：内容变了就写新条目，并把同前缀的旧 active 条目替换掉。
    if (entry.keyPrefix) {
      const active = db
        .prepare(
          `SELECT knowledge_id, statement FROM domain_knowledge
           WHERE topic = ? AND scope = ? AND status = 'active'`,
        )
        .all(entry.topic, entry.scope);
      for (const row of active) {
        if (row.knowledge_id === knowledgeId) continue;
        if (!String(row.statement).startsWith(entry.keyPrefix)) continue;
        updateDomainKnowledge(db, row.knowledge_id, {
          status: 'superseded',
          superseded_by: knowledgeId,
          actor: DESIGN_ACTOR,
        });
        superseded += 1;
      }
    }
  }

  console.log(`[seed-design] 完成：条目 ${entries.length}，新增 ${created}，跳过（已存在）${skipped}，替代旧令牌清单 ${superseded}`);
  console.log('[seed-design] embedding 留 NULL；需要向量检索时跑 node center/bin/backfill-embeddings.mjs');
} finally {
  db.close?.();
}
