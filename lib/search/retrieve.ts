/**
 * Semantic retrieval over the research repository.
 *
 * Pipeline: embed the query once, brute-force cosine over every segment that
 * has an embedding, take the top 12 candidates, then (optionally) ask a cheap
 * model to rerank them and keep the best `topK`.
 *
 * Design decisions:
 *  - We only return PARTICIPANT speech by default. Moderator turns are
 *    questions/prompts, not evidence — quoting "so tell me about X" back as a
 *    research finding would be misleading. Callers that genuinely want both
 *    sides (e.g. coverage debugging) can pass `includeModerator: true`.
 *  - Brute force, no vector index: a few hundred segments cosine in
 *    microseconds. See lib/search/cosine.ts and the README tradeoffs note.
 *  - Rerank degrades gracefully: any model/parse error falls back to plain
 *    cosine order, so retrieval still works with a flaky or keyless model.
 *  - The cosine score is preserved on the returned quotes even after rerank,
 *    so downstream consumers always see a real similarity number.
 */

import { z } from "zod";
import { config } from "@/lib/env";
import { embedOne } from "@/lib/llm/openai";
import { completeStructured } from "@/lib/llm/anthropic";
import { topKByCosine } from "@/lib/search/cosine";
import {
  getAllSegments,
  listSessions,
  getGuide,
} from "@/lib/db/queries";
import type { Segment, Session, Speaker } from "@/lib/db/types";

export interface RetrievedQuote {
  segmentId: string;
  sessionId: string;
  participantLabel: string;
  guideTitle: string;
  speaker: Speaker;
  text: string;
  tStartMs: number;
  tEndMs: number;
  score: number; // cosine similarity (or rerank-preserved cosine)
  deepLink: string; // `${publicBaseUrl}/sessions/${sessionId}#t=${tStartMs}`
}

export interface SearchOptions {
  topK?: number; // default 8
  rerank?: boolean; // default true
  includeModerator?: boolean; // default false
}

/** How many cosine candidates we hand to the (optional) reranker. */
const CANDIDATE_POOL = 12;

/**
 * Pure deep-link builder. Kept pure so ask.ts and tests can use it without a
 * DB or network. No trailing slash on the base URL (see config.publicBaseUrl).
 */
export function deepLinkFor(sessionId: string, tStartMs: number): string {
  return `${config.publicBaseUrl()}/sessions/${sessionId}#t=${tStartMs}`;
}

/**
 * Reorder `candidates` according to a model-supplied ranking of indices
 * (best first). Indices that are out of range or duplicated are ignored;
 * candidates the model omitted are dropped. If `ranked` is empty (or nothing
 * valid survives), fall back to the original cosine order. Pure + testable.
 */
export function applyRanking<T>(
  candidates: T[],
  ranked: number[],
  topK: number,
): T[] {
  const seen = new Set<number>();
  const ordered: T[] = [];
  for (const i of ranked) {
    if (!Number.isInteger(i) || i < 0 || i >= candidates.length) continue;
    if (seen.has(i)) continue;
    seen.add(i);
    ordered.push(candidates[i]);
  }
  const result = ordered.length > 0 ? ordered : candidates.slice();
  return result.slice(0, Math.max(0, topK));
}

const rankSchema = z.object({ ranked: z.array(z.number()) });

/** Ask the fast model to rank candidate texts by relevance to the query. */
async function rerankCandidates(
  query: string,
  candidates: RetrievedQuote[],
  topK: number,
): Promise<RetrievedQuote[]> {
  try {
    const numbered = candidates
      .map((c, i) => `[${i}] ${c.text}`)
      .join("\n");
    const { ranked } = await completeStructured(rankSchema, {
      model: config.anthropicFastModel(),
      maxTokens: 256,
      system:
        "You rank candidate quotes by relevance to a search query. " +
        "Return JSON {\"ranked\": number[]} listing candidate indices " +
        "from most to least relevant. Omit clearly irrelevant candidates. " +
        "Use only the indices shown in brackets.",
      messages: [
        {
          role: "user",
          content: `Query: ${query}\n\nCandidates:\n${numbered}`,
        },
      ],
    });
    return applyRanking(candidates, ranked, topK);
  } catch {
    // Degrade gracefully: any error → cosine order, truncated to topK.
    return candidates.slice(0, topK);
  }
}

/**
 * Search the whole repository for quotes relevant to `query`.
 * Returns up to `topK` quotes ordered best-first.
 */
export async function searchRepository(
  query: string,
  opts: SearchOptions = {},
): Promise<RetrievedQuote[]> {
  const topK = opts.topK ?? 8;
  const rerank = opts.rerank ?? true;
  const includeModerator = opts.includeModerator ?? false;

  const queryVec = await embedOne(query);

  const all = await getAllSegments();
  const eligible = all.filter(
    (s) =>
      s.embedding != null &&
      (includeModerator || s.speaker === "participant"),
  );
  if (eligible.length === 0) return [];

  const scored = topKByCosine(
    queryVec,
    eligible,
    (s) => s.embedding as number[],
    CANDIDATE_POOL,
  );

  // Resolve participant label + guide title, loading sessions once and
  // caching each distinct guide lookup.
  const sessions = await listSessions();
  const sessionById = new Map<string, Session>(
    sessions.map((s) => [s.id, s]),
  );
  const guideTitleCache = new Map<string, string>();
  async function guideTitleForSession(sessionId: string): Promise<string> {
    const session = sessionById.get(sessionId);
    if (!session) return "";
    const cached = guideTitleCache.get(session.guideId);
    if (cached !== undefined) return cached;
    const guide = await getGuide(session.guideId);
    const title = guide?.title ?? "";
    guideTitleCache.set(session.guideId, title);
    return title;
  }

  const candidates: RetrievedQuote[] = [];
  for (const { item, score } of scored) {
    const seg: Segment = item;
    const session = sessionById.get(seg.sessionId);
    candidates.push({
      segmentId: seg.id,
      sessionId: seg.sessionId,
      participantLabel: session?.participantLabel ?? "",
      guideTitle: await guideTitleForSession(seg.sessionId),
      speaker: seg.speaker,
      text: seg.text,
      tStartMs: seg.tStartMs,
      tEndMs: seg.tEndMs,
      score,
      deepLink: deepLinkFor(seg.sessionId, seg.tStartMs),
    });
  }

  if (rerank && candidates.length > topK) {
    return rerankCandidates(query, candidates, topK);
  }
  return candidates.slice(0, topK);
}
