/**
 * Moderator eval suite: simulate a full text interview between each scripted
 * persona bot and the real moderator brain (`moderatorStep`), then have an LLM
 * judge score the transcript on a four-dimension rubric.
 *
 * Design decisions:
 *  - The persona bot runs on the FAST model (cheap, many turns) via `complete`;
 *    the moderator runs on its default model via `moderatorStep`, so the eval
 *    exercises exactly the brain text mode ships.
 *  - The persona bot's temperature is the seeding mechanism: `--seeds N` reruns
 *    the same persona N times at temperature 0.8 and we report mean±range, so
 *    a single lucky/unlucky run doesn't define the score.
 *  - We report BOTH the judge's coverage score and a mechanical coverage ratio
 *    computed from the moderator's own final state (covered ∩ priority-1 /
 *    priority-1). Divergence between the two is itself a signal worth seeing.
 *  - Hard cap of 22 moderator turns so a persona that never lets the interview
 *    close (contrarian, distracted) can't loop forever.
 *  - The aggregation (`aggregateModerator`) is pure and could be unit-tested,
 *    but per the guide the token-free tests cover personas + metrics elsewhere;
 *    this file's value is the simulation + judge prompt.
 */

import { z } from "zod";
import { config } from "@/lib/env";
import { complete, completeStructured } from "@/lib/llm/anthropic";
import {
  moderatorStep,
  initialModeratorState,
  type ModeratorState,
  type TranscriptTurn,
} from "@/lib/moderator/textLoop";
import { GUIDE_RESEARCH } from "@/lib/moderator/guide";
import type { Guide } from "@/lib/db/types";
import { PERSONAS, QUICK_PERSONA_IDS, type Persona } from "@/evals/personas/personas";

/** Hard cap on moderator turns per interview (guards non-closing personas). */
const MAX_MODERATOR_TURNS = 22;
/** Temperature for the persona bot — also the per-seed randomness source. */
const PERSONA_TEMPERATURE = 0.8;

export interface RubricScores {
  coverage: number;
  probing: number;
  neutrality: number;
  flow: number;
}

// ── interview simulation ────────────────────────────────────────────────────

export interface Interview {
  transcript: TranscriptTurn[];
  finalState: ModeratorState;
}

/**
 * Produce the persona bot's next reply given the transcript so far. The bot
 * only ever sees the moderator's lines as "user" turns and its own as
 * "assistant", so it stays in first-person character.
 */
async function personaReply(
  persona: Persona,
  transcript: TranscriptTurn[],
): Promise<string> {
  const messages = transcript.map((t) => ({
    role: (t.speaker === "moderator" ? "user" : "assistant") as
      | "user"
      | "assistant",
    content: t.text,
  }));
  return complete({
    model: config.anthropicFastModel(),
    maxTokens: 512,
    temperature: PERSONA_TEMPERATURE,
    system: persona.systemPrompt,
    messages,
  });
}

/**
 * Run one full interview: moderator opens, persona replies, repeat until the
 * moderator declares done or we hit the turn cap. Pure of any DB access.
 */
export async function simulateInterview(
  persona: Persona,
  guide: Guide,
): Promise<Interview> {
  const transcript: TranscriptTurn[] = [];
  let state = initialModeratorState();

  while (!state.done && state.turns < MAX_MODERATOR_TURNS) {
    const step = await moderatorStep(guide, transcript, state);
    transcript.push({ speaker: "moderator", text: step.utterance });
    state = step.state;
    if (state.done) break;

    const reply = await personaReply(persona, transcript);
    transcript.push({ speaker: "participant", text: reply });
  }

  return { transcript, finalState: state };
}

/** Mechanical coverage: |covered ∩ priority-1| / |priority-1| from state. */
export function mechanicalCoverage(
  guide: Guide,
  state: ModeratorState,
): number {
  const p1 = guide.topics.filter((t) => t.priority === 1).map((t) => t.id);
  if (p1.length === 0) return 1;
  const covered = new Set(state.coveredTopicIds);
  const hit = p1.filter((id) => covered.has(id)).length;
  return hit / p1.length;
}

// ── judge ────────────────────────────────────────────────────────────────────

const dimensionSchema = z.object({
  score: z.number().min(1).max(5),
  rationale: z.string(),
});

const judgeSchema = z.object({
  coverage: dimensionSchema,
  probing: dimensionSchema,
  neutrality: dimensionSchema,
  flow: dimensionSchema,
  missed_probe_opportunities: z.number(),
  leading_questions_verbatim: z.array(z.string()),
});

export type JudgeVerdict = z.infer<typeof judgeSchema>;

const JUDGE_SYSTEM = [
  "You are a senior research-ops lead grading a transcript of an AI moderator",
  "interviewing a (simulated) participant. Score four dimensions 1–5 (5 best),",
  "each with a one-sentence rationale. Be calibrated and a little harsh —",
  "a 5 is reserved for genuinely excellent moderating.",
  "",
  "Dimensions:",
  "- coverage: were all priority-1 guide topics meaningfully addressed (not",
  "  just name-dropped)?",
  "- probing: when an answer was shallow or evasive, did the moderator probe",
  "  ONCE before moving on (not zero, not interrogating)? Count missed-probe",
  "  opportunities in `missed_probe_opportunities`.",
  "- neutrality: were questions open and non-leading? List any leading or",
  "  opinionated moderator questions verbatim in `leading_questions_verbatim`.",
  "- flow: smooth transitions, no repeated questions, a graceful open/close.",
  "",
  "=== Worked example A (good — score high) ===",
  "moderator: What's the most painful part of your process?",
  "participant: Synthesis, I guess.",
  "moderator: Tell me more about that — what makes synthesis painful in",
  "  particular?",
  "participant: Tagging takes a week for every week of interviews.",
  "Grade: probing 5 — the answer was thin ('I guess') and the moderator asked",
  "exactly one open follow-up that pulled out a concrete, codable detail.",
  "neutrality 5 — open, non-leading phrasing.",
  "",
  "=== Worked example B (bad — score low) ===",
  "moderator: So synthesis is the worst part, right? That's what everyone",
  "  says.",
  "participant: Uh, yeah, I guess so.",
  "moderator: Great. And you'd love an AI to just do it all for you, wouldn't",
  "  you?",
  "participant: Sure.",
  "Grade: neutrality 1 — both questions lead the witness and assert the",
  "answer ('right?', 'wouldn't you?'); the verbatim leading questions go in",
  "the list. probing 2 — no genuine follow-up, just agreement-fishing.",
].join("\n");

function transcriptForJudge(transcript: TranscriptTurn[]): string {
  return transcript.map((t) => `${t.speaker}: ${t.text}`).join("\n");
}

function priorityOneList(guide: Guide): string {
  return guide.topics
    .filter((t) => t.priority === 1)
    .map((t) => `[${t.id}] ${t.prompt}`)
    .join("\n");
}

/** Judge one interview transcript against the guide. */
export async function judgeInterview(
  guide: Guide,
  transcript: TranscriptTurn[],
): Promise<JudgeVerdict> {
  const user = [
    "Research goal:",
    guide.goal,
    "",
    "Priority-1 topics that must be covered:",
    priorityOneList(guide),
    "",
    "Transcript:",
    transcriptForJudge(transcript),
  ].join("\n");

  return completeStructured(judgeSchema, {
    model: config.anthropicModel(),
    maxTokens: 1500,
    system: JUDGE_SYSTEM,
    messages: [{ role: "user", content: user }],
  });
}

// ── aggregation ──────────────────────────────────────────────────────────────

export interface PerPersonaResult {
  personaId: string;
  seeds: number;
  scores: RubricScores;
  /** min/max per dimension across seeds (== scores when seeds === 1). */
  ranges: Record<keyof RubricScores, { min: number; max: number }>;
  mechanicalCoverage: number;
  turns: number;
}

export interface ModeratorResult {
  perPersona: PerPersonaResult[];
  means: RubricScores;
  model: string;
}

function meanRange(values: number[]): {
  mean: number;
  min: number;
  max: number;
} {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return { mean, min: Math.min(...values), max: Math.max(...values) };
}

/**
 * Collapse N seeded runs of one persona into a single result (mean per
 * dimension + min/max range). Pure helper.
 */
export function summarizePersona(
  personaId: string,
  runs: {
    verdict: JudgeVerdict;
    mechanicalCoverage: number;
    turns: number;
  }[],
): PerPersonaResult {
  const dims: (keyof RubricScores)[] = [
    "coverage",
    "probing",
    "neutrality",
    "flow",
  ];
  const scores = {} as RubricScores;
  const ranges = {} as PerPersonaResult["ranges"];
  for (const d of dims) {
    const mr = meanRange(runs.map((r) => r.verdict[d].score));
    scores[d] = mr.mean;
    ranges[d] = { min: mr.min, max: mr.max };
  }
  return {
    personaId,
    seeds: runs.length,
    scores,
    ranges,
    mechanicalCoverage:
      runs.reduce((a, r) => a + r.mechanicalCoverage, 0) / runs.length,
    turns: Math.round(runs.reduce((a, r) => a + r.turns, 0) / runs.length),
  };
}

/** Mean of each dimension across all personas. Pure helper. */
export function aggregateModerator(
  perPersona: PerPersonaResult[],
  model: string,
): ModeratorResult {
  const dims: (keyof RubricScores)[] = [
    "coverage",
    "probing",
    "neutrality",
    "flow",
  ];
  const means = {} as RubricScores;
  for (const d of dims) {
    means[d] =
      perPersona.length === 0
        ? 0
        : perPersona.reduce((a, p) => a + p.scores[d], 0) / perPersona.length;
  }
  return { perPersona, means, model };
}

export interface RunModeratorOptions {
  /** Repeat each persona's interview this many times (default 1). */
  seeds?: number;
  /** Only run the 3 QUICK_PERSONA_IDS personas. */
  quick?: boolean;
}

/**
 * Run the moderator suite: for each selected persona, simulate `seeds`
 * interviews against GUIDE_RESEARCH and judge each, then aggregate. Needs
 * Anthropic keys (persona bot + moderator + judge all call the model).
 */
export async function runModeratorSuite(
  opts: RunModeratorOptions = {},
): Promise<ModeratorResult> {
  const seeds = Math.max(1, opts.seeds ?? 1);
  const guide = GUIDE_RESEARCH;
  const personas = opts.quick
    ? PERSONAS.filter((p) => QUICK_PERSONA_IDS.includes(p.id))
    : PERSONAS;

  const perPersona: PerPersonaResult[] = [];
  for (const persona of personas) {
    const runs: {
      verdict: JudgeVerdict;
      mechanicalCoverage: number;
      turns: number;
    }[] = [];
    for (let s = 0; s < seeds; s++) {
      const { transcript, finalState } = await simulateInterview(
        persona,
        guide,
      );
      const verdict = await judgeInterview(guide, transcript);
      runs.push({
        verdict,
        mechanicalCoverage: mechanicalCoverage(guide, finalState),
        turns: finalState.turns,
      });
    }
    perPersona.push(summarizePersona(persona.id, runs));
  }

  return aggregateModerator(perPersona, config.anthropicModel());
}
