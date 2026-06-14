import { config } from "@/lib/env";
import { getOpenRouter } from "@/lib/llm/openrouter";

/** Embed a batch of texts. Returns one vector per input, order preserved. */
export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const res = await getOpenRouter().embeddings.create({
    model: config.embedModel(),
    input: texts,
  });
  return res.data.map((d) => d.embedding as number[]);
}

export async function embedOne(text: string): Promise<number[]> {
  const [v] = await embed([text]);
  return v;
}

/**
 * Mint an ephemeral Realtime API token for the WebRTC voice moderator.
 *
 * Voice runs on OpenAI's Realtime API, which OpenRouter does NOT proxy — this
 * deployment is configured with an OpenRouter-only key, so voice mode is
 * unavailable and the experimental voice client falls back to text mode. To
 * enable voice, set a real `OPENAI_API_KEY` and restore the direct
 * `https://api.openai.com/v1/realtime/sessions` call (see git history).
 */
export async function mintRealtimeSession(_instructions: string): Promise<{
  client_secret: { value: string; expires_at: number };
  model: string;
}> {
  void _instructions;
  throw new Error(
    "Realtime voice is unavailable: this deployment uses an OpenRouter key, " +
      "which does not proxy OpenAI's Realtime API. Use text mode, or set a " +
      "direct OPENAI_API_KEY to enable voice.",
  );
}
