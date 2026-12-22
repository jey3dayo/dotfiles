---
type: reference
title: Glimmer Local Inference Configuration
description: Muse Glimmer 1.5 を llama.cpp でローカル運用するための機材別モデル選定、起動設定、配布構成の正本
resource: docs/tools/glimmer.md
tags:
  - category/configuration
  - layer/tool
  - environment/cross-platform
  - audience/developer
timestamp: 2026-12-22
audience: developer
owner: dotfiles
---

# Glimmer Local Inference Configuration

Muse Glimmer 1.5 をローカルの `llama-server`（`llama.cpp`）で運用するための機材別構成と起動スクリプトの正本です。`llama-server` の Anthropic 互換エンドポイント（`/v1/messages`）を T3 Code の `claudeGlimmer` から利用します。

## 機材別の構成

| 機材                          | 本体モデル（取得元）                                                                                       | Drafter（取得元）                                                                      | ポート  | コンテキスト / KV / FA                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------- | ------------------------------------------------ |
| macOS（Apple Silicon / 64GB） | `Me-Daniel/Muse-Glimmer-1.5-30B-GGUF` / `Muse-Glimmer-1.5-30B-12.4G-DMix-IQ3_M.gguf`                       | `meta-models/Muse-Glimmer-1.5-30B-GGUF` / `dflash-Muse-Glimmer-1.5-30B-INT4-Q4_K.gguf` | `10102` | `131072` / `q8_0` (`-ctk q8_0 -ctv q8_0`) / `on` |
| Windows（単体 GPU）           | Uncensored `IQ3_XXS` GGUF（Hugging Face 配布の Uncensored `IQ3_XXS`、実ファイル名は Windows 側で合わせる） | 不採用（単体起動）                                                                     | `10101` | `131072` / `q8_0` (`-ctk q8_0 -ctv q8_0`) / `on` |

ツールの導入元はパッケージマネージャ側で管理し、この文書にはバージョン番号を固定記載しません。

## 選定判断の理由

### macOS: DMix IQ3_M と DFlash-2 を採用

- ユニファイドメモリ環境では単体 GPU のような VRAM 上限による急激な性能劣化が起きません。
- `IQ3_XXS` に比べて `Q4_K` や `Q5_K` を多く含む DMix `IQ3_M` のほうが Metal 上での逆量子化負荷が軽く、ファイルサイズ増（約 1 GiB）以上に生成・プロンプト処理とも高速で、コードレビューの細部品質も安定します。
- 公式の DFlash-2（`--spec-type draft-dflash2 --spec-draft-n-max 7`）を組み合わせると、Metal 環境ではクラッシュなく大幅に生成速度が向上します。

### Windows: Uncensored IQ3_XXS 単体で DFlash-2 を不採用

- 単体 GPU の VRAM 制約下では混合量子化（DMix）が重くなり生成速度が大きく低下したため、Uncensored `IQ3_XXS` を採用しています。
- Windows の `llama.cpp` 環境では DFlash-2 を有効にすると一定のドラフト受入率が出ても生成速度が単体より減速した実績があるため、DFlash-2 は不採用としています。
- 内蔵 GPU（例: Ryzen 9600X の iGPU）を掴むことがあるため、事前に `llama-server --list-devices` でデバイス一覧を確認し、必要に応じて `GGML_VK_VISIBLE_DEVICES` で単体 GPU（例: RX 7800 XT）を指定します。

### 共通パラメータの注意点

- `-ctv q8_0` を使うには `--flash-attn on` が必須です（`off` では起動に失敗します）。
- K と V に異なる型（例: `-ctk q8_0 -ctv f16`）を指定して `--flash-attn on` にすると Metal の Flash Attention カーネルが使えず CPU フォールバックが発生して大幅に減速するため、K/V とも `q8_0` に揃えます。

## スクリプトの配置と配布

### macOS

- リポジトリ内の配置: [`bin/start-glimmer-llama.sh`](../../bin/start-glimmer-llama.sh)
- 配布宣言: [`mise/config.macos.toml`](../../mise/config.macos.toml) の `[dotfiles]` で `~/.local/bin/start-glimmer-llama.sh` へ symlink として配布します。
- 既定のモデル配置: `~/models/Muse-Glimmer-1.5-30B-12.4G-DMix-IQ3_M.gguf`（環境変数 `GLIMMER_MODEL_PATH` で上書き可能です）。
- 既定の drafter 解決: `~/.magnitude/models/hub/models--meta-models--Muse-Glimmer-1.5-30B-GGUF/snapshots/*/dflash-Muse-Glimmer-1.5-30B-INT4-Q4_K.gguf` を自動探索します（環境変数 `GLIMMER_DRAFT_PATH` で上書き可能です）。
- 既定のモデルエイリアスとエンドポイント: `muse-glimmer-1.5-dmix-iq3_m`、`http://127.0.0.1:10102`。

### Windows

- リポジトリ内の配置: [`windows/start-glimmer-128k.bat`](../../windows/start-glimmer-128k.bat)
- 配布宣言: [`mise/config.dev-windows.toml`](../../mise/config.dev-windows.toml) の `[dotfiles]` で `~/models/start-glimmer-128k.bat` へ copy として配布します（Windows の symlink 権限要件を避けるため copy）。
- 適用コマンド: `windows/setup.ps1` は `mise install` のみを実行するため、配布を反映するには Windows 側で `mise dotfiles apply`（または `MISE_ENV=bun,interactive,dev,dev-windows mise dotfiles apply`）を実行します。
- 既定の `llama-server.exe`: `%LOCALAPPDATA%\llama.cpp\llama-server.exe`（環境変数 `GLIMMER_LLAMA_SERVER` で上書き可能です）。
- 既定のモデル配置: `%USERPROFILE%\models\` 配下の `*IQ3_XXS*.gguf` を先頭一致で解決します。実ファイル名は Windows 側で合わせるか、環境変数 `GLIMMER_MODEL_PATH` で明示指定します。
- 既定のエンドポイント: `http://127.0.0.1:10101`（環境変数 `GLIMMER_LLAMA_PORT` で上書き可能です）。
