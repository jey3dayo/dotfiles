import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { repoFile, repoRoot } from "./repo-file.ts";

type Layer = "mise tools" | "mise bootstrap packages" | "Brewfile" | "npm global" | "standalone";
type Declaration = { layer: Layer; source: string; name: string; packageId: string; os?: string[] };

const equivalentPackages = new Map([
  ["github:cli/cli", "brew:gh"],
  ["mise:github-cli", "brew:gh"],
  ["aqua:cli/cli", "brew:gh"],
  ["asdf:bartlomiejdanek/asdf-github-cli", "brew:gh"],
  ["github:astral-sh/uv", "brew:uv"],
  ["aqua:reteps/dockerfmt", "brew:dockerfmt"],
  ["aqua:fujiwara/lambroll", "brew:lambroll"],
  ["brew:fujiwara/tap/lambroll", "brew:lambroll"],
  ["aqua:getsentry/sentry-cli", "cask:sentry-cli"],
  ["aqua:github/copilot-cli", "cask:copilot-cli"],
  ["aqua:golangci/golangci-lint", "brew:golangci-lint"],
  ["aqua:k1LoW/git-wt", "brew:git-wt"],
  ["brew:k1low/tap/git-wt", "brew:git-wt"],
  ["brew:k1LoW/tap/git-wt", "brew:git-wt"],
  ["aqua:evilmartians/lefthook", "brew:lefthook"],
  ["github:jdx/jactionlint", "cask:jactionlint"],
  ["cask:jdx/jactionlint/jactionlint", "cask:jactionlint"],
  ["github:agavra/tuicr", "brew:tuicr"],
  ["github:zenbu-labs/terminal-browser", "cask:terminal-browser"],
  ["github:pranshuparmar/witr", "brew:witr"],
  ["go:github.com/hashicorp/terraform-mcp-server/cmd/terraform-mcp-server", "brew:terraform-mcp-server"],
  ["go:golang.org/x/tools/cmd/goimports", "brew:goimports"],
  ["cargo:tree-sitter-cli", "brew:tree-sitter-cli"],
  ["cargo:bandwhich", "brew:bandwhich"],
  ["cargo:wrkflw", "brew:wrkflw"],
  ["cargo:starship", "brew:starship"],
  ["aqua:starship/starship", "brew:starship"],
  ["asdf:gr1m0h/asdf-starship", "brew:starship"],
  ["brew:herdr", "standalone:herdr"],
  ["brew:mise", "standalone:mise"],
  ["brew:opencode", "standalone:opencode"],
  ["brew:anomalyco/tap/opencode-v2", "standalone:opencode"],
  ["cask:claude-code", "standalone:claude"],
  ["cask:claude-code@latest", "standalone:claude"],
  ["cask:codex", "standalone:codex"],
  ["aqua:openai/codex", "standalone:codex"],
  ["npm:@openai/codex", "standalone:codex"],
  ["aqua:anthropics/claude-code", "standalone:claude"],
  ["http:claude", "standalone:claude"],
  ["npm:@anthropic-ai/claude-code", "standalone:claude"],
  ["npm:@opencode/cli", "standalone:opencode"],
  ["aqua:anomalyco/opencode", "standalone:opencode"],
  ["mise:agy", "standalone:agy"],
  ["mise:claude", "standalone:claude"],
  ["mise:claude-code", "standalone:claude"],
  ["mise:codex", "standalone:codex"],
  ["mise:opencode", "standalone:opencode"],
  ["mise:task", "brew:go-task"],
]);

const allowedOverlaps = new Map([
  [
    "brew:gh",
    {
      declarations: [
        "mise bootstrap packages: mise/config.macos.toml",
        "mise tools: mise/config.interactive.toml (linux, windows)",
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
  return Array.from(
    text.matchAll(/^[\t ]*(brew|cask)(?:[\t ]*\(\s*|[\t ]+)(["'])([^"'\r\n]+)\2/gm),
    ([, kind, , name]) => declaration("Brewfile", source, `${kind} ${name}`, `${kind}:${name}`),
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

const npmInstallCommands = new Set([
  "install",
  "add",
  "i",
  "in",
  "ins",
  "inst",
  "insta",
  "instal",
  "isnt",
  "isnta",
  "isntal",
  "isntall",
]);
const npmOptionsWithValue = new Set([
  "--allow-directory",
  "--allow-file",
  "--allow-git",
  "--allow-remote",
  "--allow-scripts",
  "--before",
  "--cache",
  "--cpu",
  "--globalconfig",
  "--include",
  "--install-strategy",
  "--libc",
  "--loglevel",
  "--min-release-age",
  "--min-release-age-exclude",
  "--omit",
  "--os",
  "--prefix",
  "--registry",
  "--tag",
  "--userconfig",
  "--workspace",
  "-w",
]);

function npmGlobalPackages(command: string): string[] {
  const tokens = command.match(/(?:"[^"]*"|'[^']*'|[^\s"'#;&|])+|[#;&|]/g) ?? [];
  const packages: string[] = [];
  let install = false;
  let global = false;
  let options = true;

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (/^[#;&|]$/.test(token)) break;
    const arg = token.replace(/(["'])(.*?)\1/g, "$2");
    if (options && arg === "--") {
      options = false;
      continue;
    }
    if (options && arg.startsWith("-")) {
      const equals = arg.indexOf("=");
      const option = equals < 0 ? arg : arg.slice(0, equals);
      if (option === "-g" || option === "--global" || option === "--no-global") {
        const next = tokens[index + 1];
        const value =
          equals >= 0 ? arg.slice(equals + 1) : next === "true" || next === "false" ? tokens[++index] : undefined;
        global = option !== "--no-global" && value !== "false";
      } else if (equals < 0 && npmOptionsWithValue.has(option)) {
        index++;
      }
      continue;
    }
    if (!install) {
      if (!npmInstallCommands.has(arg)) return [];
      install = true;
      continue;
    }
    const name = arg.match(/^((?:@[\w.-]+\/)?[\w][\w.-]*)(?:@[^"'\s]+)?$/)?.[1];
    if (name) packages.push(name);
  }
  return global ? packages : [];
}

function workflowStepCommands(text: string): string[] {
  const jobs = table(table(Bun.YAML.parse(text)).jobs);
  return Object.values(jobs).flatMap((job) => {
    const steps = table(job).steps;
    if (!Array.isArray(steps)) return [];
    return steps.flatMap((step) => {
      const run = table(step).run;
      return typeof run === "string" ? [run] : [];
    });
  });
}

function npmGlobalDeclarations(source: string, text: string): Declaration[] {
  const scripts = /^\.github\/workflows\/.+\.ya?ml$/.test(source) ? workflowStepCommands(text) : [text];
  return scripts.flatMap((script) => {
    const commands = script.replace(/\\\r?\n/g, " ").matchAll(/^[\t ]*(?:sudo[\t ]+)?npm[\t ]+([^\r\n]+)/gm);
    return Array.from(commands).flatMap(([, command]) =>
      npmGlobalPackages(command).map((name) => declaration("npm global", source, name, `npm:${name}`)),
    );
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

function describeDeclarationSource({ layer, source, os }: Declaration): string {
  const platforms = os ? ` (${[...os].sort().join(", ")})` : "";
  return `${layer}: ${source}${platforms}`;
}

function assertSingleInstallLayer(sources: Record<string, string>): void {
  const declarations = Object.entries(sources).flatMap(([source, text]) => readDeclarations(source, text));
  const byPackage = Map.groupBy(declarations, ({ packageId }) => packageId);
  const violations = [];
  for (const [packageId, entries] of byPackage) {
    if (new Set(entries.map(({ layer }) => layer)).size < 2) continue;
    const exception = allowedOverlaps.get(packageId);
    const declarationSources = entries.map(describeDeclarationSource).sort();
    if (exception && declarationSources.join("\n") === exception.declarations.join("\n")) continue;
    const actual = [...new Set(entries.map(describeDeclaration))].sort();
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

test.each([
  ["aqua:openai/codex", "codex"],
  ["claude-code", "claude"],
])("review regression: rejects standalone %s installed through mise", (tool, name) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev.toml": `[tools]\n"${tool}" = "latest"`,
      "mise/lib/ensure-standalone.sh": `ensure_installed ${name} "installer"`,
    }),
  ).toThrow(`standalone:${name}`);
});

test("review regression: rejects adding github-cli to the allowed gh declarations", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.macos.toml": '[bootstrap.packages]\n"brew:gh" = "latest"',
      "mise/config.interactive.toml":
        '[tools]\n"github:cli/cli" = { version = "latest", os = ["linux", "windows"] }\ngithub-cli = { version = "latest", os = ["linux", "windows"] }',
    }),
  ).toThrow("brew:gh");
});

test("review regression: accepts an equivalent gh alias in the allowed file and OS", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.macos.toml": '[bootstrap.packages]\n"brew:gh" = "latest"',
      "mise/config.interactive.toml": '[tools]\ngithub-cli = { version = "latest", os = ["windows", "linux"] }',
    }),
  ).not.toThrow();
});

test.each([
  ["plain YAML", "- name: Install zx\n        run: npm install -g zx"],
  ["quoted YAML", '- name: Install zx\n        run: "npm install -g zx"'],
  ["short YAML step", "- run: npm install -g zx"],
  [
    "folded YAML with an npm alias and option argument",
    "- run: >-\n          npm --prefix /tmp/example ins\n          --global zx",
  ],
])("review regression: detects the same npm global install in %s", (_format, step) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": '[tools]\n"npm:zx" = "latest"',
      ".github/workflows/fixture.yml": `jobs:\n  check:\n    steps:\n      ${step}\n`,
    }),
  ).toThrow("npm:zx");
});

test("review regression: detects the npm install alias ins in a shell script", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": '[tools]\n"npm:zx" = "latest"',
      "scripts/install.sh": "npm ins --global zx",
    }),
  ).toThrow("npm:zx");
});

test("review regression: ignores npm option values and YAML data outside step commands", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": '[tools]\n"npm:zx" = "latest"',
      ".github/workflows/fixture.yaml":
        "env:\n  run: npm install -g zx\njobs:\n  check:\n    steps:\n      - run: npm install -g --tag zx another-package\n      - run: npm install --global false zx",
    }),
  ).not.toThrow();
});

test.each([
  ["aqua:reteps/dockerfmt", 'brew "dockerfmt"', "brew:dockerfmt"],
  ["aqua:fujiwara/lambroll", 'brew "fujiwara/tap/lambroll"', "brew:lambroll"],
  ["aqua:getsentry/sentry-cli", 'cask "sentry-cli"', "cask:sentry-cli"],
  ["aqua:github/copilot-cli", 'cask "copilot-cli"', "cask:copilot-cli"],
  ["aqua:golangci/golangci-lint", 'brew "golangci-lint"', "brew:golangci-lint"],
  ["aqua:k1LoW/git-wt", 'brew "k1low/tap/git-wt"', "brew:git-wt"],
  ["aqua:evilmartians/lefthook", 'brew "lefthook"', "brew:lefthook"],
  ["github:astral-sh/uv", 'brew "uv"', "brew:uv"],
  ["github:jdx/jactionlint", 'cask "jdx/jactionlint/jactionlint"', "cask:jactionlint"],
  ["github:agavra/tuicr", 'brew "tuicr"', "brew:tuicr"],
  ["github:zenbu-labs/terminal-browser", 'cask "terminal-browser"', "cask:terminal-browser"],
  ["github:pranshuparmar/witr", 'brew "witr"', "brew:witr"],
  [
    "go:github.com/hashicorp/terraform-mcp-server/cmd/terraform-mcp-server",
    'brew "terraform-mcp-server"',
    "brew:terraform-mcp-server",
  ],
  ["go:golang.org/x/tools/cmd/goimports", 'brew "goimports"', "brew:goimports"],
  ["cargo:tree-sitter-cli", 'brew "tree-sitter-cli"', "brew:tree-sitter-cli"],
  ["cargo:bandwhich", 'brew "bandwhich"', "brew:bandwhich"],
  ["cargo:starship", 'brew "starship"', "brew:starship"],
  ["cargo:wrkflw", 'brew "wrkflw"', "brew:wrkflw"],
])("Homebrew backend regression: detects %s installed through Homebrew", (tool, brewfile, packageId) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": `[tools]\n"${tool}" = "latest"`,
      Brewfile: brewfile,
    }),
  ).toThrow(packageId);
});

test("Homebrew backend regression: accepts similarly named packages from different projects", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": `[tools]
"aqua:github/copilot-cli" = "latest"
"cargo:needle-cli" = "latest"
"cargo:tree-sitter-cli" = "latest"
"go:github.com/google/wire/cmd/wire" = "latest"
"github:jdx/jactionlint" = "latest"`,
      Brewfile: `brew "actionlint"
brew "copilot"
brew "needle"
brew "tree-sitter"
cask "wire"`,
    }),
  ).not.toThrow();
});

test("review regression: detects tsx installed by a short YAML step", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      ".github/workflows/fixture.yml": "jobs:\n  check:\n    steps:\n      - run: npm install -g tsx",
    }),
  ).toThrow("npm:tsx");
});

test("review regression: detects a multiline Brewfile call", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\nfd = "latest"',
      Brewfile: 'brew(\n  "fd"\n)',
    }),
  ).toThrow("brew:fd");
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
