/**
 * POST /api/interview/[id]/segment — persist one voice-mode transcript segment.
 * The voice client streams transcripts from the Realtime data channel and posts
 * each completed utterance here. Body validated with zod; returns { id }.
 */

import { z } from "zod";
import { getSession, appendSegment } from "@/lib/db/queries";

export const runtime = "nodejs";

const bodySchema = z.object({
  speaker: z.enum(["moderator", "participant"]),
  text: z.string().min(1),
  tStartMs: z.number().int().nonnegative(),
  tEndMs: z.number().int().nonnegative(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "invalid body" },
      { status: 400 },
    );
  }

  const session = await getSession(id);
  if (!session) {
    return Response.json({ error: "session not found" }, { status: 404 });
  }

  try {
    const seg = await appendSegment({ sessionId: id, ...parsed.data });
    return Response.json({ id: seg.id }, { status: 201 });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "failed to persist segment" },
      { status: 500 },
    );
  }
}
