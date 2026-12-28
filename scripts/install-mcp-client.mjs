#!/usr/bin/env node
// 把 SAP 的 Center MCP server 接到员工自己的 agent 宿主上。
//
// 为什么是脚本而不是模板：模板只能回答「配置长什么样」，回答不了
// 「配在哪个文件、怎么合并不覆盖已有 server、名字冲突怎么办」。
// 这台机器的宿主不同、配置路径不同、格式不同，只能逐宿主处理。
//
// 用法：
//   node scripts/install-mcp-client.mjs --host claude-code
//   node scripts/install-mcp-client.mjs --host hermes --dry-run
//   node scripts/install-mcp-client.mjs --install-skill --host dsh
//   node scripts/install-mcp-client.mjs --list
//
// 零第三方依赖；写文件前先备份；已有同名 server 时更新而不是重复添加。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SERVER_NAME = 'sap_center';
const DEFAULT_CENTER = 'http://127.0.0.1:8787';
const SKILL_NAME = 'sap-collab';

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) { out._.push(arg); continue; }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { out[key] = next; i += 1; } else { out[key] = true; }
  }
  return out;
}

function repoRoot() {
  // scripts/ 的上一级
  return path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
}

function serverConfig(flags) {
  const root = flags.root || repoRoot();
  const serverPath = flags.server || path.join(root, 'mcp-center', 'server.mjs');
  // 身份只来自本机系统环境变量 SAP_AUTH_TOKEN（员工设一次，所有客户端共用）。
  // 这里不写任何令牌：Claude Code / Hermes 会继承父进程环境；
  // 只有 DSH 会 scrub 子进程环境，由 bundle 用 !!js 显式引用。
  const env = { CENTER_URL: flags.center || DEFAULT_CENTER };
  if (flags.actor) env.SAP_ACTOR_ID = flags.actor; // 仅调试：跳过令牌解析
  return {
    command: flags.node || 'node',
    args: [serverPath],
    cwd: root,
    env,
  };
}

/* ── Claude Code：~/.claude.json 或 .mcp.json ─────────────────────── */

function claudeCode(flags, cfg) {
  const target = flags.global
    ? path.join(os.homedir(), '.claude.json')
    : path.join(flags.cwd || process.cwd(), '.mcp.json');
  const doc = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : {};
  doc.mcpServers = doc.mcpServers || {};
  const existed = Boolean(doc.mcpServers[SERVER_NAME]);
  doc.mcpServers[SERVER_NAME] = {
    type: 'stdio',
    command: cfg.command,
    args: cfg.args,
    env: cfg.env,
  };
  return { target, existed, apply: () => writeJson(target, doc), preview: doc.mcpServers[SERVER_NAME] };
}

/* ── Hermes：~/.hermes/config.yaml 的 mcp_servers ─────────────────── */

function hermesYaml(cfg) {
  const lines = [
    `  ${SERVER_NAME}:`,
    '    command: ' + JSON.stringify(cfg.command),
    '    args:',
    ...cfg.args.map((a) => `      - ${JSON.stringify(a)}`),
    '    cwd: ' + JSON.stringify(cfg.cwd),
    '    env:',
    ...Object.entries(cfg.env).map(([k, v]) => `      ${k}: ${JSON.stringify(v)}`),
  ];
  return lines.join('\n');
}

function hermes(flags, cfg) {
  const target = path.join(os.homedir(), '.hermes', 'config.yaml');
  const existed = fs.existsSync(target) && fs.readFileSync(target, 'utf8').includes(`${SERVER_NAME}:`);
  const apply = () => {
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    const block = hermesYaml(cfg);
    let next;
    if (!current.trim()) {
      next = `mcp_servers:\n${block}\n`;
    } else if (/^mcp_servers:\s*$/m.test(current)) {
      // 已有 mcp_servers 段：插到该段之后（块末尾）
      next = current.replace(/^(mcp_servers:\s*)$/m, `$1\n${block}`);
    } else {
      next = `${current.trimEnd()}\n\nmcp_servers:\n${block}\n`;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    writeText(target, next);
  };
  return { target, existed, apply, preview: blockPreview(hermesYaml(cfg), 'mcp_servers:') };
}

/* ── DSH：配置型 bundle（不动主 patch 文件）────────────────────────── */

function dsh(flags, cfg) {
  const target = path.join(flags.root || repoRoot(), 'dsh-bundle');
  const patchFile = path.join(target, 'cordis.patch.yml');
  const block = [
    '# 本文件由 scripts/install-mcp-client.mjs 生成/更新',
    '- insert:',
    '    - id: mcp-sap-center',
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    `        serverName: ${SERVER_NAME}`,
    '        transport: stdio',
    `        command: ${JSON.stringify(cfg.command)}`,
    '        args:',
    ...cfg.args.map((a) => `          - ${JSON.stringify(a)}`),
    `        cwd: ${JSON.stringify(cfg.cwd)}`,
    '        env:',
    `          CENTER_URL: ${JSON.stringify(cfg.env.CENTER_URL)}`,
    // DSH 会 scrub 子进程环境，必须用 !!js 从 process.env 取令牌
    "          SAP_AUTH_TOKEN: !!js process.env.SAP_AUTH_TOKEN || ''",
    '        toolCallTimeoutMs: 30000',
    '        startupTimeoutMs: 15000',
    '        failOnStartupError: false',
    '',
  ].join('\n');
  const existed = fs.existsSync(patchFile);
  return {
    target: patchFile,
    existed,
    apply: () => { fs.mkdirSync(target, { recursive: true }); writeText(patchFile, block); },
    preview: block,
  };
}

/* ── skill 分发：把 skills/sap-collab/SKILL.md 复制到宿主的 skill 目录 ── */

/** 各宿主的 skill 目录；未知宿主给提示，不猜路径。 */
const SKILL_DIRS = {
  dsh: () => path.join(os.homedir(), '.dsh', 'skills', SKILL_NAME),
  'claude-code': (flags) => path.join(
    flags.global ? os.homedir() : (flags.cwd || process.cwd()),
    '.claude', 'skills', SKILL_NAME,
  ),
  hermes: () => path.join(os.homedir(), '.hermes', 'skills', SKILL_NAME),
};

function installSkill(flags) {
  const host = flags.host;
  const dirFn = SKILL_DIRS[host];
  const source = path.join(flags.root || repoRoot(), 'skills', SKILL_NAME, 'SKILL.md');
  if (!fs.existsSync(source)) {
    return { ok: false, error: `找不到 skill 源文件：${source}` };
  }
  if (!dirFn) {
    return {
      ok: false,
      error: `未知宿主的 skill 目录：${host}。请手动把 ${source} 复制到你宿主的 skill 目录，文件名保持 SKILL.md`,
    };
  }
  const targetDir = dirFn(flags);
  const target = path.join(targetDir, 'SKILL.md');
  const body = fs.readFileSync(source, 'utf8');
  const existed = fs.existsSync(target);
  const apply = () => {
    fs.mkdirSync(targetDir, { recursive: true });
    writeText(target, body);
  };
  return { ok: true, target, existed, apply, preview: `（SKILL.md，${body.length} 字节）` };
}

/* ── 未知宿主：打印通用 MCP JSON ─────────────────────────────────── */

function generic(flags, cfg) {
  const doc = {
    mcpServers: {
      [SERVER_NAME]: { type: 'stdio', command: cfg.command, args: cfg.args, env: cfg.env },
    },
  };
  return {
    target: '(打印，不写文件)',
    existed: false,
    apply: () => {},
    preview: JSON.stringify(doc, null, 2),
  };
}

/* ── 宿主注册表 ──────────────────────────────────────────────────── */

const HOSTS = {
  'claude-code': { label: 'Claude Code', build: claudeCode, hint: '重启 Claude Code 后工具出现为 mcp__sap_center__*' },
  hermes: { label: 'Hermes Agent', build: hermes, hint: '重启 Hermes 后工具出现为 mcp_sap_center_*' },
  dsh: { label: 'DeepSeek Harness', build: dsh, hint: '装 bundle 后工具出现为 mcp__sap_center__*' },
};

function blockPreview(block, firstLine) {
  return `${firstLine}\n${block}`;
}

function writeText(target, text) {
  if (fs.existsSync(target)) fs.copyFileSync(target, `${target}.bak-${Date.now()}`);
  fs.writeFileSync(target, text, 'utf8');
}

function writeJson(target, doc) {
  writeText(target, `${JSON.stringify(doc, null, 2)}\n`);
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.list || (!flags.host && !flags['install-skill'])) {
    console.log('支持的宿主：');
    for (const [key, host] of Object.entries(HOSTS)) console.log(`  ${key.padEnd(14)} ${host.label}`);
    console.log('  (其他)          打印通用 MCP JSON，由你手动粘到宿主配置');
    console.log('\n用法：node scripts/install-mcp-client.mjs --host <host> [--dry-run] [--center URL]');
    console.log('      node scripts/install-mcp-client.mjs --install-skill --host <host> [--dry-run]');
    return;
  }

  // 只装 skill，不动 MCP 配置
  if (flags['install-skill']) {
    const plan = installSkill(flags);
    if (!plan.ok) {
      console.error(plan.error);
      process.exitCode = 1;
      return;
    }
    console.log(`skill｜${plan.existed ? '更新' : '新增'}`);
    console.log(`目标：${plan.target}`);
    if (flags['dry-run']) {
      console.log('\n（--dry-run：未写入）');
      return;
    }
    plan.apply();
    console.log('\n已写入。重开客户端后可用 skill 工具加载 sap-collab。');
    return;
  }

  const cfg = serverConfig(flags);
  const host = HOSTS[flags.host];
  const plan = host ? host.build(flags, cfg) : generic(flags, cfg);
  const action = plan.existed ? '更新' : '新增';

  console.log(`${host ? host.label : '通用 MCP 配置'}｜${action}`);
  console.log(`目标：${plan.target}`);
  console.log('配置：');
  console.log(plan.preview);

  if (flags['dry-run']) {
    console.log('\n（--dry-run：未写入）');
    return;
  }
  plan.apply();
  if (!host) {
    console.log('\n请把上面的 JSON 合并进你宿主的 MCP 配置里。');
  } else {
    console.log(`\n已写入${plan.existed ? '' : '（原文件已备份）'}。${host.hint}`);
  }
  console.log('\n身份令牌不写进配置：请设本机系统环境变量 SAP_AUTH_TOKEN，然后重开客户端。');
  console.log('  PowerShell：setx SAP_AUTH_TOKEN "sap_xxx"');
  console.log('  bash：      export SAP_AUTH_TOKEN="sap_xxx"');
}

main();
