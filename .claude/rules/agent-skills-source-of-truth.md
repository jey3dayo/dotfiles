---
paths:
  - "docs/tools/apm-workspace.md"
---

# Agent Skills Source of Truth

Purpose: スキル配布と編集元の混線を防ぎ、どこを編集するかを明確にする。

## 編集場所

- managed asset の正本は apm-workspace checkout（`~/src/github.com/jey3dayo/apm-workspace`）にある。personal skill は `catalog/.apm/skills/**`、agent は `catalog/.apm/agents/**`、共通ガイドは `catalog/.apm/instructions/ai-collaboration.instructions.md`、commands / rules は `catalog/{commands,rules}/**` を編集する。
- この `.config` repo から apm-workspace の catalog や global 配布（`~/.apm` の consumer state を含む）を操作しない。必要なら説明文書だけ更新する。repo-local skill の再配布は下記の例外。
- `~/.claude/skills/**` は配布物。検証対象にはしてよいが、修正対象にはしない。

## repo-local skill の扱い

この repo の `nvim` / `wezterm` / `zsh` は managed catalog に属さない repo-local skill。

- 正本は `.agents/skills/<name>/`。`.claude/skills/<name>` はそこへの相対 symlink で、実体を置かない。編集は `.agents/skills/**` に行い、再配布の手順は無い。
- この repo では APM の依存・pin・lock を使わない（`apm.yml` と `apm.lock.yaml` は置かない）。
- symlink が実ファイルとして展開される環境（Windows の `core.symlinks=false` など）では、`.claude/skills` が空に見える。

## 判断基準

- 同名 skill が複数箇所にある場合は ownership を確認してから編集する。まず `.agents/skills/<name>/` に実体があるかを見る。あれば repo-local、なければ managed catalog。
- routing 監査や patch 提案が `~/.claude/skills/**` などの配布先を指していても、そのまま適用せず編集元の path に引き直す。
- local fix が必要でも、まず apm-workspace checkout の `catalog/**` を正本として扱えるかを確認する。

## 重複時の扱い

- 同名 asset が複数箇所に見えても、配布先を直接編集しない。
- 原則は managed catalog を残し、配布差分は rollout 側で解消する。

## 配布物の見方

- 配布内容の正本は apm-workspace checkout の `catalog/**` と `apm.yml` / `apm.lock.yaml` で決める。`~/.apm` は install 結果の consumer state で、編集元ではない。
- 配布後の `~/.claude/skills/**` に見える差分は、配布結果の確認材料であって編集元ではない。

## スキルが配布されない・古いとき

`~/.claude/skills/` が空または古い場合は、apm-workspace checkout で `mise -C ~/src/github.com/jey3dayo/apm-workspace run native:sync` と `mise -C ~/src/github.com/jey3dayo/apm-workspace run doctor` の実行をユーザーに案内する（この repo のセッションからは操作しない）。手順の正本は `apm-workspace/docs/native-distribution.md` で、配布先は直接編集しない。
