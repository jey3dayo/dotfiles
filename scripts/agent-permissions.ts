#!/usr/bin/env bun

import {
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import * as path from "node:path";
import { repoRoot } from "./repo-file.ts";

const CATEGORIES = ["allow", "ask", "deny"] as const;
type Category = (typeof CATEGORIES)[number];
type ShellRules = Record<Category, string[]>;
type TargetKind = "opencode" | "claude";
type JsonObject = Record<string, unknown>;

type TargetSpec = {
  name: string;
  path: string;
  kind: TargetKind;
  required: boolean;
};

type SnapshotEntry = TargetSpec & {
  real: string;
  raw: Buffer;
  data: JsonObject;
  mode: number;
};

type SourceEntry = { tool: string; category: Category };
type CurrentRules = Record<Category, Set<string>>;
type Unconvertible = {
  tool: string;
  category: string;
  rule: string;
  reason: string;
};

const RANK: Record<Category, number> = { allow: 1, ask: 2, deny: 3 };

function fail(message: string): never {
  throw new Error(message);
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCategory(value: unknown): value is Category {
  return value === "allow" || value === "ask" || value === "deny";
}

function homeDir(): string {
  return process.env.HOME ?? homedir();
}

const root = repoRoot;
const policyPath = path.resolve(
  process.env.AGENT_PERMISSIONS_POLICY ?? path.join(root, "agent-permissions", "policy.json"),
);
const importDir = path.resolve(process.env.AGENT_PERMISSIONS_IMPORT_DIR ?? path.join(root, "tmp", "agent-permissions"));

function isActiveConfigRepo(): boolean {
  try {
    return realpathSync(root) === realpathSync(path.join(homeDir(), ".config"));
  } catch {
    return false;
  }
}

function targetSpecs(): TargetSpec[] {
  const home = homeDir();
  const specs: TargetSpec[] = [
    {
      name: "opencode",
      path: path.join(home, ".config", "opencode", "opencode.json"),
      kind: "opencode",
      required: true,
    },
    {
      name: "claude",
      path: path.join(home, ".claude", "settings.json"),
      kind: "claude",
      required: true,
    },
    {
      name: "claude-glimmer",
      path: path.join(home, ".claude-glimmer", "settings.json"),
      kind: "claude",
      required: false,
    },
    {
      name: "claude-glimmer-dmix",
      path: path.join(home, ".claude-glimmer-dmix", "settings.json"),
      kind: "claude",
      required: false,
    },
    {
      name: "claude-nexus",
      path: path.join(home, ".claude-nexus", "settings.json"),
      kind: "claude",
      required: false,
    },
    {
      name: "claude-qwen4",
      path: path.join(home, ".claude-qwen4", "settings.json"),
      kind: "claude",
      required: false,
    },
  ];
  if (isActiveConfigRepo()) {
    specs.push(
      {
        name: "claude-glimmer-dmix-repo",
        path: path.join(root, "claude-glimmer-dmix", "settings.json"),
        kind: "claude",
        required: true,
      },
      {
        name: "claude-qwen4-repo",
        path: path.join(root, "claude-qwen4", "settings.json"),
        kind: "claude",
        required: false,
      },
    );
  }
  return specs;
}

function parseJsonObject(text: string, label: string): JsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    fail(`${label} が JSON として読めない: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isObject(parsed)) {
    fail(`${label} のトップレベルがオブジェクトでない`);
  }
  return parsed;
}

function loadPolicy(): { defaultEffect: Category; rules: ShellRules } {
  if (!existsSync(policyPath)) {
    fail(`ポリシーが読めない: ${policyPath}`);
  }
  const data = parseJsonObject(readFileSync(policyPath, "utf8"), policyPath);
  const unknown = Object.keys(data).filter((key) => key !== "version" && key !== "shell");
  if (unknown.length > 0) {
    fail(`policy.json に未知のキーがある: ${unknown.join(", ")}`);
  }
  if (data.version !== 1) {
    fail("policy.json の version は 1 にする");
  }
  const shell = data.shell;
  if (!isObject(shell)) {
    fail("policy.json に shell オブジェクトがない");
  }
  const unknownShell = Object.keys(shell).filter(
    (key) => key !== "default" && key !== "allow" && key !== "ask" && key !== "deny",
  );
  if (unknownShell.length > 0) {
    fail(`shell に未知のキーがある: ${unknownShell.join(", ")}`);
  }
  if ((shell.default ?? "ask") !== "ask") {
    fail(`shell.default は ask のみ対応: ${String(shell.default)}`);
  }
  const rules: ShellRules = { allow: [], ask: [], deny: [] };
  const seen = new Map<string, Category>();
  for (const category of CATEGORIES) {
    const values = shell[category] ?? [];
    if (!Array.isArray(values)) {
      fail(`shell.${category} は配列にする`);
    }
    for (const pattern of values) {
      if (typeof pattern !== "string" || pattern.length === 0 || pattern !== pattern.trim()) {
        fail(`shell.${category} に空または前後空白のあるパターンがある: ${String(pattern)}`);
      }
      if (pattern === "*") {
        fail(`shell.${category} に '*' は置けない（default を使う）`);
      }
      if (pattern.endsWith(":*")) {
        fail(`shell.${category} の末尾 :* は Claude の予約構文と衝突する: ${pattern}`);
      }
      if (pattern.includes("?")) {
        fail(`shell.${category} のパターンに '?' は使えない: ${pattern}`);
      }
      const previous = seen.get(pattern);
      if (previous !== undefined) {
        fail(`パターンが重複している: '${pattern}' (${previous} / ${category})`);
      }
      seen.set(pattern, category);
      rules[category].push(pattern);
    }
  }
  return { defaultEffect: "ask", rules };
}

function renderOpencode(data: JsonObject, defaultEffect: Category, rules: ShellRules): JsonObject {
  if (Array.isArray(data.permissions)) {
    if (data.permission !== undefined) fail("opencode: permission と permissions は併用できない");
    const existing = data.permissions;
    for (const item of existing) {
      if (
        !isObject(item) ||
        typeof item.action !== "string" ||
        typeof item.resource !== "string" ||
        !isCategory(item.effect)
      ) {
        fail("opencode: permissions の規則が不正");
      }
      if (item.action.includes("*") || item.action.includes("?")) {
        fail("opencode: ワイルドカードを含む action は安全に同期できない");
      }
    }
    const generated = [{ action: "shell", resource: "*", effect: defaultEffect }];
    for (const category of CATEGORIES) {
      for (const pattern of rules[category]) generated.push({ action: "shell", resource: pattern, effect: category });
    }
    const first = existing.findIndex((item) => isObject(item) && item.action === "shell");
    const position = first < 0 ? existing.length : first;
    data.permissions = [
      ...existing.slice(0, position).filter((item) => isObject(item) && item.action !== "shell"),
      ...generated,
      ...existing.slice(position).filter((item) => isObject(item) && item.action !== "shell"),
    ];
    return data;
  }
  const permission = data.permission;
  if (!isObject(permission)) {
    fail("opencode 設定に permission オブジェクトがない");
  }
  const bash: Record<string, Category> = { "*": defaultEffect };
  for (const category of CATEGORIES) {
    for (const pattern of rules[category]) {
      bash[pattern] = category;
    }
  }
  permission.bash = bash;
  return data;
}

function renderClaude(data: JsonObject, rules: ShellRules): JsonObject {
  const existingPermissions = data.permissions ?? {};
  if (!isObject(existingPermissions)) {
    fail("Claude 設定の permissions がオブジェクトでない");
  }
  for (const category of CATEGORIES) {
    const existing = existingPermissions[category] ?? [];
    if (!Array.isArray(existing)) {
      fail(`Claude 設定の permissions.${category} が配列でない`);
    }
    const nonBash: string[] = [];
    for (const item of existing) {
      if (typeof item !== "string") {
        fail(`Claude 設定の permissions.${category} に文字列以外がある`);
      }
      if (item === "Bash" || item === "Bash(*)") {
        fail(`Claude 設定の permissions.${category} に全 Bash ルールがある: ${item}`);
      }
      if (!item.startsWith("Bash(")) {
        nonBash.push(item);
      }
    }
    const generated = rules[category].map((pattern) => `Bash(${pattern})`);
    existingPermissions[category] = [...generated, ...nonBash];
  }
  data.permissions = existingPermissions;
  return data;
}

function snapshotTargets(): SnapshotEntry[] {
  const entries: SnapshotEntry[] = [];
  const byReal = new Map<string, SnapshotEntry>();
  for (const spec of targetSpecs()) {
    if (!existsSync(spec.path)) {
      if (spec.required) {
        fail(`必須ターゲットが存在しない: ${spec.name}: ${spec.path}`);
      }
      continue;
    }
    const real = realpathSync(spec.path);
    if (byReal.has(real)) {
      continue;
    }
    const raw = readFileSync(real);
    const data = parseJsonObject(raw.toString("utf8"), spec.path);
    const entry: SnapshotEntry = {
      ...spec,
      real,
      raw,
      data,
      mode: statSync(real).mode & 0o777,
    };
    byReal.set(real, entry);
    entries.push(entry);
  }
  const qwen4 = entries.filter((entry) => entry.name.startsWith("claude-qwen4"));
  if (qwen4.length === 2 && !qwen4[0].raw.equals(qwen4[1].raw)) {
    fail(
      "claude-qwen4 の設定コピーが一致しない。先にどちらを正本にするか決める: " +
        qwen4.map((entry) => entry.path).join(", "),
    );
  }
  return entries;
}

function buildPlan(entries: SnapshotEntry[], defaultEffect: Category, rules: ShellRules) {
  const plan: Array<{ entry: SnapshotEntry; updated: JsonObject }> = [];
  for (const entry of entries) {
    const data = structuredClone(entry.data);
    const updated = entry.kind === "opencode" ? renderOpencode(data, defaultEffect, rules) : renderClaude(data, rules);
    if (JSON.stringify(updated) !== JSON.stringify(entry.data)) {
      plan.push({ entry, updated });
    }
  }
  return plan;
}

function replaceAtomic(entry: SnapshotEntry, content: Buffer, expected: Buffer): void {
  const { real: file, mode } = entry;
  const tmp = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`,
  );
  let fd: number | undefined;
  try {
    fd = openSync(tmp, "wx", mode);
    writeFileSync(fd, content);
    fsyncSync(fd);
    closeSync(fd);
    fd = undefined;
    chmodSync(tmp, mode);
    if (
      realpathSync(entry.path) !== file ||
      (statSync(file).mode & 0o777) !== mode ||
      !readFileSync(file).equals(expected)
    ) {
      fail(`並行変更を検出したため中止: ${file}`);
    }
    renameSync(tmp, file);
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        // ignore close error while cleaning up
      }
    }
    if (existsSync(tmp)) {
      try {
        unlinkSync(tmp);
      } catch {
        // ignore unlink error while cleaning up
      }
    }
  }
}

function applyPlan(plan: Array<{ entry: SnapshotEntry; updated: JsonObject }>): void {
  const backups: Array<{ entry: SnapshotEntry; content: Buffer }> = [];
  try {
    for (const { entry, updated } of plan) {
      const content = Buffer.from(`${JSON.stringify(updated, null, 2)}\n`, "utf8");
      replaceAtomic(entry, content, entry.raw);
      backups.push({ entry, content });
      console.log(`updated ${entry.name}: ${entry.path}`);
    }
  } catch (error) {
    const rollbackFailed: string[] = [];
    for (const { entry, content } of backups.reverse()) {
      try {
        replaceAtomic(entry, entry.raw, content);
      } catch {
        rollbackFailed.push(entry.real);
      }
    }
    if (rollbackFailed.length > 0) {
      fail(`apply 中に失敗し、一部のロールバックにも失敗した: ${String(error)}; ${rollbackFailed.join(", ")}`);
    }
    fail(`apply 中に失敗したため変更を元に戻した: ${String(error)}`);
  }
}

function recordSource(
  sources: Map<string, SourceEntry[]>,
  current: Map<string, CurrentRules>,
  tool: string,
  category: Category,
  pattern: string,
): void {
  const currentTool = current.get(tool);
  if (!currentTool) {
    fail(`取り込み元が未登録: ${tool}`);
  }
  currentTool[category].add(pattern);
  const entries = sources.get(pattern) ?? [];
  if (!entries.some((entry) => entry.tool === tool && entry.category === category)) {
    entries.push({ tool, category });
  }
  sources.set(pattern, entries);
}

function parseOpencode(
  data: JsonObject,
  tool: string,
  sources: Map<string, SourceEntry[]>,
  current: Map<string, CurrentRules>,
  unconvertible: Unconvertible[],
): string {
  let entries: Array<[string, unknown]>;
  if (Array.isArray(data.permissions)) {
    if (data.permission !== undefined) fail(`${tool}: permission と permissions は併用できない`);
    entries = [];
    for (const item of data.permissions) {
      if (
        !isObject(item) ||
        typeof item.action !== "string" ||
        typeof item.resource !== "string" ||
        !isCategory(item.effect)
      ) {
        fail(`${tool}: permissions の規則が不正`);
      }
      if (item.action.includes("*") || item.action.includes("?")) {
        fail(`${tool}: ワイルドカードを含む action は安全に取り込めない`);
      }
      if (item.action === "shell") entries.push([item.resource, item.effect]);
    }
  } else {
    const permission = data.permission;
    if (!isObject(permission)) fail(`${tool}: permission オブジェクトがない`);
    if (!isObject(permission.bash)) fail(`${tool}: permission.bash がない`);
    entries = Object.entries(permission.bash);
  }
  let defaultEffect = "ask";
  let highestRank = -1;
  for (const [pattern, effect] of entries) {
    if (!isCategory(effect)) {
      fail(`${tool}: permission.bash の値が不正: '${pattern}' -> ${String(effect)}`);
    }
    const rank = pattern === "*" ? 0 : RANK[effect];
    if (rank < highestRank) {
      unconvertible.push({
        tool,
        category: effect,
        rule: pattern,
        reason: "共通の規則順に並べ替えると優先順位が変わる可能性がある",
      });
    }
    highestRank = Math.max(highestRank, rank);
    if (pattern === "*") {
      defaultEffect = effect;
      continue;
    }
    if (pattern.endsWith(":*")) {
      unconvertible.push({ tool, category: effect, rule: pattern, reason: "末尾 :* が Claude の予約構文と衝突する" });
      continue;
    }
    if (pattern.includes("?")) {
      unconvertible.push({
        tool,
        category: effect,
        rule: pattern,
        reason: "OpenCode の ? ワイルドカードは共通文法に含めない",
      });
      continue;
    }
    recordSource(sources, current, tool, effect, pattern);
  }
  if (defaultEffect !== "ask") {
    fail(`${tool}: default が ask 以外には未対応: '${defaultEffect}'`);
  }
  return defaultEffect;
}

function parseClaude(
  data: JsonObject,
  tool: string,
  sources: Map<string, SourceEntry[]>,
  current: Map<string, CurrentRules>,
  unconvertible: Unconvertible[],
): void {
  const permissions = data.permissions ?? {};
  if (!isObject(permissions)) {
    fail(`${tool}: permissions がオブジェクトでない`);
  }
  for (const category of CATEGORIES) {
    const values = permissions[category] ?? [];
    if (!Array.isArray(values)) {
      fail(`${tool}: permissions.${category} が配列でない`);
    }
    for (const item of values) {
      if (typeof item !== "string") {
        fail(`${tool}: permissions.${category} に文字列以外がある`);
      }
      if (item === "Bash" || item === "Bash(*)") {
        unconvertible.push({
          tool,
          category,
          rule: item,
          reason: "全 Bash ルールは shell ポリシーへ変換できない",
        });
        continue;
      }
      if (!(item.startsWith("Bash(") && item.endsWith(")"))) {
        continue;
      }
      const inner = item.slice(5, -1);
      if (inner === "*") {
        unconvertible.push({
          tool,
          category,
          rule: item,
          reason: "全 Bash ルールは shell ポリシーへ変換できない",
        });
        continue;
      }
      let pattern: string;
      if (inner.endsWith(":*")) {
        const prefix = inner.slice(0, -2);
        if (prefix.endsWith(" ")) {
          unconvertible.push({
            tool,
            category,
            rule: item,
            reason: "末尾 :* が Claude の予約構文と衝突する",
          });
          continue;
        }
        pattern = `${prefix} *`;
      } else {
        pattern = inner;
      }
      if (pattern.includes("?")) {
        unconvertible.push({
          tool,
          category,
          rule: item,
          reason: "? ワイルドカードは共通文法に含めない",
        });
        continue;
      }
      recordSource(sources, current, tool, category, pattern);
    }
  }
}

function runImport(): number {
  let specs = targetSpecs().filter((spec) => existsSync(spec.path));
  if (specs.length === 0) {
    fail("取り込み対象の設定ファイルが1つもない");
  }
  const qwen4 = specs.filter((spec) => spec.name.startsWith("claude-qwen4"));
  if (qwen4.length === 2) {
    const raw0 = readFileSync(qwen4[0].path);
    const raw1 = readFileSync(qwen4[1].path);
    if (!raw0.equals(raw1)) {
      fail(
        "claude-qwen4 の設定コピーが一致しない。先にどちらを正本にするか決める: " +
          qwen4.map((spec) => spec.path).join(", "),
      );
    }
    specs = specs.filter((spec) => spec !== qwen4[1]);
  }

  const sources = new Map<string, SourceEntry[]>();
  const current = new Map<string, CurrentRules>();
  for (const spec of specs) {
    current.set(spec.name, {
      allow: new Set(),
      ask: new Set(),
      deny: new Set(),
    });
  }
  const unconvertible: Unconvertible[] = [];
  for (const spec of specs) {
    const data = parseJsonObject(readFileSync(spec.path, "utf8"), spec.path);
    if (spec.kind === "opencode") {
      parseOpencode(data, spec.name, sources, current, unconvertible);
    } else {
      parseClaude(data, spec.name, sources, current, unconvertible);
    }
  }

  const shell: ShellRules = { allow: [], ask: [], deny: [] };
  const conflicts: Array<{ pattern: string; chosen: Category; sources: SourceEntry[] }> = [];
  for (const [pattern, entries] of sources) {
    const categories = [...new Set(entries.map((entry) => entry.category))];
    const chosen = categories.reduce((best, category) => (RANK[category] > RANK[best] ? category : best));
    if (categories.length > 1) {
      conflicts.push({ pattern, chosen, sources: entries });
    }
    shell[chosen].push(pattern);
  }

  const broadening: Record<string, Record<Category, string[]>> = {};
  for (const spec of specs) {
    const currentTool = current.get(spec.name);
    if (!currentTool) {
      fail(`取り込み元が未登録: ${spec.name}`);
    }
    broadening[spec.name] = { allow: [], ask: [], deny: [] };
    for (const category of CATEGORIES) {
      broadening[spec.name][category] = shell[category].filter((pattern) => !currentTool[category].has(pattern));
    }
  }

  mkdirSync(importDir, { recursive: true });
  const candidatePath = path.join(importDir, "policy.candidate.json");
  const reportPath = path.join(importDir, "report.json");
  const reportMdPath = path.join(importDir, "report.md");
  const candidate = { version: 1, shell };
  writeFileSync(candidatePath, `${JSON.stringify(candidate, null, 2)}\n`);
  const report = {
    sources_read: specs.map((spec) => spec.name),
    candidate_counts: {
      allow: shell.allow.length,
      ask: shell.ask.length,
      deny: shell.deny.length,
    },
    conflicts,
    unconvertible,
    broadening,
    sources: Object.fromEntries(sources),
  };
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

  const lines = [
    "# Agent permissions import report",
    "",
    "## 読み取り元",
    ...specs.map((spec) => `- ${spec.name}: \`${spec.path}\``),
    "",
    "## 候補件数",
    ...CATEGORIES.map((category) => `- ${category}: ${shell[category].length}`),
    "",
    "## 競合",
  ];
  if (conflicts.length > 0) {
    for (const conflict of conflicts) {
      lines.push(
        `- \`${conflict.pattern}\` → ${conflict.chosen} ` +
          conflict.sources.map((source) => `${source.tool}:${source.category}`).join(", "),
      );
    }
  } else {
    lines.push("- なし");
  }
  lines.push("", "## 変換不能・要確認");
  if (unconvertible.length > 0) {
    for (const item of unconvertible) {
      lines.push(`- ${item.tool}:${item.category} \`${item.rule}\` — ${item.reason}`);
    }
  } else {
    lines.push("- なし");
  }
  lines.push("", "## 許可拡大（カテゴリ別の新規パターン数）");
  for (const [tool, cats] of Object.entries(broadening)) {
    lines.push(`- ${tool}: ${CATEGORIES.map((category) => `${category}=${cats[category].length}`).join(", ")}`);
  }
  writeFileSync(reportMdPath, `${lines.join("\n")}\n`);

  console.log(`import: ${candidatePath}`);
  console.log(`report: ${reportMdPath}`);
  console.log(`counts: ${CATEGORIES.map((category) => `${category}=${shell[category].length}`).join(", ")}`);
  console.log(`conflicts=${conflicts.length} unconvertible=${unconvertible.length}`);
  for (const [tool, cats] of Object.entries(broadening)) {
    console.log(
      `  broaden ${tool}: ${CATEGORIES.map((category) => `${category}=+${cats[category].length}`).join(", ")}`,
    );
  }
  return 0;
}

function runSync(apply: boolean): number {
  const { defaultEffect, rules } = loadPolicy();
  const entries = snapshotTargets();
  const plan = buildPlan(entries, defaultEffect, rules);
  console.log(`policy: ${policyPath}`);
  const planned = new Set(plan.map(({ entry }) => entry.name));
  for (const entry of entries) {
    const state = planned.has(entry.name) ? "drift  " : "ok     ";
    console.log(`${state} ${entry.name}: ${entry.path}`);
  }
  if (!apply) {
    console.log(plan.length > 0 ? "check: 差分あり（mise run permissions:apply で更新）" : "check: 差分なし");
    return plan.length > 0 ? 2 : 0;
  }
  applyPlan(plan);
  console.log(plan.length > 0 ? "apply: 完了" : "apply: 変更なし");
  return 0;
}

function main(): number {
  const command = process.argv[2] ?? "check";
  if (command === "import") {
    return runImport();
  }
  if (command === "check") {
    return runSync(false);
  }
  if (command === "apply") {
    return runSync(true);
  }
  fail(`不明なコマンド: ${command} (import / check / apply)`);
}

try {
  process.exit(main());
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
