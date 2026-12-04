#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import * as fs from "node:fs";
import { repoFile } from "./repo-file.ts";

const skillNames = fs
  .readdirSync(repoFile(".agents", "skills"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

describe("repo-local skills", () => {
  it("have a single copy under .agents/skills", () => {
    expect(skillNames.length).toBeGreaterThan(0);
    expect(fs.existsSync(repoFile("skills"))).toBe(false);
  });

  it.each(skillNames)("exposes %s to Claude only as a symlink to .agents/skills", (name) => {
    const link = repoFile(".claude", "skills", name);
    expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(link)).toBe(`../../.agents/skills/${name}`);
  });
});
