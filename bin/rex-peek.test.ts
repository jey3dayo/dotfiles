#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptPath = path.join(__dirname, "rex-peek");
const isWindows = process.platform === "win32";

const run = (...args: string[]) => spawnSync("bash", [scriptPath, ...args], { encoding: "utf8" });

(isWindows ? describe.skip : describe)("bin/rex-peek", () => {
  it("prints usage for --help", () => {
    const result = run("--help");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("rex-peek capture BLOCK [LINES]");
  });

  it.each([
    [[]],
    [["send", "x"]],
    [["send-key", "x", "enter"]],
    [["kill", "x"]],
    [["ls", "-S", "host"]],
    [["ls", "extra"]],
    [["blocks"]],
    [["blocks", "-S"]],
    [["blocks", "abc", "-C", "client"]],
    [["blocks", "a b"]],
    [["blocks", "dusty-harbour"]],
    [["blocks", "block:01a24eee-75af-744d-a264-89cbff68321b"]],
    [["capture"]],
    [["capture", "-S", "foo"]],
    [["capture", "--block=x"]],
    [["capture", "a;b"]],
    [["capture", "$(id)"]],
    [["capture", "shell"]],
    [["capture", "abc", "0"]],
    [["capture", "block:abc", ""]],
    [["capture", "block:abc", "0"]],
    [["capture", "block:abc", "2001"]],
    [["capture", "block:abc", "-5"]],
    [["capture", "block:abc", "10", "extra"]],
    [["capture", "a".repeat(129)]],
  ])("rejects %j without calling rex", (args: string[]) => {
    const result = run(...args);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("usage: rex-peek");
  });
});
