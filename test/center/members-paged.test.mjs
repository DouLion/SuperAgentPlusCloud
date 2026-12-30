// 成员管理分页查询：关键词 / 状态 / 类型 / 角色 / 授权码状态 + 分页。
// 设计依据：负责人要求「使用分页查询，加简单的权限过滤以及其他过滤」。

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { openStoreAsync, createActor, createProject } from '../../center/src/store.mjs';
import { addMember, issueCredential, listMembersPaged } from '../../center/src/db/actors.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-members-paged-${process.pid}-${Date.now()}.db`);
let db;
let server;
let base;
let projectA;
let projectB;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  projectA = createProject(db, { name: '项目A' });
  projectB = createProject(db, { name: '项目B' });

  const owner = createActor(db, { type: 'human', display_name: '张负责人', username: 'zhang' });
  const dev = createActor(db, { type: 'human', display_name: '李开发', username: 'li' });
  const watcher = createActor(db, { type: 'human', display_name: '王观察', username: 'wang', status: 'disabled' });
  const agent = createActor(db, {
    type: 'agent',
    display_name: '助手甲',
    on_behalf_of: owner.actor_id,
  });

  addMember(db, projectA.project_id, { actor_id: owner.actor_id, roles: ['owner'], created_by: owner.actor_id });
  addMember(db, projectA.project_id, { actor_id: dev.actor_id, roles: ['contributor'], created_by: owner.actor_id });
  addMember(db, projectB.project_id, { actor_id: dev.actor_id, roles: ['reviewer'], created_by: owner.actor_id });
  addMember(db, projectB.project_id, { actor_id: watcher.actor_id, roles: ['observer'], created_by: owner.actor_id });

  // 只有 dev 有有效授权码
  issueCredential(db, dev.actor_id, { label: '测试码' });

  server = createServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  await import('node:fs/promises').then((fs) => fs.rm(dbPath, { force: true }));
});

test('分页：按页返回，带 total / page_size / total_pages', async () => {
  const first = listMembersPaged(db, { page: 1, page_size: 2 });
  assert.equal(first.items.length, 2);
  assert.equal(first.total, 4);
  assert.equal(first.page, 1);
  assert.equal(first.page_size, 2);
  assert.equal(first.total_pages, 2);

  const second = listMembersPaged(db, { page: 2, page_size: 2 });
  assert.equal(second.items.length, 2);
  assert.equal(second.total_pages, 2);

  // 页码越界返回空数组，不报错
  const beyond = listMembersPaged(db, { page: 99, page_size: 2 });
  assert.deepEqual(beyond.items, []);
  assert.equal(beyond.total, 4);

  // page_size 上限 100
  assert.equal(listMembersPaged(db, { page: 1, page_size: 9999 }).page_size, 100);
});

test('过滤：关键词 / 状态 / 类型 / 角色 / 项目 / 授权码', async () => {
  assert.equal(listMembersPaged(db, { keyword: '张' }).total, 1);
  assert.equal(listMembersPaged(db, { keyword: 'zhang' }).total, 1);
  assert.equal(listMembersPaged(db, { keyword: '助手' }).total, 1);
  assert.equal(listMembersPaged(db, { status: 'disabled' }).total, 1);
  assert.equal(listMembersPaged(db, { status: 'active' }).total, 3);
  assert.equal(listMembersPaged(db, { type: 'agent' }).total, 1);
  assert.equal(listMembersPaged(db, { type: 'human' }).total, 3);

  // 角色过滤：owner 只有张负责人；reviewer 只有李开发
  assert.equal(listMembersPaged(db, { role: 'owner' }).total, 1);
  assert.equal(listMembersPaged(db, { role: 'reviewer' }).total, 1);
  assert.equal(listMembersPaged(db, { role: 'observer' }).total, 1);

  // 项目过滤：项目A 2 人，项目B 2 人
  assert.equal(listMembersPaged(db, { project_id: projectA.project_id }).total, 2);
  assert.equal(listMembersPaged(db, { project_id: projectB.project_id }).total, 2);

  // 项目 + 角色组合
  assert.equal(
    listMembersPaged(db, { project_id: projectA.project_id, role: 'contributor' }).total,
    1,
  );

  // 授权码过滤：只有李开发有有效码
  assert.equal(listMembersPaged(db, { credential: 'active' }).total, 1);
  assert.equal(listMembersPaged(db, { credential: 'none' }).total, 3);
});

test('分页结果：每行带 credential 与 projects，不泄露密码哈希', async () => {
  const data = listMembersPaged(db, { keyword: '李' });
  assert.equal(data.total, 1);
  const row = data.items[0];
  assert.equal(row.username, 'li');
  assert.equal(row.password_hash, undefined);
  assert.ok(row.credential);
  assert.equal(row.credential.credential_id.startsWith('sap_'), true);
  assert.equal(row.projects.length, 2);
  assert.ok(row.projects.every((one) => Array.isArray(one.roles)));

  const noCred = listMembersPaged(db, { keyword: '张' }).items[0];
  assert.equal(noCred.credential, null);
});

test('HTTP：GET /members 支持分页与过滤参数', async () => {
  const res = await fetch(`${base}/members?page=1&page_size=2&role=owner`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 1);
  assert.equal(body.page, 1);
  assert.equal(body.page_size, 2);
  assert.equal(body.items[0].display_name, '张负责人');

  const all = await fetch(`${base}/members?page_size=100`).then((r) => r.json());
  assert.equal(all.total, 4);
  assert.equal(all.items.length, 4);
});
