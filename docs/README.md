---
type: index
title: Documentation
description: dotfiles のセットアップ、運用、ツール設定に関する文書の索引
resource: docs/README.md
tags:
  - category/guide
  - layer/support
  - environment/cross-platform
  - audience/developer
timestamp: 2026-12-18
audience: developer
owner: dotfiles
---

# Documentation

新しいマシンの導入は [Setup Guide](setup.md) から、既存環境の運用・復旧は下のガイドから始めてください。リポジトリの概要は [README](../README.md)、AI 協働ルールは [AGENTS.md](../AGENTS.md) を参照してください。

## Setup and operations

- [Setup Guide](setup.md) - 導入手順、初期設定、検証方法、ツール管理方針
- [Workflows & Maintenance](tools/workflows.md) - 定期メンテナンス、品質確認、Brewfile 管理
- [Security](security.md) - 秘密情報の分類、gitleaks 運用、インシデント対応
- [Disaster Recovery](disaster-recovery.md) - `mise bootstrap` 環境の復旧手順
- [Documentation Governance](documentation.md) - 文書の役割分担、メタデータ規約、更新ルール

## Tool guides

### Environment and operations

- [Mise](tools/mise.md) - mise の環境選択、設定構成、タスクの境界
  - [Task Safety & Discovery](tools/mise-tasks.md) - タスクの調べ方と実行時の影響確認
  - [Config Reference](tools/mise-config.md) - backend 選定とバージョン固定の理由
- [APM Workspace](tools/apm-workspace.md) - 共通スキル・エージェント・ガイドの編集元と配布先
- [Claude Code プラグイン](../claude-plugins/README.md) - `claude:plugins` による設定の確認と反映
- [Glimmer と Qwen4](tools/glimmer.md) - ローカル `llama.cpp` による Muse Glimmer と Qwen4 の機材別構成と起動スクリプト
- [1Password CLI](tools/1password.md) - CLI 認証、環境変数の 2 層管理、service account の運用

### Shell and development tools

- [Git](tools/git.md) - Git 設定の階層構造、読み込み順、worktree フック
- [Zsh](tools/zsh.md) - シェル構成、遅延ロード方針、読み込み順
- [FZF](tools/fzf-integration.md) - Git・シェル間の統合とキーバインド
- [Neovim](tools/nvim.md) - エディタ設定、LSP、プラグイン管理
- [Rex](tools/rex.md) - Rex ターミナルの設定と `Ctrl+X` プレフィックス
- [Ghostty](tools/ghostty.md) - Ghostty ターミナルの設定と `Ctrl+B` プレフィックス
- [Herdr](../herdr/config.toml) - キーバインドとペインの設定
- [Karabiner-Elements](tools/karabiner.md) - macOS のキーバインド設定とリーダーキー実装パターン
- [Hammerspoon](tools/hammerspoon.md) - ディスプレイ接続状況などに応じた音声入出力の自動切り替え、ウィンドウの移動と半分配置
- [SSH](tools/ssh.md) - SSH の階層設定と診断手順

## アーカイブ

- [WezTerm](../archive/wezterm/README.md) - 旧環境の設定ガイド、スキル、Claude ルール
