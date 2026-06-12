/**
 * POST /api/realtime/token — mint an ephemeral OpenAI Realtime session for the
 * browser to open a WebRTC voice interview without ever seeing our API key.
 * Body: { sessionId }. Loads the session + guide, builds the voice-mode
 * moderator instructions, and returns the Realtime client_secret payload.
 *
 * 500 with a clear error if no API key is configured (the experimental voice
 * path is the only thing that needs a live key at request time; text mode and
 * everything else stay keyless until a turn is taken).
 */

import { z } from "zod";
import { getSession, getGuide } from "@/lib/db/queries";
import { findGuide } from "@/lib/moderator/guide";
import { buildInstructions } from "@/lib/moderator/instructions";
import { mintRealtimeSession } from "@/lib/llm/openai";

export const runtime = "nodejs";

const bodySchema = z.object({ sessionId: z.string().min(1) });

export async function POST(req: Request): Promise<Response> {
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

  const session = await getSession(parsed.data.sessionId);
  if (!session) {
    return Response.json({ error: "session not found" }, { status: 404 });
  }

  const guide =
    (await getGuide(session.guideId)) ?? findGuide(session.guideId) ?? null;
  if (!guide) {
    return Response.json(
      { error: `guide not found: ${session.guideId}` },
      { status: 500 },
    );
  }

  try {
    const instructions = buildInstructions(guide, { mode: "voice" });
    const minted = await mintRealtimeSession(instructions);
    return Response.json(minted);
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "failed to mint realtime session (is OPENAI_API_KEY set?)",
      },
      { status: 500 },
    );
  }
}
