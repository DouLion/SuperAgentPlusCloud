// 领域知识混合检索（关键词 + 语义向量，RRF 融合）单元测试。
//
// 不依赖真实 embedding 服务：向量直接作为参数写进记录与查询，
// 验证的是检索逻辑本身（召回、融合、降级、返回原文）。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createProject, openStoreAsync } from '../../center/src/store.mjs';
import { createDomainKnowledge, searchDomainKnowledge } from '../../center/src/db/domain-knowledge.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-dk-semantic-${process.pid}-${Date.now()}.db`);
const DIM = 1024;
const ones = Array.from({ length: DIM }, () => 1);
const e1 = Array.from({ length: DIM }, (_, i) => (i === 0 ? 1 : 0));

let db;
let project;
let rowA;
let rowB;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '语义检索测试' });

  rowA = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '数据目录',
    statement: '已废弃的平铺副本必须删除',
    kind: 'rule',
    scope: 'industry',
    embedding: ones,
  });
  rowB = createDomainKnowledge(db, {
    project_id: project.project_id,
    topic: '杂项',
    statement: '今天天气不错',
    kind: 'concept',
    scope: 'industry',
    embedding: e1,
  });
});

test.after(async () => {
  db.close();
  await fs.rm(dbPath, { force: true }).catch(() => {});
});

test('语义召回：关键词不命中时，靠查询向量找到语义相近的条目', () => {
  const rows = searchDomainKnowledge(db, {
    project_id: project.project_id,
    q: '清理',
    query_vector: ones,
    limit: 10,
  });
  assert.ok(rows.length >= 1);
  assert.equal(rows[0].knowledge_id, rowA.knowledge_id);
  assert.ok(rows[0].similarity > 0.9, '与查询向量最接近的应排第一');
  assert.equal(rows[0].statement, '已废弃的平铺副本必须删除', '返回的是原文，不是改写');
});

test('融合：关键词命中的条目与语义命中的条目都在结果里', () => {
  const rows = searchDomainKnowledge(db, {
    project_id: project.project_id,
    q: '天气',
    query_vector: ones,
    limit: 10,
  });
  const ids = rows.map((one) => one.knowledge_id);
  assert.ok(ids.includes(rowB.knowledge_id), '关键词命中的 B 应在融合结果里');
  assert.ok(ids.includes(rowA.knowledge_id), '语义召回的 A 也应在融合结果里');
});

test('降级：没有查询向量时只走关键词，行为与加向量前一致', () => {
  const rows = searchDomainKnowledge(db, {
    project_id: project.project_id,
    q: '清理',
    limit: 10,
  });
  assert.equal(rows.length, 0, '关键词不命中且无查询向量 → 空');
});
