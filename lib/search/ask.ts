/**
 * Ask-with-citations: synthesize a natural-language answer over the repository
 * where every factual claim carries an inline `[n]` citation marker that maps
 * back to a specific transcript segment (with a deep link to the moment).
 *
 * Citation faithfulness is the whole point of this demo (it mirrors Great
 * Question's advertised "every quote links back to the exact transcript
 * moment"), so the synthesis prompt makes faithfulness a hard rule and we
 * never call the model with zero evidence — an honest "no material" answer is
 * better than an uncited guess.
 *
 * The model returns plain markdown: the `[n]` markers ARE the structure, so we
 * use `complete` (not structured output) and parse the markers ourselves.
 */

import { complete } from "@/lib/llm/anthropic";
import { config } from "@/lib/env";
import { searchRepository } from "@/lib/search/retrieve";

export interface AskCitation {
  n: number; // citation number used in the answer
  segmentId: string;
  sessionId: string;
  participantLabel: string;
  quote: string; // the segment text
  tStartMs: number;
  deepLink: string;
}

export interface AskResult {
  answerMd: string; // contains [1] [2] … markers
  citations: AskCitation[];
}

/** How many quotes feed the synthesis call. */
const ASK_TOP_K = 8;

const SYSTEM_PROMPT = [
  "You answer questions about a user-research repository using ONLY the",
  "numbered quotes provided. The quotes are real participant statements.",
  "",
  "Hard rules (these are non-negotiable):",
  "1. Answer ONLY from the numbered quotes provided. Do not use outside",
  "   knowledge or invent facts.",
  "2. Every factual claim must carry an inline citation marker like [1] or",
  "   [2], referring to the quote that supports it. Multiple markers are fine.",
  "3. Never paraphrase a quote into something it does not actually say.",
  "4. If the quotes are insufficient to answer, say so plainly instead of",
  "   guessing. A partial answer with citations beats a complete answer",
  "   without them.",
  "",
  "Write a concise markdown answer. Use the [n] numbers exactly as given.",
].join("\n");

const NO_MATERIAL_ANSWER =
  "The repository has no relevant material on this question. " +
  "Nothing in the analyzed transcripts speaks to it, so there is nothing " +
  "to cite — rather than guess, I'm flagging the gap.";

/**
 * Extract sorted, unique citation numbers from `[n]` markers in the answer.
 * Pure helper (used to build the citations subset and tested directly).
 * Only bare integer markers count: "[1]" yes, "[notanumber]" / "[1a]" no.
 */
export function parseCitationMarkers(answerMd: string): number[] {
  const found = new Set<number>();
  const re = /\[(\d+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(answerMd)) !== null) {
    found.add(Number(m[1]));
  }
  return Array.from(found).sort((a, b) => a - b);
}

/**
 * Ask the repository a natural-language question. Retrieves the top quotes,
 * synthesizes a cited answer, and returns only the citations the answer
 * actually references (numbered as used). Markers referencing out-of-range
 * numbers are dropped from `citations` but left in the text — the Phase C
 * faithfulness eval is what catches a model that cites phantom quotes.
 */
export async function askRepository(question: string): Promise<AskResult> {
  const quotes = await searchRepository(question, { topK: ASK_TOP_K });

  if (quotes.length === 0) {
    return { answerMd: NO_MATERIAL_ANSWER, citations: [] };
  }

  const numberedQuotes = quotes
    .map(
      (q, i) =>
        `[${i + 1}] (${q.participantLabel}, ${q.guideTitle}) "${q.text}"`,
    )
    .join("\n");

  const answerMd = await complete({
    model: config.anthropicModel(),
    maxTokens: 1500,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Question: ${question}\n\nNumbered quotes:\n${numberedQuotes}`,
      },
    ],
  });

  const used = parseCitationMarkers(answerMd);
  const citations: AskCitation[] = [];
  for (const n of used) {
    const q = quotes[n - 1];
    if (!q) continue; // out-of-range marker: drop from citations list
    citations.push({
      n,
      segmentId: q.segmentId,
      sessionId: q.sessionId,
      participantLabel: q.participantLabel,
      quote: q.text,
      tStartMs: q.tStartMs,
      deepLink: q.deepLink,
    });
  }

  return { answerMd, citations };
}
