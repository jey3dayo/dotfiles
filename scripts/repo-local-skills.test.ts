#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import { repoFile } from "./repo-file.ts";

const directoryNames = (dir: string): string[] =>
  fs
    .readdirSync(repoFile(...dir.split("/")), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => entry.name)
    .sort();

const skillNames = directoryNames(".agents/skills");

describe("repo-local skills", () => {
  it("have a single copy under .agents/skills", () => {
    expect(skillNames.length).toBeGreaterThan(0);
    expect(fs.existsSync(repoFile("skills"))).toBe(false);
    expect(directoryNames(".claude/skills")).toEqual(skillNames);
  });

  it.each(skillNames)("keeps %s as a real SKILL.md exposed to Claude only through a symlink", (name) => {
    expect(fs.lstatSync(repoFile(".agents", "skills", name, "SKILL.md")).isFile()).toBe(true);
    const link = repoFile(".claude", "skills", name);
    expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(link)).toBe(`../../.agents/skills/${name}`);
  });
});
