// 记忆范围（scope）的测试：四档 platform / team / industry / project。
//
// 这里锁两件事：
//   1. scope='platform' 能建（枚举漏了它会直接抛「非法的记忆范围」）；
//   2. 读取权重顺序 project > platform > team > industry（SQL 里的 CASE 也要跟上）。
import test from 'node:test';
import assert from 'node:assert/strict';

import { createTestStore } from '../../test/center/helpers/test-db.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import {
  TRUNK_ITEM_SCOPES,
  TRUNK_ITEM_SCOPE_WEIGHT,
} from '../../center/src/db/enums.mjs';
import {
  createTrunkItem,
  listTrunkItems,
} from '../../center/src/db/trunk.mjs';

/** 建一条主干条目。 */
function add(db, projectId, scope, statement, extra = {}) {
  return createTrunkItem(db, {
    project_id: projectId,
    kind: 'business_rule',
    statement,
    scope,
    status: 'active',
    ...extra,
  });
}

test('scope 四档：platform 必须能建', async () => {
  const ctx = await createTestStore('scope-platform');
  try {
    const db = ctx.db;
    const project = createProject(db, { name: 'scope 测试项目' });

    assert.deepEqual(
      [...TRUNK_ITEM_SCOPES].sort(),
      ['industry', 'platform', 'project', 'team'],
      'scope 必须是四档',
    );

    const item = add(db, project.project_id, 'platform', '国家规范：雨水情库按 SL323-2011');
    assert.equal(item.scope, 'platform');
    assert.equal(item.status, 'active');
  } finally {
    await ctx.cleanup();
  }
});

test('读取权重：project > platform > team > industry', async () => {
  const ctx = await createTestStore('scope-weight');
  try {
    const db = ctx.db;
    const project = createProject(db, { name: '权重测试项目' });

    // 故意按反序插入，看读取顺序是否按权重排
    add(db, project.project_id, 'industry', '行业标准');
    add(db, project.project_id, 'team', '团队经验');
    add(db, project.project_id, 'platform', '平台规范');
    add(db, project.project_id, 'project', '项目特有');

    const items = listTrunkItems(db, { project_id: project.project_id });
    assert.deepEqual(
      items.map((one) => one.scope),
      ['project', 'platform', 'team', 'industry'],
      '读取顺序应为 project > platform > team > industry',
    );

    // 权重常量与顺序一致
    const scopes = ['project', 'platform', 'team', 'industry'];
    const weights = scopes.map((one) => TRUNK_ITEM_SCOPE_WEIGHT[one]);
    assert.deepEqual([...weights].sort((a, b) => a - b), weights, '权重应严格递增');
  } finally {
    await ctx.cleanup();
  }
});

test('非法 scope 仍然被拒绝', async () => {
  const ctx = await createTestStore('scope-invalid');
  try {
    const db = ctx.db;
    const project = createProject(db, { name: '非法 scope 项目' });
    assert.throws(
      () => add(db, project.project_id, 'global', '不该成功'),
      /非法的记忆范围/,
    );
  } finally {
    await ctx.cleanup();
  }
});

test('按 scope 过滤', async () => {
  const ctx = await createTestStore('scope-filter');
  try {
    const db = ctx.db;
    const project = createProject(db, { name: '过滤测试项目' });
    add(db, project.project_id, 'platform', '平台规范 A');
    add(db, project.project_id, 'platform', '平台规范 B');
    add(db, project.project_id, 'project', '项目特有');

    assert.equal(listTrunkItems(db, { project_id: project.project_id, scope: 'platform' }).length, 2);
    assert.equal(listTrunkItems(db, { project_id: project.project_id, scope: 'project' }).length, 1);
    assert.equal(listTrunkItems(db, { project_id: project.project_id }).length, 3);
  } finally {
    await ctx.cleanup();
  }
});