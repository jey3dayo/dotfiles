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

  it("checks bare root dotfiles and bare Markdown paths beside the document", () => {
    const { root, tracked } = writeTree({
      "docs/tools/guide.md": "`.gitignore` `sibling.md` `missing.md`\n",
      "docs/tools/sibling.md": "",
      "docs/missing.md": "",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/tools/guide.md", reference: ".gitignore" },
      { doc: "docs/tools/guide.md", reference: "missing.md" },
    ]);
  });

  it("accepts the documented local paths, old mise filename and hypothetical Neovim filename", () => {
    const { root, tracked } = writeTree({
      ".claude/rules/tools/1password.md": [
        "Never keep a plaintext token cache under `~/.config/op/`.",
        "macOS GUI apps do not source `~/.config/.env.local`.",
      ].join("\n"),
      "docs/tools/1password.md": "macOS の GUI アプリは `~/.config/.env.local` を自動では読み込みません。\n",
      "docs/tools/mise.md": "`conf.d/00-tools-common.toml` → `conf.d/00-tools-all.toml` へ改名しました。\n",
      "docs/tools/nvim.md": "マシン固有の `lua/config/local.lua` に相当する仕組みはありません。\n",
      "mise/conf.d/00-tools-all.toml": "",
      "nvim/lua/config/conform.lua": "",
      "docs/tools/guide.md": "`~/.config/op/` `lua/config/local.lua`\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/tools/guide.md", reference: "~/.config/op/" },
      { doc: "docs/tools/guide.md", reference: "lua/config/local.lua" },
    ]);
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

  it("prefers the tool directory when it shares a directory name with the root", () => {
    const { root, tracked } = writeTree({
      "bin/root-only": "",
      "zsh/bin/zsh-benchmark": "",
      "scripts/setup.sh": "",
      "docs/tools/bin/doc-only": "",
      "docs/tools/zsh.md": [
        "`bin/zsh-benchmark` `bin/root-only` `~/.config/bin/root-only`",
        "`scripts/setup.sh` `./bin/doc-only` `bin/doc-only` `./bin/zsh-benchmark`",
      ].join("\n"),
      ".claude/rules/tools/zsh.md": "`bin/zsh-benchmark`\n",
      ".agents/skills/zsh/SKILL.md": "`bin/zsh-benchmark`\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/tools/zsh.md", reference: "bin/root-only" },
      { doc: "docs/tools/zsh.md", reference: "bin/doc-only" },
      { doc: "docs/tools/zsh.md", reference: "./bin/zsh-benchmark" },
    ]);
  });

  it("does not resolve a tool-relative reference inside an unrelated tool", () => {
    const { root, tracked } = writeTree({
      "nvim/init.lua": "",
      "nvim/lua/settings/options.lua": "",
      "zsh/lib/core/path.zsh": "",
      "zsh/settings/options.zsh": "",
      "docs/tools/nvim.md":
        "`lib/core/path.zsh` `zsh/lib/core/path.zsh` `settings/options.lua` `settings/options.zsh`\n",
    });
    expect(findBrokenReferences(root, tracked)).toEqual([
      { doc: "docs/tools/nvim.md", reference: "lib/core/path.zsh" },
      { doc: "docs/tools/nvim.md", reference: "settings/options.zsh" },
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
    const tracked = execFileSync("git", ["-C", repoRoot, "ls-files", "--cached", "-z"], {
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean);
    expect(findBrokenReferences(repoRoot, tracked)).toEqual([]);
  });
});
