#!/bin/sh
# Center 容器主进程：等 PostgreSQL 就绪再启动 Node。
#
# 拆成独立容器后，PG 由另一个容器提供，启动顺序不再有保证：
# Center 早起来会连不上库。这里先等（最多 120 秒），超时也继续启动，
# 让业务层报出真实错误，而不是把容器卡在启动阶段。

set -u

PG_HOST="${SAP_PG_HOST:-postgres}"
PG_PORT="${SAP_PG_PORT:-5432}"
PG_USER="${SAP_PG_USER:-sap}"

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

exec "$@"
