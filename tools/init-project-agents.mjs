#!/usr/bin/env node
// 初始化新项目的 AGENTS.md 与 sap.project.json。只创建缺失文件，不覆盖已有内容。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_PATH = path.resolve(HERE, '../docs/templates/project-AGENTS.md');

/** 记忆分层 registry 的仓库内相对路径；profile 默认 default。 */
export const DEFAULT_MEMORY_REGISTRY = 'center/src/db/memory-layers.json';
export const DEFAULT_MEMORY_PROFILE = 'default';
/** manifest 版本。 */
export const PROJECT_MANIFEST_VERSION = 1;
/** manifest 文件名（固定仓库根，不写 docs/）。 */
export const PROJECT_MANIFEST_FILE = 'sap.project.json';

/** url 中不允许出现的敏感片段；发现即拒绝写入 manifest。 */
const SECRET_IN_URL = /(token|password|passwd|secret|api[_-]?key)=/i;

function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function orDefault(value, fallback) {
  return oneLine(value) || fallback;
}

/** 用项目信息渲染 AGENTS.md 模板；未替换的模板变量直接报错。 */
export function renderProjectAgentsMd(input = {}, templatePath = TEMPLATE_PATH) {
  const name = orDefault(input.name, '未命名项目');
  const values = {
    PROJECT_NAME: name,
    PROJECT_ID: orDefault(input.projectId, '（待关联 Center 项目）'),
    PROJECT_PURPOSE: orDefault(input.purpose, '（待负责人补充）'),
    PROJECT_SCOPE: orDefault(input.scope, '（待负责人补充）'),
  };
  const template = fs.readFileSync(templatePath, 'utf8');
  const rendered = template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => values[key] ?? match);
  const unresolved = rendered.match(/\{\{[A-Z_]+\}\}/g);
  if (unresolved) throw new Error(`模板存在未支持的变量：${[...new Set(unresolved)].join(', ')}`);
  return rendered;
}

/** 在项目目录创建 AGENTS.md；已有文件时保留原文件并返回明确错误。 */
export function writeProjectAgentsMd(input = {}) {
  const root = path.resolve(input.dir ?? process.cwd());
  const file = path.join(root, 'AGENTS.md');
  const content = renderProjectAgentsMd(input);
  if (fs.existsSync(file)) {
    const error = new Error(`AGENTS.md 已存在，未覆盖：${file}`);
    error.code = 'AGENTS_MD_EXISTS';
    throw error;
  }
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(file, content, { encoding: 'utf8', flag: 'wx' });
  // AGENTS.md 之后写 manifest；manifest 已存在时保留原文件（--force 除外）。
  const manifest = writeProjectManifest(input);
  return { file, content, manifestFile: manifest.file, manifestSkipped: manifest.skipped };
}

/** 归一化单个仓库条目：{ name, url, provider, local_path }；url 与 local_path 至少一个。 */
export function normalizeRepoEntry(entry = {}) {
  const localPath = oneLine(entry.local_path ?? entry.localPath ?? entry.path) || null;
  const url = oneLine(entry.url) || null;
  if (!url && !localPath) {
    throw new Error('每个 --repo 必须提供 url 或 local_path');
  }
  if (url && SECRET_IN_URL.test(url)) {
    throw new Error(`--repo 的 url 不允许包含 token/password/secret：${url}`);
  }
  const provider = oneLine(entry.provider) || null;
  const name = oneLine(entry.name)
    || (localPath ? path.basename(localPath) : '')
    || (url ? path.basename(url.replace(/\/+$/, '')) : '');
  return { name: name || null, url, provider, local_path: localPath };
}

/**
 * 解析一个 --repo 取值：纯路径 / `key=value,key=value` / JSON 对象。
 */
export function parseRepoValue(raw) {
  const text = oneLine(raw);
  if (!text) throw new Error('--repo 值不能为空');
  if (text.startsWith('{')) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`--repo 不是合法 JSON：${text}`);
    }
    return normalizeRepoEntry(parsed);
  }
  if (text.includes('=')) {
    const entry = {};
    for (const part of text.split(',')) {
      const eq = part.indexOf('=');
      if (eq === -1) throw new Error(`--repo 片段缺少 =：${part}`);
      entry[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
    return normalizeRepoEntry(entry);
  }
  return normalizeRepoEntry({ local_path: text });
}

/** 归一化单个 Agent 条目：{ agent_id, name, type, on_behalf_of }。 */
export function normalizeAgentEntry(entry = {}) {
  return {
    agent_id: oneLine(entry.agent_id ?? entry.agentId) || null,
    name: oneLine(entry.name) || null,
    type: oneLine(entry.type) || null,
    on_behalf_of: oneLine(entry.on_behalf_of ?? entry.onBehalfOf) || null,
  };
}

/**
 * 渲染 sap.project.json 内容。
 * 只输出固定字段（version / project_id / name / repos / memory / agents），
 * 不复制调用方其余字段；repos/agents 逐项归一化，因此不会把密钥写进 manifest。
 */
export function renderProjectManifest(input = {}) {
  const projectId = oneLine(input.projectId) || null;
  const seen = new Set();
  const repos = [];
  for (const item of Array.isArray(input.repos) ? input.repos : []) {
    const entry = typeof item === 'string' ? parseRepoValue(item) : normalizeRepoEntry(item);
    const key = entry.url || entry.local_path;
    if (seen.has(key)) continue;
    seen.add(key);
    repos.push(entry);
  }
  const agents = (Array.isArray(input.agents) ? input.agents : [])
    .map((item) => (typeof item === 'string' ? normalizeAgentEntry(parseEntryObject(item)) : normalizeAgentEntry(item)));
  return {
    version: PROJECT_MANIFEST_VERSION,
    project_id: projectId,
    name: orDefault(input.name, '未命名项目'),
    repos,
    memory: {
      registry: DEFAULT_MEMORY_REGISTRY,
      profile: orDefault(input.profile, DEFAULT_MEMORY_PROFILE),
    },
    agents,
  };
}

/** 解析 `key=value,key=value` 形态的通用条目。 */
function parseEntryObject(raw) {
  const text = oneLine(raw);
  const entry = {};
  for (const part of text.split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) throw new Error(`条目片段缺少 =：${part}`);
    entry[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return entry;
}

/**
 * 在项目目录创建 sap.project.json；已有文件时不覆盖（--force 显式覆盖）。
 * @returns {{file:string, content:string, skipped:boolean}}
 */
export function writeProjectManifest(input = {}) {
  const root = path.resolve(input.dir ?? process.cwd());
  const file = path.join(root, PROJECT_MANIFEST_FILE);
  const manifest = renderProjectManifest(input);
  const content = `${JSON.stringify(manifest, null, 2)}\n`;
  if (fs.existsSync(file) && !input.force) {
    return { file, content, skipped: true };
  }
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(file, content, { encoding: 'utf8' });
  return { file, content, skipped: false };
}

export function parseArgs(argv = process.argv.slice(2)) {
  const options = { repos: [], agents: [] };
  const keys = new Map([
    ['--dir', 'dir'], ['--name', 'name'], ['--id', 'projectId'],
    ['--purpose', 'purpose'], ['--scope', 'scope'], ['--profile', 'profile'],
  ]);
  const repeatable = new Map([
    ['--repo', 'repos'], ['--agent', 'agents'],
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--stdout') { options.stdout = true; continue; }
    if (arg === '--force') { options.force = true; continue; }

    const eq = arg.indexOf('=');
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const inlineValue = eq === -1 ? undefined : arg.slice(eq + 1);

    const repeatKey = repeatable.get(flag);
    if (repeatKey) {
      const value = inlineValue ?? argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`参数 ${flag} 缺少值`);
      if (inlineValue === undefined) i += 1;
      options[repeatKey].push(value);
      continue;
    }

    const key = keys.get(flag);
    if (!key) throw new Error(`未知参数：${flag}`);
    const value = inlineValue ?? argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`参数 ${flag} 缺少值`);
    if (inlineValue === undefined) i += 1;
    options[key] = value;
  }
  return options;
}

const HELP = `用法：npm run init:project -- --dir <项目目录> --name <项目名> [选项]

在项目目录创建 AGENTS.md 与 sap.project.json；已有同名文件时保留原文件。

选项：
  --dir <path>       项目目录，默认当前目录
  --name <text>      项目名称，默认取目录名
  --id <prj_id>      Center 项目 ID，可选；缺省时 manifest 的 project_id 为 null
  --repo <spec>      关联仓库，可重复；写法：
                       ../local/path
                       name=订单,url=git@host:order.git,provider=git,local_path=../order
                       {"name":"订单","url":"...","provider":"git","local_path":"../order"}
                     url 与 local_path 至少一个；url 不得含 token=/password=
  --agent <spec>     Agent 条目，可重复；写法：agent_id=act_x,name=coder,type=agent,on_behalf_of=act_human
  --purpose <text>   项目目的，可选
  --scope <text>     范围说明，可选
  --profile <name>   记忆 profile，默认 default
  --force            覆盖已存在的 sap.project.json（AGENTS.md 仍不覆盖）
  --stdout           只打印 AGENTS.md 渲染结果，不写文件
  -h, --help         显示帮助

说明：manifest 只写固定字段，不写任何密钥或令牌。
`;

export function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const dir = path.resolve(options.dir ?? process.cwd());
  const input = {
    ...options,
    dir,
    name: options.name ?? path.basename(dir),
  };
  if (options.stdout) {
    process.stdout.write(renderProjectAgentsMd(input));
    return 0;
  }
  try {
    const { file, manifestFile, manifestSkipped } = writeProjectAgentsMd(input);
    console.log(`已创建 ${file}`);
    console.log(
      manifestSkipped
        ? `已存在，跳过 ${manifestFile}`
        : `已创建 ${manifestFile}`,
    );
    if (!oneLine(input.projectId)) {
      console.log('提示：未指定 --id，manifest 的 project_id 为 null；后续请关联 Center 项目。');
    }
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}
