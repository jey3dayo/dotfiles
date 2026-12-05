---
type: reference
title: Hammerspoon Configuration
description: ディスプレイ接続状況に応じてマイク入力を自動で切り替える Hammerspoon 設定のルール、導入、既知の限界、未決の残件
resource: docs/tools/hammerspoon.md
tags:
  - category/configuration
  - layer/tool
  - tool/hammerspoon
  - environment/macos
  - audience/developer
timestamp: 2026-12-05
audience: developer
owner: dotfiles
---

# Hammerspoon Configuration

Hammerspoon による macOS 自動化の正本です。現在の用途は、接続しているディスプレイに合わせて既定の入力デバイス（マイク）を切り替えることだけです。

Claude 向けの短いルールは [`.claude/rules/tools/hammerspoon.md`](../../.claude/rules/tools/hammerspoon.md) にあります。

## ファイル構成

| ファイル                                                                           | 役割                                                                                                |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [`hammerspoon/init.lua`](../../hammerspoon/init.lua)                               | watcher とデバイス操作の配線。ディスプレイ、オーディオデバイス、スリープ復帰を検知して切り替える    |
| [`hammerspoon/mic_rules.lua`](../../hammerspoon/mic_rules.lua)                     | 判定ロジック。ディスプレイ名とマイク名の一覧から、選ぶデバイスを決める。`hs.*` に依存しない純粋関数 |
| [`spec/hammerspoon_mic_rules_spec.lua`](../../spec/hammerspoon_mic_rules_spec.lua) | 判定ロジックのテスト（`mise run test:lua`）                                                         |

## 切り替えルール

| 接続状況                                                | 入力デバイス                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| 自宅ディスプレイ `DELL P3425WE` が接続されている        | `USB audio CODEC`                                               |
| 外部ディスプレイなし（MacBook 単体）                    | `MacBook Proのマイク`（英語名 `MacBook Pro Microphone` も許容） |
| 上記以外の外部ディスプレイ（会社の Dell S3423DWC など） | 何もしない                                                      |

- 名前は部分一致で照合します。目的のデバイスが存在しない場合も何もしません。
- すでに目的のデバイスが既定入力なら何もしません。切り替えたときだけ、通知「マイク切替」にデバイス名を出します。
- Anker PowerConf C200 と iPhone のマイクは対象外です。
- 契機は、ディスプレイの接続・切断、オーディオデバイスの変更、スリープ復帰です。連続した発火は 1.5 秒のデバウンスで 1 回にまとめます。

## 導入

1. `brew bundle --file="$HOME/.config/Brewfile"` で `Brewfile` の cask `hammerspoon` を入れます。`mise bootstrap` は `[bootstrap.packages]` の formula だけを扱うため、この cask は入りません。
2. `mise dotfiles apply --yes` で `~/.hammerspoon` を `~/.config/hammerspoon` への symlink として配置します。Hammerspoon の初回起動より前に実行してください。起動後に `~/.hammerspoon` が実ディレクトリとして作られていると、配置が競合します。
3. Hammerspoon を起動し、メニューバーのアイコンから「Reload Config」を実行します。初回は macOS が権限を求めたら許可します。

設定を編集した後も、メニューバーの「Reload Config」で再読み込みします。

### 設定の置き場所

Hammerspoon 1.1.1 のソースでは、設定ファイルの既定値は `~/.hammerspoon/init.lua` で、`~/.config/hammerspoon/` を自動では探索しません。この repo は symlink で `~/.hammerspoon` を `hammerspoon/` に向けます。

別の方法として、`defaults write org.hammerspoon.Hammerspoon MJConfigFile "~/.config/hammerspoon/init.lua"` でも設定ファイルを指定できます。ただし、この repo では使いません。

起動時に Hammerspoon が設定ディレクトリの下へ Spoons ディレクトリを作成するため、`.gitignore` で除外しています。

## 既知の限界

- `mic_screen_watcher` と `mic_caffeinate_watcher` はグローバル変数に保持しています。`local` にすると `init.lua` の終了後に GC で回収され、ディスプレイの接続・切断とスリープ復帰に反応しなくなります（[Getting Started](https://www.hammerspoon.org/go/) の variable lifecycles）。
- クラムシェル（蓋を閉じて外部ディスプレイ 1 枚だけを使う）では `hs.screen.allScreens()` が 1 枚になり、「MacBook 単体」と判定されます。外部ディスプレイが `DELL P3425WE` なら `USB audio CODEC` を、それ以外なら `MacBook Proのマイク` を選びます。内蔵ディスプレイを確実に判定する API がないため、判定は足していません。
- 実機での動作は、Hammerspoon の外では検証できません。テストが保証するのは `hammerspoon/mic_rules.lua` の判定だけで、`hs.*` を呼ぶ `hammerspoon/init.lua` は対象外です。

## 残件

- 会社のルールは未決です。自宅ディスプレイがなく、会社の外部ディスプレイ（Dell S3423DWC など）と内蔵ディスプレイを併用しているときは、現状どのマイクにも切り替えません。決まったら `hammerspoon/mic_rules.lua` に追加します。
