import * as fs from "node:fs";
import * as path from "node:path";

export type BrokenReference = { doc: string; reference: string };

const PATH_PATTERN =
  /^(?:~\/\.config\/)?([A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*(?:\.(?:md|sh|ts|toml|lua|jsonc?|ya?ml|zsh|ps1|py|js|conf|txt|plist)|\/))$/;
const FENCED_BLOCK = /^(```|~~~).*?^\1/gms;
const INLINE_CODE = /(?<!`)`([^`\n]+)`(?!`)/g;

const isDocFile = (file: string): boolean =>
  file === "AGENTS.md" ||
  file === "CLAUDE.md" ||
  ((file.startsWith("docs/") || file.startsWith(".claude/") || file.startsWith(".agents/")) && file.endsWith(".md"));

const ancestorDirs = (file: string): string[] => {
  const dirs: string[] = [];
  for (let dir = path.posix.dirname(file); dir !== "."; dir = path.posix.dirname(dir)) {
    dirs.push(dir);
  }
  return dirs;
};

/**
 * AGENTS.md・docs・.claude 内のインラインコードが指すリポジトリ内パスのうち、
 * 追跡ファイルに存在しないものを返す。別リポジトリや配下ディレクトリ基準の相対パスは、
 * 先頭がこのリポジトリの最上位名でないため対象外。
 */
export const findBrokenReferences = (root: string, trackedFiles: readonly string[]): BrokenReference[] => {
  const known = new Set<string>(trackedFiles);
  for (const file of trackedFiles) {
    for (const dir of ancestorDirs(file)) known.add(dir);
  }
  const topLevel = new Set(trackedFiles.filter((file) => file.includes("/")).map((file) => file.split("/")[0]));

  const broken: BrokenReference[] = [];
  for (const doc of trackedFiles.filter(isDocFile)) {
    const absolute = path.join(root, doc);
    if (!fs.existsSync(absolute)) continue;
    const text = fs.readFileSync(absolute, "utf8").replace(FENCED_BLOCK, " ");
    for (const match of text.matchAll(INLINE_CODE)) {
      const span = match[1];
      const target = PATH_PATTERN.exec(span)?.[1]?.replace(/\/$/, "");
      if (target === undefined || !target.includes("/")) continue;
      if (!span.startsWith("~/.config/") && !topLevel.has(target.split("/")[0])) continue;
      if (!known.has(target)) broken.push({ doc, reference: span });
    }
  }
  return broken;
};
