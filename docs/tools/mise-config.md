---
type: reference
title: Mise Configuration Reference
description: mise の backend 選定とバージョン固定の理由
resource: docs/tools/mise-config.md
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

# Mise Configuration Reference

設定ファイルの役割と `MISE_ENV` の選び方は [Mise Reference](mise.md) を参照してください。ツールのバージョンは各 mise 設定ファイルで管理します。この文書では、バージョン固定と backend 選定の理由を記録します。

## Pins and Backend Choices

### jactionlint

破壊的変更（breaking changes）に備えてバージョンを固定し、更新時に attestation を確認します。定義は [`mise/conf.d/00-tools-all.toml`](../../mise/conf.d/00-tools-all.toml) にあります。

### gh-actions-lock

`.github/workflows/actions.lock` の生成・検証用に、リポジトリルートの [`.mise.toml`](../../.mise.toml) でバージョンを厳密に固定しています。更新先は公開から 7 日以上経過した版に限り、`mise run actions-lock:generate` で lockfile を再生成して差分を確認します。アセットの実行ファイル名も同ファイルで指定しています。

### uv と pnpm

- `uv` は uvx 経由の自己参照を避けるため、`github:astral-sh/uv` backend を使います。
- `pnpm` はメジャーバージョンを固定し、マイナー / パッチ更新を許可します。

### tree-sitter-cli

WSL の glibc 不整合を回避するため cargo backend を使い、不要な default features を無効にしています。設定は [`mise/config.dev-posix.toml`](../../mise/config.dev-posix.toml) にあります。

## Environment-specific Exceptions

- Neovim の Lua 依存は Homebrew で管理しています。ツール管理層の使い分けは [セットアップ方針](../setup.md#package-management-philosophy) を参照してください。
- Raspberry Pi では、mise のバックエンドとの相性から `luacheck` と `luarocks` を管理対象から外しています。`goimports` も `go install` でのビルドが不安定だったため除外しています。
