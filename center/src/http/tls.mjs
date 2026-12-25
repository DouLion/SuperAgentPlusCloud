// TLS（HTTPS）配置解析。
//
// 为什么需要：录音功能用 `navigator.mediaDevices.getUserMedia()`，浏览器只在
// 「安全上下文」里允许调用——也就是 HTTPS，或者 localhost/127.0.0.1。
// 用局域网 IP 或域名访问时，非 HTTPS 页面拿不到麦克风，录音直接不可用。
//
// 证书来源：mkcert（本地受信任的 CA）。见 scripts/mkcert-setup.ps1 与 docs/HTTPS与录音.md。
//
// 约定：
//   · 证书放在 `<TLS_DIR>/center.crt` 与 `<TLS_DIR>/center-key.pem`；
//   · TLS_DIR 默认 `<仓库根>/certs`，可用 SAP_CENTER_TLS_DIR 覆盖；
//   · 两个文件都在 → 同一个端口上同时接受 HTTP 与 HTTPS（见 connection-server.mjs）；
//     缺任意一个 → 保持纯 HTTP，不报错（开发机没配证书时仍要能启动）；
//   · SAP_CENTER_HTTPS=0 可以强制关闭，即使证书存在。
//
// 没有单独的 HTTPS 端口：浏览器访问 https://HOST:8787，本机脚本继续用
// http://127.0.0.1:8787，两者同一个监听端口。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** 仓库根：center/src/http → center/src → center → 仓库根。 */
const REPO_ROOT = path.dirname(path.dirname(path.dirname(HERE)));

/** 证书目录。 */
export function tlsDir(env = process.env) {
  const explicit = String(env.SAP_CENTER_TLS_DIR ?? '').trim();
  if (explicit) return path.resolve(explicit);
  return path.join(REPO_ROOT, 'certs');
}

/** 证书文件名（mkcert 默认命名）。 */
export const CERT_FILE = 'center.crt';
export const KEY_FILE = 'center-key.pem';

/** 是否显式关闭 HTTPS。 */
function disabled(env) {
  const value = String(env.SAP_CENTER_HTTPS ?? '').trim().toLowerCase();
  return value === '0' || value === 'false' || value === 'off' || value === 'no';
}

/**
 * 解析 TLS 配置。
 * @param {object} [env]
 * @returns {{enabled: boolean, certPath?: string, keyPath?: string, dir: string,
 *            reason?: string, missing?: string[]}}
 */
export function resolveTlsConfig(env = process.env) {
  const dir = tlsDir(env);
  const certPath = path.join(dir, CERT_FILE);
  const keyPath = path.join(dir, KEY_FILE);

  if (disabled(env)) {
    return { enabled: false, dir, reason: 'SAP_CENTER_HTTPS 显式关闭' };
  }

  const missing = [];
  if (!fs.existsSync(certPath)) missing.push(CERT_FILE);
  if (!fs.existsSync(keyPath)) missing.push(KEY_FILE);
  if (missing.length > 0) {
    return {
      enabled: false,
      dir,
      missing,
      reason: `证书不完整（缺 ${missing.join('、')}），继续用 HTTP`,
    };
  }

  return { enabled: true, dir, certPath, keyPath };
}

/**
 * 读取证书内容（供 https.createServer 用）。
 * @param {{certPath: string, keyPath: string}} config
 * @returns {{cert: Buffer, key: Buffer}}
 */
export function readTlsMaterial(config) {
  return {
    cert: fs.readFileSync(config.certPath),
    key: fs.readFileSync(config.keyPath),
  };
}

/**
 * 人类可读的 HTTPS 地址提示。
 * @param {{enabled: boolean, reason?: string}} config
 * @param {{host: string, port: number}} target
 * @returns {string}
 */
export function describeTls(config, target) {
  if (!config.enabled) return `HTTPS 未启用：${config.reason ?? '未配置证书'}`;
  const host = target.host === '0.0.0.0' ? 'localhost' : target.host;
  // 同一个端口：https 与 http 都在 port 上，浏览器用 https。
  return `HTTPS 已启用：https://${host}:${target.port}（同一端口也接受 http）`;
}
