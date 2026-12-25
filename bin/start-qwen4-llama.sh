#!/usr/bin/env bash
set -euo pipefail

MODEL_PATH="${QWEN4_MODEL_PATH:-$HOME/models/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf}"
HOST="${QWEN4_LLAMA_HOST:-127.0.0.1}"
PORT="${QWEN4_LLAMA_PORT:-10103}"
ALIAS="${QWEN4_MODEL_ALIAS:-qwen4-35b-a3b-ud-q4_k_xl}"
LOG_DIR="${QWEN4_LOG_DIR:-$HOME/.local/state/qwen4-llama}"
LOG_FILE="${QWEN4_LOG_FILE:-${LOG_DIR}/llama-server.log}"
LLAMA_SERVER_BIN="${QWEN4_LLAMA_SERVER_BIN:-}"

if [ -z "$LLAMA_SERVER_BIN" ]; then
  if command -v llama-server >/dev/null 2>&1; then
    LLAMA_SERVER_BIN="$(command -v llama-server)"
  elif [ -x /opt/homebrew/bin/llama-server ]; then
    LLAMA_SERVER_BIN="/opt/homebrew/bin/llama-server"
  else
    echo "start-qwen4-llama: llama-server not found" >&2
    exit 1
  fi
fi

if [ ! -f "$MODEL_PATH" ]; then
  echo "start-qwen4-llama: model not found: ${MODEL_PATH}" >&2
  exit 1
fi

mkdir -p "$LOG_DIR"

exec "$LLAMA_SERVER_BIN" \
  -m "$MODEL_PATH" \
  --alias "$ALIAS" \
  --host "$HOST" \
  --port "$PORT" \
  -c 131072 \
  -ctk q8_0 \
  -ctv q8_0 \
  -fa on \
  -ngl all \
  -np 1 \
  --fit off \
  --jinja \
  --spec-type draft-mtp \
  --spec-draft-n-max 2 \
  --log-file "$LOG_FILE" \
  "$@"
