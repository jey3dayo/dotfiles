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
  [
    "brew:neovim",
    {
      declarations: ["mise bootstrap packages: mise/config.macos.toml", "mise tools: mise/config.ci.toml"],
      reason: "CI は mise、macOS は Homebrew で Neovim を導入し、別々の環境で使うため PATH が競合しない。",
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

export function assertSingleInstallLayer(sources: Record<string, string>): void {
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
