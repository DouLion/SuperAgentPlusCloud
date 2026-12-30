// MCP over HTTP：给不能跑 stdio 的客户端用（远程接入、别的机器、没有 node 环境的场景）。
//
// 为什么不在 mcp-center 里加：那是独立进程，远程客户端连不上 stdio。
// 在 Center 里复用它的 `handleMessage`，把 fetch 指向自己，一份工具定义两个传输层。
//
// 协议：Streamable HTTP（MCP 规范里的 HTTP 传输）
//   POST /sap-cloud/mcp  body = 单个 JSON-RPC 消息（或 batch 数组）
//   → 200 + 单个响应；通知类消息 → 202 空体
//
// 认证：跟普通 API 一样走 Authorization: Bearer。tools/call 里写工具的权限
// 由 mcp-center 自己的 requireWriteAuth 判定，跟 stdio 完全一致。
import { handleMessage, listTools } from '../../../../mcp-center/server.mjs';

/** 当前请求自己的 origin，让工具调用回到本服务。 */
function selfOrigin(req) {
  const host = req?.headers?.host || '127.0.0.1:8787';
  return `http://${host}`;
}

/**
 * POST /sap-cloud/mcp —— 处理 JSON-RPC 消息。
 * 支持 batch（数组），按规范逐个处理后返回数组。
 */
export async function mcpPostHandler({ req, body }) {
  const origin = selfOrigin(req);
  const options = {
    config: {
      centerUrl: origin,
      // 客户端带来的 token 透传给工具调用；没有就空，写工具会自己报 401
      token: String(req?.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim(),
      actorId: String(req?.headers?.['x-sap-actor'] || '').trim(),
    },
  };

  // body 已由框架解析成对象；解析失败时框架会先返回 -32700
  const parsed = body;

  if (Array.isArray(parsed)) {
    const out = [];
    for (const one of parsed) {
      const response = await handleMessage(one, options);
      if (response) out.push(response);
    }
    if (out.length === 0) return { status: 202, body: null };
    return { status: 200, body: out };
  }

  const response = await handleMessage(parsed, options);
  // 通知（没有 id）不返回内容
  if (!response) return { status: 202, body: null };
  return { status: 200, body: response };
}

/**
 * GET /sap-cloud/mcp —— 服务信息。
 * 方便人直接浏览器打开看一眼「这儿是 MCP 端点、有哪些工具」，也方便排障。
 */
export function mcpInfoHandler({ req }) {
  const origin = selfOrigin(req);
  return {
    status: 200,
    body: {
      name: 'sap-center-mcp',
      transport: 'streamable-http',
      endpoint: `${origin}/sap-cloud/mcp`,
      protocol: 'MCP over HTTP（POST JSON-RPC 2.0）',
      tool_count: listTools().length,
      how: 'POST 一条 JSON-RPC 到上面这个端点；initialize → tools/list → tools/call',
      auth: 'Authorization: Bearer <token>；写工具需要，只读工具可省',
    },
  };
}
