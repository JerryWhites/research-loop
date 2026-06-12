/**
 * Post-session analysis pipeline. After an interview ends, one structured
 * Claude call over the full (PII-scrubbed) transcript produces the
 * summary / chapters / highlights / tags that mirror Great Question's
 * auto-analysis, then every not-yet-embedded segment is embedded for search.
 *
 * Idempotent / re-triggerable: the replace* persistence calls are wholesale
 * replacements, and embedding only fills segments whose embedding is null, so
 * re-running analyzeSession on the same session is safe and cheap (it re-runs
 * the analysis but skips already-embedded segments).
 *
 * PII is scrubbed once up front and the scrubbed text is reused for both the
 * model call and embedding — no raw segment text ever reaches a third party.
 */

import { z } from "zod";
import { config } from "@/lib/env";
import { completeStructured } from "@/lib/llm/anthropic";
import { embed } from "@/lib/llm/openai";
import { scrub } from "@/lib/pii";
import { findGuide } from "@/lib/moderator/guide";
import {
  getGuide,
  getSegments,
  getSession,
  replaceChapters,
  replaceHighlights,
  replaceTags,
  setSegmentEmbedding,
  setSessionStatus,
} from "@/lib/db/queries";
import type { Guide, Segment } from "@/lib/db/types";

const analysisSchema = z.object({
  summary_md: z.string().min(1),
  chapters: z
    .array(
      z.object({
        title: z.string().min(1),
        t_start_ms: z.number(),
        t_end_ms: z.number(),
      }),
    )
    .min(1),
  highlights: z.array(
    z.object({
      segment_id: z.string(),
      label: z.string().min(1),
      why_md: z.string().min(1),
    }),
  ),
  tags: z.array(z.string().min(1)),
});

type Analysis = z.infer<typeof analysisSchema>;

function buildTranscriptBlock(
  segments: Segment[],
  scrubbed: string[],
): string {
  return segments
    .map(
      (s, i) =>
        `[seg ${s.id}] [${s.tStartMs}–${s.tEndMs}ms] ${s.speaker}: ${scrubbed[i]}`,
    )
    .join("\n");
}

function buildSystemPrompt(guide: Guide): string {
  return [
    "You are analyzing a completed user-research interview transcript.",
    `The study goal was: ${guide.goal}`,
    "",
    "Produce a structured analysis as JSON with these fields:",
    "- summary_md: a 150–300 word markdown summary structured around the " +
      "study goal — what was learned, not a play-by-play of the conversation.",
    "- chapters: 3–7 contiguous chapters {title, t_start_ms, t_end_ms} that " +
      "cover the session timeline in order, using the millisecond timestamps " +
      "from the transcript.",
    "- highlights: 3–8 {segment_id, label, why_md}. Each segment_id MUST be " +
      "copied exactly from a [seg <id>] marker in the transcript. Pick " +
      "quotable participant moments tied to the study goal. label is 2–5 " +
      "words; why_md is one sentence on why the moment matters.",
    "- tags: 3–8 short lowercase topic tags.",
  ].join("\n");
}

/**
 * Run (or re-run) analysis for a session: summary, chapters, highlights, tags,
 * then segment embeddings. Throws a clear error if the session or its
 * segments are missing.
 */
export async function analyzeSession(sessionId: string): Promise<void> {
  const session = await getSession(sessionId);
  if (!session) {
    throw new Error(`analyzeSession: session not found: ${sessionId}`);
  }

  const guide =
    (await getGuide(session.guideId)) ?? findGuide(session.guideId) ?? null;
  if (!guide) {
    throw new Error(
      `analyzeSession: guide not found for session ${sessionId} (guideId=${session.guideId})`,
    );
  }

  const segments = await getSegments(sessionId);
  if (segments.length === 0) {
    throw new Error(`analyzeSession: no segments for session ${sessionId}`);
  }

  // PII-scrub once; reuse for both the model call and embeddings.
  const scrubbed = segments.map((s) => scrub(s.text));

  const transcriptBlock = buildTranscriptBlock(segments, scrubbed);

  const analysis: Analysis = await completeStructured(analysisSchema, {
    system: buildSystemPrompt(guide),
    model: config.anthropicModel(),
    maxTokens: 4096,
    messages: [
      {
        role: "user",
        content: `Transcript:\n\n${transcriptBlock}`,
      },
    ],
  });

  // Post-validate. Drop highlights whose segment_id isn't in this session.
  const segmentIds = new Set(segments.map((s) => s.id));
  const validHighlights = analysis.highlights.filter((h) =>
    segmentIds.has(h.segment_id),
  );
  const dropped = analysis.highlights.length - validHighlights.length;
  if (dropped > 0) {
    console.warn(
      `analyzeSession: dropped ${dropped} highlight(s) with unknown segment ids`,
    );
  }

  // Clamp chapter times into [0, last segment t_end_ms].
  const lastEnd = segments[segments.length - 1].tEndMs;
  const clamp = (ms: number) => Math.min(Math.max(ms, 0), lastEnd);
  const chapters = analysis.chapters.map((c) => ({
    title: c.title,
    tStartMs: clamp(c.t_start_ms),
    tEndMs: clamp(c.t_end_ms),
  }));

  // Persist analysis.
  await replaceChapters(sessionId, chapters);
  await replaceHighlights(
    sessionId,
    validHighlights.map((h) => ({
      segmentId: h.segment_id,
      label: h.label,
      whyMd: h.why_md,
    })),
  );
  await replaceTags(sessionId, analysis.tags);
  await setSessionStatus(sessionId, "analyzed", {
    summaryMd: analysis.summary_md,
    // Only stamp endedAt the first time the session ends.
    endedAt: !session.endedAt,
  });

  // Embeddings: only fill segments that aren't embedded yet (idempotent).
  const toEmbed = segments
    .map((s, i) => ({ segment: s, text: scrubbed[i] }))
    .filter(({ segment }) => segment.embedding === null);

  if (toEmbed.length > 0) {
    const vectors = await embed(toEmbed.map((e) => e.text));
    for (let i = 0; i < toEmbed.length; i++) {
      await setSegmentEmbedding(toEmbed[i].segment.id, vectors[i]);
    }
  }
}
