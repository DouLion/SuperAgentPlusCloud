// 需求类型测试（P13 简化）：3 种类型，旧值自动映射。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openStoreAsync,
  createProject,
  createRequirement,
  createTrunkItem,
  createAssessment,
  getRequirement,
  listRequirements,
  updateRequirementStatus,
  REQUIREMENT_KINDS,
} from '../../center/src/store.mjs';

const dbPath = path.join(os.tmpdir(), `sap-req-kind-${process.pid}-${Date.now()}.db`);

let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
});

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

const OPTIONS = [
  { name: '不做', tradeoff: '维持现状' },
  { name: '实施', tradeoff: '需要改动', recommended: true },
];

test('需求类型：合法值可写入，默认 issue，非法值报错，旧值自动映射', async () => {
  const project = createProject(db, { name: '类型项目' });

  const plain = createRequirement(db, { project_id: project.project_id, raw_text: '未分类' });
  assert.equal(plain.kind, 'issue');

  for (const kind of REQUIREMENT_KINDS) {
    const created = createRequirement(db, {
      project_id: project.project_id,
      raw_text: `类型 ${kind}`,
      kind,
    });
    assert.equal(created.kind, kind);
  }

  // 旧枚举自动映射到新枚举。
  assert.equal(
    createRequirement(db, { project_id: project.project_id, raw_text: '旧缺陷', kind: 'bug' }).kind,
    'issue',
  );
  assert.equal(
    createRequirement(db, { project_id: project.project_id, raw_text: '旧方向', kind: 'direction' }).kind,
    'change',
  );

  assert.throws(
    () => createRequirement(db, { project_id: project.project_id, raw_text: '非法类型', kind: 'refactor' }),
    (error) => {
      assert.equal(error.code, 'REQUIREMENT_KIND_INVALID');
      assert.equal(error.status, 400);
      return true;
    },
  );
});

test('需求类型：列表可按类型过滤，PATCH 可改类型并写事件', async () => {
  const project = createProject(db, { name: '类型过滤项目' });
  createRequirement(db, { project_id: project.project_id, raw_text: '问题一', kind: 'issue' });
  createRequirement(db, { project_id: project.project_id, raw_text: '改进一', kind: 'improvement' });

  assert.equal(listRequirements(db, { project_id: project.project_id, kind: 'issue' }).length, 1);
  assert.equal(
    listRequirements(db, { project_id: project.project_id, kind: 'improvement' }).length,
    1,
  );
  assert.throws(
    () => listRequirements(db, { project_id: project.project_id, kind: 'bogus' }),
    (error) => error.code === 'REQUIREMENT_KIND_INVALID',
  );

  const target = listRequirements(db, { project_id: project.project_id, kind: 'issue' })[0];
  const updated = updateRequirementStatus(db, target.requirement_id, target.status, { kind: 'change' });
  assert.equal(updated.kind, 'change');
});

test('需求类型：评估可确认类型并写回；未确认也能评估', async () => {
  const project = createProject(db, { name: '类型确认项目' });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: '类型确认范围',
  });

  // P13：类型未确认也能评估。
  const untyped = createRequirement(db, { project_id: project.project_id, raw_text: '类型未定' });
  const first = createAssessment(db, {
    requirement_id: untyped.requirement_id,
    assessed_level: 'L2',
    related_item_ids: [item.item_id],
  });
  assert.equal(first.assessed_level, 'L2');

  // 评估里给出类型 → 需求类型被写回。
  const confirmed = createAssessment(db, {
    requirement_id: untyped.requirement_id,
    assessed_level: 'L2',
    related_item_ids: [item.item_id],
    kind_confirmed: 'change',
  });
  assert.equal(confirmed.kind_confirmed, 'change');
  assert.equal(getRequirement(db, untyped.requirement_id).kind, 'change');

  // 已经确认过类型的需求，后续评估无需重复确认。
  const again = createAssessment(db, {
    requirement_id: untyped.requirement_id,
    assessed_level: 'undecided',
  });
  assert.equal(again.assessed_level, 'undecided');
});
