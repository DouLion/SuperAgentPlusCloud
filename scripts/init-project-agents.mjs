#!/usr/bin/env node
// 初始化新项目的 AGENTS.md。只创建缺失文件，不覆盖已有内容。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_PATH = path.resolve(HERE, '../docs/templates/project-AGENTS.md');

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
  return { file, content };
}

export function parseArgs(argv = process.argv.slice(2)) {
  const options = {};
  const keys = new Map([
    ['--dir', 'dir'], ['--name', 'name'], ['--id', 'projectId'],
    ['--purpose', 'purpose'], ['--scope', 'scope'],
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { help: true };
    if (arg === '--stdout') { options.stdout = true; continue; }
    const key = keys.get(arg);
    if (!key) throw new Error(`未知参数：${arg}`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`参数 ${arg} 缺少值`);
    options[key] = value;
    i += 1;
  }
  return options;
}

const HELP = `用法：npm run init:project -- --dir <项目目录> --name <项目名> [选项]

在项目目录创建 AGENTS.md；已有同名文件时拒绝覆盖。

选项：
  --dir <path>       项目目录，默认当前目录
  --name <text>      项目名称，默认取目录名
  --id <prj_id>      Center 项目 ID，可选
  --purpose <text>   项目目的，可选
  --scope <text>     范围说明，可选
  --stdout           只打印渲染结果，不写文件
  -h, --help         显示帮助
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
    const { file } = writeProjectAgentsMd(input);
    console.log(`已创建 ${file}`);
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main();
}
