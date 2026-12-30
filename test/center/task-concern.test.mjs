// 任务关注点：一条需求天然跨几条责任线，拆解按关注点切，不按功能点切。
// 设计依据：用户原话——前端多展示一个信息，数据源、数据处理、展示各要有人解决。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createTrunkItem, confirmTrunkItem } from '../../center/src/db/trunk.mjs';
import { createRequirement, createAssessment } from '../../center/src/db/requirements.mjs';
import { createTask, getTask, taskConcernCoverage } from '../../center/src/db/tasks.mjs';

const dbPath = path.join(os.tmpdir(), `sap-concern-${process.pid}-${Date.now()}.db`);
const db = await openStoreAsync(dbPath);

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function seed(modules = []) {
  const project = createProject(db, { name: `关注点-${Date.now()}-${Math.random()}` });
  const item = confirmTrunkItem(db, createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'interface',
    statement: '页面与接口统一前缀',
    created_by: '测试',
  }).item_id, { confirmed_by: '测试' });
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '订单列表要多显示一个客户等级',
    kind: 'feature',
  });
  if (modules.length) {
    createAssessment(db, {
      requirement_id: requirement.requirement_id,
      assessed_level: 'L2',
      related_item_ids: [item.item_id],
      impact_summary: '跨模块',
      impact_modules: modules,
      options: [
        { name: '不做', tradeoff: '列表信息不全', recommended: false },
        { name: '补数据源后展示', tradeoff: '需要客户服务配合', recommended: true },
      ],
      assessor_type: 'human',
      assessor_id: '测试',
    });
  }
  return { project, item, requirement };
}

function addTask(projectId, requirementId, itemId, concern) {
  return createTask(db, {
    project_id: projectId,
    requirement_id: requirementId,
    purpose: `做 ${concern}`,
    done_when: ['可验证'],
    serves_item_ids: [itemId],
    concern,
  });
}

test('关注点写入并按枚举校验', async () => {
  const { project, item, requirement } = seed();
  const task = addTask(project.project_id, requirement.requirement_id, item.item_id, 'data_source');
  assert.equal(task.concern, 'data_source');

  const fallback = addTask(project.project_id, requirement.requirement_id, item.item_id, undefined);
  assert.equal(fallback.concern, 'other');

  assert.throws(
    () => addTask(project.project_id, requirement.requirement_id, item.item_id, 'frontend'),
    (err) => err.code === 'TASK_CONCERN_INVALID',
  );
});

test('跨模块需求缺少数据来源时报告缺口', async () => {
  const { project, item, requirement } = seed([
    { type: 'module', ref: 'order', note: '列表展示' },
    { type: 'module', ref: 'customer', note: '客户等级来源' },
  ]);
  addTask(project.project_id, requirement.requirement_id, item.item_id, 'presentation');

  const coverage = taskConcernCoverage(db, requirement.requirement_id);
  assert.equal(coverage.cross_module, true);
  assert.deepEqual(coverage.missing, ['data_source', 'processing']);
});

test('跨模块需求补齐关注点后无缺口', async () => {
  const { project, item, requirement } = seed([
    { type: 'module', ref: 'order', note: '列表展示' },
    { type: 'module', ref: 'customer', note: '客户等级来源' },
  ]);
  addTask(project.project_id, requirement.requirement_id, item.item_id, 'data_source');
  addTask(project.project_id, requirement.requirement_id, item.item_id, 'processing');
  addTask(project.project_id, requirement.requirement_id, item.item_id, 'presentation');

  const coverage = taskConcernCoverage(db, requirement.requirement_id);
  assert.deepEqual(coverage.missing, []);
  assert.equal(coverage.concerns.find((one) => one.concern === 'data_source').covered, true);
});

test('单模块需求不强制关注点，缺失列表为空', async () => {
  const { project, item, requirement } = seed([
    { type: 'module', ref: 'order', note: '只改列表组件' },
  ]);
  addTask(project.project_id, requirement.requirement_id, item.item_id, 'presentation');

  const coverage = taskConcernCoverage(db, requirement.requirement_id);
  assert.equal(coverage.cross_module, false);
  assert.deepEqual(coverage.missing, []);
});

test('覆盖计算只统计该需求下的任务', async () => {
  const { project, item, requirement } = seed([
    { type: 'module', ref: 'a', note: 'x' },
    { type: 'module', ref: 'b', note: 'y' },
  ]);
  const other = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '另一个需求',
    kind: 'feature',
  });
  addTask(project.project_id, other.requirement_id, item.item_id, 'data_source');

  const coverage = taskConcernCoverage(db, requirement.requirement_id);
  assert.deepEqual(coverage.missing, ['data_source', 'processing', 'presentation']);
  assert.equal(getTask(db, addTask(project.project_id, requirement.requirement_id, item.item_id, 'processing').task_id).concern, 'processing');
});
