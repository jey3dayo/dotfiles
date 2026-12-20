#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { repoFile } from "./repo-file.ts";
import { makeExecutable } from "./test-helpers.ts";

const sourceScript = repoFile("scripts", "setup-gitleaks.sh");

const createTempRepo = (
  prefix = "setup-gitleaks-test-",
): {
  root: string;
  scriptPath: string;
  fakeBin: string;
  logsDir: string;
} => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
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
  source_path=.
  findings_status=1
  report_path=""
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --source|-s)
        source_path="$2"
        shift 2
        ;;
      --exit-code)
        findings_status="$2"
        shift 2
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
    if [ "$mode" = "failure" ]; then
      exit 1
    fi
    if [ -f "$source_path/prior" ] && ! [ "$source_path/prior" -ef "$source_path/.gitleaksignore" ]; then
      exit 1
    fi
    if [ "$mode" = "clean" ] || { [ "$source_path" = . ] && [ -s .gitleaksignore ]; }; then
      printf '[]\\n' > "$report_path"
      exit 0
    fi
    prefix=""
    if [ "$source_path" != . ]; then prefix="$source_path/"; fi
    printf '[\\n' > "$report_path"
    printf '  {"Fingerprint":"%sfingerprint-a"},\\n' "$prefix" >> "$report_path"
    printf '  {"Fingerprint":"%sfingerprint-a"},\\n' "$prefix" >> "$report_path"
    printf '  {"Fingerprint":"%sfingerprint-b"}\\n' "$prefix" >> "$report_path"
    printf ']\\n' >> "$report_path"
    exit "$findings_status"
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
  for (const scenario of ["declined overwrite", "missing pre-commit"]) {
    it(`preserves the baseline on ${scenario}`, () => {
      const repo = createTempRepo();
      try {
        const baseline = path.join(repo.root, ".gitleaksignore");
        fs.writeFileSync(baseline, "prior-fingerprint\n");
        installFakeGitleaks(repo.fakeBin, repo.logsDir);
        const missingHook = scenario === "missing pre-commit";
        if (missingHook) {
          for (const command of ["dirname", "sh", "rm", "mktemp", "sed", "awk"]) {
            const executable = Bun.which(command);
            if (!executable) throw new Error(`Missing test prerequisite: ${command}`);
            fs.symlinkSync(executable, path.join(repo.fakeBin, command));
          }
        } else {
          installFakePreCommit(repo.fakeBin, repo.logsDir);
        }
        const result = runSetupGitleaks({
          repoRoot: repo.root,
          scriptPath: repo.scriptPath,
          pathPrefix: [repo.fakeBin],
          args: ["--create-baseline"],
          stdin: missingHook ? "y\n" : "n\n",
          env: missingHook ? { PATH: repo.fakeBin } : {},
        });
        expect(result.status).toBe(missingHook ? 1 : 0);
        expect(fs.readFileSync(baseline, "utf8")).toBe("prior-fingerprint\n");
      } finally {
        fs.rmSync(repo.root, { recursive: true, force: true });
      }
    });
  }

  for (const mode of ["failure", "findings"]) {
    it(`preserves all fingerprints during regeneration with ${mode}`, () => {
      const repo = createTempRepo();
      try {
        const baseline = path.join(repo.root, ".gitleaksignore");
        const fingerprints = "fingerprint-a\nfingerprint-b\n";
        const prior = fingerprints + "obsolete\n";
        fs.writeFileSync(baseline, prior);
        fs.linkSync(baseline, path.join(repo.root, "prior"));
        const inode = fs.statSync(baseline).ino;
        installFakeGitleaks(repo.fakeBin, repo.logsDir);
        installFakePreCommit(repo.fakeBin, repo.logsDir);
        const result = runSetupGitleaks({
          repoRoot: repo.root,
          scriptPath: repo.scriptPath,
          pathPrefix: [repo.fakeBin],
          args: ["--create-baseline"],
          stdin: "y\n",
          env: { FAKE_GITLEAKS_BASELINE_MODE: mode },
        });

        expect(result.status).toBe(mode === "failure" ? 1 : 0);
        expect(fs.readFileSync(baseline, "utf8")).toBe(mode === "failure" ? prior : fingerprints);
        if (mode === "failure") expect(fs.statSync(baseline).ino).toBe(inode);
      } finally {
        fs.rmSync(repo.root, { recursive: true, force: true });
      }
    });
  }

  const gitleaks = Bun.which("gitleaks");
  it.skipIf(!gitleaks)(
    "avoids redetection when the checkout path contains <",
    () => {
      if (!gitleaks) throw new Error("Missing gitleaks");
      const repo = createTempRepo("angle<root-");
      try {
        installFakePreCommit(repo.fakeBin, repo.logsDir);
        fs.symlinkSync(gitleaks, path.join(repo.fakeBin, "gitleaks"));
        fs.writeFileSync(
          path.join(repo.root, ".gitleaks.toml"),
          '[[rules]]\nid="dummy"\ndescription="dummy"\nregex="DUMMYTEST[0-9]+"\n',
        );
        fs.writeFileSync(path.join(repo.root, "first"), "DUMMYTEST12345\n");
        fs.writeFileSync(path.join(repo.root, "second"), "DUMMYTEST67890\n");
        fs.writeFileSync(path.join(repo.root, ".gitleaksignore"), "first:dummy:1\n");
        const scan = () =>
          spawnSync(gitleaks, ["detect", "--no-git", "--exit-code", "42"], {
            cwd: repo.root,
            env: { HOME: repo.root, PATH: "/usr/bin:/bin" },
          }).status;
        expect(scan()).toBe(42);
        const result = runSetupGitleaks({
          repoRoot: repo.root,
          scriptPath: repo.scriptPath,
          pathPrefix: [repo.fakeBin],
          args: ["--create-baseline"],
          stdin: "y\n",
        });
        expect(result.status).toBe(0);
        expect(scan()).toBe(0);
      } finally {
        fs.rmSync(repo.root, { recursive: true, force: true });
      }
    },
    30000,
  );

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
