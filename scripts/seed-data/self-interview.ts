/**
 * The hook. The AI moderator interviews the candidate about why they want the
 * Great Question internship. This is the single highest-leverage fixture: the
 * reviewer's first experience is `ask_repository("why does this candidate want
 * to work at Great Question?")` returning cited quotes from THIS transcript.
 *
 * Follows GUIDE_SELF (guide-why-great-question) topic order: motivation →
 * builds → ai-native → product-opinion → logistics. Moderator behaves per
 * lib/moderator/instructions.ts (consent open, one question at a time, a probe
 * on a thin answer, neutral phrasing, "anything you expected me to ask?"
 * close).
 *
 * Content is grounded in the candidate's real background and shipped projects
 * (github.com/JerryWhites: ModelTrainerCNN, annex4-cli, zkp-stablecoin-payroll,
 * and this repo) — see ../../../CANDIDATE_CONTEXT.md. Candidate-reviewed.
 */

import type { SeedSession } from "./types";

export const selfInterview: SeedSession = {
  sessionId: "session-self-why-gq",
  guideId: "guide-why-great-question",
  participantLabel: "The candidate",
  mode: "voice",
  synthetic: false,
  turns: [
    {
      speaker: "moderator",
      text:
        "Hi, thanks for hopping on. This is a short conversation about why " +
        "you want the AI engineering internship at Great Question — what " +
        "you've built, how you work, how you think about the product. It's " +
        "being recorded and transcribed, and it should take about eight " +
        "minutes. To start: why Great Question specifically, versus any " +
        "other AI company?",
    },
    {
      speaker: "participant",
      text:
        "Honestly, the job posting read like a list of things I already " +
        "build for fun. The four areas you named — semantic search, the " +
        "realtime moderator, MCP tool design, and evals — are the exact " +
        "things I reach for on my own projects. I work through Claude Code " +
        "every day, I've shipped an MCP demo, and I already treat evals as " +
        "the test suite for my prompts. So it wasn't that I went hunting for " +
        "Great Question specifically — it's that when I read what the role " +
        "actually involved, every line was something I'd choose to do " +
        "anyway. That's rarer than it sounds.",
    },
    {
      speaker: "moderator",
      text:
        "That's a clear reason. Was there a second thing that pulled you " +
        "toward us, or is it mainly the fit with the work?",
    },
    {
      speaker: "participant",
      text:
        "The second thing is that this looked like actual AI engineering, " +
        "not a thin layer over a chatbot. Taking a research repository and " +
        "making it something other agents can query is a real infrastructure " +
        "problem — retrieval at scale, tool design, the hard parts. I like " +
        "the hard parts, so I'd rather intern somewhere with substantive " +
        "problems than somewhere whose whole product is a prompt.",
    },
    {
      speaker: "moderator",
      text:
        "Let's go to what you've made. Give me a sense of your range — what " +
        "have you built, and where did you start?",
    },
    {
      speaker: "participant",
      text:
        "I started coding in 2021 at a computer-science secondary school in " +
        "Prague called Ječná, and I've been at it pretty much daily since — " +
        "Java, Python, C#, PHP, JavaScript and TypeScript along the way. The " +
        "earliest project I'm still proud of is a convolutional neural " +
        "network I built in C# with TensorFlow.NET that classifies images, " +
        "with a Windows Forms UI on top. That was me wanting to understand a " +
        "CNN by actually wiring one up, not just reading about it. More " +
        "recently I shipped annex4-cli — a Python tool, it's on PyPI — that " +
        "generates EU AI Act Annex IV technical documentation from a YAML " +
        "file in your repo, with CI and about ninety percent test coverage. " +
        "And the most ambitious one is a zero-knowledge payroll app on Aleo: " +
        "salaries settle on-chain as private transfers, non-custodial, with " +
        "encrypted off-chain audit. Then there's this demo. So it ranges from " +
        "neural nets to cryptography to AI-governance tooling.",
    },
    {
      speaker: "moderator",
      text:
        "That is a range. Pick the one that taught you the most and tell me " +
        "what was actually hard about it.",
    },
    {
      speaker: "participant",
      text:
        "The annex4-cli one, honestly, because the hard part wasn't the code " +
        "— it was being disciplined about what the tool must not claim. It " +
        "generates regulatory documentation, so the entire design had to make " +
        "it impossible to read as legal advice or as a substitute for a real " +
        "conformity assessment. That taught me to treat the guardrails and " +
        "the honest framing as the actual product, not an afterthought — " +
        "which, funny enough, is the same instinct behind citations in this " +
        "demo: don't let the system overclaim. The CNN taught me the " +
        "fundamentals the hard way, and the Aleo project taught me security " +
        "discipline — encryption, non-custodial key handling, multi-tenant " +
        "isolation — but annex4 is the one that changed how I think.",
    },
    {
      speaker: "moderator",
      text:
        "That's a good segue. What does your day-to-day AI workflow actually " +
        "look like? Which tools do you reach for, and for what?",
    },
    {
      speaker: "participant",
      text:
        "I've been nose-deep in AI since high school — I follow what's new " +
        "but I care more about what actually holds up a month later than " +
        "what's trending. Day to day I mostly work through Claude Code; " +
        "agents do the typing, I do the thinking.",
    },
    {
      speaker: "moderator",
      text:
        "Can you give me a concrete example — what did that look like the " +
        "last time you used it on something real?",
    },
    {
      speaker: "participant",
      text:
        "Sure — this project is the clearest example, I built it in about " +
        "five days. A typical loop looked like this. I'd write a plan first " +
        "and have the agent critique it before any code got written. Then I'd " +
        "hand chunks to subagents working in parallel — one building the MCP " +
        "tools while another wrote the seed fixtures, each in its own lane so " +
        "they didn't step on each other. And the part I care most about: I " +
        "treat prompts as code and evals as the tests for them. When I " +
        "changed the moderator prompt, I'd run the moderator eval suite, look " +
        "at the coverage and probing numbers, and keep the change only if the " +
        "numbers went up. So it's not vibes-based prompting — the eval run is " +
        "the gate, the same way a test suite gates a refactor.",
    },
    {
      speaker: "moderator",
      text:
        "Now I want your read on the product direction. Great Question just " +
        "shipped an MCP server and AI-moderated interviews. What do you find " +
        "interesting about that direction, and what would you build next?",
    },
    {
      speaker: "participant",
      text:
        "What's interesting is that the MCP server changes what a research " +
        "repository even is. It stops being a place humans go to read " +
        "reports and becomes infrastructure that other teams' agents " +
        "consume directly. A PM's planning agent could ask your repository " +
        "what customers said about onboarding and get cited evidence back, " +
        "without a human ever opening Great Question. That's a much bigger " +
        "surface than a search box. What I'd build next is along three " +
        "lines. First, eval-gated deploys for tools and prompts — a tool " +
        "description or a prompt change ships only if the eval suite says " +
        "it didn't regress, just like the loop I described. Second, " +
        "retrieval evals that actually hold up over tens of thousands of " +
        "hours of interviews, because brute-force cosine is fine for a few " +
        "hundred segments but you'll need a real recall story at that scale. " +
        "Third, shaping the tools to be ergonomic for agents specifically — " +
        "compact, stable response shapes, descriptions that say when not to " +
        "call a tool, because the consumer is a model, not a person reading " +
        "docs.",
    },
    {
      speaker: "moderator",
      text:
        "Last topic, a practical one. You're based in Europe and the team " +
        "works PST hours. How would you make the collaboration work?",
    },
    {
      speaker: "participant",
      text:
        "I'm in the Czech Republic, so I've thought about this concretely " +
        "rather than hand-waving it. My evenings in central European time " +
        "line up with mornings on the Pacific coast, so there's a real " +
        "overlap window with the team every single day — that's when I'd do " +
        "live work, pairing, reviews, anything synchronous. The rest I'd run " +
        "async and write down: decisions in docs, context in pull requests, " +
        "so progress doesn't stall waiting for a timezone to wake up. Writing " +
        "clearly in English isn't a barrier for me — I hold a Cambridge C1 " +
        "Advanced certificate — and I already work async-first this way; it's " +
        "how I built this whole thing.",
    },
    {
      speaker: "moderator",
      text:
        "That's everything on my list. Before we wrap — is there anything " +
        "you expected me to ask that I didn't?",
    },
    {
      speaker: "participant",
      text:
        "Maybe just why I'm comfortable being interviewed by my own demo. " +
        "It's the whole point, really — I didn't want to write a paragraph " +
        "claiming I engage with what you're building. I'd rather you connect " +
        "Claude to this server, ask it why this candidate wants the job, and " +
        "hear the answer come back in my own words with citations you can " +
        "click. The demo is the cover letter. That felt more honest than " +
        "another essay.",
    },
    {
      speaker: "moderator",
      text:
        "That's a great place to end. Thank you so much for your time — this " +
        "was really useful.",
    },
  ],
};
