---
paths:
  - "zsh/**/*"
  - "docs/tools/zsh.md"
source: docs/tools/zsh.md
---

# Zsh Rules

Purpose: preserve the fast, modular Zsh setup. Scope: load order, PATH policy, plugin loading, caching, and maintenance hooks.

Detailed Reference: See [docs/tools/zsh.md](../../../docs/tools/zsh.md) for comprehensive implementation guide, examples, and troubleshooting.

## Core rules

- `ZDOTDIR` is set by `shell/env.sh`, which `zsh/.zshenv` sources; the assignment in `.zshenv` is the fallback.
- Preserve the startup contract: `.zshenv` for XDG and minimal PATH, `.zprofile` for dedupe and full PATH rebuild, `.zshrc` sourcing explicit paths under `zsh/lib/{core,completion,integrations,widgets,platform}/` in the established order. Prefer deferred loading for non-essential tools.
- PATH priority stays `mise shims -> $HOME/{bin,.local/bin} -> language tools -> Android SDK -> Homebrew -> system`. Use `typeset -gaU path` and rebuild in `.zprofile`.
- Keep Sheldon as the plugin manager (`zsh/sheldon/plugins.toml`). The completion dump is managed automatically in `zsh/lib/completion/completion.zsh`, so there is no manual rebuild or prune step.
- Add tool integrations under `zsh/lib/integrations/`, widgets under `zsh/lib/widgets/`, and OS-specific behavior under `zsh/lib/platform/`; source each explicitly from `.zshrc`. Bundled completions live under `zsh/completions/`.
- Health and troubleshooting should route through `zsh-benchmark` and `ZSH_PROFILE_STARTUP=1 zsh -ic 'zprof'`.
- FZF and Git key bindings are documented in `docs/tools/fzf-integration.md`; do not duplicate them in rule files.

## Glob qualifiers

`.zsh` files are processed by **beautysh + `zsh -n`** only. shfmt and shellcheck are excluded (see `lefthook.yml` and `mise/local-tasks/`). Zsh-specific glob qualifiers are fully supported.

Use `(N)` for null glob (no error if no matches), `(N.)` for plain files only, and `/(N)` for directories only, e.g. `"$dir"/*.zsh(N.)`.

Do **not** use `setopt null_glob` workarounds — `(N)` in the glob itself is the idiomatic zsh way.

Do **not** add `# shellcheck shell=bash` to `.zsh` files; shellcheck does not run on them.
