# syntax=docker/dockerfile:1
# SuperAgentPlusCloud 单容器镜像：Center（HTTP + SQLite，零第三方依赖）+ 已构建的 Web 面板。
# 阶段 1 只负责构建 web/（唯一使用第三方依赖的部分）；阶段 2 是运行镜像，不含构建工具链。
# 本地构建：docker build -t superagentplus-cloud:center .
# 运行：docker run --rm -p 8787:8787 -v sap-center-data:/data superagentplus-cloud:center

# ── 阶段 1：构建前端 ──────────────────────────────────────────────────
FROM node:26-slim AS web-builder

WORKDIR /build/web

# 先只复制清单，命中构建缓存；web/ 是唯一有 package-lock.json 的包。
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY web/ ./
RUN npm run build

# ── 阶段 2：运行镜像 ──────────────────────────────────────────────────
FROM node:26-slim

# Center 默认监听 127.0.0.1，容器内必须显式改为 0.0.0.0，否则端口映射不通。
ENV NODE_ENV=production \
    CENTER_PORT=8787 \
    CENTER_HOST=0.0.0.0 \
    SAP_WEB_DIST=/app/web/dist \
    CENTER_DB=/data/center.db \
    SAP_CONFIG_PATH=/data/config.json

WORKDIR /app

# 根 package.json 提供 `npm run center` 脚本；Center/Client 均为零依赖，无需 npm install。
COPY package.json ./
COPY center/ ./center/
COPY client/ ./client/
COPY --from=web-builder /build/web/dist ./web/dist/

# 数据目录：SQLite 与配置文件统一落在 /data，由命名卷持久化。
RUN mkdir -p /data \
  && chown -R node:node /app

USER node

EXPOSE 8787

# 健康检查：只用 Node 内置 fetch，不依赖 curl/wget（slim 镜像里没有）。
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.CENTER_PORT||8787)+'/sap-cloud/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["npm", "run", "center"]
