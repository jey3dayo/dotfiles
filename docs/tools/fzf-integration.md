---
type: reference
title: FZF Integration Guide
description: Zsh と Git における FZF のキーバインドと設定箇所
resource: docs/tools/fzf-integration.md
tags:
  - category/integration
  - layer/tool
  - tool/fzf
  - environment/cross-platform
  - audience/developer
timestamp: 2026-12-18
audience: developer
owner: dotfiles
---

# FZF Integration Guide

FZF は Zsh のファイル・リポジトリ・プロセス選択と Git 操作に使います。履歴検索の `Ctrl+R` は atuin が担当します。

Claude 向けの短いルールは [`.claude/rules/tools/fzf-integration.md`](../../.claude/rules/tools/fzf-integration.md) にあります。

## Key Bindings

### Global

| キー                     | 機能                                  | 実装                             |
| ------------------------ | ------------------------------------- | -------------------------------- |
| `^]`                     | ghq リポジトリ選択                    | `zsh/lib/widgets/fzf.zsh`        |
| `^gx` / `^g^x`           | プロセス選択・kill                    | `zsh/lib/widgets/fzf.zsh`        |
| `^gh` / `^g^h`           | SSH ホスト選択・接続                  | `zsh/lib/widgets/fzf.zsh`        |
| `^T`                     | ファイル選択                          | `zsh/lib/widgets/fzf.zsh`        |
| `Alt+C` / `^gc` / `^g^c` | ディレクトリ選択・移動                | `zsh/lib/widgets/fzf.zsh`        |
| `^R`                     | コマンド履歴検索（atuin、FZF 不使用） | `zsh/lib/integrations/atuin.zsh` |

### Git

| キー           | 機能                                                                    | 実装                              |
| -------------- | ----------------------------------------------------------------------- | --------------------------------- |
| `^gg` / `^g^g` | Git 操作メニュー                                                        | `zsh/lib/widgets/git-widgets.zsh` |
| `^gs` / `^g^s` | `git status -sb` をバッファへ挿入・実行                                 | `zsh/lib/widgets/git-widgets.zsh` |
| `^gd` / `^g^d` | `git diff` をバッファへ挿入・実行                                       | `zsh/lib/widgets/git-widgets.zsh` |
| `^ga` / `^g^a` | `git add -p` をバッファへ挿入・実行                                     | `zsh/lib/widgets/git-widgets.zsh` |
| `^gb` / `^g^b` | `gh browse` でリポジトリを開く                                          | `zsh/lib/widgets/git-widgets.zsh` |
| `^gw` / `^g^w` | worktree とブランチの一覧から移動・切り替え（`Alt-W` で worktree 作成） | `zsh/lib/widgets/git-widgets.zsh` |
| `^gW`          | fzf-git の worktree 一覧（自動移動せず、`Ctrl+X` で削除）               | `zsh/lib/widgets/git-widgets.zsh` |
| `^gz` / `^g^z` | fzf-git の stash 一覧（`Ctrl+X` で削除）                                | `fzf-git.sh`                      |
| `^gH`          | fzf-git のコミット一覧（`^gh` は SSH 選択に使う）                       | `zsh/lib/widgets/git-widgets.zsh` |
| `^g^f`         | fzf-git の Git file / diff picker                                       | `fzf-git.sh`                      |
| `^g?`          | fzf-git のキーバインド一覧                                              | `fzf-git.sh`                      |

`gco` は静的な `git checkout` abbreviation です。`^gs` / `^ga` は Git コマンドをバッファへ挿入して実行します。`^gw` はこのリポジトリ独自の切り替え機能です。既存の worktree、worktree のないローカルブランチ、ローカルにないリモートブランチを 1 つの一覧に出します。`Enter` で worktree なら `cd`、ブランチなら `git switch` を実行し、`Alt-W` を押すと、`git wt` で worktree を作成して移動します（既存の worktree があれば再利用します）。worktree の作成・整理は `^gg` のメニューからも実行できます。

## Configuration and Troubleshooting

- FZF の既定オプション、ファイル検索、`^]` / `^T` / `^gx` の設定は [`zsh/lib/widgets/fzf.zsh`](../../zsh/lib/widgets/fzf.zsh) にあります。
- fzf-tab の候補表示設定は [`zsh/lib/widgets/fzf-tab.zsh`](../../zsh/lib/widgets/fzf-tab.zsh) にあります。
- fzf-git と Git ウィジェットの読み込み・キーバインドは [`zsh/lib/widgets/git-widgets.zsh`](../../zsh/lib/widgets/git-widgets.zsh) と [`zsh/sheldon/plugins.toml`](../../zsh/sheldon/plugins.toml) を確認してください。
- FZF が見つからない場合は `mise install` を実行します。FZF は Windows 以外の開発機向け mise 設定（[`mise/config.dev-posix.toml`](../../mise/config.dev-posix.toml)）で管理しています。
- Tab 補完が表示されない場合は fzf-tab の設定と Sheldon のプラグイン定義を確認し、Zsh を再起動します。

mise と Homebrew のどちらでツールを管理するかは [セットアップ方針](../setup.md#package-management-philosophy) を参照してください。
