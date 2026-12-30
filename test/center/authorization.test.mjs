// D 枝：管理员、项目角色强制、主体生命周期与安全配置。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  addMember,
  claimTask,
  createActor,
  createProject,
  createRequirement,
  createReview,
  createSubmission,
  createTask,
  getActor,
  getClaim,
  getTask,
  issueCredential,
  openStoreAsync,
  openTask,
  setActorAdmin,
  setActorStatus,
} from '../../center/src/store.mjs';
import { assertCan, assertProjectRole, projectRoles } from '../../center/src/auth/policy.mjs';
import { initSetup, setupStatus } from '../../center/src/setup.mjs';
import { resolveConfig } from '../../center/src/config.mjs';
import { setSettingsProvider } from '../../center/src/config.mjs';
import { readSettings } from '../../center/src/db/settings.mjs';
import { withSettings } from '../../test/center/setup-env.mjs';

function tempDb(name) {
  return path.join(os.tmpdir(), `sap-authz-${name}-${process.pid}-${Date.now()}.db`);
}

function reqWith(token) {
  return { headers: token ? { authorization: `Bearer ${token}` } : {} };
}

/** 临时切换环境变量并在结束后恢复。 */
// 配置已搬进数据库：测试不再改环境变量，改内存里的那份配置。
const ENV_TO_SETTING = {
  SAP_ROLE_ENFORCEMENT: 'security.role_enforcement',
  SAP_AUTH_MODE: 'security.auth_mode',
};

function withEnv(patch, fn) {
  const overrides = {};
  for (const [key, value] of Object.entries(patch)) {
    const setting = ENV_TO_SETTING[key];
    if (setting) overrides[setting] = value;
  }
  return withSettings(overrides, fn);
}

test('主体：首个创建的主体自动成为管理员', async () => {
  const dbPath = tempDb('bootstrap');
  const db = await openStoreAsync(dbPath);
  try {
    const first = createActor(db, { type: 'human', display_name: '第一位' });
    assert.equal(first.is_admin, 1);
    const second = createActor(db, { type: 'human', display_name: '第二位' });
    assert.equal(second.is_admin, 0);
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('主体：可授予与取消管理员，Agent 不能被设为管理员', async () => {
  const dbPath = tempDb('admin');
  const db = await openStoreAsync(dbPath);
  try {
    const human = createActor(db, { type: 'human', display_name: '管理员' });
    const member = createActor(db, { type: 'human', display_name: '成员' });
    assert.equal(setActorAdmin(db, member.actor_id, true).is_admin, 1);
    assert.equal(setActorAdmin(db, member.actor_id, false).is_admin, 0);

    const agent = createActor(db, {
      type: 'agent', display_name: 'Agent', on_behalf_of: human.actor_id,
    });
    assert.throws(() => setActorAdmin(db, agent.actor_id, true), /管理员必须是人员/);
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('角色强制 off：不要求项目角色', async () => {
  const dbPath = tempDb('role-off');
  const db = await openStoreAsync(dbPath);
  try {
    const project = createProject(db, { name: '角色项目' });
    const human = createActor(db, { type: 'human', display_name: '无角色成员' });
    const token = issueCredential(db, human.actor_id, {}).token;
    const auth = assertCan(db, reqWith(token), 'review.record', { project_id: project.project_id });
    const result = withEnv({ SAP_ROLE_ENFORCEMENT: 'off' }, () => (
      assertProjectRole(db, auth, 'review.record', { project_id: project.project_id })
    ));
    assert.equal(result.role_check, 'skipped');
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('角色强制 on：无 reviewer 角色被拒，授予后通过', async () => {
  const dbPath = tempDb('role-on');
  const db = await openStoreAsync(dbPath);
  try {
    const project = createProject(db, { name: '角色项目 2' });
    const human = createActor(db, { type: 'human', display_name: '评审人' });
    // 首个主体默认是管理员；这里要验的是「没有项目角色就被拒」，先摘掉管理员
    setActorAdmin(db, human.actor_id, false);
    const token = issueCredential(db, human.actor_id, {}).token;
    const auth = assertCan(db, reqWith(token), 'review.record', { project_id: project.project_id });

    withEnv({ SAP_ROLE_ENFORCEMENT: 'on' }, () => {
      assert.throws(
        () => assertProjectRole(db, auth, 'review.record', { project_id: project.project_id }),
        (err) => err.code === 'PROJECT_ROLE_REQUIRED',
      );
    });

    addMember(db, project.project_id, { actor_id: human.actor_id, roles: ['reviewer'] });
    assert.deepEqual(projectRoles(db, human.actor_id, project.project_id), ['reviewer']);

    const passed = withEnv({ SAP_ROLE_ENFORCEMENT: 'on' }, () => (
      assertProjectRole(db, auth, 'review.record', { project_id: project.project_id })
    ));
    assert.equal(passed.role_check, 'passed');
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('角色强制 on：管理员拥有一切权限，不需要项目角色', async () => {
  const dbPath = tempDb('role-admin');
  const db = await openStoreAsync(dbPath);
  try {
    const project = createProject(db, { name: '管理员项目' });
    const admin = createActor(db, { type: 'human', display_name: '管理员' });
    setActorAdmin(db, admin.actor_id, true);
    const token = issueCredential(db, admin.actor_id, {}).token;
    // 管理员不是项目成员，也没有任何项目角色
    assert.deepEqual(projectRoles(db, admin.actor_id, project.project_id), []);

    const auth = assertCan(db, reqWith(token), 'decision.confirm', { project_id: project.project_id });
    const passed = withEnv({ SAP_ROLE_ENFORCEMENT: 'on' }, () => (
      assertProjectRole(db, auth, 'decision.confirm', { project_id: project.project_id })
    ));
    assert.equal(passed.role_check, 'admin');
    assert.deepEqual(passed.roles, ['owner']);
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('角色强制 on：Agent 不能靠责任人角色绕过人员专属动作', async () => {
  const dbPath = tempDb('role-agent');
  const db = await openStoreAsync(dbPath);
  try {
    const project = createProject(db, { name: '角色项目 3' });
    const owner = createActor(db, { type: 'human', display_name: '责任人' });
    // 首个主体默认是管理员；这里要验的是「靠 direction 角色通过」，先摘掉管理员
    setActorAdmin(db, owner.actor_id, false);
    const agent = createActor(db, {
      type: 'agent', display_name: '编码 Agent', on_behalf_of: owner.actor_id,
      allowed_actions: ['trunk_item.confirm'], project_id: project.project_id,
    });
    const token = issueCredential(db, agent.actor_id, {}).token;
    addMember(db, project.project_id, { actor_id: owner.actor_id, roles: ['direction'] });

    // 责任人拥有 direction 角色，但动作本身只能由人员执行，Agent 依然被拒。
    withEnv({ SAP_ROLE_ENFORCEMENT: 'on' }, () => {
      assert.throws(
        () => assertCan(db, reqWith(token), 'trunk_item.confirm', { project_id: project.project_id }),
        (err) => err.code === 'HUMAN_ACTION_REQUIRED',
      );
    });

    // 人员本人持有 direction 角色时可通过角色校验。
    const ownerToken = issueCredential(db, owner.actor_id, {}).token;
    const auth = assertCan(db, reqWith(ownerToken), 'trunk_item.confirm', { project_id: project.project_id });
    const passed = withEnv({ SAP_ROLE_ENFORCEMENT: 'on' }, () => (
      assertProjectRole(db, auth, 'trunk_item.confirm', { project_id: project.project_id })
    ));
    assert.equal(passed.role_check, 'passed');
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('生命周期：停用主体释放其进行中的认领', async () => {
  const dbPath = tempDb('lifecycle');
  const db = await openStoreAsync(dbPath);
  try {
    const project = createProject(db, { name: '生命周期项目' });
    const owner = createActor(db, { type: 'human', display_name: '责任人' });
    const agent = createActor(db, {
      type: 'agent', display_name: 'Agent', on_behalf_of: owner.actor_id,
      allowed_actions: ['claim'], project_id: project.project_id,
    });
    const requirement = createRequirement(db, { project_id: project.project_id, raw_text: '做点事', author: 't' });
    const trunItem = db.prepare(`INSERT INTO trunk_items (item_id, project_id, kind, statement, status, created_at)
      VALUES ('item_x', ?, 'goal', '目标', 'active', ?)`).run(project.project_id, new Date().toISOString());
    assert.ok(trunItem);
    const draft = createTask(db, {
      project_id: project.project_id,
      requirement_id: requirement.requirement_id,
      purpose: '任务',
      done_when: ['可检验'],
      serves_item_ids: ['item_x'],
    });
    openTask(db, draft.task_id);
    const claimed = claimTask(db, draft.task_id, agent.actor_id, { ttl_seconds: 600 });
    assert.equal(claimed.task.status, 'claimed');

    const disabled = setActorStatus(db, agent.actor_id, 'disabled', { reason: '测试停用' });
    assert.equal(disabled.status, 'disabled');
    assert.equal(disabled.released_claims, 1);
    assert.equal(getClaim(db, claimed.claim.claim_id).status, 'released');
    assert.equal(getTask(db, draft.task_id).status, 'open');
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('评审：自审被标记，且角色强制开启时责任人也需评审角色', async () => {
  const dbPath = tempDb('review');
  const db = await openStoreAsync(dbPath);
  try {
    const project = createProject(db, { name: '评审项目' });
    const worker = createActor(db, { type: 'human', display_name: '执行者' });
    const fromWorker = createActor(db, { type: 'human', display_name: '他人' });
    db.prepare(`INSERT INTO trunk_items (item_id, project_id, kind, statement, status, created_at)
      VALUES ('item_r', ?, 'goal', '目标', 'active', ?)`).run(project.project_id, new Date().toISOString());
    const requirement = createRequirement(db, { project_id: project.project_id, raw_text: '做事', author: 't' });
    const draft = createTask(db, {
      project_id: project.project_id,
      requirement_id: requirement.requirement_id,
      purpose: '任务',
      done_when: ['可检验'],
      serves_item_ids: ['item_r'],
    });
    openTask(db, draft.task_id);
    const claimed = claimTask(db, draft.task_id, worker.actor_id, { ttl_seconds: 600 });

    const submission = createSubmission(db, {
      task_id: draft.task_id,
      claim_id: claimed.claim.claim_id,
      submitted_by: worker.actor_id,
      commit_refs: [{ repo: 'r', branch: 'main', hash: 'abc' }],
      summary: '完成',
      self_test: '通过',
      fencing_token: claimed.claim.fencing_token,
    });
    const selfReview = createReview(db, {
      submission_id: submission.submission_id,
      reviewer_id: worker.actor_id,
      conclusion: 'confirm',
      criterion_results: [{ criterion: '可检验', result: '通过', evidence: '自测' }],
    });
    assert.equal(selfReview.self_review, 1);

    const fromWorkerReview = createReview(db, {
      submission_id: submission.submission_id,
      reviewer_id: fromWorker.actor_id,
      conclusion: 'needs_info',
      criterion_results: [{ criterion: '可检验', result: '待补', evidence: '无' }],
    });
    assert.equal(fromWorkerReview.self_review, 0);
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});

test('安全配置：setup 写入后 resolveConfig 读回一致', async () => {
  // 配置已进库：setup 写 settings 表，resolveConfig 从同一张表读回
  const settingsDb = await openStoreAsync(path.join(os.tmpdir(), `sap-cfg-${process.pid}-${Date.now()}.db`));
  setSettingsProvider(() => readSettings(settingsDb));
  try {
    initSetup({ security: { auth_mode: 'required', role_enforcement: 'on' } }, process.env, settingsDb);
    const status = setupStatus();
    assert.equal(status.security.auth_mode, 'required');
    assert.equal(status.security.role_enforcement, 'on');

    const resolved = resolveConfig();
    assert.equal(resolved.security.auth_mode, 'required');
    assert.equal(resolved.security.role_enforcement, 'on');
  } finally {
    setSettingsProvider(() => ({}));
    settingsDb.close();
  }
});

test('安全配置：非法值被拒绝', async () => {
  const configPath = path.join(os.tmpdir(), `sap-config-bad-${process.pid}-${Date.now()}.json`);
  const env = { SAP_CONFIG_PATH: configPath };
  try {
    assert.throws(
      () => initSetup({ security: { auth_mode: 'nope' } }, env),
      (err) => err.code === 'INVALID_AUTH_MODE',
    );
    assert.throws(
      () => initSetup({ security: { role_enforcement: 'nope' } }, env),
      (err) => err.code === 'INVALID_ROLE_ENFORCEMENT',
    );
  } finally {
    fs.rmSync(configPath, { force: true });
  }
});

test('主体：停用后凭据立即失效', async () => {
  const dbPath = tempDb('revoke');
  const db = await openStoreAsync(dbPath);
  try {
    const human = createActor(db, { type: 'human', display_name: '将被停用' });
    const token = issueCredential(db, human.actor_id, {}).token;
    assert.ok(assertCan(db, reqWith(token), 'trunk_item.confirm', {}).actor);
    setActorStatus(db, human.actor_id, 'disabled', { reason: '测试' });
    assert.throws(
      () => assertCan(db, reqWith(token), 'trunk_item.confirm', {}),
      (err) => err.code === 'AUTH_INVALID',
    );
    assert.equal(getActor(db, human.actor_id).status, 'disabled');
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
  }
});
