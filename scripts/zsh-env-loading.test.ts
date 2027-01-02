#!/usr/bin/env bun

import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { repoFile, repoRoot } from "./repo-file.ts";

const zdotdir = repoFile("zsh");
const printPasswordCommand = ["print -r -- ", "${", "GOG_KEYRING_PASSWORD:-unset", "}"].join("");
const printAutosuggestStrategyCommand = [
  'print -r -- "autosuggest_strategy=',
  "${",
  "ZSH_AUTOSUGGEST_STRATEGY:-unset",
  '}"',
].join("");
const localMise = path.join(os.homedir(), ".local/bin/mise");
const homebrewMise = "/opt/homebrew/bin/mise";

describe("zsh/.zshenv", () => {
  for (const [label, flags, agent, enabled] of [
    ["ordinary", "-c", {}, false],
    ["empty markers", "-c", { CLAUDECODE: "", CODEX_THREAD_ID: "" }, false],
    ["Claude", "-c", { CLAUDECODE: "1" }, true],
    ["Codex", "-c", { CODEX_THREAD_ID: "thread" }, true],
    ["interactive", "-ic", { CLAUDECODE: "1", CODEX_THREAD_ID: "thread" }, false],
  ] as const) {
    it(`uses the expected expansion options for ${label} shells`, () => {
      const home = fs.mkdtempSync(path.join(os.tmpdir(), "zsh-options-"));
      try {
        fs.copyFileSync(path.join(zdotdir, ".zshenv"), path.join(home, ".zshenv"));
        const options = enabled
          ? "-o shwordsplit && ! -o nomatch && ! -o equals"
          : "! -o shwordsplit && -o nomatch && -o equals";
        const result = spawnSync("zsh", [flags, `[[ ${options} ]]`], {
          cwd: home,
          env: { HOME: home, ZDOTDIR: home, XDG_CONFIG_HOME: home, PATH: "/usr/bin:/bin", ...agent },
        });
        expect(result.status).toBe(0);
      } finally {
        fs.rmSync(home, { recursive: true, force: true });
      }
    });
  }

  it("loads .env.local for non-interactive shells", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "zsh-env-loading-"));
    const configHome = path.join(tempRoot, "config");
    const homeDir = path.join(tempRoot, "home");

    fs.mkdirSync(configHome, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
    fs.writeFileSync(path.join(configHome, ".env.local"), 'export GOG_KEYRING_PASSWORD="test-password"\n', "utf8");

    try {
      const result = spawnSync("zsh", ["-c", printPasswordCommand], {
        encoding: "utf8",
        env: {
          HOME: homeDir,
          XDG_CONFIG_HOME: configHome,
          ZDOTDIR: zdotdir,
          PATH: "/usr/bin:/bin",
          LOGNAME: "tester",
          USER: "tester",
        },
      });

      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe("test-password");
      expect(result.stderr.trim()).toBe("");
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("finds mise in non-interactive non-login shells", () => {
    const expectedMise = fs.existsSync(localMise) ? localMise : homebrewMise;
    if (!fs.existsSync(expectedMise)) {
      return;
    }

    const result = spawnSync("zsh", ["-c", "command -v mise"], {
      encoding: "utf8",
      env: {
        HOME: os.homedir(),
        XDG_CONFIG_HOME: repoRoot,
        ZDOTDIR: zdotdir,
        PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        LOGNAME: os.userInfo().username,
        USER: os.userInfo().username,
        SHELL: "/bin/zsh",
        TERM: "xterm-256color",
      },
    });

    expect(result.status).toBe(0);
    expect(result.stderr.trim()).toBe("");
    expect(result.stdout.trim()).toBe(expectedMise);
  });
});

// XDG_CONFIG_HOME を repoRoot へ向けるため、worktree では実 ~/.config/mise が non-global 扱いになり WARN が出る。
const withoutMiseIgnoredConfigWarnings = (stderr: string): string =>
  stderr
    .split("\n")
    .filter((line) => !/^mise WARN .* is ignored for security reasons$/.test(line))
    .join("\n")
    .trim();

describe("zsh plugin bootstrap", () => {
  it("keeps minimal interactive startup on PATH without loading Sheldon plugins", () => {
    const expectedMise = fs.existsSync(localMise) ? localMise : homebrewMise;
    if (!fs.existsSync(expectedMise)) {
      return;
    }

    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "zsh-plugin-bootstrap-"));
    const cacheHome = path.join(tempRoot, "cache");

    try {
      const result = spawnSync(
        "zsh",
        ["-lic", ["command -v zsh-benchmark", "command -v mise", "command -v abbr || true"].join("; ")],
        {
          encoding: "utf8",
          cwd: os.homedir(),
          env: {
            HOME: os.homedir(),
            XDG_CACHE_HOME: cacheHome,
            PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
            LOGNAME: os.userInfo().username,
            USER: os.userInfo().username,
            SHELL: "/bin/zsh",
            TERM: "xterm-256color",
          },
        },
      );

      expect(result.status).toBe(0);
      expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
      // login shell は実 HOME の ZDOTDIR（配置先）を読むので、checkout 位置に依存しない形で確認する
      expect(result.stdout).toMatch(/\/zsh\/bin\/zsh-benchmark$/m);
      expect(result.stdout).toContain("mise");
      expect(fs.existsSync(expectedMise)).toBe(true);
      expect(result.stdout).not.toContain("abbr");
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("loads zsh-abbr only when plugins are explicitly requested", () => {
    const result = spawnSync(
      "zsh",
      ["-lic", ["command -v abbr >/dev/null || exit 0", "command -v abbr", "abbr expand gst"].join("; ")],
      {
        encoding: "utf8",
        cwd: os.homedir(),
        env: {
          ...process.env,
          HOME: os.homedir(),
          XDG_CONFIG_HOME: repoRoot,
          ZDOTDIR: zdotdir,
          ZSH_LOAD_PLUGINS: "1",
          PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
          LOGNAME: os.userInfo().username,
          USER: os.userInfo().username,
          SHELL: "/bin/zsh",
          TERM: "xterm-256color",
        },
      },
    );

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
    if (result.stdout.trim() !== "") {
      expect(result.stdout).toContain("abbr");
      expect(result.stdout).toContain("git status -sb .");
    }
  });

  it("binds advertised fzf keys before loading the fzf integration", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "zsh-fzf-lazy-bindings-"));

    try {
      const result = spawnSync(
        "zsh",
        [
          "-lic",
          [
            'bindkey "^]"',
            'bindkey "^T"',
            'bindkey "^[c"',
            'bindkey "^gx"',
            'bindkey "^g^x"',
            'bindkey "^gh"',
            'bindkey "^gc"',
            'bindkey -M viins "^T"',
            'bindkey -M vicmd "^]"',
            `print -r -- "fzf_loaded=\${ZSH_FZF_LOADED:-unset}"`,
            'print -r -- "ssh_fn=$+functions[_zsh_fzf_ssh_widget]"',
            'print -r -- "ghq_fn=$+functions[_zsh_fzf_ghq_widget]"',
            'print -r -- "kill_fn=$+functions[_zsh_fzf_kill_widget]"',
          ].join("; "),
        ],
        {
          encoding: "utf8",
          cwd: os.homedir(),
          env: {
            ...process.env,
            HOME: os.homedir(),
            XDG_CACHE_HOME: path.join(tempRoot, "cache"),
            XDG_CONFIG_HOME: repoRoot,
            ZDOTDIR: zdotdir,
            PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
            LOGNAME: os.userInfo().username,
            USER: os.userInfo().username,
            SHELL: "/bin/zsh",
            TERM: "xterm-256color",
          },
        },
      );

      expect(result.status).toBe(0);
      expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
      expect(result.stdout).toContain('"^]" _zsh_fzf_ghq_widget');
      expect(result.stdout).toContain('"^T" _zsh_fzf_file_widget');
      expect(result.stdout).toContain('"^[c" _zsh_fzf_cd_widget');
      expect(result.stdout).toContain('"^Gx" _zsh_fzf_kill_widget');
      expect(result.stdout).toContain('"^G^X" _zsh_fzf_kill_widget');
      expect(result.stdout).toContain('"^Gh" _zsh_fzf_ssh_widget');
      expect(result.stdout).toContain('"^Gc" _zsh_fzf_cd_widget');
      // The picker widgets run without the cached fzf integration, which stays unloaded until first use.
      expect(result.stdout).toContain("fzf_loaded=unset");
      expect(result.stdout).toContain("ssh_fn=1");
      expect(result.stdout).toContain("ghq_fn=1");
      expect(result.stdout).toContain("kill_fn=1");
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("binds Ctrl-R when atuin is explicitly loaded", () => {
    const command = 'command -v atuin >/dev/null || exit 0; bindkey "^R"';
    const result = spawnSync("zsh", ["-o", "NO_BG_NICE", "-lic", command], {
      encoding: "utf8",
      cwd: os.homedir(),
      env: {
        ...process.env,
        HOME: os.homedir(),
        XDG_CONFIG_HOME: repoRoot,
        ZDOTDIR: zdotdir,
        ZSH_LOAD_ATUIN: "1",
        PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        LOGNAME: os.userInfo().username,
        USER: os.userInfo().username,
        SHELL: "/bin/zsh",
        TERM: "xterm-256color",
      },
    });

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
    if (result.stdout.trim() !== "") {
      expect(result.stdout).toContain("^R");
      expect(result.stdout).toContain("atuin");
    }
  });

  it("defines atuin search via the lazy Ctrl-R path and the single init line it filters", () => {
    const result = spawnSync(
      "zsh",
      [
        "-lic",
        [
          "command -v atuin >/dev/null || exit 0",
          'print -r -- "prepare_lines=$(atuin init zsh --disable-up-arrow | grep -c prepare-search-index)"',
          "[[ -z $ZSH_ATUIN_LOADED ]] && print -r -- __atuin_not_preloaded",
          "_zsh_load_atuin widget",
          "zle -l atuin-search && print -r -- __atuin_widget_defined",
        ].join("; "),
      ],
      {
        encoding: "utf8",
        cwd: os.homedir(),
        env: {
          ...process.env,
          HOME: os.homedir(),
          XDG_CONFIG_HOME: repoRoot,
          ZDOTDIR: zdotdir,
          ZSH_LOAD_ATUIN: "",
          ZSH_ATUIN_LOADED: "",
          PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
          LOGNAME: os.userInfo().username,
          USER: os.userInfo().username,
          SHELL: "/bin/zsh",
          TERM: "xterm-256color",
        },
      },
    );

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
    if (result.stdout.trim() !== "") {
      // The lazy path filters exactly this one init line; a change upstream means the EIO workaround needs revisiting.
      const lines = result.stdout.split("\n");
      expect(lines).toContain("__atuin_not_preloaded");
      expect(lines).toContain("prepare_lines=1");
      expect(lines).toContain("__atuin_widget_defined");
    }
  });

  it("keeps zoxide lazy z and j commands available after first use", () => {
    const result = spawnSync(
      "zsh",
      [
        "-lic",
        "command -v zoxide >/dev/null || exit 0; z . >/dev/null; z . >/dev/null; j . >/dev/null; whence -w z; whence -w j",
      ],
      {
        encoding: "utf8",
        cwd: os.homedir(),
        env: {
          ...process.env,
          HOME: os.homedir(),
          XDG_CONFIG_HOME: repoRoot,
          ZDOTDIR: zdotdir,
          PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
          LOGNAME: os.userInfo().username,
          USER: os.userInfo().username,
          SHELL: "/bin/zsh",
          TERM: "xterm-256color",
        },
      },
    );

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
    if (result.stdout.trim() !== "") {
      expect(result.stdout).toContain("z:");
      expect(result.stdout).toContain("j:");
    }
  });

  it("loads selected lightweight interactive tools", () => {
    const result = spawnSync(
      "zsh",
      [
        "-lic",
        [
          "command -v gh",
          "whence _gh",
          printAutosuggestStrategyCommand,
          'if [[ -n "$ZSH_AUTOSUGGESTIONS_LOADED" ]]; then print -r -- "__has_autosuggestions"; whence _zsh_autosuggest_start; fi',
          'if command -v zoxide >/dev/null; then print -r -- "__has_zoxide"; command -v zoxide; command -v z; alias j; fi',
          [
            'if command -v fzf >/dev/null; then print -r -- "__has_fzf"; command -v fzf',
            "whence _fzf_git_branches",
            "whence fzf-tab-complete",
            'bindkey "^]"',
            'bindkey "^T"',
            'bindkey "^[c"',
            'bindkey "^I"',
            "fi",
          ].join("; "),
        ].join("; "),
      ],
      {
        encoding: "utf8",
        cwd: os.homedir(),
        env: {
          ...process.env,
          HOME: os.homedir(),
          XDG_CONFIG_HOME: repoRoot,
          ZDOTDIR: zdotdir,
          ZSH_LOAD_FZF: "1",
          ZSH_LOAD_FZF_TAB: "1",
          ZSH_LOAD_GH: "1",
          ZSH_LOAD_GIT_WIDGETS: "1",
          ZSH_LOAD_AUTOSUGGESTIONS: "1",
          ZSH_LOAD_SYNTAX_HIGHLIGHTING: "1",
          ZSH_LOAD_ZOXIDE: "1",
          PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
          LOGNAME: os.userInfo().username,
          USER: os.userInfo().username,
          SHELL: "/bin/zsh",
          TERM: "xterm-256color",
        },
      },
    );

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
    expect(result.stdout).toContain("gh");
    expect(result.stdout).toContain("_gh");
    if (result.stdout.includes("__has_zoxide")) {
      expect(result.stdout).toContain("zoxide");
      expect(result.stdout).toContain("j=z");
    }
    if (result.stdout.includes("__has_autosuggestions")) {
      expect(result.stdout).toContain("autosuggest_strategy=history");
      expect(result.stdout).toContain("_zsh_autosuggest_start");
    }
    if (result.stdout.includes("__has_fzf")) {
      expect(result.stdout).toContain("_fzf_git_branches");
      expect(result.stdout).toContain("fzf-tab-complete");
      expect(result.stdout).toContain('"^I" fzf-tab-complete');
    }
  });

  it("binds every git widget declared in git-widgets.zsh", () => {
    // Derived from the implementation: verifies declaration -> live-shell manifestation.
    const source = fs.readFileSync(repoFile("zsh/lib/widgets/git-widgets.zsh"), "utf8");
    const widgets = new Set<string>();
    const pairs: Array<{ key: string; widget: string }> = [];

    for (const line of source.split("\n")) {
      const widgetMatch = /^\s*zle\s+-N\s+(\S+)\s*$/.exec(line);
      if (widgetMatch) {
        widgets.add(widgetMatch[1]);
      }

      const bindMatch = /^\s*_zsh_bind_keys\s+(\S+)\s+((?:'[^']+'\s*)+)$/.exec(line);
      if (bindMatch) {
        for (const keyMatch of bindMatch[2].matchAll(/'([^']+)'/g)) {
          pairs.push({ key: keyMatch[1], widget: bindMatch[1] });
        }
      }
    }

    expect(pairs.length).toBeGreaterThan(0);

    const result = spawnSync(
      "zsh",
      ["-lic", 'print -r -- "__git_widgets=$+ZSH_GIT_WIDGETS_LOADED"; bindkey -M emacs'],
      {
        encoding: "utf8",
        cwd: os.homedir(),
        env: {
          ...process.env,
          HOME: os.homedir(),
          XDG_CONFIG_HOME: repoRoot,
          ZDOTDIR: zdotdir,
          ZSH_LOAD_FZF: "1",
          ZSH_LOAD_FZF_TAB: "1",
          ZSH_LOAD_GH: "1",
          ZSH_LOAD_GIT_WIDGETS: "1",
          ZSH_LOAD_AUTOSUGGESTIONS: "1",
          ZSH_LOAD_SYNTAX_HIGHLIGHTING: "1",
          ZSH_LOAD_ZOXIDE: "1",
          PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
          LOGNAME: os.userInfo().username,
          USER: os.userInfo().username,
          SHELL: "/bin/zsh",
          TERM: "xterm-256color",
        },
      },
    );

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");

    // git-widgets.zsh bails out when fzf / fzf-git.sh are absent (CI's minimal toolset),
    // so the bindings can only be asserted where the loader actually ran.
    if (!result.stdout.includes("__git_widgets=1")) {
      return;
    }

    const dump = new Map<string, string>();
    for (const line of result.stdout.split("\n")) {
      const match = /^\s*"([^"]+)"\s+(\S+)\s*$/.exec(line);
      if (match) {
        dump.set(match[1], match[2]);
      }
    }

    const normalizeKey = (key: string): string =>
      key.replace(/\^(.)/g, (_match: string, character: string) => `^${character.toUpperCase()}`);

    const lastPairByKey = new Map<string, (typeof pairs)[number]>();
    for (const pair of pairs) {
      lastPairByKey.set(normalizeKey(pair.key), pair);
    }

    for (const pair of pairs) {
      const normalizedKey = normalizeKey(pair.key);
      if (lastPairByKey.get(normalizedKey) !== pair) {
        continue;
      }
      if (!widgets.has(pair.widget) && ![...dump.values()].includes(pair.widget)) {
        continue;
      }

      expect(dump.get(normalizedKey), `git widget binding mismatch: ${pair.key} -> ${pair.widget}`).toBe(pair.widget);
    }
  });

  it("keeps fzf.zsh keys and fzf-git relocations after git widgets load", () => {
    const expected: Record<string, string> = {
      "^gh": "_zsh_fzf_ssh_widget",
      "^g^h": "_zsh_fzf_ssh_widget",
      "^gH": "fzf-git-hashes-widget",
      "^gw": "_zsh_git_switch_widget",
      "^g^w": "_zsh_git_switch_widget",
      "^gW": "fzf-git-worktrees-widget",
      "^gc": "_zsh_fzf_cd_widget",
      "^gx": "_zsh_fzf_kill_widget",
      "^gd": "_zsh_git_diff_widget",
      "^g^d": "_zsh_git_diff_widget",
      "^T": "_zsh_fzf_file_widget",
      "^]": "_zsh_fzf_ghq_widget",
      "^[c": "_zsh_fzf_cd_widget",
    };
    const keyList = Object.keys(expected)
      .map((key) => `'${key}'`)
      .join(" ");
    const script = [
      'print -r -- "__git_widgets=$+ZSH_GIT_WIDGETS_LOADED"',
      `for m in emacs viins vicmd; do for k in ${keyList}; do print -rn -- "$m "; bindkey -M $m "$k"; done; done`,
    ].join("; ");

    const result = spawnSync("zsh", ["-lic", script], {
      encoding: "utf8",
      cwd: os.homedir(),
      env: {
        ...process.env,
        HOME: os.homedir(),
        XDG_CONFIG_HOME: repoRoot,
        ZDOTDIR: zdotdir,
        ZSH_LOAD_GIT_WIDGETS: "1",
        PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        LOGNAME: os.userInfo().username,
        USER: os.userInfo().username,
        SHELL: "/bin/zsh",
        TERM: "xterm-256color",
      },
    });

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");

    // The git widget loader bails out without fzf or fzf-git.sh, so skip where either is absent.
    if (!result.stdout.includes("__git_widgets=1")) {
      return;
    }

    const lines = result.stdout.split("\n");
    for (const keymap of ["emacs", "viins", "vicmd"]) {
      for (const [key, widget] of Object.entries(expected)) {
        // bindkey prints control keys as "^G..." and keeps the case of literal letters.
        const printedKey = key.replace(/\^([a-z])/g, (_match: string, letter: string) => `^${letter.toUpperCase()}`);
        expect(lines, `${keymap} ${key}`).toContain(`${keymap} "${printedKey}" ${widget}`);
      }
    }
  });

  it("lists SSH Host aliases from config and its includes", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "zsh-ssh-hosts-"));
    const sshDir = path.join(tempRoot, ".ssh");
    fs.mkdirSync(path.join(sshDir, "conf.d", "sp ace"), { recursive: true });
    fs.writeFileSync(
      path.join(sshDir, "config"),
      [
        "Include conf.d/*.conf",
        'Include "conf.d/sp ace/*"',
        "Include config",
        "Include ~/tilde/*",
        "Host alpha beta *.wild !neg -oProxyCommand=evil",
        "Match host gamma",
        '  Host "quoted one"',
        "Host last",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(path.join(sshDir, "conf.d", "a.conf"), "Host=included\nHost alpha", "utf8");
    fs.writeFileSync(path.join(sshDir, "conf.d", "sp ace", "b"), "Host spaced\n", "utf8");
    fs.mkdirSync(path.join(tempRoot, "tilde"));
    fs.writeFileSync(path.join(tempRoot, "tilde", "c"), "Host tilded\n", "utf8");

    try {
      const result = spawnSync("zsh", ["-fc", `source ${repoFile("zsh/lib/widgets/fzf.zsh")}; _zsh_ssh_config_hosts`], {
        encoding: "utf8",
        env: { HOME: tempRoot, PATH: "/usr/bin:/bin" },
      });

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(result.stdout.trim().split("\n").sort()).toEqual(
        ["alpha", "beta", "included", "last", "quoted one", "spaced", "tilded"].sort(),
      );
    } finally {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  it("finds Homebrew perman-aws-vault in non-interactive login shells", () => {
    const permanAwsVault = "/opt/homebrew/bin/perman-aws-vault";
    if (!fs.existsSync(permanAwsVault)) {
      return;
    }

    const result = spawnSync("zsh", ["-lc", "command -v perman-aws-vault"], {
      encoding: "utf8",
      env: {
        HOME: os.homedir(),
        PATH: "/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        LOGNAME: os.userInfo().username,
        USER: os.userInfo().username,
        SHELL: "/bin/zsh",
        TERM: "xterm-256color",
      },
    });

    expect(result.status).toBe(0);
    expect(withoutMiseIgnoredConfigWarnings(result.stderr)).toBe("");
    expect(result.stdout.trim()).toBe(permanAwsVault);
  });
});
