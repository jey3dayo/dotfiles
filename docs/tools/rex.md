---
type: reference
title: Rex Configuration
description: Rex の設定の所在、Ctrl+X プレフィックス操作一覧、リサイズモード、キーバインド追加手順、外部エージェント向けの読み取り専用ラッパー rex-peek
resource: docs/tools/rex.md
tags:
  - category/terminal
  - layer/tool
  - tool/rex
  - environment/macos
  - audience/developer
timestamp: 2026-12-18
audience: developer
owner: dotfiles
---

# Rex Configuration

Rex（ターミナル兼マルチプレクサ）の設定とキーバインドの正本です。設定は [`rex/init.lua`](../../rex/init.lua) の 1 ファイルで管理しています。

Claude 向けの短いルールは [`.claude/rules/tools/rex.md`](../../.claude/rules/tools/rex.md) にあります。

## 設定の所在

- 設定ファイル: 環境変数 `REX_CONFIG` があればそのファイルを読み込みます。未設定の場合、`XDG_CONFIG_HOME` が設定されていれば `$XDG_CONFIG_HOME/rex/init.lua`、未設定であれば `~/.config/rex/init.lua` を読み込みます。`REX_CONFIG` は Rex サーバープロセスの環境に設定する必要があります。この repo では [`rex/init.lua`](../../rex/init.lua) が該当します。
- LuaLS の診断: [`rex/.luarc.json`](../../rex/.luarc.json) は `diagnostics.globals` に `rex` を登録し、未定義グローバルの警告を出さないための設定です。
- 導入: `/Applications/Rex.app` を使用します。Brewfile と mise では管理していません。
- 主ターミナル: Rex を主ターミナルとして使います。`herdr` と Ghostty（[`docs/tools/ghostty.md`](ghostty.md)）の設定は、併用できる設定として残しています。

## プレフィックスの方針

- プレフィックス: **`ctrl+x`** を使用します。`herdr` の `keys.prefix` を踏襲しています。
- Ghostty との関係: Ghostty のプレフィックスは `ctrl+b` のため、Rex のプレフィックスと重なりません。
- `Ctrl+X` の送出: `ctrl+x>ctrl+x` で、本来の `Ctrl+X` をペインへ送ります。

## `Ctrl+X` プレフィックス一覧

### セッション操作

| Ctrl+X →  | アクション                                               | Rex action           |
| --------- | -------------------------------------------------------- | -------------------- |
| `Shift+P` | 前のセッション                                           | `session.previous`   |
| `Shift+N` | 次のセッション                                           | `session.next`       |
| `Shift+C` | 新しいセッション                                         | `session.new`        |
| `,`       | セッション名を変更                                       | `session.rename`     |
| `w` / `g` | セッションを切り替え                                     | `session.switch`     |
| `d`       | セッションを閉じる                                       | `session.close`      |
| `Shift+D` | 最後に閉じたペインを開き直す（繰り返すとその前のペイン） | `session.undo_close` |

### タブ操作

| Ctrl+X →  | アクション     | Rex action                       |
| --------- | -------------- | -------------------------------- |
| `c`       | 新しいタブ     | `client.tab.new`                 |
| `n`       | 次のタブ       | `client.tab.next`                |
| `p`       | 前のタブ       | `client.tab.previous`            |
| `Shift+T` | タブ名を変更   | `client.tab.rename`              |
| `1`〜`8`  | タブへ直接移動 | `client.tab.goto`（`index = N`） |

### ペイン分割・移動・整理

| Ctrl+X →  | アクション           | Rex action                            |
| --------- | -------------------- | ------------------------------------- |
| `-`       | 下方向へ分割         | `pane.split`（`direction = "down"`）  |
| `¥`       | 右方向へ分割         | `pane.split`（`direction = "right"`） |
| `h`       | 左ペインへ           | `pane.focus`（`direction = "left"`）  |
| `j`       | 下ペインへ           | `pane.focus`（`direction = "down"`）  |
| `k`       | 上ペインへ           | `pane.focus`（`direction = "up"`）    |
| `l`       | 右ペインへ           | `pane.focus`（`direction = "right"`） |
| `o`       | 次のペインへ移動     | `pane.focus_next`                     |
| `z`       | ペインズーム切り替え | `pane.zoom`                           |
| `x`       | ペインを閉じる       | `pane.close`                          |
| `=`       | ペインサイズ均等化   | `pane.balance`                        |
| `Shift+,` | ペイン名を変更       | `pane.rename`                         |

### ペインリサイズ（`Ctrl+HJKL`）

| Ctrl+X → | アクション   | Rex action                                           |
| -------- | ------------ | ---------------------------------------------------- |
| `Ctrl+H` | 左へリサイズ | `pane.resize`（`amount = 6`、`direction = "left"`）  |
| `Ctrl+J` | 下へリサイズ | `pane.resize`（`amount = 6`、`direction = "down"`）  |
| `Ctrl+K` | 上へリサイズ | `pane.resize`（`amount = 6`、`direction = "up"`）    |
| `Ctrl+L` | 右へリサイズ | `pane.resize`（`amount = 6`、`direction = "right"`） |

### コピー・ペースト・パレット・再読み込み

| Ctrl+X → | アクション             | Rex action              |
| -------- | ---------------------- | ----------------------- |
| `[`      | コピーモードに入る     | `pane.copy_mode.enter`  |
| `]`      | ペースト               | `pane.paste`            |
| `/`      | コマンドパレットを開閉 | `client.palette.toggle` |
| `r`      | 設定を再読み込み       | `client.config.reload`  |

### その他

| Ctrl+X → | アクション              | Rex action                          |
| -------- | ----------------------- | ----------------------------------- |
| `Ctrl+X` | `Ctrl+X` をペインへ送る | `pane.send_key`（`key = "ctrl+x"`） |

## リサイズモード

`rex.mode("resize", { exclusive = true })` で定義したモードです。`Alt+R` で入り、`Enter` または `Esc` で抜けます。モード中は矢印キーまたは `h` / `j` / `k` / `l` でペインをリサイズします。

| キー            | アクション             | Rex action                               |
| --------------- | ---------------------- | ---------------------------------------- |
| `Alt+R`         | リサイズモードに入る   | `client.mode.enter`（`name = "resize"`） |
| `Enter` / `Esc` | リサイズモードを抜ける | `client.mode.exit`                       |
| `←` / `h`       | 左へリサイズ           | `pane.resize`（`direction = "left"`）    |
| `↓` / `j`       | 下へリサイズ           | `pane.resize`（`direction = "down"`）    |
| `↑` / `k`       | 上へリサイズ           | `pane.resize`（`direction = "up"`）      |
| `→` / `l`       | 右へリサイズ           | `pane.resize`（`direction = "right"`）   |

## プレフィックスなしの直接バインド

| キー               | アクション                 | Rex action                                                  |
| ------------------ | -------------------------- | ----------------------------------------------------------- |
| `Ctrl+Shift+=`     | フォントサイズを大きくする | `client.font.increase`                                      |
| `Ctrl+-`           | フォントサイズを小さくする | `client.font.decrease`                                      |
| `Ctrl+0`           | フォントサイズ初期化       | `client.font.reset`                                         |
| `Ctrl+Alt+H` / `L` | タブ位置を左右へ移動       | `client.tab.move`（`direction = "backward"` / `"forward"`） |

### `pane.send_key` で送るキー

次のキーは `pane.send_key` でペインへ送ります。

| キー        | ペインへ送るキー | Rex action                             |
| ----------- | ---------------- | -------------------------------------- |
| `Ctrl+Z`    | `ctrl+z`         | `pane.send_key`（`key = "ctrl+z"`）    |
| `Ctrl+J`    | `ctrl+j`         | `pane.send_key`（`key = "ctrl+j"`）    |
| `Alt+Enter` | `ctrl+j`         | `pane.send_key`（`key = "ctrl+j"`）    |
| `Ctrl+L`    | `ctrl+l`         | `pane.send_key`（`key = "ctrl+l"`）    |
| `Backspace` | `backspace`      | `pane.send_key`（`key = "backspace"`） |
| `Ctrl+[`    | `esc`            | `pane.send_key`（`key = "esc"`）       |

## JIS キーボードの注意点

JIS キーボードの `¥` は、文字で指定すると unknown key になります。そのため右分割は物理キー（`KeyboardEvent.code`）の `[IntlYen]` で指定しています。

```lua
rex.bind("ctrl+x>[IntlYen]", "pane.split", { direction = "right" })
```

## 新しいキーバインドの追加

```lua
-- Ctrl+X プレフィックス
rex.bind("ctrl+x>KEY", "action")

-- 引数付き
rex.bind("ctrl+x>KEY", "pane.split", { direction = "right" })

-- バインドの解除
rex.unbind("ctrl+x>KEY")
```

追加後は `Ctrl+X` → `r`（`client.config.reload`）または `rex config reload` で設定を再読み込みします。設定の検査は `rex config check` で行います。

## 外部エージェントからペインを読む（`rex-peek`）

Rex の外で動くエージェント（T3 経由で起動した Claude Code など）がペインの中身を読むための、読み取り専用のラッパーが [`bin/rex-peek`](../../bin/rex-peek) です。外からは `REX_BLOCK` が無いので、ID を明示して使います。

```sh
~/.config/bin/rex-peek ls --json                      # セッション一覧（--json 可）
~/.config/bin/rex-peek blocks session:SESSION_ID      # ペイン一覧（--json 可）
~/.config/bin/rex-peek capture block:BLOCK_ID 200     # ペインの末尾 N 行（既定 200、最大 2000）
```

- できるのはこの 3 つだけです。`send`・`send-key`・`kill` などの操作や、`-S`・`-C` などのフラグの受け渡しはしません。SESSION と BLOCK は `--json` が返す完全な ID（`session:...` / `block:...`）だけを受け付けます。ラベルや短縮 ID は rex 側でラベル・位置・末尾一致として解決され、意図しないペインを指しうるため受け付けません
- Rex サーバーを起動しません（`--autostart=false`）。サーバーが止まっているときはエラーで終わります
- Zsh と Bash では設定ディレクトリの `bin` を `PATH` に追加しています。外部エージェントがその `PATH` を引き継ぐとは限らないため、フルパスで呼びます。Claude Code で確認なしに実行する許可は `claude-workspace/settings.json` 側で設定します
- 読んだ内容は、会社のコードを含む場合も含めて、呼び出し元のエージェントにそのまま渡ります

## 公式リファレンス

- [Rex Docs](https://www.superlogical.com/rex/docs) — 公式文書
- [Config](https://www.superlogical.com/rex/docs/customize/config) — 設定ファイル
- [Mac Actions](https://www.superlogical.com/rex/docs/reference/mac-actions) — アクション一覧
