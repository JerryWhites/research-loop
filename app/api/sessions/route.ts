/**
 * POST /api/sessions — create a new interview session.
 * Body: { guideId, participantLabel, mode } → { id }.
 * The guide is validated against the default guides (the only guides the UI
 * offers); an unknown guideId is a 400 rather than a dangling session.
 */

import { z } from "zod";
import { createSession } from "@/lib/db/queries";
import { findGuide } from "@/lib/moderator/guide";
import { rateLimit, serverError } from "@/lib/api/http";

export const runtime = "nodejs";

const bodySchema = z.object({
  guideId: z.string().min(1),
  participantLabel: z.string().min(1).max(120),
  mode: z.enum(["text", "voice"]),
});

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req);
  if (limited) return limited;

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

  if (!findGuide(parsed.data.guideId)) {
    return Response.json(
      { error: `unknown guideId: ${parsed.data.guideId}` },
      { status: 400 },
    );
  }

  try {
    const id = await createSession(parsed.data);
    return Response.json({ id }, { status: 201 });
  } catch (e) {
    return serverError("api/sessions", e);
  }
}
