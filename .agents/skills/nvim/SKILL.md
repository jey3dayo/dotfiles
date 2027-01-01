---
name: nvim
description: >-
  Review and improve Neovim configurations: startup performance, vim.pack
  plugin management and lazy loading, LSP setup (mason), modern Lua config
  structure, and AI completion integration. Use when the user mentions Neovim
  or nvim, edits init.lua or lua/ Neovim config files, or asks about editor
  startup time, LSP configuration, or plugin management.
---

# Neovim Configuration Review

Reviews Neovim configurations focusing on startup performance, LSP integration, plugin management, and modern Lua patterns.

For generic Neovim/LSP documentation, query Context7 MCP when available; fall back to official Neovim docs otherwise:

- `/websites/neovim_io_doc` — official docs, API reference (including `vim.pack`)
- `/folke/lazy.nvim` — spec format reference only: plugin specs in `lua/plugins/` use the lazy.nvim format, but they are interpreted by the custom loader in `lua/pack/`, not by lazy.nvim itself
- `/neovim/neovim` — source code internals

This skill owns the review workflow and criteria below.

For this dotfiles repo, read `docs/tools/nvim.md` for the actual structure, keybindings, and startup times. For other repos, use the repository's own docs/rules first, then Context7 or official Neovim docs.

## Review Workflow

1. Measure: `nvim --startuptime startup.log` (or `nvim/measure_startup.sh`), plugin count via `:lua print(#vim.pack.get())`
2. Structure: for these dotfiles, check [設定構造](../../../docs/tools/nvim.md#設定構造) for the layout and load order. Verify each repo’s actual layout before flagging a deviation
3. Plugins: count, `nvim-pack-lock.json` tracked in git, event/cmd/ft triggers on specs
4. LSP: server list, mason `ensure_installed` coverage, and how servers are activated (`vim.lsp.config` / `vim.lsp.enable` with `after/lsp/<server>.lua`, or `lspconfig.<server>.setup`)
5. Keybindings: confirm the actual leader key in the repo's own config, no conflicts
6. AI/completion: for these dotfiles, locate the blink.cmp spec and config via [補完](../../../docs/tools/nvim.md#補完). Profile completion latency against the <50ms target
7. Performance: compare against the benchmarks below
8. Health: `:checkhealth` for providers/LSP
9. Micro-level polish: Treesitter query tuning, custom-command documentation, explicit plugin dependencies — flag these only after the structural checks above are clean

## Performance Benchmarks

- Startup time: <200ms
- First edit: <300ms from nvim command
- LSP attach: <500ms for most languages
- Plugin load: 90%+ lazy-loaded

## Evaluation Focus

Judge against the benchmarks above and report the gap, not a score:

- Startup: lazy-loading ratio, trigger precision (event/cmd/ft), unused providers disabled
- LSP: install coverage for the languages actually used, one activation path (no double setup)
- Plugins: vim.pack with `nvim-pack-lock.json` tracked; flag legacy managers (packer, vim-plug, lazy.nvim) and Vimscript-heavy config
- Practices: Lua-only config, AI completion integrated without measurable latency

## Cross-Tool Integration

Check terminal font compatibility, Zsh environment variables, and Git editor integration. Themes differ by design. For these dotfiles, check the [Neovim picker](../../../docs/tools/nvim.md#主要機能) separately from the shell's FZF keybindings.

## Common Issues & Quick Fixes

| Issue                 | Fix                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Startup >500ms        | Check unused providers, lazy loading specs, large file detection                         |
| Legacy plugin manager | Migrate to vim.pack, track `nvim-pack-lock.json`                                         |
| Missing LSP server    | Add it to the server list that feeds mason `ensure_installed` and to the activation path |
| Missing lazy loading  | Add event/cmd/ft triggers (`VeryLazy`, `BufReadPre`, `CmdlineEnter`) to plugin specs     |
| Provider errors       | Disable the unused provider: `vim.g.loaded_<name>_provider = 0`                          |

## Related Skills

- `code-review` — overall quality assessment framework
