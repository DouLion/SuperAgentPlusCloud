// L2 协作记忆：工作区事实核查。
//
// 覆盖：
//   · 工作区快照的上报与读取（dirty_files 归一化）
//   · check_overlap 的 workspace 段：被改了但没人认领的文件会进 unclaimed
//   · file_scope 为空时只返回工作区事实（「先看看这地方有没有人在动」）
//   · 快照过期判定
//   · splitDirtyByClaims 纯函数

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import { createProject, openStoreAsync } from '../../center/src/store.mjs';
import { beginTaskIntent, checkOverlap, workspaceState } from '../../center/src/db/mpac.mjs';
import { saveWorkspaceSnapshot, splitDirtyByClaims } from '../../center/src/db/workspace-snapshots.mjs';
import './setup-env.mjs';

const dbPath = path.join(os.tmpdir(), `sap-mpac-${process.pid}-${Date.now()}.db`);
const WORKSPACE = 'D:\\work\\demo-ws';

let db;
let project;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  project = createProject(db, { name: 'MPAC 测试项目' });
});

test.after(async () => {
  db.close();
  await fs.rm(dbPath, { force: true }).catch(() => {});
});

test('快照：上报后能被读取，dirty_files 兼容字符串与对象两种写法', () => {
  saveWorkspaceSnapshot(db, {
    project_id: project.project_id,
    workspace_dir: WORKSPACE,
    captured_by: 'act_tester',
    branch: 'master',
    head: 'abc123',
    dirty_files: ['web/a.vue', { path: 'center/b.mjs', status: 'M' }],
  });

  const state = workspaceState(db, WORKSPACE);
  assert.equal(state.has_snapshot, true);
  assert.equal(state.captured_by, 'act_tester');
  assert.equal(state.branch, 'master');
  assert.equal(state.head, 'abc123');
  assert.equal(state.dirty_count, 2);
  assert.equal(state.stale, false);
  assert.equal(state.unclaimed_count, 2, '还没有任何意图，两条都算没人认领');
});

test('check_overlap：被改了但没人公告的文件进 unclaimed', () => {
  saveWorkspaceSnapshot(db, {
    workspace_dir: WORKSPACE,
    dirty_files: ['web/others.vue', 'web/mine.vue', 'center/x.mjs'],
  });

  beginTaskIntent(db, {
    project_id: project.project_id,
    actor_id: 'act_me',
    workspace_dir: WORKSPACE,
    goal: '我这条任务只碰 mine.vue',
    file_scope: ['web/mine.vue'],
  });

  const result = checkOverlap(db, { workspace_dir: WORKSPACE });
  assert.deepEqual(result.overlaps, [], '没有别人的意图，overlaps 为空');
  assert.equal(result.workspace.unclaimed_count, 2);
  assert.deepEqual(
    result.workspace.unclaimed.map((one) => one.path).sort(),
    ['center/x.mjs', 'web/others.vue'],
    '没被任何意图覆盖的文件必须列出来',
  );
  assert.equal(result.workspace.claimed_count, 1, 'mine.vue 已被意图认领');
  assert.equal(result.workspace.active_intents, 1);
});

test('check_overlap：file_scope 为空也能看工作区事实，不报错', () => {
  const result = checkOverlap(db, { workspace_dir: WORKSPACE, file_scope: [] });
  assert.equal(result.overlaps.length, 0);
  assert.equal(result.workspace.dirty_count, 3);
});

test('check_overlap：别人的意图与我要改的文件重叠时照旧报出来', () => {
  beginTaskIntent(db, {
    project_id: project.project_id,
    actor_id: 'act_other',
    workspace_dir: WORKSPACE,
    goal: '另一个会话在改同一个文件',
    file_scope: ['web/others.vue'],
  });

  const result = checkOverlap(db, { workspace_dir: WORKSPACE, file_scope: ['web/others.vue'] });
  assert.equal(result.overlaps.length, 1);
  assert.equal(result.overlaps[0].goal, '另一个会话在改同一个文件');
  assert.deepEqual(result.overlaps[0].files, ['web/others.vue']);
});

test('快照过期：超过 10 分钟标 stale', () => {
  // 用独立工作区：同一工作区的「最近一次」会盖掉这条旧记录。
  const staleWorkspace = 'D:\\work\\stale-ws';
  saveWorkspaceSnapshot(db, {
    workspace_dir: staleWorkspace,
    branch: 'old',
    captured_at: '2020-01-01T00:00:00.000Z',
  });
  const state = workspaceState(db, staleWorkspace);
  assert.equal(state.stale, true);
  assert.equal(state.branch, 'old');
  assert.equal(state.dirty_count, 0, '旧快照没带 dirty_files');
});

test('workspaceState：没有快照时给明确状态而不是报错', () => {
  const state = workspaceState(db, 'D:\\work\\never-reported');
  assert.equal(state.has_snapshot, false);
  assert.equal(state.stale, true);
  assert.equal(state.dirty_count, 0);
  assert.equal(state.unclaimed_count, 0);
});

test('splitDirtyByClaims：认领关系按意图拆分', () => {
  const intents = [
    { intent_id: 'int_a', actor_id: 'a', file_scope: ['x.mjs', 'y.mjs'] },
    { intent_id: 'int_b', actor_id: 'b', file_scope: ['y.mjs'] },
  ];
  const { unclaimed, claimed } = splitDirtyByClaims(
    [{ path: 'x.mjs' }, { path: 'y.mjs' }, { path: 'z.mjs' }],
    intents,
  );
  assert.deepEqual(unclaimed.map((one) => one.path), ['z.mjs']);
  assert.equal(claimed.find((one) => one.path === 'y.mjs').intent_ids.length, 2, '一个文件可被两个意图同时认领');
});

// 开工前先拉代码：落后远程时工具要主动提示，不能只靠人记得。
test('快照：落后远程时 needs_pull 为 true', () => {
  const ws = 'D:\\work\\behind-ws';
  saveWorkspaceSnapshot(db, {
    workspace_dir: ws,
    branch: 'master',
    behind_count: 3,
    ahead_count: 0,
  });
  const state = workspaceState(db, ws);
  assert.equal(state.behind_count, 3);
  assert.equal(state.ahead_count, 0);
  assert.equal(state.needs_pull, true, '落后远程必须提示先拉');
});

test('快照：没有落后时 needs_pull 为 false', () => {
  const ws = 'D:\\work\\uptodate-ws';
  saveWorkspaceSnapshot(db, { workspace_dir: ws, behind_count: 0, ahead_count: 2 });
  const state = workspaceState(db, ws);
  assert.equal(state.needs_pull, false);
  assert.equal(state.ahead_count, 2, '领先远程不算 needs_pull');
});

test('快照：非法 count 归零，不抛错也不猜', () => {
  const ws = 'D:\\work\\bad-count-ws';
  saveWorkspaceSnapshot(db, { workspace_dir: ws, behind_count: -5, ahead_count: 'abc' });
  const state = workspaceState(db, ws);
  assert.equal(state.behind_count, 0);
  assert.equal(state.ahead_count, 0);
  assert.equal(state.needs_pull, false);
});
