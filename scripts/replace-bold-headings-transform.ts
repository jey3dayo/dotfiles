interface FenceState {
  inFence: boolean;
  fenceChar: string;
  fenceLen: number;
}

interface LineTransformResult {
  line: string;
  replaced: boolean;
}

type LineTransform = LineTransformResult | null;

const fenceOpen = /^\s*(`{3,}|~{3,})/;
const tableRow = /^\s*\|/;
const tableSeparator = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/;
const boldInCell = /\*\*([^*]+)\*\*/g;
const boldOnlyHeading = /^(\s*)\*\*([^*][\s\S]*?)\*\*\s*$/;
const boldLabelWithSuffix = /^(\s*)\*\*([^*]+)\*\*\s*([(:].*)?$/;
const boldLabelColonInside = /^(\s*)\*\*([^*]+?):\*\*\s+(.+)$/;
const boldListLabel = /^(\s*(?:\d+\.|[-*+])\s+)\*\*([^*][\s\S]*?)\*\*(.*)?$/;
const parenOnlySuffix = /^\s*\([^)]+\)\s*:?\s*$/;

function handleFenceLine(line: string, state: FenceState): string | null {
  const fenceMatch = line.match(fenceOpen);
  if (!fenceMatch) return null;

  const marker = fenceMatch[1];
  const char = marker[0];
  const len = marker.length;

  if (!state.inFence) {
    state.inFence = true;
    state.fenceChar = char;
    state.fenceLen = len;
  } else if (char === state.fenceChar && len >= state.fenceLen) {
    state.inFence = false;
    state.fenceChar = "";
    state.fenceLen = 0;
  }

  return line;
}

function transformTableRow(line: string): LineTransform {
  if (!tableRow.test(line) || tableSeparator.test(line)) return null;

  const replaced = line.replace(boldInCell, "$1");
  if (replaced === line) return { line, replaced: false };
  return { line: replaced, replaced: true };
}

function transformListLabel(line: string): LineTransform {
  const match = line.match(boldListLabel);
  if (!match) return null;

  const prefix = match[1];
  const text = match[2];
  const suffix = match[3] ?? "";

  if (text.includes("**") || suffix.includes("**")) return { line, replaced: false };
  return { line: `${prefix}${text}${suffix}`, replaced: true };
}

function transformColonInsideLabel(line: string): LineTransform {
  const match = line.match(boldLabelColonInside);
  if (!match) return null;

  const indent = match[1];
  const text = match[2];
  const content = match[3];

  return { line: `${indent}${text}: ${content}`, replaced: true };
}

function transformBoldLabelWithSuffix(line: string): LineTransform {
  const match = line.match(boldLabelWithSuffix);
  if (!match?.[3]) return null;

  const indent = match[1];
  const text = match[2].trim();
  const suffix = match[3];

  if (parenOnlySuffix.test(suffix)) {
    const cleanSuffix = suffix.replace(/:\s*$/, "").trim();
    return { line: `${indent}#### ${text} ${cleanSuffix}`, replaced: true };
  }

  const colonMatch = suffix.match(/:\s*(.+)/);
  if (colonMatch?.[1].trim()) {
    return { line: `${indent}${text}${suffix}`, replaced: true };
  }

  return { line: `${indent}#### ${text}`, replaced: true };
}

function transformBoldOnlyHeading(line: string): LineTransform {
  const match = line.match(boldOnlyHeading);
  if (!match) return null;

  const indent = match[1];
  if (match[2].includes("**")) return { line, replaced: false };

  const text = match[2].trim();
  return { line: `${indent}### ${text}`, replaced: true };
}

const LINE_TRANSFORMS: Array<(line: string) => LineTransform> = [
  transformTableRow,
  transformListLabel,
  transformColonInsideLabel,
  transformBoldLabelWithSuffix,
  transformBoldOnlyHeading,
];

function transformMarkdownLine(line: string): LineTransform {
  for (const transform of LINE_TRANSFORMS) {
    const result = transform(line);
    if (result !== null) return result;
  }
  return null;
}

export function transformMarkdownLines(lines: string[]): { lines: string[]; replacements: number } {
  const fenceState: FenceState = { inFence: false, fenceChar: "", fenceLen: 0 };
  let replacements = 0;

  const updated = lines.map((line) => {
    const fenceLine = handleFenceLine(line, fenceState);
    if (fenceLine !== null) return fenceLine;
    if (fenceState.inFence) return line;

    const transform = transformMarkdownLine(line);
    if (transform === null) return line;
    if (transform.replaced) replacements += 1;
    return transform.line;
  });

  return { lines: updated, replacements };
}
