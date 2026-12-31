// Center AI 的 MCP stdio 客户端：把 mcp-center 作为工具服务接给模型。
//
// 只负责协议：spawn 子进程、initialize、tools/list、tools/call。
// 不做业务判断；允许调用的工具由上层（tool-registry）按白名单过滤。

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_MCP_SERVER = path.resolve(HERE, '../../../mcp-center/server.mjs');
export const MCP_PROTOCOL_VERSION = '2025-11-25';

export class McpStdioClient {
  constructor(options = {}) {
    this.serverPath = options.server_path || options.serverPath || DEFAULT_MCP_SERVER;
    this.env = options.env || {};
    this.timeoutMs = options.timeout_ms || options.timeoutMs || 35000;
    this.child = null;
    this.pending = new Map();
    this.nextId = 1;
    this.buffer = '';
    this.stderr = '';
    this.closed = false;
  }

  /** 启动子进程并完成 MCP 握手。 */
  async connect() {
    if (this.child) return this;
    this.child = spawn(process.execPath, [this.serverPath], {
      cwd: path.dirname(path.dirname(this.serverPath)),
      env: { ...process.env, ...this.env },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child.stdout.setEncoding('utf8');
    this.child.stderr.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => this.onData(chunk));
    this.child.stderr.on('data', (chunk) => {
      this.stderr = `${this.stderr}${chunk}`.slice(-2000);
    });
    this.child.on('error', (error) => {
      this.failAll(new Error(`MCP 进程启动失败：${error.message}`));
    });
    this.child.on('exit', (code) => {
      this.closed = true;
      this.failAll(new Error(`MCP 进程已退出（${code ?? 'unknown'}）${this.stderr ? `：${this.stderr.slice(-300)}` : ''}`));
    });

    await this.request('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'superagentplus-ai', version: '0.1.0' },
    });
    this.notify('notifications/initialized', {});
    return this;
  }

  failAll(error) {
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.pending.clear();
  }

  onData(chunk) {
    this.buffer += chunk;
    for (;;) {
      const index = this.buffer.indexOf('\n');
      if (index < 0) return;
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (message.id === undefined || message.id === null) continue;
      const waiter = this.pending.get(message.id);
      if (!waiter) continue;
      this.pending.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) {
        waiter.reject(new Error(message.error.message || 'MCP 调用失败'));
      } else {
        waiter.resolve(message.result ?? {});
      }
    }
  }

  write(message) {
    if (!this.child || this.closed || !this.child.stdin) {
      throw new Error('MCP 连接已关闭');
    }
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  request(method, params = {}, options = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      // 允许单次调用放宽超时：server_exec / server_run_script 能跑好几分钟
      const timeoutMs = options?.timeoutMs || this.timeoutMs;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP 调用超时（${method}）`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.write({ jsonrpc: '2.0', id, method, params });
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  notify(method, params = {}) {
    this.write({ jsonrpc: '2.0', method, params });
  }

  async listTools() {
    const result = await this.request('tools/list', {});
    return Array.isArray(result.tools) ? result.tools : [];
  }

  /** 调用 MCP 工具，返回解析后的数据；isError 时抛出带文本的错误。 */
  async callTool(name, args = {}, options = {}) {
    const result = await this.request('tools/call', { name, arguments: args }, options);
    const text = (result.content || [])
      .filter((item) => item.type === 'text')
      .map((item) => item.text)
      .join('\n');
    if (result.isError) {
      throw new Error(text || `MCP 工具失败：${name}`);
    }
    if (result.structuredContent !== undefined) return result.structuredContent;
    if (text === '') return {};
    try {
      return JSON.parse(text);
    } catch {
      return { text };
    }
  }

  close() {
    this.closed = true;
    this.failAll(new Error('MCP 连接已关闭'));
    if (this.child) {
      try {
        this.child.stdin.end();
      } catch {
        // 忽略已关闭的管道
      }
      try {
        this.child.kill();
      } catch {
        // 忽略已退出的进程
      }
      this.child = null;
    }
  }
}

/**
 * MCP over HTTP 客户端：直连 mcp-center 的 HTTP 端点（默认 8788）。
 *
 * 为什么不 spawn stdio：Center 不该反向依赖 mcp-center 的进程——
 * 依赖方向只有一条：mcp-center → Center（ADR 0006 的 "nothing imports app.mcp"）。
 * mcp-center 现在是常驻服务（PM2 管），Center 只认 URL。
 */
export class McpHttpClient {
  constructor(options = {}) {
    this.url = String(
      options.url
      || options.mcpUrl
      || process.env.MCP_CENTER_URL
      || 'http://127.0.0.1:8788/sap-cloud/mcp',
    ).trim();
    this.token = String(options.token || options.env?.SAP_AUTH_TOKEN || '').trim();
    this.actorId = String(options.actorId || options.env?.SAP_ACTOR_ID || '').trim();
    this.timeoutMs = Number(options.timeoutMs || options.timeout_ms) || 35000;
    this.nextId = 1;
    this.closed = false;
  }

  headers() {
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    if (this.actorId) headers['x-sap-actor'] = this.actorId;
    return headers;
  }

  async post(message, timeoutMs) {
    if (this.closed) throw new Error('MCP 连接已关闭');
    const response = await fetch(this.url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(message),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(timeoutMs || this.timeoutMs)
        : undefined,
    });
    if (response.status === 202) return null;
    if (!response.ok) throw new Error(`MCP HTTP ${response.status}`);
    return await response.json();
  }

  async connect() {
    await this.post({
      jsonrpc: '2.0',
      id: this.nextId++,
      method: 'initialize',
      params: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'superagentplus-ai', version: '0.1.0' },
      },
    });
    try {
      await this.post({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
    } catch {
      // 通知失败不影响后续调用
    }
    return this;
  }

  async request(method, params = {}, options = {}) {
    const id = this.nextId++;
    const payload = await this.post({ jsonrpc: '2.0', id, method, params }, options?.timeoutMs);
    if (!payload) throw new Error(`MCP 请求无响应：${method}`);
    const message = Array.isArray(payload) ? payload.find((one) => one.id === id) : payload;
    if (message?.error) throw new Error(message.error.message || 'MCP 调用失败');
    return message?.result ?? {};
  }

  notify(method, params = {}) {
    this.post({ jsonrpc: '2.0', method, params }).catch(() => {});
  }

  async listTools() {
    const result = await this.request('tools/list', {});
    return Array.isArray(result.tools) ? result.tools : [];
  }

  async callTool(name, args = {}, options = {}) {
    const result = await this.request('tools/call', { name, arguments: args }, options);
    const text = (result.content || [])
      .filter((item) => item.type === 'text')
      .map((item) => item.text)
      .join('\n');
    if (result.isError) {
      throw new Error(text || `MCP 工具失败：${name}`);
    }
    if (result.structuredContent !== undefined) return result.structuredContent;
    if (text === '') return {};
    try {
      return JSON.parse(text);
    } catch {
      return { text };
    }
  }

  close() {
    this.closed = true;
  }
}

export async function connectMcpClient(options = {}) {
  const client = new McpStdioClient(options);
  await client.connect();
  return client;
}
