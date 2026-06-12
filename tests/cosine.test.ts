/**
 * Token-free unit tests for lib/search/cosine.ts: the float32 blob roundtrip
 * (embeddings are persisted as little-endian float32 blobs, so this has to be
 * exact), cosine similarity edge cases, and top-k selection semantics.
 */

import { describe, expect, it } from "vitest";
import {
  blobToFloat32,
  cosineSim,
  float32ToBlob,
  topKByCosine,
} from "@/lib/search/cosine";

describe("float32 blob roundtrip", () => {
  it("roundtrips exact float32-representable values", () => {
    const vec = [0, 1, -1, 0.5, -0.25, 0.125];
    expect(blobToFloat32(float32ToBlob(vec))).toEqual(vec);
  });

  it("roundtrips through float32 precision (0.1 -> nearest f32)", () => {
    const vec = [0.1, 0.2, 0.3];
    const round = blobToFloat32(float32ToBlob(vec));
    // Not exactly 0.1 in float32, but a stable roundtrip.
    expect(round).toEqual(Array.from(new Float32Array(vec)));
    for (let i = 0; i < vec.length; i++) {
      expect(round[i]).toBeCloseTo(vec[i], 6);
    }
  });

  it("preserves length", () => {
    const vec = Array.from({ length: 1536 }, (_, i) => (i % 7) - 3);
    expect(blobToFloat32(float32ToBlob(vec))).toHaveLength(1536);
  });
});

describe("cosineSim", () => {
  it("is 0 for orthogonal vectors", () => {
    expect(cosineSim([1, 0], [0, 1])).toBe(0);
  });

  it("is 1 for identical (parallel) vectors", () => {
    expect(cosineSim([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 12);
    expect(cosineSim([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 12);
  });

  it("is -1 for opposite vectors", () => {
    expect(cosineSim([1, 0], [-1, 0])).toBeCloseTo(-1, 12);
  });

  it("is 0 when either vector is the zero vector", () => {
    expect(cosineSim([0, 0, 0], [1, 2, 3])).toBe(0);
    expect(cosineSim([1, 2, 3], [0, 0, 0])).toBe(0);
    expect(cosineSim([0, 0], [0, 0])).toBe(0);
  });
});

describe("topKByCosine", () => {
  // Items are tagged vectors; query is [1, 0].
  const items = [
    { id: "a", v: [1, 0] }, //   identical -> score 1
    { id: "b", v: [0.9, 0.1] }, // near -> high
    { id: "c", v: [0, 1] }, //   orthogonal -> 0
    { id: "d", v: [-1, 0] }, //  opposite -> -1
  ];
  const vectorOf = (x: { v: number[] }) => x.v;

  it("orders results by descending similarity", () => {
    const ranked = topKByCosine([1, 0], items, vectorOf, 4);
    expect(ranked.map((r) => r.item.id)).toEqual(["a", "b", "c", "d"]);
    expect(ranked[0].score).toBeCloseTo(1, 12);
    expect(ranked[3].score).toBeCloseTo(-1, 12);
  });

  it("returns all items when k exceeds the item count", () => {
    const ranked = topKByCosine([1, 0], items, vectorOf, 99);
    expect(ranked).toHaveLength(items.length);
  });

  it("returns an empty array when k = 0", () => {
    expect(topKByCosine([1, 0], items, vectorOf, 0)).toEqual([]);
  });

  it("returns an empty array for a negative k", () => {
    expect(topKByCosine([1, 0], items, vectorOf, -3)).toEqual([]);
  });
});
