import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { repoFile, repoRoot } from "./repo-file.ts";

type Layer = "mise tools" | "mise bootstrap packages" | "Brewfile" | "npm global" | "standalone";
type Declaration = { layer: Layer; source: string; name: string; packageId: string; os?: string[] };

const equivalentPackages = new Map([
  ["github:cli/cli", "brew:gh"],
  ["github:astral-sh/uv", "brew:uv"],
  ["brew:herdr", "standalone:herdr"],
  ["brew:mise", "standalone:mise"],
  ["brew:opencode", "standalone:opencode"],
  ["brew:anomalyco/tap/opencode-v2", "standalone:opencode"],
  ["cask:claude-code", "standalone:claude"],
  ["cask:claude-code@latest", "standalone:claude"],
  ["cask:codex", "standalone:codex"],
  ["npm:@openai/codex", "standalone:codex"],
  ["npm:@anthropic-ai/claude-code", "standalone:claude"],
  ["npm:@opencode/cli", "standalone:opencode"],
  ["aqua:anomalyco/opencode", "standalone:opencode"],
  ["mise:agy", "standalone:agy"],
  ["mise:claude", "standalone:claude"],
  ["mise:codex", "standalone:codex"],
  ["mise:opencode", "standalone:opencode"],
  ["mise:task", "brew:go-task"],
]);

const allowedOverlaps = new Map([
  [
    "brew:gh",
    {
      declarations: [
        "mise bootstrap packages: mise/config.macos.toml (brew:gh)",
        "mise tools: mise/config.interactive.toml (github:cli/cli; linux, windows)",
      ],
      reason: "macOS は GUI アプリから gh を呼べるように Homebrew で導入し、Linux と Windows は mise で導入する。",
    },
  ],
]);

function packageIdentity(coordinate: string): string {
  const name = coordinate.replace(/^brew:homebrew\/core\//, "brew:").replace(/^mise:/, "brew:");
  return equivalentPackages.get(coordinate) ?? equivalentPackages.get(name) ?? name;
}

function declaration(layer: Layer, source: string, name: string, coordinate: string, os?: string[]): Declaration {
  return { layer, source, name, packageId: packageIdentity(coordinate), os };
}

function table(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? { ...value } : {};
}

function miseDeclarations(source: string, text: string): Declaration[] {
  const config = table(Bun.TOML.parse(text));
  const aliases = table(config.tool_alias);
  const tools = Object.entries(table(config.tools)).map(([name, value]) => {
    const alias = Object.hasOwn(aliases, name) ? aliases[name] : undefined;
    const coordinate = typeof alias === "string" ? alias : name.includes(":") ? name : `mise:${name}`;
    const os = table(value).os;
    const platforms = Array.isArray(os) ? os.filter((item): item is string => typeof item === "string") : undefined;
    return declaration("mise tools", source, name, coordinate, platforms);
  });
  const packages = Object.keys(table(table(config.bootstrap).packages))
    .filter((name) => name.startsWith("brew:"))
    .map((name) => declaration("mise bootstrap packages", source, name, name));
  return [...tools, ...packages];
}

function brewfileDeclarations(source: string, text: string): Declaration[] {
  return Array.from(text.matchAll(/^[\t ]*(brew|cask)[\t ]*\(?[\t ]*(["'])([^"'\r\n]+)\2/gm), ([, kind, , name]) =>
    declaration("Brewfile", source, `${kind} ${name}`, `${kind}:${name}`),
  );
}

function standaloneDeclarations(source: string, text: string): Declaration[] {
  const windowsFunction = text.match(/^function Ensure-StandaloneCli \{\r?\n([\s\S]*?)^\}/m)?.[1] ?? "";
  const names = new Set([
    ...Array.from(text.matchAll(/^[\t ]*ensure_installed[\t ]+["']?([\w-]+)["']?[\t ]/gm), ([, name]) => name),
    ...Array.from(windowsFunction.matchAll(/\(Get-Command[\t ]+([\w-]+)[\t ]/g), ([, name]) => name),
  ]);
  if (source === "docs/setup.md" && text.includes("curl https://mise.run | sh")) names.add("mise");

  return Array.from(names, (name) => declaration("standalone", source, name, `standalone:${name}`));
}

function npmGlobalDeclarations(source: string, text: string): Declaration[] {
  const installs = text
    .replace(/\\\r?\n/g, " ")
    .matchAll(/^[\t ]*(?:run:[\t ]+)?(?:sudo[\t ]+)?npm[\t ]+([^#;&|\r\n]+)/gm);

  return Array.from(installs).flatMap(([, command]) => {
    const args = command.trim().split(/\s+/);
    const action = args.find((arg) => !arg.startsWith("-"));
    if (!action || !["install", "i", "add"].includes(action)) return [];
    if (!args.some((arg) => ["-g", "--global", "--global=true"].includes(arg))) return [];

    return args.slice(args.indexOf(action) + 1).flatMap((arg) => {
      const name = arg.match(/^(["']?)((?:@[\w.-]+\/)?[\w][\w.-]*)(?:@[^"'\s]+)?\1$/)?.[2];
      return name ? [declaration("npm global", source, name, `npm:${name}`)] : [];
    });
  });
}

function readDeclarations(source: string, text: string): Declaration[] {
  if (source === "Brewfile") return brewfileDeclarations(source, text);
  if (source.endsWith(".toml")) return miseDeclarations(source, text);
  if (source === "docs/setup.md") return standaloneDeclarations(source, text);
  const globals = npmGlobalDeclarations(source, text);
  if (["mise/lib/ensure-standalone.sh", "windows/setup.ps1"].includes(source)) {
    return [...globals, ...standaloneDeclarations(source, text)];
  }
  return globals;
}

function describeDeclaration({ layer, source, name, os }: Declaration): string {
  const platforms = os ? `; ${[...os].sort().join(", ")}` : "";
  return `${layer}: ${source} (${name}${platforms})`;
}

function assertSingleInstallLayer(sources: Record<string, string>): void {
  const declarations = Object.entries(sources).flatMap(([source, text]) => readDeclarations(source, text));
  const byPackage = Map.groupBy(declarations, ({ packageId }) => packageId);
  const violations = [];
  for (const [packageId, entries] of byPackage) {
    if (new Set(entries.map(({ layer }) => layer)).size < 2) continue;
    const actual = [...new Set(entries.map(describeDeclaration))].sort();
    const exception = allowedOverlaps.get(packageId);
    if (exception && actual.join("\n") === exception.declarations.join("\n")) continue;
    const reason = exception ? `\n  許可済みの条件: ${exception.reason}` : "";
    violations.push(`${packageId}\n  ${actual.join("\n  ")}${reason}`);
  }
  if (violations.length > 0) {
    throw new Error(`複数の導入層で宣言されています。\n${violations.join("\n")}`);
  }
}

test("declares each tracked tool in a single installation layer", () => {
  const trackedFiles = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--",
      ".mise.toml",
      "mise.toml",
      "mise/config.toml",
      "mise/config.*.toml",
      "mise/conf.d/*.toml",
      "Brewfile",
      "docs/setup.md",
      "*.sh",
      "*.zsh",
      "*.ps1",
      "zsh/.zlogin",
      "zsh/.zprofile",
      "zsh/.zshenv",
      "zsh/.zshrc",
      "bin/*",
      "zsh/bin/*",
      ".github/workflows/*.yml",
      ".github/workflows/*.yaml",
      ":(exclude,glob)**/.env*",
    ],
    { cwd: repoRoot, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean);
  const sources = Object.fromEntries(trackedFiles.map((file) => [file, readFileSync(repoFile(file), "utf8")]));
  assertSingleInstallLayer(sources);
});

const duplicateFixtures: { name: string; sources: Record<string, string>; duplicate: string }[] = [
  {
    name: "mise and a Homebrew formula",
    sources: { "mise/conf.d/00-tools-all.toml": "[tools]\nfd = 'latest'", Brewfile: 'brew "fd"' },
    duplicate: "brew:fd",
  },
  {
    name: "mise bootstrap and Brewfile using the same formula",
    sources: {
      "mise/config.macos.toml": '[bootstrap.packages]\n"brew:homebrew/core/fd" = "latest"',
      Brewfile: 'brew "fd"',
    },
    duplicate: "brew:fd",
  },
  {
    name: "mise and a literal npm global install",
    sources: {
      ".mise.toml": '[tools]\n"npm:@scope/helper" = "latest"',
      "scripts/install.sh": "npm -g i @scope/helper@1.2.3",
    },
    duplicate: "npm:@scope/helper",
  },
  {
    name: "the official standalone CLI and its Homebrew cask",
    sources: { "mise/lib/ensure-standalone.sh": 'ensure_installed codex "installer"', Brewfile: 'cask "codex"' },
    duplicate: "standalone:codex",
  },
  {
    name: "the official standalone CLI and its mise npm backend",
    sources: {
      "mise/lib/ensure-standalone.sh": 'ensure_installed codex "installer"',
      "mise/config.dev.toml": '[tools]\n"npm:@openai/codex" = "latest"',
    },
    duplicate: "standalone:codex",
  },
  {
    name: "the Windows standalone CLI and its Homebrew cask",
    sources: {
      "windows/setup.ps1":
        "function Ensure-StandaloneCli {\n  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {\n    irm installer | iex\n  }\n}",
      Brewfile: 'cask "claude-code"',
    },
    duplicate: "standalone:claude",
  },
  {
    name: "gh on macOS after mise expands its supported OS list",
    sources: {
      "mise/config.macos.toml": '[bootstrap.packages]\n"brew:gh" = "latest"',
      "mise/config.interactive.toml":
        '[tools]\n"github:cli/cli" = { version = "latest", os = ["macos", "linux", "windows"] }',
    },
    duplicate: "brew:gh",
  },
];

test.each(duplicateFixtures)("rejects duplicate declarations in $name", ({ sources, duplicate }) => {
  expect(() => assertSingleInstallLayer(sources)).toThrow(`複数の導入層で宣言されています。\n${duplicate}`);
});

test("accepts unrelated packages with the same name and declarations repeated within the same layer", () => {
  expect(() =>
    assertSingleInstallLayer({
      ".mise.toml": '[tools]\n"npm:neovim" = "latest"\ntask = "latest"',
      "mise/config.dev.toml": '[tools]\n"npm:neovim" = "1"',
      "mise/config.macos.toml": '[bootstrap.packages]\n"brew:neovim" = "latest"',
      "mise/lib/ensure-standalone.sh": 'ensure_installed example "installer"',
      "scripts/install.sh": "npm install example --global\n# npm install neovim -g\nnpm install neovim",
      Brewfile: 'brew "example"\ncask "example"\nbrew "task"',
    }),
  ).not.toThrow();
});
