---
paths:
  - "mise/**/*"
  - ".mise.toml"
  - "scripts/mise-setup.sh"
  - "zsh/.zshenv"
  - "bash/.bashrc"
  - "docs/tools/mise.md"
source: docs/tools/mise.md
---

# Mise Rules

Purpose: unified tool version management with mise-en-place.
Detailed Reference: [docs/tools/mise.md](../../../docs/tools/mise.md)

## Core rules

- Follow `docs/tools/mise.md` for config precedence, environment selection, and command details.
- Keep package management unified under mise where possible; do not use `npm install -g`, `pnpm add -g`, `bun add -g`, or `pip install --user`.
- The `npm:` backend's package manager is set in `[settings.npm]` of `mise/config.toml`.
- For task safety and discovery, route to [docs/tools/mise-tasks.md](../../../docs/tools/mise-tasks.md); for backend and version pin reasons, use [docs/tools/mise-config.md](../../../docs/tools/mise-config.md).
- Which layer (mise `[tools]` / Homebrew / Chocolatey / self-updating standalone) owns a tool: [docs/setup.md](../../../docs/setup.md#package-management-philosophy).
- Do not write `command -v` existence checks for mise-managed tools (shims resolve them automatically).
