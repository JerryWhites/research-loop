/**
 * Fixture type for seeded sessions. A SeedSession is a complete interview
 * transcript authored by hand (not recorded) so the demo has queryable data
 * without any live API calls. Timestamps are NOT stored here — the seed script
 * derives them deterministically from word count (see scripts/seed.ts), so the
 * fixtures stay easy to edit and review as plain prose.
 */

export interface SeedSession {
  /** Deterministic, human-readable id (the Phase-C gold set references these). */
  sessionId: string;
  /** One of the DEFAULT_GUIDES ids. */
  guideId: string;
  participantLabel: string;
  mode: "text" | "voice";
  /** When true the label must end with " (synthetic)". */
  synthetic: boolean;
  turns: { speaker: "moderator" | "participant"; text: string }[];
}
