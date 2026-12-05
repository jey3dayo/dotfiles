---
paths:
  - ".gitignore"
  - "lefthook.yml"
  - ".gitleaks.toml"
  - "docs/security.md"
source: docs/security.md
---

# Security Rules

Purpose: dotfiles プロジェクトのセキュリティポリシー。
Detailed Reference: [docs/security.md](../../docs/security.md)

## 要約

- レベル 1（SSH / GPG 鍵、API トークン、パスワード）は絶対にコミットしない。レベル 2・3（`*.local`, `*.secret`, ビルド成果物、一時ファイル）は `.gitignore` に追加する。
- 環境変数ファイルは、dotenvx で暗号化した `.env` と `.env.secrets` を意図的に追跡する。ローカルの平文ファイル（`.env.local` など）と鍵ファイル（`.env.keys`）は Git 管理外にする。`.env*` を一括で除外しない。詳細は [docs/security.md](../../docs/security.md) を参照する。
- gitleaks は lefthook で毎回自動実行：`pre-commit` はステージ済みファイル、`pre-push` は `mise run ci:gitleaks`（履歴全体）。手動スキャンは `gitleaks git --config=.gitleaks.toml -v`。月次確認でも `mise run ci:gitleaks` を実行する。
- インシデント発生時の手順は [docs/security.md §インシデント対応手順](../../docs/security.md#インシデント対応手順) を参照。
