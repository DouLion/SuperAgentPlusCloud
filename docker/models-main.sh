#!/bin/sh
# 模型服务容器的主进程：按清单启动多个 vLLM，前台等待。
#
# 为什么不放在 Center 容器里：
#   Center 重启（改代码、发版）不该影响推理服务，否则每次发版 ASR 都要重新
#   加载模型好几分钟。拆开后 Center 重启对模型无感。
#
# 显存预算 50 GB（卡上总量约 98 GB），按模型实际占用分配：
#   Qwen3-ASR-1.7B   40 GB（占比 0.40）
#     · 权重 4.4 GB，其余留给 KV cache
#     · 实测 0.10（9.8 GB）不够：max-model-len 16384 需要 1.75 GB KV cache，
#       但 0.10 只留出 0.71 GB，直接报 "available KV cache memory" 起不来
#   余下约 10 GB 给后续的 embedding / reranker
# 加新模型时注意：所有模型的占比之和不要超过 0.51（≈50 GB / 98 GB）
#
# 加新模型：在下面 start_model 调用那里追加一行即可，格式：
#   start_model "服务名" 端口 显存占比 模型目录名
# 占比是相对**总显存**的比例（vLLM 只认比例）：
#   10 GB ≈ 0.10、5 GB ≈ 0.05（以 98 GB 卡为准，换卡按比例换算）

set -u

MODELS_DIR="${SAP_MODELS:-/models}"
LOG_DIR="${SAP_MODEL_LOG_DIR:-/sap/logs/models}"
MAX_MODEL_LEN="${SAP_MODEL_MAX_LEN:-16384}"
# vLLM 装在虚拟环境里，不在 PATH 上（镜像里没有 pip install vllm）
VLLM_BIN="${SAP_VLLM_BIN:-/data/qwen3asr-venv/bin/vllm}"

if [ ! -x "$VLLM_BIN" ]; then
  echo "[models] 找不到 $VLLM_BIN" >&2
  exit 1
fi

mkdir -p "$LOG_DIR"

start_model() {
  name="$1"
  port="$2"
  util="$3"
  dir="$4"
  # 第 5 个参数可选：该模型自己的上下文上限（默认用全局 MAX_MODEL_LEN）。
  # bge 系列 max_position_embeddings=8192，传 16384 会被 vLLM 直接拒。
  max_len="${5:-$MAX_MODEL_LEN}"
  path="$MODELS_DIR/$dir"

  if [ ! -d "$path" ]; then
    echo "[models] 跳过 $name：模型目录不存在 $path" >&2
    return 0
  fi

  echo "[models] 启动 $name（端口 $port，显存占比 $util，上下文 $max_len）"
  "$VLLM_BIN" serve "$path" \
    --served-model-name "$name" \
    --host 0.0.0.0 --port "$port" \
    --gpu-memory-utilization "$util" \
    --max-model-len "$max_len" \
    --trust-remote-code \
    > "$LOG_DIR/$name.log" 2>&1 &
  pid=$!
  echo "[models] $name 已拉起（PID $pid），日志 $LOG_DIR/$name.log"
}

# ── 模型清单：要加模型就在这里追加 ─────────────────────────────────────
start_model "Qwen3-ASR-1.7B" 8000 0.40 "Qwen3-ASR-1.7B"
start_model "bge-m3"        8001 0.05 "bge-m3" 8192
start_model "bge-reranker"  8002 0.03 "bge-reranker-v2-m3" 8192

# 至少得起来一个，否则这个容器没有存在意义。
# 刚 fork 出来的进程需要几毫秒才出现在 ps 里，等一下再数，避免误报。
sleep 2
started=$(ps -eo args 2>/dev/null | grep -c '[v]llm serve' || true)
if [ "${started:-0}" -eq 0 ]; then
  echo "[models] 没有任何模型启动成功（检查 $MODELS_DIR 与 VLLM_BIN=$VLLM_BIN）" >&2
fi

# ── 前台等待：收到 SIGTERM 转发给所有 vLLM，让它们正常保存状态 ─────────
term_handler() {
  echo "[models] 收到停止信号，关闭推理进程…" >&2
  pkill -TERM -f 'vllm serve' 2>/dev/null || true
  sleep 3
  pkill -KILL -f 'vllm serve' 2>/dev/null || true
  exit 0
}
trap term_handler TERM INT

# 主循环：定期确认子进程还活着，全挂了也把容器留住便于排查
dead=0
while :; do
  sleep 10
  alive=$(ps -eo args 2>/dev/null | grep -c '[v]llm serve' || true)
  if [ "${alive:-0}" -eq 0 ] && [ "$dead" -eq 0 ]; then
    echo "[models] 所有推理进程都已退出，容器继续存活便于排查" >&2
    dead=1
  fi
done
