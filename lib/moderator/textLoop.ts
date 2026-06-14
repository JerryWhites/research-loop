/**
 * The shared text-mode moderator "brain": given the conversation so far plus
 * explicit moderator state, produce the next moderator utterance and the
 * updated state. Text mode and the Phase-C eval harness (persona-bot vs.
 * moderator) both drive this exact function, so the exported contract
 * (ModeratorState, the Zod response schema, moderatorStep) is FROZEN.
 *
 * Turn budget: we don't track wall-clock time in text mode, so we approximate
 * it with moderator turns. Heuristic: targetMinutes * 1.5 moderator turns,
 * i.e. ~40s per moderator/participant exchange. Past that budget we inject a
 * forcing line telling the model to move to closing.
 *
 * The state-transition logic is extracted into the pure `applyStepResponse`
 * helper so it can be unit-tested without an API key. `moderatorStep` itself
 * needs a live model and is therefore not unit-tested end to end.
 */

import { z } from "zod";
import { config } from "@/lib/env";
import { completeStructured } from "@/lib/llm/anthropic";
import { buildInstructions } from "@/lib/moderator/instructions";
import type { Guide, Speaker } from "@/lib/db/types";

/** ~40s per exchange → moderator turns we budget for the whole interview. */
const TURNS_PER_MINUTE = 1.5;
const MAX_PROBES_PER_TOPIC = 2;

export function turnBudget(guide: Guide): number {
  return Math.ceil(guide.targetMinutes * TURNS_PER_MINUTE);
}

export interface TranscriptTurn {
  speaker: Speaker;
  text: string;
}

export interface ModeratorState {
  coveredTopicIds: string[];
  /** topicId -> probes asked so far */
  probesUsed: Record<string, number>;
  /** moderator turns so far */
  turns: number;
  done: boolean;
}

export function initialModeratorState(): ModeratorState {
  return { coveredTopicIds: [], probesUsed: {}, turns: 0, done: false };
}

export interface ModeratorStepResult {
  utterance: string;
  state: ModeratorState;
}

/**
 * The structured response shape we require from the model each turn. Exported
 * so tests can validate it directly.
 */
export const stepResponseSchema = z.object({
  /** the next thing the moderator says */
  utterance: z.string().min(1),
  /** cumulative covered topic ids, after this utterance */
  covered_topic_ids: z.array(z.string()),
  /** set iff this utterance is a probe */
  probe_topic_id: z.string().nullable(),
  phase: z.enum(["opening", "asking", "probing", "closing", "done"]),
});

export type StepResponse = z.infer<typeof stepResponseSchema>;

/**
 * Pure state transition: fold a parsed model response into prior state.
 * - covered ids: union, preserving first-seen order (prior ids first).
 * - probe: increment probesUsed[probe_topic_id], but defensively never exceed
 *   the per-topic cap of 2 (we keep the utterance, we just don't over-count).
 * - turns: +1 per moderator turn.
 * - done: true once the model declares phase "done".
 */
export function applyStepResponse(
  state: ModeratorState,
  parsed: StepResponse,
): ModeratorState {
  const coveredTopicIds = [...state.coveredTopicIds];
  for (const id of parsed.covered_topic_ids) {
    if (!coveredTopicIds.includes(id)) coveredTopicIds.push(id);
  }

  const probesUsed = { ...state.probesUsed };
  if (parsed.probe_topic_id) {
    const id = parsed.probe_topic_id;
    const next = (probesUsed[id] ?? 0) + 1;
    probesUsed[id] = Math.min(next, MAX_PROBES_PER_TOPIC);
  }

  return {
    coveredTopicIds,
    probesUsed,
    turns: state.turns + 1,
    done: parsed.phase === "done",
  };
}

function transcriptBlock(transcript: TranscriptTurn[]): string {
  if (transcript.length === 0) {
    return "(no turns yet — this is the start of the interview)";
  }
  return transcript
    .map((t) => `${t.speaker}: ${t.text}`)
    .join("\n");
}

function stateAddendum(guide: Guide, state: ModeratorState): string {
  const budget = turnBudget(guide);
  const probeLines = Object.entries(state.probesUsed)
    .map(([id, n]) => `${id}=${n}`)
    .join(", ");
  const lines = [
    "## Current progress (private state — do not read aloud)",
    `Covered topic ids: ${
      state.coveredTopicIds.length ? state.coveredTopicIds.join(", ") : "(none yet)"
    }`,
    `Probes used per topic: ${probeLines || "(none yet)"}`,
    `Moderator turns used: ${state.turns} of a ~${budget}-turn budget.`,
    "Decide the single best next move: open, ask the next uncovered topic, " +
      "probe the last answer (only if shallow and under the 2-probe cap), " +
      "move to the closing question, or end.",
    "",
    "## Response format (required)",
    "Respond with a single JSON object and nothing else. ALL FOUR keys are " +
      "mandatory on every turn — never omit a key:",
    '  "utterance": string — exactly what you say next to the participant.',
    '  "covered_topic_ids": string[] — the cumulative list of guide topic ids ' +
      "covered AFTER this utterance (use the ids shown in the guide above; " +
      "[] if none yet).",
    '  "probe_topic_id": string | null — the topic id you are probing on this ' +
      "turn, or null when this utterance is NOT a probe. Do not omit it; use " +
      "null.",
    '  "phase": one of "opening" | "asking" | "probing" | "closing" | "done".',
  ];
  if (state.turns >= budget && !state.done) {
    lines.push(
      "Budget exceeded — move to closing now: ask the closing question if " +
        "you have not, otherwise end the interview.",
    );
  }
  return lines.join("\n");
}

/**
 * Produce the next moderator utterance and updated state. Pure function of
 * (guide, transcript, state) — no DB access. Empty transcript + fresh state
 * yields the opening (consent + context + first question).
 */
export async function moderatorStep(
  guide: Guide,
  transcript: TranscriptTurn[],
  state: ModeratorState,
  opts?: { model?: string },
): Promise<ModeratorStepResult> {
  const system = [
    buildInstructions(guide, { mode: "text" }),
    stateAddendum(guide, state),
  ].join("\n\n");

  const userBlock = [
    "Conversation so far:",
    transcriptBlock(transcript),
  ].join("\n");

  const parsed = await completeStructured(stepResponseSchema, {
    system,
    model: opts?.model ?? config.anthropicModel(),
    messages: [{ role: "user", content: userBlock }],
    maxTokens: 1024,
  });

  return {
    utterance: parsed.utterance,
    state: applyStepResponse(state, parsed),
  };
}
