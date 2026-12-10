#!/bin/sh
# mise 管理ツールを毎日自動更新する LaunchAgent（dev.mise.mise-auto-upgrade）の本体。
# - minimum_release_age（1d）は mise 側の設定をそのまま尊重する（mise upgrade が適用）。
# - patch / minor の更新だけを 1 ツールずつ適用する。
# - 破壊的変更の可能性がある更新（major、0.x の minor、判定できない版）は適用せず、
#   macOS 通知で「ツール 現在→新」を知らせて本人の判断を待つ（同じ候補は再通知しない）。
# - 失敗したら通知する。正常に更新できたときは通知しない（ログのみ）。
# 対話シェルの初期化（zsh + mise activate）には依存しない。
set -u

# shell/env.sh と同じ保存先（未設定だと mise 既定の ~/.local/share/mise を見てしまう）
: "${MISE_DATA_DIR:=$HOME/.mise}"
: "${MISE_CACHE_DIR:=$MISE_DATA_DIR/cache}"
export MISE_DATA_DIR MISE_CACHE_DIR
# jq などの mise 管理ツールを shim で引けるようにする
PATH="$MISE_DATA_DIR/shims:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export PATH
# GUI 向けと同じ環境トークン（mise/config.macos.toml の codex-gui-path を参照）
: "${MISE_ENV:=macos,bun,interactive,dev,dev-posix}"
export MISE_ENV
MISE_YES=1
export MISE_YES

MISE_BIN="${MISE_AUTO_UPGRADE_MISE:-$HOME/.local/bin/mise}"
NOTIFY_BIN="${MISE_AUTO_UPGRADE_NOTIFY:-/usr/bin/osascript}"
LOG_FILE="${MISE_AUTO_UPGRADE_LOG:-$HOME/Library/Logs/mise-auto-upgrade.log}"
STATE_DIR="${MISE_AUTO_UPGRADE_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/mise-auto-upgrade}"
MAX_LOG_BYTES="${MISE_AUTO_UPGRADE_MAX_LOG_BYTES:-1048576}"
PENDING_FILE="$STATE_DIR/pending.txt"

# 判定: safe（自動で上げる）/ breaking（major・0.x minor）/ unknown（数字で比べられない）
classify() {
  cur=${1#v}
  new=${2#v}
  cur_major=${cur%%.*}
  new_major=${new%%.*}
  case "$cur_major" in '' | *[!0-9]*)
    echo unknown
    return
    ;;
  esac
  case "$new_major" in '' | *[!0-9]*)
    echo unknown
    return
    ;;
  esac
  if [ "$cur_major" -ne "$new_major" ]; then
    echo breaking
    return
  fi
  if [ "$cur_major" -ne 0 ]; then
    echo safe
    return
  fi
  cur_minor=""
  new_minor=""
  case "$cur" in *.*) cur_minor=${cur#*.} cur_minor=${cur_minor%%[!0-9]*} ;; esac
  case "$new" in *.*) new_minor=${new#*.} new_minor=${new_minor%%[!0-9]*} ;; esac
  if [ -z "$cur_minor" ] || [ -z "$new_minor" ]; then
    echo unknown
  elif [ "$cur_minor" -ne "$new_minor" ]; then
    echo breaking
  else
    echo safe
  fi
}

log() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

notify() {
  # 引数で渡して AppleScript への文字列埋め込み（クォート崩れ）を避ける
  if ! "$NOTIFY_BIN" -e 'on run argv' -e 'display notification (item 1 of argv) with title (item 2 of argv)' -e 'end run' "$2" "$1" >/dev/null 2>&1; then
    log "通知に失敗しました: $1"
    return 1
  fi
}

if [ "${1:-}" = "--classify" ]; then
  classify "$2" "$3"
  exit 0
fi

mkdir -p "$(dirname "$LOG_FILE")" "$STATE_DIR"
if [ -f "$LOG_FILE" ] && [ "$(wc -c <"$LOG_FILE")" -gt "$MAX_LOG_BYTES" ]; then
  mv -f "$LOG_FILE" "$LOG_FILE.1"
fi
exec >>"$LOG_FILE" 2>&1

log "start (mise: $MISE_BIN, MISE_ENV=$MISE_ENV)"
cd "$HOME" || exit 1

if ! command -v jq >/dev/null 2>&1; then
  log "jq が見つかりません"
  notify "mise 自動更新に失敗" "jq が見つかりません"
  exit 1
fi

if ! outdated_json=$("$MISE_BIN" outdated --json); then
  log "mise outdated に失敗しました"
  notify "mise 自動更新に失敗" "mise outdated が失敗しました（ログ: ${LOG_FILE}）"
  exit 1
fi

if ! rows=$(printf '%s' "$outdated_json" | jq -r 'to_entries[] | [(.value.name // .key), (.value.current // ""), (.value.latest // "")] | @tsv'); then
  log "mise outdated の JSON を読めませんでした"
  notify "mise 自動更新に失敗" "mise outdated の出力を読めませんでした（ログ: ${LOG_FILE}）"
  exit 1
fi

tab=$(printf '\t')
upgraded=""
failed=""
pending=""
while IFS="$tab" read -r tool cur new; do
  [ -n "$tool" ] || continue
  if [ -z "$cur" ] || [ -z "$new" ]; then
    log "skip $tool: 未インストールまたは最新版不明（current='$cur' latest='$new'）"
    continue
  fi
  if [ "$cur" = "$new" ]; then
    # stable / lts などのチャンネル指定は中身の版が読めないため、上げも通知もしない
    log "skip $tool: チャンネル指定（${cur}）は対象外"
    continue
  fi
  kind=$(classify "$cur" "$new")
  if [ "$kind" = safe ]; then
    log "upgrade $tool $cur -> $new"
    if "$MISE_BIN" upgrade "$tool"; then
      upgraded="$upgraded $tool"
    else
      log "upgrade 失敗: $tool"
      failed="$failed $tool"
    fi
  else
    log "hold $tool $cur -> $new ($kind)"
    pending="$pending$tool ${cur}→${new}
"
  fi
done <<ROWS
$rows
ROWS

log "done: upgraded=[${upgraded# }] failed=[${failed# }]"

if [ -n "$pending" ]; then
  if [ "$(cat "$PENDING_FILE" 2>/dev/null)" != "$(printf '%s' "$pending")" ]; then
    # 通知できたときだけ記録し、失敗したら次回また通知する
    if notify "mise: 破壊的変更の可能性あり（未適用）" "$(printf '%s' "$pending" | tr '\n' ' ')"; then
      printf '%s' "$pending" >"$PENDING_FILE"
    fi
  else
    log "保留中の候補は前回通知済み"
  fi
else
  rm -f "$PENDING_FILE"
fi

if [ -n "$failed" ]; then
  notify "mise 自動更新に失敗" "失敗:${failed}（ログ: ${LOG_FILE}）"
  exit 1
fi
exit 0
