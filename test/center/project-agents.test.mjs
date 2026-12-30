// 新项目 AGENTS.md：渲染项目信息、创建基线、拒绝覆盖已有文件。

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  renderProjectAgentsMd,
  writeProjectAgentsMd,
} from '../../tools/init-project-agents.mjs';

test('新项目 AGENTS：渲染定位信息与公共记忆维护原则', async () => {
  const content = renderProjectAgentsMd({
    name: '订单中心',
    projectId: 'prj_demo',
    purpose: '统一订单能力',
    scope: '不下单，只提供查询与导入',
  });
  assert.match(content, /AGENTS\.md｜订单中心/);
  assert.match(content, /prj_demo/);
  assert.match(content, /统一订单能力/);
  assert.match(content, /不下单，只提供查询与导入/);
  assert.match(content, /ec decision supersede <old_id> <new_id>/);
  assert.match(content, /ec_decision_list.*审计列表/);
  assert.match(content, /第一原则/);
  assert.match(content, /公共记忆分层/);
  assert.match(content, /读取边界/);
  assert.match(content, /跨项目共享/);
  assert.match(content, /MCP/);
  assert.doesNotMatch(content, /\{\{[A-Z_]+\}\}/);
});

test('新项目 AGENTS：根入口与模板指向同一套记忆规则', async () => {
  const root = fs.readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8');
  const template = fs.readFileSync(new URL('../../docs/templates/project-AGENTS.md', import.meta.url), 'utf8');

  // 根 AGENTS.md 只留入口级内容（负责人要求精简），完整规则在治理文档里。
  // 所以这里校验「根入口指向治理文档」，而不是逐段比对原文。
  assert.match(root, /记忆分层/);
  assert.match(root, /sap_memory_layers/);
  assert.match(root, /公共记忆只通过 SAP-MCP 维护/);

  // 模板面向新项目，需要自带完整规则（它不会引用本仓库的 MCP）
  for (const pattern of [
    /第一原则：AI 辅助、人兜底担责，公共记忆只通过 MCP 维护/,
    /跨项目共享记忆/,
    /小改动不读全量记忆/,
    /Token 纪律：必要查询，摘要回传，增量复查/,
    /临时产物：源头限制，谁产谁清/,
  ]) {
    assert.match(template, pattern);
  }
});

test('新项目 AGENTS：只创建缺失文件，已有内容原样保留', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-project-agents-'));
  try {
    const first = writeProjectAgentsMd({ dir, name: '新项目', projectId: 'prj_new' });
    assert.equal(first.file, path.join(dir, 'AGENTS.md'));
    assert.equal(fs.readFileSync(first.file, 'utf8'), first.content);

    fs.writeFileSync(first.file, '# 手工维护内容\n', 'utf8');
    assert.throws(
      () => writeProjectAgentsMd({ dir, name: '另一个名字' }),
      (error) => error.code === 'AGENTS_MD_EXISTS',
    );
    assert.equal(fs.readFileSync(first.file, 'utf8'), '# 手工维护内容\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('新项目 AGENTS：模板含未知变量时失败，不生成半成品', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-project-agents-'));
  try {
    const template = path.join(dir, 'template.md');
    fs.writeFileSync(template, '# {{PROJECT_NAME}}\n{{UNKNOWN_VALUE}}\n', 'utf8');
    assert.throws(() => renderProjectAgentsMd({ name: '校验项目' }, template), /UNKNOWN_VALUE/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
