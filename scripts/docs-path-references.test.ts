#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { findBrokenReferences } from "./docs-path-references.ts";
import { repoRoot } from "./repo-file.ts";

const writeTree = (files: Record<string, string>): { root: string; tracked: string[] } => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docs-path-references-"));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return { root, tracked: Object.keys(files) };
};

describe("docs path references", () => {
  it("reports a repo path in docs that no tracked file matches", () => {
    const { root, tracked } = writeTree({
      "scripts/setup.sh": "",
      "docs/guide.md": "See `scripts/setup.sh` and `scripts/removed.sh`.\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([{ doc: "docs/guide.md", reference: "scripts/removed.sh" }]);
  });

  it("also scans skill documents under .agents", () => {
    const { root, tracked } = writeTree({
      "scripts/setup.sh": "",
      ".agents/skills/demo/SKILL.md": "See `scripts/removed.sh`.\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: ".agents/skills/demo/SKILL.md", reference: "scripts/removed.sh" },
    ]);
  });

  it("accepts existing directories and the ~/.config prefix, and reports a missing prefixed path", () => {
    const { root, tracked } = writeTree({
      "scripts/setup.sh": "",
      "docs/guide.md": "`scripts/` `~/.config/scripts/setup.sh` `~/.config/scripts/gone.sh`\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/guide.md", reference: "~/.config/scripts/gone.sh" },
    ]);
  });

  it("ignores fenced code, other repositories and subdirectory-relative paths", () => {
    const { root, tracked } = writeTree({
      "zsh/lib/a.zsh": "",
      "docs/guide.md": [
        "```sh",
        "`scripts/example-in-fence.sh`",
        "```",
        "`apm-workspace/docs/native-distribution.md` `lib/b.zsh`",
        "",
      ].join("\n"),
    });
    expect(findBrokenReferences(root, tracked)).toEqual([]);
  });

  it("finds no broken repo paths in the real docs and rules", () => {
    const tracked = execFileSync("git", ["-C", repoRoot, "ls-files", "--cached", "--others", "--exclude-standard"], {
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);
    expect(findBrokenReferences(repoRoot, tracked)).toEqual([]);
  });
});
