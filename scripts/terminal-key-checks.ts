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

const rexPrefixes = (source: string): Set<string> => {
  const bindings = new Set<string>();
  for (const match of source.matchAll(/^\s*rex\.(bind|unbind)\s*\(\s*(["'])([^"'\n]+)\2/gm)) {
    const [, operation, , trigger] = match;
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

export const findTerminalKeyCollisions = ({ ghostty, rex, herdr }: TerminalConfigs): string[] => {
  const issues: string[] = [];
  const bindings = ghosttyBindings(ghostty, issues);
  const config: unknown = TOML.parse(herdr).keys;
  const keys = config && typeof config === "object" ? config : {};
  const prefix = "prefix" in keys ? keys.prefix : undefined;
  const resize = "resize_mode" in keys && typeof keys.resize_mode === "string" ? normalizeChord(keys.resize_mode) : "";
  const prefixes = rexPrefixes(rex);
  if (typeof prefix !== "string" || !prefix.trim()) {
    issues.push("herdr/config.toml: [keys].prefix must be set");
    return issues;
  }
  const herdrPrefix = normalizeChord(prefix);
  if (prefixes.size !== 1 || !prefixes.has(herdrPrefix)) {
    issues.push(
      `rex/init.lua: expected sequence prefix ${herdrPrefix} from Herdr, found ${[...prefixes].join(", ") || "none"}`,
    );
  }
  for (const [trigger, binding] of bindings) {
    const [firstChord] = trigger.split(">");
    if (firstChord === herdrPrefix) issues.push(`ghostty/config: ${binding} conflicts with Herdr [keys].prefix`);
    if (firstChord === resize) issues.push(`ghostty/config: ${binding} conflicts with Herdr [keys].resize_mode`);
  }
  return issues;
};
