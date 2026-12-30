// 项目可见性、归属、归档与删除（需求：platform/overview 能新建项目，个人项目可公开/不公开，
// 项目分「公司项目 / 自己的项目 / 其他人的项目」，并能废弃与删除）。
//
// 覆盖：创建默认值、非法取值、匿名与成员的可见范围、PATCH 改可见性/状态、
// 删除的前置条件（有内容时 409）与物理删除时的清理。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  memberRolesByProject,
  updateProject,
} from '../../center/src/db/projects.mjs';
import { createRequirement } from '../../center/src/db/requirements.mjs';
import { createTask } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission } from '../../center/src/db/submissions.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { ROUTES as PROJECT_ROUTES } from '../../center/src/http/routes/projects.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-project-visibility-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

/** 造一个人员 actor（project_members.actor_id 有外键）。 */
function seedActor(actorId) {
  const exists = db.prepare('SELECT 1 AS hit FROM actors WHERE actor_id = ?').get(actorId);
  if (exists) return;
  db.prepare(`INSERT INTO actors (actor_id, type, display_name, status, created_at)
    VALUES (?, 'human', ?, 'active', ?)`).run(actorId, actorId, new Date().toISOString());
}

test('新建项目：默认个人项目 + 公开，创建者自动成为 owner', () => {
  seedActor('act_vis_owner');
  const project = createProject(db, { name: `默认-${tag()}`, created_by: 'act_vis_owner' });

  assert.equal(project.visibility, 'public');
  assert.equal(project.owner_kind, 'personal');
  assert.equal(project.status, 'active');

  const roles = memberRolesByProject(db, 'act_vis_owner', [project.project_id])
    .get(project.project_id);
  assert.deepEqual(roles, ['owner']);
});

test('新建项目：非法可见性 / 归属按 400 拒绝，不静默落默认', () => {
  assert.throws(
    () => createProject(db, { name: `坏可见性-${tag()}`, visibility: 'secret' }),
    (err) => err.code === 'PROJECT_VISIBILITY_INVALID' && err.status === 400,
  );
  assert.throws(
    () => createProject(db, { name: `坏归属-${tag()}`, owner_kind: 'team' }),
    (err) => err.code === 'PROJECT_OWNER_KIND_INVALID' && err.status === 400,
  );
});

test('列表：匿名只能看到公开项目，项目成员能看到不公开项目', () => {
  seedActor('act_vis_member');
  const open = createProject(db, { name: `公开-${tag()}`, visibility: 'public' });
  const secret = createProject(db, {
    name: `不公开-${tag()}`,
    visibility: 'private',
    created_by: 'act_vis_member',
  });

  const anonymous = listProjects(db, {});
  assert.ok(anonymous.some((row) => row.project_id === open.project_id));
  assert.ok(!anonymous.some((row) => row.project_id === secret.project_id));

  const asMember = listProjects(db, { viewer_actor_id: 'act_vis_member' });
  assert.ok(asMember.some((row) => row.project_id === secret.project_id));
});

test('PATCH：可见性与状态可改，非法值拒绝', () => {
  const project = createProject(db, { name: `可改-${tag()}` });

  const hidden = updateProject(db, project.project_id, { visibility: 'private', actor: 'act_t' });
  assert.equal(hidden.visibility, 'private');

  const archived = updateProject(db, project.project_id, { status: 'archived', actor: 'act_t' });
  assert.equal(archived.status, 'archived');
  assert.equal(getProject(db, project.project_id).status, 'archived');

  assert.throws(
    () => updateProject(db, project.project_id, { visibility: 'team' }),
    (err) => err.code === 'PROJECT_VISIBILITY_INVALID' && err.status === 400,
  );
  assert.throws(
    () => updateProject(db, project.project_id, { status: 'deleted' }),
    (err) => err.code === 'PROJECT_STATUS_INVALID' && err.status === 400,
  );
});

test('删除项目：没有内容时可物理删除，并清掉成员与事件', () => {
  seedActor('act_vis_del');
  const project = createProject(db, { name: `待删除-${tag()}`, created_by: 'act_vis_del' });

  const result = deleteProject(db, project.project_id, 'act_vis_del');

  assert.equal(result.deleted, true);
  assert.equal(getProject(db, project.project_id), null);
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM project_members WHERE project_id = ?')
      .get(project.project_id).n,
    0,
  );
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM events WHERE project_id = ?')
      .get(project.project_id).n,
    0,
  );
});

test('删除项目：还有需求时拒绝（409 PROJECT_NOT_EMPTY），提示先废弃', () => {
  const project = createProject(db, { name: `有内容-${tag()}` });
  createRequirement(db, { project_id: project.project_id, raw_text: '这里有一条需求' });

  assert.throws(
    () => deleteProject(db, project.project_id),
    (err) => err.code === 'PROJECT_NOT_EMPTY' && err.status === 409,
  );
  // 拒绝时不留半成品。
  assert.ok(getProject(db, project.project_id));
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM events WHERE project_id = ?')
      .get(project.project_id).n > 0,
    true,
  );
});

test('删除项目：不存在的项目 404 PROJECT_NOT_FOUND', () => {
  assert.throws(
    () => deleteProject(db, 'prj_missing'),
    (err) => err.code === 'PROJECT_NOT_FOUND' && err.status === 404,
  );
});

test('HTTP：GET /projects 匿名只返回公开项目；POST 可建不公开公司项目且匿名看不到', async () => {
  createProject(db, { name: `HTTP 公开-${tag()}`, visibility: 'public' });

  const server = createServer(db, { routes: PROJECT_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const listed = await (await fetch(`${base}/projects`)).json();
    assert.ok(Array.isArray(listed));
    assert.ok(listed.every((row) => (row.visibility || 'public') === 'public'));

    const created = await fetch(`${base}/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: `HTTP 公司-${tag()}`,
        owner_kind: 'company',
        visibility: 'private',
      }),
    });
    assert.equal(created.status, 201);
    const row = await created.json();
    assert.equal(row.owner_kind, 'company');
    assert.equal(row.visibility, 'private');

    const after = await (await fetch(`${base}/projects`)).json();
    assert.ok(!after.some((item) => item.project_id === row.project_id));

    // 归档后仍可查（带 status 过滤），不因可见性规则丢数据。
    const archived = await fetch(`${base}/projects/${row.project_id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'archived' }),
    });
    assert.equal(archived.status, 200);
    assert.equal((await archived.json()).status, 'archived');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('删除项目：409 会带上各类记录的条数，说明删不掉的原因', () => {
  const project = createProject(db, { name: `计数-${tag()}` });
  createRequirement(db, { project_id: project.project_id, raw_text: '第一条' });
  createRequirement(db, { project_id: project.project_id, raw_text: '第二条' });

  assert.throws(
    () => deleteProject(db, project.project_id),
    (err) => {
      assert.equal(err.code, 'PROJECT_NOT_EMPTY');
      assert.equal(err.details.counts.requirements, 2);
      assert.equal(err.details.counts.tasks, 0);
      assert.deepEqual(err.details.blocking, ['requirements']);
      return true;
    },
  );
});

test('删除项目：force 会连带清掉需求与它们下面的决定，再删掉项目', () => {
  const project = createProject(db, { name: `连带-${tag()}` });
  const requirement = createRequirement(db, {
    project_id: project.project_id,
    raw_text: '带决定的一条',
  });
  db.prepare(`INSERT INTO decisions (decision_id, requirement_id, conclusion, created_at)
    VALUES ('dec_cascade_1', ?, 'accepted', ?)`)
    .run(requirement.requirement_id, new Date().toISOString());

  // 不带 force 时被挡住。
  assert.throws(
    () => deleteProject(db, project.project_id),
    (err) => err.code === 'PROJECT_NOT_EMPTY',
  );

  const result = deleteProject(db, project.project_id, 'act_t', { force: true });
  assert.equal(result.deleted, true);
  assert.equal(result.forced, true);
  assert.equal(result.counts.requirements, 1);
  assert.ok(result.removed.some((item) => item.startsWith('requirements:')), '需求应被删掉');
  assert.ok(result.removed.some((item) => item.startsWith('decisions:')), '决定应被级联删掉');

  assert.equal(getProject(db, project.project_id), null);
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM decisions WHERE requirement_id = ?')
      .get(requirement.requirement_id).n,
    0,
  );
});

test('删除项目：force 连带清掉任务、认领与提交', () => {
  seedActor('act_cascade_task');
  const project = createProject(db, { name: `连带任务-${tag()}`, created_by: 'act_cascade_task' });
  const task = createTask(db, {
    project_id: project.project_id,
    purpose: '待连带删除',
    done_when: ['做完'],
    status: 'open',
    created_by: 'act_cascade_task',
  });
  claimTask(db, task.task_id, 'act_cascade_task');
  createSubmission(db, {
    task_id: task.task_id,
    submitted_by: 'act_cascade_task',
    commit_refs: ['repo@abc1234'],
    summary: '连带删除用的提交',
  });

  const result = deleteProject(db, project.project_id, 'act_cascade_task', { force: true });

  assert.equal(result.deleted, true);
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE task_id = ?').get(task.task_id).n,
    0,
  );
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM claims WHERE task_id = ?').get(task.task_id).n,
    0,
  );
  assert.equal(
    db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').get(project.project_id).n,
    0,
  );
});

test('HTTP：DELETE 不存在的项 404，有内容的项目 409', async () => {
  const busy = createProject(db, { name: `HTTP 有内容-${tag()}` });
  createRequirement(db, { project_id: busy.project_id, raw_text: '挡住删除' });

  const server = createServer(db, { routes: PROJECT_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const missing = await fetch(`${base}/projects/prj_missing`, { method: 'DELETE' });
    assert.equal(missing.status, 404);

    const blocked = await fetch(`${base}/projects/${busy.project_id}`, { method: 'DELETE' });
    assert.equal(blocked.status, 409);
    assert.equal((await blocked.json()).code, 'PROJECT_NOT_EMPTY');

    const empty = createProject(db, { name: `HTTP 空-${tag()}` });
    const removed = await fetch(`${base}/projects/${empty.project_id}`, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    assert.equal((await removed.json()).deleted, true);
    assert.equal(getProject(db, empty.project_id), null);

    // force 但没回填项目名：400，不删。
    const unconfirmed = createProject(db, { name: `HTTP 待确认-${tag()}` });
    createRequirement(db, { project_id: unconfirmed.project_id, raw_text: '挡住删除' });
    const wrong = await fetch(
      `${base}/projects/${unconfirmed.project_id}?force=1&confirm=${encodeURIComponent('错的')}`,
      { method: 'DELETE' },
    );
    assert.equal(wrong.status, 400);
    assert.equal((await wrong.json()).code, 'PROJECT_DELETE_CONFIRM_REQUIRED');
    assert.ok(getProject(db, unconfirmed.project_id));

    // force 且回填项目名：连内容一起删。
    const forced = await fetch(
      `${base}/projects/${unconfirmed.project_id}?force=1&confirm=${encodeURIComponent(unconfirmed.name)}`,
      { method: 'DELETE' },
    );
    assert.equal(forced.status, 200);
    assert.equal((await forced.json()).forced, true);
    assert.equal(getProject(db, unconfirmed.project_id), null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
