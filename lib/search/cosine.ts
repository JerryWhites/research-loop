/**
 * Pure vector utilities: float32 <-> blob serialization, cosine similarity,
 * and top-k selection. No DB or network imports, so this is unit-testable
 * with zero API tokens (see tests/cosine.test.ts).
 *
 * Embeddings are stored in SQLite as little-endian float32 blobs. At a few
 * hundred segments, brute-force cosine over all rows is microseconds — a
 * vector index would be premature. See README "decisions & tradeoffs".
 */

export function float32ToBlob(vec: number[]): Uint8Array {
  const f32 = new Float32Array(vec);
  return new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
}

export function blobToFloat32(blob: Uint8Array | ArrayBuffer): number[] {
  const bytes = blob instanceof ArrayBuffer ? new Uint8Array(blob) : blob;
  // Copy into an aligned buffer to be safe about byteOffset alignment.
  const aligned = new Uint8Array(bytes.byteLength);
  aligned.set(bytes);
  return Array.from(new Float32Array(aligned.buffer));
}

export function dot(a: number[], b: number[]): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

export function norm(a: number[]): number {
  return Math.sqrt(dot(a, a));
}

/** Cosine similarity in [-1, 1]; returns 0 if either vector is zero-length. */
export function cosineSim(a: number[], b: number[]): number {
  const na = norm(a);
  const nb = norm(b);
  if (na === 0 || nb === 0) return 0;
  return dot(a, b) / (na * nb);
}

export interface Scored<T> {
  item: T;
  score: number;
}

/** Rank items by cosine similarity of `vectorOf(item)` to `query`, top k. */
export function topKByCosine<T>(
  query: number[],
  items: T[],
  vectorOf: (item: T) => number[],
  k: number,
): Scored<T>[] {
  const scored = items.map((item) => ({
    item,
    score: cosineSim(query, vectorOf(item)),
  }));
  scored.sort((x, y) => y.score - x.score);
  return scored.slice(0, Math.max(0, k));
}
