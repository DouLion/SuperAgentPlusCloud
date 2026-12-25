// Workspace manifest（P0 §3.5 / P0-spec §4.5）：sap.project.json 的渲染、写入与不覆盖。
// 运行：node --test center/test/project-manifest.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PROJECT_MANIFEST_FILE,
  PROJECT_MANIFEST_VERSION,
  DEFAULT_MEMORY_PROFILE,
  DEFAULT_MEMORY_REGISTRY,
  renderProjectManifest,
  writeProjectManifest,
  writeProjectAgentsMd,
  parseArgs,
  normalizeRepoEntry,
  parseRepoValue,
} from '../../scripts/init-project-agents.mjs';

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('manifest：渲染固定字段，缺 --id 时 project_id 为 null', async () => {
  const manifest = renderProjectManifest({ name: '订单中心' });
  assert.equal(manifest.version, PROJECT_MANIFEST_VERSION);
  assert.equal(manifest.project_id, null);
  assert.equal(manifest.name, '订单中心');
  assert.deepEqual(manifest.repos, []);
  assert.deepEqual(manifest.agents, []);
  assert.deepEqual(manifest.memory, {
    registry: DEFAULT_MEMORY_REGISTRY,
    profile: DEFAULT_MEMORY_PROFILE,
  });
});

test('manifest：repos 元素为 { name, url, provider, local_path }', async () => {
  // 纯路径 → local_path，name 取目录名。
  assert.deepEqual(parseRepoValue('../order'), {
    name: 'order',
    url: null,
    provider: null,
    local_path: '../order',
  });
  // key=value 形态。
  assert.deepEqual(
    parseRepoValue('name=订单,url=git@host:order.git,provider=git,local_path=../order'),
    { name: '订单', url: 'git@host:order.git', provider: 'git', local_path: '../order' },
  );
  // JSON 形态。
  assert.deepEqual(
    parseRepoValue('{"name":"订单","url":"https://host/order.git","provider":"git"}'),
    { name: '订单', url: 'https://host/order.git', provider: 'git', local_path: null },
  );
  // url 与 local_path 至少一个。
  assert.throws(() => normalizeRepoEntry({ name: '空' }), /url 或 local_path/);
  // url 不得含敏感片段。
  assert.throws(
    () => normalizeRepoEntry({ url: 'https://host/x?token=abc' }),
    /token\/password\/secret/,
  );
});

test('manifest：agents 元素为 { agent_id, name, type, on_behalf_of }', async () => {
  const manifest = renderProjectManifest({
    name: '订单中心',
    agents: ['agent_id=act_agent,name=coder,type=agent,on_behalf_of=act_human'],
  });
  assert.deepEqual(manifest.agents, [
    { agent_id: 'act_agent', name: 'coder', type: 'agent', on_behalf_of: 'act_human' },
  ]);
});

test('manifest：只写固定字段，不写任何密钥或令牌', async () => {
  const manifest = renderProjectManifest({
    name: '密钥项目',
    projectId: 'prj_demo',
    repos: ['../demo'],
    // 调用方即使多传敏感字段，也不应进入 manifest。
    token: 'sk-secret-value',
    secret: 'top-secret',
    password: 'hunter2',
  });
  assert.deepEqual(Object.keys(manifest).sort(), [
    'agents',
    'memory',
    'name',
    'project_id',
    'repos',
    'version',
  ]);
  const text = JSON.stringify(manifest);
  assert.doesNotMatch(text, /sk-secret-value|top-secret|hunter2/);
  assert.doesNotMatch(text, /"token"|"secret"|"password"|api[_-]?key/i);
});

test('manifest：写入文件，已存在时不覆盖，--force 才覆盖', async () => {
  const dir = tempDir('sap-project-manifest-');
  try {
    const first = writeProjectManifest({ dir, name: '新项目', projectId: 'prj_new' });
    assert.equal(first.file, path.join(dir, PROJECT_MANIFEST_FILE));
    assert.equal(first.skipped, false);
    assert.equal(fs.readFileSync(first.file, 'utf8'), first.content);

    const parsed = JSON.parse(fs.readFileSync(first.file, 'utf8'));
    assert.equal(parsed.project_id, 'prj_new');
    assert.equal(parsed.version, PROJECT_MANIFEST_VERSION);

    // 手工修改后再次写入：保留原文件。
    fs.writeFileSync(first.file, '{"project_id":"手工维护"}\n', 'utf8');
    const second = writeProjectManifest({ dir, name: '另一个名字', projectId: 'prj_other' });
    assert.equal(second.skipped, true);
    assert.equal(fs.readFileSync(first.file, 'utf8'), '{"project_id":"手工维护"}\n');

    // --force 显式覆盖。
    const forced = writeProjectManifest({ dir, name: '另一个名字', projectId: 'prj_other', force: true });
    assert.equal(forced.skipped, false);
    assert.equal(JSON.parse(fs.readFileSync(forced.file, 'utf8')).project_id, 'prj_other');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('manifest：writeProjectAgentsMd 同时写 AGENTS.md 与 sap.project.json', async () => {
  const dir = tempDir('sap-project-manifest-');
  try {
    const result = writeProjectAgentsMd({
      dir,
      name: '新项目',
      projectId: 'prj_new',
      repos: ['../a', '../b'],
    });
    assert.equal(result.file, path.join(dir, 'AGENTS.md'));
    assert.equal(result.manifestFile, path.join(dir, PROJECT_MANIFEST_FILE));
    assert.equal(result.manifestSkipped, false);
    assert.ok(fs.existsSync(result.file));
    assert.ok(fs.existsSync(result.manifestFile));

    const manifest = JSON.parse(fs.readFileSync(result.manifestFile, 'utf8'));
    assert.equal(manifest.project_id, 'prj_new');
    assert.deepEqual(
      manifest.repos.map((repo) => repo.local_path),
      ['../a', '../b'],
    );

    // AGENTS.md 已存在时仍报错，且不覆盖 manifest。
    assert.throws(
      () => writeProjectAgentsMd({ dir, name: '另一个名字' }),
      (error) => error.code === 'AGENTS_MD_EXISTS',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('manifest：parseArgs 支持 --id、可重复 --repo/--agent 与 --force', async () => {
  const options = parseArgs([
    '--dir', '/tmp/x',
    '--name', '项目',
    '--id', 'prj_abc',
    '--repo', '../one',
    '--repo=../two',
    '--agent', 'agent_id=act_a,name=coder,type=agent',
    '--purpose', '目的',
    '--force',
  ]);
  assert.equal(options.projectId, 'prj_abc');
  assert.equal(options.name, '项目');
  assert.deepEqual(options.repos, ['../one', '../two']);
  assert.deepEqual(options.agents, ['agent_id=act_a,name=coder,type=agent']);
  assert.equal(options.purpose, '目的');
  assert.equal(options.force, true);

  const empty = parseArgs(['--name', '项目']);
  assert.deepEqual(empty.repos, []);
  assert.deepEqual(empty.agents, []);
  assert.equal(empty.projectId, undefined);
  assert.equal(empty.force, undefined);

  assert.throws(() => parseArgs(['--repo']), /--repo 缺少值/);
  assert.throws(() => parseArgs(['--bogus', 'x']), /未知参数/);
});
