// 列表分页：给了 page + page_size 才返回信封，没给就返回数组。
//
// 这条契约是刻意的：现有调用方（跨页查询、下拉、映射表）都按数组用，
// 不能因为加分页被打断；列表页传 page/page_size 拿信封。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync } from '../../center/src/db/store.mjs';
import {
  createMaterial,
  createProject,
  createTask,
  createTrunkChange,
  listMaterials,
  listTasks,
  listTrunkChanges,
} from '../../center/src/store.mjs';
import { createRepository, listRepositories } from '../../center/src/db/repositories.mjs';

function tempDb(name) {
  return path.join(os.tmpdir(), `sap-paging-${name}-${process.pid}-${Date.now()}.db`);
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

test('不分页：没给 page/page_size 时返回数组（老调用方不受影响）', async () => {
  withStore('plain', (db) => {
    const project = createProject(db, { name: '分页项目' });
    for (let i = 0; i < 3; i += 1) {
      createTask(db, { project_id: project.project_id, purpose: `任务 ${i}`, done_when: ['完成'] });
    }
    const rows = listTasks(db, { project_id: project.project_id });
    assert.ok(Array.isArray(rows));
    assert.equal(rows.length, 3);
  });
});

test('分页：给了 page/page_size 返回信封，按页切片且 total 正确', async () => {
  withStore('paged', (db) => {
    const project = createProject(db, { name: '分页项目 2' });
    for (let i = 0; i < 5; i += 1) {
      createTask(db, { project_id: project.project_id, purpose: `任务 ${i}`, done_when: ['完成'] });
    }
    const first = listTasks(db, { project_id: project.project_id, page: 1, page_size: 2 });
    assert.equal(Array.isArray(first), false);
    assert.equal(first.total, 5);
    assert.equal(first.page, 1);
    assert.equal(first.page_size, 2);
    assert.equal(first.items.length, 2);

    const third = listTasks(db, { project_id: project.project_id, page: 3, page_size: 2 });
    assert.equal(third.items.length, 1);
    // 页与页之间不重不漏
    const ids = new Set([...first.items, ...third.items].map((one) => one.task_id));
    assert.equal(ids.size, 3);
  });
});

test('分页：只给 page 或只给 page_size 时不分页（避免半截参数打乱列表）', async () => {
  withStore('half', (db) => {
    const project = createProject(db, { name: '半截参数项目' });
    createTask(db, { project_id: project.project_id, purpose: '唯一任务', done_when: ['完成'] });
    assert.ok(Array.isArray(listTasks(db, { project_id: project.project_id, page: 1 })));
    assert.ok(Array.isArray(listTasks(db, { project_id: project.project_id, page_size: 10 })));
  });
});

test('分页：过滤条件与分页同时生效', async () => {
  withStore('filtered', (db) => {
    const project = createProject(db, { name: '过滤分页项目' });
    const other = createProject(db, { name: '过滤分页项目 B' });
    for (let i = 0; i < 3; i += 1) {
      createTask(db, { project_id: project.project_id, purpose: `A${i}`, done_when: ['完成'] });
    }
    createTask(db, { project_id: other.project_id, purpose: 'B0', done_when: ['完成'] });

    const paged = listTasks(db, { project_id: project.project_id, page: 1, page_size: 2 });
    assert.equal(paged.total, 3);
    assert.equal(paged.items.length, 2);
    assert.ok(paged.items.every((one) => one.project_id === project.project_id));
  });
});

test('分页：材料 / 仓库 / 主干变更同样支持', async () => {
  withStore('others', (db) => {
    const project = createProject(db, { name: '其他分页项目' });
    for (let i = 0; i < 3; i += 1) {
      createMaterial(db, {
        project_id: project.project_id,
        title: `材料 ${i}`,
        kind: 'doc',
        content: 'x',
        created_by: '测试',
      });
      createRepository(db, { project_id: project.project_id, name: `仓库 ${i}`, url: `https://example.com/${i}` });
      createTrunkChange(db, {
        project_id: project.project_id,
        reason: `变更 ${i}`,
        old_item_ids: [],
        proposed_items: [{ kind: 'capability', statement: `能力 ${i}` }],
        created_by: '测试',
      });
    }

    const materials = listMaterials(db, { project_id: project.project_id, page: 1, page_size: 2 });
    assert.equal(materials.total, 3);
    assert.equal(materials.items.length, 2);

    const repos = listRepositories(db, { project_id: project.project_id, page: 1, page_size: 2 });
    assert.equal(repos.total, 3);
    assert.equal(repos.items.length, 2);

    const changes = listTrunkChanges(db, { project_id: project.project_id, page: 1, page_size: 2 });
    assert.equal(changes.total, 3);
    assert.equal(changes.items.length, 2);
  });
});
