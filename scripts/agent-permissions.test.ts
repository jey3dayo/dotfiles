#!/usr/bin/env bun

import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { repoFile } from "./repo-file.ts";

const scriptPath = repoFile("scripts", "agent-permissions.ts");
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

const policy = {
  version: 1,
  shell: {
    default: "ask",
    allow: ["pwd", "git *", "git -C * status*"],
    ask: ["git push --force *"],
    deny: ["sudo *"],
  },
};

const writeFile = (root: string, relative: string, content: object | string) => {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content));
  return target;
};

const run = (root: string, ...args: string[]) => {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: root,
      AGENT_PERMISSIONS_POLICY: join(root, "policy.json"),
      AGENT_PERMISSIONS_IMPORT_DIR: join(root, "import"),
    },
  });
  return { ...result, root };
};

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

const setup = () => {
  const root = mkdtempSync(join(tmpdir(), "agent-permissions-test-"));
  dirs.push(root);
  writeFile(root, "policy.json", policy);
  writeFile(root, ".config/opencode/opencode.json", {
    model: "test",
    permission: {
      edit: "allow",
      external_directory: { "*": "ask" },
      bash: { "*": "ask", stale: "allow" },
    },
  });
  writeFile(root, ".claude/settings.json", {
    theme: "dark",
    permissions: {
      allow: ["mcp__context7__query-docs", "Bash(stale:*)", "Skill(drawio)"],
      ask: ["Read(~/**/.env)", "Bash(stale-ask:*)"],
      deny: ["Bash(sudo:*)"],
    },
  });
  writeFile(root, ".claude-glimmer/settings.json", {
    theme: "auto",
    permissions: { allow: ["Bash(git:*)"] },
  });
  return root;
};

describe("agent-permissions.ts", () => {
  it("新形式の shell を同期し他の権限と順序を保つ", () => {
    const root = setup();
    const file = writeFile(root, ".config/opencode/opencode.json", {
      permissions: [
        { action: "edit", resource: "*", effect: "allow" },
        { action: "shell", resource: "*", effect: "ask" },
        { action: "shell", resource: "stale", effect: "allow" },
        { action: "external_directory", resource: "*", effect: "ask" },
      ],
    });
    expect(run(root, "apply").status).toBe(0);
    const result = readJson(file).permissions;
    expect(result[0]).toEqual({ action: "edit", resource: "*", effect: "allow" });
    expect(result.slice(1, -1).map((rule: { resource: string }) => rule.resource)).toEqual([
      "*",
      "pwd",
      "git *",
      "git -C * status*",
      "git push --force *",
      "sudo *",
    ]);
    expect(result.at(-1)).toEqual({ action: "external_directory", resource: "*", effect: "ask" });
    expect(run(root, "check").status).toBe(0);
    expect(run(root, "import").status).toBe(0);
  });

  it("旧形式と新形式の併用は書き込み前に拒否する", () => {
    const root = setup();
    const file = join(root, ".config/opencode/opencode.json");
    const data = readJson(file);
    data.permissions = [{ action: "shell", resource: "*", effect: "ask" }];
    writeFileSync(file, JSON.stringify(data));
    const before = readFileSync(file);
    expect(run(root, "apply").status).toBe(1);
    expect(readFileSync(file)).toEqual(before);
  });

  it.each([
    ["apply", "*"],
    ["apply", "sh?ll"],
    ["import", "*"],
    ["import", "sh?ll"],
  ])("%s は action %s を含む設定を変更せずに拒否する", (command, action) => {
    const root = setup();
    const file = writeFile(root, ".config/opencode/opencode.json", {
      permissions: [
        { action: "shell", resource: "*", effect: "ask" },
        { action, resource: "*", effect: "deny" },
        { action: "shell", resource: "pwd", effect: "allow" },
      ],
    });
    const files = [file, join(root, ".claude/settings.json"), join(root, "policy.json")];
    const before = files.map((path) => readFileSync(path));
    const result = run(root, command);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("action のワイルドカード");
    expect(files.map((path) => readFileSync(path))).toEqual(before);
    expect(existsSync(join(root, "import"))).toBe(false);
  });

  it("check は差分ありで 2、apply で反映し、再 check は 0 になる", () => {
    const root = setup();

    const check = run(root, "check");
    expect(check.status).toBe(2);
    expect(check.stdout).toMatch(/drift[ \t]+opencode/);

    const apply = run(root, "apply");
    expect(apply.status).toBe(0);

    const opencode = readJson(join(root, ".config/opencode/opencode.json"));
    expect(Object.keys(opencode.permission.bash)).toEqual([
      "*",
      "pwd",
      "git *",
      "git -C * status*",
      "git push --force *",
      "sudo *",
    ]);
    expect(opencode.permission.bash["*"]).toBe("ask");
    expect(opencode.permission.edit).toBe("allow");
    expect(opencode.permission.external_directory).toEqual({ "*": "ask" });

    const claude = readJson(join(root, ".claude/settings.json"));
    expect(claude.theme).toBe("dark");
    expect(claude.permissions.allow).toEqual([
      "Bash(pwd)",
      "Bash(git *)",
      "Bash(git -C * status*)",
      "mcp__context7__query-docs",
      "Skill(drawio)",
    ]);
    expect(claude.permissions.ask).toEqual(["Bash(git push --force *)", "Read(~/**/.env)"]);
    expect(claude.permissions.deny).toEqual(["Bash(sudo *)"]);

    const glimmer = readJson(join(root, ".claude-glimmer/settings.json"));
    expect(glimmer.theme).toBe("auto");
    expect(glimmer.permissions.allow).toEqual(["Bash(pwd)", "Bash(git *)", "Bash(git -C * status*)"]);
    expect(glimmer.permissions.ask).toEqual(["Bash(git push --force *)"]);
    expect(glimmer.permissions.deny).toEqual(["Bash(sudo *)"]);

    const recheck = run(root, "check");
    expect(recheck.status).toBe(0);
    expect(recheck.stdout).toContain("差分なし");
  }, 30_000);

  it("Claude で意味が変わる規則は全対象への書き込み前に拒否する", () => {
    const root = setup();
    const target = join(root, ".config/opencode/opencode.json");
    const before = readFileSync(target);
    writeFile(root, "policy.json", { ...policy, shell: { ...policy.shell, ask: ["git push * :*"] } });
    for (const command of ["check", "apply"]) {
      const result = run(root, command);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("git push * :*");
    }
    expect(readFileSync(target)).toEqual(before);
  });

  it("通常版がなくても Glimmer dmix の接続設定を保って同期する", () => {
    const root = setup();
    rmSync(join(root, ".claude-glimmer/settings.json"));
    const dmix = writeFile(root, ".claude-glimmer-dmix/settings.json", { env: { endpoint: "dmix" } });
    expect(run(root, "apply").status).toBe(0);
    expect(readJson(dmix).env.endpoint).toBe("dmix");
    expect(readJson(dmix).permissions.deny).toContain("Bash(sudo *)");
    expect(run(root, "check").status).toBe(0);
  });

  it("Nexus の接続設定を保って Bash ルールを同期する", () => {
    const root = setup();
    const nexusSettings = {
      env: { ANTHROPIC_BASE_URL: "https://nexus.example" },
      model: "nexus-test",
      apiKeyHelper: "test-key-helper",
    };
    const nexus = writeFile(root, ".claude-nexus/settings.json", nexusSettings);

    const check = run(root, "check");
    expect(check.status).toBe(2);
    expect(check.stdout).toMatch(/drift[ \t]+claude-nexus:/);
    expect(run(root, "apply").status).toBe(0);
    expect(readJson(nexus)).toEqual({
      ...nexusSettings,
      permissions: {
        allow: ["Bash(pwd)", "Bash(git *)", "Bash(git -C * status*)"],
        ask: ["Bash(git push --force *)"],
        deny: ["Bash(sudo *)"],
      },
    });
    expect(run(root, "check").status).toBe(0);
  }, 30_000);

  it("後勝ちの規則を並べ替えると意味が変わる場合は import で報告する", () => {
    const root = setup();
    writeFile(root, ".config/opencode/opencode.json", {
      permission: { bash: { "git *": "allow", "*": "ask" } },
    });
    expect(run(root, "import").status).toBe(0);
    expect(readJson(join(root, "import/report.json")).unconvertible).toContainEqual(
      expect.objectContaining({ tool: "opencode", rule: "*" }),
    );
  });

  it("opencode のルール順序だけの変更も drift として検出する", () => {
    const root = setup();
    expect(run(root, "apply").status).toBe(0);
    const target = join(root, ".config/opencode/opencode.json");
    const data = readJson(target);
    const entries = Object.entries(data.permission.bash);
    data.permission.bash = Object.fromEntries([...entries.slice(1), entries[0]]);
    writeFileSync(target, JSON.stringify(data));

    const check = run(root, "check");
    expect(check.status).toBe(2);
    expect(check.stdout).toMatch(/drift[ \t]+opencode/);
    expect(run(root, "apply").status).toBe(0);
    expect(Object.keys(readJson(target).permission.bash)[0]).toBe("*");
  }, 30_000);

  it("後半の対象が壊れていても、先頭の対象へ書き込まない", () => {
    const root = setup();
    const opencode = join(root, ".config/opencode/opencode.json");
    const before = readFileSync(opencode, "utf8");
    writeFile(root, ".claude/settings.json", "{broken");

    const result = run(root, "apply");
    expect(result.status).toBe(1);
    expect(readFileSync(opencode, "utf8")).toBe(before);
  }, 30_000);

  it("symlink とファイル権限を保ったまま実体を更新する", () => {
    const root = setup();
    const real = writeFile(root, ".config/glimmer-real.json", {
      theme: "auto",
      permissions: { allow: ["Bash(git:*)"] },
    });
    const link = join(root, ".claude-glimmer/settings.json");
    rmSync(link);
    symlinkSync(real, link);
    chmodSync(real, 0o600);
    const originalMode = statSync(real).mode & 0o777;

    expect(run(root, "apply").status).toBe(0);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(statSync(real).mode & 0o777).toBe(originalMode);
    expect(readJson(real).permissions.allow).toContain("Bash(git *)");
  }, 30_000);

  it("import は候補とレポートを出し、正本を書き換えず競合を保守的に解決する", () => {
    const root = setup();
    writeFile(root, "policy.json", { sentinel: true });
    writeFile(root, ".config/opencode/opencode.json", {
      permission: { bash: { "*": "ask", "git *": "allow", "git clean*": "ask" } },
    });
    writeFile(root, ".claude/settings.json", {
      permissions: {
        allow: ["Bash(git:*)", "Bash(git status *)"],
        ask: ["Bash(git push * :*)", "Bash(git clean *)"],
        deny: ["Bash(git *)"],
      },
    });
    writeFile(root, ".claude-glimmer/settings.json", {
      permissions: { allow: [] },
    });

    const result = run(root, "import");
    expect(result.status).toBe(0);
    expect(readJson(join(root, "policy.json"))).toEqual({ sentinel: true });

    const candidate = readJson(join(root, "import/policy.candidate.json"));
    expect(candidate.version).toBe(1);
    expect(candidate.shell.deny).toContain("git *");
    expect(candidate.shell.allow).not.toContain("git *");
    expect(candidate.shell.ask).toContain("git clean*");
    expect(candidate.shell.ask).toContain("git clean *");

    const report = readJson(join(root, "import/report.json"));
    expect(report.conflicts).toContainEqual(expect.objectContaining({ pattern: "git *", chosen: "deny" }));
    expect(report.unconvertible).toContainEqual(expect.objectContaining({ rule: "Bash(git push * :*)" }));
    expect(readFileSync(join(root, "import/report.md"), "utf8")).toContain("競合");
  }, 30_000);

  it("policy のスキーマ違反はエラーで書き込まない", () => {
    const root = setup();
    writeFile(root, "policy.json", {
      version: 1,
      shell: { default: "ask", allow: ["git *"], ask: ["git *"], deny: [] },
    });
    const target = join(root, ".claude/settings.json");
    const before = readFileSync(target, "utf8");
    const result = run(root, "apply");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("重複");
    expect(readFileSync(target, "utf8")).toBe(before);
  }, 30_000);
});
