---
paths:
  - "ghostty/**/*"
  - "docs/tools/ghostty.md"
source: docs/tools/ghostty.md
---

# Ghostty Rules

Purpose: Ghostty ターミナル設定を維持する。
Detailed Reference: [docs/tools/ghostty.md](../../../docs/tools/ghostty.md)

## 要約と制約

- 主ターミナルは Rex であり、Ghostty は併用できる設定として残している。Rex の設定は `docs/tools/rex.md` を参照する。
- すべての設定は `ghostty/config` で一元管理する。キーバインド一覧は `docs/tools/ghostty.md` を正本とし、ここには再掲しない。
- シーケンス構文は `keybind = ctrl+b>KEY=action`。Shift を伴うキーは `shift+l` のように記述する。
- 左 Option のみ Alt 扱い（`macos-option-as-alt = left`）、右 Option は文字合成用に残す。
- 編集後は `Ctrl+B` → `r`（`reload_config`）で設定を再読み込みする。
