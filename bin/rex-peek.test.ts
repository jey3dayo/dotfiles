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
  makeExecutable(rex, '#!/bin/sh\nprintf "%s\\n" "$@"\n');
  afterAll(() => {
    fs.rmSync(home, { recursive: true, force: true });
  });

  const run = (...args: string[]) =>
    spawnSync("bash", [scriptPath, ...args], { encoding: "utf8", env: { HOME: home, PATH: process.env.PATH } });

  it("lists only the requested session's blocks without autostart or color", () => {
    const result = run("blocks", "session:abc", "--json");
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split("\n")).toEqual([
      "block",
      "ls",
      "-s",
      "session:abc",
      "--json",
      "--autostart=false",
      "--color=never",
    ]);
  });

  it("interprets zero-padded capture limits as decimal", () => {
    const result = run("capture", "block:abc", "08");
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("capture\n-b\nblock:abc\n--trim\n--unwrap\n--autostart=false\n--color=never\n");
    expect(run("capture", "block:abc", "02").stdout).toBe("--autostart=false\n--color=never\n");
  });

  it("reports a missing Rex CLI", () => {
    const result = spawnSync("bash", [scriptPath, "ls"], {
      encoding: "utf8",
      env: { HOME: path.join(home, "missing"), PATH: process.env.PATH },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("rex CLI not found");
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
