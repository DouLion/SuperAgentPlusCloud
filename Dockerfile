# syntax=docker/dockerfile:1
# SuperAgentPlusCloud 单容器镜像：Center（HTTP + SQLite）+ 已构建的 Web 面板 + MCP 工具进程。
# 阶段 1 只负责构建 web/（唯一使用第三方依赖的部分）；阶段 2 是运行镜像。
# 本地构建：docker build -t superagentplus-cloud:center .
# 运行：docker run --rm -p 8787:8787 -v sap-center-data:/data superagentplus-cloud:center

# ─── 阶段 1：构建前端 ───────────────────────────────────────────────────
FROM node:26-slim AS web-builder

WORKDIR /build/web

# 先只复制清单，命中构建缓存；web/ 是唯一有 package-lock.json 的包。
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY web/ ./
RUN npm run build

# ─── 阶段 2：运行镜像 ───────────────────────────────────────────────────
FROM node:26-slim

# 配置分两层：这三个环境变量是启动变量，其余全在数据库 settings 表里。
ENV NODE_ENV=production \
    SAP_CENTER_PORT=8787 \
    SAP_CENTER_HOST=0.0.0.0 \
    SAP_CENTER_DB=/data/center.db \
    SAP_WEB_DIST=/app/web/dist \
    DEBIAN_FRONTEND=noninteractive

WORKDIR /app

# 常用客户端与诊断工具预置好，agent 用 server_exec 直接调；缺的它自己 apt 装。
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
       curl ca-certificates gnupg apt-transport-https \
       iputils-ping netcat-openbsd dnsutils \
       default-mysql-client postgresql-client \
       unixodbc unixodbc-dev \
  && rm -rf /var/lib/apt/lists/*

# SQL Server 客户端（sqlcmd）：走微软源。装不上不影响镜像构建，agent 运行期也能自己装。
RUN set -eux; \
    curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft-prod.gpg; \
    echo "deb [arch=amd64,arm64,armhf signed-by=/usr/share/keyrings/microsoft-prod.gpg] https://packages.microsoft.com/debian/12/prod bookworm main" > /etc/apt/sources.list.d/mssql-release.list; \
    apt-get update; \
    ACCEPT_EULA=Y apt-get install -y --no-install-recommends mssql-tools2; \
    rm -rf /var/lib/apt/lists/*; \
    ln -sf /opt/mssql-tools2/bin/sqlcmd /usr/local/bin/sqlcmd || true

# 根 package.json 提供 `npm run center` 脚本；Center/Client 均为零依赖，无需 npm install。
COPY package.json ./
COPY center/ ./center/
COPY client/ ./client/
COPY mcp-center/ ./mcp-center/
COPY --from=web-builder /build/web/dist ./web/dist/

# 数据目录：SQLite 落在 /data，由命名卷持久化。
# /opt/agent 给 agent 自己装的东西（持久化，容器重建不丢）。
RUN mkdir -p /data /opt/agent

# 以 root 运行：agent 需要在容器里装客户端、改配置（内网部署；要收紧就改回 node 用户 + 预置全部客户端）。
USER root

EXPOSE 8787

# 健康检查：只用 Node 内置 fetch，不依赖 curl/wget。
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.SAP_CENTER_PORT||8787)+'/sap-cloud/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["npm", "run", "center"]