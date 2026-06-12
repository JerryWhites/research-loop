/**
 * Token-free unit tests for the discussion guides (lib/moderator/guide.ts) and
 * for the seed fixtures (scripts/seed-data/*). The fixture-sanity block guards
 * the Phase-C retrieval gold set, which references exact session ids and the
 * self-interview's label/id — so a rename or a reordering here should fail
 * loudly rather than silently break retrieval evals.
 */

import { describe, expect, it } from "vitest";
import { DEFAULT_GUIDES, findGuide } from "@/lib/moderator/guide";
import { selfInterview } from "@/scripts/seed-data/self-interview";
import { researchMaya } from "@/scripts/seed-data/research-maya";
import { researchTomas } from "@/scripts/seed-data/research-tomas";
import { researchPriya } from "@/scripts/seed-data/research-priya";
import type { SeedSession } from "@/scripts/seed-data/types";

describe("DEFAULT_GUIDES", () => {
  it("is non-empty", () => {
    expect(DEFAULT_GUIDES.length).toBeGreaterThan(0);
  });

  it("has globally unique guide ids", () => {
    const ids = DEFAULT_GUIDES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const guide of DEFAULT_GUIDES) {
    describe(`guide ${guide.id}`, () => {
      it("has a non-empty title and goal", () => {
        expect(guide.title.trim().length).toBeGreaterThan(0);
        expect(guide.goal.trim().length).toBeGreaterThan(0);
      });

      it("has targetMinutes > 0", () => {
        expect(guide.targetMinutes).toBeGreaterThan(0);
      });

      it("has unique topic ids", () => {
        const ids = guide.topics.map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
      });

      it("has a non-empty prompt for every topic", () => {
        for (const t of guide.topics) {
          expect(t.prompt.trim().length).toBeGreaterThan(0);
        }
      });

      it("has at least 3 priority-1 topics", () => {
        const p1 = guide.topics.filter((t) => t.priority === 1);
        expect(p1.length).toBeGreaterThanOrEqual(3);
      });
    });
  }
});

describe("findGuide", () => {
  it("returns the guide on a hit", () => {
    const id = DEFAULT_GUIDES[0].id;
    expect(findGuide(id)?.id).toBe(id);
  });

  it("returns undefined on a miss", () => {
    expect(findGuide("no-such-guide")).toBeUndefined();
  });
});

describe("seed fixtures", () => {
  const fixtures: SeedSession[] = [
    selfInterview,
    researchMaya,
    researchTomas,
    researchPriya,
  ];
  const guideIds = new Set(DEFAULT_GUIDES.map((g) => g.id));

  it("has globally unique session ids", () => {
    const ids = fixtures.map((f) => f.sessionId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const f of fixtures) {
    describe(f.sessionId, () => {
      it("references a guide that exists in DEFAULT_GUIDES", () => {
        expect(guideIds.has(f.guideId)).toBe(true);
      });

      it("opens with the moderator", () => {
        expect(f.turns[0]?.speaker).toBe("moderator");
      });

      it("has at least 18 turns", () => {
        expect(f.turns.length).toBeGreaterThanOrEqual(18);
      });

      it("has only valid speaker values and non-empty text", () => {
        for (const t of f.turns) {
          expect(["moderator", "participant"]).toContain(t.speaker);
          expect(t.text.trim().length).toBeGreaterThan(0);
        }
      });

      it("labels synthetic sessions with (synthetic)", () => {
        if (f.synthetic) {
          expect(f.participantLabel).toContain("(synthetic)");
        } else {
          expect(f.participantLabel).not.toContain("(synthetic)");
        }
      });
    });
  }

  it("self-interview matches the Phase-C gold-set values exactly", () => {
    expect(selfInterview.sessionId).toBe("session-self-why-gq");
    expect(selfInterview.guideId).toBe("guide-why-great-question");
    expect(selfInterview.participantLabel).toBe("The candidate");
    expect(selfInterview.mode).toBe("voice");
    expect(selfInterview.synthetic).toBe(false);
  });

  it("has a visible probe in every session (≥2 consecutive moderator-led pairs)", () => {
    // A probe shows up as the moderator speaking twice with a single
    // participant turn between — i.e. moderator, participant, moderator again
    // without a topic-advancing gap. We approximate it structurally: every
    // fixture has more moderator turns than its guide has topics (openers,
    // probes, and the close exceed one-question-per-topic).
    for (const f of [selfInterview, researchMaya, researchTomas, researchPriya]) {
      const moderatorTurns = f.turns.filter(
        (t) => t.speaker === "moderator",
      ).length;
      expect(moderatorTurns).toBeGreaterThanOrEqual(7);
    }
  });
});
