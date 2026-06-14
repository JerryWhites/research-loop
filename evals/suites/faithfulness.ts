/**
 * Faithfulness eval suite: are the citations in an Ask answer real and do they
 * actually support the claims they're attached to? This is the property the
 * whole demo advertises, so we check it two ways:
 *
 *  1. Mechanically (pure, token-free, exported for tests): every `[n]` marker
 *     in the answer resolves to a returned citation, and every citation's quote
 *     is a verbatim substring of the cited segment's text in the DB. A model
 *     that cites a phantom quote fails this with no judgment call.
 *  2. With a checker model: decompose the answer into atomic claims and, per
 *     claim, decide whether it is cited and whether the cited quote supports it
 *     — the checker sees ONLY the quoted segments, nothing else, so "supported"
 *     means "supported by what was actually cited".
 *
 * Design decisions:
 *  - The mechanical checks need only the AskResult + the DB, so they live in a
 *    pure function (`mechanicalCitationChecks`) that the token-free test drives
 *    on synthetic inputs.
 *  - The unanswerable adversarial question scores as faithful iff the answer
 *    declines to invent; we tell the checker to treat an honest "no material"
 *    answer (zero claims) as fully faithful.
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { config } from "@/lib/env";
import { completeStructured } from "@/lib/llm/anthropic";
import { askRepository, parseCitationMarkers } from "@/lib/search/ask";
import type { AskResult } from "@/lib/search/ask";
import { getSegment } from "@/lib/db/queries";

export interface AskQuestion {
  id: string;
  question: string;
}

const QUESTIONS_PATH = fileURLToPath(
  new URL("../gold/ask-questions.json", import.meta.url),
);

export async function loadAskQuestions(): Promise<AskQuestion[]> {
  const raw = JSON.parse(await readFile(QUESTIONS_PATH, "utf8")) as {
    questions: AskQuestion[];
  };
  return raw.questions;
}

// ── mechanical checks (pure, token-free) ────────────────────────────────────

export interface MechanicalCheck {
  /** Every [n] marker in the answer has a matching returned citation. */
  allMarkersResolved: boolean;
  /** [n] markers in the answer with no matching citation object. */
  unresolvedMarkers: number[];
  /** Every citation's quote is a verbatim substring of its segment text. */
  allQuotesVerbatim: boolean;
  /** Citation numbers whose quote was NOT a verbatim substring. */
  nonVerbatimCitations: number[];
}

/**
 * Run the two mechanical faithfulness checks on an AskResult. `segmentText`
 * maps a segmentId to the authoritative segment text from the DB; a verbatim
 * check fails (counts as non-verbatim) if the segment is missing from the map.
 * Pure — no DB or network — so tests drive it directly.
 */
export function mechanicalCitationChecks(
  result: AskResult,
  segmentText: Map<string, string>,
): MechanicalCheck {
  const markers = parseCitationMarkers(result.answerMd);
  const citedNs = new Set(result.citations.map((c) => c.n));

  const unresolvedMarkers = markers.filter((n) => !citedNs.has(n));

  const nonVerbatimCitations: number[] = [];
  for (const c of result.citations) {
    const text = segmentText.get(c.segmentId);
    if (text == null || !text.includes(c.quote)) {
      nonVerbatimCitations.push(c.n);
    }
  }

  return {
    allMarkersResolved: unresolvedMarkers.length === 0,
    unresolvedMarkers,
    allQuotesVerbatim: nonVerbatimCitations.length === 0,
    nonVerbatimCitations,
  };
}

// ── checker model (atomic-claim decomposition) ──────────────────────────────

const claimSchema = z.object({
  claim: z.string(),
  cited: z.boolean(),
  citation_ns: z.array(z.number()),
  supported: z.enum(["yes", "partial", "no"]),
});

const checkerSchema = z.object({
  /** True iff the answer correctly declined to answer for lack of material. */
  declined_for_lack_of_material: z.boolean(),
  claims: z.array(claimSchema),
});

export type CheckerClaim = z.infer<typeof claimSchema>;
export type CheckerVerdict = z.infer<typeof checkerSchema>;

const CHECKER_SYSTEM = [
  "You are a strict citation-faithfulness checker for a research-repository",
  "Q&A system. You are given a QUESTION, an ANSWER that contains inline [n]",
  "citation markers, and the exact quoted text behind each [n]. You see ONLY",
  "those quotes — no other source material.",
  "",
  "Decompose the answer into atomic factual claims (one verifiable assertion",
  "each). For every claim return:",
  "  - claim: the assertion, in your words.",
  "  - cited: true if the claim carries at least one [n] marker.",
  "  - citation_ns: the [n] numbers attached to that claim (empty if none).",
  "  - supported: 'yes' if the cited quote(s) clearly state or directly imply",
  "    the claim; 'partial' if they only loosely relate or support part of it;",
  "    'no' if the quotes do not back the claim (or the claim is uncited).",
  "Judge support ONLY against the quoted text shown to you. Do not use outside",
  "knowledge. If the answer honestly declines because the repository has no",
  "relevant material, set declined_for_lack_of_material=true and return an",
  "empty claims array — that is the faithful response to an unanswerable",
  "question.",
].join("\n");

function checkerUserBlock(question: string, result: AskResult): string {
  const quotes =
    result.citations.length === 0
      ? "(the answer cites no quotes)"
      : result.citations
          .map((c) => `[${c.n}] "${c.quote}"`)
          .join("\n");
  return [
    `QUESTION: ${question}`,
    "",
    "ANSWER:",
    result.answerMd,
    "",
    "QUOTED SEGMENTS BEHIND THE MARKERS:",
    quotes,
  ].join("\n");
}

export interface AskQuestionResult {
  id: string;
  question: string;
  mechanical: MechanicalCheck;
  verdict: CheckerVerdict;
}

export interface FaithfulnessResult {
  /** % of claims (across all answers) that carry a citation. */
  pctClaimsCited: number;
  /** % of cited claims whose support is "yes". */
  pctCitationsFaithful: number;
  /** % of cited claims whose support is "partial". */
  pctPartial: number;
  /** % of answers whose every [n] marker resolved to a citation. */
  pctMarkersResolved: number;
  /** % of answers where every citation quote was verbatim in the DB. */
  pctQuotesVerbatim: number;
  n: number;
  model: string;
  perQuestion: AskQuestionResult[];
}

/** Build the segmentId→text map an answer's citations need (DB-backed). */
async function segmentTextMap(result: AskResult): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const c of result.citations) {
    if (map.has(c.segmentId)) continue;
    const seg = await getSegment(c.segmentId);
    if (seg) map.set(c.segmentId, seg.text);
  }
  return map;
}

/** Run the checker for one already-produced AskResult. */
export async function checkAnswer(
  question: string,
  result: AskResult,
): Promise<AskQuestionResult> {
  const mechanical = mechanicalCitationChecks(
    result,
    await segmentTextMap(result),
  );
  const verdict = await completeStructured(checkerSchema, {
    model: config.anthropicModel(),
    maxTokens: 2048,
    system: CHECKER_SYSTEM,
    messages: [
      { role: "user", content: checkerUserBlock(question, result) },
    ],
  });
  return { id: "", question, mechanical, verdict };
}

export interface RunFaithfulnessOptions {
  /** Cap the number of questions (used by --quick → 6). */
  limit?: number;
}

/** Aggregate per-question results into the suite's summary metrics. */
export function aggregateFaithfulness(
  perQuestion: AskQuestionResult[],
  model: string,
): FaithfulnessResult {
  let totalClaims = 0;
  let citedClaims = 0;
  let faithfulCited = 0;
  let partialCited = 0;
  let markersOk = 0;
  let verbatimOk = 0;

  for (const r of perQuestion) {
    for (const claim of r.verdict.claims) {
      totalClaims += 1;
      if (claim.cited) {
        citedClaims += 1;
        if (claim.supported === "yes") faithfulCited += 1;
        else if (claim.supported === "partial") partialCited += 1;
      }
    }
    if (r.mechanical.allMarkersResolved) markersOk += 1;
    if (r.mechanical.allQuotesVerbatim) verbatimOk += 1;
  }

  const n = perQuestion.length;
  const pct = (num: number, den: number) => (den === 0 ? 1 : num / den);

  return {
    pctClaimsCited: pct(citedClaims, totalClaims),
    pctCitationsFaithful: pct(faithfulCited, citedClaims),
    pctPartial: pct(partialCited, citedClaims),
    pctMarkersResolved: pct(markersOk, n),
    pctQuotesVerbatim: pct(verbatimOk, n),
    n,
    model,
    perQuestion,
  };
}

/**
 * Run the full faithfulness suite: ask each question, run mechanical + checker
 * faithfulness on each answer, and aggregate. Needs Anthropic + OpenAI keys
 * (askRepository embeds + synthesizes) and an embedded repository.
 */
export async function runFaithfulnessSuite(
  opts: RunFaithfulnessOptions = {},
): Promise<FaithfulnessResult> {
  let questions = await loadAskQuestions();
  if (opts.limit != null) questions = questions.slice(0, opts.limit);

  const perQuestion: AskQuestionResult[] = [];
  for (const q of questions) {
    const answer = await askRepository(q.question);
    const checked = await checkAnswer(q.question, answer);
    perQuestion.push({ ...checked, id: q.id });
  }

  return aggregateFaithfulness(perQuestion, config.anthropicModel());
}
