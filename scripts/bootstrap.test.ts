#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { repoFile } from "./repo-file.ts";
import { makeExecutable } from "./test-helpers.ts";

const scriptPath = repoFile("scripts", "bootstrap.sh");
const isWindows = process.platform === "win32";

// PATH holds only the fake bin so "missing command" cases stay missing: on Linux
// /bin is a symlink to /usr/bin, where git/zsh/curl exist. sh is invoked by
// absolute path because Bun resolves the executable through the given PATH.
const runBootstrap = (fakeBin: string, script = scriptPath) =>
  spawnSync("/bin/sh", [script], {
    encoding: "utf8",
    env: {
      HOME: path.dirname(fakeBin),
      PATH: fakeBin,
    },
    input: "n\n",
  });

const createFixture = (platform: "Linux" | "Darwin", arch = "arm64") => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bootstrap-test-"));
  const fakeBin = path.join(tempRoot, "bin");
  fs.mkdirSync(fakeBin, { recursive: true });
  makeExecutable(
    path.join(fakeBin, "uname"),
    platform === "Darwin"
      ? `#!/bin/sh
case "$1" in
  -s) echo Darwin ;;
  -m) echo ${arch} ;;
  *) echo Darwin ;;
esac
`
      : `#!/bin/sh
echo Linux
`,
  );
  return { tempRoot, fakeBin };
};

const stubPrerequisites = (fakeBin: string) => {
  for (const name of ["git", "zsh", "curl"]) {
    makeExecutable(path.join(fakeBin, name), "#!/bin/sh\nexit 0\n");
  }
};

(isWindows ? describe.skip : describe)("scripts/bootstrap.sh", () => {
  it("exits when uname is not Darwin", () => {
    const { tempRoot, fakeBin } = createFixture("Linux");

    try {
      const result = runBootstrap(fakeBin);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/macOS only/);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("exits when git is missing on Darwin", () => {
    const { tempRoot, fakeBin } = createFixture("Darwin");

    try {
      const result = runBootstrap(fakeBin);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/git is not installed/);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("stops before Homebrew setup on unsupported architectures", () => {
    const { tempRoot, fakeBin } = createFixture("Darwin", "riscv64");
    try {
      stubPrerequisites(fakeBin);
      makeExecutable(path.join(fakeBin, "brew"), '#!/bin/sh\n: > "$HOME/brew-called"\n');
      const result = runBootstrap(fakeBin);
      expect(result.status).toBe(1);
      expect(fs.existsSync(path.join(tempRoot, "brew-called"))).toBe(false);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("cancels without downloading the installer when the user declines", () => {
    const { tempRoot, fakeBin } = createFixture("Darwin");
    try {
      stubPrerequisites(fakeBin);
      const marker = path.join(tempRoot, "download");
      makeExecutable(path.join(fakeBin, "curl"), '#!/bin/sh\n: > "$HOME/download"\n');
      const script = path.join(tempRoot, "bootstrap.sh");
      const source = fs.readFileSync(scriptPath, "utf8");
      fs.writeFileSync(script, source.replaceAll(/\/opt\/homebrew|\/usr\/local/g, "$HOME/brew"));
      const result = runBootstrap(fakeBin, script);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Homebrew installation cancelled");
      expect(fs.existsSync(marker)).toBe(false);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("skips Homebrew install when brew is already on PATH", () => {
    const { tempRoot, fakeBin } = createFixture("Darwin");
    stubPrerequisites(fakeBin);
    makeExecutable(
      path.join(fakeBin, "brew"),
      `#!/bin/sh
if [ "$1" = "--version" ]; then
  echo "Homebrew 4.0.0"
  exit 0
fi
exit 1
`,
    );
    // builtin-only: no external binary is reachable through the fake PATH
    makeExecutable(
      path.join(fakeBin, "head"),
      `#!/bin/sh
while IFS= read -r line; do
  printf '%s\\n' "$line"
done
`,
    );

    try {
      const result = runBootstrap(fakeBin);
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/Homebrew is already installed/);
      expect(result.stdout).not.toMatch(/Installing Homebrew/);
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
