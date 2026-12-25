// 凭据加解密：部署环境的登录密码、向日葵号、VPN 配置、数据库账号密码。
//
// 为什么需要：这些信息必须能「存下来、以后能取用」，不能像用户登录密码那样只存哈希。
// 所以用对称加密（AES-256-GCM），并且：
//   · 对外（界面 / MCP）永远只给脱敏提示（maskSecret）；
//   · 解密只在服务端需要真正连接时使用（如 SAP 去连客户服务器）。
//
// 密钥来源（优先级从高到低）：
//   1. 环境变量 SAP_CREDENTIAL_KEY
//   2. 数据库 settings 表的 security.credential_key（首次使用时自动生成）
//
// 兼容性：旧数据是明文 JSON。open() 遇到非 `v1:` 前缀的负载按明文解析，
// 下次写入时自动升级成密文，不需要一次性迁移。

import crypto from 'node:crypto';

import { getSetting, setSetting } from './settings.mjs';
import { decodeJson, encodeJson } from './json.mjs';

/** 密文前缀；带这个前缀才走解密。 */
const PREFIX = 'v1';
/** settings 里存密钥的键。 */
export const CREDENTIAL_KEY_SETTING = 'security.credential_key';
/** 环境变量名。 */
export const CREDENTIAL_KEY_ENV = 'SAP_CREDENTIAL_KEY';

/** 生成一个随机密钥（32 字节，hex 表示）。 */
export function generateCredentialKey() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * 取加密密钥。环境变量优先；没有就从 settings 读，仍没有则生成并落库。
 * @param {object} [db] 方言实例；传了就支持自动落库
 * @returns {Buffer} 32 字节密钥
 */
export function credentialKey(db = null) {
  const fromEnv = process.env[CREDENTIAL_KEY_ENV];
  if (fromEnv && fromEnv.trim()) return crypto.createHash('sha256').update(fromEnv.trim()).digest();

  if (db) {
    const existing = getSetting(db, CREDENTIAL_KEY_SETTING);
    if (typeof existing === 'string' && existing.trim()) {
      return crypto.createHash('sha256').update(existing.trim()).digest();
    }
    const generated = generateCredentialKey();
    try {
      setSetting(db, CREDENTIAL_KEY_SETTING, generated, 'system');
    } catch {
      // 落库失败也要能用（本次进程内一致即可），下次再补
    }
    return crypto.createHash('sha256').update(generated).digest();
  }

  // 没有 db 也没有环境变量：退回进程内固定密钥，保证同进程加解密一致。
  return crypto.createHash('sha256').update('sap-insecure-fallback').digest();
}

/**
 * 加密一个值（字符串或对象）。对象会先 JSON 序列化。
 * @param {unknown} value
 * @param {object} [db]
 * @returns {string} `v1:<iv_hex>:<tag_hex>:<cipher_base64>`
 */
export function sealSecret(value, db = null) {
  if (value === null || value === undefined) return null;
  const text = typeof value === 'string' ? value : encodeJson(value);
  if (!text) return null;
  const key = credentialKey(db);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString('hex'), tag.toString('hex'), encrypted.toString('base64')].join(':');
}

/**
 * 解密一个值。兼容旧明文（JSON 或普通字符串）。
 * @param {string|null} payload
 * @param {object} [db]
 * @param {{json?: boolean}} [options] json=true 时按 JSON 解析（对象）
 * @returns {string|object|null}
 */
export function openSecret(payload, db = null, options = {}) {
  if (!payload) return null;
  const text = String(payload);
  let plain = text;

  if (text.startsWith(`${PREFIX}:`)) {
    const parts = text.split(':');
    if (parts.length !== 4) return null;
    try {
      const key = credentialKey(db);
      const iv = Buffer.from(parts[1], 'hex');
      const tag = Buffer.from(parts[2], 'hex');
      const encrypted = Buffer.from(parts[3], 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      plain = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    } catch {
      // 密钥变了或数据损坏：返回 null，调用方按「无凭据」处理，不抛错中断请求。
      return null;
    }
  }

  if (options.json) {
    try { return JSON.parse(plain); } catch { return decodeJson(plain, {}); }
  }
  return plain;
}

/** 判断负载是否已加密。 */
export function isSealed(payload) {
  return typeof payload === 'string' && payload.startsWith(`${PREFIX}:`);
}

/**
 * 脱敏：只保留首尾各 2 个字符，中间用 * 代替。
 * 太短的值直接全星号，避免泄露长度信息以外的线索。
 * @param {string|null} value
 * @returns {string}
 */
export function maskSecret(value) {
  const text = String(value ?? '');
  if (!text) return '';
  if (text.length <= 4) return '*'.repeat(text.length);
  return `${text.slice(0, 2)}${'*'.repeat(Math.min(text.length - 4, 8))}${text.slice(-2)}`;
}

/**
 * 生成凭据提示：`"用户名 / 密码提示"`。
 * 界面和 MCP 只把这个给人看，拿不到真密码。
 * @param {{username?: string, password?: string, key_path?: string}|null} credential
 * @returns {string}
 */
export function credentialHint(credential) {
  if (!credential) return '';
  const user = credential.username ? String(credential.username) : '';
  if (credential.key_path) {
    return [user, `密钥 ${credential.key_path}`].filter(Boolean).join(' / ');
  }
  if (credential.password) {
    return [user, maskSecret(credential.password)].filter(Boolean).join(' / ');
  }
  return user;
}