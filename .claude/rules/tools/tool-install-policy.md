---
paths:
  - "Brewfile"
  - "mise/config.toml"
  - "mise/config.*.toml"
  - "mise/conf.d/*.toml"
  - "docs/tools/mise.md"
---

# Tool Installation Policy

Layers and how to choose one: [docs/setup.md](../../../docs/setup.md#package-management-philosophy) (sole policy text). mise implementation details: [docs/tools/mise.md](../../../docs/tools/mise.md); Brewfile operations/cadence: [docs/tools/workflows.md](../../../docs/tools/workflows.md).

## Constraints

- Codex's background updater ignores the install method (openai/codex#24035). Claude Code recommends its native installer. `herdr update --handoff` keeps panes alive across a server replacement and requires herdr's own installer. See the standalone entry in [installation layers](../../../docs/setup.md#4-層).
- Do not run `mise bootstrap packages prune` for real: Brewfile exceptions are not in `[bootstrap.packages]`, so prune would remove them. `--dry-run` is fine for inspection.

## Verification

```bash
# Brewfile drift: 未取り込み and trusted 不一致 should be (なし); 未インストール is per-machine
mise run brewfile:diff
```

Moving a tool from Homebrew to mise is a migration, not a cleanup: first check `git log -S <name>` for why it is there. Then add it to `[tools]`, `mise install <tool>`, confirm `mise which <tool>`, remove its `"brew:<tool>"` entry (or Brewfile line), `brew uninstall <tool>`, then `mise run ci`.
