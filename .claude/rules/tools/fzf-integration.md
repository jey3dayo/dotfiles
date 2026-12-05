---
paths:
  - "docs/tools/fzf-integration.md"
  - "zsh/lib/widgets/git-widgets.zsh"
  - "zsh/lib/widgets/*fzf*.zsh"
source: docs/tools/fzf-integration.md
---

# FZF Integration Rules

Purpose: centralize FZF bindings and cross-tool integrations. Scope: keymaps, layer coverage, and config locations.

Detailed Reference: See [docs/tools/fzf-integration.md](../../../docs/tools/fzf-integration.md) for comprehensive implementation guide, examples, and troubleshooting.

## Scope and SSOT

- The Key Bindings table in `docs/tools/fzf-integration.md` is the sole binding list; do not re-enumerate keymaps in this rule or other docs.
- Integration spans shell (history via atuin, processes, directories) and Git (repositories, branches, worktrees, files, stash). Tmux and Neovim are not currently FZF-integrated.

## Configuration notes

- FZF options live in `zsh/lib/widgets/fzf.zsh`, fzf-tab config in `zsh/lib/widgets/fzf-tab.zsh`.
- `zsh/sheldon/plugins.toml` registers `fzf-tab` and `fzf-git` with `apply = ["noop"]` and no `defer`; lazy loading is done by `add-zsh-hook precmd` in `zsh/lib/widgets/fzf-tab.zsh` and `zsh/lib/widgets/git-widgets.zsh`.
