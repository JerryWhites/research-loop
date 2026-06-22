/**
 * Renders evals/REPORT.md from whatever suite results a run produced. The
 * README embeds these tables, so the markdown is the published artifact. We
 * overwrite the file wholesale each run; suites that were skipped (missing
 * keys/embeddings) render as a short "skipped — why" note rather than a table,
 * so the report always reflects exactly what ran.
 *
 * Pure-ish: the only side effect is the final writeFile. All table builders are
 * pure string functions of the suite result, so they're easy to eyeball.
 */

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { ModeratorResult } from "@/evals/suites/moderator";
import type { RetrievalResult } from "@/evals/suites/retrieval";
import type { FaithfulnessResult } from "@/evals/suites/faithfulness";

const REPORT_PATH = fileURLToPath(new URL("./REPORT.md", import.meta.url));

export interface SuiteOutcome<T> {
  result: T | null;
  /** Set when the suite did not run (e.g. missing keys/embeddings). */
  skipped?: string;
}

export interface ReportInput {
  moderator?: SuiteOutcome<ModeratorResult>;
  retrieval?: SuiteOutcome<RetrievalResult>;
  faithfulness?: SuiteOutcome<FaithfulnessResult>;
}

function pct(x: number): string {
  return `${(x * 100).toFixed(0)}%`;
}

/** Render a "_Skipped: …._" line, avoiding a doubled trailing period. */
function skipLine(reason?: string): string {
  const r = (reason ?? "unknown reason").replace(/\.\s*$/, "");
  return `_Skipped: ${r}._`;
}

function num(x: number, digits = 2): string {
  return x.toFixed(digits);
}

function moderatorSection(outcome?: SuiteOutcome<ModeratorResult>): string {
  const lines = ["## Moderator quality (LLM-as-judge)"];
  if (!outcome) {
    lines.push("", "_Not run this invocation._");
    return lines.join("\n");
  }
  if (!outcome.result) {
    lines.push("", skipLine(outcome.skipped));
    return lines.join("\n");
  }
  const r = outcome.result;
  lines.push(
    "",
    "How to read this: each persona stresses one moderator skill; scores are " +
      "1–5 (5 best), averaged over seeds. `mech. cov.` is the moderator's own " +
      "covered priority-1 topics ÷ priority-1 topics — divergence from the " +
      "judge's coverage score is itself informative.",
    "",
    `Model: \`${r.model}\`. Personas: ${r.perPersona.length}.`,
    "",
    "| Persona | Coverage | Probing | Neutrality | Flow | Mech. cov. | Turns |",
    "|---|---|---|---|---|---|---|",
  );
  for (const p of r.perPersona) {
    lines.push(
      `| ${p.personaId} | ${num(p.scores.coverage)} | ` +
        `${num(p.scores.probing)} | ${num(p.scores.neutrality)} | ` +
        `${num(p.scores.flow)} | ${pct(p.mechanicalCoverage)} | ${p.turns} |`,
    );
  }
  lines.push(
    `| **mean** | **${num(r.means.coverage)}** | ` +
      `**${num(r.means.probing)}** | **${num(r.means.neutrality)}** | ` +
      `**${num(r.means.flow)}** | | |`,
  );
  return lines.join("\n");
}

function retrievalSection(outcome?: SuiteOutcome<RetrievalResult>): string {
  const lines = ["## Retrieval quality (recall@k, MRR)"];
  if (!outcome) {
    lines.push("", "_Not run this invocation._");
    return lines.join("\n");
  }
  if (!outcome.result) {
    lines.push("", skipLine(outcome.skipped));
    return lines.join("\n");
  }
  const r = outcome.result;
  lines.push(
    "",
    "How to read this: over " +
      `${r.n} hand-labeled questions, the fraction whose gold participant ` +
      "turn appears in the top 5 / top 10 results, and mean reciprocal rank " +
      "of the first hit. The two rows compare embedding-only retrieval to " +
      "embedding + an LLM rerank (the fast model).",
    "",
    `Embedding model: \`${r.model}\`. Questions: ${r.n}.`,
    "",
    "| Pipeline | recall@5 | recall@10 | MRR |",
    "|---|---|---|---|",
    `| embedding-only | ${pct(r.embeddingOnly.recall5)} | ` +
      `${pct(r.embeddingOnly.recall10)} | ${num(r.embeddingOnly.mrr, 3)} |`,
    `| + rerank | ${pct(r.reranked.recall5)} | ` +
      `${pct(r.reranked.recall10)} | ${num(r.reranked.mrr, 3)} |`,
  );
  return lines.join("\n");
}

function faithfulnessSection(
  outcome?: SuiteOutcome<FaithfulnessResult>,
): string {
  const lines = ["## Citation faithfulness"];
  if (!outcome) {
    lines.push("", "_Not run this invocation._");
    return lines.join("\n");
  }
  if (!outcome.result) {
    lines.push("", skipLine(outcome.skipped));
    return lines.join("\n");
  }
  const r = outcome.result;
  lines.push(
    "",
    "How to read this: a checker model decomposes each Ask answer into atomic " +
      "claims and verifies each against ONLY its cited quote. Mechanical " +
      "checks (marker resolution, verbatim quote) are token-free and exact.",
    "",
    `Checker model: \`${r.model}\`. Questions: ${r.n}.`,
    "",
    "| Metric | Value |",
    "|---|---|",
    `| claims cited | ${pct(r.pctClaimsCited)} |`,
    `| citations faithful (supported=yes) | ${pct(r.pctCitationsFaithful)} |`,
    `| partial support | ${pct(r.pctPartial)} |`,
    `| answers w/ all markers resolved | ${pct(r.pctMarkersResolved)} |`,
    `| answers w/ all quotes verbatim | ${pct(r.pctQuotesVerbatim)} |`,
  );
  return lines.join("\n");
}

/** Build the full REPORT.md string. Pure. */
export function buildReport(input: ReportInput): string {
  const date = new Date().toISOString().slice(0, 10);
  return [
    "# Eval report",
    "",
    `Generated: ${date}`,
    "",
    "Full-run cost is roughly **$1–3** on the default budget models (the judge " +
      "and faithfulness checker calls dominate; a `--quick` run is a few cents). " +
      "Use `npm run evals -- --quick` for cheap iteration. This file is " +
      "overwritten on every run.",
    "",
    moderatorSection(input.moderator),
    "",
    retrievalSection(input.retrieval),
    "",
    faithfulnessSection(input.faithfulness),
    "",
  ].join("\n");
}

/** Write REPORT.md. Returns the path written. */
export async function writeReport(input: ReportInput): Promise<string> {
  await writeFile(REPORT_PATH, buildReport(input), "utf8");
  return REPORT_PATH;
}
