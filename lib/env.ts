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
  anthropicModel: () => getEnv("ANTHROPIC_MODEL") ?? "claude-fable-5",
  anthropicFastModel: () =>
    getEnv("ANTHROPIC_FAST_MODEL") ?? "claude-haiku-4-5-20251001",
  embedModel: () => getEnv("OPENAI_EMBED_MODEL") ?? "text-embedding-3-small",
  realtimeModel: () => getEnv("OPENAI_REALTIME_MODEL") ?? "gpt-realtime",
  databaseUrl: () => getEnv("DATABASE_URL") ?? "file:./data/research-loop.db",
  databaseAuthToken: () => getEnv("DATABASE_AUTH_TOKEN"),
  publicBaseUrl: () =>
    (getEnv("PUBLIC_BASE_URL") ?? "http://localhost:3000").replace(/\/$/, ""),
  mcpBearerToken: () => getEnv("MCP_BEARER_TOKEN"),
};
