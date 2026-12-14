# AI 開発協働ガイド

この `AGENTS.md` は `~/.config` リポジトリ固有のプロジェクトルールと上書き事項の正本です。作業前にこの文書を確認し、共通の作業原則・DoD・Failure Policy・基本ワークフローは runtime ごとの共通ガイドを参照してください。

## ドキュメントの役割分担

- 共通ガイド: Codex は `~/.codex/AGENTS.md`、Claude は `~/.claude/rules/ai-collaboration.md` を読み込みます。両者は同じ内容です。編集元と配布先は [APM Workspace Reference](docs/tools/apm-workspace.md#置き場所) を参照してください。
- 詳細手順の正本、Claude 向けの圧縮ルールと入口の役割は [Documentation Governance](docs/documentation.md#役割分担) を参照してください。

## 優先順位

1. ユーザーの明示的な指示
2. この `AGENTS.md`
3. `docs/` の各正本
4. `.claude/rules/` の圧縮ルール
5. `CLAUDE.md`
6. 共通ガイド（`~/.codex/AGENTS.md` / `~/.claude/rules/ai-collaboration.md`）

## この Repo の追加ルール

- `docs/` 配下の手順・運用・設計は、この repo では正本として扱う
- パッケージ管理の責務分離（どの層でツールを管理するか）は `docs/setup.md` の Package Management Philosophy を正本とし、他の文書へ再掲しない
- apm-workspace の共通ガイドは全 repo 共通の配布元であり、この repo 固有の運用判断には使わない
- 非軽微な変更の独立レビューは、Claude セッションからは組み込み `/code-review`、または `orchestrator-worker` スキルの verdict review 経路（`codex exec -s read-only`）で Codex reviewer を起動する。Codex セッション内では手動差分確認または別プロセスの `codex exec` で代替可
- 共通ルールをこのファイルへ再掲しない。必要な場合は共通ガイドを参照する
- 番号付き選択肢は、スクロールなしで意味が分かる短さに保つ

## Codex のプロファイルと abbr

- 共通設定は `~/.codex/config.toml`、用途別の差分は `~/.codex/<name>.config.toml` に置く。プロファイルは共通設定に重ね、同じキーだけを上書きする
- プロファイルは、通常（`~/.codex/config.toml`）、難しい設計・調査（`design`）、Luna を使う作業（`luna`）に分ける。現行のモデル名と推論強度は各 TOML で確認し、この文書には書かない
- 用途別のモデル・推論強度・権限はプロファイルで管理する。プロファイルを使う abbr は `zsh-abbr/user-abbreviations` で `codex --profile <name>` を指定する
- Plan の推論強度とモデルの選択は別に扱う。Plan に入るだけでモデルも切り替わると想定せず、必要ならモデル選択機能で切り替える
- 変更後は abbr の構文・展開、プロファイルの読み込み、共通設定と重ねた値を確認する
- この運用ルールは本ファイルで管理し、APM が生成する `~/.codex/AGENTS.md` は直接編集しない

## ルールと強制

| ルール                                                                                                                                     | 強制                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| AGENTS.md・CLAUDE.md・`docs/`・`.claude/`・`.agents/` のインラインコードのパスは、下記の表記規約に従い、追跡されている項目を指す           | `scripts/docs-path-references.test.ts`（`mise run test:ts`、`ci` に含まれる）                                                        |
| repo-local skill の実体は `.agents/skills/<name>/` の 1 か所に置き、`.claude/skills/<name>` は相対 symlink にする                          | `scripts/repo-local-skills.test.ts`                                                                                                  |
| `docs/` 配下の Markdown は必須 frontmatter 項目、日付形式、タグ接頭辞の規約に従う                                                          | `scripts/docs-metadata.test.ts`（`mise run test:ts`、`ci` に含まれる）                                                               |
| Ghostty のキーバインドは重複させず、Rex と Herdr のプレフィックスをそろえる。Ghostty はそのプレフィックスと Herdr のリサイズキーを使わない | `scripts/terminal-key-checks.test.ts`（`mise run test:ts`、`ci` に含まれる）                                                         |
| 追跡ファイル上の mise、Brewfile、npm グローバル、standalone の二重宣言を検査する。OS 別に導入する `gh` は例外                              | `scripts/tool-install-layers-tracked.test.ts`、`scripts/tool-install-layers-fixtures.test.ts`（`mise run test:ts`、`ci` に含まれる） |

- リポジトリ内のパスはルート基準で書ける。`Brewfile` や `.gitignore` などのルートファイルは名前だけでも検査する。その他の Markdown ファイル名だけの参照と `./`・`../` で始まる参照は、その参照を書いた文書のディレクトリを基準とする。
- ツールの文書・ルール・スキル（ファイル名またはスキル名がルート直下のディレクトリ名と一致するもの）では、ツール直下にあるディレクトリ名で始まる参照はツールを基準とする。ルートにも同名のディレクトリがある場合、ルート側は `~/.config/` から書く。下位ディレクトリの略記も同じツール内で解決する。
- 別リポジトリは `<repo 名>/…` と明記する。端末ローカルのパス、旧パス、仮定上のパスは `scripts/docs-path-references.ts` に文書・参照・理由を記録して検査から除外する。
