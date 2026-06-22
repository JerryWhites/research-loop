import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Unit-tests the embedding fallback chain in `embed()` without any network: the
 * OpenRouter client is mocked so we can drive each failure shape. Covers the
 * reliability design — keep retrieval up when one embedding provider is down —
 * and the correctness guard that a fallback must not return wrong-length vectors
 * that would corrupt cosine search.
 */

const create = vi.fn();
vi.mock("@/lib/llm/openrouter", () => ({
  getOpenRouter: () => ({ embeddings: { create } }),
}));

import { embed } from "@/lib/llm/openai";

const DIMS = 1536;
// The primary model gets this many in-place attempts before the chain advances.
const EMBED_ATTEMPTS = 5;

const vec = (fill: number, len = DIMS) => Array.from({ length: len }, () => fill);
// One embedding response carrying `n` identical vectors of length `len`.
const ok = (n: number, fill: number, len = DIMS) => ({
  data: Array.from({ length: n }, () => ({ embedding: vec(fill, len) })),
});
const apiError = (status: number) =>
  Object.assign(new Error(`status ${status}`), { status });

const run = () => embed(["a", "b"]);
const modelOf = (call: number) => create.mock.calls[call][0].model;

beforeEach(() => create.mockReset());

describe("embed() fallback chain", () => {
  it("uses the primary model and does not fall back when it succeeds", async () => {
    create.mockResolvedValueOnce(ok(2, 0.1));
    const out = await run();
    expect(out).toHaveLength(2);
    expect(out[0]).toHaveLength(DIMS);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("short-circuits an empty input without calling the API", async () => {
    expect(await embed([])).toEqual([]);
    expect(create).not.toHaveBeenCalled();
  });

  it("requests the pinned dimensions so a fallback stays length-compatible", async () => {
    create.mockResolvedValueOnce(ok(2, 0.1));
    await run();
    expect(create.mock.calls[0][0].dimensions).toBe(DIMS);
  });

  it("falls back to the next model on an errored 200 body (no data)", async () => {
    create.mockResolvedValueOnce({ error: { message: "rate-limited" } });
    create.mockResolvedValueOnce(ok(2, 0.2));
    const out = await run();
    expect(out[0][0]).toBe(0.2);
    expect(create).toHaveBeenCalledTimes(2);
    expect(modelOf(1)).not.toBe(modelOf(0));
  });

  it("rejects wrong-length vectors and falls back rather than poisoning search", async () => {
    create.mockResolvedValueOnce(ok(2, 0.4, 768)); // wrong dimensionality
    create.mockResolvedValueOnce(ok(2, 0.5)); // correct
    const out = await run();
    expect(out[0]).toHaveLength(DIMS);
    expect(out[0][0]).toBe(0.5);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("falls back on a 404 (embedding model retired) without in-place retries", async () => {
    create.mockRejectedValueOnce(apiError(404));
    create.mockResolvedValueOnce(ok(2, 0.6));
    const out = await run();
    expect(out[0][0]).toBe(0.6);
    expect(create).toHaveBeenCalledTimes(2); // straight to fallback, no retry storm
    expect(modelOf(1)).not.toBe(modelOf(0));
  });

  it("does NOT mask a 401 (bad key) with a fallback — it surfaces immediately", async () => {
    create.mockRejectedValueOnce(apiError(401));
    await expect(run()).rejects.toMatchObject({ status: 401 });
    expect(create).toHaveBeenCalledTimes(1); // no retry, no fallback
  });

  it("falls back on a 429 once the primary's retries are exhausted", async () => {
    for (let i = 0; i < EMBED_ATTEMPTS; i++) create.mockRejectedValueOnce(apiError(429));
    create.mockResolvedValueOnce(ok(2, 0.3));
    const out = await run();
    expect(out[0][0]).toBe(0.3);
    expect(create).toHaveBeenCalledTimes(EMBED_ATTEMPTS + 1);
    expect(modelOf(EMBED_ATTEMPTS)).not.toBe(modelOf(0));
  }, 30_000);
});
