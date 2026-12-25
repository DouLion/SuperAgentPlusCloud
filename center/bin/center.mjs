#!/usr/bin/env node
// Center 启动入口：只负责配置读取、启动与优雅退出。
// 路由见 src/http/server.mjs，存储见 src/db/*，配置见 src/config.mjs。

import { openStoreAsync } from '../src/store.mjs';
import { createServer } from '../src/http/server.mjs';
import { readTlsMaterial, resolveTlsConfig } from '../src/http/tls.mjs';
import {
  readConfigFile,
  resolveConfig,
  setSettingsProvider,
  setSettingsWriter,
} from '../src/config.mjs';
import { ensureBootstrapAdmin } from '../src/db/actors.mjs';
import { getDefaultLlmModelWithSecret } from '../src/db/llm.mjs';
import { setActiveLlmModel } from '../src/config.mjs';
import { importLegacyConfig, readSettings, setSetting } from '../src/db/settings.mjs';
import { markInterruptedSessions } from '../src/ai/agent-session.mjs';

// 未初始化时也正常启动（开箱即用），设置向导在 /setup。
const resolved = resolveConfig();
const { port, host, db } = resolved;

const dbHandle = await openStoreAsync(db);

// 配置进库：旧 config.json 只迁一次，之后一律以 settings 表为准。
const legacy = readConfigFile();
if (legacy.exists) {
  const migrated = importLegacyConfig(dbHandle, legacy.values, 'bootstrap');
  if (migrated.imported > 0) {
    console.log(`已从 config.json 迁入 ${migrated.imported} 项配置到数据库（之后不再读该文件）`);
  }
}
setSettingsProvider(() => readSettings(dbHandle));
setSettingsWriter((key, value) => setSetting(dbHandle, key, value, 'bootstrap'));
// 上次退出时还在跑的助手会话已经没有后台循环了：标记为中断，页面可以看到并重试。
markInterruptedSessions();
// 测试阶段：保证有一个可登录的管理员账号（admin / 123），已存在则不动。
ensureBootstrapAdmin(dbHandle);
// 启动时加载 LLM 管理页选中的模型；没有则继续用环境变量 / config.json。
const activeLlm = getDefaultLlmModelWithSecret(dbHandle);
if (activeLlm) {
  setActiveLlmModel({
    base_url: activeLlm.base_url,
    api_key: activeLlm.api_key,
    model: activeLlm.model,
    model_id: activeLlm.model_id,
    name: activeLlm.name,
    timeout_ms: 30000,
  });
}
// TLS：证书在 <TLS_DIR>/center.crt + center-key.pem 时同时开 HTTPS。
// 录音（getUserMedia）只在安全上下文可用，非 localhost 必须走 HTTPS。
const tlsConfig = resolveTlsConfig();
const tlsPort = Number(process.env.SAP_CENTER_TLS_PORT ?? 8443);
const server = createServer(dbHandle);
const servers = [server];

server.on('error', (err) => {
  console.error(`Center 启动失败：${err.message}`);
  dbHandle.close();
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`Center 已启动：http://${host}:${port}`);
  console.log(`数据库：${db.type} ${db.type === 'sqlite' ? db.path : db.database ?? ''}`);
  if (tlsConfig.enabled) {
    console.log(`HTTPS 已启用：https://${host}:${tlsPort}（证书目录 ${tlsConfig.dir}）`);
    console.log('录音需要安全上下文：请用 https:// 地址访问，或 localhost');
  } else {
    console.log(`HTTPS 未启用：${tlsConfig.reason}`);
    console.log('  提示：跑 npm run certs 生成证书，录音才能在局域网 IP / 域名下使用');
  }
  if (!resolved.initialized) {
    console.log('首次使用：打开 /setup 完成初始化（面板会自动跳转）');
  }
});

// HTTPS 与 HTTP 共用同一套路由与数据库，只是多一层 TLS。
if (tlsConfig.enabled) {
  const tlsServer = createServer(dbHandle, {
    tls: readTlsMaterial(tlsConfig),
  });
  tlsServer.on('error', (err) => {
    console.error(`HTTPS 启动失败：${err.message}`);
  });
  tlsServer.listen(tlsPort, host, () => {
    console.log(`HTTPS 监听：${host}:${tlsPort}`);
  });
  servers.push(tlsServer);
}

function shutdown() {
  let pending = servers.length;
  const done = () => {
    pending -= 1;
    if (pending > 0) return;
    dbHandle.close();
    process.exit(0);
  };
  for (const one of servers) one.close(done);
  // 兜底：连接没关干净时也不要一直挂着
  setTimeout(() => {
    dbHandle.close();
    process.exit(0);
  }, 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
