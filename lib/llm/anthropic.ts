import type Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import type OpenAI from "openai";
import { zodToJsonSchema } from "zod-to-json-schema";
import { config } from "@/lib/env";
import { getOpenRouter } from "@/lib/llm/openrouter";
import { parseJson } from "@/lib/llm/json";

export interface CompleteOptions {
  system?: string;
  messages: Anthropic.MessageParam[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

/** Flatten an Anthropic-style message content into plain text. */
function contentToText(content: Anthropic.MessageParam["content"]): string {
  if (typeof content === "string") return content;
  return content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("");
}

/**
 * Map our Anthropic-shaped options onto OpenRouter's OpenAI-compatible
 * chat-completions API: the `system` prompt becomes a leading system message
 * and each turn's content is flattened to a string (every caller passes plain
 * string content today).
 */
function toChatMessages(
  opts: CompleteOptions,
): OpenAI.Chat.ChatCompletionMessageParam[] {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];
  if (opts.system) messages.push({ role: "system", content: opts.system });
  for (const m of opts.messages) {
    messages.push({ role: m.role, content: contentToText(m.content) });
  }
  return messages;
}

/**
 * Thrown when a 200 response carries no usable content. OpenRouter returns
 * errors for free/upstream models this way (an `error` object and no `choices`)
 * with HTTP 200, so the SDK doesn't throw — we detect and classify it ourselves.
 */
class EmptyCompletionError extends Error {}

/**
 * Errors worth retrying on a *different* model: rate limits (429 — the free
 * quality model's daily cap), a retired/unavailable model (404 — free tiers on
 * OpenRouter come and go), upstream/provider failures (5xx), and empty/errored
 * 200 bodies. Other 4xx (400 bad request, 401 bad key, 403) are our problem, not
 * the model's, so we don't mask them with a fallback.
 */
function isFallbackWorthy(err: unknown): boolean {
  if (err instanceof EmptyCompletionError) return true;
  const status = (err as { status?: number } | null)?.status;
  return (
    typeof status === "number" &&
    (status === 429 || status === 404 || status >= 500)
  );
}

/**
 * Plain text completion (via OpenRouter, OpenAI-compatible).
 *
 * Runs the quality model (free by default) and, if it rate-limits or errors,
 * transparently walks a chain of free fallback models (`anthropicFallbackModels`)
 * until one answers. This is what lets the whole pipeline stay at $0 without the
 * live demo flaking when one free model's daily cap is hit — a single provider's
 * rate limit can't sink it. An explicit `opts.model` is still tried first; the
 * fallbacks only kick in on a *transient* failure (429/5xx/empty body).
 */
export async function complete(opts: CompleteOptions): Promise<string> {
  const primary = opts.model ?? config.anthropicModel();
  // Dedupe so an explicit `opts.model` that already appears in the chain
  // doesn't get retried against itself.
  const models = [...new Set([primary, ...config.anthropicFallbackModels()])];

  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    try {
      const res = await getOpenRouter().chat.completions.create({
        model: models[i],
        max_tokens: opts.maxTokens ?? 1024,
        temperature: opts.temperature ?? 0.5,
        messages: toChatMessages(opts),
      });
      // Note: `res.choices` itself can be absent on an errored 200 body, so we
      // optional-chain the array access too, not just `.message`.
      const content = res.choices?.[0]?.message?.content;
      if (content) return content;
      const reason =
        (res as { error?: { message?: string } }).error?.message ??
        "empty completion (no choices/content)";
      throw new EmptyCompletionError(reason);
    } catch (err) {
      lastErr = err;
      const hasNext = i < models.length - 1;
      if (hasNext && isFallbackWorthy(err)) continue;
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Structured completion: instruct the model to return JSON, then parse and
 * validate against a Zod schema. We append a JSON-only instruction and use a
 * low temperature for determinism. Retries once on parse/validation failure.
 */
export async function completeStructured<T>(
  schema: z.ZodType<T>,
  opts: CompleteOptions,
): Promise<T> {
  // Inject the actual JSON Schema so the model returns the exact shape
  // (nested objects, required keys, enums). This is what makes structured
  // output reliable on cheaper models that don't infer the shape from prose.
  const jsonSchema = JSON.stringify(zodToJsonSchema(schema));
  const system = [
    opts.system ?? "",
    "Respond with a single JSON value and nothing else — no prose, no code " +
      "fences. It MUST validate against this JSON Schema (include every " +
      `required key, use null rather than omitting nullable keys):\n${jsonSchema}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await complete({
      ...opts,
      system,
      temperature: opts.temperature ?? 0,
      maxTokens: opts.maxTokens ?? 2048,
    });
    try {
      return schema.parse(parseJson(text));
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    `completeStructured failed to produce valid JSON: ${String(lastErr)}`,
  );
}
