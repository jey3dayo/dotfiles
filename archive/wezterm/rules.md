---
paths:
  - "wezterm/**/*"
  - "archive/wezterm/configuration.md"
source: archive/wezterm/configuration.md
---

# WezTerm Rules（アーカイブ）

Purpose: keep the GPU-accelerated WezTerm setup consistent. Scope: config structure, key bindings, platform handling.

Detailed Reference: See [archive/wezterm/configuration.md](configuration.md) for comprehensive implementation guide, examples, and troubleshooting.

## Config structure

- Entry point is `wezterm/wezterm.lua`. File layout and default values are in `archive/wezterm/configuration.md`; rendering is set in `wezterm/config.lua`, the theme and opacity in `wezterm/ui.lua` and `wezterm/constants.lua`.

## Key bindings

- Leader key is defined in `wezterm/constants.lua`. Full binding list lives in [archive/wezterm/configuration.md](configuration.md); do not re-enumerate keymaps here.

## Platform handling

- Windows/WSL settings are split out in `wezterm/os.lua` and `wezterm/win.lua`. Software-rendering troubleshooting is in `archive/wezterm/configuration.md`; `wezterm show-keys` inspects key assignments.

## Maintenance

- Installed as the Homebrew cask `wezterm@nightly` (Brewfile); update that cask, not `wezterm`. Theme is not unified across tools; keep the shared key philosophy.
