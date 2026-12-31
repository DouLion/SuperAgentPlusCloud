// 文档库、数据资产、部署环境、功能清单、任务进度的测试。
//
// 覆盖重点：
//   · scope 四档（platform / team / industry / project）与 project_id 的搭配规则
//   · 平台侧资产的归属落点（系统项目 prj_platform）
//   · 凭据加密存储 + 脱敏读出（拿不到真密码）
//   · 文档版本发布（旧版 superseded，历史保留）
//   · 任务进度与流程态正交
import test from 'node:test';
import assert from 'node:assert/strict';

import { createTestStore } from '../../test/center/helpers/test-db.mjs';
import { createProject, listProjects } from '../../center/src/db/projects.mjs';
import {
  createDocument,
  deleteDocument,
  getDocument,
  listDocuments,
  publishDocumentVersion,
} from '../../center/src/db/documents.mjs';
import {
  createDataAsset,
  deleteDataAsset,
  getDataAsset,
  listDataAssets,
  updateDataAsset,
} from '../../center/src/db/data-assets.mjs';
import {
  createEnvironment,
  deleteEnvironment,
  getEnvironment,
  getEnvironmentSecrets,
  listEnvironments,
  updateEnvironment,
} from '../../center/src/db/environments.mjs';
import {
  createFeature,
  deleteFeature,
  getFeature,
  listFeatures,
  updateFeature,
} from '../../center/src/db/features.mjs';
import {
  createTask,
  getTask,
  taskProgressOverview,
  updateTaskProgress,
} from '../../center/src/db/tasks.mjs';
import { listEvents } from '../../center/src/db/events.mjs';
import { maskSecret, openSecret, sealSecret } from '../../center/src/db/secrets.mjs';

const PLATFORM_PROJECT_ID = 'prj_platform';

/** 建一个项目，返回 project_id。 */
function seedProject(db, name = '资产测试项目') {
  return createProject(db, { name });
}

test('文档：平台侧可以不挂项目，项目侧必须挂', async () => {
  const ctx = await createTestStore('docs-scope');
  try {
    const db = ctx.db;
    const project = seedProject(db);

    // 平台侧（国家规范）：不传 project_id 也能建，自动挂系统项目
    const platformDoc = createDocument(db, {
      scope: 'platform',
      category: 'guidance',
      title: 'SL323-2011 雨水情库规范',
      source_url: 'https://example.com/sl323',
    });
    assert.equal(platformDoc.scope, 'platform');
    assert.equal(platformDoc.project_id, PLATFORM_PROJECT_ID);
    assert.equal(platformDoc.status, 'draft');

    // 项目侧必须有 project_id
    assert.throws(
      () => createDocument(db, { scope: 'project', category: 'implementation', title: '实施方案' }),
      /必须指定 project_id/,
    );

    const projectDoc = createDocument(db, {
      scope: 'project',
      project_id: project.project_id,
      category: 'implementation',
      title: '本项目实施方案',
      file_path: 'project/impl/v1.pdf',
    });
    assert.equal(projectDoc.project_id, project.project_id);

    // 按 scope 过滤
    assert.equal(listDocuments(db, { scope: 'platform' }).length, 1);
    assert.equal(listDocuments(db, { scope: 'project' }).length, 1);

    // project_id 只是归属，可见性由 scope 决定：项目自己的 + 平台级共享一起返回（dmem_ec91c2f9）。
    const inProject = listDocuments(db, { project_id: project.project_id });
    assert.equal(inProject.length, 2);
    assert.ok(inProject.some((one) => one.document_id === projectDoc.document_id));
    assert.ok(inProject.some((one) => one.document_id === platformDoc.document_id), '平台级文档必须跨项目可见');

    // 换一个项目：同样看得到平台级文档，看不到别的项目文档。
    const other = seedProject(db, '另一个项目');
    const fromOther = listDocuments(db, { project_id: other.project_id });
    assert.equal(fromOther.length, 1);
    assert.equal(fromOther[0].document_id, platformDoc.document_id);
  } finally {
    await ctx.cleanup();
  }
});

test('文档：分类与路径校验', async () => {
  const ctx = await createTestStore('docs-validate');
  try {
    const db = ctx.db;
    const project = seedProject(db);

    assert.throws(
      () => createDocument(db, {
        scope: 'project', project_id: project.project_id, category: 'not-a-category', title: 'x', source_url: 'u',
      }),
      /非法的文档分类/,
    );

    assert.throws(
      () => createDocument(db, {
        scope: 'project', project_id: project.project_id, category: 'implementation',
        title: 'x', file_path: '/etc/passwd',
      }),
      /必须是相对路径/,
    );

    assert.throws(
      () => createDocument(db, {
        scope: 'project', project_id: project.project_id, category: 'implementation',
        title: 'x', file_path: 'a/../../b.pdf',
      }),
      /不能包含/,
    );

    assert.throws(
      () => createDocument(db, {
        scope: 'project', project_id: project.project_id, category: 'implementation', title: 'x',
      }),
      /必须有文件路径或来源链接/,
    );
  } finally {
    await ctx.cleanup();
  }
});

test('文档：发布新版本，旧版 superseded 且历史保留', async () => {
  const ctx = await createTestStore('docs-version');
  try {
    const db = ctx.db;
    const project = seedProject(db);
    const v1 = createDocument(db, {
      scope: 'project', project_id: project.project_id, category: 'implementation',
      title: '实施方案', file_path: 'project/impl/v1.pdf',
    });

    const v2 = publishDocumentVersion(db, v1.document_id, {
      file_path: 'project/impl/v2.pdf',
      title: '实施方案（修订）',
    });

    assert.equal(v2.version, 2);
    assert.equal(v2.status, 'published');
    assert.equal(v2.supersedes, v1.document_id);

    const old = getDocument(db, v1.document_id);
    assert.equal(old.status, 'superseded');

    const draft = createDocument(db, {
      scope: 'project', project_id: project.project_id, category: 'diagram',
      title: '草稿', source_url: 'https://example.com',
    });
    assert.equal(deleteDocument(db, draft.document_id), true);
    assert.throws(() => deleteDocument(db, v2.document_id), /只有草稿可以删除/);
  } finally {
    await ctx.cleanup();
  }
});

test('文档：搜索与标签过滤', async () => {
  const ctx = await createTestStore('docs-search');
  try {
    const db = ctx.db;
    const project = seedProject(db);
    createDocument(db, {
      scope: 'platform', category: 'guidance', title: '水文监测规范',
      summary: '关于雨水情监测的规定', source_url: 'u1', tags: ['水文', '规范'],
    });
    createDocument(db, {
      scope: 'project', project_id: project.project_id, category: 'prototype',
      title: '原型手稿', source_url: 'u2', tags: ['原型'],
    });

    assert.equal(listDocuments(db, { q: '水文' }).length, 1);
    assert.equal(listDocuments(db, { q: '规范' }).length, 1);
    assert.equal(listDocuments(db, { tag: '原型' }).length, 1);
    assert.equal(listDocuments(db, { tag: '水文' }).length, 1);
    assert.equal(listDocuments(db, { category: 'prototype' }).length, 1);
  } finally {
    await ctx.cleanup();
  }
});

test('数据资产：大数据只记位置，四种位置类型都支持', async () => {
  const ctx = await createTestStore('data-assets');
  try {
    const db = ctx.db;
    const project = seedProject(db);

    const dem = createDataAsset(db, {
      scope: 'project', project_id: project.project_id, name: '项目区 DEM 30m',
      kind: 'dem', location: 'D:/TzxProject/Dats/DEM/project-30m.tif',
      location_kind: 'path', size_hint: '120 GB', format: 'GeoTIFF', crs: 'CGCS2000 / 108 度带',
      owner: '测绘组', contact: '张三 138xxxx',
    });
    assert.equal(dem.kind, 'dem');
    assert.equal(dem.crs, 'CGCS2000 / 108 度带');

    const rs = createDataAsset(db, {
      scope: 'platform', name: '高分辨率遥感影像',
      kind: 'remote_sensing', location: '联系省测绘院申请',
      location_kind: 'request', owner: '省测绘院',
    });
    assert.equal(rs.location_kind, 'request');
    assert.equal(rs.project_id, PLATFORM_PROJECT_ID);

    assert.equal(listDataAssets(db, { kind: 'dem' }).length, 1);
    // project_id 只是归属：项目自己的 + 平台级共享数据一起返回（dmem_ec91c2f9）。
    const visibleAssets = listDataAssets(db, { project_id: project.project_id });
    assert.equal(visibleAssets.length, 2);
    assert.ok(visibleAssets.some((one) => one.asset_id === rs.asset_id), '平台级数据资产必须跨项目可见');
    assert.equal(listDataAssets(db, { scope: 'platform' }).length, 1);

    assert.throws(
      () => createDataAsset(db, { scope: 'platform', name: 'x', kind: 'dem', location: '' }),
      /必须登记数据位置/,
    );

    assert.throws(
      () => createDataAsset(db, { scope: 'project', name: 'x', kind: 'dem', location: 'p' }),
      /必须指定 project_id/,
    );

    const updated = updateDataAsset(db, dem.asset_id, { size_hint: '150 GB' });
    assert.equal(updated.size_hint, '150 GB');
    assert.equal(getDataAsset(db, dem.asset_id).size_hint, '150 GB');
    assert.equal(deleteDataAsset(db, rs.asset_id), true);
  } finally {
    await ctx.cleanup();
  }
});

test('部署环境：凭据加密存储，读出来是脱敏的', async () => {
  const ctx = await createTestStore('environments');
  try {
    const db = ctx.db;
    const project = seedProject(db);

    const env = createEnvironment(db, {
      scope: 'project', project_id: project.project_id,
      name: '生产环境', url: 'http://10.0.0.8:8080',
      host: '10.0.0.8', port: 8080,
      auth_mode: 'password', username: 'admin', password: 'SuperSecret123',
      remote_tool: 'sunflower', remote_id: '123456789', remote_password: 'sunflower-pwd',
      deployed_version: 'v1.2.3',
    });

    assert.equal(env.auth_mode, 'password');
    assert.equal(env.has_credential, true);
    assert.equal(env.credential_hint.includes('SuperSecret123'), false);
    assert.equal(env.credential_hint.includes('ad'), true, '提示里保留用户名');
    assert.equal(env.remote_hint.includes('sunflower-pwd'), false);
    assert.equal(env.is_current, true);

    const raw = getEnvironment(db, env.env_id);
    assert.equal(raw.credential_enc.startsWith('v1:'), true);
    assert.equal(raw.credential_enc.includes('SuperSecret123'), false);

    const secrets = getEnvironmentSecrets(db, env.env_id);
    assert.equal(secrets.credential.username, 'admin');
    assert.equal(secrets.credential.password, 'SuperSecret123');
    assert.equal(secrets.remote_config.id, '123456789');

    const second = createEnvironment(db, {
      scope: 'project', project_id: project.project_id, name: '测试环境', url: 'http://10.0.0.9:8080',
    });
    assert.equal(second.is_current, true);
    const first = getEnvironment(db, env.env_id);
    assert.equal(Boolean(first.is_current), false);

    const listed = listEnvironments(db, { project_id: project.project_id });
    assert.equal(listed.length, 2);
    assert.equal(listed.some((one) => JSON.stringify(one).includes('SuperSecret123')), false);

    const patched = updateEnvironment(db, second.env_id, { note: '改了备注' });
    assert.equal(patched.has_credential, false);

    assert.equal(deleteEnvironment(db, env.env_id), true);
  } finally {
    await ctx.cleanup();
  }
});

test('系统项目：承载平台资产，默认不在项目列表里', async () => {
  const ctx = await createTestStore('platform-project');
  try {
    const db = ctx.db;
    createDocument(db, {
      scope: 'platform', category: 'guidance', title: '国家规范', source_url: 'u',
    });
    // 默认列表里看不到系统项目
    const normal = listProjects(db, {});
    assert.equal(normal.some((p) => p.project_id === PLATFORM_PROJECT_ID), false);
    // 显式包含时能看到
    const all = listProjects(db, { include_system: true });
    assert.equal(all.some((p) => p.project_id === PLATFORM_PROJECT_ID), true);
    // 系统项目的 project_kind 是 system
    const platform = all.find((p) => p.project_id === PLATFORM_PROJECT_ID);
    assert.equal(platform.project_kind, 'system');
  } finally {
    await ctx.cleanup();
  }
});

test('功能清单：关联需求与操作手册', async () => {
  const ctx = await createTestStore('features');
  try {
    const db = ctx.db;
    const project = seedProject(db);
    const manual = createDocument(db, {
      scope: 'project', project_id: project.project_id, category: 'manual',
      title: '成果查询操作手册', source_url: 'u',
    });

    const feature = createFeature(db, {
      project_id: project.project_id,
      name: '成果查询',
      description: '按条件查询模型成果',
      frontend_route: '/sap-cloud/project/results',
      operation_steps: ['打开成果页', '选择时间范围', '点击查询'],
      manual_document_id: manual.document_id,
    });
    assert.equal(feature.status, 'planned');
    assert.deepEqual(feature.operation_steps, ['打开成果页', '选择时间范围', '点击查询']);
    assert.equal(feature.manual_document_id, manual.document_id);

    assert.throws(
      () => createFeature(db, {
        project_id: project.project_id, name: 'x', manual_document_id: 'doc_missing',
      }),
      /操作手册不存在/,
    );

    assert.equal(listFeatures(db, { project_id: project.project_id }).length, 1);
    const updated = updateFeature(db, feature.feature_id, { status: 'online' });
    assert.equal(updated.status, 'online');
    assert.equal(getFeature(db, feature.feature_id).status, 'online');

    assert.equal(deleteFeature(db, feature.feature_id), true);
  } finally {
    await ctx.cleanup();
  }
});

test('任务进度：与流程态正交，卡住的任务能被识别', async () => {
  const ctx = await createTestStore('task-progress');
  try {
    const db = ctx.db;
    const project = seedProject(db);

    const task = createTask(db, {
      project_id: project.project_id,
      purpose: '做数据接入',
      done_when: ['接口能返回数据'],
    });
    assert.equal(task.progress, 0);

    const updated = updateTaskProgress(db, task.task_id, {
      progress: 60, note: '接口联调中', actor: 'act_tester',
    });
    assert.equal(updated.progress, 60);
    assert.equal(updated.progress_note, '接口联调中');
    assert.equal(getTask(db, task.task_id).progress, 60);

    assert.equal(updateTaskProgress(db, task.task_id, { progress: 150 }).progress, 100);
    assert.equal(updateTaskProgress(db, task.task_id, { progress: -20 }).progress, 0);

    assert.throws(
      () => updateTaskProgress(db, task.task_id, { progress: 'abc' }),
      /必须是 0-100/,
    );

    const events = listEvents(db, { project_id: project.project_id, object_type: 'task' });
    assert.equal(events.some((event) => event.event_type === 'task.progress_updated'), true);

    const claimed = createTask(db, {
      project_id: project.project_id, purpose: '另一个任务', done_when: ['x'],
    });
    db.prepare("UPDATE tasks SET status = 'claimed' WHERE task_id = ?").run(claimed.task_id);
    const overview = taskProgressOverview(db, { project_id: project.project_id });
    assert.equal(overview.total, 2);
    assert.equal(overview.stalled_total, 1);
    assert.equal(overview.stalled[0].task_id, claimed.task_id);
    assert.equal(typeof overview.average_progress, 'number');
  } finally {
    await ctx.cleanup();
  }
});

test('凭据加密：seal / open / mask 往返一致', () => {
  const payload = { username: 'admin', password: 'p@ssw0rd' };
  const sealed = sealSecret(payload);
  assert.equal(sealed.startsWith('v1:'), true);
  assert.equal(sealed.includes('p@ssw0rd'), false);

  const opened = openSecret(sealed, null, { json: true });
  assert.deepEqual(opened, payload);

  assert.deepEqual(openSecret('{"username":"legacy"}', null, { json: true }), { username: 'legacy' });
  assert.equal(openSecret('plain-text'), 'plain-text');

  assert.equal(openSecret(`${sealed.slice(0, -4)}AAAA`, null, { json: true }), null);

  assert.equal(maskSecret('SuperSecret123').includes('SuperSecret123'), false);
  assert.equal(maskSecret(''), '');
  assert.equal(maskSecret('abc'), '***');
});