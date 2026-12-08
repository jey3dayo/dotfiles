import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { repoFile, repoRoot } from "./repo-file.ts";

type Layer = "mise tools" | "mise bootstrap packages" | "Brewfile" | "npm global" | "standalone";
type Declaration = {
  layer: Layer;
  source: string;
  name: string;
  packageId: string;
  environment?: string;
  os?: string[];
  miseBackend?: string;
};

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
  ["brew:getsentry/tools/sentry-cli", "cask:sentry-cli"],
  ["brew:sentry-cli", "cask:sentry-cli"],
  ["aqua:github/copilot-cli", "cask:copilot-cli"],
  ["aqua:golangci/golangci-lint", "brew:golangci-lint"],
  ["aqua:k1LoW/git-wt", "brew:git-wt"],
  ["brew:k1low/tap/git-wt", "brew:git-wt"],
  ["brew:k1LoW/tap/git-wt", "brew:git-wt"],
  ["aqua:evilmartians/lefthook", "brew:lefthook"],
  ["github:jdx/jactionlint", "cask:jactionlint"],
  ["cask:jdx/jactionlint/jactionlint", "cask:jactionlint"],
  ["github:agavra/tuicr", "brew:tuicr"],
  ["github:yusukebe/ax", "brew:ax"],
  ["brew:yusukebe/tap/ax", "brew:ax"],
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
  ["npm:@aikidosec/safe-chain", "brew:safe-chain"],
  ["npm:@antfu/ni", "brew:ni"],
  ["npm:@dotenvx/dotenvx", "brew:dotenvx"],
  ["brew:dotenvx/brew/dotenvx", "brew:dotenvx"],
  ["npm:@earendil-works/pi-coding-agent", "brew:pi-coding-agent"],
  ["npm:@fsouza/prettierd", "brew:prettierd"],
  ["npm:@playwright/mcp", "brew:playwright-mcp"],
  ["npm:@upstash/context7-mcp", "brew:context7-mcp"],
  ["npm:agent-browser", "brew:agent-browser"],
  ["npm:agent-desktop", "brew:agent-desktop"],
  ["npm:aicommits", "brew:aicommits"],
  ["npm:aws-cdk", "brew:aws-cdk"],
  ["npm:esbuild", "brew:esbuild"],
  ["npm:eslint_d", "brew:eslint_d"],
  ["npm:greptile", "brew:greptile"],
  ["brew:greptileai/tap/greptile", "brew:greptile"],
  ["npm:markdownlint-cli2", "brew:markdownlint-cli2"],
  ["npm:npm-check-updates", "brew:npm-check-updates"],
  ["npm:typescript", "brew:typescript"],
  ["npm:typescript-language-server", "brew:typescript-language-server"],
  ["npm:vscode-langservers-extracted", "brew:vscode-langservers-extracted"],
  ["npm:zx", "brew:zx"],
  ["pipx:apm-cli", "brew:apm"],
  ["pipx:awsume", "brew:awsume"],
  ["pipx:beautysh", "brew:beautysh"],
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

const distinctMisePackages = new Map([
  ["cargo:needle-cli", "Homebrew の needle は Uber の Swift 向け依存注入フレームワーク。"],
  ["go:github.com/google/wire/cmd/wire", "Homebrew の wire cask はメッセージングアプリ。"],
  ["npm:@deepseek-ai/dsh", "Homebrew の dsh は dancer's shell。"],
  ["npm:@google/clasp", "Homebrew の clasp は clingo の別名。"],
  ["npm:neovim", "Homebrew の neovim はエディタ本体。npm パッケージは Node クライアント。"],
  ["npm:npm", "Homebrew では独立した formula・cask がなく、Node.js に同梱される。"],
  ...[
    "cargo:similarity-css",
    "cargo:similarity-ts",
    "github:github/gh-actions-lock",
    "npm:@anthropic-ai/mcpb",
    "npm:@benborla29/mcp-server-mysql",
    "npm:@bufbuild/protoc-gen-es",
    "npm:@connectrpc/protoc-gen-connect-es",
    "npm:@google/design.md",
    "npm:@jackwener/opencli",
    "npm:@modelcontextprotocol/server-filesystem",
    "npm:@sasazame/ccresume",
    "npm:@typescript-eslint/eslint-plugin",
    "npm:ccstatusline",
    "npm:dbdocs",
    "npm:difit",
    "npm:exa-mcp-server",
    "npm:markdown-link-check",
    "npm:textlint",
    "npm:textlint-rule-preset-ja-technical-writing",
    "npm:tsx",
    "npm:tuyapi",
    "npm:vscode-json-languageserver",
  ].map((coordinate): [string, string] => [
    coordinate,
    "Homebrew の公式カタログと確認した配布元の導入案内に、同一の配布がない。",
  ]),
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

const homebrewFormulaAliases = new Map([
  ["brew:kubectl", "brew:kubernetes-cli"],
  ["brew:delta", "brew:git-delta"],
]);

const environmentBySource = new Map([
  ["Brewfile", "macos"],
  ["mise/config.macos.toml", "macos"],
  ["mise/config.server-pi.toml", "server-pi"],
]);

function packageIdentity(coordinate: string): string {
  const name = coordinate
    .replace(/^brew:homebrew\/core\//, "brew:")
    .replace(/^cask:homebrew\/cask\//, "cask:")
    .replace(/^mise:/, "brew:");
  return equivalentPackages.get(coordinate) ?? equivalentPackages.get(name) ?? homebrewFormulaAliases.get(name) ?? name;
}

function declaration(layer: Layer, source: string, name: string, coordinate: string, os?: string[]): Declaration {
  const environment = environmentBySource.get(source);
  return { layer, source, name, packageId: packageIdentity(coordinate), environment, os };
}

function table(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? { ...value } : {};
}

function miseDeclarations(source: string, text: string): Declaration[] {
  const config = table(Bun.TOML.parse(text));
  const aliases = table(config.tool_alias);
  const tools = Object.entries(table(config.tools)).map(([name, value]) => {
    const alias = Object.hasOwn(aliases, name) ? aliases[name] : undefined;
    const resolved = typeof alias === "string" ? alias : name;
    const miseBackend = resolved.includes(":") ? resolved : undefined;
    const os = table(value).os;
    const platforms = Array.isArray(os) ? os.filter((item): item is string => typeof item === "string") : undefined;
    return { ...declaration("mise tools", source, name, miseBackend ?? `mise:${resolved}`, platforms), miseBackend };
  });
  const { managers, prefer } = table(table(config.settings).system_packages);
  if (managers !== undefined || prefer !== undefined) return tools;
  const packages = Object.entries(table(table(config.bootstrap).packages)).flatMap(([name, version]) => {
    if (typeof version !== "string" || (name.includes(":") && !/^brew(?:-cask)?:/.test(name))) return [];
    const coordinate = name.includes(":") ? name.replace(/^brew-cask:/, "cask:") : `brew:${name}`;
    return [declaration("mise bootstrap packages", source, name, coordinate)];
  });
  return [...tools, ...packages];
}

function brewfileDeclarations(source: string, text: string): Declaration[] {
  return Array.from(
    text.matchAll(/^[\t ]*(brew|cask)(?:[\t ]*\(\s*|[\t ]+)(["'])([\w@+./-]+)\2(?=[\t ]*(?:[,);\r\n#]|$))/gm),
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
const npmOptionsWithValue = new Set(["--prefix", "--tag"]);

function npmGlobalPackages(words: string[], initialLocation: string | undefined): string[] {
  const tokens = words.map(unquoteShellWord);
  if (tokens.some((token) => /^--(?:help|version|dry-run)(?:=|$)/.test(token))) return [];
  const packages: string[] = [];
  let install = false;
  let global: boolean | undefined;
  let location = initialLocation;
  let options = true;

  for (let index = 0; index < tokens.length; index++) {
    const arg = tokens[index];
    if (options && arg === "--") {
      options = false;
      continue;
    }
    if (options && arg.startsWith("-")) {
      const equals = arg.indexOf("=");
      const option = equals < 0 ? arg : arg.slice(0, equals);
      if (arg === "--no-global") {
        global = false;
      } else if (option === "-g" || option === "--global") {
        const next = tokens[index + 1];
        const value =
          equals >= 0 ? arg.slice(equals + 1) : next === "true" || next === "false" ? tokens[++index] : undefined;
        if (value !== undefined && value !== "true" && value !== "false") return [];
        global = value !== "false";
      } else if (option === "--location") {
        location = equals >= 0 ? arg.slice(equals + 1) : (tokens[++index] ?? "");
      } else {
        if (!npmOptionsWithValue.has(option)) return [];
        if (equals < 0) {
          const value = tokens[++index];
          if (!value || value.startsWith("-")) return [];
        }
      }
      continue;
    }
    if (!install) {
      if (!npmInstallCommands.has(arg)) return [];
      install = true;
      continue;
    }
    const name = arg.match(/^((?:@[\w.-]+\/)?[\w][\w.-]*)(?:@[^.:/@$\x60\\\r\n][^:/@$\x60\\\r\n]*)?$/)?.[1];
    if (!name || /[*?[]/.test(words[index].replace(shellQuotedParts, ""))) return [];
    packages.push(name);
  }
  if (location !== undefined && location !== "global" && location !== "user" && location !== "project") return [];
  return install && (global === true || location === "global") ? packages : [];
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

function heredocEnd(script: string, start: number, delimiter: string, stripTabs: boolean): number {
  while (start < script.length) {
    const newline = script.indexOf("\n", start);
    const end = newline < 0 ? script.length : newline;
    const line = script.slice(start, end);
    if ((stripTabs ? line.replace(/^\t+/, "") : line) === delimiter) return end + 1;
    start = end + 1;
  }
  return script.length;
}

const shellQuotedPart = /'[^']*'|"(?:[^"\\]|\\[\s\S])*"|\x60(?:[^\x60\\]|\\[\s\S])*\x60|\\[\s\S]/y;
const shellQuotedParts = new RegExp(shellQuotedPart.source, "g");
const shellWordPart = /[^\s'"\x60\\;&|<>$()]+|[$()]/y;
const shellRedirection = /(?:\d+)?(<<<|<<-|<<|<>|>>|>&|<&|>\||[<>](?!\())|&>>?/y;
const shellControlWords = new Set(["if", "then", "elif", "else", "while", "until", "do", "!"]);

function shellGroupEnd(script: string, start: number): number {
  const opening = script[start];
  const closing = opening === "[" ? "]" : ")";
  let depth = 0;
  for (let index = start; index < script.length; index++) {
    shellQuotedPart.lastIndex = index;
    if (shellQuotedPart.test(script)) index = shellQuotedPart.lastIndex - 1;
    else if (script[index] === opening) depth++;
    else if (script[index] === closing && --depth === 0) return index + 1;
  }
  return script.length;
}

function shellWordEnd(script: string, start: number): number {
  let end = start;
  while (end < script.length) {
    if (("$<>".includes(script[end]) && script[end + 1] === "(") || script.startsWith("$[", end)) {
      end = shellGroupEnd(script, end + 1);
    } else if (end === start && script.startsWith("((", end)) {
      end = shellGroupEnd(script, end);
    } else {
      shellQuotedPart.lastIndex = end;
      shellWordPart.lastIndex = end;
      if (shellQuotedPart.test(script)) end = shellQuotedPart.lastIndex;
      else if (shellWordPart.test(script)) end = shellWordPart.lastIndex;
      else break;
    }
  }
  return end;
}

function unquoteShellWord(word: string): string {
  return word.replace(
    /'([^']*)'|"((?:[^"\\]|\\[\s\S])*)"|\\([\s\S])/g,
    (_, single?: string, double?: string, escaped?: string) => {
      if (single !== undefined) return single;
      if (double !== undefined)
        return double.replace(/\\(["\\$\x60\n])/g, (_, char: string) => (char === "\n" ? "" : char));
      return escaped === "\n" ? "" : (escaped ?? "");
    },
  );
}

function* shellCommands(script: string): Generator<string[]> {
  const heredocs: { delimiter: string; stripTabs: boolean }[] = [];
  let words: string[] = [];
  let index = 0;
  while (index < script.length) {
    const char = script[index];
    if (char === "#") {
      const newline = script.indexOf("\n", index);
      index = newline < 0 ? script.length : newline;
    } else if (";&|\n".includes(char) && !(char === "&" && script[index + 1] === ">")) {
      if (words.length > 0) yield words;
      words = [];
      index++;
      if (char === "\n") {
        for (const { delimiter, stripTabs } of heredocs) {
          index = heredocEnd(script, index, delimiter, stripTabs);
        }
        heredocs.length = 0;
      }
    } else if (/\s/.test(char)) {
      index++;
    } else {
      shellRedirection.lastIndex = index;
      const redirect = shellRedirection.exec(script);
      if (redirect) {
        const operator = redirect[1];
        index = shellRedirection.lastIndex;
        while (index < script.length) {
          if (/[\t ]/.test(script[index])) index++;
          else if (script.startsWith("\\\n", index)) index += 2;
          else break;
        }
        const end = shellWordEnd(script, index);
        if ((operator === "<<" || operator === "<<-") && end > index) {
          const delimiter = script.slice(index, end).replace(/^\$(?='[^'\\]*'$)/, "");
          heredocs.push({ delimiter: unquoteShellWord(delimiter), stripTabs: operator === "<<-" });
        }
        index = end;
      } else {
        const end = shellWordEnd(script, index);
        const word = script.slice(index, end);
        if (word && word !== "\\\n") words.push(word);
        index = Math.max(index + 1, end);
      }
    }
  }
  if (words.length > 0) yield words;
}

function npmGlobalDeclarations(source: string, text: string): Declaration[] {
  const scripts = /^\.github\/workflows\/.+\.ya?ml$/.test(source) ? workflowStepCommands(text) : [text];
  return scripts.flatMap((script) => {
    return Array.from(shellCommands(script.replace(/\r\n/g, "\n"))).flatMap((words) => {
      let index = 0;
      while (shellControlWords.has(words[index])) index++;
      let location: string | undefined;
      while (/^[a-zA-Z_]\w*=/.test(words[index] ?? "")) {
        const assignment = words[index++];
        const value = assignment.match(/^npm_config_location=(.*)$/is)?.[1];
        if (value !== undefined) location = unquoteShellWord(value);
      }
      if (words[index] === "sudo") index++;
      if (unquoteShellWord(words[index] ?? "") !== "npm") return [];
      return npmGlobalPackages(words.slice(index + 1), location).map((name) =>
        declaration("npm global", source, name, `npm:${name}`),
      );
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

function describeDeclarationSource({ layer, source, os }: Declaration): string {
  const platforms = os ? ` (${[...os].sort().join(", ")})` : "";
  return `${layer}: ${source}${platforms}`;
}

function assertSingleInstallLayer(sources: Record<string, string>): void {
  const declarations = Object.entries(sources).flatMap(([source, text]) => readDeclarations(source, text));
  const unclassified = declarations.flatMap(({ source, miseBackend }) => {
    if (!miseBackend) return [];
    const reason = distinctMisePackages.get(miseBackend);
    const registered = equivalentPackages.has(miseBackend) ? reason === undefined : Boolean(reason?.trim());
    return registered ? [] : [`  ${source} (${miseBackend})`];
  });
  if (unclassified.length > 0) {
    throw new Error(
      `Homebrew との対応先、または別扱いの理由をいずれか一方に登録してください。\n${unclassified.join("\n")}`,
    );
  }
  const byPackage = Map.groupBy(declarations, ({ packageId }) => packageId);
  const violations = [];
  for (const [packageId, entries] of byPackage) {
    const overlap = entries.some(({ layer, environment }) =>
      entries.some(
        (other) => layer !== other.layer && (!environment || !other.environment || environment === other.environment),
      ),
    );
    if (!overlap) continue;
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
    name: "shared mise bootstrap and Brewfile using the same formula",
    sources: { "mise/config.toml": '[bootstrap.packages]\ngit = "latest"', Brewfile: 'brew "git"' },
    duplicate: "brew:git",
  },
  {
    name: "mise and a literal npm global install",
    sources: {
      ".mise.toml": '[tools]\n"npm:@google/clasp" = "latest"',
      "scripts/install.sh": "npm -g i @google/clasp@1.2.3",
    },
    duplicate: "npm:@google/clasp",
  },
  ...[
    "npm install --no-global --location=global tsx",
    "npm install --location global --global=false tsx",
    "NPM_CONFIG_LOCATION=global npm install --global=false tsx",
    "npm install -g 'tsx@>=4.19.0'",
    "npm install -g 'tsx@>=4.19.0 <5'",
    "npm install -g 'tsx@*'",
  ].map((command) => ({
    name: command,
    sources: { ".mise.toml": '[tools]\n"npm:tsx" = "latest"', "scripts/install.sh": command },
    duplicate: "npm:tsx",
  })),
  {
    name: "mise and a scoped npm global install with a range",
    sources: {
      ".mise.toml": '[tools]\n"npm:@google/clasp" = "latest"',
      "scripts/install.sh": "npm install -g '@google/clasp@^1'",
    },
    duplicate: "npm:@google/clasp",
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
  ).toThrow("brew:zx");
});

test("review regression: detects the npm install alias ins in a shell script", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": '[tools]\n"npm:zx" = "latest"',
      "scripts/install.sh": "npm ins --global zx",
    }),
  ).toThrow("brew:zx");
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

test.each([
  ["kubectl", "kubernetes-cli"],
  ["delta", "git-delta"],
])("#241: detects mise %s under its Homebrew formula name", (tool, formula) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev.toml": `[tools]\n${tool} = "latest"`,
      Brewfile: `brew "${formula}"`,
    }),
  ).toThrow(`複数の導入層で宣言されています。\nbrew:${formula}`);
});

test.each([
  ['"brew-cask:1password"', "cask", "1password"],
  ["fd", "brew", "fd"],
])("#241: detects bootstrap package %s in Brewfile", (key, kind, name) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.macos.toml": `[bootstrap.packages]\n${key} = "latest"`,
      Brewfile: `${kind} "${name}"`,
    }),
  ).toThrow(`複数の導入層で宣言されています。\n${kind}:${name}`);
});

test.each([
  "npm install --location=global tsx",
  "npm install --location global tsx",
  "if true; then npm install -g tsx; fi",
])("#241: detects the global install in %s", (command) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      ".github/workflows/fixture.yml": `jobs:\n  check:\n    steps:\n      - run: ${JSON.stringify(command)}`,
    }),
  ).toThrow("複数の導入層で宣言されています。\nnpm:tsx");
});

test("#241: ignores an npm install written inside a workflow heredoc", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      ".github/workflows/fixture.yml": `jobs:
  check:
    steps:
      - run: |
          cat <<'EOF'
          npm install -g tsx
          EOF`,
    }),
  ).not.toThrow();
});

test("#241: resumes scanning after an indented heredoc", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"\n"npm:zx" = "latest"',
      "scripts/install.sh": "cat <<-EOF # example\n\tnpm install -g tsx\n\tEOF\nnpm install -g zx",
    }),
  ).toThrow("複数の導入層で宣言されています。\nbrew:zx");
});

const acceptedFixtures: { name: string; sources: Record<string, string> }[] = [
  {
    name: "Pi bootstrap and macOS using the same formula",
    sources: { "mise/config.server-pi.toml": '[bootstrap.packages]\ngit = "latest"', Brewfile: 'brew "git"' },
  },
  ...[
    "npm install --global=false tsx",
    "npm install -g 'another-package@>=1'",
    "npm install -g tsx@*",
    "npm install -g tsx@.actual-package",
    "npm install -g tsx@https://example.com/pkg.tgz",
  ].map((command) => ({
    name: command,
    sources: { ".mise.toml": '[tools]\n"npm:tsx" = "latest"', "scripts/install.sh": command },
  })),
  {
    name: "a nonliteral Brewfile formula",
    sources: { Brewfile: "brew ENV.fetch('TOOL')" },
  },
  {
    name: "an unprefixed bootstrap package with a renamed coordinate",
    sources: {
      "mise/config.macos.toml": '[bootstrap.packages]\nfd = { names = { brew = "other-tool" } }',
      Brewfile: 'brew "fd"',
    },
  },
  {
    name: "a nonliteral npm location without an explicit global install",
    sources: { "scripts/install.sh": 'npm install --location="$LOCATION" tsx' },
  },
];

test.each(acceptedFixtures)("#241: accepts $name", ({ sources }) => {
  expect(() => assertSingleInstallLayer(sources)).not.toThrow();
});

test.each(['npm install --global "$TOOL"', 'npm install --global --location="$LOCATION" tsx'])(
  "#241: accepts a global npm install whose arguments cannot be checked %j",
  (script) => {
    expect(() =>
      assertSingleInstallLayer({
        "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
        "scripts/install.sh": script,
      }),
    ).not.toThrow();
  },
);

test.each([
  "NPM_CONFIG_LOGLEVEL=warn npm install --location=global tsx",
  'LABEL="with spaces" NPM_CONFIG_LOGLEVEL=warn npm install --location=global tsx',
  'NPM_CONFIG_LOCATION="global" npm install tsx',
  "if npm i -g tsx >/dev/null; then :; fi",
  'npm i >>"output log" -g < /dev/null 2>&1 tsx',
  "npm i -g tsx >$(mktemp -t logs)",
  "npm i -g tsx > >(tee logs 2>&1)",
  "bits=$((1 << 2)) npm i -g tsx",
])("#246: detects the duplicate in %s", (script) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      "scripts/install.sh": script,
    }),
  ).toThrow("複数の導入層で宣言されています。\nnpm:tsx");
});

test.each(["npm i -g tsx >/dev/null", "bits=$((1 << 2))", "((bits = (1 << 2)))"])(
  "#246: accepts %s without a duplicate",
  (script) => {
    expect(() => assertSingleInstallLayer({ "scripts/install.sh": script })).not.toThrow();
  },
);

test.each(['"windows"', '["windows", "windows/x64"]'])(
  "#246: skips unprefixed bootstrap packages restricted to %s",
  (os) => {
    expect(() =>
      assertSingleInstallLayer({
        "mise/config.macos.toml": `[bootstrap.packages]\ngit = { os = ${os} }`,
        Brewfile: 'brew "git"',
      }),
    ).not.toThrow();
  },
);

test("#246: skips bootstrap packages whose name depends on the manager", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.macos.toml":
        '[bootstrap.packages]\nfd = { os = ["windows", "macos/arm64"], names = { brew = "other-tool" } }',
      Brewfile: 'brew "other-tool"',
    }),
  ).not.toThrow();
});

test("#246: detects a Brewfile formula followed by a semicolon", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\nfd = "latest"',
      Brewfile: 'brew "fd";',
    }),
  ).toThrow("複数の導入層で宣言されています。\nbrew:fd");
});

test.each([
  '[bootstrap.packages]\n"brew-cask:1password" = { os = "linux" }',
  '[settings.system_packages]\nmanagers = ["brew"]\n[bootstrap.packages]\n"brew-cask:1password" = "latest"',
])("#246 follow-up: skips a cask restricted by bootstrap configuration %j", (config) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.macos.toml": config,
      Brewfile: 'cask "1password"',
    }),
  ).not.toThrow();
});

test.each([
  "npm i -g tsx --script-shell /bin/bash",
  "npm i -g another-package --script-shell tsx",
  "npm i -g tsx --help",
  "npm i -g tsx --version",
  "npm i -g tsx --dry-run",
  "npm i -g tsx {log}>/dev/null",
])("#246 follow-up: skips npm calls outside the supported install syntax %j", (script) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      "scripts/install.sh": script,
    }),
  ).not.toThrow();
});

test.each(["bits=$[1 << 2]\nnpm install -g zx", "cat <<$'EOF'\nnpm install -g tsx\nEOF\nnpm install -g zx"])(
  "#246 follow-up: detects only the install outside shell data in %j",
  (script) => {
    expect(() =>
      assertSingleInstallLayer({
        "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"\n"npm:zx" = "latest"',
        "scripts/install.sh": script,
      }),
    ).toThrow("複数の導入層で宣言されています。\nbrew:zx");
  },
);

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

test.each([
  ["github:yusukebe/ax", 'brew "yusukebe/tap/ax"', "brew:ax"],
  ["npm:aws-cdk", 'brew "aws-cdk"', "brew:aws-cdk"],
  ["npm:zx", 'brew "zx"', "brew:zx"],
  ["pipx:beautysh", 'brew "beautysh"', "brew:beautysh"],
  ["pipx:awsume", 'brew "awsume"', "brew:awsume"],
  ["npm:@dotenvx/dotenvx", 'brew "dotenvx/brew/dotenvx"', "brew:dotenvx"],
  ["npm:greptile", 'brew "greptileai/tap/greptile"', "brew:greptile"],
  ["npm:@playwright/mcp", 'brew "homebrew/core/playwright-mcp"', "brew:playwright-mcp"],
  ["aqua:getsentry/sentry-cli", 'brew "getsentry/tools/sentry-cli"', "cask:sentry-cli"],
  ["aqua:github/copilot-cli", 'cask "homebrew/cask/copilot-cli"', "cask:copilot-cli"],
])("final review: detects %s through its Homebrew declaration", (tool, brewfile, packageId) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/config.dev-posix.toml": `[tools]\n"${tool}" = "latest"`,
      Brewfile: brewfile,
    }),
  ).toThrow(packageId);
});

test("final review: rejects unclassified backend tools and resolved aliases without any other layer", () => {
  expect(() =>
    assertSingleInstallLayer({
      ".mise.toml":
        '[tools]\n"npm:unknown-tool" = "latest"\nunknown = "latest"\n[tool_alias]\nunknown = "github:example/unknown"',
    }),
  ).toThrow(/Homebrew[^\n]*\n[^\n]*npm:unknown-tool[^\n]*\n[^\n]*github:example\/unknown/);
});

test.each(["&&", "||", ";", "|", "\n"])("final review: detects npm global installation after %j", (separator) => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      ".github/workflows/fixture.yml": `jobs:\n  check:\n    steps:\n      - run: ${JSON.stringify(`echo Warmup ${separator} npm install -g tsx`)}`,
    }),
  ).toThrow("npm:tsx");
});

test("final review: ignores quoted or escaped separators and comments", () => {
  expect(() =>
    assertSingleInstallLayer({
      "mise/conf.d/00-tools-all.toml": '[tools]\n"npm:tsx" = "latest"',
      "scripts/install.sh": `echo '&& npm install -g tsx'
echo "before \\" || npm install -g tsx"
echo \\; npm install -g tsx
echo Warmup # then && npm install -g tsx`,
    }),
  ).not.toThrow();
});
