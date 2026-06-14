/**
 * Retrieval eval suite: how well does semantic search surface the participant
 * turns that actually answer a question? We run every gold question through
 * `searchRepository` twice — embedding-only and embedding+rerank — and report
 * recall@5, recall@10, and MRR for each, so the README can show what the
 * rerank step buys.
 *
 * Design decisions:
 *  - The metric math is a PURE function (`computeRetrievalMetrics`) over a
 *    rank matrix, exported and unit-tested token-free. The suite itself only
 *    builds that matrix (which needs embeddings + a live embed call).
 *  - Gold is referenced by sessionId + turn index; we resolve each idx to a
 *    real segment id via getSegments(sessionId)[idx] at run time, so the gold
 *    file stays readable prose-indices and never hard-codes random UUIDs.
 *  - A question can list gold from multiple sessions (cross-session questions);
 *    a retrieved segment is a HIT if it matches ANY listed gold segment id.
 *  - We fail fast with a friendly message if the repository has no embeddings
 *    (the seeded DB exists but `npm run seed` was run without keys), because
 *    every search would otherwise silently return nothing.
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { searchRepository } from "@/lib/search/retrieve";
import { getSegments, getAllSegments } from "@/lib/db/queries";
import { config } from "@/lib/env";

export interface GoldRef {
  sessionId: string;
  segmentIdx: number;
}

export interface GoldEntry {
  question: string;
  gold: GoldRef[];
}

export interface RetrievalMetrics {
  recall5: number;
  recall10: number;
  mrr: number;
}

export interface RetrievalResult {
  embeddingOnly: RetrievalMetrics;
  reranked: RetrievalMetrics;
  n: number;
  model: string;
}

const GOLD_PATH = fileURLToPath(
  new URL("../gold/retrieval.json", import.meta.url),
);

/** Load + shape the gold file (drops the leading `_comment` key). */
export async function loadRetrievalGold(): Promise<GoldEntry[]> {
  const raw = JSON.parse(await readFile(GOLD_PATH, "utf8")) as {
    entries: GoldEntry[];
  };
  return raw.entries;
}

/**
 * Pure metric computation over a rank matrix. `ranks[i]` is the list of 1-based
 * ranks at which question i's gold segments were retrieved (one entry per gold
 * segment that was found; gold segments not retrieved contribute nothing). A
 * row with no hits at all (empty array) contributes 0 to every metric.
 *
 * - recall@k: fraction of questions with at least one hit at rank ≤ k.
 * - MRR: mean over questions of 1/(rank of first hit), 0 if no hit.
 *
 * Exported and unit-tested without any model call.
 */
export function computeRetrievalMetrics(
  ranks: number[][],
): RetrievalMetrics {
  const n = ranks.length;
  if (n === 0) return { recall5: 0, recall10: 0, mrr: 0 };

  let hits5 = 0;
  let hits10 = 0;
  let rrSum = 0;

  for (const row of ranks) {
    const best = row.length > 0 ? Math.min(...row) : Infinity;
    if (best <= 5) hits5 += 1;
    if (best <= 10) hits10 += 1;
    if (Number.isFinite(best)) rrSum += 1 / best;
  }

  return {
    recall5: hits5 / n,
    recall10: hits10 / n,
    mrr: rrSum / n,
  };
}

/** Thrown when the repository has no embeddings to search over. */
export class MissingEmbeddingsError extends Error {
  constructor() {
    super(
      "Retrieval suite needs an embedded repository, but no segment has an " +
        "embedding. Run `npm run seed` with ANTHROPIC_API_KEY and " +
        "OPENAI_API_KEY set (or `npm run seed -- --analyze-only` after adding " +
        "keys) so segments get embedded, then re-run the evals.",
    );
    this.name = "MissingEmbeddingsError";
  }
}

/**
 * Resolve each gold ref to the segment id at that turn index, caching the
 * getSegments call per session. Throws if a ref is out of range (the gold
 * file and fixtures have drifted) — the token-free integrity test should
 * catch that long before a live run does.
 */
async function resolveGoldSegmentIds(
  entries: GoldEntry[],
): Promise<Set<string>[]> {
  const cache = new Map<string, string[]>();
  async function segsFor(sessionId: string): Promise<string[]> {
    const cached = cache.get(sessionId);
    if (cached) return cached;
    const ids = (await getSegments(sessionId)).map((s) => s.id);
    cache.set(sessionId, ids);
    return ids;
  }

  const out: Set<string>[] = [];
  for (const entry of entries) {
    const ids = new Set<string>();
    for (const g of entry.gold) {
      const segIds = await segsFor(g.sessionId);
      const id = segIds[g.segmentIdx];
      if (!id) {
        throw new Error(
          `gold ref out of range: ${g.sessionId}[${g.segmentIdx}] ` +
            `(session has ${segIds.length} turns)`,
        );
      }
      ids.add(id);
    }
    out.push(ids);
  }
  return out;
}

/**
 * Build the rank matrix for one rerank setting: for each question, the 1-based
 * ranks (within the topK=10 results) of every retrieved segment that is gold.
 */
async function ranksFor(
  entries: GoldEntry[],
  goldIds: Set<string>[],
  rerank: boolean,
): Promise<number[][]> {
  const ranks: number[][] = [];
  for (let i = 0; i < entries.length; i++) {
    const results = await searchRepository(entries[i].question, {
      topK: 10,
      rerank,
    });
    const gold = goldIds[i];
    const hitRanks: number[] = [];
    results.forEach((r, idx) => {
      if (gold.has(r.segmentId)) hitRanks.push(idx + 1);
    });
    ranks.push(hitRanks);
  }
  return ranks;
}

export interface RunRetrievalOptions {
  /** Cap the number of questions (used by --quick → 10). */
  limit?: number;
}

/**
 * Run the retrieval suite. Fails fast (MissingEmbeddingsError) when the
 * repository has no embeddings. Returns metrics for both rerank settings.
 */
export async function runRetrievalSuite(
  opts: RunRetrievalOptions = {},
): Promise<RetrievalResult> {
  const allSegments = await getAllSegments();
  const embedded = allSegments.filter((s) => s.embedding != null).length;
  if (embedded === 0) {
    throw new MissingEmbeddingsError();
  }

  let entries = await loadRetrievalGold();
  if (opts.limit != null) entries = entries.slice(0, opts.limit);

  const goldIds = await resolveGoldSegmentIds(entries);

  const embeddingOnlyRanks = await ranksFor(entries, goldIds, false);
  const rerankedRanks = await ranksFor(entries, goldIds, true);

  return {
    embeddingOnly: computeRetrievalMetrics(embeddingOnlyRanks),
    reranked: computeRetrievalMetrics(rerankedRanks),
    n: entries.length,
    model: config.embedModel(),
  };
}
