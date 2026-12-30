// P7 工作量视图与指派 SLA。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createProject, createActor, createTask, addMember } from '../../center/src/store.mjs';
import { assignTask } from '../../center/src/db/tasks.mjs';
import { buildWorkload, buildWorkloadOverview } from '../../center/src/db/workload.mjs';
import { updateRoleCapacities } from '../../center/src/db/projects.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-workload-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let project;
let alice;
let bob;

function seedTask(overrides = {}) {
  return createTask(db, {
    project_id: project.project_id,
    purpose: `工作量任务-${Math.random().toString(16).slice(2)}`,
    done_when: ['完成'],
    status: 'open',
    serves_item_ids: ['item_demo'],
    created_by: alice.actor_id,
    ...overrides,
  });
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '工作量项目', assignment_sla_hours: 1, workload_capacity: 3 });
  alice = createActor(db, { type: 'human', display_name: 'Alice' });
  bob = createActor(db, { type: 'human', display_name: 'Bob' });
  // 指派对象必须是项目成员（新规则）
  addMember(db, project.project_id, { actor_id: alice.actor_id, roles: ['owner'] });
  addMember(db, project.project_id, { actor_id: bob.actor_id, roles: ['owner'] });
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('工作量：按负责人统计 assigned/claimed/submitted/overdue', async () => {
  const overdueTask = seedTask();
  assignTask(db, overdueTask.task_id, { assignee_id: alice.actor_id, assigned_by: bob.actor_id });
  db.prepare('UPDATE tasks SET assigned_at = ? WHERE task_id = ?')
    .run(new Date(Date.now() - 2 * 3600_000).toISOString(), overdueTask.task_id);

  const freshTask = seedTask();
  assignTask(db, freshTask.task_id, { assignee_id: bob.actor_id, assigned_by: alice.actor_id });
  claimTask(db, freshTask.task_id, bob.actor_id, { ttl_seconds: 3600 });

  seedTask();

  const view = buildWorkload(db, { project_id: project.project_id });
  assert.equal(view.project_id, project.project_id);
  assert.equal(view.assignment_sla_hours, 1);
  assert.equal(view.capacity, 3);
  assert.equal(view.capacity_source, 'project');
  const aliceRow = view.actors.find((actor) => actor.actor_id === alice.actor_id);
  const bobRow = view.actors.find((actor) => actor.actor_id === bob.actor_id);
  assert.equal(aliceRow.assigned_open, 1);
  assert.equal(aliceRow.overdue_assigned, 1);
  assert.equal(bobRow.assigned_open, 0);
  assert.equal(bobRow.claimed, 1);
  assert.equal(bobRow.overdue_assigned, 0);
  assert.equal(view.summary.unassigned, 1);
  assert.equal(view.summary.overdue, 1);
  assert.equal(view.trend.length, 14);
  assert.ok(view.trend.some((day) => day.assigned >= 1));
  assert.ok(view.trend.some((day) => day.claimed >= 1));
  assert.equal(view.analytics.assigned_total, 2);
  assert.ok(view.analytics.overdue_rate > 0);
  assert.equal(view.analytics.reassignment_count, 0);
  assert.deepEqual(view.analytics.top_reassigned, []);
});

test('工作量：改派次数进入 analytics 与任务行', async () => {
  const task = seedTask();
  assignTask(db, task.task_id, { assignee_id: alice.actor_id, assigned_by: bob.actor_id });
  assignTask(db, task.task_id, {
    assignee_id: bob.actor_id,
    assigned_by: alice.actor_id,
    source: 'reassign',
    reason: '测试改派',
  });
  const view = buildWorkload(db, { project_id: project.project_id });
  assert.equal(view.analytics.reassignment_count, 1);
  assert.equal(view.analytics.top_reassigned[0].task_id, task.task_id);
  assert.equal(view.analytics.top_reassigned[0].count, 1);
  const loaded = db.prepare(`SELECT (SELECT COUNT(*) FROM events e WHERE e.object_type = 'task'
    AND e.object_id = tasks.task_id AND e.event_type = 'task.reassigned') AS reassignment_count
    FROM tasks WHERE task_id = ?`).get(task.task_id);
  assert.equal(loaded.reassignment_count, 1);
});

test('工作量：项目不存在 404，缺 project_id 400', async () => {
  assert.throws(
    () => buildWorkload(db, { project_id: 'prj_missing' }),
    (err) => err.code === 'PROJECT_NOT_FOUND' && err.status === 404,
  );
  assert.throws(
    () => buildWorkload(db, {}),
    (err) => err.code === 'WORKLOAD_PROJECT_REQUIRED' && err.status === 400,
  );
});

test('HTTP：GET /workload 返回 200；缺参与项目不存在走错误信封', async () => {
  const ok = await fetch(`${base}/sap-cloud/api/workload?project_id=${project.project_id}`);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.project_id, project.project_id);
  assert.ok(Array.isArray(body.actors));

  const missing = await fetch(`${base}/sap-cloud/api/workload`);
  assert.equal(missing.status, 400);
  assert.equal((await missing.json()).code, 'WORKLOAD_PROJECT_REQUIRED');

  const notFound = await fetch(`${base}/sap-cloud/api/workload?project_id=prj_missing`);
  assert.equal(notFound.status, 404);
  assert.equal((await notFound.json()).code, 'PROJECT_NOT_FOUND');
});

test('P9 跨项目负载：汇总多项目容量/负载/超载并按负载率降序', async () => {
  const overview = buildWorkloadOverview(db, { days: 7 });
  assert.equal(overview.days, 7);
  assert.ok(overview.projects.length >= 1);
  assert.equal(overview.totals.projects, overview.projects.length);
  assert.ok(overview.totals.capacity >= overview.projects.length);
  for (let i = 1; i < overview.projects.length; i += 1) {
    assert.ok(overview.projects[i - 1].load_ratio >= overview.projects[i].load_ratio);
  }
  const first = overview.projects[0];
  assert.ok(['overloaded', 'balanced', 'free'].includes(first.load_status));
  assert.equal(first.trend.length, 7);
  assert.ok(Array.isArray(first.trend));
  assert.equal(
    overview.totals.overloaded_projects,
    overview.projects.filter((item) => item.load_status === 'overloaded').length,
  );
});

test('P9 跨项目负载：days 默认 14、上限 90', async () => {
  assert.equal(buildWorkloadOverview(db, {}).days, 14);
  assert.equal(buildWorkloadOverview(db, { days: 999 }).days, 90);
  assert.equal(buildWorkloadOverview(db, { days: 0 }).days, 14);
});

test('HTTP：GET /workload/overview 返回 200 与汇总结构', async () => {
  const res = await fetch(`${base}/sap-cloud/api/workload/overview?days=7`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.days, 7);
  assert.ok(Array.isArray(body.projects));
  assert.ok(body.totals.projects >= 1);
  assert.equal(typeof body.totals.capacity, 'number');
});

test('P9 趋势按本地时区分组（UTC 与 Asia/Shanghai）', async () => {
  const task = seedTask();
  assignTask(db, task.task_id, { assignee_id: alice.actor_id, assigned_by: bob.actor_id });
  // 用相对日期：trend 窗口是「今天往前 days-1 天」，写死日期会随时间滑出窗口。
  // 取窗口内第 2 天，避开今天和窗口起点两个边界。
  const days = buildWorkload(db, { project_id: project.project_id, tz: 'UTC' }).trend.length;
  const offset = days - 2;
  const base = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
  // 固定到 UTC 16:30，换到 Asia/Shanghai 就是次日 00:30，用来验证时区分组
  const stamp = new Date(Date.UTC(
    base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 16, 30, 0,
  )).toISOString();
  db.prepare('UPDATE tasks SET assigned_at = ? WHERE task_id = ?').run(stamp, task.task_id);

  const utc = buildWorkload(db, { project_id: project.project_id, tz: 'UTC' });
  const shanghai = buildWorkload(db, { project_id: project.project_id });
  assert.equal(utc.timezone, 'UTC');
  assert.equal(shanghai.timezone, 'Asia/Shanghai');

  const utcKey = stamp.slice(0, 10);
  const shanghaiKey = new Date(new Date(stamp).getTime() + 8 * 60 * 60 * 1000)
    .toISOString().slice(0, 10);
  assert.ok(utc.trend.some((day) => day.date === utcKey && day.assigned >= 1),
    `UTC 趋势应包含 ${utcKey}`);
  assert.ok(shanghai.trend.some((day) => day.date === shanghaiKey && day.assigned >= 1),
    `Asia/Shanghai 趋势应包含 ${shanghaiKey}`);
});

test('P10 角色容量覆盖项目容量，多角色取最大', async () => {
  addMember(db, project.project_id, { actor_id: alice.actor_id, roles: ['owner'] });
  addMember(db, project.project_id, { actor_id: bob.actor_id, roles: ['reviewer', 'owner'] });
  const capacities = updateRoleCapacities(db, project.project_id, { owner: 2, reviewer: 4 });
  assert.deepEqual(capacities, { owner: 2, reviewer: 4 });

  const view = buildWorkload(db, { project_id: project.project_id });
  assert.deepEqual(view.role_capacities, { owner: 2, reviewer: 4 });
  const aliceRow = view.actors.find((actor) => actor.actor_id === alice.actor_id);
  const bobRow = view.actors.find((actor) => actor.actor_id === bob.actor_id);
  assert.equal(aliceRow.capacity, 2);
  assert.equal(bobRow.capacity, 4);
});

test('P10 角色容量校验：非法角色/越界值被拒', async () => {
  assert.throws(
    () => updateRoleCapacities(db, project.project_id, { ghost: 3 }),
    (err) => err.code === 'ROLE_CAPACITY_ROLE_INVALID' && err.status === 400,
  );
  assert.throws(
    () => updateRoleCapacities(db, project.project_id, { owner: 0 }),
    (err) => err.code === 'ROLE_CAPACITY_INVALID' && err.status === 400,
  );
  assert.throws(
    () => updateRoleCapacities(db, project.project_id, { owner: 51 }),
    (err) => err.code === 'ROLE_CAPACITY_INVALID' && err.status === 400,
  );
});

test('P11 趋势支持按周/月聚合且计数守恒', async () => {
  const day = buildWorkload(db, { project_id: project.project_id, days: 30, granularity: 'day' });
  const week = buildWorkload(db, { project_id: project.project_id, days: 30, granularity: 'week' });
  const month = buildWorkload(db, { project_id: project.project_id, days: 30, granularity: 'month' });

  assert.equal(day.granularity, 'day');
  assert.equal(week.granularity, 'week');
  assert.equal(month.granularity, 'month');
  assert.equal(day.trend.length, 30);
  assert.ok(week.trend.length >= 1 && week.trend.length <= 6);
  assert.ok(month.trend.length >= 1 && month.trend.length <= 3);

  const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
  for (const field of ['assigned', 'claimed', 'submitted', 'reassigned']) {
    assert.equal(sum(week.trend, field), sum(day.trend, field), `${field} 周聚合应守恒`);
    assert.equal(sum(month.trend, field), sum(day.trend, field), `${field} 月聚合应守恒`);
  }
  assert.ok(week.trend.every((row) => typeof row.label === 'string' && row.label.length > 0));
  assert.ok(month.trend.every((row) => /^\d{4}-\d{2}$/.test(row.date)));
});

test('P11 非法粒度回落到 day', async () => {
  const view = buildWorkload(db, { project_id: project.project_id, granularity: 'quarter' });
  assert.equal(view.granularity, 'day');
});

test('P12 跨项目总览返回角色容量合计并支持按容量排序', async () => {
  const byLoad = buildWorkloadOverview(db, { days: 7 });
  assert.equal(byLoad.sort, 'load');
  const first = byLoad.projects[0];
  assert.equal(typeof first.role_capacity_total, 'number');
  assert.equal(typeof first.role_capacity_max, 'number');
  assert.equal(
    first.role_capacity_total,
    Object.values(first.role_capacities).reduce((sum, value) => sum + Number(value), 0),
  );

  const byCapacity = buildWorkloadOverview(db, { days: 7, sort: 'capacity' });
  assert.equal(byCapacity.sort, 'capacity');
  for (let i = 1; i < byCapacity.projects.length; i += 1) {
    assert.ok(
      byCapacity.projects[i - 1].role_capacity_total >= byCapacity.projects[i].role_capacity_total,
    );
  }
});
