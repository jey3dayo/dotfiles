#!/usr/bin/env bun

import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoFile } from "./repo-file.ts";
import { makeExecutable } from "./test-helpers.ts";

const scriptPath = repoFile("scripts", "claude-plugins.py");
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

type Fixture = {
  list: string;
  markets: object[];
  plugins: object[];
  enabledPlugins: Record<string, boolean>;
};

const run = (f: Fixture, ...args: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "claude-plugins-test-"));
  dirs.push(dir);
  writeFileSync(join(dir, "plugins.toml"), f.list);
  writeFileSync(join(dir, "markets.json"), JSON.stringify(f.markets).replaceAll("__DIR__", dir));
  writeFileSync(join(dir, "plugins.json"), JSON.stringify(f.plugins));
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ enabledPlugins: f.enabledPlugins }));
  makeExecutable(
    join(dir, "claude"),
    `#!/bin/sh
case " $* " in
  *" list "*)
    case " $* " in
      *" marketplace "*) cat markets.json ;;
      *) cat plugins.json ;;
    esac ;;
  *)
    touch changed
    case " $* " in *" install "*) ;; *) exit 1 ;; esac
    while [ "$#" -gt 0 ]; do
      case "$1" in
        --scope) shift; scope=$1 ;;
        --scope=*) scope=\${1#*=} ;;
        *@*) plugin=$1 ;;
      esac
      shift
    done
    printf '[{"id":"%s","scope":"%s","enabled":true}]' "$plugin" "$scope" > plugins.json
    printf '{"enabledPlugins":{"%s":true}}' "$plugin" > settings.json ;;
esac
`,
  );
  const result = spawnSync("python3", [scriptPath, ...args], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: dir,
      PATH: `${dir}:${process.env.PATH}`,
      CLAUDE_PLUGINS_PUBLIC: join(dir, "plugins.toml"),
      CLAUDE_PLUGINS_LOCAL: join(dir, "plugins.toml"),
      CLAUDE_CONFIG_DIR: dir,
    },
  });
  return { ...result, dir };
};

const list = `[marketplaces.m]\nsource = "Org/Repo#stable"\n\n[plugins]\nuser = ["p@m"]\n`;
const market = { name: "m", source: "github", repo: "org/repo", ref: "stable" };

describe("claude-plugins.py", () => {
  it("--apply installs a missing plugin from the declared marketplace", () => {
    const { status, dir } = run({ list, markets: [market], plugins: [], enabledPlugins: {} }, "--apply");
    expect(status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, "plugins.json"), "utf8"))).toContainEqual(
      expect.objectContaining({ id: "p@m", scope: "user" }),
    );
  }, 30_000);

  it("--apply stops before any mutation when the marketplace ref differs", () => {
    const enabledPlugins = { "disabled@m": false };
    const { status, dir } = run(
      {
        list: `[marketplaces.m]
source = "Org/Repo#stable"
[marketplaces.pending]
source = "Org/Pending"
[plugins]
user = ["p@m", "disabled@m"]
`,
        markets: [{ ...market, ref: "main" }],
        plugins: [{ id: "disabled@m", scope: "user", enabled: false }],
        enabledPlugins,
      },
      "--apply",
    );
    expect(status).toBe(1);
    expect(existsSync(join(dir, "changed"))).toBe(false);
    expect(JSON.parse(readFileSync(join(dir, "settings.json"), "utf8"))).toEqual({ enabledPlugins });
  }, 30_000);

  it("ref 付き marketplace を repo#ref で比較して一致とみなす", () => {
    const r = run({
      list,
      markets: [market],
      plugins: [{ id: "p@m", scope: "user", enabled: true }],
      enabledPlugins: { "p@m": true },
    });
    expect(r.stdout).toContain("差分なし");
    expect(r.status).toBe(0);
  }, 30_000);

  it("ローカルパスの source はリストのディレクトリ基準で解決して比較する", () => {
    const r = run({
      list: `[marketplaces.m]\nsource = "./mk"\n\n[plugins]\nuser = ["p@m"]\n`,
      markets: [{ name: "m", source: "directory", path: "__DIR__/mk" }],
      plugins: [{ id: "p@m", scope: "user", enabled: true }],
      enabledPlugins: { "p@m": true },
    });
    expect(r.stdout).toContain("差分なし");
    expect(r.status).toBe(0);
  }, 30_000);

  it("ref が違えば MISMATCH でエラー", () => {
    const r = run({
      list,
      markets: [{ ...market, ref: "main" }],
      plugins: [{ id: "p@m", scope: "user", enabled: true }],
      enabledPlugins: { "p@m": true },
    });
    expect(r.stdout).toContain("MISMATCH");
    expect(r.status).toBe(1);
  }, 30_000);

  it("user 設定で無効なら merged が有効でも不足扱い、上書きは報告", () => {
    const r = run({
      list,
      markets: [market],
      plugins: [{ id: "p@m", scope: "user", enabled: true }],
      enabledPlugins: { "p@m": false },
    });
    expect(r.stdout).toContain("disabled p@m");
    expect(r.stdout).toContain("override p@m");
    expect(r.status).toBe(2);
  }, 30_000);

  it("user 設定で有効なら project 側で無効でも差分なし（上書きは報告のみ）", () => {
    const r = run({
      list,
      markets: [market],
      plugins: [{ id: "p@m", scope: "user", enabled: false }],
      enabledPlugins: { "p@m": true },
    });
    expect(r.stdout).toContain("override p@m");
    expect(r.stdout).toContain("差分なし");
    expect(r.status).toBe(0);
  }, 30_000);
  it("skills-dir のスキルは extra に出さず件数だけ info で出す", () => {
    const r = run({
      list,
      markets: [market],
      plugins: [
        { id: "p@m", scope: "user", enabled: true },
        { id: "s@skills-dir", scope: "user", enabled: true },
        { id: "x@m", scope: "user", enabled: true },
      ],
      enabledPlugins: { "p@m": true },
    });
    expect(r.stdout).not.toContain("extra   s@skills-dir");
    expect(r.stdout).toContain("extra   x@m");
    expect(r.stdout).toContain("skills-dir のスキル 1 件は対象外");
    expect(r.status).toBe(0);
  }, 30_000);
});
