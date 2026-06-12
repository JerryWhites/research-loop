/**
 * Token-free unit tests for lib/llm/json.ts — the robust JSON extractor that
 * sits between raw model output and JSON.parse. Models wrap JSON in prose or
 * ```json fences; this has to recover the value in all those shapes and fail
 * cleanly (not silently) on genuine garbage.
 */

import { describe, expect, it } from "vitest";
import { extractJson, parseJson } from "@/lib/llm/json";

describe("extractJson", () => {
  it("returns plain JSON unchanged", () => {
    expect(extractJson('{"a":1}')).toBe('{"a":1}');
    expect(extractJson("[1, 2, 3]")).toBe("[1, 2, 3]");
  });

  it("unwraps a ```json fenced block", () => {
    const raw = 'Here you go:\n```json\n{"ok": true}\n```\nThanks!';
    expect(JSON.parse(extractJson(raw))).toEqual({ ok: true });
  });

  it("unwraps a plain ``` fenced block", () => {
    const raw = "```\n[1,2]\n```";
    expect(JSON.parse(extractJson(raw))).toEqual([1, 2]);
  });

  it("pulls JSON embedded in surrounding prose", () => {
    const raw = 'The answer is {"score": 5} as shown above.';
    expect(JSON.parse(extractJson(raw))).toEqual({ score: 5 });
  });

  it("handles nested braces inside string values", () => {
    const raw = 'note: {"text": "use {curly} braces", "n": 2} done';
    expect(JSON.parse(extractJson(raw))).toEqual({
      text: "use {curly} braces",
      n: 2,
    });
  });

  it("handles nested objects and arrays", () => {
    const raw =
      'prefix {"a": {"b": [1, {"c": "}"}]}, "d": 3} suffix';
    expect(JSON.parse(extractJson(raw))).toEqual({
      a: { b: [1, { c: "}" }] },
      d: 3,
    });
  });
});

describe("parseJson", () => {
  it("parses to a typed value", () => {
    expect(parseJson<{ a: number }>('{"a": 1}')).toEqual({ a: 1 });
  });

  it("throws on garbage with no JSON value", () => {
    expect(() => parseJson("there is no json here at all")).toThrow();
  });

  it("throws on a malformed object", () => {
    expect(() => parseJson('{"a": }')).toThrow();
  });
});
