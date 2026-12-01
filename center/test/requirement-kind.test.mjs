// 需求类型测试：类型决定评估与拆解问什么，不是优先级。
// 背景：需求分很多种——缺陷、优化、新功能、方向性提案、约束变更。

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
  getRequirement,
  listRequirements,
  updateRequirementStatus,
  REQUIREMENT_KINDS,
} from '../src/store.mjs';

const dbPath = path.join(os.tmpdir(), `sap-req-kind-${process.pid}-${Date.now()}.db`);

let db;

test.before(() => {
  db = openStore(dbPath);
});

test.after(() => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

const OPTIONS = [
  { name: '不做', tradeoff: '维持现状' },
  { name: '实施', tradeoff: '需要改动', recommended: true },
];

test('需求类型：合法值可写入，默认 other，非法值报错', () => {
  const project = createProject(db, { name: '类型项目' });

  const plain = createRequirement(db, { project_id: project.project_id, raw_text: '未分类' });
  assert.equal(plain.kind, 'other');

  for (const kind of REQUIREMENT_KINDS) {
    if (kind === 'other') continue;
    const created = createRequirement(db, {
      project_id: project.project_id,
      raw_text: `类型 ${kind}`,
      kind,
    });
    assert.equal(created.kind, kind);
  }

  assert.throws(
    () => createRequirement(db, { project_id: project.project_id, raw_text: '非法类型', kind: 'refactor' }),
    (error) => {
      assert.equal(error.code, 'REQUIREMENT_KIND_INVALID');
      assert.equal(error.status, 400);
      return true;
    },
  );
});

test('需求类型：列表可按类型过滤，PATCH 可改类型并写事件', () => {
  const project = createProject(db, { name: '类型过滤项目' });
  createRequirement(db, { project_id: project.project_id, raw_text: '缺陷一', kind: 'bug' });
  createRequirement(db, { project_id: project.project_id, raw_text: '优化一', kind: 'optimization' });

  assert.equal(listRequirements(db, { project_id: project.project_id, kind: 'bug' }).length, 1);
  assert.equal(
    listRequirements(db, { project_id: project.project_id, kind: 'optimization' }).length,
    1,
  );
  assert.throws(
    () => listRequirements(db, { project_id: project.project_id, kind: 'bogus' }),
    (error) => error.code === 'REQUIREMENT_KIND_INVALID',
  );

  const target = listRequirements(db, { project_id: project.project_id, kind: 'bug' })[0];
  const updated = updateRequirementStatus(db, target.requirement_id, target.status, { kind: 'feature' });
  assert.equal(updated.kind, 'feature');
});

test('需求类型：评估确认类型后写回需求；类型未确认时拒绝评估', () => {
  const project = createProject(db, { name: '类型确认项目' });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: '类型确认范围',
  });

  // 需求仍是 other 且评估没给 kind_confirmed → 拒绝。
  const untyped = createRequirement(db, { project_id: project.project_id, raw_text: '类型未定' });
  assert.throws(
    () => createAssessment(db, {
      requirement_id: untyped.requirement_id,
      assessed_level: 'L2',
      related_item_ids: [item.item_id],
      options: OPTIONS,
    }),
    (error) => {
      assert.equal(error.code, 'REQUIREMENT_KIND_REQUIRED');
      assert.equal(error.status, 400);
      return true;
    },
  );

  // 评估里给出类型 → 需求类型被写回。
  const confirmed = createAssessment(db, {
    requirement_id: untyped.requirement_id,
    assessed_level: 'L2',
    related_item_ids: [item.item_id],
    options: OPTIONS,
    kind_confirmed: 'direction',
  });
  assert.equal(confirmed.kind_confirmed, 'direction');
  assert.equal(getRequirement(db, untyped.requirement_id).kind, 'direction');

  // 已经确认过类型的需求，后续评估无需重复确认。
  const again = createAssessment(db, {
    requirement_id: untyped.requirement_id,
    assessed_level: 'undecided',
    options: OPTIONS,
  });
  assert.equal(again.assessed_level, 'undecided');
});
