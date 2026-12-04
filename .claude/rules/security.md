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

- レベル 1（SSH / GPG 鍵、API トークン、パスワード）は絶対にコミットしない。レベル 2・3（`.env*`, `*.local`, `*.secret`, ビルド成果物、一時ファイル）は `.gitignore` に追加する。
- gitleaks は lefthook で毎回自動実行：`pre-commit` はステージ済みファイル、`pre-push` は `mise run ci:gitleaks`（履歴全体）。手動スキャンは `gitleaks git --config=.gitleaks.toml -v`。月次確認でも `mise run ci:gitleaks` を実行する。
- インシデント発生時の手順は [docs/security.md §インシデント対応手順](../../docs/security.md#インシデント対応手順) を参照。
