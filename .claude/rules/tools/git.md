---
paths:
  - "git/**/*"
  - "docs/tools/git.md"
source: docs/tools/git.md
---

# Git Rules

Purpose: enforce configuration hierarchy for Git with secure overrides. Scope: config locations, include order, worktree hooks, 1Password integration, and add/diagnose workflows.

Detailed Reference: See [docs/tools/git.md](../../../docs/tools/git.md) for comprehensive implementation guide, examples, and troubleshooting.

## Git configuration

- The configuration entry point is `git/config`. [`shell/env.sh`](../../../shell/env.sh) points `GIT_CONFIG_GLOBAL` at it. The file list is in `docs/tools/git.md`.
- Include order (later wins) is defined in `git/config`.
- Set `user.name`, `user.email`, and other personal or work overrides only in `~/.gitconfig_local`, which `git/config` includes automatically. Use `git config --global --add include.path ~/.config/git/1password.gitconfig` if enabling 1Password signing.
- Verification: `git config --list --show-origin` and `git config user.name` to confirm overrides.
