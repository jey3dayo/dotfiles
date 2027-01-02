---
type: reference
title: Hammerspoon Configuration
description: 接続状況に応じた既定の音声入出力の切り替えと、Ctrl+ドラッグやショートカットでのウィンドウ移動を行う Hammerspoon 設定
resource: docs/tools/hammerspoon.md
tags:
  - category/configuration
  - layer/tool
  - tool/hammerspoon
  - environment/macos
  - audience/developer
timestamp: 2027-01-01
audience: developer
owner: dotfiles
---

# Hammerspoon Configuration

Hammerspoon はディスプレイの接続状況、Zoom の会議状態、AirPods の接続状況に応じて、macOS の既定の入出力デバイスを切り替えます。また、Ctrl を押しながらの左ドラッグでウィンドウを移動し、Ctrl+Shift+H/J/K/L で画面の半分に配置し、Ctrl+Shift+M で中央に寄せます。

Claude 向けの短いルールは [`.claude/rules/tools/hammerspoon.md`](../../.claude/rules/tools/hammerspoon.md) にあります。

## ファイル構成

| ファイル                                                                               | 役割                                                                                                                                                                       |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`hammerspoon/init.lua`](../../hammerspoon/init.lua)                                   | ディスプレイ、オーディオデバイス、スリープ復帰、Zoom ウィンドウを監視し、既定の入出力デバイスを変更する。ウィンドウ移動の event tap を開始し、配置ショートカットを登録する |
| [`hammerspoon/mic_rules.lua`](../../hammerspoon/mic_rules.lua)                         | Zoom の会議状態を判定し、切り替え先の入出力デバイスを選ぶ。`hs.*` に依存しない純粋関数                                                                                     |
| [`hammerspoon/window_drag.lua`](../../hammerspoon/window_drag.lua)                     | Ctrl+左ドラッグでウィンドウを移動する event tap。`hs` は引数で受け取る                                                                                                     |
| [`spec/hammerspoon_window_drag_spec.lua`](../../spec/hammerspoon_window_drag_spec.lua) | ウィンドウ移動のテスト（`mise run test:lua`）                                                                                                                              |
| [`hammerspoon/window_keys.lua`](../../hammerspoon/window_keys.lua)                     | ウィンドウを配置するショートカット。`hs` は引数で受け取る                                                                                                                  |
| [`spec/hammerspoon_window_keys_spec.lua`](../../spec/hammerspoon_window_keys_spec.lua) | 配置ショートカットのテスト（`mise run test:lua`）                                                                                                                          |
| [`spec/hammerspoon_mic_rules_spec.lua`](../../spec/hammerspoon_mic_rules_spec.lua)     | 判定ロジックのテスト（`mise run test:lua`）                                                                                                                                |

## 切り替えルール

ディスプレイ名を部分一致で照合し、自宅、会社、その他の順に判定します。

| 環境                                                            | 通常の入力（自宅は Zoom 会議中に変更）                      | 通常の出力                    | AirPods 接続中の入力    | AirPods 接続中の出力 |
| --------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------- | ----------------------- | -------------------- |
| 自宅（`DELL P3425WE`）                                          | 会議外は `Anker PowerConf C200`、会議中は `USB audio CODEC` | `TX-384Khz Hifi Type-C Audio` | `USB audio CODEC`       | AirPods              |
| 会社（`DELL S3423DWC`）                                         | `Logicool Webcam C930e`                                     | `DELL S3423DWC`               | `Logicool Webcam C930e` | AirPods              |
| MacBook 単体（自宅・会社に該当せず画面が 1 枚以下）             | `MacBook Proのマイク`                                       | `MacBook Proのスピーカー`     | `MacBook Proのマイク`   | AirPods              |
| その他の外部ディスプレイ（自宅・会社に該当せず画面が 2 枚以上） | 変更なし                                                    | 変更なし                      | 変更なし                | 変更なし             |

- 出力デバイス名に `AirPods` を含む機器があれば、表の AirPods 接続中の列を適用します。AirPods のマイクは入力候補から除外します。切断後は通常のルールに戻り、自宅の入力はその時点の Zoom 会議状態で決まります。
- 自宅の USB DAC はライン出力用に音量を 100 にしてミュートを解除します。他の出力先のミュート状態は変更しません。会社の `DELL S3423DWC` と MacBook 単体の内蔵スピーカーは 0 にします。AirPods の音量は MacBook 単体のときだけ 75 にします。
- 設定の読み込み時と、対象の出力先や設定音量が変わったときに音量を適用します。同じ出力先と設定音量が続く間は、手動で調整した音量やミュート状態を維持します。macOS の音量制御に対応していない出力では音量は変わりません。
- 入出力デバイス名も部分一致で照合します。内蔵デバイスの英語名 `MacBook Pro Microphone` と `MacBook Pro Speakers` も使えます。目的のデバイスが見つからない場合は、該当する側の設定を維持します。
- 自動で選ぶ機器と音量・ミュート方針を、入力と出力で別々に記憶します。片方の計画だけが変わったときは、もう片方の手動選択を維持します。スリープ復帰や機器の増減があっても、同じ計画を適用済みなら手動で選んだ既定機器を戻しません。対象機器がなくなって再び見つかった場合は、新しい計画として扱います。
- 既定機器の切り替えに失敗した場合は、次の監視イベントで、失敗前から既定機器が変わっていない場合だけ再試行します。切り替えに成功すると、通知「マイク切替」または「出力切替」に機器名を出します。
- 出力機器の取得に失敗しても、AirPods が外れたとは判断せず、直前の計画を維持します。取得や出力の音量・ミュート設定に失敗した場合、監視イベントと同じタイマーで最大 2 回再試行します。音量・ミュートの再試行は同じ機器の同じ計画で、失敗後に設定が変わっていないと確認できる場合に限ります。成功した設定はやり直さず、手動で変更した既定機器は戻しません。
- 設定の読み込み時にルールを適用します。ディスプレイの接続・切断、オーディオデバイスの増減、スリープ復帰が続けて起きた場合は、1.5 秒のデバウンスで 1 回にまとめます。
- オーディオデバイスの watcher は増減イベント `dev#` で再適用します。手動で既定の入出力を選び直した場合、その変更イベントだけでは再適用しません。[Hammerspoon 1.1.1 の watcher ソース](https://github.com/Hammerspoon/hammerspoon/blob/1.1.1/extensions/audiodevice/libaudiodevice_watcher.m#L68-L86)

### Zoom 会議の判定

- Zoom アプリ（`us.zoom.xos`）に「Zoom Meeting」または「Zoom ミーティング」で始まる会議ウィンドウがあれば、会議中と判定します。起動中のメインウィンドウだけなら会議外です。
- ウィンドウの生成・破棄・タイトル変更を監視し、見逃したイベントを補うため 5 秒ごとにも確認します。会議状態が変わったときだけ、1.5 秒のデバウンスを経て切り替え処理を呼びます。
- Zoom に切り替えを反映するには、Zoom のマイク設定を「システム設定と同じ」にします。

## ウィンドウのドラッグ移動

Ctrl だけを押しながら、ウィンドウのどこかを左ドラッグすると、そのウィンドウが移動します。Command、Option、Shift を併用した操作は、そのままアプリに渡します。

- 押した位置から約 4px を超えて動かすと移動を始めます。その前に Ctrl を離すと、通常のドラッグとしてアプリに渡します。移動中に Ctrl を離しても、マウスボタンを離すまで移動します。
- ドラッグせずに離すと、通常の Ctrl+クリックとして扱います。コンテキストメニューはボタンを離した時点で開くため、押したままメニュー項目へドラッグして選ぶ操作はできません。
- デスクトップなどウィンドウがない場所と、フルスクリーンのウィンドウでは、操作をそのまま渡します。
- ウィンドウ上では、アプリ独自の Ctrl+ドラッグ操作は使えません。
- Hammerspoon にアクセシビリティ権限が必要です。権限を許可した後は「Reload Config」を実行してください。

## ウィンドウの配置ショートカット

フォーカス中のウィンドウを、そのウィンドウがある画面のメニューバーと Dock を除いた領域を基準に配置します。中央寄せはウィンドウのサイズを変えません。

| キー         | 配置   |
| ------------ | ------ |
| Ctrl+Shift+H | 左半分 |
| Ctrl+Shift+J | 下半分 |
| Ctrl+Shift+K | 上半分 |
| Ctrl+Shift+L | 右半分 |
| Ctrl+Shift+M | 中央   |

- フォーカス中のウィンドウがない場合と、フルスクリーンの場合は何もしません。
- Ctrl+Shift+H/J/K/L/M はグローバルに取られ、前面アプリには届きません。macOS の日本語入力で Ctrl+Shift+J/K/L を使う入力モードの切り替えも、この割り当てが優先される可能性があります。
- アプリの最小サイズが半分より大きいウィンドウは、画面からはみ出す場合があります。

## 導入

1. `brew bundle --file="$HOME/.config/Brewfile"` で `Brewfile` の cask `hammerspoon` を入れます。`mise bootstrap` は `[bootstrap.packages]` の formula だけを扱うため、この cask は入りません。
2. `mise dotfiles apply --yes` で `~/.hammerspoon` を `~/.config/hammerspoon` への symlink として配置します。Hammerspoon の初回起動より前に実行してください。起動後に `~/.hammerspoon` が実ディレクトリとして作られていると、配置が競合します。
3. Hammerspoon を起動し、メニューバーのアイコンから「Reload Config」を実行します。初回は macOS が権限を求めたら許可します。

設定を編集した後も、メニューバーの「Reload Config」で再読み込みします。

### 設定の置き場所

確認時点の Hammerspoon 1.1.1 のソースでは、設定ファイルの既定値は `~/.hammerspoon/init.lua` で、`~/.config/hammerspoon/` を自動では探索しません。この repo は symlink で `~/.hammerspoon` を `hammerspoon/` に向けます。

別の方法として、`defaults write org.hammerspoon.Hammerspoon MJConfigFile "~/.config/hammerspoon/init.lua"` でも設定ファイルを指定できます。ただし、この repo では使いません。

起動時に Hammerspoon が設定ディレクトリの下へ Spoons ディレクトリを作成するため、`.gitignore` で除外しています。

## 既知の限界

- ウィンドウの特定と移動は event tap の中でアクセシビリティ API を同期的に呼びます。応答の遅いアプリでは、移動がポインタに遅れたり、左ボタンの入力が一時的に滞ったりする可能性があります。
- watcher、ウィンドウフィルター、ポーリングタイマー、event tap はグローバル変数に保持しています。設定の読み込み後も GC で回収されずに動作します。[Hammerspoon Getting Started](https://www.hammerspoon.org/go/)
- 蓋を閉じて外部ディスプレイ 1 枚を使うクラムシェルでも、`DELL P3425WE` なら自宅、`DELL S3423DWC` なら会社のルールを適用します。その他の外部ディスプレイが 1 枚の場合は MacBook 単体と判定し、内蔵スピーカーの音量も 0 にします。
- Zoom の会議ウィンドウは `hs.window.filter` が追跡した一覧から判定します。Hammerspoon の起動・再読み込み時に別の Mission Control Space にあった会議ウィンドウは、まだ追跡されず会議外と判定される場合があります。会議中に Space を移動しても、追跡済みのウィンドウは会議中のままです。
- テストでは入出力デバイスの選択、会議タイトルの判定、watcher とタイマーの登録、オーディオデバイス増減イベントへの反応を確認します。AirPods の接続・切断、会社ディスプレイ、Zoom 会議での切り替えは実機で確認します。ウィンドウ移動はテストで状態遷移とイベントの再投入を確認し、実際のドラッグと右クリックメニューは実機で確認します。配置ショートカットはテストで配置先の計算を確認し、キー登録と実際の配置は実機で確認します。
