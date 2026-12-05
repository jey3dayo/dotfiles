import * as fs from "node:fs";
import * as path from "node:path";

export type BrokenReference = { doc: string; reference: string };

const CONFIG_ROOT = "~/.config/";
const PATH_PATTERN = /^(?:~\/\.config\/)?[\p{L}\p{N}._-]+(?:\/[\p{L}\p{N}._-]+)*\/?$/u;
const INLINE_CODE = /(?<![\\`])(`+)(?!`)(.+?)(?<!`)\1(?!`)/g;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const ROOT_FILES = new Set([
  ".gitignore",
  ".gitleaks.toml",
  ".mise.toml",
  "AGENTS.md",
  "Brewfile",
  "CHANGELOG.md",
  "CLAUDE.md",
  "README.md",
]);
const NON_REPOSITORY_REFERENCES: readonly (BrokenReference & { reason: string })[] = [
  {
    doc: ".claude/rules/tools/1password.md",
    reference: "~/.config/op/",
    reason: "Git-ignored 1Password client directory",
  },
  {
    doc: ".claude/rules/tools/1password.md",
    reference: "~/.config/.env.local",
    reason: "Git-ignored local dotenv cache",
  },
  {
    doc: "docs/tools/1password.md",
    reference: "~/.config/.env.local",
    reason: "Git-ignored local dotenv cache",
  },
  {
    doc: "docs/tools/mise.md",
    reference: "conf.d/00-tools-common.toml",
    reason: "Former filename in the migration history",
  },
  {
    doc: "docs/tools/nvim.md",
    reference: "lua/config/local.lua",
    reason: "Hypothetical machine-local override file",
  },
];

const isDocFile = (file: string): boolean =>
  file === "AGENTS.md" ||
  file === "CLAUDE.md" ||
  ((file.startsWith("docs/") || file.startsWith(".claude/") || file.startsWith(".agents/")) && file.endsWith(".md"));

const toolDirectoryFor = (doc: string, dirs: ReadonlySet<string>): string | undefined => {
  const tool =
    /^(?:docs|\.claude\/rules)\/tools\/([^/]+)\.md$/.exec(doc)?.[1] ?? /^\.agents\/skills\/([^/]+)\//.exec(doc)?.[1];
  return tool && dirs.has(tool) ? tool : undefined;
};

const ancestorDirs = (file: string): string[] => {
  const dirs: string[] = [];
  for (let dir = path.posix.dirname(file); dir !== "."; dir = path.posix.dirname(dir)) {
    dirs.push(dir);
  }
  return dirs;
};

function* inlineCodeSpans(markdown: string): Generator<string> {
  let fence = "";
  for (const line of markdown.split(/\r?\n/)) {
    const marker = FENCE.exec(line);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = "";
      continue;
    }
    if (marker && !(marker[1][0] === "`" && marker[2].includes("`"))) {
      fence = marker[1];
      continue;
    }
    for (const match of line.matchAll(INLINE_CODE)) yield match[2].trim();
  }
}

const repositoryCandidates = (span: string, doc: string, known: Set<string>, dirs: Set<string>): string[] => {
  if (!PATH_PATTERN.test(span)) return [];
  const target = span.replace(/^~\/\.config\//, "").replace(/\/$/, "");
  if (span.startsWith(CONFIG_ROOT)) return [path.posix.normalize(target)];
  if (target.startsWith("./") || target.startsWith("../")) {
    return [path.posix.join(path.posix.dirname(doc), target)];
  }
  if (ROOT_FILES.has(target)) return [target];
  if (!target.includes("/") && target.endsWith(".md")) return [path.posix.join(path.posix.dirname(doc), target)];
  const [first, ...rest] = target.split("/");
  if (!rest.length && !span.endsWith("/")) return known.has(target) ? [target] : [];

  const tool = toolDirectoryFor(doc, dirs);
  if (tool && dirs.has(path.posix.join(tool, first))) return [path.posix.join(tool, target)];
  if (dirs.has(first)) return [path.posix.normalize(target)];

  const nestedDirs = [...dirs].filter((dir) => path.posix.basename(dir) === first);
  const scopedDirs = tool ? nestedDirs.filter((dir) => dir.startsWith(`${tool}/`)) : nestedDirs;
  if (tool && nestedDirs.length && !scopedDirs.length) return [path.posix.join(tool, target)];
  return scopedDirs.map((dir) => path.posix.join(dir, ...rest));
};

export const findBrokenReferences = (root: string, trackedFiles: readonly string[]): BrokenReference[] => {
  const dirs = new Set(trackedFiles.flatMap(ancestorDirs));
  const known = new Set([".", ...trackedFiles, ...dirs]);

  const broken: BrokenReference[] = [];
  for (const doc of trackedFiles.filter(isDocFile)) {
    const absolute = path.join(root, doc);
    if (!fs.existsSync(absolute)) continue;
    for (const span of inlineCodeSpans(fs.readFileSync(absolute, "utf8"))) {
      if (NON_REPOSITORY_REFERENCES.some((entry) => entry.doc === doc && entry.reference === span)) continue;
      const candidates = repositoryCandidates(span, doc, known, dirs).filter(
        (target) => target !== ".." && !target.startsWith("../"),
      );
      if (
        candidates.length &&
        !candidates.some((target) => known.has(target) && fs.existsSync(path.join(root, target)))
      ) {
        broken.push({ doc, reference: span });
      }
    }
  }
  return broken;
};
