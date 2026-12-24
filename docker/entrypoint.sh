#!/bin/sh
# 容器入口：把只读挂载进来的 SSH 密钥复制到可写位置并修正权限。
#
# 为什么需要：宿主机目录挂进来是 0777，ssh 拒绝使用「权限过于开放」的私钥。
# 挂载点保持只读（密钥不出宿主机），运行时复制一份带正确权限的副本给 ssh 用。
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

# vLLM（Qwen3-ASR）服务：安装过就随容器启动自动拉起（/data 是挂载的，脚本存在）
if [ -f /data/start_qwen3asr.sh ]; then
  bash /data/start_qwen3asr.sh >/dev/null 2>&1 &
fi

exec "$@"
