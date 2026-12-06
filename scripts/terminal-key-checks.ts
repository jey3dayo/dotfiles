import { TOML } from "bun";

type TerminalConfigs = { ghostty: string; rex: string; herdr: string };

const MODIFIERS = new Map([
  ["alt", "alt"],
  ["opt", "alt"],
  ["option", "alt"],
  ["ctrl", "ctrl"],
  ["control", "ctrl"],
  ["shift", "shift"],
  ["super", "super"],
  ["cmd", "super"],
  ["command", "super"],
]);
const LUA_TOKENS = new RegExp(
  [
    /--\[(=*)\[[\s\S]*?(?:\]\1\]|$)|--[^\r\n]*/,
    /(?<string>\[(?<level>=*)\[[\s\S]*?(?:\]\k<level>\]|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')/,
    /(?<numeral>0[xX](?:[\da-fA-F]+(?:\.(?!\.)[\da-fA-F]*)?|\.[\da-fA-F]+)(?:[pP][+-]?\d+)?|(?:\d+(?:\.(?!\.)\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/,
    /[A-Za-z_]\w*|\.{2,3}|\S/,
  ]
    .map((pattern) => pattern.source)
    .join("|"),
  "g",
);
const LUA_IDENTIFIER = /^[A-Za-z_]\w*$/;
const LUA_TRIGGER = /^(?:"([^"\\\r\n]+)"|'([^'\\\r\n]+)')$/;
const LUA_KEYWORDS = new Set([
  "and",
  "break",
  "do",
  "else",
  "elseif",
  "end",
  "false",
  "for",
  "function",
  "goto",
  "if",
  "in",
  "local",
  "nil",
  "not",
  "or",
  "repeat",
  "return",
  "then",
  "true",
  "until",
  "while",
]);
const LUA_STATEMENT_ENDS = new Set([")", "}", "]", ";", "end", "true", "false", "nil"]);
const LUA_SCOPE_END = new Map([
  ["function", "end"],
  ["if", "end"],
  ["do", "end"],
  ["repeat", "until"],
  ["{", "}"],
  ["(", ")"],
  ["[", "]"],
]);

const isLuaIdentifier = (value: string): boolean => LUA_IDENTIFIER.test(value) && !LUA_KEYWORDS.has(value);

const canStartLuaStatement = (previous: RegExpMatchArray | undefined): boolean => {
  if (previous === undefined) return true;
  const [value] = previous;
  return (
    LUA_STATEMENT_ENDS.has(value) ||
    previous.groups?.string !== undefined ||
    previous.groups?.numeral !== undefined ||
    isLuaIdentifier(value)
  );
};

const normalizeChord = (chord: string): string => {
  const parts = chord === "+" ? [chord] : chord.replace(/\+\+$/, "+plus").split("+");
  const modifiers: string[] = [];
  const keys: string[] = [];
  for (const part of parts) {
    const modifier = MODIFIERS.get(part.toLowerCase());
    const key = part.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
    if (modifier) modifiers.push(modifier);
    else keys.push(key === "plus" ? "+" : key);
  }
  return [...modifiers.sort(), ...keys].join("+");
};

const ghosttyBindings = (source: string, issues: string[]): Map<string, string> => {
  const active = new Map<string, string>();
  for (const line of source.split(/\r?\n/)) {
    const value = /^\s*keybind\s*=\s*(.*?)\s*$/.exec(line)?.[1]?.replace(/^"(.*)"$/, "$1");
    if (value === undefined) continue;
    if (value === "clear" || value === "") {
      active.clear();
      continue;
    }
    const match = /^(.+?)=(?![=+])(.+)$/.exec(value);
    if (!match) continue;
    const [, binding, action] = match;
    if (binding === "chain") continue;
    const trigger = binding.replace(/^(?:(?:all|global|unconsumed|performable):)+/, "");
    const normalized = trigger.split(">").map(normalizeChord).join(">");
    for (const existing of active.keys()) {
      if (existing.startsWith(`${normalized}>`) || (action !== "unbind" && normalized.startsWith(`${existing}>`))) {
        active.delete(existing);
      }
    }
    if (action === "unbind") {
      active.delete(normalized);
      continue;
    }
    const previous = active.get(normalized);
    if (previous) issues.push(`ghostty/config: duplicate trigger ${normalized} (${previous} and ${binding})`);
    active.set(normalized, binding);
  }
  return active;
};

const rexPrefixes = (source: string, issues: string[]): Set<string> => {
  const bindings = new Set<string>();
  const tokens = [...source.matchAll(LUA_TOKENS)].filter(([token]) => !token.startsWith("--"));
  const scopeEnds: string[] = [];
  for (const [index, token] of tokens.entries()) {
    const [value] = token;
    const scopeEnd = LUA_SCOPE_END.get(value);
    if (scopeEnd !== undefined) scopeEnds.push(scopeEnd);
    else if (value === scopeEnds.at(-1)) scopeEnds.pop();
    if (value !== "rex") continue;

    const previousToken = tokens[index - 1];
    const previous = previousToken?.[0];
    const next = tokens[index + 1]?.[0];
    if (previous === ".") continue;
    if (scopeEnds.at(-1) === "}" && next === "=" && (previous === "{" || previous === "," || previous === ";"))
      continue;

    const operation = tokens[index + 2]?.[0];
    const line = source.slice(0, token.index).split(/\r\n?|\n/).length;
    if (next !== "." || !isLuaIdentifier(operation ?? "") || tokens[index + 3]?.[0] !== "(") {
      issues.push(`rex/init.lua:${line}: use rex.<name>(...) for direct Rex API calls`);
      continue;
    }
    if (operation !== "bind" && operation !== "unbind") continue;
    if (scopeEnds.length !== 0) {
      issues.push(`rex/init.lua:${line}: rex.${operation} must be a top-level call`);
      continue;
    }
    if (!canStartLuaStatement(previousToken)) {
      issues.push(`rex/init.lua:${line}: rex.${operation} must be a standalone statement`);
      continue;
    }
    const literal = LUA_TRIGGER.exec(tokens[index + 4]?.[0] ?? "");
    const trigger = literal?.[1] ?? literal?.[2];
    const delimiter = tokens[index + 5]?.[0];
    if (trigger === undefined || (delimiter !== "," && delimiter !== ")")) {
      issues.push(
        `rex/init.lua:${line}: rex.${operation} trigger must be a quoted string literal without escapes in a parenthesized call`,
      );
      continue;
    }
    if (operation === "bind") bindings.add(trigger);
    else bindings.delete(trigger);
  }
  return new Set(
    [...bindings]
      .filter((trigger) => trigger.includes(">"))
      .map((trigger) => trigger.split(">")[0])
      .filter((prefix) => !prefix.includes("/"))
      .map(normalizeChord),
  );
};

const normalizeHerdrKey = (key: string): string => normalizeChord(key.replace(/\s+/g, ""));

export const findTerminalKeyCollisions = ({ ghostty, rex, herdr }: TerminalConfigs): string[] => {
  const issues: string[] = [];
  const bindings = ghosttyBindings(ghostty, issues);
  const config: unknown = TOML.parse(herdr).keys;
  const keys = config && typeof config === "object" ? config : {};
  const prefix = "prefix" in keys ? keys.prefix : undefined;
  const resize = "resize_mode" in keys ? keys.resize_mode : undefined;
  const resizeChords = (Array.isArray(resize) ? resize : [resize])
    .filter((key): key is string => typeof key === "string" && key.length > 0)
    .map(normalizeHerdrKey);
  const prefixes = rexPrefixes(rex, issues);
  if (typeof prefix !== "string" || !prefix.trim()) {
    issues.push("herdr/config.toml: [keys].prefix must be set");
    return issues;
  }
  const herdrPrefix = normalizeHerdrKey(prefix);
  if (prefixes.size !== 1 || !prefixes.has(herdrPrefix)) {
    issues.push(
      `rex/init.lua: expected sequence prefix ${herdrPrefix} from Herdr, found ${[...prefixes].join(", ") || "none"}`,
    );
  }
  for (const [trigger, binding] of bindings) {
    const firstChord = trigger.split(">")[0].replace(/(^|\+)key_([a-z])$/, "$1$2");
    if (firstChord === herdrPrefix) issues.push(`ghostty/config: ${binding} conflicts with Herdr [keys].prefix`);
    if (resizeChords.includes(firstChord))
      issues.push(`ghostty/config: ${binding} conflicts with Herdr [keys].resize_mode`);
  }
  return issues;
};
