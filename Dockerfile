# syntax=docker/dockerfile:1
# SuperAgentPlusCloud 运行环境镜像。
#
# **镜像里不放代码、不放数据**——只提供运行环境（Node / Python / 数据库驱动 / 诊断客户端）。
# 代码与数据通过 docker-compose 的 bind mount 从宿主机挂进来，改代码不用重新构建镜像。
# 这是部署实际业务服务的习惯：镜像 = 环境，宿主机 = 代码 + 数据。
#
# 构建：docker compose build
# 运行：docker compose up -d

FROM node:26-slim

# 启动只认这三个环境变量；其余配置在数据库 settings 表里。
# SAP_AGENT_ROOT 是 agent 写脚本的地方（挂载的可写卷），不要指向只读的代码目录。
ENV NODE_ENV=production \
    SAP_CENTER_PORT=8787 \
    SAP_CENTER_HOST=0.0.0.0 \
    SAP_CENTER_DB=/data/center.db \
    SAP_WEB_DIST=/app/web/dist \
    SAP_AGENT_ROOT=/opt/agent \
    DEBIAN_FRONTEND=noninteractive

WORKDIR /app

# 运行环境：诊断客户端 + Python 数据库驱动。
# agent 用 server_run_script 写脚本连库，不依赖各家的 CLI 客户端。
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
       curl ca-certificates gnupg apt-transport-https \
       iputils-ping netcat-openbsd dnsutils \
       git openssh-client \
       build-essential \
       default-mysql-client postgresql-client \
       unixodbc unixodbc-dev \
       python3 python3-pip python3-venv python3-dev \
  && rm -rf /var/lib/apt/lists/*

RUN pip3 install --no-cache-dir --break-system-packages \
      pymssql pymysql psycopg2-binary sqlalchemy pandas openpyxl

# Node 依赖：pg / mysql2 等。镜像里先装一份，容器起来后会被宿主机 ./node_modules 覆盖
# （compose 里 bind mount），两边版本由同一份 package-lock.json 决定。
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 代码与数据由 docker-compose 挂载，镜像里不留副本。
# 需要 root：agent 要在容器里装客户端、改配置（内网部署；要收紧就改回 node 用户 + 预置全部客户端）。
USER root

# 入口脚本：把只读挂载的 SSH 密钥复制到可写位置并修正权限（挂进来是 0777，ssh 会拒绝）
COPY docker/entrypoint.sh /usr/local/bin/sap-entrypoint.sh
RUN chmod +x /usr/local/bin/sap-entrypoint.sh

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.SAP_CENTER_PORT||8787)+'/sap-cloud/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["/usr/local/bin/sap-entrypoint.sh"]
CMD ["node", "center/bin/center.mjs"]
