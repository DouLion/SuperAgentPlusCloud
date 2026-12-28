#!/bin/sh
# 容器入口：SSH 密钥 → PostgreSQL → vLLM → Node（前台）
#
# 启动顺序有依赖：Center 启动时就要连 PG，所以 PG 必须先就绪。
# vLLM 启动慢（要加载模型），放后台并行，不阻塞 Center。
#
# 三个服务：
#   PostgreSQL  :5432  数据 /sap/pgdata（宿主机 D:\TzxProject\Dats\SAP\pgdata）
#   vLLM        :8000  模型 /models（宿主机 D:\TzxProject\Dats\Models）
#   Center      :8787  代码 /app（宿主机 D:\work\SuperAgentPlusCloud）
#
# 日志都在 /sap/logs/ 下（宿主机 D:\TzxProject\Dats\SAP\logs）。

set -e

KEYS_SRC="${SAP_SSH_KEYS_SRC:-/opt/agent-keys}"
KEYS_DST="${SAP_SSH_KEYS_DST:-/root/.ssh}"

if [ -d "$KEYS_SRC" ]; then
  mkdir -p "$KEYS_DST"
  cp -f "$KEYS_SRC"/* "$KEYS_DST"/ 2>/dev/null || true
  chmod 700 "$KEYS_DST" 2>/dev/null || true
  chmod 600 "$KEYS_DST"/id_* 2>/dev/null || true
  chmod 644 "$KEYS_DST"/*.pub "$KEYS_DST"/known_hosts 2>/dev/null || true
fi

mkdir -p /sap/logs

# 1) PostgreSQL：必须先就绪，Center 启动时要连它
if [ "${SAP_PG_AUTOSTART:-1}" = "1" ]; then
  echo "[entrypoint] 启动 PostgreSQL…"
  if ! /usr/local/bin/sap-start-postgres.sh; then
    # PG 起不来 Center 也连不上库，直接失败退出，让容器重启并暴露真实原因
    # （比让 Center 抛 ECONNREFUSED 更容易排查）。
    echo "[entrypoint] PostgreSQL 启动失败，终止启动" >&2
    exit 1
  fi
fi

# 2) vLLM：后台并行，不阻塞
if [ "${SAP_VLLM_AUTOSTART:-1}" = "1" ]; then
  echo "[entrypoint] 启动 vLLM…"
  /usr/local/bin/sap-start-vllm.sh || echo "[entrypoint] vLLM 启动失败（不影响 Center）" >&2
fi

# 3) 优雅退出：容器 stop 时先关 Center、再关 PG 和 vLLM
#
# 为什么必须手动关：PG 由 pg_ctl 拉到后台，不属于 entrypoint 的进程组。
# 容器收到 SIGTERM 时如果直接 exec 前台进程、没人管 PG，它会被 Docker 直接杀掉，
# 下次启动就认定「非正常关闭」，要做整目录 fsync —— 实测这台机器上要 40 秒以上，
# 表现就是每次重启都要等一分钟，还常常撞上启动超时。
# 正常关闭后启动是「干净启动」，不需要 recovery，几秒就能就绪。
shutdown() {
  echo "[entrypoint] 收到停止信号，关 Center…" >&2
  if [ -n "$CENTER_PID" ]; then
    kill -TERM "$CENTER_PID" 2>/dev/null || true
    wait "$CENTER_PID" 2>/dev/null || true
  fi
  echo "[entrypoint] 关 PostgreSQL…" >&2
  su postgres -s /bin/sh -c "/usr/lib/postgresql/16/bin/pg_ctl -D ${SAP_PGDATA:-/sap/pgdata} -m fast -w -t 120 stop" || true
  echo "[entrypoint] 关 vLLM…" >&2
  pkill -f 'vllm serve' 2>/dev/null || true
  exit 0
}
trap shutdown TERM INT

# 4) Center：后台跑、主进程 wait。
# 不能 exec：exec 会替换掉这个 shell，信号就传不到 trap 里了。
echo "[entrypoint] 启动 Center：$*"
"$@" &
CENTER_PID=$!
wait "$CENTER_PID"
