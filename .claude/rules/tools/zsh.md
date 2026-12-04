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

- ZDOTDIR is ~/.config/zsh; login and non-login share the same config.
- Preserve the startup contract: `.zshenv` for XDG and minimal PATH, `.zprofile` for dedupe and full PATH rebuild, `.zshrc` sourcing explicit paths under `zsh/lib/{core,completion,integrations,widgets,platform}/` in the established order. Prefer deferred loading for non-essential tools.
- PATH priority stays `mise shims -> $HOME/{bin,.local/bin} -> language tools -> Android SDK -> Homebrew -> system`. Use `typeset -gaU path` and rebuild in `.zprofile`.
- Keep Sheldon as the plugin manager (`zsh/sheldon/plugins.toml`). `compinit` runs on every shell start and reuses the dump only while fresh (<24h); a stale dump rescans `fpath` automatically (`zsh/lib/completion/completion.zsh`), so there is no manual rebuild or prune step.
- Add tool integrations under `zsh/lib/integrations/`, widgets under `zsh/lib/widgets/`, and OS-specific behavior under `zsh/lib/platform/`; source each explicitly from `.zshrc`. Bundled completions live under `zsh/completions/`.
- Health and troubleshooting should route through `zsh-benchmark` and `ZSH_PROFILE_STARTUP=1 zsh -ic 'zprof'`.
- FZF and Git key bindings are documented in `docs/tools/fzf-integration.md`; do not duplicate them in rule files.

## Glob qualifiers

`.zsh` files are processed by **beautysh + `zsh -n`** only. shfmt and shellcheck are excluded (see `lefthook.yml` and `mise/local-tasks/`). Zsh-specific glob qualifiers are fully supported.

Use glob qualifiers to write safe, idiomatic zsh:

```zsh
# Null glob: no error if no matches
for f in "$dir"/*.zsh(N); do ...

# Null glob + plain files only (no symlinks, no dirs)
for f in "$dir"/*.zsh(N.); do ...

# Null glob + dirs only
for d in "$dir"/*/(N); do ...
```

Do **not** use `setopt null_glob` workarounds — `(N)` in the glob itself is the idiomatic zsh way.

Do **not** add `# shellcheck shell=bash` to `.zsh` files; shellcheck does not run on them.
