// P0 §3.1 / P0-spec §4.1：Today 聚合。
// 覆盖：必填校验、404/403、聚合正确性、counts 与 total 同源、分页、空态、
// 依赖批量解析（不 N+1）、HTTP 错误信封。
// 说明：整个文件共用一个临时库（建库迁移成本高），每个测试用独立项目隔离。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { buildToday } from '../../center/src/db/today.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createActor, setActorStatus } from '../../center/src/db/actors.mjs';
import { createDecision, createRequirement } from '../../center/src/db/requirements.mjs';
import { createTask } from '../../center/src/db/tasks.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createTrunkChange } from '../../center/src/db/changes.mjs';
import { addImpact } from '../../center/src/db/impacts.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { ROUTES as TODAY_ROUTES } from '../../center/src/http/routes/today.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-today-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

function seedProject(name = 'Today 项目') {
  return createProject(db, { name: `${name}-${tag()}`, purpose: 'Today 测试' });
}

function seedActor(name = '张三') {
  return createActor(db, { type: 'human', display_name: `${name}-${tag()}` });
}

function seedTrunkItem(projectId, statement = '登录后回到上一页') {
  return createTrunkItem(db, {
    project_id: projectId,
    kind: 'goal',
    statement,
    rationale: '减少登录后的跳转丢失',
    status: 'active',
    created_by: 'seed',
  });
}

function seedTask(projectId, itemId, patch = {}) {
  return createTask(db, {
    project_id: projectId,
    purpose: `任务-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
    ...patch,
  });
}

test('Today：project_id / actor_id 缺失返回 400 错误码', async () => {
  const actor = seedActor();
  assert.throws(
    () => buildToday(db, { actor_id: actor.actor_id }),
    (error) => error.code === 'TODAY_PROJECT_REQUIRED' && error.status === 400,
  );

  const project = seedProject();
  assert.throws(
    () => buildToday(db, { project_id: project.project_id }),
    (error) => error.code === 'TODAY_ACTOR_REQUIRED' && error.status === 400,
  );
});

test('Today：项目/主体不存在 404，非 active 主体 403', async () => {
  const actor = seedActor();
  assert.throws(
    () => buildToday(db, { project_id: 'prj_missing', actor_id: actor.actor_id }),
    (error) => error.code === 'PROJECT_NOT_FOUND' && error.status === 404,
  );

  const project = seedProject();
  assert.throws(
    () => buildToday(db, { project_id: project.project_id, actor_id: 'act_missing' }),
    (error) => error.code === 'ACTOR_NOT_FOUND' && error.status === 404,
  );

  setActorStatus(db, actor.actor_id, 'disabled');
  assert.throws(
    () => buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id }),
    (error) => error.code === 'ACTOR_INACTIVE' && error.status === 403,
  );
});

test('Today：聚合需要我处理、受阻、待检查影响与 Agent 活动', async () => {
  const project = seedProject();
  const actor = seedActor();
  const itemId = seedTrunkItem(project.project_id).item_id;

  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '登录后回到上一页',
    kind: 'bug',
    status: 'submitted',
    author: actor.actor_id,
  });
  const reviewTask = seedTask(project.project_id, itemId, {
    purpose: '实现 Today 聚合',
    status: 'submitted',
    requirement_id: requirement.requirement_id,
    created_by: actor.actor_id,
  });
  const change = createTrunkChange(db, {
    project_id: project.project_id,
    reason: '调整登录跳转',
    created_by: actor.actor_id,
  });
  const impact = addImpact(db, {
    source_type: 'trunk_change',
    source_id: change.change_id,
    target_type: 'task',
    target_id: reviewTask.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: '影响登录跳转',
  });
  const reworkTask = seedTask(project.project_id, itemId, {
    purpose: '被打回的任务',
    status: 'rework',
  });
  const dependency = seedTask(project.project_id, itemId, { purpose: '前置任务' });
  const blockedTask = seedTask(project.project_id, itemId, {
    purpose: '依赖前置的任务',
    blocked_by: [dependency.task_id],
  });
  const claimedTask = seedTask(project.project_id, itemId, { purpose: '被认领的任务' });
  claimTask(db, claimedTask.task_id, actor.actor_id, { role: 'owner' });

  const today = buildToday(db, {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    limit: 20,
  });

  assert.equal(today.project.project_id, project.project_id);
  assert.equal(today.actor.actor_id, actor.actor_id);
  assert.match(today.generated_at, /Z$/);

  // counts 与列表 total 同源
  assert.deepEqual(Object.keys(today.counts).sort(), [
    'blocked',
    'impacts_to_check',
    'memory_health',
    'needs_you',
  ]);
  assert.equal(today.counts.needs_you, today.needs_you.total);
  assert.equal(today.counts.blocked, today.blocked.total);
  assert.equal(today.counts.impacts_to_check, today.impacts_to_check.total);
  assert.equal(today.counts.memory_health, today.memory.memory_health);

  // needs_you 覆盖四类
  const kinds = today.needs_you.items.map((item) => item.kind);
  assert.ok(kinds.includes('requirement'), '应包含待评估需求');
  assert.ok(kinds.includes('task'), '应包含待评审任务');
  assert.ok(kinds.includes('impact'), '应包含待检查影响');
  assert.ok(kinds.includes('change'), '应包含开放变更');
  assert.equal(today.needs_you.total, 4);

  // 元素结构：meta 是 {label,value}[]，href 是前端路由
  for (const item of today.needs_you.items) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.title, 'string');
    assert.equal(typeof item.status, 'string');
    assert.equal(item.project_id, project.project_id);
    assert.ok(Array.isArray(item.meta) && item.meta.length > 0);
    for (const meta of item.meta) {
      assert.equal(typeof meta.label, 'string');
      assert.equal(typeof meta.value, 'string');
    }
    assert.ok(item.href.startsWith('/sap-cloud/project/'));
    assert.ok(!item.href.includes('/sap-cloud/api'));
    assert.match(item.updated_at, /Z$/);
  }

  // blocked：rework + 依赖未满足
  const blockedIds = today.blocked.items.map((item) => item.id);
  assert.ok(blockedIds.includes(reworkTask.task_id));
  assert.ok(blockedIds.includes(blockedTask.task_id));
  assert.ok(!blockedIds.includes(dependency.task_id));
  assert.equal(today.blocked.total, 2);
  const dependencyItem = today.blocked.items.find((item) => item.id === blockedTask.task_id);
  assert.equal(dependencyItem.reason, 'dependency');
  assert.deepEqual(dependencyItem.blocked_by_pending, [dependency.task_id]);

  // impacts_to_check
  assert.equal(today.impacts_to_check.total, 1);
  assert.equal(today.impacts_to_check.items[0].id, impact.impact_item_id);
  assert.equal(today.impacts_to_check.items[0].status, 'to_check');
  assert.equal(today.impacts_to_check.items[0].target_type, 'task');

  // agent_activity：认领活动
  assert.ok(today.agent_activity.total >= 1);
  assert.ok(today.agent_activity.items.some((item) => item.actor_id === actor.actor_id));
  const claimItem = today.agent_activity.items.find((item) => item.actor_id === actor.actor_id);
  assert.equal(claimItem.kind, 'activity');
  assert.equal(claimItem.object_type, 'task');
  assert.ok(claimItem.actor_name);

  // recent_events
  assert.ok(today.recent_events.total > 0);
  assert.ok(today.recent_events.items.every((item) => item.kind === 'event'));

  // memory
  assert.equal(today.memory.registry_profile, 'default');
  assert.ok(today.memory.layer_count >= 1);
  assert.equal(today.memory.stale_decisions, 0);
  assert.equal(today.memory.missing_rationale, 0);
  assert.ok(today.memory.definitions.stale_decisions);
  assert.ok(today.memory.href.startsWith('/sap-cloud/project/'));
});

test('Today：依赖满足后不再计入受阻', async () => {
  const project = seedProject();
  const actor = seedActor();
  const itemId = seedTrunkItem(project.project_id).item_id;

  const dependency = seedTask(project.project_id, itemId, { purpose: '前置任务' });
  const blockedTask = seedTask(project.project_id, itemId, {
    purpose: '依赖前置的任务',
    blocked_by: [dependency.task_id],
  });

  const before = buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id });
  assert.equal(before.blocked.total, 1);

  // 前置任务验收通过后，依赖视为满足。
  db.prepare("UPDATE tasks SET status = 'accepted' WHERE task_id = ?").run(dependency.task_id);

  const after = buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id });
  assert.equal(after.blocked.total, 0);
  assert.ok(!after.blocked.items.some((item) => item.id === blockedTask.task_id));
});

test('Today：limit 默认 5、最大 20，offset 分页不重复', async () => {
  const project = seedProject();
  const actor = seedActor();
  for (let index = 0; index < 8; index += 1) {
    createRequirement(db, {
      project_id: project.project_id,
      raw_text: `分页需求 ${index}`,
      kind: 'feature',
      status: 'submitted',
      author: actor.actor_id,
    });
  }

  const defaults = buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id });
  assert.equal(defaults.needs_you.limit, 5);
  assert.equal(defaults.needs_you.items.length, 5);
  assert.equal(defaults.needs_you.total, 8);
  assert.equal(defaults.needs_you.has_more, true);

  const first = buildToday(db, {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    limit: 3,
  });
  const second = buildToday(db, {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    limit: 3,
    offset: 3,
  });
  assert.equal(first.needs_you.items.length, 3);
  assert.equal(second.needs_you.items.length, 3);
  const firstIds = first.needs_you.items.map((item) => item.id);
  const secondIds = second.needs_you.items.map((item) => item.id);
  assert.deepEqual(firstIds.filter((id) => secondIds.includes(id)), []);

  const last = buildToday(db, {
    project_id: project.project_id,
    actor_id: actor.actor_id,
    limit: 3,
    offset: 6,
  });
  assert.equal(last.needs_you.items.length, 2);
  assert.equal(last.needs_you.has_more, false);

  // 非法 / 越界 limit 归一化
  assert.equal(
    buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id, limit: 'abc' })
      .needs_you.limit,
    5,
  );
  assert.equal(
    buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id, limit: 0 })
      .needs_you.limit,
    1,
  );
  assert.equal(
    buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id, limit: 999 })
      .needs_you.limit,
    20,
  );
});

test('Today：空项目返回空摘要与 counts 0', async () => {
  const project = seedProject('空项目');
  const actor = seedActor('空主体');

  const today = buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id });

  assert.equal(today.needs_you.total, 0);
  assert.deepEqual(today.needs_you.items, []);
  assert.deepEqual(today.blocked.items, []);
  assert.deepEqual(today.impacts_to_check.items, []);
  assert.deepEqual(today.agent_activity.items, []);
  // 空项目只有 createProject 写入的 project.created 事件。
  assert.equal(today.recent_events.total, 1);
  assert.equal(today.recent_events.items[0].event_type, 'project.created');
  assert.equal(today.counts.needs_you, 0);
  assert.equal(today.counts.blocked, 0);
  assert.equal(today.counts.impacts_to_check, 0);
  assert.equal(today.counts.memory_health, 0);
  assert.equal(today.memory.memory_health, 0);
});

test('Today：记忆健康统计陈旧决定与缺失理由', async () => {
  const project = seedProject();
  const actor = seedActor();

  // active 主干条目缺少 rationale
  createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'business_rule',
    statement: '没有理由的规则',
    status: 'active',
    created_by: actor.actor_id,
  });

  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '需要决定的需求',
    kind: 'feature',
    status: 'submitted',
    author: actor.actor_id,
  });
  // 120 天前确认、且没有理由的决定
  createDecision(db, {
    requirement_id: requirement.requirement_id,
    conclusion: 'accepted',
    final_level: 'L3',
    confirmed_by: actor.actor_id,
    confirmed_at: new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString(),
  });

  const today = buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id });

  assert.equal(today.memory.stale_decisions, 1);
  assert.equal(today.memory.missing_rationale, 2);
  assert.equal(today.memory.memory_health, 3);
  assert.equal(today.counts.memory_health, 3);
  assert.equal(today.memory.active_trunk_items, 1);
  assert.ok(today.memory.missing_rationale_ratio > 0);
  assert.equal(today.memory.total_decisions, 1);
});

test('Today：依赖批量解析，查询次数不随任务数增长', async () => {
  const project = seedProject();
  const actor = seedActor();
  const itemId = seedTrunkItem(project.project_id).item_id;

  const measure = () => {
    const original = db.prepare.bind(db);
    let calls = 0;
    db.prepare = (sql) => {
      calls += 1;
      return original(sql);
    };
    try {
      buildToday(db, { project_id: project.project_id, actor_id: actor.actor_id });
    } finally {
      db.prepare = original;
    }
    return calls;
  };

  for (let index = 0; index < 5; index += 1) {
    seedTask(project.project_id, itemId, {
      purpose: `批量任务 ${index}`,
      blocked_by: [`task_missing_${index}`],
    });
  }
  const small = measure();

  for (let index = 5; index < 35; index += 1) {
    seedTask(project.project_id, itemId, {
      purpose: `批量任务 ${index}`,
      blocked_by: [`task_missing_${index}`],
    });
  }
  const large = measure();

  assert.ok(small <= 30, `查询次数偏多：${small}`);
  assert.ok(large <= small + 1, `查询次数随任务数增长：${small} → ${large}`);
});

test('HTTP：GET /today 返回 200；缺参 400；项目不存在 404', async () => {
  const project = seedProject();
  const actor = seedActor();
  const server = createServer(db, { routes: TODAY_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(
      `${base}/today?project_id=${project.project_id}&actor_id=${actor.actor_id}`,
    );
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.project.project_id, project.project_id);
    assert.equal(body.actor.actor_id, actor.actor_id);
    assert.equal(body.counts.needs_you, body.needs_you.total);

    const missing = await fetch(`${base}/today?actor_id=${actor.actor_id}`);
    assert.equal(missing.status, 400);
    const missingBody = await missing.json();
    assert.equal(missingBody.ok, false);
    assert.equal(missingBody.code, 'TODAY_PROJECT_REQUIRED');
    assert.equal(typeof missingBody.error, 'string');

    const notFound = await fetch(
      `${base}/today?project_id=prj_missing&actor_id=${actor.actor_id}`,
    );
    assert.equal(notFound.status, 404);
    assert.equal((await notFound.json()).code, 'PROJECT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// P2 §4 / P2-spec §6.6 F20–F25：project_id=all 跨项目聚合。

test('Today：project_id=all 聚合所有 active 项目，counts 与 projects[] 求和一致', async () => {
  const actor = seedActor('跨项目主体');
  const projectA = seedProject('跨项目A');
  const projectB = seedProject('跨项目B');
  // 非 active 项目：数据必须被排除。
  const projectC = createProject(db, {
    name: `跨项目C-暂停-${tag()}`,
    purpose: '不应计入 all',
    status: 'paused',
  });

  const itemA = seedTrunkItem(projectA.project_id);
  const itemB = seedTrunkItem(projectB.project_id);

  // A：待评估需求 + 待评审任务 + 开放变更 + 待检查影响
  createRequirement(db, {
    project_id: projectA.project_id,
    raw_text: 'A 待评估需求',
    kind: 'bug',
    status: 'submitted',
    author: actor.actor_id,
  });
  const taskA = seedTask(projectA.project_id, itemA.item_id, {
    purpose: 'A 待评审任务',
    status: 'submitted',
    created_by: actor.actor_id,
  });
  const changeA = createTrunkChange(db, {
    project_id: projectA.project_id,
    reason: 'A 开放变更',
    created_by: actor.actor_id,
  });
  addImpact(db, {
    source_type: 'trunk_change',
    source_id: changeA.change_id,
    target_type: 'task',
    target_id: taskA.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'A 待检查影响',
  });

  // B：待评估需求 + rework 受阻 + 待检查影响
  createRequirement(db, {
    project_id: projectB.project_id,
    raw_text: 'B 待评估需求',
    kind: 'feature',
    status: 'needs_info',
    author: actor.actor_id,
  });
  seedTask(projectB.project_id, itemB.item_id, { purpose: 'B 被打回任务', status: 'rework' });
  const changeB = createTrunkChange(db, {
    project_id: projectB.project_id,
    reason: 'B 开放变更',
    created_by: actor.actor_id,
  });
  addImpact(db, {
    source_type: 'trunk_change',
    source_id: changeB.change_id,
    target_type: 'task',
    target_id: taskA.task_id,
    assessment_status: 'to_check',
    owner_id: actor.actor_id,
    reason: 'B 待检查影响',
  });

  // C（非 active）：待评估需求，必须被排除
  const requirementC = createRequirement(db, {
    project_id: projectC.project_id,
    raw_text: 'C 待评估需求',
    kind: 'bug',
    status: 'submitted',
    author: actor.actor_id,
  });

  const all = buildToday(db, { project_id: 'all', actor_id: actor.actor_id, limit: 20 });

  // F24：all 不是项目 ID，不 404；project 为 null，scope 为 all
  assert.equal(all.scope, 'all');
  assert.equal(all.project, null);
  assert.equal(all.projects_truncated, false);
  assert.ok(Array.isArray(all.projects));

  const summaryIds = all.projects.map((row) => row.project_id);
  assert.ok(summaryIds.includes(projectA.project_id));
  assert.ok(summaryIds.includes(projectB.project_id));
  assert.ok(!summaryIds.includes(projectC.project_id), '非 active 项目不应计入 all');

  // F25 / 验收：counts.X === X.total === sum(projects[].counts.X)
  const sum = (key) => all.projects.reduce((total, row) => total + row.counts[key], 0);
  for (const key of ['needs_you', 'blocked', 'impacts_to_check', 'memory_health']) {
    assert.equal(all.counts[key], sum(key), `${key} 与 projects[] 求和不一致`);
  }
  assert.equal(all.counts.needs_you, all.needs_you.total);
  assert.equal(all.counts.blocked, all.blocked.total);
  assert.equal(all.counts.impacts_to_check, all.impacts_to_check.total);
  assert.equal(all.counts.memory_health, all.memory.memory_health);

  // projects[].counts 与单项目结果一致
  const singleA = buildToday(db, { project_id: projectA.project_id, actor_id: actor.actor_id });
  const summaryA = all.projects.find((row) => row.project_id === projectA.project_id);
  assert.deepEqual(summaryA.counts, singleA.counts);
  assert.equal(summaryA.name, projectA.name);

  // F21：每个 item 带自己的 project_id / project_name，且 project_name 不是 'all'
  const items = [
    ...all.needs_you.items,
    ...all.blocked.items,
    ...all.impacts_to_check.items,
    ...all.agent_activity.items,
    ...all.recent_events.items,
  ];
  assert.ok(items.length > 0);
  for (const item of items) {
    assert.equal(typeof item.project_id, 'string');
    assert.notEqual(item.project_id, 'all');
    assert.equal(typeof item.project_name, 'string');
    assert.ok(item.project_name.length > 0, 'project_name 不应为空');
    assert.ok(item.href.startsWith(`/sap-cloud/project/${item.project_id}/`));
  }

  // 非 active 项目的数据不出现
  assert.ok(!all.needs_you.items.some((item) => item.id === requirementC.requirement_id));

  // 跨项目 item 带各自项目名
  const changeItem = all.needs_you.items.find((item) => item.id === changeA.change_id);
  assert.ok(changeItem, 'A 的开放变更应出现在 needs_you');
  assert.equal(changeItem.project_id, projectA.project_id);
  assert.equal(changeItem.project_name, projectA.name);

  // F23：memory 按项目聚合，求和等于顶层 counts.memory_health
  assert.ok(Array.isArray(all.memory.projects));
  assert.equal(
    all.memory.projects.reduce((total, row) => total + row.memory_health, 0),
    all.counts.memory_health,
  );
  for (const row of all.memory.projects) {
    assert.equal(typeof row.project_id, 'string');
    assert.equal(typeof row.name, 'string');
    assert.equal(typeof row.stale_decisions, 'number');
    assert.equal(typeof row.missing_rationale, 'number');
  }
});

test('Today：project_id=all 分页跨项目不重复，单项目行为不变', async () => {
  const projectA = seedProject('all分页A');
  const projectB = seedProject('all分页B');
  const actor = seedActor('all分页主体');
  const created = [];
  for (const project of [projectA, projectB]) {
    for (let index = 0; index < 4; index += 1) {
      created.push(createRequirement(db, {
        project_id: project.project_id,
        raw_text: `all分页 ${project.name} ${index}`,
        kind: 'feature',
        status: 'submitted',
        author: actor.actor_id,
      }).requirement_id);
    }
  }

  const limit = 3;
  const seen = new Set();
  let offset = 0;
  let total = null;
  for (let pageIndex = 0; pageIndex < 12; pageIndex += 1) {
    const today = buildToday(db, { project_id: 'all', actor_id: actor.actor_id, limit, offset });
    if (total === null) total = today.needs_you.total;
    assert.equal(today.needs_you.total, total);
    assert.ok(today.needs_you.items.length <= limit);
    for (const item of today.needs_you.items) {
      assert.ok(!seen.has(item.id), `分页重复：${item.id}`);
      seen.add(item.id);
    }
    if (!today.needs_you.has_more) break;
    offset += limit;
  }
  for (const id of created) assert.ok(seen.has(id), `应覆盖本次创建的 ${id}`);

  // 单项目仍是单项目：scope/project 不变，且不带 projects[]
  const single = buildToday(db, { project_id: projectA.project_id, actor_id: actor.actor_id });
  assert.equal(single.scope, 'project');
  assert.equal(single.project.project_id, projectA.project_id);
  assert.equal(single.projects, undefined);
});

test('Today：all 模式在无 active 项目时返回空摘要', async () => {
  const file = path.join(os.tmpdir(), `sap-today-fresh-${process.pid}-${Date.now()}-${tag()}.db`);
  const fresh = await openStoreAsync(file);
  try {
    const actor = createActor(fresh, { type: 'human', display_name: `空all-${tag()}` });
    const today = buildToday(fresh, { project_id: 'all', actor_id: actor.actor_id });
    assert.equal(today.scope, 'all');
    assert.deepEqual(today.projects, []);
    assert.equal(today.projects_truncated, false);
    assert.equal(today.counts.needs_you, 0);
    assert.equal(today.counts.memory_health, 0);
    assert.deepEqual(today.needs_you.items, []);
    assert.deepEqual(today.blocked.items, []);
    assert.deepEqual(today.memory.projects, []);
  } finally {
    fresh.close();
    fs.rmSync(file, { force: true });
  }
});

test('Today：all 模式 projects[] 上限 100，超出置 projects_truncated', async () => {
  const file = path.join(os.tmpdir(), `sap-today-cap-${process.pid}-${Date.now()}-${tag()}.db`);
  const fresh = await openStoreAsync(file);
  try {
    const actor = createActor(fresh, { type: 'human', display_name: `上限-${tag()}` });
    for (let index = 0; index < 101; index += 1) {
      createProject(fresh, { name: `上限项目-${index}`, purpose: 'projects 上限' });
    }
    const today = buildToday(fresh, { project_id: 'all', actor_id: actor.actor_id });
    assert.equal(today.projects.length, 100);
    assert.equal(today.projects_truncated, true);
    // 摘要被截断时 counts 仍是全局求和（不随 projects[] 截断）
    assert.equal(today.counts.needs_you, today.needs_you.total);
  } finally {
    fresh.close();
    fs.rmSync(file, { force: true });
  }
});

test('HTTP：GET /today?project_id=all 返回 200 与 projects[]', async () => {
  const project = seedProject('allHTTP');
  const actor = seedActor('allHTTP主体');
  createRequirement(db, {
    project_id: project.project_id,
    raw_text: 'allHTTP 需求',
    kind: 'bug',
    status: 'submitted',
    author: actor.actor_id,
  });

  const server = createServer(db, { routes: TODAY_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const response = await fetch(`${base}/today?project_id=all&actor_id=${actor.actor_id}`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.scope, 'all');
    assert.equal(body.project, null);
    assert.ok(Array.isArray(body.projects));
    assert.ok(body.projects.some((row) => row.project_id === project.project_id));
    assert.equal(body.counts.needs_you, body.projects.reduce((n, row) => n + row.counts.needs_you, 0));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
