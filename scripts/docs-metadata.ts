import { readFileSync } from "node:fs";
import { join } from "node:path";
import schema from "../.docs-manager-config.json";
import { repoRoot } from "./repo-file.ts";

const { docs_root, metadata_format, required_tags, optional_tags, size_limits } = schema;
const allowedTagPrefixes = [...required_tags, ...optional_tags];
const frontmatterDelimiter = /^---[ \t]*$/;
const recommendedTagCount = { min: 3, max: 5 };

if (metadata_format.date_format !== "YYYY-MM-DD") {
  throw new Error(`Unsupported documentation date format: ${metadata_format.date_format}`);
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readFrontmatter(lines: string[]): Record<string, unknown> {
  const end = lines.findIndex((line, index) => index > 0 && frontmatterDelimiter.test(line));
  if (!frontmatterDelimiter.test(lines[0] ?? "") || end === -1) {
    throw new Error("Expected YAML frontmatter at the start of the document");
  }
  const seenKeys = new Set<string>();
  for (const line of lines.slice(1, end)) {
    const key = /^([^\s#:-][^:]*):(?:\s|$)/.exec(line)?.[1];
    if (key === undefined) continue;
    if (seenKeys.has(key)) throw new Error(`Duplicate frontmatter key ${key}`);
    seenKeys.add(key);
  }
  const metadata: unknown = Bun.YAML.parse(lines.slice(1, end).join("\n"));
  if (!isMapping(metadata)) {
    throw new Error("Expected YAML frontmatter to be a mapping");
  }
  return metadata;
}

function isValidDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasTagPrefix(tag: unknown, prefix: string): boolean {
  return typeof tag === "string" && tag.startsWith(prefix) && tag.slice(prefix.length).trim().length > 0;
}

export function checkDocumentationMetadata(markdown: string): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = markdown.replace(/^\uFEFF/, "").split(/\r?\n/);
  const lineCount = lines.length - Number(lines.at(-1) === "");
  if (lineCount > size_limits.acceptable) {
    warnings.push(`Document has ${lineCount} lines (target: up to ${size_limits.acceptable})`);
  }

  let metadata: Record<string, unknown>;
  try {
    metadata = readFrontmatter(lines);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    return { errors, warnings };
  }

  for (const field of metadata_format.required_fields) {
    const value = metadata[field];
    if (!Object.hasOwn(metadata, field) || typeof value !== "string" || value.trim() === "") {
      errors.push(`Required frontmatter field ${field} must be a non-empty string`);
    }
  }

  const dateField = metadata_format.date_field;
  if (Object.hasOwn(metadata, dateField) && !isValidDate(metadata[dateField])) {
    errors.push(`${dateField} must be a valid date in ${metadata_format.date_format} format`);
  }

  const tagsField = metadata_format.tags_field;
  if (Object.hasOwn(metadata, tagsField)) {
    const tags = metadata[tagsField];
    if (!Array.isArray(tags)) {
      errors.push(`${tagsField} must be a YAML list`);
    } else {
      for (const prefix of required_tags) {
        if (!tags.some((tag) => hasTagPrefix(tag, prefix))) {
          errors.push(`${tagsField} must include a ${prefix} tag`);
        }
      }
      for (const [index, tag] of tags.entries()) {
        if (!allowedTagPrefixes.some((prefix) => hasTagPrefix(tag, prefix))) {
          errors.push(
            `${tagsField} item ${index + 1} must use one of these prefixes: ${allowedTagPrefixes.join(", ")}`,
          );
        }
      }
      const { min, max } = recommendedTagCount;
      if (tags.length < min || tags.length > max) {
        warnings.push(`${tagsField} has ${tags.length} items (recommended: ${min}–${max})`);
      }
    }
  }
  return { errors, warnings };
}

export function scanDocumentationMetadata(root = repoRoot): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const docsPath = join(root, docs_root);
  const files = [...new Bun.Glob("**/*.md").scanSync({ cwd: docsPath, dot: true })].sort();
  for (const file of files) {
    const result = checkDocumentationMetadata(readFileSync(join(docsPath, file), "utf8"));
    const prefix = join(docs_root, file);
    errors.push(...result.errors.map((error) => `${prefix}: ${error}`));
    warnings.push(...result.warnings.map((warning) => `${prefix}: ${warning}`));
  }
  return { errors, warnings };
}

if (import.meta.main) {
  const { errors, warnings } = scanDocumentationMetadata();
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  for (const error of errors) console.error(error);
  process.exitCode = Number(errors.length > 0);
}
