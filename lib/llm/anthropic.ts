import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { requireEnv, config } from "@/lib/env";
import { parseJson } from "@/lib/llm/json";

let client: Anthropic | null = null;
function getAnthropic(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: requireEnv("ANTHROPIC_API_KEY") });
  return client;
}

export interface CompleteOptions {
  system?: string;
  messages: Anthropic.MessageParam[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

/** Plain text completion. */
export async function complete(opts: CompleteOptions): Promise<string> {
  const res = await getAnthropic().messages.create({
    model: opts.model ?? config.anthropicModel(),
    max_tokens: opts.maxTokens ?? 1024,
    temperature: opts.temperature ?? 0.5,
    system: opts.system,
    messages: opts.messages,
  });
  return res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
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
  const system = [
    opts.system ?? "",
    "Respond with a single valid JSON value and nothing else. No prose, no code fences.",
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
