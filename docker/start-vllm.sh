#!/bin/sh
# 启动容器内的 vLLM 服务（ASR / embedding）。
#
# 模型目录：$SAP_MODELS（默认 /models，挂载到宿主机 D:\TzxProject\Dats\Models）
# Python 环境：/data/qwen3asr-venv（宿主机 D:\work\SuperAgentPlusCloud\data\qwen3asr-venv）
#
# 显存：默认给 30%（$SAP_VLLM_GPU_UTIL）。
# 之前用 0.9 会把 96 GB 显存吃到只剩 1 GB，同容器里的 PG / Node 就被挤掉了。
# 曾用过 0.10，但那只在「显存空着」时成立：宿主机上别的服务会先占掉一部分，
# 0.10 换算下来只有 9.8 GB，模型加载完不够规划 KV cache，直接
#   ValueError: No available memory for the cache blocks
# 30% ≈ 29 GB 留出余量，同时不挤掉同容器的 PG / Node。

set -u

MODEL_NAME="${SAP_ASR_MODEL:-Qwen3-ASR-1.7B}"
MODEL_PATH="${SAP_MODELS:-/models}/$MODEL_NAME"
VENV="${SAP_VLLM_VENV:-/data/qwen3asr-venv}"
GPU_UTIL="${SAP_VLLM_GPU_UTIL:-0.30}"
# 15 秒音频块用不到 65536；KV cache 按上下文长度预留，调小能省下大量显存
MAX_MODEL_LEN="${SAP_VLLM_MAX_MODEL_LEN:-16384}"
PORT="${SAP_VLLM_PORT:-8000}"
LOG="${SAP_VLLM_LOG:-/sap/logs/vllm.log}"

if [ ! -x "$VENV/bin/vllm" ]; then
  echo "[vllm] 跳过：找不到 $VENV/bin/vllm" >&2
  return 0 2>/dev/null || exit 0
fi

if [ ! -d "$MODEL_PATH" ]; then
  echo "[vllm] 跳过：模型目录不存在 $MODEL_PATH" >&2
  return 0 2>/dev/null || exit 0
fi

mkdir -p "$(dirname "$LOG")"

export CC=/usr/bin/gcc
export CXX=/usr/bin/g++
export CUDA_HOME=/usr/local/cuda
export PATH=/usr/local/cuda/bin:$PATH

echo "[vllm] 启动 $MODEL_NAME（显存占比 $GPU_UTIL，端口 $PORT）"
cd /data
# 用 setsid + nohup 让 vLLM 脱离当前 shell；dash 没有 disown，也不需要——
# setsid 已经让它独立于 entrypoint 的进程组，entrypoint 退出不会影响它。
setsid nohup "$VENV/bin/vllm" serve "$MODEL_PATH" \
  --served-model-name "$MODEL_NAME" \
  --host 0.0.0.0 --port "$PORT" \
  --gpu-memory-utilization "$GPU_UTIL" \
  --max-model-len "$MAX_MODEL_LEN" \
  --trust-remote-code \
  > "$LOG" 2>&1 < /dev/null &

echo "[vllm] 已拉起，日志：$LOG"
echo "[vllm] 健康检查：curl -s http://127.0.0.1:$PORT/health"
