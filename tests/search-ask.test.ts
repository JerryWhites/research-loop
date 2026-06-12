/**
 * Token-free tests for the search/ask plumbing: citation-marker parsing,
 * deep-link formatting, and the pure rerank-reorder helper. Nothing here
 * touches the network or a model.
 */

import { describe, it, expect } from "vitest";
import { parseCitationMarkers } from "@/lib/search/ask";
import { deepLinkFor, applyRanking } from "@/lib/search/retrieve";

describe("parseCitationMarkers", () => {
  it("returns [] for the empty string", () => {
    expect(parseCitationMarkers("")).toEqual([]);
  });

  it("extracts sorted unique numbers, dedup across repeats", () => {
    expect(parseCitationMarkers("claim [1] and [2] [1]")).toEqual([1, 2]);
  });

  it("ignores non-numeric markers like [notanumber]", () => {
    expect(parseCitationMarkers("a [notanumber] b [3]")).toEqual([3]);
  });

  it("sorts numerically, not lexically", () => {
    expect(parseCitationMarkers("[10] then [2] then [1]")).toEqual([1, 2, 10]);
  });
});

describe("deepLinkFor", () => {
  it("formats with the default PUBLIC_BASE_URL and no trailing slash", () => {
    // No PUBLIC_BASE_URL set in token-free CI → config default localhost:3000.
    expect(deepLinkFor("abc", 4200)).toBe(
      "http://localhost:3000/sessions/abc#t=4200",
    );
  });
});

describe("applyRanking", () => {
  const c = ["a", "b", "c", "d"];

  it("reorders candidates by the given ranking", () => {
    expect(applyRanking(c, [2, 0, 1, 3], 4)).toEqual(["c", "a", "b", "d"]);
  });

  it("drops candidates the model omitted from the ranking", () => {
    expect(applyRanking(c, [3, 1], 4)).toEqual(["d", "b"]);
  });

  it("ignores out-of-range and duplicate indices", () => {
    expect(applyRanking(c, [5, 0, 0, -1, 2], 4)).toEqual(["a", "c"]);
  });

  it("falls back to original cosine order when ranked is empty", () => {
    expect(applyRanking(c, [], 2)).toEqual(["a", "b"]);
  });

  it("falls back to original order when no ranked index is valid", () => {
    expect(applyRanking(c, [9, 10], 3)).toEqual(["a", "b", "c"]);
  });

  it("truncates to topK", () => {
    expect(applyRanking(c, [0, 1, 2, 3], 2)).toEqual(["a", "b"]);
  });
});
