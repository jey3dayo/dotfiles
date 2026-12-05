---
paths:
  - "docs/tools/1password.md"
  - "zsh/lib/integrations/secrets.zsh"
  - "powershell/profile.d/env.ps1"
  - "scripts/windows/setup-env.ps1"
  - "scripts/setup-env.sh"
source: docs/tools/1password.md
---

# 1Password Rules

Purpose: enforce 1Password CLI usage, service account boundaries, and token storage practices. Scope: dotenv key retrieval, token rotation, and automation-safe vault usage.

Detailed Reference: See [docs/tools/1password.md](../../../docs/tools/1password.md) for the full operational guide and rotation steps.

## Hard rules

- Interactive human `op` usage goes through the desktop app integration; automation and non-interactive agent flows use `OP_SERVICE_ACCOUNT_TOKEN`.
- Service accounts cannot access built-in vaults (`Private`, `Personal`, `Employee`); automation secrets belong in the `Automation` vault only, with the minimum permissions required.
- The dotenv private key item is `.env.keys | dotfiles` (item ID `mzy4lhfwqbtbtr3rm466qhrouq`, vault `Automation`). Keep user-facing restore hints aligned with this item title and vault name.
- Store `OP_SERVICE_ACCOUNT_TOKEN` only as an `encrypted:` value in the dotenvx-managed `~/.config/.env.secrets`; never keep a plaintext token cache in the local `op/` directory under `~/.config`.
- Run service-account commands as `dotenvx run -f ~/.config/.env.secrets -- op ...` or via the shell helper wrappers. When `OP_SERVICE_ACCOUNT_TOKEN` is present, do not force `--account`; pass it only for app-integration flows.
- macOS GUI apps do not source the local `.env.local` cache under `~/.config`; expose only required keys through mise bootstrap managed LaunchAgents (`[bootstrap.macos.launchd.agents]`) and `launchctl setenv`.

The two-layer dotenvx layout (`.env` / `.env.secrets`), token rotation steps, and the post-rotation verification checklist live in the Detailed Reference.
