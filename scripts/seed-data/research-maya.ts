/**
 * Synthetic research-workflow fixture: Maya, a senior UX researcher at a B2B
 * SaaS company. Follows GUIDE_RESEARCH (guide-research-workflow) topic order:
 * role → last-study → tools → pain → automate. Text mode, synthetic.
 *
 * Her defining pain is the synthesis backlog ("a week of tagging for every
 * week of interviews") — written to be quotable for cross-session questions
 * like ask_repository("what's the biggest pain in research today?"), where her
 * answer differs from Tomáš's (searchability) and Priya's (stakeholder reach).
 * Includes a visible probe on the tools topic.
 */

import type { SeedSession } from "./types";

export const researchMaya: SeedSession = {
  sessionId: "session-research-maya",
  guideId: "guide-research-workflow",
  participantLabel: "Maya — UX researcher (synthetic)",
  mode: "text",
  synthetic: true,
  turns: [
    {
      speaker: "moderator",
      text:
        "Thanks for making the time. This is a short conversation about how " +
        "you run customer research today — your workflow, your tools, and " +
        "where the friction is. It's being recorded and transcribed and " +
        "should take about ten minutes. To start: tell me about your role " +
        "and how research fits into your work.",
    },
    {
      speaker: "participant",
      text:
        "I'm a senior UX researcher at a B2B SaaS company — we make workflow " +
        "software for finance teams. I'm one of two researchers supporting " +
        "about forty product people, so I'm spread thin. We run continuous " +
        "discovery, which in practice means I'm doing roughly five customer " +
        "interviews a week, every week, on whatever the product trios are " +
        "trying to figure out next.",
    },
    {
      speaker: "moderator",
      text:
        "Walk me through the last piece of customer research you ran, start " +
        "to finish.",
    },
    {
      speaker: "participant",
      text:
        "Last sprint it was about an approvals feature. I recruited eight " +
        "existing customers — admins who manage approval chains — and ran " +
        "forty-five-minute Zoom calls over two weeks. I take notes by hand " +
        "while I talk, which is its own skill, then afterward I go back " +
        "through the recordings and pull the moments that mattered. Then I " +
        "tag everything in Dovetail, cluster the tags into themes, and write " +
        "up a findings doc with clips for the trio. That last stretch — " +
        "synthesis — is where all the time goes.",
    },
    {
      speaker: "moderator",
      text:
        "When you pull the moments that mattered, how do you decide what " +
        "counts as a moment versus just chatter?",
    },
    {
      speaker: "participant",
      text:
        "It's anything that surprises me or contradicts what the team " +
        "assumed. If three admins all describe the same workaround for a " +
        "missing feature, that's a moment — that's a pattern. If someone " +
        "lights up or gets visibly frustrated, that's a moment too, because " +
        "emotion usually marks something the roadmap is getting wrong. The " +
        "boring confirmations I mostly skip; the team doesn't need ten clips " +
        "of people saying the thing works.",
    },
    {
      speaker: "moderator",
      text:
        "What tools do you use across recruiting, interviewing, and " +
        "synthesis, and what do you like or dislike about them?",
    },
    {
      speaker: "participant",
      text: "Mostly Zoom and Dovetail. They're fine.",
    },
    {
      speaker: "moderator",
      text:
        "Tell me more about that — when you say they're fine, what works and " +
        "what doesn't?",
    },
    {
      speaker: "participant",
      text:
        "Okay, more honestly: Zoom is just the pipe, no complaints, it " +
        "records and transcribes and that's all I need from it. Dovetail is " +
        "where it gets complicated. I genuinely like it as a place to store " +
        "and tag and clip — the highlight reels I can build out of it are " +
        "great for stakeholders. But the tagging itself is brutal. Every tag " +
        "is a manual decision, and on an eight-person study that's hours and " +
        "hours of me scrubbing transcripts. Recruiting is a separate mess — " +
        "we use a panel tool plus a lot of begging our customer success team " +
        "for warm intros. So no single tool is bad, it's that the seams " +
        "between them are all me.",
    },
    {
      speaker: "moderator",
      text:
        "What's the most painful or time-consuming part of the whole " +
        "process?",
    },
    {
      speaker: "participant",
      text:
        "Synthesis, without question. The ratio that breaks my brain is " +
        "roughly a week of tagging for every week of interviews. So the more " +
        "research I do, the further behind I get — every week of talking to " +
        "customers buys me another week of sitting alone with transcripts. " +
        "By the time a findings doc is polished, the trio has sometimes " +
        "already moved on, and that's heartbreaking, because the insight was " +
        "good, it was just late. The bottleneck isn't talking to people. " +
        "It's turning forty hours of conversation into something a busy team " +
        "will actually read.",
    },
    {
      speaker: "moderator",
      text:
        "If you could hand one part of research to an AI agent and trust it, " +
        "what would it be?",
    },
    {
      speaker: "participant",
      text:
        "The first-pass synthesis. I don't want it to replace my judgment — " +
        "I want it to do the grunt work and then let me approve or fix it. " +
        "Concretely: after a study, draft me a highlight reel. Pull the " +
        "candidate quotes, group them into themes, tie each one to the " +
        "research goal, and show me where it got each clip so I can check " +
        "it. If it could get me to a reviewable draft in an hour instead of " +
        "a week, I'd do twice the research and it'd actually land on time. " +
        "The keyword is approve — I stay the editor, it does the first draft.",
    },
    {
      speaker: "moderator",
      text:
        "What would have to be true for you to trust that draft enough to " +
        "send it on?",
    },
    {
      speaker: "participant",
      text:
        "Traceability, mostly. Every claim in the draft has to link to the " +
        "exact clip it came from, so checking it is one click, not a " +
        "re-watch. And it has to be honest about uncertainty — if only one " +
        "person said something, don't dress it up as a theme. If it tied " +
        "each highlight back to the study goal and showed me its receipts, " +
        "I'd spot-check a few, fix the framing, and ship it. What I won't " +
        "tolerate is a confident summary I can't verify — that just moves " +
        "the work, it doesn't remove it.",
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
        "Maybe whether I trust AI summaries at all, given how much I just " +
        "complained. And the answer is: only if I can see the source. A " +
        "summary with no clip behind it is worse than nothing, because now I " +
        "have to redo the work just to check it. But a draft that links " +
        "every claim to the moment it came from? That I'd use tomorrow.",
    },
    {
      speaker: "moderator",
      text: "That's really helpful — thank you so much for your time.",
    },
  ],
};
