// Center 快速改动（P0 §3.4 / P0-spec §4.4）测试：事务成功、回滚、校验与事件留痕。
// 运行：node --test test/center/quick-changes.test.mjs
// 测试数据库使用系统临时目录，结束后删除。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  openStoreAsync,
  createProject,
  createActor,
  createTrunkItem,
  listEvents,
  listRequirements,
  listTasks,
} from '../../center/src/store.mjs';
import {
  createQuickChange,
  QUICK_CHANGE_KINDS,
  QUICK_CHANGE_FORBIDDEN_KINDS,
  QUICK_CHANGE_LEVEL,
  QUICK_CHANGE_REASON_PREFIX,
} from '../../center/src/db/quick-changes.mjs';

const dbPath = path.join(
  os.tmpdir(),
  `sap-center-quick-test-${process.pid}-${Date.now()}.db`,
);

let db;
let projectId;
let actorId;
let itemId;
let otherProjectId;
let otherItemId;
let proposedItemId;
let disabledActorId;

test.before(async () => {
  db = await openStoreAsync(dbPath);
  projectId = createProject(db, { name: '快速改动项目' }).project_id;
  actorId = createActor(db, { type: 'human', display_name: '张三' }).actor_id;
  itemId = createTrunkItem(db, {
    project_id: projectId,
    kind: 'capability',
    statement: '登录后回到来源页',
    status: 'active',
    confirmed_by: actorId,
    created_by: actorId,
  }).item_id;
  // 非 active 的主干条目。
  proposedItemId = createTrunkItem(db, {
    project_id: projectId,
    kind: 'capability',
    statement: '尚未生效的条目',
    status: 'proposed',
    created_by: actorId,
  }).item_id;
  // 另一个项目的项目与条目。
  otherProjectId = createProject(db, { name: '其他项目' }).project_id;
  otherItemId = createTrunkItem(db, {
    project_id: otherProjectId,
    kind: 'capability',
    statement: '别的项目的条目',
    status: 'active',
    confirmed_by: actorId,
    created_by: actorId,
  }).item_id;
  disabledActorId = createActor(db, {
    type: 'human',
    display_name: '李四',
    actor_id: 'act_disabled',
  }).actor_id;
  db.prepare("UPDATE actors SET status = 'disabled' WHERE actor_id = ?").run(disabledActorId);
});

test.after(async () => {
  db.close();
  fs.rmSync(dbPath, { force: true });
});

/** 快速改动最小合法入参。 */
function baseInput(overrides = {}) {
  return {
    project_id: projectId,
    title: '修一下登录跳转',
    description: '登录后回到上一页',
    kind: 'issue',
    actor_id: actorId,
    serves_item_ids: [itemId],
    done_when: ['登录后回到上一页'],
    scope: '登录页与路由',
    non_scope: '不改认证协议',
    ...overrides,
  };
}

test('快速改动：事务内一次创建需求/评估/决定/任务并写事件', async () => {
  const result = createQuickChange(db, baseInput());

  // 返回四个对象。
  assert.match(result.requirement.requirement_id, /^req_/);
  assert.match(result.assessment.assessment_id, /^asm_/);
  assert.match(result.decision.decision_id, /^dec_/);
  assert.match(result.task.task_id, /^task_/);

  // 需求：原文含标题与描述，author 写 actor_id，状态最终被决定推进为 accepted。
  assert.equal(result.requirement.project_id, projectId);
  assert.match(result.requirement.raw_text, /修一下登录跳转/);
  assert.match(result.requirement.raw_text, /登录后回到上一页/);
  assert.equal(result.requirement.kind, 'issue');
  assert.equal(result.requirement.author, actorId);
  assert.equal(result.requirement.status, 'accepted');

  // 评估：L4、accept、human、含「不做」方案。
  assert.equal(result.assessment.assessed_level, QUICK_CHANGE_LEVEL);
  assert.equal(result.assessment.proposed_action, 'accept');
  assert.equal(result.assessment.assessor_type, 'human');
  assert.equal(result.assessment.assessor_id, actorId);
  assert.ok(result.assessment.options.some((option) => option.name === '不做'));
  assert.deepEqual(result.assessment.related_item_ids, [itemId]);

  // 决定：accepted、L4、理由为 `快速改动：<title>`。
  assert.equal(result.decision.conclusion, 'accepted');
  assert.equal(result.decision.final_level, QUICK_CHANGE_LEVEL);
  assert.equal(result.decision.reason, `${QUICK_CHANGE_REASON_PREFIX}：修一下登录跳转`);
  assert.equal(result.decision.confirmed_by, actorId);

  // 任务：open、完成条件、范围与非范围、关联主干条目。
  assert.equal(result.task.status, 'open');
  assert.equal(result.task.requirement_id, result.requirement.requirement_id);
  assert.deepEqual(result.task.done_when.map((item) => item.text), ['登录后回到上一页']);
  assert.equal(result.task.scope, '登录页与路由');
  assert.equal(result.task.non_scope, '不改认证协议');
  assert.deepEqual(result.task.serves_item_ids, [itemId]);

  // 事件留痕：quick_change.created，refs=[task_id, decision_id]。
  const events = listEvents(db, { projectId, limit: 1000 });
  const quickEvent = events.find((event) => event.event_type === 'quick_change.created');
  assert.ok(quickEvent, '应写入 quick_change.created 事件');
  assert.equal(quickEvent.actor, actorId);
  assert.equal(quickEvent.object_id, result.requirement.requirement_id);
  assert.deepEqual(quickEvent.refs, [result.task.task_id, result.decision.decision_id]);

  // 全链路事件都在同一事务里落库。
  for (const type of [
    'requirement.submitted',
    'assessment.created',
    'decision.confirmed',
    'task.created',
  ]) {
    assert.ok(events.some((event) => event.event_type === type), `缺少事件 ${type}`);
  }
});

test('快速改动：任一步失败整体回滚，不留半成品', async () => {
  const count = (sql) => db.prepare(sql).get().n;
  const beforeReq = listRequirements(db, { projectId }).length;
  const beforeAsm = count('SELECT COUNT(*) AS n FROM assessments');
  const beforeDec = count('SELECT COUNT(*) AS n FROM decisions');
  const beforeTask = listTasks(db, { projectId }).length;
  const beforeEvt = listEvents(db, { projectId, limit: 1000 }).length;
  const beforeQuick = count(
    "SELECT COUNT(*) AS n FROM events WHERE event_type = 'quick_change.created'",
  );

  // 重复完成条件在事务内由 createTask 归一化时失败 → 整体回滚。
  assert.throws(
    () => createQuickChange(db, baseInput({ done_when: ['登录后回到上一页', '登录后回到上一页'] })),
    /完成条件重复/,
  );

  assert.equal(listRequirements(db, { projectId }).length, beforeReq);
  assert.equal(count('SELECT COUNT(*) AS n FROM assessments'), beforeAsm);
  assert.equal(count('SELECT COUNT(*) AS n FROM decisions'), beforeDec);
  assert.equal(listTasks(db, { projectId }).length, beforeTask);
  assert.equal(listEvents(db, { projectId, limit: 1000 }).length, beforeEvt);
  assert.equal(
    count("SELECT COUNT(*) AS n FROM events WHERE event_type = 'quick_change.created'"),
    beforeQuick,
  );
});

test('快速改动：类型白名单，高影响类型返回 422', async () => {
  // 白名单内的类型都允许。
  for (const kind of QUICK_CHANGE_KINDS) {
    const result = createQuickChange(db, baseInput({ kind, title: `类型 ${kind}` }));
    assert.equal(result.requirement.kind, kind);
  }
  // direction / constraint：422 QUICK_CHANGE_LEVEL_FORBIDDEN。
  for (const kind of QUICK_CHANGE_FORBIDDEN_KINDS) {
    assert.throws(
      () => createQuickChange(db, baseInput({ kind })),
      (error) => error.code === 'QUICK_CHANGE_LEVEL_FORBIDDEN' && error.status === 422,
      `${kind} 应返回 LEVEL_FORBIDDEN`,
    );
  }
  // 其他类型：422 QUICK_CHANGE_KIND_INVALID。
  assert.throws(
    () => createQuickChange(db, baseInput({ kind: 'bogus' })),
    (error) => error.code === 'QUICK_CHANGE_KIND_INVALID' && error.status === 422,
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ kind: undefined })),
    (error) => error.code === 'QUICK_CHANGE_KIND_INVALID',
  );
  // 显式给出非 L4 等级 → 422 LEVEL_FORBIDDEN。
  assert.throws(
    () => createQuickChange(db, baseInput({ level: 'L0' })),
    (error) => error.code === 'QUICK_CHANGE_LEVEL_FORBIDDEN' && error.status === 422,
  );
});

test('快速改动：校验项目/actor/标题/完成条件/主干条目', async () => {
  // 项目必填与不存在。
  assert.throws(
    () => createQuickChange(db, baseInput({ project_id: undefined })),
    (error) => error.code === 'QUICK_CHANGE_PROJECT_REQUIRED',
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ project_id: 'prj_missing' })),
    (error) => error.code === 'PROJECT_NOT_FOUND' && error.status === 404,
  );
  // actor 不存在与已停用。
  assert.throws(
    () => createQuickChange(db, baseInput({ actor_id: 'act_missing' })),
    (error) => error.code === 'ACTOR_NOT_FOUND' && error.status === 404,
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ actor_id: disabledActorId })),
    (error) => error.code === 'ACTOR_INACTIVE' && error.status === 403,
  );
  // 标题为空或超长。
  assert.throws(
    () => createQuickChange(db, baseInput({ title: '   ' })),
    (error) => error.code === 'QUICK_CHANGE_TITLE_REQUIRED',
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ title: 'x'.repeat(121) })),
    (error) => error.code === 'QUICK_CHANGE_TITLE_REQUIRED',
  );
  // 完成条件为空或超长。
  assert.throws(
    () => createQuickChange(db, baseInput({ done_when: [] })),
    (error) => error.code === 'QUICK_CHANGE_DONE_WHEN_REQUIRED' && error.status === 422,
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ done_when: ['   '] })),
    (error) => error.code === 'QUICK_CHANGE_DONE_WHEN_REQUIRED',
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ done_when: ['x'.repeat(201)] })),
    (error) => error.code === 'QUICK_CHANGE_DONE_WHEN_REQUIRED',
  );
  // 主干条目：缺失、不存在、非 active、属于别的项目。
  assert.throws(
    () => createQuickChange(db, baseInput({ serves_item_ids: [] })),
    (error) => error.code === 'QUICK_CHANGE_SERVES_ITEM_INVALID' && error.status === 422,
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ serves_item_ids: ['item_missing'] })),
    (error) => error.code === 'QUICK_CHANGE_SERVES_ITEM_INVALID',
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ serves_item_ids: [proposedItemId] })),
    (error) => error.code === 'QUICK_CHANGE_SERVES_ITEM_INVALID',
  );
  assert.throws(
    () => createQuickChange(db, baseInput({ serves_item_ids: [otherItemId] })),
    (error) => error.code === 'QUICK_CHANGE_SERVES_ITEM_INVALID',
  );
});
