// P1-brief §4 + P1-spec §4 / §6.1 F10、F11 / §6.4 G3：Memory Panel 后端。
// 覆盖：
// - registry 读取（真实 center/src/db/memory-layers.json，不硬编码层数）；
// - 正常项目的 profile / layer_count / quality / quality_definitions / ratios /
//   gaps（title、project_id、detected_at、href）/ gaps_total / gaps_truncated / generated_at；
// - gaps.issue 固定 7 值全覆盖，含 14 天阈值边界；
// - 项目不存在 404、缺 project_id 400；
// - registry 缺失 503（可注入路径）与非法 JSON 502；
// - gaps 上限 50、按 issue→id 升序、截断标记；
// - 分母为 0 时 ratios 返回 null；
// - HTTP 信封：/memory/layers 200、/memory/health 200 / 404 / 400 / 503。
// 说明：整个文件共用一个临时库；每个用例用独立项目隔离。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_MEMORY_REGISTRY_PATH,
  MEMORY_GAP_LIMIT,
  MEMORY_ISSUES,
  MEMORY_QUALITY_DEFINITIONS,
  REQUIREMENT_NO_DECISION_DAYS,
  buildMemoryHealth,
  memoryRegistryPath,
  readMemoryRegistry,
} from '../../center/src/db/memory.mjs';
import { openStoreAsync } from '../../center/src/db/store.mjs';
import { createProject } from '../../center/src/db/projects.mjs';
import { createTrunkItem } from '../../center/src/db/trunk.mjs';
import { activateConventionPack, createConventionPack } from '../../center/src/db/conventions.mjs';
import { createArtifact, publishArtifact } from '../../center/src/db/artifacts.mjs';
import { createTask } from '../../center/src/db/tasks.mjs';
import { createDecision, createRequirement } from '../../center/src/db/requirements.mjs';
import { ROUTES as MEMORY_ROUTES } from '../../center/src/http/routes/memory.mjs';
import { createServer } from '../../center/src/server.mjs';

const dbPath = path.join(os.tmpdir(), `sap-memory-${process.pid}-${Date.now()}.db`);
/** 仓库根：center/test → center → 仓库根。 */
const REPO_ROOT = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
let db;

test.before(async () => { db = await openStoreAsync(dbPath); });
test.after(async () => { db.close(); fs.rmSync(dbPath, { force: true }); });

function tag() {
  return Math.random().toString(16).slice(2, 8);
}

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function seedProject(name = 'Memory 项目') {
  return createProject(db, { name: `${name}-${tag()}`, purpose: 'Memory 测试' });
}

function seedTrunk(projectId, patch = {}) {
  return createTrunkItem(db, {
    project_id: projectId,
    kind: 'goal',
    statement: `主干-${tag()}`,
    rationale: '有明确理由',
    status: 'active',
    source_refs: ['docs/03_总体架构.md'],
    created_by: 'seed',
    ...patch,
  });
}

function seedActivePack(projectId) {
  const pack = createConventionPack(db, {
    name: `约定-${tag()}`,
    scope: 'project',
    project_id: projectId,
    rules: [{ key: `rule-${tag()}`, title: '必须做', severity: 'must' }],
    created_by: 'seed',
  });
  return activateConventionPack(db, pack.pack_id, { activated_by: 'seed', reason: '启用约定包' });
}

function seedPublishedArtifact(projectId) {
  const artifact = createArtifact(db, {
    project_id: projectId,
    type: 'document',
    name: `文档-${tag()}`,
    content: { title: '记忆健康测试' },
    created_by: 'seed',
  });
  publishArtifact(db, artifact.artifact_id, { published_by: 'seed', reason: '发布制品' });
  return artifact;
}

function seedTask(projectId, itemId, status, patch = {}) {
  return createTask(db, {
    project_id: projectId,
    purpose: `任务-${tag()}`,
    done_when: ['npm test'],
    serves_item_ids: [itemId],
    status,
    ...patch,
  });
}

/** 真实 registry：断言层数来自文件，而不是代码里的常量。 */
function realRegistry() {
  return JSON.parse(fs.readFileSync(DEFAULT_MEMORY_REGISTRY_PATH, 'utf8'));
}

function issuesOf(health) {
  return health.gaps.map((gap) => gap.issue);
}

test('记忆分层：默认路径指向 center/src/db/memory-layers.json，内容与文件一致', async () => {
  // registry 是代码资产（层 id 与 memory-assist.mjs 绑定），不是文档：
  // 放在 center/src/db 下，和读它的 memory.mjs 同目录。
  assert.equal(path.basename(DEFAULT_MEMORY_REGISTRY_PATH), 'memory-layers.json');
  assert.equal(path.dirname(DEFAULT_MEMORY_REGISTRY_PATH), path.resolve(REPO_ROOT, 'center', 'src', 'db'));
  const registry = readMemoryRegistry();
  assert.deepEqual(registry, realRegistry());
  assert.equal(registry.profile, 'default');
  assert.ok(Array.isArray(registry.layers) && registry.layers.length > 0);
  // P1-brief §4.1：registry 必须带这四段。
  for (const key of ['profile', 'layers', 'read_profiles', 'invariants']) {
    assert.ok(key in registry, `registry 缺少字段：${key}`);
  }
});

test('记忆健康：正常项目返回 quality / quality_definitions / ratios / gaps 全字段', async () => {
  const project = seedProject();
  const pid = project.project_id;

  seedTrunk(pid); // active，理由与来源齐全
  seedTrunk(pid);
  seedTrunk(pid, { rationale: '' }); // 缺理由
  seedTrunk(pid, { source_refs: [] }); // 缺来源
  seedTrunk(pid, { status: 'proposed' }); // 建议态，未生效
  seedActivePack(pid);
  seedPublishedArtifact(pid);
  const item = seedTrunk(pid);
  seedTask(pid, item.item_id, 'open');
  seedTask(pid, item.item_id, 'draft');
  seedTask(pid, item.item_id, 'submitted');

  const health = buildMemoryHealth(db, { project_id: pid });

  assert.equal(health.project_id, pid);
  assert.equal(health.profile, realRegistry().profile);
  assert.equal(health.layer_count, realRegistry().layers.length);

  // 8 个数字：缺口类数字与 gaps 同源。
  assert.deepEqual(health.quality, {
    active_trunk: 5,
    missing_rationale: 1,
    missing_sources: 1,
    proposed_trunk: 1,
    active_conventions: 1,
    published_artifacts: 1,
    open_tasks: 2,
    submitted_tasks: 1,
  });

  // quality_definitions：8 项，键与 quality 一致，值为中文口径。
  assert.deepEqual(Object.keys(health.quality_definitions).sort(), Object.keys(health.quality).sort());
  assert.deepEqual(health.quality_definitions, MEMORY_QUALITY_DEFINITIONS);
  for (const [field, text] of Object.entries(health.quality_definitions)) {
    assert.equal(typeof text, 'string', `${field} 缺口径`);
    assert.ok(text.length > 4, `${field} 口径过短：${text}`);
  }

  // ratios：分母非 0 时给数值。
  assert.equal(health.ratios.missing_rationale_ratio, 0.2);
  assert.equal(health.ratios.missing_sources_ratio, 0.2);
  assert.equal(health.ratios.proposed_trunk_ratio, Number((1 / 6).toFixed(4)));
  assert.equal(health.ratios.open_task_ratio, Number((2 / 3).toFixed(4)));
  assert.equal(health.ratios.submitted_task_ratio, Number((1 / 3).toFixed(4)));

  // gaps：字段齐全、排序稳定、与数字同源。
  assert.equal(health.gaps_total, 6);
  assert.equal(health.gaps.length, 6);
  assert.equal(health.gaps_truncated, false);
  assert.deepEqual(issuesOf(health), [
    'missing_rationale',
    'missing_sources',
    'open_task',
    'open_task',
    'proposed_trunk',
    'submitted_task',
  ]);
  for (const gap of health.gaps) {
    assert.deepEqual(Object.keys(gap).sort(), [
      'detected_at', 'href', 'id', 'issue', 'kind', 'project_id', 'title',
    ]);
    assert.ok(MEMORY_ISSUES.includes(gap.issue), `未知 issue：${gap.issue}`);
    assert.equal(gap.project_id, pid);
    assert.equal(gap.detected_at, health.generated_at);
    assert.equal(typeof gap.title, 'string');
    assert.ok(gap.title.length > 0);
    assert.ok(!Number.isNaN(Date.parse(gap.detected_at)));
  }
  assert.ok(health.gaps.some((gap) => gap.href === `/sap-cloud/project/${pid}/trunk?item=${gap.id}&quality=gap`));
  assert.ok(!Number.isNaN(Date.parse(health.generated_at)));
});

test('gaps.issue 固定 7 值全覆盖，含 14 天阈值边界', async () => {
  const project = seedProject('全缺口项目');
  const pid = project.project_id;
  const item = seedTrunk(pid);

  seedTrunk(pid, { rationale: '' }); // missing_rationale
  seedTrunk(pid, { source_refs: [] }); // missing_sources
  seedTrunk(pid, { status: 'proposed' }); // proposed_trunk

  // 超过阈值且无决定 → 缺口
  const stale = createRequirement(db, {
    project_id: pid, raw_text: '长期未决的需求', created_at: daysAgo(REQUIREMENT_NO_DECISION_DAYS + 1),
  });
  // 超过阈值但已有决定 → 不是缺口
  const decided = createRequirement(db, {
    project_id: pid, raw_text: '已有决定的需求', created_at: daysAgo(30),
  });
  createDecision(db, {
    requirement_id: decided.requirement_id, conclusion: 'rejected',
    confirmed_by: 'seed', reason: '不做什么',
  });
  // 未超过阈值 → 不是缺口
  const fresh = createRequirement(db, { project_id: pid, raw_text: '刚提交的需求' });

  seedTask(pid, item.item_id, 'open'); // open_task
  seedTask(pid, item.item_id, 'submitted'); // submitted_task
  const legacy = seedTask(pid, item.item_id, 'open'); // task_no_done_when（模拟旧数据）
  db.prepare("UPDATE tasks SET done_when = '[]' WHERE task_id = ?").run(legacy.task_id);

  const health = buildMemoryHealth(db, { project_id: pid });
  const issues = new Set(issuesOf(health));

  assert.deepEqual([...issues].sort(), [...MEMORY_ISSUES].sort());
  assert.equal(health.quality.open_tasks, 2); // open + legacy(open)
  assert.equal(health.quality.submitted_tasks, 1);

  const ids = new Set(health.gaps.map((gap) => gap.id));
  assert.ok(ids.has(stale.requirement_id));
  assert.ok(!ids.has(decided.requirement_id), '已有决定的需求不应进缺口');
  assert.ok(!ids.has(fresh.requirement_id), '未超阈值的需求不应进缺口');

  const requirementGap = health.gaps.find((gap) => gap.issue === 'requirement_no_decision');
  assert.equal(requirementGap.kind, 'requirement');
  assert.equal(
    requirementGap.href,
    `/sap-cloud/project/${pid}/requirements/${stale.requirement_id}?focus=decision`,
  );
  const taskGap = health.gaps.find((gap) => gap.issue === 'task_no_done_when');
  assert.equal(taskGap.href, `/sap-cloud/project/${pid}/tasks/${legacy.task_id}?focus=done_when`);
});

test('记忆健康：项目不存在 404 PROJECT_NOT_FOUND；缺 project_id 400', async () => {
  assert.throws(
    () => buildMemoryHealth(db, { project_id: 'prj_missing' }),
    (error) => error.code === 'PROJECT_NOT_FOUND' && error.status === 404,
  );
  assert.throws(
    () => buildMemoryHealth(db, {}),
    (error) => error.code === 'MEMORY_PROJECT_REQUIRED' && error.status === 400,
  );
});

test('registry 缺失：注入不存在路径返回 503 MEMORY_REGISTRY_MISSING', async () => {
  const missing = path.join(os.tmpdir(), `sap-memory-missing-${tag()}.json`);
  assert.throws(
    () => readMemoryRegistry(missing),
    (error) => error.code === 'MEMORY_REGISTRY_MISSING' && error.status === 503,
  );

  const project = seedProject();
  assert.throws(
    () => buildMemoryHealth(db, { project_id: project.project_id, registry_path: missing }),
    (error) => error.code === 'MEMORY_REGISTRY_MISSING' && error.status === 503,
  );
});

test('registry 路径：SAP_MEMORY_REGISTRY 可注入，相对路径按 registry 所在目录解析', async () => {
  const previous = process.env.SAP_MEMORY_REGISTRY;
  try {
    const absolute = path.join(os.tmpdir(), `sap-memory-env-${tag()}.json`);
    process.env.SAP_MEMORY_REGISTRY = absolute;
    assert.equal(memoryRegistryPath(), absolute);

    process.env.SAP_MEMORY_REGISTRY = 'memory-layers.json';
    assert.equal(memoryRegistryPath(), DEFAULT_MEMORY_REGISTRY_PATH);
  } finally {
    if (previous === undefined) delete process.env.SAP_MEMORY_REGISTRY;
    else process.env.SAP_MEMORY_REGISTRY = previous;
  }
});

test('registry 损坏：非法 JSON 返回 502 MEMORY_REGISTRY_INVALID', async () => {
  const broken = path.join(os.tmpdir(), `sap-memory-broken-${tag()}.json`);
  fs.writeFileSync(broken, '{ not json', 'utf8');
  try {
    assert.throws(
      () => readMemoryRegistry(broken),
      (error) => error.code === 'MEMORY_REGISTRY_INVALID' && error.status === 502,
    );
  } finally {
    fs.rmSync(broken, { force: true });
  }
});

test('gaps 上限：超过 50 条时截断，gaps_total 记全量，按 issue→id 升序', async () => {
  const project = seedProject('gaps 项目');
  const pid = project.project_id;
  // 每个条目同时缺理由与来源 → 2 条缺口，共 120 条，远超上限。
  const ids = [];
  for (let index = 0; index < 60; index += 1) {
    ids.push(seedTrunk(pid, { rationale: '', source_refs: [] }).item_id);
  }

  const health = buildMemoryHealth(db, { project_id: pid });
  assert.equal(health.quality.active_trunk, 60);
  assert.equal(health.quality.missing_rationale, 60);
  assert.equal(health.quality.missing_sources, 60);

  const expected = [
    ...ids.map((id) => `missing_rationale\u0000${id}`),
    ...ids.map((id) => `missing_sources\u0000${id}`),
  ].sort((left, right) => left.localeCompare(right));
  const keys = health.gaps.map((gap) => `${gap.issue}\u0000${gap.id}`);

  assert.equal(expected.length, 120);
  assert.equal(health.gaps_total, 120);
  assert.equal(health.gaps_truncated, true);
  assert.equal(keys.length, MEMORY_GAP_LIMIT);
  assert.deepEqual(keys, expected.slice(0, MEMORY_GAP_LIMIT));
  for (const gap of health.gaps) {
    assert.equal(gap.kind, 'trunk');
    assert.equal(gap.href, `/sap-cloud/project/${pid}/trunk?item=${gap.id}&quality=gap`);
  }
});

test('ratios：分母为 0 时返回 null（不显示 0%）', async () => {
  const project = seedProject('空项目');
  const health = buildMemoryHealth(db, { project_id: project.project_id });

  assert.deepEqual(health.quality, {
    active_trunk: 0,
    missing_rationale: 0,
    missing_sources: 0,
    proposed_trunk: 0,
    active_conventions: 0,
    published_artifacts: 0,
    open_tasks: 0,
    submitted_tasks: 0,
  });
  assert.deepEqual(health.ratios, {
    missing_rationale_ratio: null,
    missing_sources_ratio: null,
    proposed_trunk_ratio: null,
    open_task_ratio: null,
    submitted_task_ratio: null,
  });
  assert.deepEqual(health.gaps, []);
  assert.equal(health.gaps_total, 0);
  assert.equal(health.gaps_truncated, false);
});

test('HTTP：/memory/layers 与 /memory/health 返回 200，错误码走统一信封', async () => {
  const project = seedProject();
  const pid = project.project_id;
  seedTrunk(pid);
  const item = seedTrunk(pid, { rationale: '' });
  seedTask(pid, item.item_id, 'open');

  const server = createServer(db, { routes: MEMORY_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const layers = await fetch(`${base}/memory/layers`);
    assert.equal(layers.status, 200);
    const layersBody = await layers.json();
    assert.deepEqual(layersBody, realRegistry());
    assert.equal(layersBody.layers.length, realRegistry().layers.length);

    const health = await fetch(`${base}/memory/health?project_id=${pid}`);
    assert.equal(health.status, 200);
    const body = await health.json();
    assert.equal(body.project_id, pid);
    assert.equal(body.profile, realRegistry().profile);
    assert.equal(body.quality.active_trunk, 2);
    assert.equal(body.quality.missing_rationale, 1);
    assert.equal(body.quality.open_tasks, 1);
    assert.equal(body.gaps_total, 2);
    assert.equal(body.gaps_truncated, false);
    assert.equal(body.gaps.length, 2);
    assert.equal(body.gaps[0].issue, 'missing_rationale');
    assert.equal(body.gaps[1].issue, 'open_task');
    assert.ok(body.quality_definitions.missing_rationale);
    assert.equal(typeof body.ratios.missing_rationale_ratio, 'number');
    assert.equal(typeof body.generated_at, 'string');

    const notFound = await fetch(`${base}/memory/health?project_id=prj_missing`);
    assert.equal(notFound.status, 404);
    const notFoundBody = await notFound.json();
    assert.equal(notFoundBody.ok, false);
    assert.equal(notFoundBody.code, 'PROJECT_NOT_FOUND');

    const noParam = await fetch(`${base}/memory/health`);
    assert.equal(noParam.status, 400);
    assert.equal((await noParam.json()).code, 'MEMORY_PROJECT_REQUIRED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('HTTP：registry 缺失时 /memory/layers 与 /memory/health 返回 503', async () => {
  const project = seedProject();
  const missing = path.join(os.tmpdir(), `sap-memory-http-missing-${tag()}.json`);
  const previous = process.env.SAP_MEMORY_REGISTRY;
  process.env.SAP_MEMORY_REGISTRY = missing;

  const server = createServer(db, { routes: MEMORY_ROUTES });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/sap-cloud/api`;
  try {
    const layers = await fetch(`${base}/memory/layers`);
    assert.equal(layers.status, 503);
    assert.equal((await layers.json()).code, 'MEMORY_REGISTRY_MISSING');

    const health = await fetch(`${base}/memory/health?project_id=${project.project_id}`);
    assert.equal(health.status, 503);
    assert.equal((await health.json()).code, 'MEMORY_REGISTRY_MISSING');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previous === undefined) delete process.env.SAP_MEMORY_REGISTRY;
    else process.env.SAP_MEMORY_REGISTRY = previous;
  }
});
