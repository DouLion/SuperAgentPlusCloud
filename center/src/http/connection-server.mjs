// 单端口同时接受 HTTP 与 HTTPS。
//
// 为什么需要：
//   · 浏览器必须走 HTTPS —— 录音用 navigator.mediaDevices.getUserMedia()，
//     非 localhost 的 HTTP 页面拿不到麦克风（见 docs/HTTPS与录音.md）；
//   · 但本机的脚本、MCP 服务、容器健康检查还在用 http://127.0.0.1:8787，
//     不想为了它们各自改配置。
//
// 做法：net 层先偷看第一个字节。
//   · TLS 握手记录的头字节是 0x16（handshake）；
//   · 其余按明文 HTTP 处理。
// 把字节 unshift 回去，再把同一个 socket 交给对应的 http / https server。
//
// 注意：交给 server 之前必须 pause，emit 之后再 resume。
// 否则 socket 已在 flowing 模式，server 挂上来的 data 监听可能收不到数据。
//
// 这样只有一个监听端口，浏览器用 https、内部调用用 http，两边都不用改。
// 没有配置证书时直接退回纯 HTTP 服务，行为与从前一致。

import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

/** TLS handshake 记录的 Content-Type。 */
const TLS_HANDSHAKE = 0x16;
/** 等首个字节的兜底超时：超过就当坏连接丢掉，避免慢连接占着。 */
const FIRST_BYTE_TIMEOUT_MS = 15000;

/**
 * 建一个同时接受 HTTP 与 HTTPS 的服务。
 * @param {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void} handler
 * @param {{cert: Buffer|string, key: Buffer|string}} tls
 * @returns {net.Server & { closeAll: () => void }}
 */
export function createMixedServer(handler, tls) {
  const httpServer = http.createServer(handler);
  const httpsServer = https.createServer({ cert: tls.cert, key: tls.key }, handler);

  /** 跟踪所有连接，方便测试与优雅退出时强制收尾。 */
  const sockets = new Set();

  // pauseOnConnect：连接建立后先不读，等我们挂上 data 监听再决定交给谁。
  // 不这样做的话，socket 会进入 flowing 模式，首个字节之后的握手数据会被丢掉。
  const server = net.createServer({ pauseOnConnect: true }, (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.once('error', () => socket.destroy());
    socket.setTimeout(FIRST_BYTE_TIMEOUT_MS, () => socket.destroy());

    socket.once('data', (firstChunk) => {
      socket.setTimeout(0);
      socket.pause();
      if (firstChunk && firstChunk.length > 0) socket.unshift(firstChunk);
      const isTls = Boolean(firstChunk && firstChunk.length > 0 && firstChunk[0] === TLS_HANDSHAKE);
      if (isTls) {
        // TLS：TLSSocket 会自己接管读取，这里不能再 resume，
        // 否则原始字节会在握手完成前被读走（实测会导致握手卡死）。
        httpsServer.emit('connection', socket);
      } else {
        // 明文：http server 只挂监听、不 resume，必须由我们恢复流动。
        httpServer.emit('connection', socket);
        socket.resume();
      }
    });
    // pauseOnConnect 之后要先 resume 才会读到首个字节。
    socket.resume();
  });

  // 强制收尾：先断开所有连接，再关闭监听。
  // 不断开的话，keep-alive 连接会让 close 的回调一直不触发。
  // http/https server 只是被 emit('connection') 喂 socket，从未 listen，
  // 所以对它们调 close() 会抛 ERR_SERVER_NOT_RUNNING，这里不碰它们。
  server.closeAll = (callback) => {
    for (const socket of sockets) socket.destroy();
    sockets.clear();
    server.close(callback);
  };

  return server;
}
