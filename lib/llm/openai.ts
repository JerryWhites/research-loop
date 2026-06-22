import { config } from "@/lib/env";
import { getOpenRouter } from "@/lib/llm/openrouter";

/** Embed a batch of texts. Returns one vector per input, order preserved. */
export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  // OpenRouter can surface upstream rate limits as a 200 with an `{ error }`
  // body (no `.data`) rather than throwing, so we inspect the payload and
  // retry transient 429/5xx with exponential backoff before giving up.
  const maxAttempts = 5;
  let lastErr = "";
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = (await getOpenRouter().embeddings.create({
        model: config.embedModel(),
        input: texts,
      })) as { data?: { embedding: number[] }[]; error?: { message?: string; code?: number } };

      if (res.data) return res.data.map((d) => d.embedding as number[]);

      const code = res.error?.code;
      lastErr = res.error?.message ?? "embeddings response had no data";
      const transient = code === 429 || (typeof code === "number" && code >= 500);
      if (!transient) break;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
      const status = (e as { status?: number }).status;
      const transient = status === 429 || (typeof status === "number" && status >= 500);
      if (!transient) throw e;
    }
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt)); // 0.5s,1s,2s,4s
  }
  throw new Error(`Embeddings failed after ${maxAttempts} attempts: ${lastErr}`);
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
