---
paths:
  - "nvim/**/*"
  - "docs/tools/nvim.md"
source: docs/tools/nvim.md
---

# Neovim Rules

Purpose: keep the Lua-first Neovim configuration stable; startup targets and measured baselines live in `docs/tools/nvim.md`. Scope: architecture, LSP/tooling, performance safeguards.

Detailed Reference: See [docs/tools/nvim.md](../../../docs/tools/nvim.md) for comprehensive implementation guide, examples, and troubleshooting.

## Hard rules

- Plugins are managed by the built-in `vim.pack` (lockfile `nvim/nvim-pack-lock.json`, tracked in git) with lazy loading by the custom loader in `lua/pack/`; do not reintroduce lazy.nvim. Prefer event/condition-based loading.
- Unsupported lazy spec keys raise an error; specs that use `opts` or `config = true` need an explicit `main`.
- Use `NVIM_PACK_BOOTSTRAP=1` for a non-interactive headless first install.
- The LSP server list lives in `lua/lsp/config.lua` (`M.servers`); per-server settings go in `after/lsp/<server>.lua`. Add new servers through Mason rather than external managers.
- Retain gitsigns, mini.pick, and mini.files for workflows unless a performance regression is proven.
- Meet the startup targets in `docs/tools/nvim.md` (measure with `nvim --startuptime`; record measurements there, not in this rule). Disable Treesitter for files >2MB; keep the ruby/node/perl/python3 providers disabled unless required.
- Add new settings under `lua/settings/` or plugin definitions under `lua/plugins/`. Machine-specific override files are not used; project-specific overrides go through `lua/core/project_config.lua` (`nvim.config.lua` searched upward from cwd).
- Document major plugin additions with their load conditions to preserve lazy-loading behavior.

Architecture details (loader/searcher mechanics, plugin ecosystem, layer separation), the reset/reinstall procedure, and troubleshooting live in the Detailed Reference.
