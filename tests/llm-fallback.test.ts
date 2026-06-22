import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Unit-tests the free-first/paid-fallback behavior of `complete()` without any
 * network: the OpenRouter client is mocked so we can drive each failure shape.
 * Covers the cost design — run free by default, step up to the paid model only
 * when the free tier 429s or errors — and the latent-bug guard (an errored 200
 * body with no `choices` must fall back, not throw a TypeError).
 */

const create = vi.fn();
vi.mock("@/lib/llm/openrouter", () => ({
  getOpenRouter: () => ({ chat: { completions: { create } } }),
}));

import { complete } from "@/lib/llm/anthropic";

const ok = (content: string) => ({ choices: [{ message: { content } }] });
const apiError = (status: number) =>
  Object.assign(new Error(`status ${status}`), { status });

const ask = () => complete({ messages: [{ role: "user", content: "hi" }] });
const modelOf = (call: number) => create.mock.calls[call][0].model;

beforeEach(() => create.mockReset());

describe("complete() free-first fallback", () => {
  it("uses the primary (free) model and does not fall back when it succeeds", async () => {
    create.mockResolvedValueOnce(ok("hello"));
    expect(await ask()).toBe("hello");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("falls back to a different (paid) model on an errored 200 body with no choices", async () => {
    create.mockResolvedValueOnce({ error: { message: "rate-limited" } });
    create.mockResolvedValueOnce(ok("from fallback"));
    expect(await ask()).toBe("from fallback");
    expect(create).toHaveBeenCalledTimes(2);
    expect(modelOf(1)).not.toBe(modelOf(0));
  });

  it("falls back on a 429 (free-tier daily cap)", async () => {
    create.mockRejectedValueOnce(apiError(429));
    create.mockResolvedValueOnce(ok("recovered"));
    expect(await ask()).toBe("recovered");
    expect(create).toHaveBeenCalledTimes(2);
    expect(modelOf(1)).not.toBe(modelOf(0));
  });

  it("falls back on a 5xx provider failure", async () => {
    create.mockRejectedValueOnce(apiError(503));
    create.mockResolvedValueOnce(ok("recovered"));
    expect(await ask()).toBe("recovered");
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("walks the whole free chain: primary + first fallback fail, second answers", async () => {
    create.mockRejectedValueOnce(apiError(429)); // primary (NEX) capped
    create.mockRejectedValueOnce(apiError(429)); // first free fallback capped
    create.mockResolvedValueOnce(ok("third model")); // second free fallback
    expect(await ask()).toBe("third model");
    expect(create).toHaveBeenCalledTimes(3);
    expect(new Set([modelOf(0), modelOf(1), modelOf(2)]).size).toBe(3);
  });

  it("throws the last error when every model in the chain is exhausted", async () => {
    // default chain = primary + 2 free fallbacks = 3 attempts
    create
      .mockRejectedValueOnce(apiError(429))
      .mockRejectedValueOnce(apiError(429))
      .mockRejectedValueOnce(apiError(429));
    await expect(ask()).rejects.toThrow("status 429");
    expect(create).toHaveBeenCalledTimes(3);
  });

  it("falls back on a 404 (a free model retired out from under us)", async () => {
    create.mockRejectedValueOnce(apiError(404));
    create.mockResolvedValueOnce(ok("from fallback"));
    expect(await ask()).toBe("from fallback");
    expect(create).toHaveBeenCalledTimes(2);
    expect(modelOf(1)).not.toBe(modelOf(0));
  });

  it("does NOT mask a 400 (our bug) with a fallback — it surfaces", async () => {
    create.mockRejectedValueOnce(apiError(400));
    await expect(ask()).rejects.toMatchObject({ status: 400 });
    expect(create).toHaveBeenCalledTimes(1);
  });
});
