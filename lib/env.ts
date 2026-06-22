/**
 * Typed environment access that works in two runtimes:
 *  - Next.js (vars already present in process.env)
 *  - tsx scripts / evals (we best-effort load .env then .env.local)
 *
 * Reads are lazy so that importing a module that *mentions* a key does not
 * throw at import time — only `requireEnv` throws, and only when actually
 * called. This keeps token-free unit tests green without any keys set.
 */

let loaded = false;
function ensureLoaded(): void {
  if (loaded) return;
  loaded = true;
  // process.loadEnvFile is available in Node >= 20.6. Load .env first so
  // that .env.local can override it (Next.js convention).
  const anyProcess = process as unknown as {
    loadEnvFile?: (path?: string) => void;
  };
  for (const file of [".env", ".env.local"]) {
    try {
      anyProcess.loadEnvFile?.(file);
    } catch {
      // File missing is fine; vars may already be in the environment.
    }
  }
}

export function getEnv(key: string): string | undefined {
  ensureLoaded();
  const v = process.env[key];
  return v && v.length > 0 ? v : undefined;
}

export function requireEnv(key: string): string {
  const v = getEnv(key);
  if (!v) {
    throw new Error(
      `Missing required environment variable ${key}. Copy .env.example to .env / .env.local and fill it in.`,
    );
  }
  return v;
}

export const config = {
  // OpenRouter (OpenAI-compatible) is the single LLM gateway: chat + embeddings.
  openrouterBaseUrl: () =>
    (getEnv("OPENROUTER_BASE_URL") ?? "https://openrouter.ai/api/v1").replace(
      /\/$/,
      "",
    ),
  // "Quality" model — analysis, Ask synthesis, eval judge. OpenRouter model id.
  // Defaults to a free reasoning model; the whole pipeline runs at ~zero cost.
  anthropicModel: () => getEnv("ANTHROPIC_MODEL") ?? "nex-agi/nex-n2-pro:free",
  // Free fallback chain, tried in order when the quality model 429s (free daily
  // cap), 5xxs, or returns an empty body — so the pipeline stays at $0 while a
  // single provider's rate limit can't sink the live demo. Comma-separated
  // OpenRouter ids, picked for clean JSON output and different providers from
  // the primary. See `complete()` in lib/llm/anthropic.ts.
  anthropicFallbackModels: () =>
    (getEnv("ANTHROPIC_FALLBACK_MODELS") ??
      "openai/gpt-oss-120b:free,google/gemma-4-31b-it:free")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  // Cheap/fast model — reranking and scripted persona bots in evals.
  anthropicFastModel: () =>
    getEnv("ANTHROPIC_FAST_MODEL") ?? "openai/gpt-4o-mini",
  embedModel: () =>
    getEnv("OPENAI_EMBED_MODEL") ?? "openai/text-embedding-3-small",
  realtimeModel: () => getEnv("OPENAI_REALTIME_MODEL") ?? "gpt-realtime",
  databaseUrl: () => getEnv("DATABASE_URL") ?? "file:./data/research-loop.db",
  databaseAuthToken: () => getEnv("DATABASE_AUTH_TOKEN"),
  // Deep links in MCP/Ask responses need an absolute base. Prefer an explicit
  // PUBLIC_BASE_URL; on Vercel fall back to the deployment's own VERCEL_URL so
  // links work without manual config; else local dev.
  publicBaseUrl: () => {
    const explicit = getEnv("PUBLIC_BASE_URL");
    if (explicit) return explicit.replace(/\/$/, "");
    const vercel = getEnv("VERCEL_URL");
    if (vercel) return `https://${vercel}`;
    return "http://localhost:3000";
  },
  mcpBearerToken: () => getEnv("MCP_BEARER_TOKEN"),
};
