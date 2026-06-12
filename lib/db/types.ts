/** Domain types mirroring the SQLite schema. */

export interface GuideTopic {
  id: string;
  prompt: string;
  /** 1 = must cover, 2 = nice to have. Lower-priority topics get dropped
   *  first when the moderator is over its time budget. */
  priority: 1 | 2;
}

export interface Guide {
  id: string;
  title: string;
  goal: string;
  topics: GuideTopic[];
  targetMinutes: number;
  createdAt: string;
}

export type SessionStatus = "in_progress" | "completed" | "analyzed";
export type SessionMode = "text" | "voice";
export type Speaker = "moderator" | "participant";

export interface Session {
  id: string;
  guideId: string;
  participantLabel: string;
  status: SessionStatus;
  mode: SessionMode;
  startedAt: string;
  endedAt: string | null;
  summaryMd: string | null;
}

export interface Segment {
  id: string;
  sessionId: string;
  idx: number;
  speaker: Speaker;
  text: string;
  tStartMs: number;
  tEndMs: number;
  embedding: number[] | null;
}

export interface Chapter {
  id: string;
  sessionId: string;
  idx: number;
  title: string;
  tStartMs: number;
  tEndMs: number;
}

export interface Highlight {
  id: string;
  sessionId: string;
  segmentId: string;
  label: string;
  whyMd: string;
}

export interface EvalRun {
  id: string;
  suite: string;
  model: string;
  score: unknown;
  createdAt: string;
}
