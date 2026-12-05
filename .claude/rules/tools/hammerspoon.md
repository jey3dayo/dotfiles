---
paths:
  - "hammerspoon/**/*"
  - "docs/tools/hammerspoon.md"
source: docs/tools/hammerspoon.md
---

# Hammerspoon Rules

Purpose: Hammerspoon によるマイク自動切替の設定を維持する。
Detailed Reference: [docs/tools/hammerspoon.md](../../../docs/tools/hammerspoon.md)

## 要約と制約

- 判定ロジックは `hammerspoon/mic_rules.lua`（`hs.*` に依存しない）に置き、`hammerspoon/init.lua` は watcher とデバイス操作の配線だけにする。切り替えルールの一覧は `docs/tools/hammerspoon.md` を正本とし、ここには再掲しない。
- 判定を変えるときは `spec/hammerspoon_mic_rules_spec.lua` を先に更新し、`mise run test:lua` で確認する。
- Hammerspoon は `~/.config/hammerspoon/` を自動では探索しない。`~/.hammerspoon` は `mise/config.macos.toml` の `[dotfiles]` で `hammerspoon/` への symlink にする。
- watcher はグローバル変数で保持する。`local` だと GC で回収されて停止する。グローバル名は `.luacheckrc` の `files["hammerspoon/"]` に登録する。
- 編集後はメニューバーの「Reload Config」で再読み込みする。Hammerspoon.app は Brewfile の cask で管理する。
