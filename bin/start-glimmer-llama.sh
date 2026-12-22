#!/usr/bin/env bash
set -euo pipefail

MODEL_PATH="${GLIMMER_MODEL_PATH:-$HOME/models/Muse-Glimmer-1.5-30B-12.4G-DMix-IQ3_M.gguf}"
HOST="${GLIMMER_LLAMA_HOST:-127.0.0.1}"
PORT="${GLIMMER_LLAMA_PORT:-10102}"
ALIAS="${GLIMMER_MODEL_ALIAS:-muse-glimmer-1.5-dmix-iq3_m}"
LOG_DIR="${GLIMMER_LOG_DIR:-$HOME/.local/state/glimmer-llama}"
LOG_FILE="${GLIMMER_LOG_FILE:-${LOG_DIR}/llama-server.log}"
LLAMA_SERVER_BIN="${GLIMMER_LLAMA_SERVER_BIN:-}"

if [ -z "$LLAMA_SERVER_BIN" ]; then
  if command -v llama-server >/dev/null 2>&1; then
    LLAMA_SERVER_BIN="$(command -v llama-server)"
  elif [ -x /opt/homebrew/bin/llama-server ]; then
    LLAMA_SERVER_BIN="/opt/homebrew/bin/llama-server"
  else
    echo "start-glimmer-llama: llama-server not found" >&2
    exit 1
  fi
fi

if [ ! -f "$MODEL_PATH" ]; then
  echo "start-glimmer-llama: model not found: ${MODEL_PATH}" >&2
  exit 1
fi

DRAFT_PATH="${GLIMMER_DRAFT_PATH:-}"
if [ -z "$DRAFT_PATH" ]; then
  shopt -s nullglob
  draft_matches=("$HOME/.magnitude/models/hub/models--meta-models--Muse-Glimmer-1.5-30B-GGUF/snapshots"/*/dflash-Muse-Glimmer-1.5-30B-INT4-Q4_K.gguf)
  shopt -u nullglob
  if [ "${#draft_matches[@]}" -gt 0 ]; then
    DRAFT_PATH="${draft_matches[0]}"
  fi
fi

if [ -z "$DRAFT_PATH" ] || [ ! -f "$DRAFT_PATH" ]; then
  echo "start-glimmer-llama: draft model not found: ${DRAFT_PATH:-<unset>}" >&2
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
  --flash-attn on \
  -ngl all \
  -np 1 \
  --fit off \
  --model-draft "$DRAFT_PATH" \
  --spec-type draft-dflash2 \
  --spec-draft-n-max 7 \
  -ngld all \
  --no-reasoning-preserve \
  --reasoning-format deepseek \
  --reasoning-effort low \
  --log-file "$LOG_FILE" \
  "$@"
