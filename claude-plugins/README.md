# claude-plugins

Claude Code のマーケットプレイスとユーザースコープのプラグインを宣言的に管理します。

| ファイル                     | 役割                         | Git 管理  |
| ---------------------------- | ---------------------------- | --------- |
| `plugins.toml`               | 公開してよいエントリ         | 管理対象  |
| `plugins.local.toml`         | 非公開のエントリ（同じ形式） | gitignore |
| `plugins.local.toml.example` | 非公開リストの書式例         | 管理対象  |

```bash
mise run claude:plugins             # check（読み取りのみ）
mise run claude:plugins -- --apply  # 不足分の追加と無効なプラグインの有効化
```

## 動作仕様

- 同名のマーケットプレイスの `source` が宣言と異なる場合、check と `--apply` は不足や無効化の有無にかかわらず exit 1 を返します。`source` は手動で修正してください。
- `source` の不一致がない場合、check は宣言したマーケットプレイスやユーザースコープのプラグインの不足、または宣言したユーザースコープのプラグインの無効化を検出すると exit 2 を返します。
- `--apply` は不足分を `marketplace add` と `plugin install --scope user` で追加し、無効な対象を `plugin enable --scope user` で有効にします。
- 既存のプラグインの削除は行いません。リスト外のユーザースコープのプラグインと、ユーザースコープと重複するローカルスコープやプロジェクトスコープの登録は報告のみ行います。
- 何度実行しても同じ結果になる冪等な動作です（揃っていれば `--apply` は no-op になります）。
- マーケットプレイス `skills-dir` の項目は、Claude が APM 管理のスキルディレクトリをプラグインとして表示しているだけでインストールできないため対象外です。リストには書かず、件数のみ info として表示します。
- 環境変数 `CLAUDE_PLUGINS_LOCAL` で非公開リストのパスを上書きできます。
- マーケットプレイスの `source` には `owner/repo`、`owner/repo#ref`、URL、ローカルパスを指定できます。ローカルパス（`./`・`../`・`~/`・`/` で始まるもの）は絶対パスへ解決して比較します。相対パスは、リストファイルの実体（シンボリックリンクの場合はリンク先）があるディレクトリを基準にします。

## 非公開リストの同期

非公開スキルと同様に、正本は private リポジトリに置き、各 Mac ではそのファイルへのシンボリックリンクを `plugins.local.toml` として配置します。

```bash
ln -s <private-repo>/claude/plugins.toml ~/.config/claude-plugins/plugins.local.toml
```
