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

- Use desktop app integration for interactive human sessions and a service account (`OP_SERVICE_ACCOUNT_TOKEN`) for automation and non-interactive agents.
- Use only the automation vault designated in [運用方針](../../../docs/tools/1password.md#運用方針) and grant minimum permissions.
- Keep user-facing dotenv key restore hints aligned with the item title and vault in [既定値](../../../docs/tools/1password.md#既定値).
- Store `OP_SERVICE_ACCOUNT_TOKEN` only as an `encrypted:` value in the dotenvx-managed `~/.config/.env.secrets`; never keep a plaintext token cache under `~/.config/op/`.
- Run service-account commands as `dotenvx run -f ~/.config/.env.secrets -- op ...` or via the shell helper wrappers. When `OP_SERVICE_ACCOUNT_TOKEN` is present, do not force `--account`; pass it only for app-integration flows.
- For macOS GUI apps, configure the LaunchAgent to pass only required keys to `launchctl setenv`. See [注意点](../../../docs/tools/1password.md#注意点) for setup instructions.

The two-layer dotenvx layout (`.env` / `.env.secrets`), token rotation steps, and the post-rotation verification checklist live in the Detailed Reference.
