---
paths:
  - "rex/**/*"
  - "docs/tools/rex.md"
source: docs/tools/rex.md
---

# Rex Rules

Purpose: Rex の設定と `ctrl+x` プレフィックスの制約を維持する。
Detailed Reference: [docs/tools/rex.md](../../../docs/tools/rex.md)

## 要約と制約

- Rex を主ターミナルとし、設定は `rex/init.lua` の 1 ファイルで管理する。`herdr` と Ghostty は併用できる設定として残す。キーバインド一覧は `docs/tools/rex.md` を正本とし、ここには再掲しない。
- プレフィックスは `ctrl+x`（`herdr` の `keys.prefix` を踏襲）とする。Ghostty のリーダーキー `ctrl+b` と重ならないことを保つ。
- JIS の `¥` は文字指定だと unknown key になるため、物理キー `[IntlYen]` で指定する。
- キーは `rex.bind`、解除は `rex.unbind` で記述する。`rex/.luarc.json` は `diagnostics.globals` に `rex` を登録する設定として維持する。
- 編集後は `Ctrl+X` → `r`（`client.config.reload`）または `rex config reload` で再読み込みし、`rex config check` で検査する。Rex.app は Brewfile・mise では管理しない。
