import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkDocumentationMetadata, scanDocumentationMetadata } from "./docs-metadata.ts";

function documentWith(frontmatter: string): string {
  return `---\n${frontmatter}\n---\n\n# Guide\n`;
}

describe("documentation metadata", () => {
  it("requires YAML frontmatter at the start of the document", () => {
    expect(checkDocumentationMetadata(`# Guide\n\n${documentWith("type: guide")}`).errors).toEqual([
      "Expected YAML frontmatter at the start of the document",
    ]);
  });

  it("rejects malformed YAML frontmatter", () => {
    expect(checkDocumentationMetadata(documentWith("type: [guide")).errors).toHaveLength(1);
  });

  it("rejects a frontmatter key that appears twice", () => {
    expect(
      checkDocumentationMetadata(documentWith("type: guide\ntimestamp: 2025-02-29\ntimestamp: 2024-02-29")).errors,
    ).toEqual(["Duplicate frontmatter key timestamp"]);
  });

  it("requires a non-empty type", () => {
    for (const frontmatter of ["title: Guide", "type: null", 'type: " "']) {
      expect(checkDocumentationMetadata(documentWith(frontmatter)).errors).toEqual([
        "Required frontmatter field type must be a non-empty string",
      ]);
    }
  });

  it("accepts frontmatter with only the required field", () => {
    expect(checkDocumentationMetadata(documentWith("type: guide"))).toEqual({ errors: [], warnings: [] });
  });

  it("checks both the format and validity of a date when present", () => {
    for (const date of ["2024-2-09", "2024/02/09", "2025-02-29", "null"]) {
      expect(checkDocumentationMetadata(documentWith(`type: guide\ntimestamp: ${date}`)).errors).toEqual([
        "timestamp must be a valid date in YYYY-MM-DD format",
      ]);
    }
  });

  it("requires a YAML list when tags are present", () => {
    expect(checkDocumentationMetadata(documentWith("type: guide\ntags: category/guide, layer/core")).errors).toEqual([
      "tags must be a YAML list",
    ]);
  });

  it("requires both tag prefixes and rejects unknown prefixes and empty suffixes", () => {
    const { errors } = checkDocumentationMetadata(
      documentWith("type: guide\ntags: [category/guide, layer/, product/example]"),
    );
    expect(errors).toEqual([
      "tags must include a layer/ tag",
      "tags item 2 must use one of these prefixes: category/, layer/, environment/, audience/, tool/",
      "tags item 3 must use one of these prefixes: category/, layer/, environment/, audience/, tool/",
    ]);
    expect(
      checkDocumentationMetadata(documentWith("type: guide\ntags: [layer/core, environment/linux]")).errors,
    ).toEqual(["tags must include a category/ tag"]);
  });

  it("accepts new vocabulary under an allowed prefix, YAML block lists and leap dates", () => {
    const markdown = documentWith(
      "type: guide\ntimestamp: 2024-02-29\ntags:\n  - category/new-topic\n  - layer/core\n  - tool/new-tool",
    ).replaceAll("\n", "\r\n");
    expect(checkDocumentationMetadata(markdown)).toEqual({ errors: [], warnings: [] });
  });

  it("warns about size and tag counts without rejecting the document", () => {
    const markdown = documentWith("type: guide\ntags: [category/guide, layer/core]");
    expect(checkDocumentationMetadata(markdown + "Example\n".repeat(501))).toEqual({
      errors: [],
      warnings: ["Document has 507 lines (target: up to 500)", "tags has 2 items (recommended: 3–5)"],
    });
    const manyTags = documentWith(
      "type: guide\ntags: [category/guide, layer/core, tool/git, tool/zsh, tool/nvim, tool/ssh]",
    );
    expect(checkDocumentationMetadata(manyTags)).toEqual({
      errors: [],
      warnings: ["tags has 6 items (recommended: 3–5)"],
    });
  });

  it("checks Markdown directly under docs and in subdirectories", () => {
    const root = mkdtempSync(join(tmpdir(), "docs-metadata-"));
    try {
      mkdirSync(join(root, "docs", "tools"), { recursive: true });
      writeFileSync(join(root, "README.md"), "# Outside docs");
      writeFileSync(join(root, "docs", "example.txt"), "Outside Markdown scope");
      writeFileSync(join(root, "docs", "README.md"), documentWith("title: Guides"));
      writeFileSync(join(root, "docs", "tools", "guide.md"), documentWith("type: guide\ntimestamp: 2024/02/09"));
      expect(scanDocumentationMetadata(root)).toEqual({
        errors: [
          `${join("docs", "README.md")}: Required frontmatter field type must be a non-empty string`,
          `${join("docs", "tools", "guide.md")}: timestamp must be a valid date in YYYY-MM-DD format`,
        ],
        warnings: [],
      });
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it("finds no metadata errors in the repository documentation", () => {
    expect(scanDocumentationMetadata().errors).toEqual([]);
  });
});
