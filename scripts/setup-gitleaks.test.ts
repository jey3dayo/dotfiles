#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { repoFile } from "./repo-file.ts";
import { makeExecutable } from "./test-helpers.ts";

const sourceScript = repoFile("scripts", "setup-gitleaks.sh");

const createTempRepo = (): {
  root: string;
  scriptPath: string;
  fakeBin: string;
  logsDir: string;
} => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "setup-gitleaks-test-"));
  const scriptsDir = path.join(root, "scripts");
  const fakeBin = path.join(root, "bin");
  const logsDir = path.join(root, "logs");

  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(fakeBin, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });

  const scriptPath = path.join(scriptsDir, "setup-gitleaks.sh");
  fs.copyFileSync(sourceScript, scriptPath);
  fs.chmodSync(scriptPath, 0o755);

  return { root, scriptPath, fakeBin, logsDir };
};

const installFakePreCommit = (fakeBin: string, logsDir: string): void => {
  makeExecutable(
    path.join(fakeBin, "pre-commit"),
    `#!/usr/bin/env sh
echo "$*" >> "${path.join(logsDir, "pre-commit.log")}"
for arg do
  if [ "$arg" = install ]; then : > "${path.join(logsDir, "installed")}"; fi
done
if [ "$1" = "--version" ]; then
  echo "pre-commit 3.0.0"
  exit 0
fi
exit 0
`,
  );
};

const installFakeGitleaks = (fakeBin: string, logsDir: string): void => {
  makeExecutable(
    path.join(fakeBin, "gitleaks"),
    `#!/usr/bin/env sh
echo "$*" >> "${path.join(logsDir, "gitleaks.log")}"
if [ "$1" = "version" ]; then
  echo "8.20.0"
  exit 0
fi
if [ "$1" = "detect" ]; then
  report_path=""
  ignore_path=.gitleaksignore
  source_dir=.
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --gitleaks-ignore-path|-i)
        ignore_path="$2"
        shift 2
        ;;
      --gitleaks-ignore-path=*)
        ignore_path="\${1#*=}"
        shift
        ;;
      --source|-s)
        source_dir="$2"
        shift 2
        ;;
      --source=*)
        source_dir="\${1#*=}"
        shift
        ;;
      --report-path)
        report_path="$2"
        shift 2
        ;;
      *)
        shift
        ;;
    esac
  done

  if [ -n "$report_path" ]; then
    mode="\${FAKE_GITLEAKS_BASELINE_MODE:-findings}"
    if [ "$mode" = "missing" ]; then exit 2; fi
    if [ "$mode" = "clean" ]; then
      printf '[]\\n' > "$report_path"
      exit 0
    fi
    if [ -f .gitleaksignore ]; then
      cp .gitleaksignore "${path.join(logsDir, "during-scan")}"
    fi
    separator=""
    printf '[' > "$report_path"
    for fingerprint in fingerprint-a fingerprint-a fingerprint-b; do
      if [ "$source_dir" != . ]; then fingerprint="$source_dir/$fingerprint"; fi
      if grep -Fxq "$fingerprint" "$ignore_path" "$source_dir/.gitleaksignore" 2>/dev/null; then continue; fi
      printf '%s\\n  {"Fingerprint":"%s"}' "$separator" "$fingerprint" >> "$report_path"
      separator=","
    done
    printf '\\n]\\n' >> "$report_path"
    if [ -z "$separator" ]; then exit 0; fi
    exit 1
  fi

  exit "\${FAKE_GITLEAKS_SCAN_STATUS:-0}"
fi
exit 0
`,
  );
};

const runSetupGitleaks = ({
  repoRoot,
  scriptPath,
  pathPrefix,
  args = [],
  stdin = "",
  env = {},
}: {
  repoRoot: string;
  scriptPath: string;
  pathPrefix: string[];
  args?: string[];
  stdin?: string;
  env?: Record<string, string>;
}) =>
  spawnSync("/bin/sh", [scriptPath, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    input: stdin,
    env: {
      HOME: repoRoot,
      TMPDIR: repoRoot,
      PATH: [...pathPrefix, "/usr/bin", "/bin"].join(":"),
      ...env,
    },
  });

describe("scripts/setup-gitleaks.sh", () => {
  for (const scenario of ["declined overwrite", "missing pre-commit", "missing report"]) {
    it(`preserves the baseline on ${scenario}`, () => {
      const repo = createTempRepo();
      try {
        const baseline = path.join(repo.root, ".gitleaksignore");
        fs.writeFileSync(baseline, "prior-fingerprint\n");
        installFakeGitleaks(repo.fakeBin, repo.logsDir);
        const missingHook = scenario === "missing pre-commit";
        if (missingHook) {
          for (const command of ["dirname", "sh", "rm", "mktemp", "sed", "awk", "grep", "mv", "cp"]) {
            const executable = Bun.which(command);
            if (!executable) throw new Error(`Missing test prerequisite: ${command}`);
            fs.symlinkSync(executable, path.join(repo.fakeBin, command));
          }
        } else {
          installFakePreCommit(repo.fakeBin, repo.logsDir);
        }
        const declined = scenario === "declined overwrite";
        const result = runSetupGitleaks({
          repoRoot: repo.root,
          scriptPath: repo.scriptPath,
          pathPrefix: [repo.fakeBin],
          args: ["--create-baseline"],
          stdin: declined ? "n\n" : "y\n",
          env: {
            ...(missingHook ? { PATH: repo.fakeBin } : {}),
            FAKE_GITLEAKS_BASELINE_MODE: scenario === "missing report" ? "missing" : "findings",
          },
        });
        expect(result.status).toBe(declined ? 0 : 1);
        expect(fs.readFileSync(baseline, "utf8")).toBe("prior-fingerprint\n");
        expect(fs.existsSync(path.join(repo.logsDir, "installed"))).toBe(declined);
      } finally {
        fs.rmSync(repo.root, { recursive: true, force: true });
      }
    });
  }

  it("prints help with --help", () => {
    const repo = createTempRepo();
    try {
      const result = runSetupGitleaks({
        repoRoot: repo.root,
        scriptPath: repo.scriptPath,
        pathPrefix: [],
        args: ["--help"],
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/Usage:/);
    } finally {
      fs.rmSync(repo.root, { recursive: true, force: true });
    }
  });

  it("fails when gitleaks is missing", () => {
    const repo = createTempRepo();
    try {
      const result = runSetupGitleaks({
        repoRoot: repo.root,
        scriptPath: repo.scriptPath,
        pathPrefix: [],
      });

      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/gitleaks is not installed/);
    } finally {
      fs.rmSync(repo.root, { recursive: true, force: true });
    }
  });

  for (const known of [["fingerprint-a"], ["fingerprint-a", "fingerprint-b"]]) {
    it(`regenerates all findings with ${known.length} already ignored`, () => {
      const repo = createTempRepo();
      try {
        const baseline = path.join(repo.root, ".gitleaksignore");
        const original = `${known.join("\n")}\n`;
        fs.writeFileSync(baseline, original);
        installFakeGitleaks(repo.fakeBin, repo.logsDir);
        installFakePreCommit(repo.fakeBin, repo.logsDir);
        const result = runSetupGitleaks({
          repoRoot: repo.root,
          scriptPath: repo.scriptPath,
          pathPrefix: [repo.fakeBin],
          args: ["--create-baseline"],
          stdin: "y\n",
        });
        expect(result.status).toBe(0);
        expect(fs.readFileSync(path.join(repo.logsDir, "during-scan"), "utf8")).toBe(original);
        const lines = fs.readFileSync(baseline, "utf8").split("\n");
        expect(lines).toContain("fingerprint-a");
        expect(lines).toContain("fingerprint-b");
      } finally {
        fs.rmSync(repo.root, { recursive: true, force: true });
      }
    });
  }

  it("creates fingerprint baseline from findings and runs hooks", () => {
    const repo = createTempRepo();
    installFakeGitleaks(repo.fakeBin, repo.logsDir);
    installFakePreCommit(repo.fakeBin, repo.logsDir);

    try {
      const result = runSetupGitleaks({
        repoRoot: repo.root,
        scriptPath: repo.scriptPath,
        pathPrefix: [repo.fakeBin],
        args: ["--create-baseline"],
      });

      expect(result.status).toBe(0);
      const ignorePath = path.join(repo.root, ".gitleaksignore");
      expect(fs.existsSync(ignorePath)).toBe(true);
      const ignoreContent = fs.readFileSync(ignorePath, "utf8");
      expect(ignoreContent).toMatch(/fingerprint-a/);
      expect(ignoreContent).toMatch(/fingerprint-b/);
      const lines = ignoreContent.trim().split("\n");
      expect(lines.filter((line) => line === "fingerprint-a").length).toBe(1);

      const preCommitLog = fs.readFileSync(path.join(repo.logsDir, "pre-commit.log"), "utf8");
      expect(preCommitLog).toMatch(/install/);
      expect(preCommitLog).toMatch(/autoupdate/);
      expect(preCommitLog).toMatch(/run gitleaks --all-files/);
    } finally {
      fs.rmSync(repo.root, { recursive: true, force: true });
    }
  });

  it("writes header baseline when no secrets are found", () => {
    const repo = createTempRepo();
    installFakeGitleaks(repo.fakeBin, repo.logsDir);
    installFakePreCommit(repo.fakeBin, repo.logsDir);

    try {
      const result = runSetupGitleaks({
        repoRoot: repo.root,
        scriptPath: repo.scriptPath,
        pathPrefix: [repo.fakeBin],
        args: ["--create-baseline"],
        env: {
          FAKE_GITLEAKS_BASELINE_MODE: "clean",
        },
      });

      expect(result.status).toBe(0);
      const ignorePath = path.join(repo.root, ".gitleaksignore");
      expect(fs.existsSync(ignorePath)).toBe(true);
    } finally {
      fs.rmSync(repo.root, { recursive: true, force: true });
    }
  });
});
