// 记忆管理面：分层总览、缺口补齐、过期标记、保留策略、导出与批量归档。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject, createTrunkItem } from '../../center/src/store.mjs';
import { createConventionPack } from '../../center/src/db/conventions.mjs';
import { createDomainKnowledge } from '../../center/src/db/domain-knowledge.mjs';
import { createExperience } from '../../center/src/db/experiences.mjs';
import {
  archiveMemory,
  buildMemoryOverview,
  exportMemory,
  fillMemoryGap,
  getMemoryPolicy,
  listLayerItems,
  setMemoryPolicy,
  supersedeMemoryItem,
} from '../../center/src/db/memory-manage.mjs';

function tempDb(name) {
  return path.join(os.tmpdir(), `sap-memory-${name}-${process.pid}-${Date.now()}.db`);
}

async function withStore(name, fn) {
  const dbPath = tempDb(name);
  const db = await openStoreAsync(dbPath);
  try {
    return fn(db);
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
}

test('分层总览：层数由 registry 决定，Center 只认领自己持有的层', async () => {
  withStore('overview', (db) => {
    const project = createProject(db, { name: '记忆总览项目' });
    createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'business_rule',
      statement: '成果流量只读 outlet.csv 的 qcms 列',
      rationale: '平台最初口径如此，不读 QJ.csv',
      source_refs: ['会议 2026-12-18'],
      status: 'active',
    });

    const overview = buildMemoryOverview(db, { project_id: project.project_id });
    assert.equal(overview.layers.length, 9);
    assert.ok(overview.totals.manageable_layers >= 4);
    assert.ok(overview.totals.external_layers >= 4);

    const domain = overview.layers.find((one) => one.id === 'domain');
    const authority = overview.layers.find((one) => one.id === 'authority');
    const instruction = overview.layers.find((one) => one.id === 'instruction');
    assert.equal(domain.manageable, true);
    assert.equal(authority.manageable, true);
    assert.equal(instruction.manageable, false);
    assert.equal(instruction.count, null);
    assert.ok(instruction.note.includes('Git'));
    // 领域主干计入领域层，也计入权威层（两层口径不同，不互相吞并）
    assert.ok(domain.count >= 1);
    assert.ok(authority.count >= 1);
  });
});

test('缺口补齐：写理由与来源，并留事件', async () => {
  withStore('fill', (db) => {
    const project = createProject(db, { name: '缺口补齐项目' });
    const item = createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'business_rule',
      statement: '参数以参数提供方为准',
      status: 'active',
    });

    const filled = fillMemoryGap(db, {
      item_id: item.item_id,
      rationale: '受模型限制，飞线由参数提供方处理',
      source_refs: '会议 2026-12-18, docs/params.md',
    });
    assert.equal(filled.rationale, '受模型限制，飞线由参数提供方处理');
    // 来源按逗号/空格/顿号拆分
    assert.deepEqual(filled.source_refs, ['会议', '2026-12-18', 'docs/params.md']);

    const events = db
      .prepare(`SELECT * FROM events WHERE object_id = ? AND event_type = 'trunk_item.memory_filled'`)
      .all(item.item_id);
    assert.equal(events.length, 1);
  });
});

test('缺口补齐：理由与来源都为空时拒绝', async () => {
  withStore('fill-empty', (db) => {
    const project = createProject(db, { name: '缺口校验项目' });
    const item = createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'capability',
      statement: '支持成果库检索',
      status: 'active',
    });
    assert.throws(
      () => fillMemoryGap(db, { item_id: item.item_id, rationale: '  ', source_refs: '' }),
      (err) => err.code === 'MEMORY_GAP_EMPTY',
    );
  });
});

test('过期标记：active → superseded；已退役的不能再标记', async () => {
  withStore('supersede', (db) => {
    const project = createProject(db, { name: '过期标记项目' });
    const item = createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'business_rule',
      statement: '旧口径：读 QJ.csv',
      status: 'active',
    });
    const superseded = supersedeMemoryItem(db, {
      item_id: item.item_id,
      reason: '口径已改为 outlet.csv 的 qcms',
    });
    assert.equal(superseded.status, 'superseded');
    assert.ok(superseded.valid_until);

    // 重复标记是幂等的
    const again = supersedeMemoryItem(db, { item_id: item.item_id });
    assert.equal(again.status, 'superseded');
  });
});

test('保留策略：按层覆盖并读回；缺 retention 时拒绝', async () => {
  withStore('policy', (db) => {
    const project = createProject(db, { name: '保留策略项目' });
    const saved = setMemoryPolicy(db, project.project_id, 'authority', {
      retention: 'superseded/retired，历史保留',
      archive_after_days: 90,
      note: '超过 90 天未更新可归档',
    });
    assert.equal(saved.layer_id, 'authority');
    assert.equal(saved.archive_after_days, 90);
    assert.equal(getMemoryPolicy(db, project.project_id).length, 1);

    assert.throws(
      () => setMemoryPolicy(db, project.project_id, 'authority', { retention: '  ' }),
      (err) => err.code === 'MEMORY_RETENTION_REQUIRED',
    );
  });
});

test('批量归档：先预览再执行，超期 active 主干被标记 superseded', async () => {
  withStore('archive', (db) => {
    const project = createProject(db, { name: '归档项目' });
    const old = createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'business_rule',
      statement: '很久以前定的规则',
      status: 'active',
      created_at: '2020-01-01T00:00:00.000Z',
    });
    const fresh = createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'business_rule',
      statement: '最近定的规则',
      status: 'active',
    });
    setMemoryPolicy(db, project.project_id, 'authority', {
      retention: 'superseded/retired，历史保留',
      archive_after_days: 30,
    });

    const preview = archiveMemory(db, { project_id: project.project_id, dry_run: true });
    assert.equal(preview.dry_run, true);
    assert.equal(preview.matched, 1);
    // 预览不写库
    assert.equal(
      db.prepare('SELECT status FROM trunk_items WHERE item_id = ?').get(old.item_id).status,
      'active',
    );

    const done = archiveMemory(db, { project_id: project.project_id });
    assert.equal(done.archived, 1);
    assert.equal(
      db.prepare('SELECT status FROM trunk_items WHERE item_id = ?').get(old.item_id).status,
      'superseded',
    );
    assert.equal(
      db.prepare('SELECT status FROM trunk_items WHERE item_id = ?').get(fresh.item_id).status,
      'active',
    );
  });
});

test('批量归档：该层没配归档天数时拒绝执行', async () => {
  withStore('archive-nopolicy', (db) => {
    const project = createProject(db, { name: '归档无策略项目' });
    assert.throws(
      () => archiveMemory(db, { project_id: project.project_id }),
      (err) => err.code === 'MEMORY_POLICY_MISSING',
    );
  });
});

test('导出：按层给出 Center 持有的记录，并带上保留策略', async () => {
  withStore('export', (db) => {
    const project = createProject(db, { name: '导出项目' });
    createTrunkItem(db, {
      project_id: project.project_id,
      kind: 'business_rule',
      statement: '导出测试条目',
      status: 'active',
    });
    setMemoryPolicy(db, project.project_id, 'authority', { retention: '历史保留' });

    const dump = exportMemory(db, project.project_id);
    assert.equal(dump.project_id, project.project_id);
    assert.equal(dump.layers.authority.trunk_items.length, 1);
    assert.ok(Array.isArray(dump.layers.domain.materials));
    assert.equal(dump.policy.length, 1);
  });
});

test('L4 领域知识：计入领域层存量、缺口与分层清单', async () => {
  await withStore('domain-knowledge', (db) => {
    const project = createProject(db, { name: '领域知识层项目' });
    // 有依据有来源：不算缺口
    createDomainKnowledge(db, {
      project_id: project.project_id,
      topic: '雨水情库',
      statement: 'SL323-2011 雨水情库分 6 大类 77 张表',
      kind: 'standard',
      rationale: 'SL323-2011 正文',
      source_refs: ['SL323-2011'],
    });
    // 没依据没来源：算缺口
    createDomainKnowledge(db, {
      project_id: project.project_id,
      topic: '水文',
      statement: '流域汇流计算采用单位线法',
      kind: 'process',
    });

    const overview = buildMemoryOverview(db, { project_id: project.project_id });
    const domain = overview.layers.find((one) => one.id === 'domain');
    const knowledgePart = domain.parts.find((one) => one.label.includes('领域知识'));
    assert.ok(knowledgePart, '领域层必须包含领域知识来源');
    assert.equal(knowledgePart.count, 2);
    assert.ok(domain.gaps >= 1, '缺依据/来源的领域知识要计入缺口');

    const items = listLayerItems(db, { layer: 'domain', project_id: project.project_id });
    const labels = items.items
      .filter((one) => one.type === 'domain_knowledge')
      .map((one) => one.type_label);
    assert.equal(labels.length, 2);
    assert.ok(labels.includes('行业标准'));
    assert.ok(labels.includes('典型流程'));

    const dump = exportMemory(db, project.project_id);
    assert.equal(dump.layers.domain.domain_knowledge.length, 2);
  });
});

test('L7 跨项目共享：共享经验与团队约定包一起返回，项目内的不混入', async () => {
  withStore('shared-layer', (db) => {
    const project = createProject(db, { name: '共享层项目' });
    const other = createProject(db, { name: '另一个项目' });

    // 共享经验：platform 跨项目；project 只属于本项目
    createExperience(db, {
      project_id: other.project_id,
      scope: 'platform',
      category: 'pattern',
      title: '跨项目通用做法',
      lesson: '至少两个项目验证后才升级成共享',
    });
    createExperience(db, {
      project_id: project.project_id,
      scope: 'project',
      category: 'pitfall',
      title: '只在本项目踩的坑',
      lesson: '只在本项目有效',
    });

    // 团队约定包跨项目；项目约定包只属于本项目
    createConventionPack(db, {
      name: '团队接入约定',
      scope: 'team',
      created_by: 'tester',
      rules: [{ key: 'db.readonly', title: '数据库只读访问' }],
    });
    createConventionPack(db, {
      name: '本项目约定',
      scope: 'project',
      project_id: project.project_id,
      created_by: 'tester',
      rules: [{ key: 'db.backup', title: '每日备份' }],
    });

    const shared = listLayerItems(db, { layer: 'shared', project_id: project.project_id });
    const titles = shared.items.map((one) => one.title);
    assert.ok(shared.items.some((one) => one.type === 'experience'), 'L7 要含 experiences 的共享经验');
    assert.ok(shared.items.some((one) => one.type === 'convention_pack'), 'L7 要含团队约定包');
    assert.ok(titles.includes('跨项目通用做法'));
    assert.ok(titles.includes('团队接入约定'));
    assert.ok(!titles.includes('只在本项目踩的坑'), '项目内经验不属于 L7');
    assert.ok(!titles.includes('本项目约定'), '项目约定包不属于 L7');

    // 共享层跨项目：换个视角（不给 project_id）结果一致
    assert.equal(listLayerItems(db, { layer: 'shared' }).total, shared.total);
  });
});
