/**
 * POST /api/interview/[id]/end — finish an interview and analyze it.
 *
 * Marks the session completed (stamping ended_at), then runs analyzeSession.
 * Analysis needs API keys, which may be absent in the demo environment, so a
 * failure there is non-fatal: we still return 200 with { analyzed: false,
 * error } so the UI can say "transcript saved; analysis pending" rather than
 * losing the session. On success: { analyzed: true }.
 */

import { getSession, setSessionStatus } from "@/lib/db/queries";
import { analyzeSession } from "@/lib/analysis/analyze";
import { rateLimit, serverError } from "@/lib/api/http";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const limited = rateLimit(req);
  if (limited) return limited;

  const { id } = await params;

  const session = await getSession(id);
  if (!session) {
    return Response.json({ error: "session not found" }, { status: 404 });
  }

  try {
    // Only stamp endedAt the first time we complete this session.
    await setSessionStatus(id, "completed", { endedAt: !session.endedAt });
  } catch (e) {
    return serverError("api/interview/end", e);
  }

  try {
    await analyzeSession(id);
    return Response.json({ analyzed: true });
  } catch (e) {
    // Transcript is saved and the session is completed; analysis can be
    // retriggered later. Don't fail the request — but don't leak internals.
    console.error("[api/interview/end] analyze failed", e);
    return Response.json({ analyzed: false, error: "analysis pending" });
  }
}
