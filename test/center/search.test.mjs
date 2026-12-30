// P0 §3.3 / P0-spec §4.3：全局搜索。
// 覆盖：空/超长 q、五类命中与固定权重、total 不受 limit 影响、offset/has_more、
// LIKE 转义、事件类型白名单、404/403、project_id 可空、HTTP 错误信封。
// 说明：整个文件共用一个临时库（建库迁移成本高），每个测试用独立项目或唯一关键词隔离。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { makeSnippet, searchCenter } from '../../center/src/db/search.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createActor, setActorStatus } from '../../center/src/db/actors.mjs';
import { createRequirement } from '../../center/src/db/requirements.mjs';
import { createTask } from '../../center/src/db/tasks.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { createArtifact } from '../../center/src/db/artifacts.mjs';
import { appendEvent } from '../../center/src/db/events.mjs';
import { ROUTES as SEARCH_ROUTES } from '../../center/src/http/routes/search.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-search-${process.pid}-${Date.now()}.db`);
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

function seedProject(name = '搜索项目') {
  return createProject(db, { name: `${name}-${tag()}`, purpose: '搜索测试' });
}

function seedActor(name = '李四') {
  return createActor(db, { type: 'human', display_name: `${name}-${tag()}` });
}

function seedTrunkItem(projectId, statement) {
  return createTrunkItem(db, {
    project_id: projectId,
    kind: 'goal',
    statement,
    rationale: '搜索测试理由',
    status: 'active',
    created_by: 'seed',
  });
}

test('Search：空 / 空白 q 返回 SEARCH_QUERY_REQUIRED，超长返回 SEARCH_QUERY_TOO_LONG', async () => {
  assert.throws(
    () => searchCenter(db, {}),
    (error) => error.code === 'SEARCH_QUERY_REQUIRED' && error.status === 400,
  );
  assert.throws(
    () => searchCenter(db, { q: '   ' }),
    (error) => error.code === 'SEARCH_QUERY_REQUIRED' && error.status === 400,
  );
  assert.throws(
    () => searchCenter(db, { q: 'x'.repeat(101) }),
    (error) => error.code === 'SEARCH_QUERY_TOO_LONG' && error.status === 400,
  );
  // 边界：正好 100 字合法
  const result = searchCenter(db, { q: 'x'.repeat(100) });
  assert.equal(result.query, 'x'.repeat(100));
});

test('Search：命中需求原文、任务 purpose、主干 statement、制品 name、事件 reason', async () => {
  const project = seedProject();
  const actor = seedActor();
  const projectId = project.project_id;
  const term = `登录${tag()}`;

  const requirement = createRequirement(db, {
    project_id: projectId,
    raw_text: `${term}后回到上一页`,
    kind: 'bug',
    status: 'submitted',
    author: actor.actor_id,
  });
  const itemId = seedTrunkItem(projectId, `${term}后回到上一页`).item_id;
  const task = createTask(db, {
    project_id: projectId,
    purpose: `实现${term}跳转`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
  });
  const artifact = createArtifact(db, {
    project_id: projectId,
    type: 'api_contract',
    name: `${term}接口契约`,
    content: { openapi: '3.1.0' },
    created_by: actor.actor_id,
  });
  const event = appendEvent(db, {
    project_id: projectId,
    object_type: 'decision',
    object_id: 'dec_demo',
    event_type: 'decision.confirmed',
    actor: actor.actor_id,
    reason: `${term}相关决定`,
  });

  const result = searchCenter(db, { q: term, project_id: projectId });

  const types = [...new Set(result.items.map((item) => item.type))].sort();
  assert.deepEqual(types, ['artifact', 'event', 'requirement', 'task', 'trunk']);

  const byType = Object.fromEntries(result.items.map((item) => [item.type, item]));
  assert.equal(byType.requirement.id, requirement.requirement_id);
  assert.equal(byType.requirement.score, 10 + 2 + 3);
  assert.equal(byType.trunk.score, 8 + 2 + 3);
  assert.equal(byType.task.id, task.task_id);
  assert.equal(byType.task.score, 6 + 2 + 3);
  assert.equal(byType.artifact.id, artifact.artifact_id);
  assert.equal(byType.artifact.score, 5 + 2 + 3);

  const events = result.items.filter((item) => item.type === 'event');
  assert.ok(events.some((item) => item.id === event.event_id));
  assert.ok(events.every((item) => item.score === 3 + 2 + 3));

  // 元素结构
  for (const item of result.items) {
    assert.equal(item.project_id, projectId);
    assert.ok(item.href.startsWith('/sap-cloud/project/'));
    assert.ok(!item.href.includes('/sap-cloud/api'));
    assert.ok(item.snippet.length <= 80);
    assert.ok(item.subtitle.includes(project.name));
    assert.match(item.updated_at, /Z$/);
  }

  // 排序：score 倒序
  const scores = result.items.map((item) => item.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
});

test('Search：total 额外 COUNT 不受 limit 影响，offset / has_more 正确', async () => {
  const project = seedProject();
  const actor = seedActor();
  const term = `分页词${tag()}`;
  for (let index = 0; index < 5; index += 1) {
    createRequirement(db, {
      project_id: project.project_id,
      raw_text: `${term}需求 ${index}`,
      kind: 'feature',
      status: 'submitted',
      author: actor.actor_id,
    });
  }

  const first = searchCenter(db, { q: term, project_id: project.project_id, limit: 2 });
  assert.equal(first.total, 5);
  assert.equal(first.items.length, 2);
  assert.equal(first.has_more, true);
  assert.equal(first.limit, 2);
  assert.equal(first.offset, 0);

  const second = searchCenter(db, { q: term, project_id: project.project_id, limit: 2, offset: 4 });
  assert.equal(second.total, 5);
  assert.equal(second.items.length, 1);
  assert.equal(second.has_more, false);
  assert.equal(second.offset, 4);

  const firstIds = first.items.map((item) => item.id);
  const secondIds = second.items.map((item) => item.id);
  assert.deepEqual(firstIds.filter((id) => secondIds.includes(id)), []);
});

test('Search：转义 % _ \\ 按字面匹配', async () => {
  const project = seedProject();
  const actor = seedActor();
  const itemId = seedTrunkItem(project.project_id, '转义测试').item_id;
  const percentTerm = `100%${tag()}`;

  createRequirement(db, {
    project_id: project.project_id,
    raw_text: `覆盖率 ${percentTerm} 达标`,
    kind: 'feature',
    status: 'submitted',
    author: actor.actor_id,
  });
  createRequirement(db, {
    project_id: project.project_id,
    raw_text: '覆盖率达标',
    kind: 'feature',
    status: 'submitted',
    author: actor.actor_id,
  });

  const underscoreTerm = `a_b${tag()}`;
  createTask(db, {
    project_id: project.project_id,
    purpose: `${underscoreTerm} 下划线`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
  });
  createTask(db, {
    project_id: project.project_id,
    purpose: `aXb${tag()} 无下划线`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status: 'open',
  });

  const percent = searchCenter(db, { q: percentTerm, project_id: project.project_id });
  assert.equal(percent.items.filter((item) => item.type === 'requirement').length, 1);

  const underscore = searchCenter(db, { q: underscoreTerm, project_id: project.project_id });
  assert.equal(underscore.items.filter((item) => item.type === 'task').length, 1);

  const backslash = searchCenter(db, { q: `\\${tag()}`, project_id: project.project_id });
  assert.equal(backslash.items.length, 0);
});

test('Search：事件只搜白名单类型，排除系统心跳', async () => {
  const project = seedProject();
  const actor = seedActor();
  const term = `白名单${tag()}`;

  appendEvent(db, {
    project_id: project.project_id,
    object_type: 'task',
    object_id: 'task_demo',
    event_type: 'task.created',
    actor: actor.actor_id,
    reason: `${term}任务创建`,
  });
  appendEvent(db, {
    project_id: project.project_id,
    object_type: 'system',
    object_id: 'heartbeat',
    event_type: 'heartbeat.ping',
    actor: actor.actor_id,
    reason: `${term}心跳`,
  });

  const result = searchCenter(db, { q: term, project_id: project.project_id });
  const events = result.items.filter((item) => item.type === 'event');
  assert.equal(events.length, 1);
  assert.equal(events[0].title, `${term}任务创建`);
});

test('Search：project_id 不存在 404，actor 不存在 404，非 active 403', async () => {
  const actor = seedActor();

  assert.throws(
    () => searchCenter(db, { q: '登录', project_id: 'prj_missing' }),
    (error) => error.code === 'PROJECT_NOT_FOUND' && error.status === 404,
  );
  assert.throws(
    () => searchCenter(db, { q: '登录', actor_id: 'act_missing' }),
    (error) => error.code === 'ACTOR_NOT_FOUND' && error.status === 404,
  );

  setActorStatus(db, actor.actor_id, 'disabled');
  assert.throws(
    () => searchCenter(db, { q: '登录', actor_id: actor.actor_id }),
    (error) => error.code === 'ACTOR_INACTIVE' && error.status === 403,
  );
});

test('Search：project_id 可空 = 全部项目', async () => {
  const actor = seedActor();
  const term = `跨项目${tag()}`;
  const first = seedProject('项目甲');
  const second = seedProject('项目乙');
  createRequirement(db, {
    project_id: first.project_id,
    raw_text: `${term}甲`,
    kind: 'feature',
    status: 'submitted',
    author: actor.actor_id,
  });
  createRequirement(db, {
    project_id: second.project_id,
    raw_text: `${term}乙`,
    kind: 'feature',
    status: 'submitted',
    author: actor.actor_id,
  });

  const result = searchCenter(db, { q: term });
  assert.equal(result.total, 2);
  assert.equal(result.items.length, 2);
  const projectIds = [...new Set(result.items.map((item) => item.project_id))].sort();
  assert.deepEqual(projectIds, [first.project_id, second.project_id].sort());
});

test('Search：makeSnippet 截断到 80 字以内', async () => {
  const long = `${'前'.repeat(60)}登录${'后'.repeat(60)}`;
  const snippet = makeSnippet(long, '登录');
  assert.ok(snippet.length <= 80);
  assert.ok(snippet.includes('登录'));
  assert.ok(snippet.startsWith('…'));
  assert.ok(snippet.endsWith('…'));
});

test('HTTP：GET /search 返回 200；空 q 400；项目不存在 404', async () => {
  const project = seedProject();
  const actor = seedActor();
  const term = `HTTP搜索${tag()}`;
  createRequirement(db, {
    project_id: project.project_id,
    raw_text: term,
    kind: 'feature',
    status: 'submitted',
    author: actor.actor_id,
  });

  const server = createServer(db, { routes: SEARCH_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const ok = await fetch(
      `${base}/search?q=${encodeURIComponent(term)}&project_id=${project.project_id}`,
    );
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.query, term);
    assert.equal(body.total, 1);
    assert.equal(body.items[0].type, 'requirement');
    assert.equal(body.has_more, false);

    const blank = await fetch(`${base}/search?q=${encodeURIComponent('   ')}`);
    assert.equal(blank.status, 400);
    const blankBody = await blank.json();
    assert.equal(blankBody.ok, false);
    assert.equal(blankBody.code, 'SEARCH_QUERY_REQUIRED');

    const tooLong = await fetch(`${base}/search?q=${'y'.repeat(101)}`);
    assert.equal(tooLong.status, 400);
    assert.equal((await tooLong.json()).code, 'SEARCH_QUERY_TOO_LONG');

    const notFound = await fetch(
      `${base}/search?q=${encodeURIComponent('登录')}&project_id=prj_missing`,
    );
    assert.equal(notFound.status, 404);
    assert.equal((await notFound.json()).code, 'PROJECT_NOT_FOUND');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
