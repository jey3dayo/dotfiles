import { expect, test } from "bun:test";
import { assertSingleInstallLayer } from "./tool-install-layers-helpers.ts";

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
