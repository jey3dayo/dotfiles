---
paths:
  - "docs/tools/apm-workspace.md"
---

# Agent Skills Source of Truth

Purpose: スキル配布と編集元の混線を防ぎ、どこを編集するかを明確にする。

## 編集場所

- managed asset は [APM Workspace Reference の置き場所](../../docs/tools/apm-workspace.md#置き場所) にある authoring checkout の正本を編集する。
- この `.config` repo から apm-workspace の catalog や global 配布（`~/.apm` を含む）を操作しない。必要なら説明文書だけ更新する。repo-local skill は次節に従う。
- `~/.claude/skills/**` などの配布先は配布結果の検証に使い、直接編集しない。

## repo-local skill の扱い

この repo の `nvim` / `zsh` は managed catalog に属さない repo-local skill。

- 正本は `.agents/skills/<name>/`。`.claude/skills/<name>` はそこへの相対 symlink で、実体を置かない。編集は `.agents/skills/**` に行い、再配布の手順は無い。
- この repo では APM の依存・pin・lock を使わない（`apm.yml` と `apm.lock.yaml` は置かない）。
- symlink が実ファイルとして展開される環境（Windows の `core.symlinks=false` など）では、`.claude/skills` が空に見える。

## 判断基準

- 同名 skill が複数箇所にある場合は ownership を確認してから編集する。まず `.agents/skills/<name>/` に実体があるかを見る。あれば repo-local、なければ managed catalog。
- routing 監査や patch 提案が配布先を指している場合は、編集元のパスに引き直してから適用する。
- local fix が必要でも、まず apm-workspace checkout の `catalog/**` を正本として扱えるかを確認する。
- 同名 asset が重複した場合は原則として managed catalog を残し、配布差分は rollout 側で解消する。

## スキルが配布されない・古いとき

`~/.claude/skills/` が空または古い場合は、ユーザーに [APM Workspace Reference の配布・診断コマンド](../../docs/tools/apm-workspace.md#よく使うコマンド) を案内する（この repo のセッションからは操作しない）。配布先は直接編集しない。手順の正本は `apm-workspace/docs/native-distribution.md`。
