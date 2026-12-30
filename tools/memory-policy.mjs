#!/usr/bin/env node
// 公共记忆分层 registry：校验、渲染、同步 AGENTS.md/模板/文档中的生成块。
// 层数不固定；新增、删除或重排层只改 center/src/db/memory-layers.json。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// registry 与 Center 的 memory.mjs 同目录：它是代码资产（层 id 与代码绑定），
// 不是文档。docs/ 里只保留由它生成的表格。
export const DEFAULT_POLICY_PATH = path.join(ROOT, 'center/src/db/memory-layers.json');
export const TARGETS = [
  // 注：根 AGENTS.md 不在生成目标里。
  // 按负责人要求，AGENTS.md 只保留索引（指向 sap_memory_layers），不内联具体分层表；
  // 完整的分层表在下面两个文档里，由本工具维护。
  path.join(ROOT, 'docs/templates/project-AGENTS.md'),
  path.join(ROOT, 'docs/记忆分层与公共记忆治理.md'),
];

const START = '<!-- memory-layers:start -->';
const END = '<!-- memory-layers:end -->';

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function cell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function loadPolicy(policyPath = DEFAULT_POLICY_PATH) {
  return JSON.parse(fs.readFileSync(policyPath, 'utf8'));
}

/** 返回错误字符串数组；空数组表示通过。 */
export function validatePolicy(policy) {
  const errors = [];
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
    return ['policy 必须是对象'];
  }
  if (policy.version !== 1) errors.push('version 必须是 1');
  if (!nonEmpty(policy.profile)) errors.push('profile 不能为空');
  if (!Array.isArray(policy.layers) || policy.layers.length === 0) {
    errors.push('layers 至少 1 层');
  }

  const ids = new Set();
  const orders = new Set();
  const aliases = new Set();
  for (const [index, layer] of (policy.layers ?? []).entries()) {
    const prefix = `layers[${index}]`;
    if (!layer || typeof layer !== 'object') {
      errors.push(`${prefix} 必须是对象`);
      continue;
    }
    for (const key of ['id', 'label', 'kind', 'storage', 'authority', 'persistence', 'description', 'retention', 'failure_mode']) {
      if (!nonEmpty(layer[key])) errors.push(`${prefix}.${key} 不能为空`);
    }
    if (!Number.isInteger(layer.order) || layer.order < 0) {
      errors.push(`${prefix}.order 必须是非负整数`);
    }
    if (ids.has(layer.id)) errors.push(`${prefix}.id 重复：${layer.id}`);
    else ids.add(layer.id);
    if (orders.has(layer.order)) errors.push(`${prefix}.order 重复：${layer.order}`);
    else orders.add(layer.order);
    for (const alias of layer.aliases ?? []) {
      if (aliases.has(alias)) errors.push(`${prefix}.aliases 重复：${alias}`);
      else aliases.add(alias);
    }
    if (typeof layer.mutable !== 'boolean') errors.push(`${prefix}.mutable 必须是布尔值`);
    if (typeof layer.required !== 'boolean') errors.push(`${prefix}.required 必须是布尔值`);
    if (typeof layer.cross_project !== 'boolean') errors.push(`${prefix}.cross_project 必须是布尔值`);

    if (!layer.write || typeof layer.write !== 'object') {
      errors.push(`${prefix}.write 必须是对象`);
    } else {
      for (const key of ['when', 'mechanism', 'owner']) {
        if (!nonEmpty(layer.write[key])) errors.push(`${prefix}.write.${key} 不能为空`);
      }
    }

    if (!layer.read || typeof layer.read !== 'object') {
      errors.push(`${prefix}.read 必须是对象`);
    } else {
      if (!nonEmpty(layer.read.when)) errors.push(`${prefix}.read.when 不能为空`);
      if (!Array.isArray(layer.read.scope) || layer.read.scope.length === 0) {
        errors.push(`${prefix}.read.scope 至少 1 项`);
      }
      if (!(layer.read.limit === null || (Number.isInteger(layer.read.limit) && layer.read.limit > 0))) {
        errors.push(`${prefix}.read.limit 必须是正整数或 null`);
      }
      if (!Array.isArray(layer.read.default_filters)) {
        errors.push(`${prefix}.read.default_filters 必须是数组`);
      }
    }
  }

  if (!Array.isArray(policy.read_profiles) || policy.read_profiles.length === 0) {
    errors.push('read_profiles 至少 1 个');
  }
  const profileIds = new Set();
  for (const [index, profile] of (policy.read_profiles ?? []).entries()) {
    const prefix = `read_profiles[${index}]`;
    if (!profile || typeof profile !== 'object') {
      errors.push(`${prefix} 必须是对象`);
      continue;
    }
    if (!nonEmpty(profile.id)) errors.push(`${prefix}.id 不能为空`);
    else if (profileIds.has(profile.id)) errors.push(`${prefix}.id 重复：${profile.id}`);
    else profileIds.add(profile.id);
    if (!nonEmpty(profile.label)) errors.push(`${prefix}.label 不能为空`);
    if (!Array.isArray(profile.layers) || profile.layers.length === 0) {
      errors.push(`${prefix}.layers 至少 1 层`);
    }
    for (const id of profile.layers ?? []) {
      if (!ids.has(id)) errors.push(`${prefix}.layers 未知层：${id}`);
    }
    for (const id of profile.optional_layers ?? []) {
      if (!ids.has(id)) errors.push(`${prefix}.optional_layers 未知层：${id}`);
      if ((profile.layers ?? []).includes(id)) {
        errors.push(`${prefix} 同一层不能同时必读和按需：${id}`);
      }
    }
  }

  if (!policy.invariants || typeof policy.invariants !== 'object') {
    errors.push('invariants 必须是对象');
  }

  if (policy.stage_profiles !== undefined) {
    if (!Array.isArray(policy.stage_profiles)) {
      errors.push('stage_profiles 必须是数组');
    } else {
      const stageIds = new Set();
      for (const [index, stage] of policy.stage_profiles.entries()) {
        const prefix = `stage_profiles[${index}]`;
        if (!stage || typeof stage !== 'object') {
          errors.push(`${prefix} 必须是对象`);
          continue;
        }
        if (!nonEmpty(stage.id)) errors.push(`${prefix}.id 不能为空`);
        else if (stageIds.has(stage.id)) errors.push(`${prefix}.id 重复：${stage.id}`);
        else stageIds.add(stage.id);
        if (!nonEmpty(stage.label)) errors.push(`${prefix}.label 不能为空`);
        if (!Array.isArray(stage.read) || stage.read.length === 0) {
          errors.push(`${prefix}.read 至少 1 层`);
        }
        for (const id of stage.read ?? []) {
          if (!ids.has(id)) errors.push(`${prefix}.read 未知层：${id}`);
        }
        if (!Array.isArray(stage.write)) errors.push(`${prefix}.write 必须是数组`);
        for (const id of stage.write ?? []) {
          if (!ids.has(id)) errors.push(`${prefix}.write 未知层：${id}`);
        }
      }
    }
  }
  return errors;
}

export function renderPolicy(policy) {
  const layers = [...policy.layers].sort((a, b) => a.order - b.order);
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const lines = [];

lines.push(`> 本表由 \`center/src/db/memory-layers.json\` 生成；当前 profile：\`${cell(policy.profile)}\`，共 **${layers.length}** 层。修改层数、名称、顺序或读写边界请编辑 registry，然后运行 \`npm run memory:render\`；不要手改本表。`);
  lines.push('');
  lines.push('| 层（类型 / 存储） | 放什么 | 写入（何时 / 入口） | 读取（何时） | 读取边界 | 失效 |');
  lines.push('|---|---|---|---|---|---|');
  for (const layer of layers) {
    const boundary = `${layer.read.scope.join(' / ')}${layer.read.limit ? `；≤ ${layer.read.limit}` : '；不限'}`;
    lines.push(`| **${cell(layer.label)}**<br>\`${cell(layer.kind)}\` / \`${cell(layer.storage)}\` | ${cell(layer.description)} | ${cell(layer.write.when)}；${cell(layer.write.mechanism)} | ${cell(layer.read.when)} | ${cell(boundary)} | ${cell(layer.retention)} |`);
  }
  lines.push('');
  lines.push('### 读取场景');
  lines.push('');
  lines.push('| 场景 | 必读层 | 按需层 | 说明 |');
  lines.push('|---|---|---|---|');
  for (const profile of policy.read_profiles ?? []) {
    const required = profile.layers.map((id) => byId.get(id)?.label ?? id).join(' → ');
    const optional = (profile.optional_layers ?? []).map((id) => byId.get(id)?.label ?? id);
    lines.push(`| ${cell(profile.label)} | ${cell(required)} | ${cell(optional.length ? optional.join('、') : '—')} | ${cell(profile.note)} |`);
  }
  lines.push('');
  if ((policy.stage_profiles ?? []).length > 0) {
    lines.push('### 生命周期阶段');
    lines.push('');
    lines.push('| 阶段 | 必读层 | 必写层 | 说明 |');
    lines.push('|---|---|---|---|');
    for (const stage of policy.stage_profiles) {
      const read = stage.read.map((id) => byId.get(id)?.label ?? id).join(' → ');
      const write = (stage.write ?? []).map((id) => byId.get(id)?.label ?? id);
      lines.push(`| ${cell(stage.label)} | ${cell(read)} | ${cell(write.length ? write.join('、') : '—')} | ${cell(stage.note ?? '')} |`);
    }
    lines.push('');
  }
  lines.push('### 层契约');
  lines.push('');
  lines.push('每层必须声明：存什么、谁写/何时写、写入口、何时读、读取边界与预算、失效/迁移方式。新增或删除层时，同步更新 `read_profiles`，不要在任何代码或文档里硬编码层数。');
  lines.push('');
  return lines.join('\n');
}

function extractBlock(text) {
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start === -1 || end === -1 || end < start) return null;
  return text.slice(start + START.length, end);
}

export function applyPolicy(filePath, policy) {
  const text = fs.readFileSync(filePath, 'utf8');
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start === -1 || end === -1) {
    throw new Error(`缺少 memory-layers 标记：${filePath}`);
  }
  const rendered = renderPolicy(policy).trim();
  const next = `${text.slice(0, start)}${START}\n${rendered}\n${text.slice(end)}`;
  fs.writeFileSync(filePath, next, 'utf8');
  return next;
}

/** 返回需要重新渲染的相对路径；空数组表示生成块是最新的。 */
export function checkPolicy(policy, targets = TARGETS) {
  const expected = renderPolicy(policy).trim();
  const stale = [];
  for (const file of targets) {
    const text = fs.readFileSync(file, 'utf8');
    const block = extractBlock(text);
    // 换行符统一后再比较：Windows 工作区可能是 CRLF，渲染结果是 LF，
    // 直接比较会把「内容一致但换行不同」误判为过期。
    if (block === null || block.replace(/\r\n/g, '\n').trim() !== expected) {
      stale.push(path.relative(ROOT, file));
    }
  }
  return stale;
}

const HELP = `用法：node tools/memory-policy.mjs <command>

命令：
validate   校验 center/src/db/memory-layers.json
  render     重新生成 AGENTS.md、模板和记忆治理文档中的分层块
  check      只检查生成块是否最新，不写文件

层数由 registry 决定；新增/删除/重排层只改 center/src/db/memory-layers.json。
`;

export function main(argv = process.argv.slice(2)) {
  const [command] = argv;
  if (!command || command === '--help' || command === '-h') {
    process.stdout.write(HELP);
    return command ? 0 : 1;
  }
  const policy = loadPolicy();
  const errors = validatePolicy(policy);
  if (errors.length) {
    console.error(errors.join('\n'));
    return 1;
  }
  if (command === 'validate') {
    console.log(`OK: ${policy.profile}, ${policy.layers.length} layers, ${policy.read_profiles.length} read profiles`);
    return 0;
  }
  if (command === 'check') {
    const stale = checkPolicy(policy);
    if (stale.length) {
      console.error(`stale: ${stale.join(', ')}`);
      return 1;
    }
    console.log('OK: generated blocks are current');
    return 0;
  }
  if (command === 'render') {
    for (const file of TARGETS) applyPolicy(file, policy);
    console.log(`rendered ${TARGETS.length} files`);
    return 0;
  }
  console.error(`未知命令：${command}`);
  process.stderr.write(HELP);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}
