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

# 3) Center：前台运行，容器主进程
echo "[entrypoint] 启动 Center：$*"
exec "$@"
