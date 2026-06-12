import type { Guide } from "@/lib/db/types";

/**
 * Default discussion guides shipped with the demo. A guide is the moderator's
 * framework — an ordered set of topics with priorities, not a rigid script.
 */

export const GUIDE_SELF: Guide = {
  id: "guide-why-great-question",
  title: "Why Great Question? (candidate self-interview)",
  goal:
    "Understand why this candidate wants the AI engineering internship at " +
    "Great Question, what they've built, how they work with AI, and how they " +
    "think about the product — captured in their own words so the team can " +
    "query it later.",
  targetMinutes: 8,
  topics: [
    {
      id: "motivation",
      prompt:
        "Why do you want to work at Great Question specifically, versus any " +
        "other AI company?",
      priority: 1,
    },
    {
      id: "builds",
      prompt:
        "Walk me through something you've built with AI on your own time — " +
        "what it does, why you made it, and what was hard.",
      priority: 1,
    },
    {
      id: "ai-native",
      prompt:
        "What does your day-to-day AI workflow actually look like? Which " +
        "tools do you reach for, and for what?",
      priority: 1,
    },
    {
      id: "product-opinion",
      prompt:
        "Great Question just shipped an MCP server and AI-moderated " +
        "interviews. What do you find interesting about that direction, and " +
        "what would you build next?",
      priority: 1,
    },
    {
      id: "logistics",
      prompt:
        "You're based in Europe and the team works PST hours. How would you " +
        "make the collaboration work?",
      priority: 2,
    },
  ],
  createdAt: "",
};

export const GUIDE_RESEARCH: Guide = {
  id: "guide-research-workflow",
  title: "How teams do customer research today",
  goal:
    "Understand how a practitioner currently runs customer/user research — " +
    "their workflow, the tools they use, and where the biggest friction is — " +
    "to inform where AI could help most.",
  targetMinutes: 10,
  topics: [
    {
      id: "role",
      prompt:
        "Tell me about your role and how research fits into your work.",
      priority: 1,
    },
    {
      id: "last-study",
      prompt:
        "Walk me through the last piece of customer research you ran, start " +
        "to finish.",
      priority: 1,
    },
    {
      id: "tools",
      prompt:
        "What tools do you use across recruiting, interviewing, and " +
        "synthesis? What do you like or dislike about them?",
      priority: 2,
    },
    {
      id: "pain",
      prompt:
        "What's the most painful or time-consuming part of the whole " +
        "process?",
      priority: 1,
    },
    {
      id: "automate",
      prompt:
        "If you could hand one part of research to an AI agent and trust it, " +
        "what would it be?",
      priority: 1,
    },
  ],
  createdAt: "",
};

export const DEFAULT_GUIDES: Guide[] = [GUIDE_SELF, GUIDE_RESEARCH];

export function findGuide(id: string): Guide | undefined {
  return DEFAULT_GUIDES.find((g) => g.id === id);
}
