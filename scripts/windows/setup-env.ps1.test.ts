#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { repoFile } from "../repo-file.ts";
import { makeExecutable } from "../test-helpers.ts";

const scriptPath = repoFile("scripts", "windows", "setup-env.ps1");
const isWindows = process.platform === "win32";

const resolvePowerShellCommand = (): string | null => {
  const candidates = isWindows ? ["powershell.exe", "pwsh"] : ["pwsh", "powershell.exe", "powershell"];

  for (const candidate of candidates) {
    let probe: ReturnType<typeof spawnSync>;

    try {
      probe = spawnSync(candidate, ["-NoProfile", "-Command", "exit 0"], {
        encoding: "utf8",
        stdio: "ignore",
      });
    } catch {
      continue;
    }

    if (!probe.error && probe.status === 0) {
      return candidate;
    }
  }

  return null;
};

const shellCommand = isWindows ? resolvePowerShellCommand() : null;
const describeSetupEnvPs1 = isWindows ? describe : describe.skip;

const pwsh = Bun.which("pwsh");

describe.skipIf(isWindows || !pwsh)("setup-env.ps1 with isolated pwsh", () => {
  for (const [scenario, mask] of [
    ["missing env", "022"],
    ["missing keys", "022"],
    ["missing dotenvx", "022"],
    ["initial generation", "002"],
    ["newer local", "022"],
    ["equal timestamps", "022"],
    ["stale local", "002"],
    ["stale local", "022"],
    ["stale local", "027"],
    ["stale local", "077"],
    ["decrypt failure", "022"],
  ] as const) {
    it(`handles ${scenario} with umask ${mask}`, () => {
      if (!pwsh) throw new Error("pwsh unavailable");
      const home = fs.mkdtempSync(path.join(os.tmpdir(), "setup-env-pwsh-"));
      try {
        const fallback = scenario === "initial generation";
        const config = path.join(home, fallback ? ".config" : "custom");
        const bin = path.join(home, "bin");
        fs.mkdirSync(config);
        fs.mkdirSync(bin);
        const input = path.join(config, ".env");
        const local = path.join(config, ".env.local");
        const marker = path.join(home, "called");
        if (scenario !== "missing env") {
          fs.writeFileSync(input, "VALUE=fake");
          fs.utimesSync(input, 10, 10);
        }
        if (scenario !== "missing keys") fs.writeFileSync(path.join(config, ".env.keys"), "fake");
        if (scenario !== "initial generation") {
          fs.writeFileSync(local, "VALUE=old", { mode: 0o600 });
          const time =
            scenario === "newer local" || scenario === "missing dotenvx"
              ? 20
              : scenario === "equal timestamps"
                ? 10
                : 1;
          fs.utimesSync(local, time, time);
        }
        if (scenario !== "missing dotenvx") {
          makeExecutable(
            path.join(bin, "dotenvx"),
            `#!/bin/sh
: > "${marker}"
while [ "$#" -gt 0 ]; do
  case "$1" in
    -fk|--env-keys-file) keys="$2"; shift; break ;;
  esac
  shift
done
[ "$keys" = "${path.join(config, ".env.keys")}" ] || exit 2
echo VALUE=new
echo SECOND=ok
exit ${scenario === "decrypt failure" ? 1 : 0}
`,
          );
        }
        const result = spawnSync(
          "/bin/sh",
          ["-c", 'umask "$1" && exec "$2" -NoProfile -NonInteractive -File "$3"', "sh", mask, pwsh, scriptPath],
          {
            cwd: home,
            env: { HOME: home, PATH: bin, XDG_CONFIG_HOME: fallback ? "" : config, TMPDIR: home },
          },
        );
        const updated = scenario === "initial generation" || scenario === "stale local";
        const skipped = scenario === "newer local" || scenario === "equal timestamps";
        expect(result.status).toBe(updated || skipped ? 0 : 1);
        expect(fs.existsSync(marker)).toBe(updated || scenario === "decrypt failure");
        expect(fs.readFileSync(local, "utf8")).toBe(updated ? "VALUE=new\nSECOND=ok" : "VALUE=old");
        if (updated) expect(fs.statSync(local).mode & 0o777).toBe(0o600);
        expect(fs.readdirSync(config).filter((name) => name.startsWith(".env.local"))).toEqual([".env.local"]);
      } finally {
        fs.rmSync(home, { recursive: true, force: true });
      }
    });
  }
});

describeSetupEnvPs1("scripts/windows/setup-env.ps1", () => {
  it("allows concurrent runs without false failures", () => {
    if (shellCommand == null) {
      throw new Error("PowerShell is required to run setup-env.ps1 tests");
    }

    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "setup-env-ps1-test-"));
    const runnerPath = path.join(tempRoot, "run.ps1");
    const escapedScriptPath = scriptPath.replace(/'/g, "''");

    fs.writeFileSync(
      runnerPath,
      [
        "$ErrorActionPreference = 'Stop'",
        "$tempRoot = Join-Path $env:TEMP ('setup-env-race-' + [guid]::NewGuid().ToString())",
        "$configHome = Join-Path $tempRoot 'config'",
        "$binDir = Join-Path $tempRoot 'bin'",
        "New-Item -ItemType Directory -Force -Path $configHome, $binDir | Out-Null",
        "Set-Content -Path (Join-Path $configHome '.env') -Value \"SECRET=from-env`n\"",
        "Set-Content -Path (Join-Path $configHome '.env.keys') -Value \"private-key`n\"",
        '$dotenvxCmd = @"',
        "@echo off",
        'powershell -NoProfile -Command ""Start-Sleep -Milliseconds 700; Write-Output \'SECRET=decrypted\'""',
        '"@',
        "Set-Content -Path (Join-Path $binDir 'dotenvx.cmd') -Value $dotenvxCmd",
        `$setupScript = '${escapedScriptPath}'`,
        "$psi = New-Object System.Diagnostics.ProcessStartInfo",
        "$psi.FileName = 'powershell.exe'",
        '$psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$setupScript`""',
        "$psi.RedirectStandardOutput = $true",
        "$psi.RedirectStandardError = $true",
        "$psi.UseShellExecute = $false",
        "$psi.Environment['XDG_CONFIG_HOME'] = $configHome",
        "$psi.Environment['PATH'] = \"$binDir;\" + $env:PATH",
        "$p1 = [System.Diagnostics.Process]::Start($psi)",
        "$p2 = [System.Diagnostics.Process]::Start($psi)",
        "$p1.WaitForExit()",
        "$p2.WaitForExit()",
        "$result = [ordered]@{",
        "  first = [ordered]@{ exit = $p1.ExitCode; stdout = $p1.StandardOutput.ReadToEnd(); stderr = $p1.StandardError.ReadToEnd() }",
        "  second = [ordered]@{ exit = $p2.ExitCode; stdout = $p2.StandardOutput.ReadToEnd(); stderr = $p2.StandardError.ReadToEnd() }",
        "  envLocal = if (Test-Path (Join-Path $configHome '.env.local')) { [string](Get-Content -Raw (Join-Path $configHome '.env.local')) } else { $null }",
        "}",
        "$result | ConvertTo-Json -Compress",
        "Remove-Item -LiteralPath $tempRoot -Recurse -Force",
      ].join("\n"),
      "utf8",
    );

    try {
      const result = spawnSync(shellCommand, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", runnerPath], {
        encoding: "utf8",
      });

      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);

      const parsed = JSON.parse(result.stdout.trim()) as {
        first: { exit: number; stdout: string; stderr: string };
        second: { exit: number; stdout: string; stderr: string };
        envLocal: string | null;
      };

      expect(parsed.first.exit).toBe(0);
      expect(parsed.first.stderr).toBe("");
      expect(parsed.second.exit).toBe(0);
      expect(parsed.second.stderr).toBe("");
      expect(parsed.envLocal).toBe("SECRET=decrypted");
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
