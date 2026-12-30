// 模块边界：任务声明可改路径，提交时比对实际改动文件。
// 运行：node --test test/center/boundary.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openStoreAsync,
  createProject,
  createTrunkItem,
  createTask,
  getTask,
  openTask,
  claimTask,
  createSubmission,
  getSubmission,
  listSubmissions,
} from '../../center/src/store.mjs';
import { createFact } from '../../center/src/db/facts.mjs';
import { checkBoundary, isSafePath, matchGlob } from '../../center/src/boundary/match.mjs';

const dbPath = path.join(os.tmpdir(), `sap-boundary-test-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => {
  db = await openStoreAsync(dbPath);
});

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

function seed(allowedPaths) {
  const project = createProject(db, { name: `边界项目-${Math.random()}` });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: '边界范围',
  });
  const task = createTask(db, {
    project_id: project.project_id,
    purpose: '实现某模块',
    done_when: ['能跑通'],
    serves_item_ids: [item.item_id],
    allowed_paths: allowedPaths,
  });
  return { project, task: openTask(db, task.task_id) };
}

function claimAndSubmit(task, changedFiles, commitRefs = [{ hash: 'abc1234' }]) {
  const claim = claimTask(db, task.task_id, 'worker-1');
  return createSubmission(db, {
    task_id: task.task_id,
    claim_id: claim.claim.claim_id,
    submitted_by: 'worker-1',
    commit_refs: commitRefs,
    summary: '完成',
    changed_files: changedFiles,
  });
}

test('matchGlob：** 跨目录、* 段内、? 单字符', async () => {
  assert.equal(matchGlob('center/src/db/**', 'center/src/db/tasks.mjs'), true);
  assert.equal(matchGlob('center/src/db/**', 'center/src/db/nested/deep.mjs'), true);
  assert.equal(matchGlob('center/src/db/**', 'center/src/http/server.mjs'), false);
  assert.equal(matchGlob('test/center/*.test.mjs', 'test/center/task.test.mjs'), true);
  assert.equal(matchGlob('test/center/*.test.mjs', 'test/center/nested/task.test.mjs'), false);
  assert.equal(matchGlob('center/src/?.mjs', 'center/src/a.mjs'), true);
  assert.equal(matchGlob('center/src/?.mjs', 'center/src/ab.mjs'), false);
});

test('isSafePath：拒绝绝对路径与 ..', async () => {
  assert.equal(isSafePath('center/src/db/tasks.mjs'), true);
  assert.equal(isSafePath('/etc/passwd'), false);
  assert.equal(isSafePath('C:/windows/system32'), false);
  assert.equal(isSafePath('../outside.mjs'), false);
  assert.equal(isSafePath('center/../secret'), false);
  assert.equal(isSafePath(''), false);
});

test('checkBoundary：未声明 / 范围内 / 越界', async () => {
  assert.equal(checkBoundary({ allowed: [], changed: ['a.mjs'] }).status, 'undeclared');
  const ok = checkBoundary({ allowed: ['center/src/db/**'], changed: ['center/src/db/tasks.mjs'] });
  assert.equal(ok.status, 'ok');
  assert.deepEqual(ok.outside, []);

  const out = checkBoundary({
    allowed: ['center/src/db/**'],
    changed: ['center/src/db/tasks.mjs', 'center/src/http/server.mjs'],
  });
  assert.equal(out.status, 'outside');
  assert.deepEqual(out.outside, ['center/src/http/server.mjs']);
});

test('任务：allowed_paths 写入、读出，非法路径被拒', async () => {
  const { task } = seed(['center/src/db/**', 'test/center/*.test.mjs']);
  const read = getTask(db, task.task_id);
  assert.deepEqual(read.allowed_paths, ['center/src/db/**', 'test/center/*.test.mjs']);

  const project = createProject(db, { name: `非法路径-${Math.random()}` });
  assert.throws(
    () => createTask(db, {
      project_id: project.project_id,
      purpose: 'x',
      done_when: ['y'],
      allowed_paths: ['../escape.mjs'],
    }),
    (err) => err.code === 'ALLOWED_PATHS_INVALID',
  );
  assert.throws(
    () => createTask(db, {
      project_id: project.project_id,
      purpose: 'x',
      done_when: ['y'],
      allowed_paths: ['/abs/path.mjs'],
    }),
    (err) => err.code === 'ALLOWED_PATHS_INVALID',
  );
});

test('提交：自报改动文件计算边界，越界被列出', async () => {
  const { task } = seed(['center/src/db/**']);
  const outside = claimAndSubmit(task, ['center/src/db/tasks.mjs', 'center/src/http/server.mjs']);
  assert.equal(outside.changed_files_source, 'self');
  assert.equal(outside.boundary.status, 'outside');
  assert.deepEqual(outside.boundary.outside, ['center/src/http/server.mjs']);

  const read = getSubmission(db, outside.submission_id);
  assert.equal(read.boundary.status, 'outside');

  const list = listSubmissions(db, { task_id: task.task_id });
  assert.equal(list.length, 1);
  assert.equal(list[0].boundary.status, 'outside');
});

test('提交：未声明边界时为 undeclared', async () => {
  const { task } = seed([]);
  const submission = claimAndSubmit(task, ['center/src/db/tasks.mjs']);
  assert.equal(submission.boundary.status, 'undeclared');
  assert.deepEqual(submission.boundary.changed, ['center/src/db/tasks.mjs']);
});

test('提交：命中 git 事实时用事实里的文件计算边界', async () => {
  const { project, task } = seed(['center/src/db/**']);
  const sha = 'f'.repeat(40);
  createFact(db, {
    project_id: project.project_id,
    source: 'git',
    kind: 'commit',
    external_id: sha,
    payload: {
      commit_sha: sha,
      ref: 'master',
      files_changed: ['center/src/db/tasks.mjs', 'center/src/http/server.mjs'],
    },
  });

  const submission = claimAndSubmit(task, [], [{ hash: sha }]);
  assert.equal(submission.changed_files_source, 'fact');
  assert.equal(submission.boundary.status, 'outside');
  assert.deepEqual(submission.boundary.outside, ['center/src/http/server.mjs']);
});
