// 判断点：方向性需求不整条通过，而是拆成若干可判断的主张逐条裁决。
// 设计依据：用户明确提出「大方向需求里有部分合理、部分不合理，实际是在多人会议中逐条过的」。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore } from '../src/db/store.mjs';
import { createProject } from '../src/db/projects.mjs';
import { createRequirement, createDecision, getRequirement } from '../src/db/requirements.mjs';
import {
  addJudgment,
  addJudgments,
  assertDirectionJudged,
  deleteJudgment,
  getJudgment,
  judgePoint,
  judgmentSummary,
  listJudgments,
} from '../src/db/judgments.mjs';

const dbPath = path.join(os.tmpdir(), `sap-judgments-${process.pid}-${Date.now()}.db`);
const db = openStore(dbPath);

test.after(() => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function seedRequirement(kind = 'direction') {
  const project = createProject(db, { name: `判断点-${Date.now()}-${Math.random()}` });
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '做一个预警能力：支持雨量、水位、干旱、大风，并统一推送',
    kind,
  });
  return { project, requirement };
}

test('批量登记判断点，汇总为未决', () => {
  const { requirement } = seedRequirement();
  const created = addJudgments(db, requirement.requirement_id, [
    { text: '预警应按指标类型通用化' },
    { text: '先只做雨量预警，其余后续再说' },
  ], { created_by: '会议' });

  assert.equal(created.length, 2);
  assert.deepEqual(created.map((row) => row.order_index), [0, 1]);
  const summary = judgmentSummary(db, requirement.requirement_id);
  assert.deepEqual(summary, { total: 2, reasonable: 0, unreasonable: 0, undecided: 2 });
});

test('逐条裁决并汇总', () => {
  const { requirement } = seedRequirement();
  const [first, second] = addJudgments(db, requirement.requirement_id, [
    { text: '预警应按指标类型通用化' },
    { text: '推送全部走短信' },
  ]);

  judgePoint(db, first.judgment_id, { verdict: 'reasonable', reason: '四种预警骨架相同', judged_by: '张' });
  judgePoint(db, second.judgment_id, { verdict: 'unreasonable', reason: '短信成本高，应支持多通道', judged_by: '李' });

  const summary = judgmentSummary(db, requirement.requirement_id);
  assert.deepEqual(summary, { total: 2, reasonable: 1, unreasonable: 1, undecided: 0 });

  const stored = getJudgment(db, first.judgment_id);
  assert.equal(stored.verdict, 'reasonable');
  assert.equal(stored.judged_by, '张');
  assert.ok(stored.judged_at);
});

test('裁决必须给理由与署名', () => {
  const { requirement } = seedRequirement();
  const [row] = addJudgments(db, requirement.requirement_id, [{ text: '统一推送' }]);

  assert.throws(
    () => judgePoint(db, row.judgment_id, { verdict: 'reasonable', reason: '', judged_by: '张' }),
    (err) => err.code === 'JUDGMENT_REASON_REQUIRED',
  );
  assert.throws(
    () => judgePoint(db, row.judgment_id, { verdict: 'reasonable', reason: '有道理' }),
    (err) => err.code === 'JUDGMENT_JUDGE_REQUIRED',
  );
  assert.throws(
    () => judgePoint(db, row.judgment_id, { verdict: 'undecided', reason: '再看看', judged_by: '张' }),
    (err) => err.code === 'JUDGMENT_VERDICT_INVALID',
  );
});

test('方向性需求未拆判断点时不能通过，也不能改级', () => {
  const { requirement } = seedRequirement();

  assert.throws(
    () => createDecision(db, {
      requirement_id: requirement.requirement_id,
      conclusion: 'accepted',
      final_level: 'L1',
      confirmed_by: '张',
    }),
    (err) => err.code === 'JUDGMENTS_REQUIRED',
  );

  assert.throws(
    () => createDecision(db, {
      requirement_id: requirement.requirement_id,
      conclusion: 'relevelled',
      final_level: 'L1',
      reason: '影响面大',
      confirmed_by: '张',
    }),
    (err) => err.code === 'JUDGMENTS_REQUIRED',
  );
});

test('方向性需求仍有未决判断点时不能通过，并列出未决项', () => {
  const { requirement } = seedRequirement();
  const [first, second] = addJudgments(db, requirement.requirement_id, [
    { text: '统一推送' },
    { text: '先做雨量' },
  ]);
  judgePoint(db, first.judgment_id, { verdict: 'reasonable', reason: '合理', judged_by: '张' });

  assert.throws(
    () => createDecision(db, {
      requirement_id: requirement.requirement_id,
      conclusion: 'accepted',
      final_level: 'L1',
      confirmed_by: '张',
    }),
    (err) => err.code === 'JUDGMENTS_PENDING' && err.details.pending.includes('先做雨量'),
  );

  judgePoint(db, second.judgment_id, { verdict: 'unreasonable', reason: '客户要多种', judged_by: '张' });
  const decision = createDecision(db, {
    requirement_id: requirement.requirement_id,
    conclusion: 'accepted',
    final_level: 'L1',
    confirmed_by: '张',
  });
  assert.equal(decision.conclusion, 'accepted');
  assert.equal(getRequirement(db, requirement.requirement_id).status, 'accepted');
});

test('非方向性需求不受判断点门禁影响', () => {
  const { requirement } = seedRequirement('bug');
  const decision = createDecision(db, {
    requirement_id: requirement.requirement_id,
    conclusion: 'accepted',
    final_level: 'L2',
    confirmed_by: '张',
  });
  assert.equal(decision.conclusion, 'accepted');

  // assertDirectionJudged 对非 direction 直接放行
  assert.doesNotThrow(() => assertDirectionJudged(db, getRequirement(db, requirement.requirement_id)));
});

test('重复主张被拒绝，删除后不再计入汇总', () => {
  const { requirement } = seedRequirement();
  addJudgment(db, { requirement_id: requirement.requirement_id, text: '统一推送' });
  assert.throws(
    () => addJudgment(db, { requirement_id: requirement.requirement_id, text: '统一推送' }),
    (err) => err.code === 'JUDGMENT_DUPLICATED',
  );

  const rows = listJudgments(db, requirement.requirement_id);
  deleteJudgment(db, rows[0].judgment_id);
  assert.equal(judgmentSummary(db, requirement.requirement_id).total, 0);
});

test('判断点必须挂在真实需求上', () => {
  assert.throws(
    () => addJudgment(db, { requirement_id: 'req_missing', text: '不存在的需求' }),
    (err) => err.code === 'REQUIREMENT_NOT_FOUND',
  );
});
