import { randomUUID } from "node:crypto";
import type { Row } from "@libsql/client";
import { getDb, ensureSchema } from "@/lib/db/client";
import { blobToFloat32, float32ToBlob } from "@/lib/search/cosine";
import type {
  Chapter,
  EvalRun,
  Guide,
  GuideTopic,
  Highlight,
  Segment,
  Session,
  SessionMode,
  SessionStatus,
  Speaker,
} from "@/lib/db/types";

// ── row mappers ─────────────────────────────────────────────────────────

function rowToGuide(r: Row): Guide {
  return {
    id: String(r.id),
    title: String(r.title),
    goal: String(r.goal),
    topics: JSON.parse(String(r.questions_json)) as GuideTopic[],
    targetMinutes: Number(r.target_minutes),
    createdAt: String(r.created_at),
  };
}

function rowToSession(r: Row): Session {
  return {
    id: String(r.id),
    guideId: String(r.guide_id),
    participantLabel: String(r.participant_label),
    status: String(r.status) as SessionStatus,
    mode: String(r.mode) as SessionMode,
    startedAt: String(r.started_at),
    endedAt: r.ended_at == null ? null : String(r.ended_at),
    summaryMd: r.summary_md == null ? null : String(r.summary_md),
  };
}

function rowToSegment(r: Row): Segment {
  const emb = r.embedding as Uint8Array | ArrayBuffer | null;
  return {
    id: String(r.id),
    sessionId: String(r.session_id),
    idx: Number(r.idx),
    speaker: String(r.speaker) as Speaker,
    text: String(r.text),
    tStartMs: Number(r.t_start_ms),
    tEndMs: Number(r.t_end_ms),
    embedding: emb ? blobToFloat32(emb) : null,
  };
}

function rowToChapter(r: Row): Chapter {
  return {
    id: String(r.id),
    sessionId: String(r.session_id),
    idx: Number(r.idx),
    title: String(r.title),
    tStartMs: Number(r.t_start_ms),
    tEndMs: Number(r.t_end_ms),
  };
}

function rowToHighlight(r: Row): Highlight {
  return {
    id: String(r.id),
    sessionId: String(r.session_id),
    segmentId: String(r.segment_id),
    label: String(r.label),
    whyMd: String(r.why_md),
  };
}

// ── guides ──────────────────────────────────────────────────────────────

export async function upsertGuide(
  g: Omit<Guide, "createdAt"> & { createdAt?: string },
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO guides (id, title, goal, questions_json, target_minutes)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            goal = excluded.goal,
            questions_json = excluded.questions_json,
            target_minutes = excluded.target_minutes`,
    args: [g.id, g.title, g.goal, JSON.stringify(g.topics), g.targetMinutes],
  });
}

export async function getGuide(id: string): Promise<Guide | null> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: "SELECT * FROM guides WHERE id = ?",
    args: [id],
  });
  return r.rows[0] ? rowToGuide(r.rows[0]) : null;
}

// ── sessions ────────────────────────────────────────────────────────────

export async function createSession(input: {
  id?: string;
  guideId: string;
  participantLabel: string;
  mode: SessionMode;
}): Promise<string> {
  await ensureSchema();
  const db = getDb();
  const id = input.id ?? randomUUID();
  await db.execute({
    sql: `INSERT INTO sessions (id, guide_id, participant_label, status, mode)
          VALUES (?, ?, ?, 'in_progress', ?)`,
    args: [id, input.guideId, input.participantLabel, input.mode],
  });
  return id;
}

export async function getSession(id: string): Promise<Session | null> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: "SELECT * FROM sessions WHERE id = ?",
    args: [id],
  });
  return r.rows[0] ? rowToSession(r.rows[0]) : null;
}

export async function listSessions(): Promise<Session[]> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute(
    "SELECT * FROM sessions ORDER BY started_at DESC",
  );
  return r.rows.map(rowToSession);
}

export async function setSessionStatus(
  id: string,
  status: SessionStatus,
  opts: { endedAt?: boolean; summaryMd?: string } = {},
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: `UPDATE sessions
          SET status = ?,
              ended_at = CASE WHEN ? THEN datetime('now') ELSE ended_at END,
              summary_md = COALESCE(?, summary_md)
          WHERE id = ?`,
    args: [status, opts.endedAt ? 1 : 0, opts.summaryMd ?? null, id],
  });
}

// ── segments ────────────────────────────────────────────────────────────

export async function appendSegment(input: {
  sessionId: string;
  speaker: Speaker;
  text: string;
  tStartMs: number;
  tEndMs: number;
}): Promise<Segment> {
  await ensureSchema();
  const db = getDb();
  const countRes = await db.execute({
    sql: "SELECT COUNT(*) AS n FROM segments WHERE session_id = ?",
    args: [input.sessionId],
  });
  const idx = Number(countRes.rows[0].n);
  const id = randomUUID();
  await db.execute({
    sql: `INSERT INTO segments
            (id, session_id, idx, speaker, text, t_start_ms, t_end_ms)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.sessionId,
      idx,
      input.speaker,
      input.text,
      input.tStartMs,
      input.tEndMs,
    ],
  });
  return {
    id,
    sessionId: input.sessionId,
    idx,
    speaker: input.speaker,
    text: input.text,
    tStartMs: input.tStartMs,
    tEndMs: input.tEndMs,
    embedding: null,
  };
}

export async function getSegments(sessionId: string): Promise<Segment[]> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: "SELECT * FROM segments WHERE session_id = ? ORDER BY idx ASC",
    args: [sessionId],
  });
  return r.rows.map(rowToSegment);
}

/** All segments across all sessions — used by brute-force semantic search. */
export async function getAllSegments(): Promise<Segment[]> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute("SELECT * FROM segments ORDER BY session_id, idx");
  return r.rows.map(rowToSegment);
}

export async function getSegment(id: string): Promise<Segment | null> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: "SELECT * FROM segments WHERE id = ?",
    args: [id],
  });
  return r.rows[0] ? rowToSegment(r.rows[0]) : null;
}

export async function setSegmentEmbedding(
  id: string,
  embedding: number[],
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: "UPDATE segments SET embedding = ? WHERE id = ?",
    args: [float32ToBlob(embedding), id],
  });
}

// ── chapters / highlights / tags ──────────────────────────────────────────

export async function replaceChapters(
  sessionId: string,
  chapters: Omit<Chapter, "id" | "sessionId" | "idx">[],
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: "DELETE FROM chapters WHERE session_id = ?",
    args: [sessionId],
  });
  for (let i = 0; i < chapters.length; i++) {
    const c = chapters[i];
    await db.execute({
      sql: `INSERT INTO chapters (id, session_id, idx, title, t_start_ms, t_end_ms)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [randomUUID(), sessionId, i, c.title, c.tStartMs, c.tEndMs],
    });
  }
}

export async function getChapters(sessionId: string): Promise<Chapter[]> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: "SELECT * FROM chapters WHERE session_id = ? ORDER BY idx ASC",
    args: [sessionId],
  });
  return r.rows.map(rowToChapter);
}

export async function replaceHighlights(
  sessionId: string,
  highlights: { segmentId: string; label: string; whyMd: string }[],
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: "DELETE FROM highlights WHERE session_id = ?",
    args: [sessionId],
  });
  for (const h of highlights) {
    await db.execute({
      sql: `INSERT INTO highlights (id, session_id, segment_id, label, why_md)
            VALUES (?, ?, ?, ?, ?)`,
      args: [randomUUID(), sessionId, h.segmentId, h.label, h.whyMd],
    });
  }
}

export async function getHighlights(sessionId: string): Promise<Highlight[]> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: "SELECT * FROM highlights WHERE session_id = ?",
    args: [sessionId],
  });
  return r.rows.map(rowToHighlight);
}

export async function replaceTags(
  sessionId: string,
  tagNames: string[],
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: "DELETE FROM session_tags WHERE session_id = ?",
    args: [sessionId],
  });
  for (const name of tagNames) {
    await db.execute({
      sql: "INSERT INTO tags (name) VALUES (?) ON CONFLICT(name) DO NOTHING",
      args: [name],
    });
    const tag = await db.execute({
      sql: "SELECT id FROM tags WHERE name = ?",
      args: [name],
    });
    await db.execute({
      sql: `INSERT INTO session_tags (session_id, tag_id) VALUES (?, ?)
            ON CONFLICT DO NOTHING`,
      args: [sessionId, Number(tag.rows[0].id)],
    });
  }
}

export async function getTags(sessionId: string): Promise<string[]> {
  await ensureSchema();
  const db = getDb();
  const r = await db.execute({
    sql: `SELECT t.name FROM tags t
          JOIN session_tags st ON st.tag_id = t.id
          WHERE st.session_id = ?
          ORDER BY t.name`,
    args: [sessionId],
  });
  return r.rows.map((row) => String(row.name));
}

// ── eval runs ─────────────────────────────────────────────────────────────

export async function recordEvalRun(
  suite: string,
  model: string,
  score: unknown,
): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO eval_runs (id, suite, model, score_json)
          VALUES (?, ?, ?, ?)`,
    args: [randomUUID(), suite, model, JSON.stringify(score)],
  });
}

export async function getLatestEvalRuns(): Promise<EvalRun[]> {
  await ensureSchema();
  const db = getDb();
  // Latest run per suite.
  const r = await db.execute(
    `SELECT e.* FROM eval_runs e
     JOIN (
       SELECT suite, MAX(created_at) AS mx FROM eval_runs GROUP BY suite
     ) latest ON latest.suite = e.suite AND latest.mx = e.created_at
     ORDER BY e.suite`,
  );
  return r.rows.map((row) => ({
    id: String(row.id),
    suite: String(row.suite),
    model: String(row.model),
    score: JSON.parse(String(row.score_json)),
    createdAt: String(row.created_at),
  }));
}
