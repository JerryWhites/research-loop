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

/** Plain text completion (via OpenRouter, OpenAI-compatible). */
export async function complete(opts: CompleteOptions): Promise<string> {
  const res = await getOpenRouter().chat.completions.create({
    model: opts.model ?? config.anthropicModel(),
    max_tokens: opts.maxTokens ?? 1024,
    temperature: opts.temperature ?? 0.5,
    messages: toChatMessages(opts),
  });
  return res.choices[0]?.message?.content ?? "";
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
