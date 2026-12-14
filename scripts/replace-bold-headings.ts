#!/usr/bin/env node

import * as fs from "node:fs";
import * as path from "node:path";
import { transformMarkdownLines } from "./replace-bold-headings-transform.ts";

interface ParsedArgs {
  targetPaths: string[];
  dryRun: boolean;
  verbose: boolean;
  showHelp: boolean;
}

interface FileResult {
  path: string;
  replacements: number;
  error?: Error;
}

function parseArguments(): ParsedArgs {
  const args = process.argv.slice(2);
  const result: ParsedArgs = {
    targetPaths: [],
    dryRun: false,
    verbose: false,
    showHelp: false,
  };

  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      result.showHelp = true;
    } else if (arg === "--dry-run") {
      result.dryRun = true;
    } else if (arg === "--verbose" || arg === "-v") {
      result.verbose = true;
    } else if (!arg.startsWith("-")) {
      result.targetPaths.push(arg);
    } else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }

  return result;
}

function isApmWorkspaceRoot(targetPath: string): boolean {
  return (
    fs.existsSync(path.join(targetPath, "apm.yml")) &&
    fs.existsSync(path.join(targetPath, "catalog", "skills")) &&
    fs.existsSync(path.join(targetPath, "catalog", ".apm"))
  );
}

function resolveTargetPaths(userInputs: string[]): string[] {
  const resolved =
    userInputs.length === 0 ? [process.cwd()] : userInputs.map((input) => path.resolve(process.cwd(), input));
  if (resolved.length === 1 && isApmWorkspaceRoot(resolved[0])) {
    return [path.join(resolved[0], "catalog", "skills")];
  }
  return resolved;
}

function processFile(filePath: string, dryRun: boolean, verbose: boolean): FileResult {
  try {
    const original = fs.readFileSync(filePath, "utf8");
    const eol = original.includes("\r\n") ? "\r\n" : "\n";
    const { lines, replacements: fileReplacements } = transformMarkdownLines(original.split(eol));

    if (fileReplacements > 0) {
      if (verbose) {
        console.log(`  ${filePath}: ${fileReplacements} replacement(s)`);
      }

      if (!dryRun) {
        fs.writeFileSync(filePath, lines.join(eol), "utf8");
      }
    }

    return { path: filePath, replacements: fileReplacements };
  } catch (error) {
    const fileError = error instanceof Error ? error : new Error(String(error));
    return {
      path: filePath,
      replacements: 0,
      error: fileError,
    };
  }
}

const SKIP_DIR_NAMES = new Set(["node_modules", ".worktrees", ".kiro", ".luarocks", "fisher", "tmp"]);

const SKIP_PATH_SUFFIXES = [
  path.join(".apm", "skills"),
  path.join(".claude", "skills"),
  path.join(".claude", "worktrees"),
  path.join(".codex", "skills"),
  path.join("zsh", ".zinit"),
  path.join("agents", "external"),
  // opencode は APM が配置する成果物で gitignore 済み。書き換えると catalog との drift になる。
  path.join("opencode", "skills"),
  path.join("opencode", "agents"),
  path.join("opencode", "commands"),
];

function shouldSkipDir(fullPath: string): boolean {
  const name = path.basename(fullPath);

  if (SKIP_DIR_NAMES.has(name)) return true;

  if (name === "result" || name.startsWith("result-")) return true;

  const gitPath = path.join(fullPath, ".git");
  if (fs.existsSync(gitPath) && fs.statSync(gitPath).isFile()) {
    const content = fs.readFileSync(gitPath, "utf8").trim();
    if (content.includes("/.git/modules/")) return true;
  }

  for (const suffix of SKIP_PATH_SUFFIXES) {
    if (fullPath.endsWith(path.sep + suffix)) return true;
  }

  return false;
}

function collectMarkdownFiles(targets: string[]): string[] {
  const markdownFiles = new Set<string>();

  const walk = (currentDir: string) => {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (shouldSkipDir(fullPath)) continue;
        walk(fullPath);
        continue;
      }
      if (entry.isFile() && fullPath.endsWith(".md")) {
        markdownFiles.add(fullPath);
      }
    }
  };

  for (const target of targets) {
    if (!fs.existsSync(target)) {
      console.error(`Path not found: ${target}`);
      process.exit(1);
    }

    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      if (shouldSkipDir(target)) continue;
      walk(target);
      continue;
    }

    if (stat.isFile() && target.endsWith(".md")) {
      markdownFiles.add(target);
    }
  }

  return Array.from(markdownFiles).sort();
}

function showUsage() {
  console.log(`
Usage:
  replace-bold-headings [paths...] [options]

Arguments:
  paths                   Target file/directory paths to process
                         Default: . (current directory - all markdown files under it)
                         Can specify multiple paths

Options:
  --dry-run              Check without modifying files (exit 1 if patterns remain; details with -v)
  --verbose, -v          Show detailed processing information
  --help, -h             Show this help message

Examples (run node commands from the repository root):
  # Process all markdown files in repository
  node scripts/replace-bold-headings.ts
  mise run format:markdown:bold-headings

  # In ~/.apm workspace roots, "." resolves to ./catalog/skills automatically
  replace-bold-headings .

  # Process specific directories
  node scripts/replace-bold-headings.ts .claude
  node scripts/replace-bold-headings.ts docs README.md
  mise run format:markdown:bold-headings -- docs

  # Dry run mode
  node scripts/replace-bold-headings.ts --dry-run
`);
}

function main() {
  const args = parseArguments();

  if (args.showHelp) {
    showUsage();
    process.exit(0);
  }

  const targetPaths = resolveTargetPaths(args.targetPaths);

  console.log("Target path(s):");
  for (const targetPath of targetPaths) {
    console.log(`- ${targetPath}`);
  }
  if (args.dryRun) {
    console.log("(Dry run mode - no files will be modified)");
  }

  const markdownFiles = collectMarkdownFiles(targetPaths);

  if (markdownFiles.length === 0) {
    console.log("No markdown files found.");
    process.exit(0);
  }

  const results: FileResult[] = [];
  for (const filePath of markdownFiles) {
    const result = processFile(filePath, args.dryRun, args.verbose);
    results.push(result);
  }

  const successCount = results.filter((r) => !r.error && r.replacements > 0).length;
  const errorCount = results.filter((r) => r.error).length;
  const totalReplacements = results.reduce((sum, r) => sum + r.replacements, 0);

  if (totalReplacements === 0) {
    console.log("No bold heading/label patterns found.");
  } else {
    const verb = args.dryRun ? "Found" : "Replaced";
    console.log(`${verb} ${totalReplacements} bold heading/label pattern(s) across ${successCount} file(s).`);
  }

  if (errorCount > 0) {
    console.error(`\n${errorCount} file(s) failed to process:`);
    results.forEach((r) => {
      if (r.error) {
        console.error(`  ${r.path}: ${r.error.message}`);
      }
    });
    process.exit(1);
  }

  if (args.dryRun && totalReplacements > 0) {
    console.error("Run `mise run format:markdown:bold-headings` to fix.");
    process.exit(1);
  }
}

main();
