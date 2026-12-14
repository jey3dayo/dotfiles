---
paths:
  - "docs/tools/workflows.md"
  - ".github/workflows/**/*.yml"
  - ".github/PULL_REQUEST_TEMPLATE.md"
  - ".mise.toml"
  - "mise/config.toml"
  - "Brewfile"
source: docs/tools/workflows.md
---

# Workflows and Maintenance

Purpose: 定期メンテナンスとトラブルシューティングのクイックリファレンス。
Detailed Reference: [docs/tools/workflows.md](../../docs/tools/workflows.md)

## Core rules

- Link to the [maintenance cadence](../../docs/tools/workflows.md#maintenance-cadence) and [package ownership policy](../../docs/setup.md#package-management-philosophy) instead of repeating their tables or rules.

## Troubleshooting Routing

- Start with [Troubleshooting Routing](../../docs/tools/workflows.md#troubleshooting-routing), then use the relevant tool guide. For startup baselines, see [Zsh](../../docs/tools/zsh.md#検証) and [Neovim](../../docs/tools/nvim.md#検証).
- Check [LSP status](../../docs/tools/nvim.md) or [Git configuration origins](../../docs/tools/git.md#動作確認) in the respective guides.
