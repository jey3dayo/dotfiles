#!/usr/bin/env bun

import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { makeExecutable } from "../scripts/test-helpers.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptPath = path.join(__dirname, "rex-peek");
const isWindows = process.platform === "win32";

(isWindows ? describe.skip : describe)("bin/rex-peek", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "rex-peek-"));
  const rex = path.join(
    home,
    "Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex",
  );
  fs.mkdirSync(path.dirname(rex), { recursive: true });
  makeExecutable(
    rex,
    `#!/bin/sh
if [ "$1" = capture ]; then
  printf '%s\\n' 1 2 3 4 5 6 7 8 9 10
else
  printf '%s\\n' "$@"
fi
`,
  );
  afterAll(() => {
    fs.rmSync(home, { recursive: true, force: true });
  });

  const run = (...args: string[]) =>
    spawnSync("bash", [scriptPath, ...args], { encoding: "utf8", env: { HOME: home, PATH: process.env.PATH } });

  it("lists only the requested session's blocks without autostart or color", () => {
    const result = run("blocks", "session:abc", "--json");
    expect(result.status).toBe(0);
    const args = result.stdout.trim().split("\n");
    expect(args.splice(0, 2)).toEqual(["block", "ls"]);
    expect(args.splice(args.indexOf("-s"), 2)).toEqual(["-s", "session:abc"]);
    expect(args.sort()).toEqual(["--autostart=false", "--color=never", "--json"]);
  });

  it("interprets zero-padded capture limits as decimal", () => {
    const eight = run("capture", "block:abc", "08");
    expect(eight.status).toBe(0);
    expect(eight.stdout).toBe("3\n4\n5\n6\n7\n8\n9\n10\n");
    const two = run("capture", "block:abc", "02");
    expect(two.status).toBe(0);
    expect(two.stdout).toBe("9\n10\n");
  });

  it("reports a missing Rex CLI", () => {
    const result = spawnSync("bash", [scriptPath, "ls"], {
      encoding: "utf8",
      env: { HOME: path.join(home, "missing"), PATH: process.env.PATH },
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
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
