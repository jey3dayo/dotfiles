#!/bin/sh
set -e

CONFIG_ROOT="${XDG_CONFIG_HOME:-$HOME/.config}"
ENV_FILE="$CONFIG_ROOT/.env"
ENV_KEYS="$CONFIG_ROOT/.env.keys"
ENV_LOCAL="$CONFIG_ROOT/.env.local"
OP_DOTENV_KEYS_VAULT="${OP_DOTENV_KEYS_VAULT:-Automation}"

# Check if .env exists
if [ ! -f "$ENV_FILE" ]; then
  echo "" >&2
  echo "❌ CRITICAL: $ENV_FILE not found" >&2
  echo "" >&2
  exit 1
fi

# Check if .env.keys exists
if [ ! -f "$ENV_KEYS" ]; then
  echo "" >&2
  echo "❌ CRITICAL: $ENV_KEYS not found" >&2
  echo "" >&2
  echo "Restore from 1Password:" >&2
  echo "  op document get \".env.keys | dotfiles\" --vault \"$OP_DOTENV_KEYS_VAULT\" --output \"$ENV_KEYS\"" >&2
  echo "  chmod 600 \"$ENV_KEYS\"" >&2
  echo "" >&2
  exit 1
fi

chmod 600 "$ENV_KEYS"

# Check if dotenvx is available
if ! command -v dotenvx >/dev/null 2>&1; then
  echo "" >&2
  echo "❌ CRITICAL: dotenvx not found" >&2
  echo "" >&2
  echo "Install with: mise install" >&2
  echo "" >&2
  exit 1
fi

# Update check: decrypt only if .env is newer than .env.local
if [ -f "$ENV_LOCAL" ]; then
  if [ "$ENV_FILE" -nt "$ENV_LOCAL" ]; then
    echo "Updating .env.local (detected changes in .env)..."
  else
    # .env.local is up-to-date
    exit 0
  fi
else
  echo "Generating .env.local for the first time..."
fi

# Decrypt .env to .env.local (use a process-specific temp file for atomicity)
# dotenvx はプロセス環境変数をファイルの復号値より優先するため、mise の env_file 注入
# (.env.local の旧値) を引き継ぐと古い値を書き戻してしまう。env -i + shim 迂回で実行する。
# dotenvx の wrapper は PATH 上の node を要るので、env -i の PATH へ node の場所を足す。
# decrypt が cwd の .env.keys に依存しないよう -fk で鍵ファイルを指定する。DOTENV_PRIVATE_KEY_PATH は鍵自体を受け取る。
DOTENVX_BIN="$(mise which dotenvx 2>/dev/null || command -v dotenvx)"
NODE_BIN="$(mise which node 2>/dev/null || command -v node || true)"
DECRYPT_PATH="${NODE_BIN:+$(dirname "$NODE_BIN"):}/opt/homebrew/bin:/usr/bin:/bin"
TEMP_FILE="$ENV_LOCAL.tmp.$$"
old_umask=$(umask)
umask 077
: >"$TEMP_FILE"
# Truncate can reuse a leftover path without rewriting mode; force 0600 before plaintext lands.
chmod 600 "$TEMP_FILE"
if env -i PATH="$DECRYPT_PATH" "$DOTENVX_BIN" decrypt -f "$ENV_FILE" -fk "$ENV_KEYS" --stdout >>"$TEMP_FILE" 2>/dev/null; then
  umask "$old_umask"
  mv "$TEMP_FILE" "$ENV_LOCAL"
  chmod 600 "$ENV_LOCAL"
  echo "✓ .env.local updated successfully"
else
  umask "$old_umask"
  rm -f "$TEMP_FILE"
  echo "" >&2
  echo "❌ CRITICAL: Failed to decrypt .env" >&2
  echo "" >&2
  echo "Check that .env.keys contains the correct private key." >&2
  echo "" >&2
  exit 1
fi
