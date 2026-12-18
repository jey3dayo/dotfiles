---
type: guide
title: SSH Configuration
description: SSH 設定の Include 構造、プラットフォーム別設定、ホスト追加と診断手順
resource: docs/tools/ssh.md
tags:
  - category/configuration
  - tool/ssh
  - layer/tool
  - environment/cross-platform
  - audience/developer
timestamp: 2026-12-18
audience: developer
owner: dotfiles
---

# SSH Configuration

SSH の設定は、[`ssh/config`](../../ssh/config) の `Include` から複数のファイルに分けて読み込みます。

Claude 向けの短いルールは [`.claude/rules/tools/ssh.md`](../../.claude/rules/tools/ssh.md) にあります。

## 設定構造

読み込むファイルと順序、プラットフォーム別設定の条件は、エントリポイントの [`ssh/config`](../../ssh/config) の `Include` と `Match exec` が正本です。ここには再掲しません。

OpenSSH は各パラメータで最初に取得した値を使います。後から読み込むファイルは、先に決まった `Port` などの単一値を上書きできません。未設定のパラメータの設定や、`IdentityFile` など複数値を取る項目の追加だけができます。

| 設定                                                                                                         | 内容                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| [`config.d/common/00-global.sshconfig`](../../ssh/config.d/common/00-global.sshconfig)                       | 全ホスト共通の接続・認証設定                                |
| [`config.d/common/01-1password.sshconfig`](../../ssh/config.d/common/01-1password.sshconfig)                 | 1Password SSH Agent の設定                                  |
| [`config.d/common/10-dev-services.sshconfig`](../../ssh/config.d/common/10-dev-services.sshconfig)           | 開発サービスの設定                                          |
| [`config.d/common/20-home-network.sshconfig`](../../ssh/config.d/common/20-home-network.sshconfig)           | LAN・ローカル（`pi`、`pi-local`、`synology`、`mac`）        |
| [`config.d/common/21-tailscale.sshconfig`](../../ssh/config.d/common/21-tailscale.sshconfig)                 | Tailnet（`pi-tailscale`、`synology-tailscale`）             |
| [`config.d/common/22-cloudflare-access.sshconfig`](../../ssh/config.d/common/22-cloudflare-access.sshconfig) | Cloudflare Access（`pi-cloudflare`、`synology-cloudflare`） |
| [`config.d/macos/settings.sshconfig`](../../ssh/config.d/macos/settings.sshconfig)                           | macOS 向けの設定                                            |
| [`config.d/linux/settings.sshconfig`](../../ssh/config.d/linux/settings.sshconfig)                           | Linux 向けの設定                                            |

ローカル設定は `~/.ssh/ssh_config.d/*` に置きます。このディレクトリは Git 管理外です。

## Cloudflare Access 経由で Raspberry Pi または Synology に接続

Mac では mise で導入した `cloudflared` が `PATH` にある状態で `ssh pi-cloudflare` または `ssh synology-cloudflare` を実行します。`ProxyCommand cloudflared access ssh --hostname %h` が Cloudflare Access 経由で接続します。

初回はブラウザが開きます。SSH コマンドを実行したまま、Zero Trust 組織 `jey3dayo` で SSO を完了します。認証が完了すると `cloudflared` が Access トークンをキャッシュし、有効期限内の接続に再利用します。Pi と Synology の `sshd` では引き続き既存の SSH 鍵で認証します。

接続経路の選び方とサーバー側の設計は [Raspberry Pi と Synology への接続経路](https://github.com/jey3dayo/homelab-k3s/blob/main/docs/architecture/home-access.md) を参照してください。

## プラットフォーム固有設定

- macOS では SSH のキーチェーン連携と Agent 登録を全ホストに適用します。OrbStack と Colima の Include は既定でコメントアウトされています。
- Linux 用設定ファイルは現在プレースホルダーのみで、WSL2 向けの条件分岐が例としてコメントアウトされています。

## 1Password SSH Agent

設定は [`config.d/common/01-1password.sshconfig`](../../ssh/config.d/common/01-1password.sshconfig) にあります。現在は無効です。利用する場合は、次の手順で有効にして確認します。

1. 1Password の設定で SSH Agent を有効にします。
2. 同ファイルで `IdentityAgent none` の `Host *` ブロックをコメントアウトし、1Password 用の `Host *` ブロックのコメントを解除します。
3. `ssh -G github.com | grep '^identityagent '` で、使用するソケットが `~/.1password/agent.sock` になっていることを確認します。`github.com` は確認したい接続先に置き換えてください。

## ホスト追加手順

1. [`host-template.sshconfig`](../../ssh/templates/host-template.sshconfig) をコピーします。
2. 用途に応じた配置先ファイル（共通設定または `~/.ssh/ssh_config.d/`）を選びます。
3. `HostName`、`User`、`Port` を設定します。
4. `ssh -T hostname` で接続を確認します。

## 診断

設定の確認には `ssh -G` を使います。macOS と Linux / WSL2 で適用される内容を確認できます。

```bash
ssh -G github.com | grep -i keychain
```

接続時の挙動を詳しく追う場合は、詳細ログを出力して確認します。タイムアウト時はまず [`00-global.sshconfig`](../../ssh/config.d/common/00-global.sshconfig) の接続設定を確認します。

```bash
ssh -vvv hostname
```

## ControlPath

共通設定の ControlPath が使う `~/.ssh/sockets/` を事前に作成し、所有者だけがアクセスできる権限にします。

```bash
mkdir -p ~/.ssh/sockets
chmod 700 ~/.ssh/sockets
```
