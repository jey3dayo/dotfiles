---
paths:
  - "wezterm/**/*"
  - "docs/tools/wezterm.md"
source: docs/tools/wezterm.md
---

# WezTerm Rules

Purpose: keep the GPU-accelerated WezTerm setup consistent. Scope: config structure, key bindings, platform handling.

Detailed Reference: See [docs/tools/wezterm.md](../../../docs/tools/wezterm.md) for comprehensive implementation guide, examples, and troubleshooting.

## Config structure

- Entry point is `wezterm/wezterm.lua`. File layout and default values are in `docs/tools/wezterm.md`; rendering is set in `wezterm/config.lua`, the theme and opacity in `wezterm/ui.lua` and `wezterm/constants.lua`.

## Key bindings

- Leader key is defined in `wezterm/constants.lua`. Full binding list lives in [docs/tools/wezterm.md](../../../docs/tools/wezterm.md); do not re-enumerate keymaps here.

## Platform handling

- Windows/WSL settings are split out in `wezterm/os.lua` and `wezterm/win.lua`. Software-rendering troubleshooting is in `docs/tools/wezterm.md`; `wezterm show-keys` inspects key assignments.

## Maintenance

- Installed as the Homebrew cask `wezterm@nightly` (Brewfile); update that cask, not `wezterm`. Theme is not unified across tools; keep the shared key philosophy.
