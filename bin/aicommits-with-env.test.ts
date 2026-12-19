#!/usr/bin/env bun

import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptPath = path.join(__dirname, "aicommits-with-env");
const isWindows = process.platform === "win32";

(isWindows ? describe.skip : describe)("bin/aicommits-with-env", () => {
  const stubPath = path.join(os.tmpdir(), `aicommits-stub-${process.pid}-${Date.now()}`);

  writeFileSync(
    stubPath,
    '#!/bin/sh\nls -ld "$HOME" "$HOME/.aicommits"\ncat "$HOME/.aicommits"\nexit "$AICOMMITS_STUB_EXIT_CODE"\n',
    "utf8",
  );
  chmodSync(stubPath, 0o755);

  afterAll(() => {
    rmSync(stubPath, { force: true });
  });

  const runWrapper = (exitCode: number, apiKey?: string) => {
    const testRoot = mkdtempSync(path.join(os.tmpdir(), "aicommits-with-env-test-"));
    const home = path.join(testRoot, "home");
    const configHome = path.join(testRoot, "config");
    const templateConfig = path.join(testRoot, "template.aicommits");
    mkdirSync(home);
    mkdirSync(configHome);
    writeFileSync(templateConfig, "OPENAI_API_KEY=old-dummy\nOPENAI_MODEL=test-model\n", "utf8");

    const env = {
      PATH: process.env.PATH,
      AICOMMITS_BIN: stubPath,
      AICOMMITS_CONFIG_TEMPLATE: templateConfig,
      AICOMMITS_STUB_EXIT_CODE: String(exitCode),
      HOME: home,
      OPENAI_API_KEY: apiKey,
      TMPDIR: testRoot,
      XDG_CONFIG_HOME: configHome,
    };
    const result = spawnSync("bash", [scriptPath], { encoding: "utf8", env });
    const leftovers = readdirSync(testRoot).filter((entry) => entry.startsWith("aicommits."));

    rmSync(testRoot, { recursive: true, force: true });
    return { leftovers, result };
  };

  it("fails before invoking aicommits without an API key", () => {
    const { result } = runWrapper(0);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("OPENAI_API_KEY is required");
    expect(result.stdout).toBe("");
  });

  it("replaces stale template keys while retaining model settings", () => {
    const { result } = runWrapper(0, "dummy");
    expect(result.status).toBe(0);
    expect(result.stdout.match(/^OPENAI_API_KEY=.*$/gm)).toEqual(["OPENAI_API_KEY=dummy"]);
    expect(result.stdout).toContain("OPENAI_MODEL=test-model");
  });

  it("limits temporary HOME and key file access to the owner", () => {
    const { result } = runWrapper(0, "dummy");
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^drwx------/m);
    expect(result.stdout).toMatch(/^-rw-------/m);
  });

  it("removes the temporary HOME after a successful child", () => {
    const { leftovers, result } = runWrapper(0, "dummy");

    expect(result.status).toBe(0);
    expect(leftovers).toEqual([]);
  });

  it("removes the temporary HOME and preserves a failed child status", () => {
    const { leftovers, result } = runWrapper(3, "dummy");

    expect(result.status).toBe(3);
    expect(leftovers).toEqual([]);
  });
});
