// P1 §3.2：Commit Patch（git/diff.mjs）。
// 覆盖：sha 校验、仓库解析顺序与 resolved_by、歧义/缺路径/越权仓库错误码、
// realpath 前缀校验、截断（完整行边界 + patch_bytes/patch_total_bytes/truncated_at_line）、
// 二进制文件识别、git 失败错误码映射、真实临时仓库读取、HTTP 200/400/404/409。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createTask, openTask } from '../../center/src/db/tasks.mjs';
import { claimTask } from '../../center/src/db/claims.mjs';
import { createSubmission } from '../../center/src/db/submissions.mjs';
import { createFact } from '../../center/src/db/facts.mjs';
import { createRepository } from '../../center/src/db/repositories.mjs';
import {
  PATCH_MAX_BYTES,
  SHA_PATTERN,
  detectBinaryFiles,
  parseShowOutput,
  readCommitPatch,
  resolveCommitRepository,
  resolveRepositoryRoot,
  truncatePatch,
} from '../../center/src/git/diff.mjs';
import { ROUTES as REVIEW_ROUTES } from '../../center/src/http/routes/review.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-diff-${process.pid}-${Date.now()}.db`);
let db;
const tempDirs = [];

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

function gitAvailable() {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const GIT_OK = gitAvailable();

/** 建一个真实临时 git 仓库，返回 { dir, sha, firstSha }。 */
function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-diff-repo-'));
  tempDirs.push(dir);
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  git('init', '--quiet');
  git('config', 'user.email', 'dev@example.com');
  git('config', 'user.name', 'Dev');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'hello\n');
  git('add', 'a.txt');
  git('commit', '--quiet', '-m', 'first commit');
  const firstSha = git('rev-parse', 'HEAD').trim();
  fs.writeFileSync(path.join(dir, 'b.txt'), 'world\n');
  git('add', 'b.txt');
  git('commit', '--quiet', '-m', 'add b.txt');
  return { dir, sha: git('rev-parse', 'HEAD').trim(), firstSha };
}

/** 建项目 / 主干 / 任务 / 认领 / 提交。 */
function seedSubmission(commitRefs) {
  const project = createProject(db, { name: `diff 项目-${tag()}` });
  const item = createTrunkItem(db, {
    project_id: project.project_id,
    kind: 'scope',
    statement: `范围-${tag()}`,
    status: 'active',
    created_by: 'alice',
  });
  const task = openTask(db, createTask(db, {
    project_id: project.project_id,
    purpose: '验证 patch 读取',
    done_when: ['patch 可读'],
    serves_item_ids: [item.item_id],
    created_by: 'alice',
  }).task_id);
  const claim = claimTask(db, task.task_id, 'worker_a');
  const submission = createSubmission(db, {
    task_id: task.task_id,
    claim_id: claim.claim.claim_id,
    commit_refs: commitRefs,
    summary: '验证 patch 读取',
    submitted_by: 'worker_a',
  });
  return { project, task, submission };
}

/** 构造一个 git show 输出。 */
function showOutput({ sha = 'a'.repeat(40), subject = 'subject', patch = '' } = {}) {
  return [
    `commit ${sha}`,
    'Author: Dev <dev@example.com>',
    'Date:   Thu Jan 1 00:00:00 2026 +0800',
    '',
    `    ${subject}`,
    '',
    ' a.txt | 1 +',
    ' 1 file changed, 1 insertion(+)',
    '',
    patch,
  ].join('\n');
}

test('Diff：sha 必须匹配 ^[0-9a-f]{7,40}$', async () => {
  assert.ok(SHA_PATTERN.test('abcdef1'));
  assert.ok(SHA_PATTERN.test('a'.repeat(40)));
  for (const bad of ['', 'ABCDEFG', 'abc', 'g'.repeat(40), 'a'.repeat(41), 'a'.repeat(40) + ' ']) {
    assert.equal(SHA_PATTERN.test(bad), false, `不应通过：${JSON.stringify(bad)}`);
  }
});

test('Diff：truncatePatch 未超限原样返回，超限截断在完整行边界', async () => {
  const small = 'diff --git a/a.txt b/a.txt\n+one\n';
  const kept = truncatePatch(small);
  assert.equal(kept.truncated, false);
  assert.equal(kept.patch, small);
  assert.equal(kept.patch_bytes, Buffer.byteLength(small));
  assert.equal(kept.truncated_at_line, null);

  const line = `+${'x'.repeat(200)}\n`;
  const big = Array.from({ length: 4000 }, () => line).join('');
  const cut = truncatePatch(big);
  assert.equal(cut.truncated, true);
  assert.ok(cut.patch_bytes <= PATCH_MAX_BYTES);
  assert.equal(cut.patch_total_bytes, Buffer.byteLength(big));
  assert.ok(cut.patch_total_bytes > PATCH_MAX_BYTES);
  assert.ok(cut.patch.endsWith('\n'), '截断点必须落在完整行边界');
  assert.ok(big.startsWith(cut.patch), '截断结果必须是原文前缀');
  assert.equal(cut.truncated_at_line, cut.patch.replace(/\n$/, '').split('\n').length + 1);
});

test('Diff：parseShowOutput 拆出元信息、stat 与 patch', async () => {
  const patch = [
    'diff --git a/a.txt b/a.txt',
    'index 1111111..2222222 100644',
    '--- a/a.txt',
    '+++ b/a.txt',
    '@@ -1 +1,2 @@',
    ' hello',
    '+world',
  ].join('\n');
  const parsed = parseShowOutput(showOutput({ sha: 'b'.repeat(40), subject: 'add b.txt', patch }));
  assert.equal(parsed.sha, 'b'.repeat(40));
  assert.equal(parsed.subject, 'add b.txt');
  assert.equal(parsed.author, 'Dev <dev@example.com>');
  assert.match(parsed.committed_at, /2026/);
  assert.match(parsed.stat, /a\.txt \| 1 \+/);
  assert.equal(parsed.patch, patch);
});

test('Diff：detectBinaryFiles 摘出二进制文件路径', async () => {
  const patch = [
    'diff --git a/logo.png b/logo.png',
    'index 1111111..2222222 100644',
    'Binary files a/logo.png and b/logo.png differ',
  ].join('\n');
  assert.deepEqual(detectBinaryFiles(patch), [{ path: 'logo.png' }]);
  assert.deepEqual(detectBinaryFiles('diff --git a/a.txt b/a.txt\n+hi\n'), []);
});

test('Diff：resolveRepositoryRoot 校验绝对路径、存在性与 realpath 前缀', async () => {
  assert.throws(
    () => resolveRepositoryRoot('', 'repo'),
    (error) => error.code === 'REPOSITORY_PATH_MISSING' && error.status === 409,
  );
  assert.throws(
    () => resolveRepositoryRoot('relative/path', 'repo'),
    (error) => error.code === 'REPOSITORY_PATH_INVALID' && error.status === 400,
  );
  assert.throws(
    () => resolveRepositoryRoot(path.join(os.tmpdir(), `not-exist-${tag()}`), 'repo'),
    (error) => error.code === 'REPOSITORY_PATH_MISSING' && error.status === 409,
  );

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-diff-root-'));
  tempDirs.push(dir);
  assert.equal(resolveRepositoryRoot(dir, 'repo'), fs.realpathSync(dir));

  // 符号链接逃逸：解析后不在登记路径内 → 400（Windows 需要权限，失败则跳过）
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-diff-outside-'));
  tempDirs.push(outside);
  const link = path.join(dir, 'escape');
  try {
    fs.symlinkSync(outside, link, 'dir');
    assert.throws(
      () => resolveRepositoryRoot(link, 'repo'),
      (error) => error.code === 'REPOSITORY_PATH_INVALID' && error.status === 400,
    );
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return;
    throw error;
  }
});

test('Diff：readCommitPatch 映射 git 失败错误码', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-diff-mock-'));
  tempDirs.push(dir);
  const sha = 'a'.repeat(40);

  await assert.rejects(
    () => readCommitPatch({ repositoryPath: dir, hash: sha, run: async () => { throw Object.assign(new Error('spawn git ENOENT'), { code: 'ENOENT' }); } }),
    (error) => error.code === 'GIT_UNAVAILABLE' && error.status === 503,
  );
  await assert.rejects(
    () => readCommitPatch({ repositoryPath: dir, hash: sha, run: async () => { throw Object.assign(new Error('killed'), { killed: true, signal: 'SIGTERM' }); } }),
    (error) => error.code === 'GIT_TIMEOUT' && error.status === 504,
  );
  await assert.rejects(
    () => readCommitPatch({ repositoryPath: dir, hash: sha, run: async () => { throw Object.assign(new Error('boom'), { stderr: 'fatal: bad revision' }); } }),
    (error) => error.code === 'COMMIT_NOT_FOUND' && error.status === 404,
  );
  await assert.rejects(
    () => readCommitPatch({ repositoryPath: dir, hash: sha, run: async () => { throw Object.assign(new Error('boom'), { stderr: 'fatal: something else' }); } }),
    (error) => error.code === 'GIT_COMMAND_FAILED' && error.status === 502,
  );
  await assert.rejects(
    () => readCommitPatch({ repositoryPath: dir, hash: 'zzz' }),
    (error) => error.code === 'COMMIT_REF_INVALID' && error.status === 400,
  );
  await assert.rejects(
    () => readCommitPatch({ repositoryPath: '', hash: sha }),
    (error) => error.code === 'REPOSITORY_PATH_MISSING' && error.status === 409,
  );
});

test('Diff：readCommitPatch 错误信息不含绝对路径', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-diff-redact-'));
  tempDirs.push(dir);
  await assert.rejects(
    () => readCommitPatch({
      repositoryPath: dir,
      repositoryName: '中心仓',
      hash: 'a'.repeat(40),
      run: async () => { throw Object.assign(new Error('boom'), { stderr: `fatal: ${dir} is broken` }); },
    }),
    (error) => {
      assert.equal(error.code, 'GIT_COMMAND_FAILED');
      assert.equal(error.message.includes(dir), false);
      assert.match(error.message, /中心仓|仓库/);
      return true;
    },
  );
});

test('Diff：readCommitPatch 超限时截断并返回字节口径', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-diff-big-'));
  tempDirs.push(dir);
  const line = `+${'y'.repeat(200)}\n`;
  const patch = Array.from({ length: 4000 }, () => line).join('');
  const stdout = showOutput({ patch: `diff --git a/a.txt b/a.txt\n${patch}` });

  const result = await readCommitPatch({
    repositoryPath: dir,
    hash: 'a'.repeat(40),
    run: async () => ({ stdout, stderr: '' }),
  });
  assert.equal(result.truncated, true);
  assert.ok(result.patch_bytes <= PATCH_MAX_BYTES);
  assert.ok(result.patch_total_bytes > PATCH_MAX_BYTES);
  assert.ok(result.truncated_at_line > 1);
  assert.ok(result.patch.endsWith('\n'));
});

test('Diff：readCommitPatch 从真实临时仓库读取 patch', async (t) => {
  if (!GIT_OK) { t.skip('git 不可用'); return; }
  const { dir, sha } = makeRepo();
  const result = await readCommitPatch({ repositoryPath: dir, repositoryName: 'demo', hash: sha });
  assert.equal(result.sha, sha);
  assert.equal(result.subject, 'add b.txt');
  assert.equal(result.author, 'Dev <dev@example.com>');
  assert.match(result.stat, /b\.txt/);
  assert.match(result.patch, /diff --git a\/b\.txt b\/b\.txt/);
  assert.equal(result.truncated, false);
  assert.deepEqual(result.binary_files, []);

  await assert.rejects(
    () => readCommitPatch({ repositoryPath: dir, hash: 'f'.repeat(40) }),
    (error) => error.code === 'COMMIT_NOT_FOUND' && error.status === 404,
  );
});

test('Diff：resolveCommitRepository 按 commit_ref → external_fact → repo_match → fallback 解析', async () => {
  const project = createProject(db, { name: `仓库解析-${tag()}` });
  const other = createProject(db, { name: `其他项目-${tag()}` });
  const sha = 'a'.repeat(40);

  // 1) commit_ref.repository_id
  const byRef = createRepository(db, {
    project_id: project.project_id, name: `ref-${tag()}`, local_path: path.join(os.tmpdir(), `ref-${tag()}`),
  });
  const resolvedByRef = resolveCommitRepository(
    db,
    { project_id: project.project_id, commit_refs: [{ hash: sha, repository_id: byRef.repository_id }] },
    sha,
  );
  assert.equal(resolvedByRef.resolved_by, 'commit_ref');
  assert.equal(resolvedByRef.repository.repository_id, byRef.repository_id);

  // 2) external_fact
  const byFact = createRepository(db, {
    project_id: project.project_id, name: `fact-${tag()}`, local_path: path.join(os.tmpdir(), `fact-${tag()}`),
  });
  const factSha = 'b'.repeat(40);
  const fact = createFact(db, {
    project_id: project.project_id,
    repository_id: byFact.repository_id,
    source: 'git',
    kind: 'commit',
    external_id: factSha,
    payload: { commit_sha: factSha, branch: 'main', summary: '提交事实', files_changed: ['a.txt'] },
  });
  assert.ok(fact.fact.fact_id);
  const resolvedByFact = resolveCommitRepository(
    db,
    { project_id: project.project_id, commit_refs: [{ hash: factSha }] },
    factSha,
  );
  assert.equal(resolvedByFact.resolved_by, 'external_fact');
  assert.equal(resolvedByFact.repository.repository_id, byFact.repository_id);

  // 3) repo_match（commit_ref.repo 匹配仓库名）
  const byName = createRepository(db, {
    project_id: project.project_id, name: `named-${tag()}`, local_path: path.join(os.tmpdir(), `named-${tag()}`),
  });
  const nameSha = 'c'.repeat(40);
  const resolvedByName = resolveCommitRepository(
    db,
    { project_id: project.project_id, commit_refs: [{ hash: nameSha, repo: byName.name }] },
    nameSha,
  );
  assert.equal(resolvedByName.resolved_by, 'repo_match');

  // 4) fallback_single_repo：项目下唯一配置了 local_path 的仓库
  const solo = createProject(db, { name: `单仓项目-${tag()}` });
  const soloRepo = createRepository(db, {
    project_id: solo.project_id, name: `solo-${tag()}`, local_path: path.join(os.tmpdir(), `solo-${tag()}`),
  });
  const soloSha = 'd'.repeat(40);
  const resolvedByFallback = resolveCommitRepository(
    db,
    { project_id: solo.project_id, commit_refs: [{ hash: soloSha }] },
    soloSha,
  );
  assert.equal(resolvedByFallback.resolved_by, 'fallback_single_repo');
  assert.equal(resolvedByFallback.repository.repository_id, soloRepo.repository_id);

  // 5) 多候选 → REPOSITORY_AMBIGUOUS
  const multi = createProject(db, { name: `多仓项目-${tag()}` });
  createRepository(db, { project_id: multi.project_id, name: `m1-${tag()}`, local_path: path.join(os.tmpdir(), `m1-${tag()}`) });
  createRepository(db, { project_id: multi.project_id, name: `m2-${tag()}`, local_path: path.join(os.tmpdir(), `m2-${tag()}`) });
  assert.throws(
    () => resolveCommitRepository(db, { project_id: multi.project_id, commit_refs: [{ hash: 'e'.repeat(40) }] }, 'e'.repeat(40)),
    (error) => error.code === 'REPOSITORY_AMBIGUOUS' && error.status === 409,
  );

  // 6) 无匹配引用 → COMMIT_NOT_FOUND
  assert.throws(
    () => resolveCommitRepository(db, { project_id: project.project_id, commit_refs: [{ hash: sha }] }, 'f'.repeat(40)),
    (error) => error.code === 'COMMIT_NOT_FOUND' && error.status === 404,
  );

  // 7) 非法 sha → COMMIT_REF_INVALID
  assert.throws(
    () => resolveCommitRepository(db, { project_id: project.project_id, commit_refs: [{ hash: sha }] }, 'not-a-sha'),
    (error) => error.code === 'COMMIT_REF_INVALID' && error.status === 400,
  );

  // 8) repository_id 不属于该项目 → REPOSITORY_NOT_FOUND
  const foreign = createRepository(db, {
    project_id: other.project_id, name: `foreign-${tag()}`, local_path: path.join(os.tmpdir(), `foreign-${tag()}`),
  });
  assert.throws(
    () => resolveCommitRepository(
      db,
      { project_id: project.project_id, commit_refs: [{ hash: 'f'.repeat(40), repository_id: foreign.repository_id }] },
      'f'.repeat(40),
    ),
    (error) => error.code === 'REPOSITORY_NOT_FOUND' && error.status === 404,
  );

  // 9) 项目下没有配置 local_path 的仓库 → REPOSITORY_PATH_MISSING
  const noPath = createProject(db, { name: `无路径项目-${tag()}` });
  createRepository(db, { project_id: noPath.project_id, name: `nopath-${tag()}`, url: `https://example.com/${tag()}.git` });
  assert.throws(
    () => resolveCommitRepository(db, { project_id: noPath.project_id, commit_refs: [{ hash: 'a'.repeat(40) }] }, 'a'.repeat(40)),
    (error) => error.code === 'REPOSITORY_PATH_MISSING' && error.status === 409,
  );
});

test('Diff：HTTP GET /submissions/:id/patch 返回 200 / 400 / 404 / 409', async (t) => {
  if (!GIT_OK) { t.skip('git 不可用'); return; }
  const { dir, sha } = makeRepo();
  const project = createProject(db, { name: `patch 项目-${tag()}` });
  const repository = createRepository(db, {
    project_id: project.project_id, name: `patch-${tag()}`, local_path: dir,
  });
  const item = createTrunkItem(db, {
    project_id: project.project_id, kind: 'scope', statement: `范围-${tag()}`,
    status: 'active', created_by: 'alice',
  });
  const task = openTask(db, createTask(db, {
    project_id: project.project_id, purpose: '验证 patch 接口', done_when: ['patch 可读'],
    serves_item_ids: [item.item_id], created_by: 'alice',
  }).task_id);
  const claim = claimTask(db, task.task_id, 'worker_a');
  const submission = createSubmission(db, {
    task_id: task.task_id,
    claim_id: claim.claim.claim_id,
    commit_refs: [{ hash: sha, repository_id: repository.repository_id }],
    summary: '验证 patch 接口',
    submitted_by: 'worker_a',
  });

  const noPathRepo = createRepository(db, {
    project_id: project.project_id, name: `nopath-${tag()}`, url: `https://example.com/${tag()}.git`,
  });
  const submissionNoPath = createSubmission(db, {
    task_id: task.task_id,
    claim_id: claim.claim.claim_id,
    commit_refs: [{ hash: sha, repository_id: noPathRepo.repository_id }],
    summary: '无本地路径的仓库',
    submitted_by: 'worker_a',
  });

  const server = createServer(db, { routes: REVIEW_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(`${base}/submissions/${submission.submission_id}/patch?hash=${sha}`);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.sha, sha);
    assert.equal(body.subject, 'add b.txt');
    assert.equal(body.repository_id, repository.repository_id);
    assert.equal(body.resolved_by, 'commit_ref');
    assert.equal(body.truncated, false);
    assert.match(body.patch, /diff --git/);

    const invalid = await fetch(`${base}/submissions/${submission.submission_id}/patch?hash=zzz`);
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).code, 'COMMIT_REF_INVALID');

    const unknown = await fetch(`${base}/submissions/${submission.submission_id}/patch?hash=${'f'.repeat(40)}`);
    assert.equal(unknown.status, 404);
    assert.equal((await unknown.json()).code, 'COMMIT_NOT_FOUND');

    const missingPath = await fetch(`${base}/submissions/${submissionNoPath.submission_id}/patch?hash=${sha}`);
    assert.equal(missingPath.status, 409);
    assert.equal((await missingPath.json()).code, 'REPOSITORY_PATH_MISSING');

    const missingSubmission = await fetch(`${base}/submissions/sub_missing/patch?hash=${sha}`);
    assert.equal(missingSubmission.status, 404);
    assert.equal((await missingSubmission.json()).code, 'SUBMISSION_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
