---
paths:
  - "hammerspoon/**/*"
  - "docs/tools/hammerspoon.md"
source: docs/tools/hammerspoon.md
---

# Hammerspoon Rules

音声入出力の自動切り替えと音量のルール、Ctrl+ドラッグやショートカットでのウィンドウ移動は [docs/tools/hammerspoon.md](../../../docs/tools/hammerspoon.md) を参照する。

## 要約と制約

- 判定ロジックは `hammerspoon/mic_rules.lua`（`hs.*` に依存しない）に置き、`hammerspoon/init.lua` は watcher とデバイス操作の配線だけにする。
- ウィンドウ移動は `hammerspoon/window_drag.lua` に置き、`hs` を `new(hs)` で注入する。変更時は `spec/hammerspoon_window_drag_spec.lua` を更新する。
- 配置ショートカットは `hammerspoon/window_keys.lua` に置き、`hs` を `bind(hs)` で注入する。変更時は `spec/hammerspoon_window_keys_spec.lua` を更新する。
- 判定を変えるときは `spec/hammerspoon_mic_rules_spec.lua` を先に更新し、`mise run test:lua` で確認する。
- Hammerspoon は `~/.config/hammerspoon/` を自動では探索しない。`~/.hammerspoon` は `mise/config.macos.toml` の `[dotfiles]` で `hammerspoon/` への symlink にする。
- watcher、ウィンドウフィルター、ポーリングタイマー、event tap はグローバル変数で保持する。グローバル名は `.luacheckrc` の `files["hammerspoon/"]` に登録する。
- 編集後はメニューバーの「Reload Config」で再読み込みする。Hammerspoon.app は Brewfile の cask で管理する。
