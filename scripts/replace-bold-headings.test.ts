#!/usr/bin/env bun

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { repoFile } from "./repo-file.ts";

const scriptPath = repoFile("scripts", "replace-bold-headings.ts");

const runScript = (target: string) => execFileSync("node", [scriptPath, target], { encoding: "utf8", stdio: "pipe" });

describe("replace-bold-headings: conversion rules", () => {
  let tmpRoot: string;
  let tmpFile: string;

  const check = (input: string, expected: string) => {
    fs.writeFileSync(tmpFile, `${input}\n`, "utf8");
    runScript(tmpFile);
    expect(fs.readFileSync(tmpFile, "utf8")).toBe(`${expected}\n`);
  };

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rbh-test-"));
    tmpFile = path.join(tmpRoot, "input.md");
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("preserves fenced examples and resumes conversion after the closing fence", () => {
    const example = "````md\n```\n**Example**\n````";
    check(`${example}\n**Overview**`, `${example}\n### Overview`);
  });

  it("rejects a missing path before rewriting earlier targets", () => {
    fs.writeFileSync(tmpFile, "**Overview**\n");
    const result = spawnSync("node", [scriptPath, tmpFile, "missing.md"], { cwd: tmpRoot });
    expect(result.status).toBe(1);
    expect(fs.readFileSync(tmpFile, "utf8")).toBe("**Overview**\n");
  });

  it("converts standalone bold heading", () => check("**Overview**", "### Overview"));

  it("converts bold label with trailing colon into a heading", () =>
    check("**Phase 2関連（10ファイル）**:", "#### Phase 2関連（10ファイル）"));

  it("converts bold label with parentheses and colon", () =>
    check("**セットアップ** (初回のみ):", "#### セットアップ (初回のみ)"));

  it("strips bold from label with content after colon", () =>
    check(
      "**削除結果**: 16ファイル完全削除（廃止警告→削除への移行完了）",
      "削除結果: 16ファイル完全削除（廃止警告→削除への移行完了）",
    ));

  it("preserves bold when directional arrow suffix follows", () =>
    check(
      "**Phase 3関連（6ファイル）** ← 既にPhase 4で廃止警告追加済み:",
      "**Phase 3関連（6ファイル）** ← 既にPhase 4で廃止警告追加済み:",
    ));

  it("strips bold from ordered list label with content", () =>
    check("1. **Read Guidelines**: 必ず最初に読む", "1. Read Guidelines: 必ず最初に読む"));

  it("strips bold from unordered list label (colon only)", () => check("- **Text**:", "- Text:"));

  it("strips bold from unordered list label (no colon)", () =>
    check("- **関連ファイル（4ファイル）**", "- 関連ファイル（4ファイル）"));

  it("strips bold when colon is inside bold markers", () =>
    check("**責務:** Valibotスキーマ定義", "責務: Valibotスキーマ定義"));

  it("strips bold when colon inside bold, backtick content", () =>
    check("**返り値の型:** `v.BaseSchema` + 推論型", "返り値の型: `v.BaseSchema` + 推論型"));

  it("preserves all bold in ordered list navigation path", () =>
    check(
      "2. **Workers & Pages** → **keep-on** → **Metrics** タブ",
      "2. **Workers & Pages** → **keep-on** → **Metrics** タブ",
    ));

  it("strips bold from table cell label", () => check("| **スキル名** | 説明 |", "| スキル名 | 説明 |"));

  it("strips bold from multiple table cells", () => check("| **A** | **B** | **C** |", "| A | B | C |"));

  it("preserves table separator row", () => check("| --- | --- |", "| --- | --- |"));

  it("strips bold from row with dashes in first cell", () => check("| --- | **value** |", "| --- | value |"));
});

describe("replace-bold-headings: dry-run gate", () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rbh-dry-"));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const runDryRun = (target: string) =>
    spawnSync("node", [scriptPath, target, "--dry-run"], { encoding: "utf8", stdio: "pipe" });

  it("fails when patterns remain and leaves the file untouched", () => {
    const file = path.join(tmpRoot, "dirty.md");
    fs.writeFileSync(file, "**Overview**\n", "utf8");

    const result = runDryRun(tmpRoot);

    expect(result.status).toBe(1);
    expect(fs.readFileSync(file, "utf8")).toBe("**Overview**\n");
  });

  it("passes when no patterns remain", () => {
    fs.writeFileSync(path.join(tmpRoot, "clean.md"), "### Overview\n", "utf8");

    expect(runDryRun(tmpRoot).status).toBe(0);
  });
});

describe("replace-bold-headings: directory exclusion", () => {
  const boldContent = "**Overview**\n";
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rbh-excl-"));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const excludedDirs = [
    "node_modules",
    ".worktrees",
    path.join("catalog", ".apm", "skills"),
    path.join(".claude", "skills"),
    path.join(".claude", "worktrees"),
    path.join(".codex", "skills"),
    ".kiro",
    ".luarocks",
    "fisher",
    "result",
    "result-abc",
    path.join("zsh", ".zinit"),
    path.join("agents", "external"),
    "tmp",
    path.join("opencode", "skills"),
    path.join("opencode", "agents"),
    path.join("opencode", "commands"),
  ];

  it("leaves submodule Markdown untouched while converting adjacent files", () => {
    const submodule = path.join(tmpRoot, "vendor");
    fs.mkdirSync(submodule);
    fs.writeFileSync(path.join(submodule, ".git"), "gitdir: ../.git/modules/vendor\n");
    const nested = path.join(submodule, "guide.md");
    const local = path.join(tmpRoot, "guide.md");
    fs.writeFileSync(nested, boldContent);
    fs.writeFileSync(local, boldContent);
    runScript(tmpRoot);
    expect(fs.readFileSync(nested, "utf8")).toBe(boldContent);
    expect(fs.readFileSync(local, "utf8")).toBe("### Overview\n");
  });

  it.each(excludedDirs)("skips %s/", (dir) => {
    const file = path.join(tmpRoot, dir, "test.md");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, boldContent, "utf8");
    runScript(tmpRoot);
    expect(fs.readFileSync(file, "utf8")).toBe(boldContent);
  });

  it("processes files outside excluded dirs", () => {
    const file = path.join(tmpRoot, "normal.md");
    fs.writeFileSync(file, boldContent, "utf8");
    runScript(tmpRoot);
    expect(fs.readFileSync(file, "utf8")).not.toBe(boldContent);
  });

  it("processes boundary-like dir (my-agents/external)", () => {
    const file = path.join(tmpRoot, "my-agents", "external", "test.md");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, boldContent, "utf8");
    runScript(tmpRoot);
    expect(fs.readFileSync(file, "utf8")).not.toBe(boldContent);
  });

  it("skips when excluded dir is passed as direct target", () => {
    const dir = path.join(tmpRoot, "node_modules");
    const file = path.join(dir, "test.md");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, boldContent, "utf8");
    runScript(dir);
    expect(fs.readFileSync(file, "utf8")).toBe(boldContent);
  });
});

describe("replace-bold-headings: workspace-aware resolution", () => {
  const boldContent = "**Overview**\n";
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rbh-prov-"));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("only rewrites catalog/skills when the target is an ~/.apm-style workspace root", () => {
    const personalFile = path.join(tmpRoot, "catalog", "skills", "personal-skill", "SKILL.md");
    const legacyCatalogFile = path.join(tmpRoot, "catalog", ".apm", "skills", "external-skill", "SKILL.md");

    fs.mkdirSync(path.dirname(personalFile), { recursive: true });
    fs.mkdirSync(path.dirname(legacyCatalogFile), { recursive: true });
    fs.writeFileSync(personalFile, boldContent, "utf8");
    fs.writeFileSync(legacyCatalogFile, boldContent, "utf8");
    fs.writeFileSync(path.join(tmpRoot, "apm.yml"), "name: tmp\n", "utf8");

    execFileSync("node", [scriptPath, "."], { cwd: tmpRoot, encoding: "utf8", stdio: "pipe" });

    expect(fs.readFileSync(personalFile, "utf8")).toBe("### Overview\n");
    expect(fs.readFileSync(legacyCatalogFile, "utf8")).toBe(boldContent);
  });
});
