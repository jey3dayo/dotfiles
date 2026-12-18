---
type: reference
title: Mise Task Safety and Discovery
description: mise タスクの実行影響、調べ方、状態変更を伴うタスクの注意点
resource: docs/tools/mise-tasks.md
tags:
  - category/configuration
  - layer/tool
  - tool/mise
  - environment/cross-platform
  - audience/developer
timestamp: 2026-12-18
audience: developer
owner: dotfiles
---

# Mise Task Safety and Discovery

タスク名と現在の定義は `mise tasks` で一覧でき、個別の動作は `mise tasks info <task>` で確認できます。定義は [`mise/local-tasks/`](../../mise/local-tasks/) と [`mise/tasks/`](../../mise/tasks/) にあります。完全なタスク一覧はこの文書へ複製しません。

`check` / 通常の `ci` は非破壊的に保ち、`reset`、`clean`、`prune`、deploy、in-place restore は明示的な個別タスクに置きます。`mise bootstrap` はマシン全体の状態を宣言どおりに収束させ、`mise dotfiles status` は配布状態を確認し、`mise dotfiles apply` は dotfiles を適用します。

## Execution Impact

| 影響             | 例                                                                                                          | 実行前の確認事項                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 検証のみ         | `ci`、`ci:quick`、`check`、`format:*:check`、`brewfile:diff`、`audit:orphans`、`mise dotfiles status`       | 通常の品質確認として実行できます。`ci` は `busted` が無い・壊れているときだけ `luarocks install --local busted` で導入します。                                                                                   |
| 作業ツリー変更   | `format`、書き込みを行う `format:*`                                                                         | `format:*:check` はファイルを書き換えません。書き込みタスクは対象と差分を確認します。                                                                                                                            |
| ローカル状態変更 | `ci:full`、`ci:verify-deploy`、`mise bootstrap`、`setup`、`brewfile:restore`、`mise dotfiles apply --force` | `ci:full` と `ci:verify-deploy` は内部で `mise dotfiles apply --yes --force` を実行し、既存の配布対象ファイルを上書きします。これらと `mise dotfiles apply --force` は、ユーザー確認なしで実行しないでください。 |
| 外部取得・更新   | `update`、`update:brew`、`update:mise`                                                                      | `update` は `git pull --ff-only` とツールの更新に続き、`biome migrate --write` で Biome の設定を書き換えます。取得元、更新対象、作業ツリーの差分を確認してください。                                             |
| 破棄を伴う更新   | `update:submodules`、`update:external-repos`                                                                | `update:submodules` はローカル変更を破棄し、`update:external-repos` は外部 checkout を強制リセットします。必要な変更を退避したうえで実行し、ユーザー確認なしでは実行しないでください。                           |
| 秘密情報関連     | `setup-env`、`env:encrypt`、`env:decrypt`、`env:print`、`ci:gitleaks`                                       | 暗号化ファイル・復号先・出力先を確認します。秘密情報を共有ログへ出力しないでください。                                                                                                                           |

`mise run claude:plugins` は既定では読み取り専用です。`-- --apply` を付けると、不足しているマーケットプレイスとプラグインを追加し、無効なユーザープラグインを有効にします。詳細は [Claude Code プラグイン](../../claude-plugins/README.md) を参照してください。

`mise bootstrap --dry-run` は適用前の差分確認に使います。`mise tasks info <task>` で対象や実行内容が分からない場合は、該当する TOML とヘルパースクリプトを確認してから実行してください。

## Ownership and References

- 設定ファイルの役割と環境選択: [Mise Reference](mise.md)
- backend 選定やバージョン固定の理由: [Mise Configuration Reference](mise-config.md)
- mise / Homebrew / Chocolatey の使い分け: [Package Management Philosophy](../setup.md#package-management-philosophy)
- Brewfile の例外と cleanup の注意: [Workflows & Maintenance](workflows.md#brewfile)
- APM の詳細な操作・検証・配布: [APM Workspace](apm-workspace.md)
