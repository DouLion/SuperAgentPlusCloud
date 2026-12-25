# HTTPS 与录音

## 1. 为什么必须有 HTTPS

录音功能（会议记录、看板娘语音）用浏览器的 `navigator.mediaDevices.getUserMedia()`。浏览器只在**安全上下文**里允许调用它：

| 访问方式 | 安全上下文 | 麦克风 |
|---|---|---|
| `http://localhost:8787` | ✅ 是（localhost 例外） | ✅ 可用 |
| `http://127.0.0.1:8787` | ✅ 是 | ✅ 可用 |
| `http://192.168.0.7:8787` | ❌ 否 | ❌ **被拒绝** |
| `http://sap.example.com` | ❌ 否 | ❌ **被拒绝** |
| `https://192.168.0.7:8787` | ✅ 是 | ✅ 可用 |

也就是说：**只要不是在本机用 localhost 访问，就必须上 HTTPS**，否则录音按钮点了没反应，或者直接报 `NotAllowedError`。

## 2. 方案：mkcert + 单端口双协议

### mkcert

[mkcert](https://github.com/FiloSottile/mkcert) 生成本地受信任的证书：

- 它先建一个**本地 CA**，装进系统信任库（Windows 证书库 + Java 信任库）
- 再用这个 CA 签发证书，浏览器认为是可信证书，不会弹警告

比自签证书好的地方：自签证书浏览器不认，每次都要点「继续访问」，而 `getUserMedia` 在不信任的证书下仍然会被拒绝。

### 单端口双协议 + 明文只留本机

**只有一个端口：8787。**

| 谁 | 地址 | 结果 |
|---|---|---|
| 浏览器（局域网 IP / 域名） | `https://192.168.0.7:8787` | ✅ 正常 |
| 浏览器（局域网 IP / 域名） | `http://192.168.0.7:8787` | ➡️ **301 跳到 https** |
| 浏览器（本机 localhost） | `http://localhost:8787` | ✅ 正常（localhost 本身就是安全上下文） |
| 本机脚本 / MCP / 健康检查 | `http://127.0.0.1:8787` | ✅ 正常，不用改配置 |

两层机制：

1. **分流**（`center/src/http/connection-server.mjs`）：`net` 层偷看第一个字节，`0x16`（TLS handshake）交给 https server，其余交给 http server。
2. **明文管控**（`center/src/http/server.mjs` 的 `isLoopbackAddress` / `isLocalHostHeader`）：启用了 HTTPS 时，明文请求若不是本机发的，直接 301 到 `https://` 同地址。

```text
                        ┌─ 0x16 → https server ─────────────┐
浏览器 https://HOST:8787 ┤                                   ├→ 同一套路由
浏览器  http://HOST:8787 └─ 其它 → http server → 301 → https ┤  + 同一个数据库
脚本    http://127.0.0.1:8787 ────────────────► 直接放行 ────┘
```

**为什么不能只看源地址**：容器里端口是通过 Docker 映射进来的，源地址会被改写成网桥网关（`172.x.x.1`），`127.0.0.1` 的判断会失效，连健康检查都会被重定向。所以要同时看 `Host` 头——脚本、MCP、健康检查都用 `127.0.0.1` / `localhost`，Host 就是本机名。

## 3. 一次性设置

```powershell
npm run certs
```

它会：

1. 检查 `mkcert`（没装就用 winget 装）
2. `mkcert -install` 把本地 CA 装进信任库（**只需一次**，会弹 UAC）
3. 为 `localhost`、`127.0.0.1`、`::1` 和**本机所有局域网 IP** 生成证书到 `certs/`

生成结果：

```
certs/
├── center.crt        # 证书
├── center-key.pem    # 私钥
└── rootCA.pem        # 根证书（Firefox 需要手动导入）
```

想给域名或其他 IP 用，加参数：

```powershell
pwsh -File scripts/mkcert-setup.ps1 -ExtraHosts "sap.example.com","10.0.0.5"
```

## 4. 使用

重启 Center 后自动启用：

```powershell
docker compose restart center
# 或本机：npm run center
```

启动日志会打印：

```
Center 已启动：https://0.0.0.0:8787
HTTPS 已启用：https://localhost:8787（证书目录 /app/certs）
同一端口也接受 http://localhost:8787（本机脚本、健康检查用）
录音需要安全上下文：浏览器请用 https:// 地址访问，或 localhost
```

然后访问：

```
https://localhost:8787/sap-cloud/
https://192.168.0.7:8787/sap-cloud/     ← 局域网其它设备用这个，录音可用
```

## 5. 浏览器差异

| 浏览器 | 是否需要额外操作 |
|---|---|
| Chrome / Edge | 不用。用 Windows 证书库，`mkcert -install` 后立刻生效 |
| Firefox | **需要**。它用自己的证书库：设置 → 隐私与安全 → 证书 → 查看证书 → 证书颁发机构 → 导入 → 选 `certs/rootCA.pem` |
| 手机（iOS/Android） | 需要把 `rootCA.pem` 装到设备上并设为信任（iOS 还要在「证书信任设置」里打开） |

## 6. 配置项

| 变量 | 默认 | 说明 |
|---|---|---|
| `SAP_CENTER_TLS_DIR` | `<仓库根>/certs` | 证书目录，需含 `center.crt` 与 `center-key.pem` |
| `SAP_CENTER_HTTPS` | 自动 | 设为 `0` / `false` / `off` / `no` 可强制只用 HTTP |
| `SAP_CENTER_PORT` | `8787` | 唯一监听端口（HTTP 与 HTTPS 共用） |

**证书缺失时不会报错**：只要 `center.crt` 或 `center-key.pem` 缺一个，Center 就退回纯 HTTP，并在日志里说明原因。这样新机器没生成证书也能正常启动。

## 7. 安全提醒

- `certs/` 已在 `.gitignore` 里，**私钥绝不入库**
- `rootCA.pem` 是本机 CA 的根证书。谁拿到它，谁就能为你的机器签发任意域名的可信证书。**不要提交、不要外发**
- 这套证书只适合内网/开发环境。对外发布请用正式证书（Let's Encrypt 等）
- 证书有效期到 2029-03-25，过期后重跑 `npm run certs`

## 8. 排错

**录音按钮没反应 / 报 `NotAllowedError`**

1. 确认地址栏是 `https://` 且是锁头，不是「不安全」
2. 确认用的不是局域网 IP + HTTP
3. Firefox 用户：确认导入了 `rootCA.pem`

**地址栏显示「不安全」或证书错误**

- Chrome/Edge：确认 `mkcert -install` 执行过（会弹 UAC，要点「是」）
- 换了网卡/IP 后：证书里没有新 IP，重跑 `npm run certs`
- 证书过期：重跑 `npm run certs`

**Center 日志显示「HTTPS 未启用」**

- 看日志里的原因（缺哪个文件）
- 确认 `certs/center.crt` 与 `certs/center-key.pem` 都在
- 容器部署时确认 `certs` 挂载进去了（`docker compose config` 能看到 `source: .../certs`）

**验证证书链**

```powershell
# 用 mkcert 的 CA 校验，authorized 应为 true
node -e "const https=require('https'),fs=require('fs');https.get({host:'127.0.0.1',port:8787,path:'/sap-cloud/api/healthz',ca:fs.readFileSync('certs/rootCA.pem'),servername:'localhost'},r=>{console.log(r.statusCode);r.resume()})"
```

> 注意：Node.js 默认**不用** Windows 证书库（它用自己的 CA 列表），所以 Node 脚本要显式传 `ca`。浏览器会用系统证书库，不需要额外参数。

**为什么内部调用还在用 http？**

因为单端口同时接受两种协议，而且明文只对本机放行。`http://127.0.0.1:8787` 与 `https://127.0.0.1:8787` 打到同一个 Center 实例、同一个数据库，只是有没有 TLS 的区别。本机回环上的明文流量不出机器，可以接受；局域网 IP / 域名的明文会被 301 到 https。

**用 http 打开局域网地址会怎样？**

会自动跳到 https，地址栏最后是 `https://...`。如果没跳，检查 Center 日志里 HTTPS 是否启用（`HTTPS 已启用：https://...`），以及 `certs/` 是否挂进容器。

## 9. 相关文件

| 文件 | 作用 |
|---|---|
| `scripts/mkcert-setup.ps1` | 安装 mkcert、装 CA、生成证书 |
| `center/src/http/tls.mjs` | TLS 配置解析（路径、启用条件、降级原因） |
| `center/src/http/connection-server.mjs` | 单端口同时接受 HTTP 与 HTTPS |
| `center/src/http/server.mjs` | `createServer(db, { tls })` |
| `center/bin/center.mjs` | 启动与日志 |
| `center/test/tls.test.mjs` | TLS 配置解析测试（7 个） |
| `center/test/connection-server.test.mjs` | 单端口双协议测试（3 个，需要 mkcert） |
