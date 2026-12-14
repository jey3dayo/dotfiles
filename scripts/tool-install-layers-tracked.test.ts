import { test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { repoFile, repoRoot } from "./repo-file.ts";
import { assertSingleInstallLayer } from "./tool-install-layers-helpers.ts";

test("declares each tracked tool in a single installation layer", () => {
  const trackedFiles = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--",
      ".mise.toml",
      "mise.toml",
      "mise/config.toml",
      "mise/config.*.toml",
      "mise/conf.d/*.toml",
      "Brewfile",
      "docs/setup.md",
      "*.sh",
      "*.zsh",
      "*.ps1",
      "zsh/.zlogin",
      "zsh/.zprofile",
      "zsh/.zshenv",
      "zsh/.zshrc",
      "bin/*",
      "zsh/bin/*",
      ".github/workflows/*.yml",
      ".github/workflows/*.yaml",
      ":(exclude,glob)**/.env*",
    ],
    { cwd: repoRoot, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  const sources = Object.fromEntries(trackedFiles.map((file) => [file, readFileSync(repoFile(file), "utf8")]));
  assertSingleInstallLayer(sources);
});
