#!/usr/bin/env node
// 领域知识存量向量化（回填）：给 embedding IS NULL 的 domain_knowledge 补向量。
//
// 用法（在 Center 容器里跑，能访问 models:8001）：
//   node center/bin/backfill-embeddings.mjs [--batch 16] [--limit 500]
//
// 幂等：只处理还没有向量的记录；embedding 服务不可用时立即退出并说明原因。

import { openStoreAsync } from '../src/store.mjs';
import { resolveConfig } from '../src/config.mjs';
import { embedTexts, embeddingConfig, knowledgeEmbeddingText } from '../src/ai/embedding.mjs';
import { embeddingStats, listMissingEmbedding, updateEmbedding } from '../src/db/domain-knowledge.mjs';

const args = process.argv.slice(2);
const num = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  if (index >= 0 && args[index + 1]) {
    const parsed = Number(args[index + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
};
const batch = Math.min(num('batch', 16), 64);
const limit = num('limit', 500);

const config = embeddingConfig();
if (!config.baseUrl) {
  console.error('[embed] 未配置 embedding 服务（SAP_EMBEDDING_BASE_URL 为空），中止');
  process.exit(1);
}

const db = await openStoreAsync(resolveConfig().db);
const before = embeddingStats(db);
console.log(`[embed] 服务 ${config.baseUrl} 模型 ${config.model}`);
console.log(`[embed] 开始：共 ${before.total} 条，缺向量 ${before.missing} 条`);

let done = 0;
while (done < limit) {
  const rows = listMissingEmbedding(db, Math.min(batch, limit - done));
  if (rows.length === 0) break;
  const vectors = await embedTexts(rows.map((row) => knowledgeEmbeddingText(row)));
  if (!vectors) {
    console.error(`[embed] embedding 服务调用失败或返回维度不对（期望 1024 维），已处理 ${done} 条，中止`);
    process.exitCode = 1;
    break;
  }
  for (let i = 0; i < rows.length; i += 1) {
    if (vectors[i]) updateEmbedding(db, rows[i].knowledge_id, vectors[i]);
  }
  done += rows.length;
  console.log(`[embed] 已补 ${done} 条`);
  if (rows.length < batch) break;
}

const after = embeddingStats(db);
console.log(`[embed] 完成：共 ${after.total} 条，有向量 ${after.embedded} 条，仍缺 ${after.missing} 条`);
db.close?.();
