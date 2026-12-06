import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { repoFile } from "./repo-file.ts";
import { findTerminalKeyCollisions } from "./terminal-key-checks.ts";

const ghostty = "keybind = ctrl+b>l=goto_split:right\nkeybind = ctrl+b>shift+l=resize_split:right,32\n";
const rex = 'rex.bind("ctrl+x>l", "pane.focus", { direction = "right" })\n';
const herdr = '[keys]\nprefix = "ctrl+x"\nresize_mode = "alt+r" # Global resize shortcut\n';
const configs = { ghostty, rex, herdr };

describe("terminal key collisions", () => {
  it("reports a Ghostty trigger repeated with different case or modifier spelling and order", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      ghostty: `${ghostty}keybind = control+b>L=resize_split:right,32\nkeybind = alt+ctrl+h=move_tab:-1\nkeybind = performable:control+option+h=move_tab:1`,
    });
    expect(issues).toEqual([
      expect.stringContaining("duplicate trigger ctrl+b>l"),
      expect.stringContaining("duplicate trigger alt+ctrl+h"),
    ]);
  });

  it("reports every Rex sequence prefix that differs from Herdr's", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      rex: `${rex}rex.bind(\n  'ctrl+y>c', 'client.tab.new'\n)`,
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("expected sequence prefix ctrl+x from Herdr");
    expect(issues[0]).toContain("ctrl+y");
  });

  it.each([
    ["bind", 'rex.bind(trigger, "client.tab.new")'],
    ["bind", 'rex.bind("ctrl+y" .. ">c", "client.tab.new")'],
    ["bind", 'rex.bind(make_trigger(), "client.tab.new")'],
    ["unbind", "rex.unbind(trigger)"],
  ])("requires a literal trigger for rex.%s in %s", (operation, binding) => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${rex}local trigger = "ctrl+y>c"\n${binding}\n`,
      }),
    ).toEqual([expect.stringContaining(`rex/init.lua:3: rex.${operation} trigger must be a quoted string literal`)]);
  });

  it.each([
    'local k = "ctrl+y>c"; rex["bind"](k, "client.tab.new")',
    'rex["unbind"]("ctrl+x>l")',
    "local r = rex",
    "local bind = rex.bind",
    'rex.bind "ctrl+y>c"',
  ])("requires a direct Rex API call in %s", (binding) => {
    expect(findTerminalKeyCollisions({ ...configs, rex: `${rex}${binding}\n` })).toEqual([
      expect.stringContaining("rex/init.lua:2: use rex.<name>(...)"),
    ]);
  });

  it("reports a conditional Rex unbind without dropping the mismatched prefix", () => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${rex}rex.bind("ctrl+y>c", "client.tab.new")\nif false then rex.unbind("ctrl+y>c") end\n`,
      }),
    ).toEqual([
      expect.stringContaining("rex/init.lua:3: rex.unbind must be a top-level call"),
      expect.stringContaining("found ctrl+x, ctrl+y"),
    ]);
  });

  it.each([
    'repeat break until rex.unbind("ctrl+y>c")',
    'while false and rex.unbind("ctrl+y>c") do end',
    'for i = true and 1 or rex.unbind("ctrl+y>c"), 0 do end',
    'local ignored = false and rex.unbind("ctrl+y>c")',
  ])("reports a Rex unbind used in an expression without dropping the mismatched prefix: %s", (statement) => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${rex}rex.bind("ctrl+y>c", "client.tab.new")\n${statement}\n`,
      }),
    ).toEqual([
      expect.stringContaining("rex/init.lua:3: rex.unbind must be a standalone statement"),
      expect.stringContaining("found ctrl+x, ctrl+y"),
    ]);
  });

  it.each([
    "do end",
    "local value = values[1]",
    "local value = {}",
    "local value = true;",
    "local value = true",
    "local value = false",
    "local value = nil",
    "local value = [=[rex.bind]=]",
    "local value = 42.",
    "local value = 0x1.fp10",
    "local value = default_value",
  ])("reads a standalone Rex bind after %s", (statement) => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${statement}\n${rex}`,
      }),
    ).toEqual([]);
  });

  it.each([
    ["if true then", "end"],
    ["for i = 1, 1 do", "end"],
    ["while false do", "end"],
    ["local function configure()", "end"],
    ["do", "end"],
    ["repeat", "until condition()"],
  ])("reports a Rex bind inside %s and still reads the following top-level bind", (open, close) => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${open}\n  rex.bind("ctrl+y>c", "client.tab.new")\n${close}\n${rex}`,
      }),
    ).toEqual([expect.stringContaining("rex/init.lua:2: rex.bind must be a top-level call")]);
  });

  it("ignores a top-level cfg.rex.bind call and its Rex-named field", () => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${rex}local cfg = { rex = { bind = function() end } }; cfg.rex.bind("ctrl+y>c", "client.tab.new")`,
      }),
    ).toEqual([]);
  });

  it("removes a Rex sequence when its literal trigger is unbound", () => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${rex}rex.bind("ctrl+y>c", "client.tab.new")\nrex.unbind(--[[ ignored ]]\n  'ctrl+y>c'\n)\n`,
      }),
    ).toEqual([]);
  });

  it("compares literal punctuation keys and physical key aliases", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      ghostty: [
        "keybind = ctrl++=increase_font_size:1",
        "keybind = control+plus=reset_font_size",
        "keybind = ctrl+b>KeyL=goto_split:right",
        "keybind = ctrl+b>key_l=ignore",
        "keybind = ctrl+b>l=goto_split:left",
        "keybind = ctrl+==text:=",
        "keybind = =+control=ignore",
      ].join("\n"),
    });
    expect(issues).toEqual([
      expect.stringContaining("duplicate trigger ctrl++"),
      expect.stringContaining("duplicate trigger ctrl+b>key_l"),
      expect.stringContaining("duplicate trigger ctrl+="),
    ]);
  });

  it("reports a missing Rex sequence or Herdr prefix", () => {
    expect(findTerminalKeyCollisions({ ...configs, rex: 'rex.bind("alt+r", "client.mode.enter")' })).toEqual([
      expect.stringContaining("expected sequence prefix ctrl+x from Herdr, found none"),
    ]);
    expect(findTerminalKeyCollisions({ ...configs, herdr: '[unrelated]\nprefix = "ctrl+x"' })).toEqual([
      expect.stringContaining("[keys].prefix must be set"),
    ]);
  });

  it("reports Ghostty sequences and direct bindings that take Herdr's keys", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      ghostty: `${ghostty}keybind = control+X>r=reload_config\nkeybind = option+r=new_tab`,
    });
    expect(issues).toEqual([
      expect.stringContaining("control+X>r conflicts with Herdr [keys].prefix"),
      expect.stringContaining("option+r conflicts with Herdr [keys].resize_mode"),
    ]);
  });

  it("compares Ghostty physical letters with Herdr's US-layout chords without conflating Ghostty triggers", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      ghostty: `${ghostty}keybind = ctrl+KeyX=ignore\nkeybind = alt+KeyR=ignore\nkeybind = alt+r=ignore`,
    });
    expect(issues).toEqual([
      expect.stringContaining("ctrl+KeyX conflicts with Herdr [keys].prefix"),
      expect.stringContaining("alt+KeyR conflicts with Herdr [keys].resize_mode"),
      expect.stringContaining("alt+r conflicts with Herdr [keys].resize_mode"),
    ]);
  });

  it("drops Ghostty sequences when unbinding or overwriting their leader", () => {
    const withLeader = `${ghostty}keybind = ctrl+x>r=ignore\nkeybind = alt+r>l=ignore\n`;
    expect(
      findTerminalKeyCollisions({
        ...configs,
        ghostty: `${withLeader}keybind = ctrl+x=unbind\nkeybind = alt+r=ignore`,
      }),
    ).toEqual([expect.stringContaining("alt+r conflicts with Herdr [keys].resize_mode")]);
  });

  it("detects a conflict with each Herdr resize key when configured as an array", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      herdr: '[keys]\nprefix = "ctrl+x"\nresize_mode = ["alt+r", "alt+t"]\n',
      ghostty: `${ghostty}keybind = alt+r=ignore\nkeybind = option+t=ignore`,
    });
    expect(issues).toEqual([
      expect.stringContaining("alt+r conflicts with Herdr [keys].resize_mode"),
      expect.stringContaining("option+t conflicts with Herdr [keys].resize_mode"),
    ]);
  });

  it("detects both Herdr resize key conflicts when the array entries contain spaces", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      herdr: '[keys]\nprefix = "ctrl+x"\nresize_mode = ["alt + r", "alt+t "]\n',
      ghostty: `${ghostty}keybind = alt+r=ignore\nkeybind = alt+t=ignore`,
    });
    expect(issues).toEqual([
      expect.stringContaining("alt+r conflicts with Herdr [keys].resize_mode"),
      expect.stringContaining("alt+t conflicts with Herdr [keys].resize_mode"),
    ]);
  });

  it("compares a Herdr prefix written with spaces against Rex and Ghostty", () => {
    const issues = findTerminalKeyCollisions({
      ...configs,
      herdr: '[keys]\nprefix = "ctrl + x"\nresize_mode = "alt+r"\n',
      ghostty: `${ghostty}keybind = ctrl+x>r=ignore`,
    });
    expect(issues).toEqual([expect.stringContaining("ctrl+x>r conflicts with Herdr [keys].prefix")]);
  });

  it("ignores Rex binds inside Lua long comments", () => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        rex: `${rex}--[[\nrex.bind("ctrl+y>r", "client.config.reload")\n]]\nlocal text = "--[[" --[=[\nrex.bind("ctrl+z>r", "client.config.reload")\n]=]`,
      }),
    ).toEqual([]);
  });

  it("accepts separate leaders, distinct Shift chords, disabled bindings and mode-local bindings", () => {
    expect(
      findTerminalKeyCollisions({
        ...configs,
        ghostty: `${ghostty}\n# keybind = ctrl+b>l=ignore\nkeybind = ctrl+x=unbind\nkeybind = ctrl+b>ctrl+x=new_tab`,
        rex: `${rex}rex.bind("resize/alt+r>l", "pane.resize")`,
      }),
    ).toEqual([]);
  });

  it("keeps repository terminal key assignments separate", () => {
    expect(
      findTerminalKeyCollisions({
        ghostty: readFileSync(repoFile("ghostty/config"), "utf8"),
        rex: readFileSync(repoFile("rex/init.lua"), "utf8"),
        herdr: readFileSync(repoFile("herdr/config.toml"), "utf8"),
      }),
    ).toEqual([]);
  });
});
