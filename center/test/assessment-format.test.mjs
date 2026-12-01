// 评估格式测试：固定字段（类型/影响面/方案/风险/置信/需要谁参与），
// 方案必须包含「不做」，缺项直接拒绝，不做猜测补全。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openStore,
  createProject,
  createRequirement,
  createTrunkItem,
  createAssessment,
  listAssessments,
} from '../src/store.mjs';

const dbPath = path.join(os.tmpdir(), `sap-assess-format-${process.pid}-${Date.now()}.db`);

let db;
let requirementId;
let itemId;

const FULL = {
  assessed_level: 'L2',
  related_item_ids: [],
  kind_confirmed: 'feature',
  impact_modules: [{ type: 'module', ref: 'export', note: '导出模块需要改' }],
  options: [
    { name: '不做', tradeoff: '问题继续存在' },
    { name: '异步导出', tradeoff: '需要任务队列', recommended: true },
  ],
  risks: [{ text: '调用方需要改造', level: 'medium' }],
  confidence: 'medium',
  needs_people: ['后端', '数据'],
};

test.before(() => {
  db = openStore(dbPath);
  const project = createProject(db, { name: '评估格式项目' });
  const item = createTrunkItem(db, { project_id: project.project_id, kind: 'scope', statement: '范围' });
  itemId = item.item_id;
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '评估格式演示',
    kind: 'feature',
  });
  requirementId = requirement.requirement_id;
});

test.after(() => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function create(patch) {
  return createAssessment(db, {
    ...FULL,
    requirement_id: requirementId,
    related_item_ids: [itemId],
    ...patch,
  });
}

test('评估格式：完整字段往返一致', () => {
  const created = create({});
  assert.equal(created.kind_confirmed, 'feature');
  assert.equal(created.confidence, 'medium');
  assert.deepEqual(created.needs_people, ['后端', '数据']);
  assert.equal(created.options.length, 2);
  assert.equal(created.options[0].name, '不做');
  assert.equal(created.options[1].recommended, true);
  assert.equal(created.risks[0].level, 'medium');
  assert.equal(created.impact_modules[0].type, 'module');
});

test('评估格式：缺「不做」方案被拒', () => {
  assert.throws(
    () => create({ options: [{ name: '只做一次', tradeoff: '治标' }] }),
    (error) => {
      assert.equal(error.code, 'ASSESSMENT_OPTIONS_INCOMPLETE');
      assert.equal(error.status, 400);
      assert.match(error.message, /不做/);
      return true;
    },
  );
});

test('评估格式：方案缺 name 或 tradeoff 被拒', () => {
  assert.throws(
    () => create({ options: [{ name: '不做', tradeoff: '' }, { name: '做', tradeoff: 'x' }] }),
    (error) => error.code === 'ASSESSMENT_OPTIONS_INCOMPLETE',
  );
  assert.throws(
    () => create({ options: [{ name: '', tradeoff: 'x' }, { name: '不做', tradeoff: 'y' }] }),
    (error) => error.code === 'ASSESSMENT_OPTIONS_INCOMPLETE',
  );
  assert.throws(
    () => create({ options: [] }),
    (error) => error.code === 'ASSESSMENT_OPTIONS_INCOMPLETE',
  );
});

test('评估格式：风险缺 text 或等级非法被拒', () => {
  assert.throws(
    () => create({ risks: [{ level: 'high' }] }),
    (error) => error.code === 'ASSESSMENT_RISKS_INVALID',
  );
  assert.throws(
    () => create({ risks: [{ text: '风险', level: 'extreme' }] }),
    (error) => error.code === 'ASSESSMENT_RISKS_INVALID',
  );
});

test('评估格式：置信值非法被拒；影响面类型非法被拒', () => {
  assert.throws(
    () => create({ confidence: 'certain' }),
    (error) => error.code === 'ASSESSMENT_CONFIDENCE_INVALID',
  );
  assert.throws(
    () => create({ impact_modules: [{ type: 'server', ref: 'x' }] }),
    (error) => error.code === 'ASSESSMENT_IMPACT_INVALID',
  );
});

test('评估格式：旧数据读出为数组（缺省字段不返回 null）', () => {
  const rows = listAssessments(db, requirementId);
  assert.ok(rows.length > 0);
  for (const row of rows) {
    assert.ok(Array.isArray(row.options));
    assert.ok(Array.isArray(row.risks));
    assert.ok(Array.isArray(row.impact_modules));
    assert.ok(Array.isArray(row.needs_people));
  }
});
