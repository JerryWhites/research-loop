/**
 * Small HTTP hardening helpers shared by the API routes.
 *
 * - rateLimit(): a fixed-window per-IP limiter to blunt floods/abuse of the
 *   cost-bearing and write endpoints. NOTE: state is per serverless instance
 *   (in-memory), so under heavy fan-out it's best-effort, not a hard global
 *   cap — enough to stop a single-source flood, which is the realistic threat
 *   for a public demo. A production system would use a shared store (e.g.
 *   Upstash/Vercel KV).
 * - serverError(): logs the real error server-side and returns a generic
 *   message, so internal details (stack traces, DB/model errors, paths) never
 *   leak to clients.
 */

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

interface Window {
  count: number;
  resetAt: number;
}
const hits = new Map<string, Window>();

/**
 * Returns a 429 Response if the caller is over the limit, else null.
 * Default: 40 requests per 60s per IP — generous for human use, tight on bots.
 */
export function rateLimit(
  req: Request,
  opts: { limit?: number; windowMs?: number } = {},
): Response | null {
  const limit = opts.limit ?? 40;
  const windowMs = opts.windowMs ?? 60_000;
  const ip = clientIp(req);
  const now = Date.now();

  // Opportunistic prune so the map can't grow unbounded on a long-lived instance.
  if (hits.size > 5000) {
    for (const [k, w] of hits) if (now > w.resetAt) hits.delete(k);
  }

  const w = hits.get(ip);
  if (!w || now > w.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + windowMs });
    return null;
  }
  w.count += 1;
  if (w.count > limit) {
    return Response.json(
      { error: "rate limit exceeded, slow down" },
      {
        status: 429,
        headers: { "retry-after": String(Math.ceil((w.resetAt - now) / 1000)) },
      },
    );
  }
  return null;
}

/** Log the real error; return a generic 500 so internals don't leak. */
export function serverError(context: string, err: unknown): Response {
  console.error(`[${context}]`, err);
  return Response.json({ error: "internal server error" }, { status: 500 });
}
