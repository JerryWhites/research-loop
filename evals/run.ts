/**
 * Eval runner — `npm run evals [-- --suite X --quick --seeds N]`.
 *
 * Each suite runs independently and fails SOFT: if a suite can't run (missing
 * API key, or the repository has no embeddings yet), we print a clear reason,
 * mark it skipped in the report, and keep going with the suites that can run.
 * That's deliberate — on a machine with no keys, `npm run evals -- --suite
 * retrieval` should fail fast with a friendly "seed with keys first" message
 * rather than crash with a stack trace. The real run (keys present) is done by
 * the user later.
 *
 * After each suite that produced a result we `recordEvalRun(...)` and print a
 * compact table; at the end we render evals/REPORT.md from whatever ran. We
 * print an upfront cost estimate and proceed (no interactive gate — see the
 * phase guide); `--quick` is the cheap path.
 */

import { config, getEnv } from "@/lib/env";
import { recordEvalRun, getAllSegments } from "@/lib/db/queries";
import {
  runModeratorSuite,
  type ModeratorResult,
} from "@/evals/suites/moderator";
import {
  runRetrievalSuite,
  MissingEmbeddingsError,
  type RetrievalResult,
} from "@/evals/suites/retrieval";
import {
  runFaithfulnessSuite,
  type FaithfulnessResult,
} from "@/evals/suites/faithfulness";
import { PERSONAS, QUICK_PERSONA_IDS } from "@/evals/personas/personas";
import { writeReport, type SuiteOutcome } from "@/evals/report";

type SuiteName = "moderator" | "retrieval" | "faithfulness" | "all";

interface Flags {
  suite: SuiteName;
  quick: boolean;
  seeds: number;
}

function parseFlags(argv: string[]): Flags {
  let suite: SuiteName = "all";
  let quick = false;
  let seeds = 1;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--suite") {
      const v = argv[++i];
      if (v === "moderator" || v === "retrieval" || v === "faithfulness" || v === "all") {
        suite = v;
      } else {
        throw new Error(`--suite must be moderator|retrieval|faithfulness|all (got ${v})`);
      }
    } else if (a === "--quick") {
      quick = true;
    } else if (a === "--seeds") {
      seeds = Math.max(1, Number(argv[++i]) || 1);
    } else if (a.startsWith("--seeds=")) {
      seeds = Math.max(1, Number(a.slice("--seeds=".length)) || 1);
    } else if (a.startsWith("--suite=")) {
      const v = a.slice("--suite=".length);
      if (v === "moderator" || v === "retrieval" || v === "faithfulness" || v === "all") {
        suite = v;
      } else {
        throw new Error(`--suite must be moderator|retrieval|faithfulness|all (got ${v})`);
      }
    }
  }
  return { suite, quick, seeds };
}

// Both completions and embeddings route through OpenRouter, so a single key
// gates every suite. The two helpers are kept distinct for call-site clarity.
function haveAnthropic(): boolean {
  return !!getEnv("OPENROUTER_API_KEY");
}
function haveOpenAI(): boolean {
  return !!getEnv("OPENROUTER_API_KEY");
}

/** Token-free: does any seeded segment carry an embedding yet? */
async function repositoryHasEmbeddings(): Promise<boolean> {
  const segments = await getAllSegments();
  return segments.some((s) => s.embedding != null);
}

/** Up-front rough cost/scale estimate (printed, never gates). */
function printEstimate(flags: Flags): void {
  const nPersonas = flags.quick ? QUICK_PERSONA_IDS.length : PERSONAS.length;
  const nRetrieval = flags.quick ? 10 : 28;
  const nAsk = flags.quick ? 6 : 20;
  const interviews = nPersonas * flags.seeds;
  console.log("── eval run estimate ─────────────────────────");
  console.log(`suite(s):        ${flags.suite}${flags.quick ? " (quick)" : ""}`);
  if (flags.suite === "all" || flags.suite === "moderator") {
    console.log(
      `moderator:       ~${interviews} interviews × up to 22 turns + ` +
        `${interviews} judge calls`,
    );
  }
  if (flags.suite === "all" || flags.suite === "retrieval") {
    console.log(`retrieval:       ${nRetrieval} questions × 2 pipelines (embed + rerank)`);
  }
  if (flags.suite === "all" || flags.suite === "faithfulness") {
    console.log(`faithfulness:    ${nAsk} ask + ${nAsk} checker calls`);
  }
  console.log("full-run cost ≈ $1–3 on the default budget models (judge + checker dominate). --quick is a few cents.");
  console.log("──────────────────────────────────────────────");
}

// ── per-suite drivers (each returns a SuiteOutcome) ──────────────────────────

async function driveModerator(flags: Flags): Promise<SuiteOutcome<ModeratorResult>> {
  if (!haveAnthropic()) {
    const msg =
      "ANTHROPIC_API_KEY is not set — the moderator suite needs it for the " +
      "persona bot, the moderator brain, and the judge. Add keys to " +
      ".env.local and re-run.";
    console.log(`\n[moderator] skipped: ${msg}`);
    return { result: null, skipped: msg };
  }
  console.log("\n[moderator] running…");
  const result = await runModeratorSuite({ seeds: flags.seeds, quick: flags.quick });
  await recordEvalRun("moderator", result.model, result);
  console.table(
    result.perPersona.map((p) => ({
      persona: p.personaId,
      coverage: p.scores.coverage,
      probing: p.scores.probing,
      neutrality: p.scores.neutrality,
      flow: p.scores.flow,
      mechCov: p.mechanicalCoverage,
      turns: p.turns,
    })),
  );
  console.log("means:", result.means);
  return { result };
}

async function driveRetrieval(flags: Flags): Promise<SuiteOutcome<RetrievalResult>> {
  try {
    // Embeddings precheck is token-free, so do it FIRST: on the seeded-but-
    // keyless machine the actionable signal is "no embeddings — seed with
    // keys", not "no OpenAI key". runRetrievalSuite re-checks this internally.
    if (!(await repositoryHasEmbeddings())) {
      throw new MissingEmbeddingsError();
    }
    if (!haveOpenAI()) {
      const msg =
        "OPENAI_API_KEY is not set — the retrieval suite embeds each query. " +
        "Add keys to .env.local and re-run.";
      console.log(`\n[retrieval] skipped: ${msg}`);
      return { result: null, skipped: msg };
    }
    console.log("\n[retrieval] running…");
    const result = await runRetrievalSuite({ limit: flags.quick ? 10 : undefined });
    await recordEvalRun("retrieval", result.model, result);
    console.table({
      "embedding-only": result.embeddingOnly,
      "+rerank": result.reranked,
    });
    return { result };
  } catch (err) {
    if (err instanceof MissingEmbeddingsError) {
      console.log(`\n[retrieval] skipped: ${err.message}`);
      return { result: null, skipped: err.message };
    }
    throw err;
  }
}

async function driveFaithfulness(
  flags: Flags,
): Promise<SuiteOutcome<FaithfulnessResult>> {
  if (!haveAnthropic() || !haveOpenAI()) {
    const msg =
      "Both ANTHROPIC_API_KEY and OPENAI_API_KEY are required — the " +
      "faithfulness suite embeds (OpenAI), synthesizes the answer, and runs " +
      "the checker (Anthropic). Add keys to .env.local and re-run.";
    console.log(`\n[faithfulness] skipped: ${msg}`);
    return { result: null, skipped: msg };
  }
  // Embeddings must exist too; surface the same friendly message as retrieval.
  try {
    if (!(await repositoryHasEmbeddings())) {
      throw new MissingEmbeddingsError();
    }
    console.log("\n[faithfulness] running…");
    const result = await runFaithfulnessSuite({ limit: flags.quick ? 6 : undefined });
    await recordEvalRun("faithfulness", result.model, result);
    console.table({
      claimsCited: result.pctClaimsCited,
      faithful: result.pctCitationsFaithful,
      partial: result.pctPartial,
      markersResolved: result.pctMarkersResolved,
      quotesVerbatim: result.pctQuotesVerbatim,
    });
    return { result };
  } catch (err) {
    if (err instanceof MissingEmbeddingsError) {
      console.log(`\n[faithfulness] skipped: ${err.message}`);
      return { result: null, skipped: err.message };
    }
    throw err;
  }
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  printEstimate(flags);

  const run = flags.suite;
  const outcomes: {
    moderator?: SuiteOutcome<ModeratorResult>;
    retrieval?: SuiteOutcome<RetrievalResult>;
    faithfulness?: SuiteOutcome<FaithfulnessResult>;
  } = {};

  if (run === "all" || run === "moderator") {
    outcomes.moderator = await driveModerator(flags);
  }
  if (run === "all" || run === "retrieval") {
    outcomes.retrieval = await driveRetrieval(flags);
  }
  if (run === "all" || run === "faithfulness") {
    outcomes.faithfulness = await driveFaithfulness(flags);
  }

  const path = await writeReport(outcomes);
  console.log(`\nWrote ${path}`);

  // Exit non-zero only if a requested suite could not run at all, so CI/users
  // notice the missing-key/embeddings condition. A clean keyless machine
  // running `--suite retrieval` lands here with the friendly message printed.
  const requested = [
    outcomes.moderator,
    outcomes.retrieval,
    outcomes.faithfulness,
  ].filter((o) => o != null);
  const allSkipped =
    requested.length > 0 && requested.every((o) => o.result === null);
  if (allSkipped) {
    console.log(
      "\nNo suite could run (see reasons above). " +
        `Anthropic key: ${haveAnthropic() ? "set" : "missing"}, ` +
        `OpenAI key: ${haveOpenAI() ? "set" : "missing"}, ` +
        `model: ${config.anthropicModel()}.`,
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
