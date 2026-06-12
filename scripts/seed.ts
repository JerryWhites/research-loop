/**
 * Idempotent seeding pipeline (`npm run seed`).
 *
 * Seeds the demo repository with hand-authored interview transcripts (the
 * fixtures in scripts/seed-data/). The seeded content IS the application: the
 * reviewer connects the deployed MCP server and asks the repository why this
 * candidate wants the job, and the answer is drawn from the seeded
 * self-interview. So this script must run green WITHOUT any API keys — steps
 * 1–2 (schema + guides + transcripts) are token-free; the analysis stage
 * (embeddings + summary/chapters/highlights/tags) only runs if keys are set.
 *
 * Determinism: timestamps are NOT stored in the fixtures. We derive them here
 * by walking each session's turns and estimating duration from word count
 * (~150 words/min speaking rate, min 2s per turn), so the same fixtures always
 * produce the same timeline — important for the Phase-C retrieval gold set.
 *
 * Idempotency: re-running re-seeds cleanly. If a session id already exists we
 * delete it (and its cascaded children) and re-insert, so counts never drift.
 *
 * Note on the explicit cascade delete: lib/db/queries.ts (which this script is
 * not granted to modify) exposes no deleteSession, so the delete is issued via
 * the DB client here. The schema declares ON DELETE CASCADE, but we delete
 * children explicitly too rather than rely on the foreign_keys PRAGMA being
 * active on this connection — belt and suspenders for guaranteed idempotency.
 */

import { getDb, ensureSchema } from "@/lib/db/client";
import { config, getEnv } from "@/lib/env";
import {
  appendSegment,
  createSession,
  getSession,
  listSessions,
  getAllSegments,
  setSessionStatus,
  upsertGuide,
} from "@/lib/db/queries";
import { DEFAULT_GUIDES } from "@/lib/moderator/guide";
import { analyzeSession } from "@/lib/analysis/analyze";
import type { SeedSession } from "./seed-data/types";
import { selfInterview } from "./seed-data/self-interview";
import { researchMaya } from "./seed-data/research-maya";
import { researchTomas } from "./seed-data/research-tomas";
import { researchPriya } from "./seed-data/research-priya";

const FIXTURES: SeedSession[] = [
  selfInterview,
  researchMaya,
  researchTomas,
  researchPriya,
];

const WORDS_PER_MINUTE = 150;
const MIN_TURN_MS = 2000;

/** Estimate a turn's spoken duration from its word count. Deterministic. */
function estimateDurationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const ms = Math.round((words / WORDS_PER_MINUTE) * 60_000);
  return Math.max(ms, MIN_TURN_MS);
}

/** Delete a session and all its cascaded children, if it exists. */
async function deleteSessionCascade(sessionId: string): Promise<void> {
  const db = getDb();
  // Children first (works regardless of the foreign_keys PRAGMA state).
  await db.execute({
    sql: "DELETE FROM highlights WHERE session_id = ?",
    args: [sessionId],
  });
  await db.execute({
    sql: "DELETE FROM chapters WHERE session_id = ?",
    args: [sessionId],
  });
  await db.execute({
    sql: "DELETE FROM session_tags WHERE session_id = ?",
    args: [sessionId],
  });
  await db.execute({
    sql: "DELETE FROM segments WHERE session_id = ?",
    args: [sessionId],
  });
  await db.execute({
    sql: "DELETE FROM sessions WHERE id = ?",
    args: [sessionId],
  });
}

/** Insert one fixture: session + all its turns with derived timestamps. */
async function seedFixture(fixture: SeedSession): Promise<number> {
  if (fixture.synthetic && !fixture.participantLabel.includes("(synthetic)")) {
    throw new Error(
      `seed: synthetic fixture ${fixture.sessionId} label must contain ` +
        `"(synthetic)" — got "${fixture.participantLabel}"`,
    );
  }

  if (await getSession(fixture.sessionId)) {
    await deleteSessionCascade(fixture.sessionId);
  }

  await createSession({
    id: fixture.sessionId,
    guideId: fixture.guideId,
    participantLabel: fixture.participantLabel,
    mode: fixture.mode,
  });

  let tStartMs = 0;
  for (const turn of fixture.turns) {
    const durationMs = estimateDurationMs(turn.text);
    const tEndMs = tStartMs + durationMs;
    await appendSegment({
      sessionId: fixture.sessionId,
      speaker: turn.speaker,
      text: turn.text,
      tStartMs,
      tEndMs,
    });
    tStartMs = tEndMs;
  }

  // Mark completed (analysis stage promotes to "analyzed" when keys exist).
  await setSessionStatus(fixture.sessionId, "completed", { endedAt: true });

  return fixture.turns.length;
}

interface Flags {
  analyzeOnly: boolean;
  skipAnalysis: boolean;
}

function parseFlags(argv: string[]): Flags {
  return {
    analyzeOnly: argv.includes("--analyze-only"),
    skipAnalysis: argv.includes("--skip-analysis"),
  };
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));

  await ensureSchema();

  // 1. Guides — upsert with a real createdAt via the existing upsert.
  if (!flags.analyzeOnly) {
    for (const guide of DEFAULT_GUIDES) {
      await upsertGuide({ ...guide, createdAt: new Date().toISOString() });
    }
    console.log(`Upserted ${DEFAULT_GUIDES.length} guide(s).`);
  }

  // 2. Transcripts — delete-and-reinsert each fixture (skipped in analyze-only).
  let totalTurns = 0;
  if (!flags.analyzeOnly) {
    for (const fixture of FIXTURES) {
      const turns = await seedFixture(fixture);
      totalTurns += turns;
      console.log(
        `Seeded ${fixture.sessionId} (${fixture.participantLabel}): ` +
          `${turns} turns.`,
      );
    }
  }

  // 3. Analysis stage — only with keys present (token-spending; opt-out flags).
  const haveKeys = !!getEnv("ANTHROPIC_API_KEY") && !!getEnv("OPENAI_API_KEY");
  const runAnalysis = haveKeys && !flags.skipAnalysis;

  let analyzed = 0;
  if (runAnalysis) {
    for (const fixture of FIXTURES) {
      process.stdout.write(`Analyzing ${fixture.sessionId}… `);
      await analyzeSession(fixture.sessionId);
      analyzed += 1;
      console.log("done.");
    }
  } else if (flags.skipAnalysis) {
    console.log("Skipping analysis (--skip-analysis).");
  } else {
    console.log(
      "\nNo ANTHROPIC_API_KEY / OPENAI_API_KEY set — transcripts seeded " +
        "without analysis or embeddings.\n" +
        "After adding keys, run:  npm run seed -- --analyze-only\n",
    );
  }

  // 4. Summary from the actual DB state.
  const sessions = await listSessions();
  const segments = await getAllSegments();
  const embedded = segments.filter((s) => s.embedding !== null).length;

  console.log("── seed summary ─────────────────────────────");
  console.log(`sessions:        ${sessions.length}`);
  console.log(`segments:        ${segments.length}` +
    (totalTurns ? ` (${totalTurns} inserted this run)` : ""));
  console.log(`segments embedded: ${embedded}`);
  console.log(`sessions analyzed this run: ${analyzed}`);
  console.log("─────────────────────────────────────────────");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
