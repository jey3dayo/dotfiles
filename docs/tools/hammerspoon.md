---
type: reference
title: Hammerspoon Configuration
description: ディスプレイ接続状況と Zoom の会議状態に応じてマイク入力を自動で切り替える Hammerspoon 設定
resource: docs/tools/hammerspoon.md
tags:
  - category/configuration
  - layer/tool
  - tool/hammerspoon
  - environment/macos
  - audience/developer
timestamp: 2026-12-07
audience: developer
owner: dotfiles
---

# Hammerspoon Configuration

Hammerspoon による macOS 自動化の正本です。接続しているディスプレイと Zoom の会議状態に応じて、macOS の既定の入力デバイス（マイク）を切り替えます。

Claude 向けの短いルールは [`.claude/rules/tools/hammerspoon.md`](../../.claude/rules/tools/hammerspoon.md) にあります。

## ファイル構成

| ファイル                                                                           | 役割                                                                                                          |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [`hammerspoon/init.lua`](../../hammerspoon/init.lua)                               | watcher とデバイス操作の配線。ディスプレイ、オーディオデバイス、スリープ復帰、Zoom ウィンドウの変化を検知する |
| [`hammerspoon/mic_rules.lua`](../../hammerspoon/mic_rules.lua)                     | Zoom の会議状態を判定し、切り替え先のマイクを選ぶ。`hs.*` に依存しない純粋関数                                |
| [`spec/hammerspoon_mic_rules_spec.lua`](../../spec/hammerspoon_mic_rules_spec.lua) | 判定ロジックのテスト（`mise run test:lua`）                                                                   |

## 切り替えルール

| 接続状況                                                | 入力デバイス                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| `DELL P3425WE` が接続されていて、Zoom 会議外            | `Anker PowerConf C200`                                          |
| `DELL P3425WE` が接続されていて、Zoom 会議中            | `USB audio CODEC`。会議が終わると `Anker PowerConf C200` に戻す |
| 外部ディスプレイなし（MacBook 単体）                    | `MacBook Proのマイク`（英語名 `MacBook Pro Microphone` も許容） |
| 上記以外の外部ディスプレイ（会社の Dell S3423DWC など） | 何もしない                                                      |

- 名前は部分一致で照合します。目的のデバイスが存在しない場合も何もしません。
- すでに目的のデバイスが既定入力なら何もしません。切り替えたときだけ、通知「マイク切替」にデバイス名を出します。
- iPhone のマイクは対象外です。
- 契機は、ディスプレイの接続・切断、オーディオデバイスの変更、スリープ復帰です。連続した発火は 1.5 秒のデバウンスで 1 回にまとめます。

### Zoom 会議の判定

- Zoom アプリ（`us.zoom.xos`）に「Zoom Meeting」または「Zoom ミーティング」で始まる会議ウィンドウがあれば、会議中と判定します。起動中のメインウィンドウだけなら会議外です。
- ウィンドウの生成・破棄・タイトル変更を監視し、見逃したイベントを補うため 5 秒ごとにも確認します。会議状態が変わったときだけ、1.5 秒のデバウンスを経て切り替え処理を呼びます。
- Zoom に切り替えを反映するには、Zoom のマイク設定を「システム設定と同じ」にします。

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

- watcher、ウィンドウフィルター、ポーリングタイマーはグローバル変数に保持しています。設定の読み込み後も GC で回収されずに動作します。[Hammerspoon Getting Started](https://www.hammerspoon.org/go/)
- クラムシェル（蓋を閉じて外部ディスプレイ 1 枚だけを使う）では、`hs.screen.allScreens()` が 1 枚になります。`DELL P3425WE` なら自宅ルールを適用し、それ以外なら MacBook 単体と判定して `MacBook Proのマイク` を選びます。
- Zoom のウィンドウ取得に使う `hs.application:allWindows()` は、現在の Mission Control Space だけを対象にします。会議ウィンドウが別の Space にあると、会議外と判定される場合があります。[Hammerspoon 1.1.1 のソース](https://github.com/Hammerspoon/hammerspoon/blob/1.1.1/extensions/application/libapplication.m#L229-L240)
- テストでは、マイクの選択と会議タイトルの判定、watcher とタイマーの登録を確認します。Zoom 会議での切り替えは実機で確認します。

## 残件

- 会社のルールは未決です。自宅ディスプレイがなく、会社の外部ディスプレイ（Dell S3423DWC など）と内蔵ディスプレイを併用しているときは、現状どのマイクにも切り替えません。決まったら `hammerspoon/mic_rules.lua` に追加します。
