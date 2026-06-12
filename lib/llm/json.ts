/**
 * Robust extraction of a single JSON value from model output. Handles the
 * common cases: bare JSON, ```json fenced blocks, and prose-with-JSON by
 * scanning for the first balanced { } or [ ] span. Pure + unit-tested.
 */

export function extractJson(raw: string): string {
  const trimmed = raw.trim();

  // 1) fenced ```json ... ``` (or plain ``` ... ```)
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();

  // 2) already looks like a JSON value
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    return trimmed;
  }

  // 3) scan for the first balanced object/array span
  const span = firstBalancedSpan(trimmed);
  if (span) return span;

  return trimmed;
}

function firstBalancedSpan(s: string): string | null {
  const open = s.search(/[{[]/);
  if (open === -1) return null;
  const stack: string[] = [];
  let inStr = false;
  let esc = false;
  for (let i = open; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      stack.pop();
      if (stack.length === 0) return s.slice(open, i + 1);
    }
  }
  return null;
}

export function parseJson<T = unknown>(raw: string): T {
  return JSON.parse(extractJson(raw)) as T;
}
