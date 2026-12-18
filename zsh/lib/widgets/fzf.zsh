# Shared with git-widgets.zsh, which loads after this file.
_zsh_bind_keys() {
  emulate -L zsh
  local widget=$1 keymap key
  shift
  for keymap in emacs viins vicmd; do
    for key in "$@"; do
      bindkey -M "$keymap" "$key" "$widget"
    done
  done
}

_zsh_fzf_pick() {
  emulate -L zsh
  fzf --height=50% --reverse "$@"
}

_zsh_accept_buffer() {
  BUFFER="$1"
  zle accept-line
}

# The picker widgets only need these commands, not the cached fzf integration.
_zsh_fzf_require() {
  emulate -L zsh
  local cmd
  for cmd in fzf "$@"; do
    command -v "$cmd" >/dev/null 2>&1 && continue
    zle reset-prompt
    return 1
  done
}

# Sources the cached fzf shell integration; only the file / cd widgets need it.
_zsh_load_fzf() {
  emulate -L zsh
  [[ -n "${ZSH_FZF_LOADED:-}" ]] && return 0
  command -v fzf >/dev/null 2>&1 || return 0

  local fzf_cache="${XDG_CACHE_HOME:-$HOME/.cache}/zsh/fzf/fzf.zsh"
  [[ -r "$fzf_cache" ]] || return 0

  ZSH_FZF_LOADED=1
  export FZF_DEFAULT_OPTS="${FZF_DEFAULT_OPTS:-"--height 50% --reverse"}"
  export FZF_CTRL_T_COMMAND="${FZF_CTRL_T_COMMAND:-"fd --type f --hidden --follow --exclude .git --exclude node_modules --exclude .worktrees --exclude .claude/worktrees --exclude tmp --exclude dist --exclude build"}"
  export FZF_CTRL_T_OPTS="${FZF_CTRL_T_OPTS:-"--preview 'bat -n --color=always {}' --bind 'ctrl-/:change-preview-window(down|hidden|)'"}"
  () { source "$1" >/dev/null } "$fzf_cache"
}

# ~/.ssh/config と Include 先から、ワイルドカードを含まない Host 名を列挙する。
_zsh_ssh_config_hosts() {
  emulate -L zsh
  local -a queue=("$HOME/.ssh/config") hosts words
  local -A seen
  local file key rest pattern host
  while (( $#queue )); do
    file=$queue[1]
    shift queue
    [[ -r $file && -z ${seen[$file]} ]] || continue
    seen[$file]=1
    # `|| [[ -n $key ]]` keeps a last line that has no trailing newline.
    while IFS=$'=\t ' read -r key rest || [[ -n $key ]]; do
      words=(${(Q)${(Z.C.)rest}})
      case ${(L)key} in
        include)
          for pattern in $words; do
            [[ $pattern == (/|\~)* ]] || pattern="$HOME/.ssh/$pattern"
            queue+=(${~pattern}(N-.))
          done ;;
        host)
          for host in $words; do
            [[ $host == *[*?!%]* || $host == -* ]] || hosts+=$host
          done ;;
      esac
    done < $file
  done
  print -rl -- ${(u)hosts}
}

_zsh_fzf_file_widget() {
  _zsh_load_fzf >/dev/null
  if (( $+widgets[fzf-file-widget] )); then
    zle fzf-file-widget
  else
    zle reset-prompt
  fi
}

_zsh_fzf_cd_widget() {
  _zsh_load_fzf >/dev/null
  if (( $+widgets[fzf-cd-widget] )); then
    zle fzf-cd-widget
  else
    zle reset-prompt
  fi
}

_zsh_fzf_ghq_widget() {
  _zsh_fzf_require ghq || return 0
  local repo
  repo="$(
    ghq list -p |
      _zsh_fzf_pick --prompt='GHQ> ' \
        --preview 'bat --color=always --style=header,grid --line-range :80 {}/README.* 2>/dev/null || eza -la --color=always {}'
  )"
  [[ -n "$repo" ]] || { zle reset-prompt; return 0; }
  _zsh_accept_buffer "cd ${(q)repo}"
}

_zsh_fzf_ssh_widget() {
  _zsh_fzf_require || return 0
  local host
  host="$(
    _zsh_ssh_config_hosts |
      _zsh_fzf_pick --prompt='SSH> ' \
        --preview 'ssh -G {} 2>/dev/null | grep -Ei "^(hostname|user|port|proxyjump|proxycommand|identityfile) "'
  )"
  [[ -n "$host" ]] || { zle reset-prompt; return 0; }
  _zsh_accept_buffer "ssh -- ${(q)host}"
}

# The pipeline runs as the buffer, so it must spell out fzf rather than call a helper.
_zsh_fzf_kill_widget() {
  _zsh_fzf_require || return 0
  local ps_command='ps -f -u ${UID}'
  [[ "${UID}" == 0 ]] && ps_command='ps -ef'
  _zsh_accept_buffer "$ps_command | sed 1d | fzf --prompt 'Kill> ' --height 50% --reverse | awk '{print \$2}' | xargs kill"
}

# git-widgets.zsh calls this again after fzf-git.sh claims ^gh / ^g^h.
_zsh_fzf_bind_keys() {
  _zsh_bind_keys _zsh_fzf_file_widget '^T'
  _zsh_bind_keys _zsh_fzf_cd_widget '\ec' '^gc' '^g^c'
  _zsh_bind_keys _zsh_fzf_ghq_widget '^]'
  _zsh_bind_keys _zsh_fzf_kill_widget '^gx' '^g^x'
  _zsh_bind_keys _zsh_fzf_ssh_widget '^gh' '^g^h'
}

if [[ -o interactive ]]; then
  zle -N _zsh_fzf_file_widget
  zle -N _zsh_fzf_cd_widget
  zle -N _zsh_fzf_ghq_widget
  zle -N _zsh_fzf_kill_widget
  zle -N _zsh_fzf_ssh_widget
  _zsh_fzf_bind_keys
fi

[[ -n "${ZSH_LOAD_FZF:-}" ]] && _zsh_load_fzf >/dev/null

# vim: set syntax=zsh:
