// research-loop schema (libSQL / SQLite), inlined as a string so it ships in
// serverless bundles without any runtime file read (Next's tracer can't follow
// a path built from import.meta.url, which 500s with ENOENT on Vercel).
// This is the single source of truth for the schema.
export const SCHEMA_SQL = `
-- One row per utterance in segments; embeddings stored as raw float32
-- blobs and brute-force scored in-process (see lib/search/cosine.ts).
-- Deliberately no vector extension: a few hundred segments do not need one.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS guides (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  goal          TEXT NOT NULL,
  -- JSON array of { id, prompt, priority } topic objects.
  questions_json TEXT NOT NULL,
  target_minutes INTEGER NOT NULL DEFAULT 10,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id               TEXT PRIMARY KEY,
  guide_id         TEXT NOT NULL REFERENCES guides(id),
  participant_label TEXT NOT NULL,
  -- 'in_progress' | 'completed' | 'analyzed'
  status           TEXT NOT NULL DEFAULT 'in_progress',
  mode             TEXT NOT NULL DEFAULT 'text', -- 'text' | 'voice'
  started_at       TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at         TEXT,
  summary_md       TEXT
);

CREATE TABLE IF NOT EXISTS segments (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  idx         INTEGER NOT NULL,            -- ordinal within the session
  speaker     TEXT NOT NULL,               -- 'moderator' | 'participant'
  text        TEXT NOT NULL,
  t_start_ms  INTEGER NOT NULL,
  t_end_ms    INTEGER NOT NULL,
  embedding   BLOB                         -- float32[]; NULL until embedded
);
CREATE INDEX IF NOT EXISTS idx_segments_session ON segments(session_id, idx);

CREATE TABLE IF NOT EXISTS chapters (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  idx         INTEGER NOT NULL,
  title       TEXT NOT NULL,
  t_start_ms  INTEGER NOT NULL,
  t_end_ms    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chapters_session ON chapters(session_id, idx);

CREATE TABLE IF NOT EXISTS highlights (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  segment_id  TEXT NOT NULL REFERENCES segments(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  why_md      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_highlights_session ON highlights(session_id);

CREATE TABLE IF NOT EXISTS tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS session_tags (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  tag_id     INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, tag_id)
);

CREATE TABLE IF NOT EXISTS eval_runs (
  id         TEXT PRIMARY KEY,
  suite      TEXT NOT NULL,                -- 'moderator' | 'retrieval' | 'faithfulness'
  model      TEXT NOT NULL,
  score_json TEXT NOT NULL,                -- suite-specific metrics
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
