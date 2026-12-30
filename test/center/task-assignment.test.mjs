// P6 任务指派、批量指派、归因建议与简单任务自行修改。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import {
  openStoreAsync, createProject, createActor, createTask, getTask, listTasks, addMember,
} from '../../center/src/store.mjs';
import { assignTask, batchAssignTasks, getTaskAttribution, getTaskAttributions, updateTaskSimple } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission } from '../../center/src/db/submissions.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-task-assignment-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let project;
let alice;
let bob;
let carol;

function seedTask(overrides = {}) {
  return createTask(db, {
    project_id: project.project_id,
    purpose: `任务-${Math.random().toString(16).slice(2)}`,
    done_when: ['完成'],
    status: 'open',
    serves_item_ids: ['item_demo'],
    created_by: alice.actor_id,
    ...overrides,
  });
}

function submit(taskId, actorId, changedFiles = []) {
  const claim = claimTask(db, taskId, actorId, { ttl_seconds: 3600 });
  return createSubmission(db, {
    task_id: taskId,
    claim_id: claim.claim.claim_id,
    submitted_by: actorId,
    summary: '提交',
    commit_refs: [{ repo: 'demo', hash: 'abc1234' }],
    changed_files: changedFiles,
  });
}

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: '任务指派项目' });
  alice = createActor(db, { type: 'human', display_name: 'Alice' });
  bob = createActor(db, { type: 'human', display_name: 'Bob' });
  carol = createActor(db, { type: 'human', display_name: 'Carol' });
  // 指派对象必须是项目成员（新规则）：把三人加进项目
  for (const actor of [alice, bob, carol]) {
    addMember(db, project.project_id, { actor_id: actor.actor_id, roles: ['owner'] });
  }
  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('指派任务：写入负责人、来源与事件，不改变任务状态', async () => {
  const task = seedTask();
  const assigned = assignTask(db, task.task_id, {
    assignee_id: bob.actor_id,
    assigned_by: alice.actor_id,
    source: 'manual',
  });
  assert.equal(assigned.assignee_id, bob.actor_id);
  assert.equal(assigned.assignee_name, 'Bob');
  assert.equal(assigned.assignment_source, 'manual');
  assert.equal(assigned.status, 'open');
  assert.ok(assigned.assigned_at);
});

test('批量指派：逐条成功/失败，不因单条失败阻断', async () => {
  const a = seedTask();
  const b = seedTask();
  const result = batchAssignTasks(db, [a.task_id, b.task_id, 'task_missing'], {
    assignee_id: carol.actor_id,
    assigned_by: alice.actor_id,
  });
  assert.equal(result.assigned, 2);
  assert.equal(result.failed, 1);
  assert.equal(getTask(db, a.task_id).assignee_id, carol.actor_id);
  assert.equal(getTask(db, b.task_id).assignee_id, carol.actor_id);
});

test('批量指派：支持每条任务指定不同负责人', async () => {
  const a = seedTask();
  const b = seedTask();
  const result = batchAssignTasks(db, [], {
    assigned_by: alice.actor_id,
    assignments: [
      { task_id: a.task_id, assignee_id: bob.actor_id },
      { task_id: b.task_id, assignee_id: carol.actor_id },
    ],
  });
  assert.equal(result.assigned, 2);
  assert.equal(getTask(db, a.task_id).assignee_id, bob.actor_id);
  assert.equal(getTask(db, b.task_id).assignee_id, carol.actor_id);
});

test('归因建议：优先本任务提交人，其次同需求/同主干/同路径', async () => {
  const requirementTask = seedTask({ requirement_id: null });
  submit(requirementTask.task_id, alice.actor_id, ['src/a.js']);

  const sameRequirement = seedTask({ requirement_id: null });
  submit(sameRequirement.task_id, bob.actor_id, ['src/a.js']);

  const target = seedTask({ allowed_paths: ['src/a.js'] });
  const attribution = getTaskAttribution(db, target.task_id);
  assert.ok(attribution.candidates.length >= 1);
  assert.ok(attribution.candidates.some((candidate) => candidate.actor_id === alice.actor_id));
  assert.ok(attribution.candidates.some((candidate) => candidate.actor_id === bob.actor_id));
  assert.ok(attribution.suggested);
});

test('归因建议：本任务直接提交人排第一', async () => {
  const task = seedTask();
  submit(task.task_id, carol.actor_id, ['src/c.js']);
  const attribution = getTaskAttribution(db, task.task_id);
  assert.equal(attribution.suggested.actor_id, carol.actor_id);
  assert.ok(attribution.suggested.reasons.includes('本任务提交'));
});

test('批量归因：按 task_ids 返回，缺失任务不抛错', async () => {
  const a = seedTask();
  const b = seedTask();
  submit(a.task_id, alice.actor_id);
  const items = getTaskAttributions(db, [a.task_id, b.task_id, 'task_missing']);
  assert.equal(items.length, 3);
  assert.equal(items[0].task_id, a.task_id);
  assert.equal(items[1].task_id, b.task_id);
  assert.ok(Array.isArray(items[1].candidates));
  assert.ok(items[2].error);
});

test('简单任务自行修改：负责人可改目的/完成条件/简单改动说明', async () => {
  const task = seedTask({ is_simple: true });
  assignTask(db, task.task_id, { assignee_id: bob.actor_id, assigned_by: alice.actor_id });
  const updated = updateTaskSimple(db, task.task_id, {
    actor_id: bob.actor_id,
    purpose: '把字号从 14 改为 16',
    simple_change: 'font-size: 14px -> 16px；color: #333 -> #111',
    done_when: ['字号为 16px', '颜色为 #111'],
  });
  assert.equal(updated.purpose, '把字号从 14 改为 16');
  assert.equal(updated.simple_change, 'font-size: 14px -> 16px；color: #333 -> #111');
  assert.equal(updated.done_when.length, 2);
  assert.equal(updated.is_simple, true);
});

test('非简单任务：非创建人不能自行修改', async () => {
  const task = seedTask();
  assert.throws(
    () => updateTaskSimple(db, task.task_id, { actor_id: bob.actor_id, purpose: '改一下' }),
    (err) => err.code === 'TASK_EDIT_FORBIDDEN' && err.status === 403,
  );
});

test('任务列表：按 assignee_id 过滤并返回 assignee_name', async () => {
  const task = seedTask();
  assignTask(db, task.task_id, { assignee_id: bob.actor_id, assigned_by: alice.actor_id });
  const rows = listTasks(db, { project_id: project.project_id, assignee_id: bob.actor_id });
  assert.ok(rows.some((row) => row.task_id === task.task_id));
  assert.ok(rows.every((row) => row.assignee_id === bob.actor_id));
  assert.ok(rows.find((row) => row.task_id === task.task_id).assignee_name === 'Bob');
});

test('改派：原负责人变更时写 task.reassigned 事件', async () => {
  const task = seedTask();
  assignTask(db, task.task_id, { assignee_id: bob.actor_id, assigned_by: alice.actor_id });
  const reassigned = assignTask(db, task.task_id, {
    assignee_id: carol.actor_id,
    assigned_by: alice.actor_id,
    source: 'reassign',
    reason: 'Bob 请假',
  });
  assert.equal(reassigned.assignee_id, carol.actor_id);
  assert.equal(reassigned.assignment_source, 'reassign');
  const events = db.prepare(`SELECT * FROM events WHERE object_type = 'task' AND object_id = ?
    AND event_type = 'task.reassigned' ORDER BY occurred_at DESC`).all(task.task_id);
  assert.equal(events.length, 1);
  assert.match(events[0].reason, /Bob 请假/);
});

test('指派对象必须是项目成员：项目外的人不能接任务', async () => {
  const outsider = createActor(db, { type: 'human', display_name: 'Outsider' });
  const task = seedTask();

  assert.throws(
    () => assignTask(db, task.task_id, { assignee_id: outsider.actor_id, assigned_by: alice.actor_id }),
    (err) => err.code === 'ASSIGNEE_NOT_IN_PROJECT',
  );
  // 被拒后任务负责人仍为空
  assert.equal(getTask(db, task.task_id).assignee_id, null);

  // 加入项目后可以指派
  addMember(db, project.project_id, { actor_id: outsider.actor_id, roles: ['owner'] });
  const assigned = assignTask(db, task.task_id, {
    assignee_id: outsider.actor_id,
    assigned_by: alice.actor_id,
  });
  assert.equal(assigned.assignee_id, outsider.actor_id);

  // 别的项目的成员同样不能派给本项目任务
  const otherProject = createProject(db, { name: `别的项目-${Date.now()}` });
  const otherMember = createActor(db, { type: 'human', display_name: 'OtherProjectMember' });
  addMember(db, otherProject.project_id, { actor_id: otherMember.actor_id, roles: ['owner'] });
  const task2 = seedTask();
  assert.throws(
    () => assignTask(db, task2.task_id, { assignee_id: otherMember.actor_id, assigned_by: alice.actor_id }),
    (err) => err.code === 'ASSIGNEE_NOT_IN_PROJECT',
  );
});

test('指派 SLA：超过项目阈值后 assignment_overdue 为 true', async () => {
  const slaProject = createProject(db, { name: `指派 SLA-${Date.now()}`, assignment_sla_hours: 1 });
  // 被指派的人必须是该项目的成员
  addMember(db, slaProject.project_id, { actor_id: bob.actor_id, roles: ['owner'] });
  const task = createTask(db, {
    project_id: slaProject.project_id,
    purpose: '指派超时任务',
    done_when: ['完成'],
    status: 'open',
    serves_item_ids: ['item_demo'],
    created_by: alice.actor_id,
  });
  assignTask(db, task.task_id, { assignee_id: bob.actor_id, assigned_by: alice.actor_id });
  db.prepare('UPDATE tasks SET assigned_at = ? WHERE task_id = ?')
    .run(new Date(Date.now() - 2 * 3600_000).toISOString(), task.task_id);
  const loaded = getTask(db, task.task_id);
  assert.equal(loaded.assignment_sla_hours, 1);
  assert.equal(loaded.assignment_overdue, true);
  assert.ok(loaded.assignment_due_at);
});

test('HTTP：PATCH /tasks/:id、POST /tasks/:id/assign、POST /tasks/batch-assign、POST /tasks/attribution', async () => {
  const task = seedTask();
  const patch = await fetch(`${base}/sap-cloud/api/tasks/${task.task_id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ actor_id: alice.actor_id, purpose: 'HTTP 修改' }),
  });
  assert.equal(patch.status, 200);
  assert.equal((await patch.json()).purpose, 'HTTP 修改');

  const assign = await fetch(`${base}/sap-cloud/api/tasks/${task.task_id}/assign`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ assignee_id: bob.actor_id, assigned_by: alice.actor_id }),
  });
  assert.equal(assign.status, 200);
  assert.equal((await assign.json()).assignee_id, bob.actor_id);

  const batch = await fetch(`${base}/sap-cloud/api/tasks/batch-assign`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ task_ids: [task.task_id], assignee_id: carol.actor_id, assigned_by: alice.actor_id }),
  });
  assert.equal(batch.status, 200);
  assert.equal((await batch.json()).assigned, 1);

  const attribution = await fetch(`${base}/sap-cloud/api/tasks/attribution`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ task_ids: [task.task_id] }),
  });
  assert.equal(attribution.status, 200);
  assert.equal((await attribution.json()).items.length, 1);
});
