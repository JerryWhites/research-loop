import OpenAI from "openai";
import { requireEnv, config } from "@/lib/env";

/**
 * Shared OpenRouter client. OpenRouter exposes an OpenAI-compatible API for
 * BOTH chat completions and embeddings, so the whole app can run on a single
 * key — Claude models (e.g. `anthropic/claude-3.5-haiku`), GPT models
 * (`openai/gpt-4o-mini`), and `openai/text-embedding-3-small` all route through
 * here. The one thing OpenRouter does NOT proxy is OpenAI's Realtime/voice API
 * (see `mintRealtimeSession`), so voice mode is unavailable on this key.
 */
let client: OpenAI | null = null;
export function getOpenRouter(): OpenAI {
  if (!client) {
    client = new OpenAI({
      apiKey: requireEnv("OPENROUTER_API_KEY"),
      baseURL: config.openrouterBaseUrl(),
      defaultHeaders: {
        "HTTP-Referer": config.publicBaseUrl(),
        "X-Title": "research-loop",
      },
    });
  }
  return client;
}
