#!/bin/sh
# 启动容器内的 PostgreSQL（单容器方案）。
#
# 数据目录：$SAP_PGDATA（默认 /sap/pgdata，挂载到宿主机 D:\TzxProject\Dats\SAP\pgdata）
# 首次启动：initdb → 起服务 → 建角色/库 → 导入 initdb/sap.sql（已有的 1797 行数据）
# 后续启动：直接起服务，数据已在。
#
# 为什么用 pg_ctl 而不是 service：容器里没有 systemd，pg_ctl 是唯一可靠的方式。
# 为什么切到 postgres 用户：PG 拒绝以 root 身份运行，数据目录也必须归 postgres。

set -e

PGDATA="${SAP_PGDATA:-/sap/pgdata}"
PGUSER_NAME="${SAP_PG_USER:-sap}"
PGPASSWORD_VALUE="${SAP_PG_PASSWORD:-sap}"
PGDATABASE_NAME="${SAP_PG_DATABASE:-sap}"
PGPORT="${SAP_PG_PORT:-5432}"
INITDB_SQL="${SAP_PG_INIT_SQL:-/sap/initdb/sap.sql}"

# 镜像里可能同时存在多个版本的目录（16/17/19），但只有装了 server 的那个才有 initdb。
# 所以按「有 initdb」来选，而不是按版本号最大——否则会选到没有 server 的 19。
PGBIN=""
for candidate in /usr/lib/postgresql/*/bin; do
  if [ -x "$candidate/initdb" ]; then
    PGBIN="$candidate"
    break
  fi
done

if [ -z "$PGBIN" ]; then
  echo "[postgres] 找不到带 initdb 的 PostgreSQL（已扫描 /usr/lib/postgresql/*/bin）" >&2
  ls -d /usr/lib/postgresql/* 2>/dev/null >&2 || true
  exit 1
fi

echo "[postgres] 二进制：$PGBIN（$("$PGBIN/postgres" --version 2>/dev/null || echo unknown)）"

# 数据目录：必须归 postgres 且权限 0700（PG 强制要求）
mkdir -p "$PGDATA"
# chown -R 在 Windows bind mount 上实测要 26 秒（1.6 万个文件逐个改属主），
# 而属主通常本来就是对的。每次启动白跑这一遍是启动慢的第二大原因，
# 所以先看顶层属主，对了就跳过。
if [ "$(stat -c %U "$PGDATA" 2>/dev/null)" != "postgres" ]; then
  echo "[postgres] 修正 $PGDATA 属主…"
  chown -R postgres:postgres "$PGDATA" 2>/dev/null || true
fi
chmod 700 "$PGDATA" 2>/dev/null || true

# 日志目录（挂在宿主机，便于排查）
mkdir -p /sap/logs
chown -R postgres:postgres /sap/logs 2>/dev/null || true

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "[postgres] 首次初始化：$PGDATA"
  su postgres -s /bin/sh -c "\"$PGBIN/initdb\" -D \"$PGDATA\" -U \"$PGUSER_NAME\" --encoding=UTF8 --locale=C --auth-local=trust --auth-host=scram-sha-256"
fi

# 允许宿主机（Docker 网桥网关，如 172.20.0.1）连进来。
# 默认 initdb 只写 127.0.0.1/::1 与容器网段，宿主机的 db:doctor / db:migrate 会被拒。
# 内网自用，scram 密码认证足够；要收紧就把下面这行删掉。
HBA="$PGDATA/pg_hba.conf"
if [ -f "$HBA" ] && ! grep -q "^host all all 0.0.0.0/0" "$HBA"; then
  echo "[postgres] 追加 pg_hba：允许 0.0.0.0/0（scram-sha-256）"
  printf '\n# 允许宿主机访问（由 sap-start-postgres.sh 追加）\nhost all all 0.0.0.0/0 scram-sha-256\n' >> "$HBA"
  chown postgres:postgres "$HBA" 2>/dev/null || true
fi

echo "[postgres] 启动中…"
# 启动超时给足 900 秒：数据目录有几十 GB 时，PG 启动要做整目录 fsync，
# 实测超过 60 秒。原来 -t 60 会在这种机器上误报失败，容器直接退出、
# 又因 restart 策略反复重启，每次 fsync 都被打断，永远起不来。
su postgres -s /bin/sh -c "\"$PGBIN/pg_ctl\" -D \"$PGDATA\" -l /sap/logs/postgres.log -o '-c listen_addresses=0.0.0.0 -p $PGPORT -c max_connections=200' -w -t 900 start"

# 等就绪
i=0
while [ $i -lt 900 ]; do
  if "$PGBIN/pg_isready" -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER_NAME" >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 1
done

if ! "$PGBIN/pg_isready" -h 127.0.0.1 -p "$PGPORT" -U "$PGUSER_NAME" >/dev/null 2>&1; then
  echo "[postgres] 启动超时，日志尾部：" >&2
  tail -30 /sap/logs/postgres.log >&2 2>/dev/null || true
  exit 1
fi

echo "[postgres] 已就绪（127.0.0.1:$PGPORT）"

# 设置密码：initdb 用 --auth-host=scram-sha-256，但不会给超级用户设密码，
# 容器内 Center 走 TCP 连接时会被拒绝（password authentication failed）。
# 每次启动都执行一次，保证密码与环境变量一致（幂等）。
cat > /tmp/sap-setpw.sql <<EOF
ALTER USER "$PGUSER_NAME" WITH PASSWORD '$PGPASSWORD_VALUE';
EOF
chown postgres:postgres /tmp/sap-setpw.sql 2>/dev/null || true
su postgres -s /bin/sh -c "\"$PGBIN/psql\" -p $PGPORT -U \"$PGUSER_NAME\" -d postgres -q -f /tmp/sap-setpw.sql" \
  || echo "[postgres] 设置密码失败" >&2
rm -f /tmp/sap-setpw.sql

# 角色与数据库：initdb 已经建了 $PGUSER_NAME 作为超级用户，这里只保证库存在
if ! su postgres -s /bin/sh -c "\"$PGBIN/psql\" -p $PGPORT -U \"$PGUSER_NAME\" -tAc \"SELECT 1 FROM pg_database WHERE datname='$PGDATABASE_NAME'\"" | grep -q 1; then
  echo "[postgres] 创建数据库 $PGDATABASE_NAME"
  su postgres -s /bin/sh -c "\"$PGBIN/createdb\" -p $PGPORT -U \"$PGUSER_NAME\" \"$PGDATABASE_NAME\""
fi

# 首次导入：只在表还没建时做一次（避免每次重启都覆盖数据）
TABLE_COUNT=$(su postgres -s /bin/sh -c "\"$PGBIN/psql\" -p $PGPORT -U \"$PGUSER_NAME\" -d \"$PGDATABASE_NAME\" -tAc \"SELECT count(*) FROM pg_tables WHERE schemaname='public'\"" 2>/dev/null || echo 0)
if [ "$TABLE_COUNT" = "0" ] && [ -f "$INITDB_SQL" ]; then
  echo "[postgres] 导入初始数据：$INITDB_SQL"
  su postgres -s /bin/sh -c "\"$PGBIN/psql\" -v ON_ERROR_STOP=1 -p $PGPORT -U \"$PGUSER_NAME\" -d \"$PGDATABASE_NAME\" -f \"$INITDB_SQL\"" \
    || echo "[postgres] 导入有警告，继续启动（详见 /sap/logs/postgres.log）"
else
  echo "[postgres] 已有 $TABLE_COUNT 张表，跳过导入"
fi

# 扩展：向量检索（pgvector）。失败不阻塞启动——没有它只是 RAG 不可用。
su postgres -s /bin/sh -c "\"$PGBIN/psql\" -p $PGPORT -U \"$PGUSER_NAME\" -d \"$PGDATABASE_NAME\" -c 'CREATE EXTENSION IF NOT EXISTS vector'" \
  || echo "[postgres] pgvector 扩展不可用（RAG 检索将不可用）"

echo "[postgres] 就绪"

# 容器主进程模式（独立 PG 容器用）：初始化都做完后，前台运行 postgres。
#
# 为什么不用 pg_ctl：容器需要一个前台进程当 PID 1 收信号。pg_ctl 会把 PG
# 拉到后台然后自己退出，容器就跟着结束了。
# 用 exec 让 postgres 直接接管 PID 1，SIGTERM 原生被 PG 理解成「智能关闭」，
# 下次启动不需要 crash recovery。
if [ "${SAP_PG_FOREGROUND:-0}" = "1" ]; then
  # pg_ctl 起的那份先停掉，改由前台这份接管（同一条数据目录不能跑两个实例）
  su postgres -s /bin/sh -c "\"$PGBIN/pg_ctl\" -D \"$PGDATA\" -m fast -w -t 120 stop" >/dev/null 2>&1 || true
  echo "[postgres] 前台运行（PID 1）：$PGDATA"
  exec su postgres -s /bin/sh -c "exec \"$PGBIN/postgres\" -D \"$PGDATA\" -c listen_addresses=0.0.0.0 -p $PGPORT -c max_connections=200"
fi
