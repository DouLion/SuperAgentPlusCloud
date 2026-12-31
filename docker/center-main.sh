#!/bin/sh
# center 容器主进程：等 PostgreSQL 就绪，然后交给 PM2 托管 sap-center 与 mcp-center。
#
# 为什么改成 PM2：以前这个容器只跑一个 `node center/bin/center.mjs`，
# 改一行代码就得 docker restart，把 MCP 连接和正在跑的会话全断。
# 现在容器是常驻底座，业务进程由 PM2 管：改代码 `pm2 reload sap-center`，容器不动。
#
# 注意：这里必须 exec，pm2-runtime 才能成为 PID 1 并接管信号（TERM 才能优雅退出）。

set -u

PG_HOST="${SAP_PG_HOST:-postgres}"
PG_PORT="${SAP_PG_PORT:-5432}"
PG_USER="${SAP_PG_USER:-sap}"
ECOSYSTEM="${SAP_PM2_ECOSYSTEM:-/app/docker/ecosystem.config.cjs}"

i=0
while [ "$i" -lt 120 ]; do
  if pg_isready -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" >/dev/null 2>&1; then
    echo "[center] PostgreSQL 就绪（$PG_HOST:$PG_PORT）"
    break
  fi
  i=$((i + 1))
  sleep 1
done

if [ "$i" -ge 120 ]; then
  echo "[center] 等待 PostgreSQL 超时（$PG_HOST:$PG_PORT），继续启动" >&2
fi

mkdir -p /sap/logs

echo "[center] 由 PM2 启动 sap-center 与 mcp-center（$ECOSYSTEM）"
exec pm2-runtime start "$ECOSYSTEM"
