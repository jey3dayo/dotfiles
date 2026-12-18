_zsh_load_git_widgets() {
  emulate -L zsh
  [[ -n "${ZSH_GIT_WIDGETS_LOADED:-}" ]] && return 0
  command -v git >/dev/null 2>&1 || return 0
  command -v fzf >/dev/null 2>&1 || return 0

  local fzf_git="${XDG_DATA_HOME:-$HOME/.local/share}/sheldon/repos/github.com/junegunn/fzf-git.sh/fzf-git.sh"
  [[ -r "$fzf_git" ]] || return 0

  ZSH_GIT_WIDGETS_LOADED=1
  () { source "$1" } "$fzf_git"
  _zsh_register_git_widgets
}

_zsh_git_is_repo() {
  [[ "$(git rev-parse --is-inside-work-tree 2>/dev/null)" == "true" ]]
}

# Lists switch targets as "kind<TAB>target<TAB>label": worktrees first, then
# local branches without a worktree, then remote branches without a local one.
_zsh_git_switch_candidates() {
  emulate -L zsh
  local -A checked_out
  local line wt_path wt_branch
  local -a worktree_rows

  for line in "${(@f)$(git worktree list --porcelain 2>/dev/null)}" ''; do
    case "$line" in
      worktree\ *) wt_path="${line#worktree }"; wt_branch='(detached)' ;;
      branch\ *) wt_branch="${line#branch refs/heads/}"; checked_out[$wt_branch]=1 ;;
      '')
        [[ -n "$wt_path" ]] &&
        worktree_rows+=("worktree"$'\t'"$wt_path"$'\t'"$(printf 'worktree  %-40s %s' "$wt_branch" "${(D)wt_path}")")
        wt_path=
        ;;
    esac
  done
  (( $#worktree_rows )) && print -rl -- $worktree_rows

  local -A local_branches
  local branch
  for branch in ${(f)"$(git for-each-ref --sort=-committerdate --format='%(refname:short)' refs/heads 2>/dev/null)"}; do
    local_branches[$branch]=1
    (( $+checked_out[$branch] )) && continue
    print -r -- "branch"$'\t'"$branch"$'\t'"branch    $branch"
  done

  for branch in ${(f)"$(git for-each-ref --sort=-committerdate --format='%(refname:short)' refs/remotes 2>/dev/null)"}; do
    [[ "$branch" == */* && "$branch" != */HEAD ]] || continue
    (( $+local_branches[${branch#*/}] )) && continue
    print -r -- "remote"$'\t'"$branch"$'\t'"remote    $branch"
  done
}

# Enter: cd to a worktree, or `git switch` to a branch (remote ones get a
# tracking branch). Alt-W: create (or reuse) a worktree for the branch with
# `git wt` and cd into it.
_zsh_git_switch_widget() {
  _zsh_git_is_repo || {
    zle reset-prompt
    return 1
  }

  local -a result
  result=("${(@f)$(
    _zsh_git_switch_candidates |
      fzf --prompt='Switch> ' --height=50% --reverse \
        --delimiter=$'\t' --with-nth=3 --expect=alt-w \
        --header='Enter: cd / switch   Alt-W: open in worktree (git wt)' \
        --preview 'if [ {1} = worktree ]; then git -C {2} status -sb; echo; git -C {2} log --oneline --color=always -15; else git log --oneline --color=always -20 {2}; fi'
  )}")
  local key="${result[1]}" row="${result[2]}"
  [[ -n "$row" ]] || {
    zle reset-prompt
    return 0
  }

  local kind="${row%%$'\t'*}"
  local rest="${row#*$'\t'}"
  local target="${rest%%$'\t'*}"
  local name="$target"
  [[ "$kind" == remote ]] && name="${target#*/}"

  if [[ "$key" == alt-w && "$kind" != worktree ]]; then
    if [[ "$kind" == remote ]]; then
      BUFFER="wt=\$(git wt --nocd ${(q)name} ${(q)target} | tail -1) && cd \"\$wt\""
    else
      BUFFER="wt=\$(git wt --nocd ${(q)name} | tail -1) && cd \"\$wt\""
    fi
  else
    case "$kind" in
      worktree) BUFFER="cd ${(q)target}" ;;
      branch) BUFFER="git switch ${(q)target}" ;;
      remote) BUFFER="git switch --track ${(q)target}" ;;
    esac
  fi
  zle accept-line
}

_zsh_git_status_widget() {
  _zsh_git_accept_command 'git status -sb'
}

_zsh_git_browse_widget() {
  _zsh_git_is_repo || return 1
  _zsh_git_accept_command 'gh browse'
}

_zsh_git_add_patch_widget() {
  _zsh_git_accept_command 'git add -p'
}

_zsh_git_accept_command() {
  BUFFER="$1"
  zle accept-line
}

_zsh_git_menu_widget() {
  _zsh_git_is_repo || {
    zle reset-prompt
    return 1
  }

  local choice
  choice="$(
    printf '%s\n' \
      'status: git status -sb' \
      'diff: git diff' \
      'add-patch: git add -p' \
      'switch: worktree / branch picker' \
      'stash-picker: fzf stash picker' \
      'git-files: fzf git file picker' \
      'worktrees: git worktree list' \
      'worktree-new: git wt <branch>' \
      'worktree-prune: git worktree prune' \
      'browse: gh browse' |
      fzf --prompt='Git Action: ' --height=40% --reverse
  )"

  case "$choice" in
    status:*)
      _zsh_git_accept_command 'git status -sb'
      ;;
    diff:*)
      _zsh_git_accept_command 'git diff'
      ;;
    add-patch:*)
      _zsh_git_accept_command 'git add -p'
      ;;
    switch:*)
      _zsh_git_switch_widget
      ;;
    stash-picker:*)
      if (( $+widgets[fzf-git-stashes-widget] )); then
        zle fzf-git-stashes-widget
      fi
      ;;
    git-files:*)
      if (( $+widgets[fzf-git-files-widget] )); then
        zle fzf-git-files-widget
      fi
      ;;
    worktrees:*)
      _zsh_git_accept_command 'git worktree list'
      ;;
    worktree-new:*)
      BUFFER='git wt '
      zle end-of-line
      ;;
    worktree-prune:*)
      _zsh_git_accept_command 'git worktree prune'
      ;;
    browse:*)
      _zsh_git_accept_command 'gh browse'
      ;;
  esac
}

_zsh_register_git_widgets() {
  zle -N _zsh_git_menu_widget
  zle -N _zsh_git_switch_widget
  zle -N _zsh_git_status_widget
  zle -N _zsh_git_add_patch_widget
  zle -N _zsh_git_browse_widget

  local keymap
  for keymap in emacs viins vicmd; do
    bindkey -M "$keymap" '^gg' _zsh_git_menu_widget
    bindkey -M "$keymap" '^g^g' _zsh_git_menu_widget
    bindkey -M "$keymap" '^gs' _zsh_git_status_widget
    bindkey -M "$keymap" '^g^s' _zsh_git_status_widget
    bindkey -M "$keymap" '^ga' _zsh_git_add_patch_widget
    bindkey -M "$keymap" '^g^a' _zsh_git_add_patch_widget
    bindkey -M "$keymap" '^gb' _zsh_git_browse_widget
    bindkey -M "$keymap" '^g^b' _zsh_git_browse_widget
    # zsh cannot distinguish ^g^w from ^g^W. The worktree / branch picker owns
    # ^gw / ^g^w and fzf-git's worktree list moves to the uppercase key.
    bindkey -M "$keymap" '^gw' _zsh_git_switch_widget
    bindkey -M "$keymap" '^g^w' _zsh_git_switch_widget

    if (( $+widgets[fzf-git-stashes-widget] )); then
      bindkey -M "$keymap" '^gz' fzf-git-stashes-widget
      bindkey -M "$keymap" '^g^z' fzf-git-stashes-widget
    fi

    # ^gh / ^g^h belong to the SSH host picker in fzf.zsh; fzf-git hashes
    # move to the uppercase key.
    if (( $+widgets[fzf-git-hashes-widget] )); then
      bindkey -M "$keymap" '^gH' fzf-git-hashes-widget
    fi
    if (( $+widgets[fzf-git-worktrees-widget] )); then
      bindkey -M "$keymap" '^gW' fzf-git-worktrees-widget
    fi
    if (( $+widgets[_zsh_fzf_ssh_widget] )); then
      bindkey -M "$keymap" '^gh' _zsh_fzf_ssh_widget
      bindkey -M "$keymap" '^g^h' _zsh_fzf_ssh_widget
    fi
  done
}

if [[ -n "${ZSH_LOAD_GIT_WIDGETS:-}" ]]; then
  _zsh_load_git_widgets
elif [[ -o interactive ]]; then
  autoload -Uz add-zsh-hook

  _zsh_load_git_widgets_once() {
    add-zsh-hook -d precmd _zsh_load_git_widgets_once 2>/dev/null
    _zsh_load_git_widgets
  }

  add-zsh-hook precmd _zsh_load_git_widgets_once
fi

# vim: set syntax=zsh:
