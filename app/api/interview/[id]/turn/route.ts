/**
 * POST /api/interview/[id]/turn — one text-mode exchange.
 * Body: { participantText: string | null }. A null participantText means
 * "give me the opener" (called once on mount). Returns { utterance, done }.
 *
 * Moderator-state decision (per the guide spec): rather than add a DB column,
 * we keep ModeratorState in a module-level Map keyed by session id, lazily
 * initialized. Tradeoff for this single-process demo: a server restart
 * mid-interview resets covered-topic / probe tracking, BUT the transcript
 * itself is durable in the DB and is replayed into every moderatorStep call,
 * so the model re-derives conversational context — the interview degrades
 * gracefully rather than breaking. A multi-process deployment would persist
 * this state; that's out of scope for the demo.
 */

import { z } from "zod";
import { getSession, getSegments, appendSegment } from "@/lib/db/queries";
import { getGuide } from "@/lib/db/queries";
import { findGuide } from "@/lib/moderator/guide";
import {
  moderatorStep,
  initialModeratorState,
  type ModeratorState,
  type TranscriptTurn,
} from "@/lib/moderator/textLoop";
import { startedAtToMs } from "@/lib/ui/time";
import { rateLimit, serverError } from "@/lib/api/http";
import type { Guide } from "@/lib/db/types";

export const runtime = "nodejs";

/** In-memory moderator state per session (see file header for the tradeoff). */
const stateBySession = new Map<string, ModeratorState>();

const bodySchema = z.object({
  participantText: z.string().min(1).nullable(),
});

async function loadGuide(guideId: string): Promise<Guide | null> {
  return (await getGuide(guideId)) ?? findGuide(guideId) ?? null;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const limited = rateLimit(req);
  if (limited) return limited;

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
  if (session.status !== "in_progress") {
    return Response.json(
      { error: `session is ${session.status}, not in progress` },
      { status: 409 },
    );
  }

  const guide = await loadGuide(session.guideId);
  if (!guide) {
    return Response.json(
      { error: `guide not found: ${session.guideId}` },
      { status: 500 },
    );
  }

  try {
    // Persist the participant turn first (if any), so getSegments below
    // reflects it when we rebuild the transcript.
    const sinceStartMs = Date.now() - startedAtToMs(session.startedAt);
    if (parsed.data.participantText !== null) {
      await appendSegment({
        sessionId: id,
        speaker: "participant",
        text: parsed.data.participantText,
        tStartMs: sinceStartMs,
        tEndMs: sinceStartMs,
      });
    }

    const segments = await getSegments(id);
    const transcript: TranscriptTurn[] = segments.map((s) => ({
      speaker: s.speaker,
      text: s.text,
    }));

    const state = stateBySession.get(id) ?? initialModeratorState();
    const { utterance, state: nextState } = await moderatorStep(
      guide,
      transcript,
      state,
    );
    stateBySession.set(id, nextState);

    const modStartMs = Date.now() - startedAtToMs(session.startedAt);
    await appendSegment({
      sessionId: id,
      speaker: "moderator",
      text: utterance,
      tStartMs: modStartMs,
      tEndMs: modStartMs,
    });

    return Response.json({ utterance, done: nextState.done });
  } catch (e) {
    return serverError("api/interview/turn", e);
  }
}
