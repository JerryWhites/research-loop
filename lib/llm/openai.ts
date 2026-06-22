import { config } from "@/lib/env";
import { getOpenRouter } from "@/lib/llm/openrouter";

const EMBED_MAX_ATTEMPTS = 5;

/**
 * A single embedding model is unavailable in a way that another model in the
 * chain might survive: transient failures that outlasted our retries, an errored
 * 200 body (OpenRouter surfaces upstream rate limits this way), or a fallback
 * model returning the wrong vector length. A hard 4xx (e.g. 401 bad key, 400 bad
 * request) is NOT this — it's our problem, and the same key won't fare better on
 * another model, so it propagates and fails fast.
 */
class EmbedUnavailableError extends Error {}

function isEmbedFallbackWorthy(err: unknown): boolean {
  if (err instanceof EmbedUnavailableError) return true;
  const status = (err as { status?: number } | null)?.status;
  return (
    typeof status === "number" &&
    (status === 429 || status === 404 || status >= 500)
  );
}

/** Embed a batch of texts with one model, retrying transient errors in place. */
async function embedWithModel(
  model: string,
  texts: string[],
): Promise<number[][]> {
  const dims = config.embedDimensions();
  let lastErr = "";
  // OpenRouter can surface upstream rate limits as a 200 with an `{ error }`
  // body (no `.data`) rather than throwing, so we inspect the payload and
  // retry transient 429/5xx with exponential backoff before giving up.
  for (let attempt = 0; attempt < EMBED_MAX_ATTEMPTS; attempt++) {
    try {
      const res = (await getOpenRouter().embeddings.create({
        model,
        input: texts,
        // Pin the output size so a larger fallback model truncates to the
        // corpus dimensionality rather than returning incompatible vectors.
        dimensions: dims,
      })) as {
        data?: { embedding: number[] }[];
        error?: { message?: string; code?: number };
      };

      if (res.data) {
        const vectors = res.data.map((d) => d.embedding as number[]);
        // Mismatched-length vectors silently corrupt cosine search, so refuse
        // them and let the chain try another model rather than poison results.
        const wrong = vectors.find((v) => v.length !== dims);
        if (wrong) {
          throw new EmbedUnavailableError(
            `model ${model} returned ${wrong.length}-dim vectors, expected ${dims}`,
          );
        }
        return vectors;
      }

      const code = res.error?.code;
      lastErr = res.error?.message ?? "embeddings response had no data";
      const transient = code === 429 || (typeof code === "number" && code >= 500);
      // A non-transient errored 200 body won't recover on retry — bail so the
      // chain can move to the next model.
      if (!transient) throw new EmbedUnavailableError(lastErr);
    } catch (e) {
      if (e instanceof EmbedUnavailableError) throw e;
      lastErr = e instanceof Error ? e.message : String(e);
      const status = (e as { status?: number }).status;
      const transient =
        status === 429 || (typeof status === "number" && status >= 500);
      // Hard error (401 bad key, 400 bad request): retrying or switching models
      // with the same key won't help — propagate so the chain fails fast.
      if (!transient) throw e;
    }
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt)); // 0.5s,1s,2s,4s
  }
  throw new EmbedUnavailableError(
    `embeddings model ${model} failed after ${EMBED_MAX_ATTEMPTS} attempts: ${lastErr}`,
  );
}

/**
 * Embed a batch of texts. Returns one vector per input, order preserved.
 *
 * Runs the primary embedder and, if it stays down (retries exhausted, outage, or
 * an errored 200 body), transparently walks `embedFallbackModels` so a single
 * embedding-provider outage can't sink retrieval. Output length is pinned to
 * `embedDimensions` across every model, so the query vector always stays
 * length-compatible with the seeded corpus (see note in lib/env.ts: a fallback
 * keeps the demo up, with degraded relevance until the primary recovers).
 */
export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const models = [
    ...new Set([config.embedModel(), ...config.embedFallbackModels()]),
  ];

  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    try {
      return await embedWithModel(models[i], texts);
    } catch (err) {
      lastErr = err;
      const hasNext = i < models.length - 1;
      if (hasNext && isEmbedFallbackWorthy(err)) continue;
      throw err;
    }
  }
  throw lastErr;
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
