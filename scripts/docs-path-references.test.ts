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

  it("checks paths without extensions and dotfiles", () => {
    const { root, tracked } = writeTree({
      Brewfile: "",
      "bin/herdr-unread": "",
      "zsh/.zshrc": "",
      "docs/guide.md": "`Brewfile` `bin/herdr-unread` `bin/gone` `zsh/.zshrc` `zsh/.gone`\n",
      "AGENTS.md": "`./Missingfile`\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/guide.md", reference: "bin/gone" },
      { doc: "docs/guide.md", reference: "zsh/.gone" },
      { doc: "AGENTS.md", reference: "./Missingfile" },
    ]);
  });

  it("reports a missing bare Brewfile", () => {
    const { root, tracked } = writeTree({ "AGENTS.md": "`Brewfile`\n" });
    expect(findBrokenReferences(root, tracked)).toEqual([{ doc: "AGENTS.md", reference: "Brewfile" }]);
  });

  it("reports a tracked path that was deleted from the checkout", () => {
    const { root, tracked } = writeTree({ "AGENTS.md": "`bin/herdr-unread`\n", "bin/herdr-unread": "" });
    fs.unlinkSync(path.join(root, "bin/herdr-unread"));
    expect(findBrokenReferences(root, tracked)).toEqual([{ doc: "AGENTS.md", reference: "bin/herdr-unread" }]);
  });

  it("checks document-relative and tool-relative paths", () => {
    const { root, tracked } = writeTree({
      "zsh/lib/a.zsh": "",
      "docs/next.md": "",
      "docs/tools/guide.md": "`../next.md` `../missing.md` `lib/a.zsh` `lib/b.zsh` ``./missing``\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/tools/guide.md", reference: "../missing.md" },
      { doc: "docs/tools/guide.md", reference: "lib/b.zsh" },
      { doc: "docs/tools/guide.md", reference: "./missing" },
    ]);
  });

  it("ignores fenced code, commands, other repositories, home paths, URLs and placeholders", () => {
    const { root, tracked } = writeTree({
      "scripts/setup.sh": "",
      "docs/guide.md": [
        "  ````sh",
        "`scripts/example-in-fence.sh`",
        "  ```",
        "`scripts/still-in-fence`",
        "  ````",
        "`git` `rex config check` `https://example.com/scripts/missing.sh` `~/scripts/missing.sh`",
        "`apm-workspace/docs/native-distribution.md` `<repo 名>/scripts/setup.sh` `scripts/<name>.sh`",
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
