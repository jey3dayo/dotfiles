export ZSH_COMPDUMP="${XDG_CACHE_HOME:-$HOME/.cache}/zsh/zcompdump"
mkdir -p "${ZSH_COMPDUMP:h}"

add_fpath() {
  local dir="$1"
  [[ -n "$dir" && -d "$dir" ]] || return 0
  fpath=("$dir" "${fpath[@]}")
}

fpath=(
  "${ZDOTDIR:-$HOME/.config/zsh}/completions"
  /opt/homebrew/share/zsh/site-functions
  "${fpath[@]}"
)

# Generated completions are created locally when missing (not tracked in git:
# their output embeds tool versions and churns on every tool update).
# `mise run update:completions` refreshes them.
local -A generated_comps=(
  _mise "mise completion zsh"
  _sheldon "sheldon completions --shell zsh"
  _task "task --completion zsh"
)
local comp_name comp_file comp_out
for comp_name in "${(k)generated_comps[@]}"; do
  comp_file="${ZDOTDIR:-$HOME/.config/zsh}/completions/$comp_name"
  [[ -f "$comp_file" ]] && continue
  (( ${+commands[${generated_comps[$comp_name][(w)1]}]} )) || continue
  comp_out="$(${=generated_comps[$comp_name]} 2>/dev/null)" && [[ -n "$comp_out" ]] && print -r -- "$comp_out" >| "$comp_file"
done
unset generated_comps comp_name comp_file comp_out

add_fpath "${XDG_DATA_HOME:-$HOME/.local/share}/sheldon/repos/github.com/eza-community/eza/completions/zsh"
add_fpath "$HOME/.bun"
unfunction add_fpath 2>/dev/null

zmodload -i zsh/complist
autoload -Uz compinit

compinit_args=(-d "$ZSH_COMPDUMP")
if [[ ! -t 0 || ! -t 1 ]]; then
  compinit_args=(-i "${compinit_args[@]}")
fi
# Reuse the dump only while fresh (<24h); stale dumps rescan fpath so new
# completions are picked up without manual cache removal.
fresh_compdump=("$ZSH_COMPDUMP"(Nmh-24))
if (( ${#fresh_compdump} )); then
  compinit_args=(-C "${compinit_args[@]}")
fi
compinit "${compinit_args[@]}"
unset compinit_args fresh_compdump

zstyle ':completion:*' use-cache true
zstyle ':completion:*' cache-path "${XDG_CACHE_HOME:-$HOME/.cache}/zsh/zcompcache"
zstyle ':completion:*' menu select
zstyle ':completion:*' matcher-list '' 'm:{a-zA-Z}={A-Za-z}' 'r:|[._-]=* r:|=*' 'l:|=* r:|=*'
zstyle ':completion:*:(ssh|scp|sshfs):*' users

# vim: set syntax=zsh:
