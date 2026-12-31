# syntax=docker/dockerfile:1
# SuperAgentPlusCloud 运行环境镜像。
#
# **镜像里不放代码、不放数据**——只提供运行环境（Node / PostgreSQL / Python / 诊断客户端）。
# 代码与数据通过 docker-compose 的 bind mount 从宿主机挂进来，改代码不用重新构建镜像。
# 这是部署实际业务服务的习惯：镜像 = 环境，宿主机 = 代码 + 数据。
#
# 单容器跑三件事（见 docker/start-*.sh）：
#   · Center      Node :8787
#   · PostgreSQL  :5432（数据挂 D:\TzxProject\Dats\SAP\pgdata）
#   · vLLM        :8000（ASR / embedding，模型挂 D:\TzxProject\Dats\Models）
#
# 构建：docker compose build
# 运行：docker compose up -d

FROM node:26-slim

# 启动只认这几个环境变量；其余配置在数据库 settings 表里。
# SAP_AGENT_ROOT 是 agent 写脚本的地方（挂载的可写卷），不要指向只读的代码目录。
ENV NODE_ENV=production \
    SAP_CENTER_PORT=8787 \
    SAP_CENTER_HOST=0.0.0.0 \
    SAP_CENTER_DB=postgres://sap:sap@127.0.0.1:5432/sap \
    SAP_WEB_DIST=/app/web/dist \
    SAP_AGENT_ROOT=/opt/agent \
    SAP_DATA_ROOT=/sap \
    SAP_PGDATA=/sap/pgdata \
    SAP_PG_USER=sap \
    SAP_PG_PASSWORD=sap \
    SAP_PG_DATABASE=sap \
    SAP_VLLM_GPU_UTIL=0.10 \
    DEBIAN_FRONTEND=noninteractive \
    LC_ALL=C.UTF-8 \
    LANG=C.UTF-8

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

# PostgreSQL 16 服务端 + pgvector（向量检索扩展）。
# pgvector 需要对着本机的 pg_config 编译，所以先装 PG 再装扩展。
# 基础镜像是 Debian 13 (trixie)，所以源用 trixie-pgdg。
# postgresql-server-dev-16 提供 postgres.h（pgvector 编译必需），
# clang-19/llvm-19 是给 PG 的 LLVM bitcode 用的（pgxs 会生成 .bc 文件）。
RUN mkdir -p /usr/share/keyrings \
  && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc \
       -o /usr/share/keyrings/pgdg.asc \
  && echo "deb [signed-by=/usr/share/keyrings/pgdg.asc] http://apt.postgresql.org/pub/repos/apt trixie-pgdg main" \
       > /etc/apt/sources.list.d/pgdg.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends \
       postgresql-16 \
       postgresql-server-dev-16 \
       clang-19 llvm-19 \
  && rm -rf /var/lib/apt/lists/*

# pgvector：向量列 + HNSW/IVFFlat 索引，RAG 检索的基础。
# 显式指定 PG_CONFIG，避免多版本时 make 找错（例如误用系统自带的 pg_config）。
RUN curl -fsSL https://github.com/pgvector/pgvector/archive/refs/tags/v0.8.0.tar.gz \
      -o /tmp/pgvector.tar.gz \
  && mkdir -p /tmp/pgvector \
  && tar -xzf /tmp/pgvector.tar.gz -C /tmp/pgvector --strip-components=1 \
  && make -C /tmp/pgvector -j"$(nproc)" PG_CONFIG=/usr/lib/postgresql/16/bin/pg_config \
  && make -C /tmp/pgvector install PG_CONFIG=/usr/lib/postgresql/16/bin/pg_config \
  && rm -rf /tmp/pgvector /tmp/pgvector.tar.gz

RUN pip3 install --no-cache-dir --break-system-packages \
      pymssql pymysql psycopg2-binary sqlalchemy pandas openpyxl

# Node 依赖：pg / mysql2 等。镜像里先装一份，容器起来后会被宿主机 ./node_modules 覆盖
# （compose 里 bind mount），两边版本由同一份 package-lock.json 决定。
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# PM2：容器是常驻底座，业务进程由它管。
# 用 pm2-runtime（PM2 的容器模式）：前台运行、日志直接进 docker logs、信号能传到子进程，
# 不需要额外的 supervise 脚本。
RUN npm install -g pm2@5.4.3 --no-audit --no-fund

# 代码与数据由 docker-compose 挂载，镜像里不留副本。
# 需要 root：agent 要在容器里装客户端、改配置（内网部署；要收紧就改回 node 用户 + 预置全部客户端）。
USER root

# 入口脚本：把只读挂载的 SSH 密钥复制到可写位置并修正权限（挂进来是 0777，ssh 会拒绝）
# 启动脚本：postgres / models 各一份主进程；center 容器由 PM2 托管 sap-center + mcp-center
COPY docker/entrypoint.sh /usr/local/bin/sap-entrypoint.sh
COPY docker/start-postgres.sh /usr/local/bin/sap-start-postgres.sh
COPY docker/start-vllm.sh /usr/local/bin/sap-start-vllm.sh
COPY docker/models-main.sh /usr/local/bin/sap-models-main.sh
COPY docker/center-main.sh /usr/local/bin/sap-center-main.sh
COPY docker/ecosystem.config.cjs /app/docker/ecosystem.config.cjs
RUN chmod +x /usr/local/bin/sap-entrypoint.sh \
             /usr/local/bin/sap-start-postgres.sh \
             /usr/local/bin/sap-start-vllm.sh \
             /usr/local/bin/sap-models-main.sh \
             /usr/local/bin/sap-center-main.sh

EXPOSE 8787
EXPOSE 8788
EXPOSE 5432
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["sh", "-c", "pg_isready -U \"$SAP_PG_USER\" -d \"$SAP_PG_DATABASE\" >/dev/null 2>&1 && node -e \"fetch('http://127.0.0.1:'+(process.env.SAP_CENTER_PORT||8787)+'/sap-cloud/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]

ENTRYPOINT ["/usr/local/bin/sap-entrypoint.sh"]
CMD ["node", "center/bin/center.mjs"]
