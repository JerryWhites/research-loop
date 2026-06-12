/**
 * Token-free unit tests for the moderator brain (Phase A1). These cover the
 * pure, deterministic surface — prompt composition, the frozen response
 * schema, and the state-transition helper — without ever calling a model
 * (moderatorStep itself needs an API key and is intentionally not exercised).
 */

import { describe, expect, it } from "vitest";
import { GUIDE_SELF } from "@/lib/moderator/guide";
import { buildInstructions } from "@/lib/moderator/instructions";
import {
  applyStepResponse,
  initialModeratorState,
  stepResponseSchema,
  turnBudget,
  type ModeratorState,
} from "@/lib/moderator/textLoop";

describe("buildInstructions", () => {
  const text = buildInstructions(GUIDE_SELF, { mode: "text" });
  const voice = buildInstructions(GUIDE_SELF, { mode: "voice" });

  it("includes every topic prompt from the guide", () => {
    for (const topic of GUIDE_SELF.topics) {
      expect(text).toContain(topic.prompt);
      expect(text).toContain(`[${topic.id}]`);
    }
  });

  it("states the research goal verbatim", () => {
    expect(text).toContain(GUIDE_SELF.goal);
  });

  it("includes the probing rule with the 2-probe cap", () => {
    expect(text).toContain("Maximum 2 probes per topic");
  });

  it("includes the target minutes", () => {
    expect(text).toContain(String(GUIDE_SELF.targetMinutes));
  });

  it("includes the closing question", () => {
    expect(text).toContain(
      "is there anything you expected me to ask that I didn't?",
    );
  });

  it("differs between voice and text modes", () => {
    expect(text).not.toEqual(voice);
    expect(voice).toContain("voice");
    expect(text).toContain("text");
    // voice forbids markdown/lists; text mentions chat delivery.
    expect(voice).toContain("spoken");
  });
});

describe("initialModeratorState", () => {
  it("has the expected empty shape", () => {
    expect(initialModeratorState()).toEqual({
      coveredTopicIds: [],
      probesUsed: {},
      turns: 0,
      done: false,
    });
  });
});

describe("turnBudget", () => {
  it("is targetMinutes * 1.5, rounded up", () => {
    expect(turnBudget(GUIDE_SELF)).toBe(Math.ceil(GUIDE_SELF.targetMinutes * 1.5));
  });
});

describe("stepResponseSchema", () => {
  const valid = {
    utterance: "Tell me more about that.",
    covered_topic_ids: ["motivation"],
    probe_topic_id: "motivation",
    phase: "probing",
  };

  it("accepts a valid response", () => {
    expect(stepResponseSchema.parse(valid)).toEqual(valid);
  });

  it("rejects a missing utterance", () => {
    const { utterance, ...rest } = valid;
    void utterance;
    expect(() => stepResponseSchema.parse(rest)).toThrow();
  });

  it("rejects an empty utterance", () => {
    expect(() =>
      stepResponseSchema.parse({ ...valid, utterance: "" }),
    ).toThrow();
  });

  it("rejects a bad phase", () => {
    expect(() =>
      stepResponseSchema.parse({ ...valid, phase: "rambling" }),
    ).toThrow();
  });

  it("allows a null probe_topic_id", () => {
    expect(() =>
      stepResponseSchema.parse({
        ...valid,
        probe_topic_id: null,
        phase: "asking",
      }),
    ).not.toThrow();
  });
});

describe("applyStepResponse", () => {
  it("unions covered ids preserving prior-first order", () => {
    const state: ModeratorState = {
      coveredTopicIds: ["motivation"],
      probesUsed: {},
      turns: 1,
      done: false,
    };
    const next = applyStepResponse(state, {
      utterance: "Next question.",
      covered_topic_ids: ["motivation", "builds"],
      probe_topic_id: null,
      phase: "asking",
    });
    expect(next.coveredTopicIds).toEqual(["motivation", "builds"]);
    expect(next.turns).toBe(2);
    expect(next.done).toBe(false);
  });

  it("increments probe count but caps at 2 per topic", () => {
    let state: ModeratorState = initialModeratorState();
    for (let i = 0; i < 3; i++) {
      state = applyStepResponse(state, {
        utterance: "Tell me more.",
        covered_topic_ids: [],
        probe_topic_id: "builds",
        phase: "probing",
      });
    }
    expect(state.probesUsed.builds).toBe(2);
    expect(state.turns).toBe(3);
  });

  it("sets done when phase is done", () => {
    const next = applyStepResponse(initialModeratorState(), {
      utterance: "Thanks so much for your time.",
      covered_topic_ids: [],
      probe_topic_id: null,
      phase: "done",
    });
    expect(next.done).toBe(true);
  });
});
