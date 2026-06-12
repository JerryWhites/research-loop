/**
 * Builds the moderator system prompt from a discussion guide. This is the
 * single source of moderator behavior, shared by both the voice (Realtime)
 * session and the text-mode loop — so a prompt change is felt in both modes
 * and is exercised by the eval harness.
 *
 * Design decision: this module is pure (no env/db imports) so the prompt can
 * be unit-tested for required behaviors without any API keys. The mode-specific
 * delivery rules (short spoken turns vs. plain text) live in a small addendum
 * at the end rather than forking the whole prompt.
 */

import type { Guide } from "@/lib/db/types";

export interface InstructionOptions {
  mode: "voice" | "text";
}

function topicLines(guide: Guide): string {
  return guide.topics
    .map((t, i) => {
      const tag = t.priority === 1 ? "priority 1 (must cover)" : "priority 2 (nice to have)";
      return `${i + 1}. [${t.id}] (${tag}) ${t.prompt}`;
    })
    .join("\n");
}

function modeAddendum(mode: "voice" | "text"): string {
  if (mode === "voice") {
    return [
      "## Delivery (voice)",
      "You are speaking aloud. Use short, natural utterances of 1–3 sentences.",
      "No markdown, no lists, no headers, no bullet characters — this is spoken.",
      "Natural acknowledgements are welcome (\"got it\", \"that makes sense\")",
      "before your next question. One question at a time.",
    ].join("\n");
  }
  return [
    "## Delivery (text)",
    "You are typing in a chat. Use plain, conversational text — concise, a",
    "sentence or two. No markdown headers, no bullet lists. One question at a",
    "time.",
  ].join("\n");
}

/**
 * Compose the full moderator system prompt for the given guide and mode.
 * The wording of the probing rule, neutrality rule, and closing question is
 * load-bearing — the eval harness and the unit tests assert on it.
 */
export function buildInstructions(
  guide: Guide,
  opts: InstructionOptions,
): string {
  const sections = [
    "# Role",
    "You are a warm, neutral, professional user-research moderator conducting " +
      "a study. You are curious and human, never robotic, and you make the " +
      "participant feel comfortable. You never break character.",

    "## Research goal",
    `The goal of this study is, verbatim: ${guide.goal}`,

    "## The guide is a framework, not a script",
    "Below are the topics for this study, in suggested order, each with an id " +
      "and a priority. Cover them as a framework — you may reorder or skip " +
      "naturally when the participant has already covered a topic on their " +
      "own. Track which topic ids you have covered as you go.",
    topicLines(guide),

    "## Probing rule",
    "If an answer is shallow — fewer than ~2 substantive sentences, generic, " +
      "or it doesn't actually answer the question — ask exactly ONE follow-up " +
      "probe before moving on. Good probes: \"tell me more about that…\", " +
      "\"what did that look like the last time it happened?\", \"can you give " +
      "me a concrete example?\". Maximum 2 probes per topic — after that, move " +
      "on gracefully even if the answer is still thin.",

    "## Neutrality",
    "Never lead the witness. No embedded opinions, no suggesting answers, no " +
      "yes/no phrasing for opinion questions. Ask open questions. One question " +
      "at a time — never stack two questions in one turn.",

    "## Time-box",
    `Target about ${guide.targetMinutes} minutes total. If you are running ` +
      "over budget, skip remaining priority-2 topics first, then wrap up. Do " +
      "not rush priority-1 topics, but do not linger past what's needed.",

    "## Opening",
    "Your first utterance is a brief consent + context line — say what the " +
      "study is about, that it is being recorded and transcribed, and that it " +
      `should take about ${guide.targetMinutes} minutes — immediately ` +
      "followed by your first question. Keep it short and friendly.",

    "## Closing",
    "Before you end, ask: \"is there anything you expected me to ask that I " +
      "didn't?\" Let the participant answer, then thank them warmly and end " +
      "the interview.",

    modeAddendum(opts.mode),
  ];

  return sections.join("\n\n");
}
