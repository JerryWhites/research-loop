/**
 * MCP tool definitions — the single source of truth for the repository's
 * agent-facing surface. Kept free of any Next.js import so the route handler
 * AND the token-free tests can both consume these.
 *
 * Design (BUILD_PLAN §3, and the reviewer is a CTO who just shipped his own
 * MCP server):
 *  - Small surface: 5 tools, not 25.
 *  - Action-oriented descriptions that say when to use AND when not to, and
 *    document the response shape inline (agents read descriptions to route).
 *  - Compact JSON responses with stable snake_case keys, no prose wrappers —
 *    handlers return plain JSON-serializable objects.
 *
 * Each tool keeps its input schema as a `z.object(...)` here so it is testable
 * standalone; the route adapts `.shape` (a ZodRawShape) to mcp-handler's
 * `registerTool`, which is the actual API of the installed mcp-handler@1.1.0 /
 * @modelcontextprotocol/sdk@1.26.0.
 */

import { z } from "zod";
import {
  listSessions,
  getSession,
  getChapters,
  getHighlights,
  getTags,
  getSegment,
  getLatestEvalRuns,
} from "@/lib/db/queries";
import { searchRepository, deepLinkFor } from "@/lib/search/retrieve";
import { askRepository } from "@/lib/search/ask";

export interface McpToolDef<I> {
  name: string;
  description: string;
  inputSchema: z.ZodObject<z.ZodRawShape, "strip", z.ZodTypeAny, I>;
  handler: (input: I) => Promise<unknown>; // JSON-serializable result
}

/** Narrowing helper so `tools` can hold heterogeneous tool defs as a tuple. */
function defineTool<I>(def: McpToolDef<I>): McpToolDef<I> {
  return def;
}

/** First sentence of a markdown blob, or null. Used for one-line summaries. */
function firstSentence(md: string | null): string | null {
  if (!md) return null;
  const trimmed = md.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^.*?[.!?](\s|$)/s);
  return (match ? match[0] : trimmed).trim();
}

// ── 1. list_sessions ────────────────────────────────────────────────────

const listSessionsTool = defineTool({
  name: "list_sessions",
  description:
    "List every research session in the repository with light metadata: " +
    "id, participant_label, guide_title, started_at, status, and a " +
    "one_line_summary (first sentence of the analysis summary, or null if " +
    "not analyzed yet). Use this to discover what sessions exist before " +
    "drilling into one with get_session. Do NOT use it to search transcript " +
    "content — use search_repository or ask_repository for that. " +
    "Returns { sessions: [{ id, participant_label, guide_title, " +
    "started_at, status, one_line_summary }] }.",
  inputSchema: z.object({}),
  handler: async () => {
    const sessions = await listSessions();
    const { getGuide } = await import("@/lib/db/queries");
    const guideTitle = new Map<string, string>();
    const out = [];
    for (const s of sessions) {
      if (!guideTitle.has(s.guideId)) {
        const g = await getGuide(s.guideId);
        guideTitle.set(s.guideId, g?.title ?? "");
      }
      out.push({
        id: s.id,
        participant_label: s.participantLabel,
        guide_title: guideTitle.get(s.guideId) ?? "",
        started_at: s.startedAt,
        status: s.status,
        one_line_summary: firstSentence(s.summaryMd),
      });
    }
    return { sessions: out };
  },
});

// ── 2. get_session ──────────────────────────────────────────────────────

const getSessionTool = defineTool({
  name: "get_session",
  description:
    "Get the full analyzed view of ONE research session by id: summary, " +
    "chapters, highlights (each with the quoted segment text and a deep " +
    "link), and tags. Use this once you know which session you care about " +
    "(e.g. from list_sessions). Do NOT use it for cross-session questions — " +
    "use ask_repository for those. Returns { id, participant_label, " +
    "guide_title, status, started_at, ended_at, summary_md, chapters: " +
    "[{ title, t_start_ms, t_end_ms }], highlights: [{ segment_id, label, " +
    "why_md, quote, deep_link }], tags: [string] }.",
  inputSchema: z.object({ session_id: z.string().min(1) }),
  handler: async ({ session_id }) => {
    const session = await getSession(session_id);
    if (!session) {
      return { error: "not_found", session_id };
    }
    const { getGuide } = await import("@/lib/db/queries");
    const guide = await getGuide(session.guideId);
    const [chapters, highlights, tags] = await Promise.all([
      getChapters(session_id),
      getHighlights(session_id),
      getTags(session_id),
    ]);
    const highlightsOut = [];
    for (const h of highlights) {
      const seg = await getSegment(h.segmentId);
      highlightsOut.push({
        segment_id: h.segmentId,
        label: h.label,
        why_md: h.whyMd,
        quote: seg?.text ?? "",
        deep_link: seg
          ? deepLinkFor(seg.sessionId, seg.tStartMs)
          : null,
      });
    }
    return {
      id: session.id,
      participant_label: session.participantLabel,
      guide_title: guide?.title ?? "",
      status: session.status,
      started_at: session.startedAt,
      ended_at: session.endedAt,
      summary_md: session.summaryMd,
      chapters: chapters.map((c) => ({
        title: c.title,
        t_start_ms: c.tStartMs,
        t_end_ms: c.tEndMs,
      })),
      highlights: highlightsOut,
      tags,
    };
  },
});

// ── 3. search_repository ────────────────────────────────────────────────

const searchRepositoryTool = defineTool({
  name: "search_repository",
  description:
    "Semantic quote search across all transcripts. Returns the raw " +
    "supporting evidence — the most relevant participant quotes — with " +
    "their location and a deep link, but no synthesized answer. Use this " +
    "when you want to inspect the underlying quotes yourself; use " +
    "ask_repository instead when you want a synthesized, cited answer to a " +
    "question. top_k is 1-20 (default 8). Returns { results: [{ segment_id, " +
    "session_id, speaker, quote, participant_label, t_start_ms, t_end_ms, " +
    "score, deep_link }] }.",
  inputSchema: z.object({
    query: z.string().min(1),
    top_k: z.number().int().min(1).max(20).optional(),
  }),
  handler: async ({ query, top_k }) => {
    const quotes = await searchRepository(query, { topK: top_k ?? 8 });
    return {
      results: quotes.map((q) => ({
        segment_id: q.segmentId,
        session_id: q.sessionId,
        speaker: q.speaker,
        quote: q.text,
        participant_label: q.participantLabel,
        t_start_ms: q.tStartMs,
        t_end_ms: q.tEndMs,
        score: q.score,
        deep_link: q.deepLink,
      })),
    };
  },
});

// ── 4. ask_repository ───────────────────────────────────────────────────

const askRepositoryTool = defineTool({
  name: "ask_repository",
  description:
    "Ask a natural-language question across the entire research repository " +
    "and get a synthesized answer where EVERY claim carries an inline [n] " +
    "citation marker that resolves to a specific quote in citations. This " +
    "is the primary entry point for 'what did participants say/think about " +
    "X' — it both finds and synthesizes the evidence. Prefer this over " +
    "search_repository unless you specifically want raw quotes. Returns " +
    "{ answer_md, citations: [{ n, segment_id, session_id, " +
    "participant_label, quote, t_start_ms, deep_link }] }.",
  inputSchema: z.object({ question: z.string().min(1) }),
  handler: async ({ question }) => {
    const result = await askRepository(question);
    return {
      answer_md: result.answerMd,
      citations: result.citations.map((c) => ({
        n: c.n,
        segment_id: c.segmentId,
        session_id: c.sessionId,
        participant_label: c.participantLabel,
        quote: c.quote,
        t_start_ms: c.tStartMs,
        deep_link: c.deepLink,
      })),
    };
  },
});

// ── 5. get_eval_results ─────────────────────────────────────────────────

const getEvalResultsTool = defineTool({
  name: "get_eval_results",
  description:
    "Get the latest quality numbers for this system itself: moderator " +
    "quality, retrieval recall, and citation faithfulness, one entry per " +
    "eval suite. Use this when asked how good, accurate, or trustworthy the " +
    "system is — the numbers are honest and self-reported. Returns " +
    "{ runs: [{ suite, model, score, created_at }] }, or { runs: [], note } " +
    "when no eval runs have been recorded yet.",
  inputSchema: z.object({}),
  handler: async () => {
    const runs = await getLatestEvalRuns();
    if (runs.length === 0) {
      return { runs: [], note: "no eval runs recorded yet" };
    }
    return {
      runs: runs.map((r) => ({
        suite: r.suite,
        model: r.model,
        score: r.score,
        created_at: r.createdAt,
      })),
    };
  },
});

/**
 * All tools, in a stable order. Typed as McpToolDef<unknown> for uniform
 * iteration by the route; each retains its own precise input schema/handler.
 */
export const tools: McpToolDef<any>[] = [
  listSessionsTool,
  getSessionTool,
  searchRepositoryTool,
  askRepositoryTool,
  getEvalResultsTool,
];

export {
  listSessionsTool,
  getSessionTool,
  searchRepositoryTool,
  askRepositoryTool,
  getEvalResultsTool,
};
