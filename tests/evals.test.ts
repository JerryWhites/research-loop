/**
 * Token-free tests for the eval harness: gold-set integrity, the pure metric
 * computations, the mechanical faithfulness checks, and persona invariants.
 * Nothing here calls a model or the network — gold JSON and fixtures are
 * imported directly and every gold reference is re-validated mechanically
 * against the actual fixture turns.
 */

import { describe, expect, it } from "vitest";
import retrievalGold from "@/evals/gold/retrieval.json";
import askGold from "@/evals/gold/ask-questions.json";
import { computeRetrievalMetrics } from "@/evals/suites/retrieval";
import {
  mechanicalCitationChecks,
  type MechanicalCheck,
} from "@/evals/suites/faithfulness";
import { PERSONAS, QUICK_PERSONA_IDS } from "@/evals/personas/personas";
import type { AskResult } from "@/lib/search/ask";
import type { SeedSession } from "@/scripts/seed-data/types";
import { selfInterview } from "@/scripts/seed-data/self-interview";
import { researchMaya } from "@/scripts/seed-data/research-maya";
import { researchTomas } from "@/scripts/seed-data/research-tomas";
import { researchPriya } from "@/scripts/seed-data/research-priya";

const FIXTURES: SeedSession[] = [
  selfInterview,
  researchMaya,
  researchTomas,
  researchPriya,
];
const FIXTURE_BY_ID = new Map(FIXTURES.map((f) => [f.sessionId, f]));

interface GoldRef {
  sessionId: string;
  segmentIdx: number;
}
interface GoldEntry {
  question: string;
  gold: GoldRef[];
}
const goldEntries = retrievalGold.entries as GoldEntry[];
const askQuestions = askGold.questions as { id: string; question: string }[];

// ── retrieval gold-set integrity ────────────────────────────────────────────

describe("retrieval gold set", () => {
  it("has at least 20 entries", () => {
    expect(goldEntries.length).toBeGreaterThanOrEqual(20);
  });

  it("has no duplicate questions", () => {
    const qs = goldEntries.map((e) => e.question.trim().toLowerCase());
    expect(new Set(qs).size).toBe(qs.length);
  });

  it("every entry has 1–3 gold refs", () => {
    for (const e of goldEntries) {
      expect(e.gold.length).toBeGreaterThanOrEqual(1);
      expect(e.gold.length).toBeLessThanOrEqual(3);
    }
  });

  it("every gold ref points at an in-range PARTICIPANT turn", () => {
    for (const e of goldEntries) {
      for (const g of e.gold) {
        const fixture = FIXTURE_BY_ID.get(g.sessionId);
        expect(
          fixture,
          `unknown sessionId ${g.sessionId} in "${e.question}"`,
        ).toBeDefined();
        const turn = fixture!.turns[g.segmentIdx];
        expect(
          turn,
          `idx ${g.segmentIdx} out of range in ${g.sessionId}`,
        ).toBeDefined();
        expect(
          turn.speaker,
          `gold ${g.sessionId}[${g.segmentIdx}] for "${e.question}" is a ` +
            `${turn.speaker} turn, not participant`,
        ).toBe("participant");
      }
    }
  });

  it("covers all four fixtures and includes cross-session entries", () => {
    const sessions = new Set(
      goldEntries.flatMap((e) => e.gold.map((g) => g.sessionId)),
    );
    for (const f of FIXTURES) expect(sessions.has(f.sessionId)).toBe(true);
    const crossSession = goldEntries.filter(
      (e) => new Set(e.gold.map((g) => g.sessionId)).size > 1,
    );
    expect(crossSession.length).toBeGreaterThanOrEqual(2);
  });

  it("includes ~8 self-interview entries and the rest on research sessions", () => {
    const selfCount = goldEntries.filter((e) =>
      e.gold.some((g) => g.sessionId === "session-self-why-gq"),
    ).length;
    expect(selfCount).toBeGreaterThanOrEqual(6);
  });
});

// ── ask-questions integrity ─────────────────────────────────────────────────

describe("ask-questions gold set", () => {
  it("has at least 15 questions", () => {
    expect(askQuestions.length).toBeGreaterThanOrEqual(15);
  });

  it("has no duplicate questions and non-empty ids", () => {
    const qs = askQuestions.map((q) => q.question.trim().toLowerCase());
    expect(new Set(qs).size).toBe(qs.length);
    for (const q of askQuestions) {
      expect(q.id.length).toBeGreaterThan(0);
      expect(q.question.length).toBeGreaterThan(0);
    }
  });

  it("includes the two adversarial questions", () => {
    const ids = new Set(askQuestions.map((q) => q.id));
    expect(ids.has("unanswerable-pricing")).toBe(true);
    expect(ids.has("overgeneralize-everyone")).toBe(true);
  });
});

// ── computeRetrievalMetrics ──────────────────────────────────────────────────

describe("computeRetrievalMetrics", () => {
  it("returns zeros for an empty matrix", () => {
    expect(computeRetrievalMetrics([])).toEqual({
      recall5: 0,
      recall10: 0,
      mrr: 0,
    });
  });

  it("computes recall@5/@10 and MRR by hand, no-hit row contributes 0", () => {
    // q0: first hit at rank 1 → recall5 ✓ recall10 ✓ rr 1
    // q1: first hit at rank 3 → recall5 ✓ recall10 ✓ rr 1/3
    // q2: first hit at rank 8 → recall5 ✗ recall10 ✓ rr 1/8
    // q3: no hits            → recall5 ✗ recall10 ✗ rr 0
    const ranks = [[1], [5, 3], [8], []];
    const m = computeRetrievalMetrics(ranks);
    expect(m.recall5).toBeCloseTo(2 / 4, 10); // q0, q1
    expect(m.recall10).toBeCloseTo(3 / 4, 10); // q0, q1, q2
    expect(m.mrr).toBeCloseTo((1 + 1 / 3 + 1 / 8 + 0) / 4, 10);
  });

  it("uses the BEST (lowest) rank in a multi-hit row", () => {
    const m = computeRetrievalMetrics([[9, 2, 6]]);
    expect(m.recall5).toBe(1);
    expect(m.mrr).toBeCloseTo(1 / 2, 10);
  });
});

// ── mechanical faithfulness checks ──────────────────────────────────────────

function askResult(over: Partial<AskResult> = {}): AskResult {
  return {
    answerMd: "Claim one [1]. Claim two [2].",
    citations: [
      {
        n: 1,
        segmentId: "s1",
        sessionId: "x",
        participantLabel: "p",
        quote: "synthesis takes a week",
        tStartMs: 0,
        deepLink: "http://x/sessions/x#t=0",
      },
      {
        n: 2,
        segmentId: "s2",
        sessionId: "x",
        participantLabel: "p",
        quote: "I love Maze",
        tStartMs: 0,
        deepLink: "http://x/sessions/x#t=0",
      },
    ],
    ...over,
  };
}

describe("mechanicalCitationChecks", () => {
  const fullText = new Map([
    ["s1", "Honestly synthesis takes a week, every week."],
    ["s2", "I love Maze for unmoderated tests."],
  ]);

  it("passes when markers resolve and quotes are verbatim substrings", () => {
    const r: MechanicalCheck = mechanicalCitationChecks(askResult(), fullText);
    expect(r.allMarkersResolved).toBe(true);
    expect(r.allQuotesVerbatim).toBe(true);
    expect(r.unresolvedMarkers).toEqual([]);
    expect(r.nonVerbatimCitations).toEqual([]);
  });

  it("flags a marker with no matching citation object", () => {
    const r = mechanicalCitationChecks(
      askResult({ answerMd: "Claim [1] and phantom [3]." }),
      fullText,
    );
    expect(r.allMarkersResolved).toBe(false);
    expect(r.unresolvedMarkers).toEqual([3]);
  });

  it("flags a citation whose quote is not a verbatim substring", () => {
    const r = mechanicalCitationChecks(
      askResult({
        citations: [
          {
            n: 1,
            segmentId: "s1",
            sessionId: "x",
            participantLabel: "p",
            quote: "a quote that does not appear",
            tStartMs: 0,
            deepLink: "http://x/sessions/x#t=0",
          },
        ],
        answerMd: "Only one claim [1].",
      }),
      fullText,
    );
    expect(r.allQuotesVerbatim).toBe(false);
    expect(r.nonVerbatimCitations).toEqual([1]);
  });

  it("treats a missing segment as non-verbatim", () => {
    const r = mechanicalCitationChecks(askResult(), new Map());
    expect(r.allQuotesVerbatim).toBe(false);
    expect(r.nonVerbatimCitations).toEqual([1, 2]);
  });
});

// ── personas ─────────────────────────────────────────────────────────────────

describe("PERSONAS", () => {
  it("has exactly 12 personas with unique ids", () => {
    expect(PERSONAS.length).toBe(12);
    const ids = PERSONAS.map((p) => p.id);
    expect(new Set(ids).size).toBe(12);
  });

  it("every persona has a non-empty prompt, name, and challenge", () => {
    for (const p of PERSONAS) {
      expect(p.systemPrompt.trim().length).toBeGreaterThan(0);
      expect(p.name.trim().length).toBeGreaterThan(0);
      expect(p.challenge.trim().length).toBeGreaterThan(0);
    }
  });

  it("QUICK_PERSONA_IDS is a subset of persona ids", () => {
    const ids = new Set(PERSONAS.map((p) => p.id));
    expect(QUICK_PERSONA_IDS.length).toBe(3);
    for (const id of QUICK_PERSONA_IDS) expect(ids.has(id)).toBe(true);
    expect(QUICK_PERSONA_IDS).toEqual(["terse", "rambler", "off-topic"]);
  });
});
