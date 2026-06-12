// EDIT ME: replace with your own words before recording/submitting — this draft is the skeleton.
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
 * close). Voice mode, not synthetic — this is the candidate speaking.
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
        "The honest answer is that Great Question is one of the few AI " +
        "products I've seen where the AI is actually held accountable. When " +
        "you use Ask AI, every quote it gives you links back to the exact " +
        "moment in the transcript. That's a real design value, not a demo " +
        "trick — it means the model can't just make something up and get " +
        "away with it. Most AI products ask you to trust a paragraph. Yours " +
        "shows its work. I wanted to build for a team that already decided " +
        "citations are non-negotiable.",
    },
    {
      speaker: "moderator",
      text:
        "That's a clear reason. Was there a second thing that pulled you " +
        "toward us, or is it mainly the citation piece?",
    },
    {
      speaker: "participant",
      text:
        "There's a second thing, and it's the MCP server you shipped in " +
        "March. Seventy-plus tools — you turned the research repository into " +
        "infrastructure that other people's agents can query. That's a bet " +
        "on where this is all going, and it's the same bet I'd make. And " +
        "then honestly the third thing is small but it mattered: the four " +
        "project areas in the posting — semantic search, the realtime " +
        "moderator, MCP tool design, and evals — are exactly the four things " +
        "I like building most. It read less like a job description and more " +
        "like a list of my open browser tabs.",
    },
    {
      speaker: "moderator",
      text:
        "Let's go to what you've made. Walk me through something you've " +
        "built with AI on your own time — what it does, why you made it, and " +
        "what was hard.",
    },
    {
      speaker: "participant",
      text:
        "I built the thing you're talking to right now. This whole demo is " +
        "the application — I made it in about five days. It's one pipeline: " +
        "an AI moderator runs a voice interview from a discussion guide, " +
        "then when the session ends it auto-analyzes the transcript into a " +
        "summary, chapters, highlights, and suggested tags. Every segment " +
        "gets embedded, so the whole repository is semantically searchable, " +
        "and every answer comes back with citations deep-linked to the exact " +
        "transcript moment. Then the repository itself is exposed as an MCP " +
        "server, so an agent can query it directly. And there's an eval " +
        "harness on top of all of it.",
    },
    {
      speaker: "moderator",
      text:
        "What was the hardest part of building it?",
    },
    {
      speaker: "participant",
      text:
        "Two things were genuinely hard. The first was making citations " +
        "faithful and not just plausible — it's easy to get a model to " +
        "produce a quote that sounds right but isn't actually in the " +
        "transcript, so I had to constrain retrieval and then verify every " +
        "cited span against the source. The second was the moderator " +
        "knowing when to probe. A real moderator hears a thin answer and " +
        "digs once, but doesn't interrogate. Encoding that — probe a shallow " +
        "answer once, maybe twice, then move on gracefully — took the most " +
        "iteration, and it's the part I leaned on the evals for.",
    },
    {
      speaker: "moderator",
      text:
        "That's a good segue. What does your day-to-day AI workflow actually " +
        "look like? Which tools do you reach for, and for what?",
    },
    {
      speaker: "participant",
      text: "I mostly use Claude Code. It's a big part of how I work now.",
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
        "Sure. On this project, a typical loop looked like this. I'd write a " +
        "plan first and have the agent critique it before any code got " +
        "written. Then I'd hand chunks to subagents working in parallel — " +
        "one building the MCP tools while another wrote the seed fixtures, " +
        "each in its own lane so they didn't step on each other. And the " +
        "part I care most about: I treat prompts as code and evals as the " +
        "tests for them. When I changed the moderator prompt, I'd run the " +
        "moderator eval suite, look at the coverage and probing numbers, and " +
        "keep the change only if the numbers went up. So it's not " +
        "vibes-based prompting — the eval run is the gate, the same way a " +
        "test suite gates a refactor.",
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
        "so progress doesn't stall waiting for a timezone to wake up. I " +
        "already work async-first that way, so it's not a stretch — it's how " +
        "I built this whole thing.",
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
