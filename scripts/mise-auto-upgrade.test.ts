#!/usr/bin/env bun

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptPath = path.join(__dirname, "launchd", "mise-auto-upgrade.sh");
const isWindows = process.platform === "win32";

const FAKE_MISE = `#!/bin/sh
echo "$*" >>"$FAKE_DIR/mise-calls.txt"
case "$1" in
  outdated)
    [ -f "$FAKE_DIR/outdated-fail" ] && exit 3
    cat "$FAKE_DIR/outdated.json" ;;
  upgrade)
    grep -qx "$2" "$FAKE_DIR/fail-tools.txt" 2>/dev/null && exit 1
    exit 0 ;;
esac
`;

const FAKE_NOTIFY = `#!/bin/sh
[ -f "$FAKE_DIR/notify-fail" ] && exit 1
# -e 3 本の後ろに message, title が来る
shift 6
printf '%s|%s\\n' "$2" "$1" >>"$FAKE_DIR/notify.txt"
`;

let dir: string;

const write = (name: string, body: string, mode = 0o644) => {
  fs.writeFileSync(path.join(dir, name), body, { mode });
};
const read = (name: string) => {
  const p = path.join(dir, name);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
};
const outdated = (entries: Record<string, [string | null, string]>) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(entries).map(([name, [current, latest]]) => [
        name,
        { name, current, latest, requested: "latest" },
      ]),
    ),
  );

const run = (...args: string[]) =>
  spawnSync("sh", [scriptPath, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: dir,
      FAKE_DIR: dir,
      MISE_AUTO_UPGRADE_MISE: path.join(dir, "mise"),
      MISE_AUTO_UPGRADE_NOTIFY: path.join(dir, "notify"),
      MISE_AUTO_UPGRADE_LOG: path.join(dir, "upgrade.log"),
      MISE_AUTO_UPGRADE_STATE_DIR: path.join(dir, "state"),
    },
  });

(isWindows ? describe.skip : describe)("scripts/launchd/mise-auto-upgrade.sh", () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "mise-auto-upgrade-"));
    write("mise", FAKE_MISE, 0o755);
    write("notify", FAKE_NOTIFY, 0o755);
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it.each([
    ["1.2.3", "1.3.0", "safe"],
    ["0.3.4", "0.3.5", "safe"],
    ["v2.1", "v2.2", "safe"],
    ["12.27.0", "12.28.0", "safe"],
    ["1.2.3", "2.0.0", "breaking"],
    ["0.15.0", "1.0.0", "breaking"],
    ["0.3.4", "0.4.0", "breaking"],
    ["nightly", "x", "unknown"],
  ])("classifies %s -> %s as %s", (cur, next, kind) => {
    expect(run("--classify", cur, next).stdout.trim()).toBe(kind);
  });

  it("upgrades only patch/minor and notifies held breaking candidates once", () => {
    write(
      "outdated.json",
      outdated({
        pnpm: ["12.27.0", "12.28.0"],
        deno: ["2.9.8", "2.9.9"],
        "cloudflare-cf": ["0.15.0", "1.0.0"],
        witr: ["0.3.4", "0.4.0"],
        missing: [null, "1.0.0"],
        rust: ["stable", "stable"],
      }),
    );

    const first = run();
    expect(first.status).toBe(0);
    const calls = read("mise-calls.txt");
    expect(calls).toContain("upgrade pnpm");
    expect(calls).toContain("upgrade deno");
    expect(calls).not.toContain("upgrade cloudflare-cf");
    expect(calls).not.toContain("upgrade witr");
    expect(calls).not.toContain("upgrade missing");
    expect(calls).not.toContain("upgrade rust");
    const notes = read("notify.txt").trim().split("\n");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("破壊的変更");
    expect(notes[0]).toContain("cloudflare-cf 0.15.0→1.0.0");
    expect(notes[0]).toContain("witr 0.3.4→0.4.0");
    expect(notes[0]).not.toContain("rust");

    expect(run().status).toBe(0);
    expect(read("notify.txt").trim().split("\n")).toHaveLength(1);
  });

  it("retries the held-candidate notification when it failed to show", () => {
    write("outdated.json", outdated({ "cloudflare-cf": ["0.15.0", "1.0.0"] }));
    write("notify-fail", "");
    expect(run().status).toBe(0);
    expect(read("notify.txt")).toBe("");
    fs.rmSync(path.join(dir, "notify-fail"));
    expect(run().status).toBe(0);
    expect(read("notify.txt")).toContain("cloudflare-cf 0.15.0→1.0.0");
  });

  it("stays silent when everything upgrades cleanly", () => {
    write("outdated.json", outdated({ pnpm: ["12.27.0", "12.28.0"] }));
    expect(run().status).toBe(0);
    expect(read("notify.txt")).toBe("");
    expect(read("upgrade.log")).toContain("upgrade pnpm 12.27.0 -> 12.28.0");
  });

  it("notifies and exits non-zero when an upgrade fails", () => {
    write("outdated.json", outdated({ pnpm: ["12.27.0", "12.28.0"], deno: ["2.9.8", "2.9.9"] }));
    write("fail-tools.txt", "deno\n");
    const result = run();
    expect(result.status).toBe(1);
    expect(read("mise-calls.txt")).toContain("upgrade pnpm");
    expect(read("notify.txt")).toContain("失敗: deno");
  });

  it("notifies and exits non-zero when mise outdated fails", () => {
    write("outdated-fail", "");
    const result = run();
    expect(result.status).toBe(1);
    expect(read("notify.txt")).toContain("mise outdated");
    expect(read("mise-calls.txt")).not.toContain("upgrade");
  });
});
