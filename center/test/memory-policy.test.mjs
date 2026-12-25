// 分层记忆 registry：默认 9 层、5 层/扩展层兼容、校验与生成块同步。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  applyPolicy,
  checkPolicy,
  loadPolicy,
  renderPolicy,
  validatePolicy,
} from '../../scripts/memory-policy.mjs';

const policy = loadPolicy();

function withoutLayers(source, ids) {
  const next = structuredClone(source);
  next.layers = next.layers.filter((layer) => !ids.includes(layer.id));
  next.read_profiles = next.read_profiles
    .map((profile) => ({
      ...profile,
      layers: profile.layers.filter((id) => next.layers.some((layer) => layer.id === id)),
      optional_layers: (profile.optional_layers ?? []).filter((id) => next.layers.some((layer) => layer.id === id)),
    }))
    .filter((profile) => profile.layers.length > 0);
  if (Array.isArray(next.stage_profiles)) {
    next.stage_profiles = next.stage_profiles
      .map((stage) => ({
        ...stage,
        read: stage.read.filter((id) => next.layers.some((layer) => layer.id === id)),
        write: (stage.write ?? []).filter((id) => next.layers.some((layer) => layer.id === id)),
      }))
      .filter((stage) => stage.read.length > 0);
  }
  return next;
}

test('分层 registry：默认 9 层通过校验并渲染', async () => {
  assert.equal(policy.layers.length, 9);
  assert.deepEqual(validatePolicy(policy), []);
  const markdown = renderPolicy(policy);
  assert.match(markdown, /共 \*\*9\*\* 层/);
  assert.match(markdown, /L0 指令入口/);
  assert.match(markdown, /领域知识/);
  assert.match(markdown, /证据层/);
  assert.match(markdown, /读取场景/);
  assert.match(markdown, /生命周期阶段/);
});

test('分层 registry：5 层和扩展层都能校验与渲染', async () => {
  const five = withoutLayers(policy, ['coordination', 'domain', 'experience', 'shared']);
  assert.equal(five.layers.length, 5);
  assert.deepEqual(validatePolicy(five), []);
  assert.match(renderPolicy(five), /共 \*\*5\*\* 层/);

  const extended = structuredClone(policy);
  extended.layers.push(
    {
      id: 'audit',
      label: 'L9 审计层',
      order: 9,
      kind: 'audit',
      storage: 'center-api',
      authority: 'evidence',
      persistence: 'long-term',
      mutable: false,
      required: false,
      aliases: ['L9'],
      description: '事件、审计与异常轨迹',
      write: { when: '关键状态变化时', mechanism: 'Center 事件/受控命令', owner: 'system' },
      read: { when: '事故复盘、合规检查时', scope: ['current_project', 'time_window'], limit: 20, default_filters: ['time_window'] },
      retention: '长期保留',
      failure_mode: 'degrade',
      cross_project: false,
      notes: '只读证据，不驱动状态',
    },
    {
      id: 'skill',
      label: 'L10 技能层',
      order: 10,
      kind: 'skill',
      storage: 'git',
      authority: 'reference',
      persistence: 'versioned',
      mutable: true,
      required: false,
      aliases: ['L10'],
      description: '可复用流程、脚本与技能',
      write: { when: '流程稳定且可复用时', mechanism: 'Git PR，负责人确认', owner: 'human' },
      read: { when: '遇到同类任务时', scope: ['allowlist', 'current_task'], limit: 5, default_filters: ['current_task'] },
      retention: '版本化；不自动执行',
      failure_mode: 'skip',
      cross_project: true,
      notes: '只读参考，执行前需确认',
    },
  );
  extended.read_profiles[0].layers.push('audit', 'skill');
  assert.equal(extended.layers.length, 11);
  assert.deepEqual(validatePolicy(extended), []);
  assert.match(renderPolicy(extended), /共 \*\*11\*\* 层/);
});

test('分层 registry：重复 id、未知层引用和重复 order 被拒绝', async () => {
  const duplicateId = structuredClone(policy);
  duplicateId.layers[1].id = duplicateId.layers[0].id;
  assert.ok(validatePolicy(duplicateId).some((error) => /id 重复/.test(error)));

  const unknownLayer = structuredClone(policy);
  unknownLayer.read_profiles[0].layers.push('missing');
  assert.ok(validatePolicy(unknownLayer).some((error) => /未知层/.test(error)));

  const duplicateOrder = structuredClone(policy);
  duplicateOrder.layers[1].order = duplicateOrder.layers[0].order;
  assert.ok(validatePolicy(duplicateOrder).some((error) => /order 重复/.test(error)));
});

test('分层 registry：applyPolicy 替换标记块且幂等', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-memory-policy-'));
  try {
    const file = path.join(dir, 'AGENTS.md');
    fs.writeFileSync(file, `# test\n<!-- memory-layers:start -->\nold\n<!-- memory-layers:end -->\n`, 'utf8');
    applyPolicy(file, policy);
    const once = fs.readFileSync(file, 'utf8');
    assert.match(once, /共 \*\*9\*\* 层/);
    applyPolicy(file, policy);
    assert.equal(fs.readFileSync(file, 'utf8'), once);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('分层 registry：AGENTS、模板和治理文档的生成块是最新的', async () => {
  assert.deepEqual(checkPolicy(policy), []);
});
