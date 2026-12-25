#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

describe.skipIf(process.platform === "win32")("bin/glimmer", () => {
  async function runWithStalePid(command: "down" | "up", sameName = false) {
    const home = mkdtempSync(join(tmpdir(), "glimmer-"));
    const other = Bun.spawn(["sleep", "45"]);
    try {
      const dir = join(home, ".claude-glimmer");
      mkdirSync(dir);
      const pidFile = join(dir, "glimmer-llama-server.pid");
      writeFileSync(pidFile, `${other.pid}\nMon Dec 21 10:00:00 2026\n`);
      const stub = (name: string, body: string) =>
        writeFileSync(join(home, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      stub(
        "ps",
        `
if [ "$2" = lstart= ]; then
  echo "Mon Dec 21 10:00:${sameName ? "01" : "00"} 2026"
elif [ "$4" = "$OTHER_PID" ]; then
  echo ${sameName ? "llama-server" : "sleep"}
else
  echo llama-server
fi`,
      );
      stub("llama-server", 'echo ready > "$HOME/ready"; while [ -d "$HOME" ]; do sleep 1; done');
      stub("curl", `[ -f "$HOME/ready" ] && echo '{"status":"ok"}'`);
      const modelDir = join(
        home,
        ".magnitude/models/hub/models--magnitudedev--Muse-Glimmer-1.5-30B-GGUF/snapshots/test/IQ3_XXS",
      );
      mkdirSync(modelDir, { recursive: true });
      writeFileSync(join(modelDir, "Muse-Glimmer-1.5-30B-IQ3_XXS.gguf"), "");

      const result = await promisify(execFile)("bash", [join(import.meta.dir, "glimmer"), command], {
        env: { HOME: home, PATH: `${home}:/bin:/usr/bin`, OTHER_PID: String(other.pid) },
        encoding: "utf8",
        timeout: 25000,
      });
      if (command === "down") {
        expect(other.exitCode).toBeNull();
        expect(other.signalCode).toBeNull();
      } else {
        expect(result.stdout).toContain("glimmer: ready");
        expect(readFileSync(pidFile, "utf8").split("\n")[0]).not.toBe(String(other.pid));
      }
    } finally {
      other.kill();
      await other.exited;
      rmSync(home, { recursive: true, force: true });
    }
  }

  it("does not distribute provider settings into the launcher CLAUDE_CONFIG_DIR", () => {
    const macos = readFileSync(join(import.meta.dir, "../mise/config.macos.toml"), "utf8");
    expect(macos).not.toMatch(/^"~\/\.claude-glimmer\/settings\.json"/m);
  });

  it("leaves an unrelated process alive on down", () => runWithStalePid("down"), 30000);
  it("leaves a same-name process with a different start time alive", () => runWithStalePid("down", true), 30000);
  it("starts a new server without waiting on a reused PID", () => runWithStalePid("up"), 30000);
});
