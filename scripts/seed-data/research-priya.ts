/**
 * Synthetic research-workflow fixture: Priya, a design lead who runs scrappy
 * usability testing alongside her design work. Follows GUIDE_RESEARCH topic
 * order: role → last-study → tools → pain → automate. Text mode, synthetic.
 *
 * Her defining pain is reach — stakeholders don't read research reports — so
 * she wants insights pushed into where the team already works. That's a third
 * distinct angle on the shared "synthesis / searchability" theme (Maya: the
 * synthesis backlog; Tomáš: no searchable history; Priya: nobody reads the
 * output), so cross-session questions resolve to multi-source answers. Tools:
 * Maze plus hallway tests. Includes a visible probe on the pain topic.
 */

import type { SeedSession } from "./types";

export const researchPriya: SeedSession = {
  sessionId: "session-research-priya",
  guideId: "guide-research-workflow",
  participantLabel: "Priya — design lead (synthetic)",
  mode: "text",
  synthetic: true,
  turns: [
    {
      speaker: "moderator",
      text:
        "Thanks for the time. This is a short conversation about how you run " +
        "customer research today — your workflow, your tools, and where the " +
        "friction is. It's recorded and transcribed and should take about " +
        "ten minutes. To start: tell me about your role and how research " +
        "fits into your work.",
    },
    {
      speaker: "participant",
      text:
        "I'm a design lead at a consumer mobile company — I run a team of " +
        "five designers. Research for us isn't a separate function, it's " +
        "stitched into the design process. We test almost everything before " +
        "it ships, but it's lightweight: quick usability sessions, a lot of " +
        "what I'd call hallway testing, the occasional unmoderated study. " +
        "I'm not a trained researcher and neither is my team — we're " +
        "designers who refuse to ship blind.",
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
        "Last week we were redoing the onboarding flow. I built a prototype " +
        "and threw it into Maze for an unmoderated test — set up the tasks, " +
        "shared the link, had about thirty people run through it overnight. " +
        "That gave me click paths and drop-off numbers by morning. Then to " +
        "get the why behind the numbers, I literally walked around the " +
        "office and our co-working space and grabbed five people for " +
        "five-minute hallway tests on my phone. Combined the two, made a " +
        "Figma board with the highlights, and presented it at the next " +
        "product review.",
    },
    {
      speaker: "moderator",
      text:
        "What tools do you use across recruiting, interviewing, and " +
        "synthesis, and what do you like or dislike about them?",
    },
    {
      speaker: "participant",
      text:
        "I lean on a couple of things together, depending on the question.",
    },
    {
      speaker: "moderator",
      text:
        "Can you give me a concrete example of when you'd reach for each one?",
    },
    {
      speaker: "participant",
      text:
        "Sure. If the question is 'where do people get stuck,' that's Maze — " +
        "I want the numbers, the drop-off, the click paths, at scale and " +
        "overnight. If the question is 'why did they get stuck,' numbers " +
        "can't tell me, so that's a hallway test where I can watch a face " +
        "and ask one follow-up. I almost always run them as a pair: Maze to " +
        "find the cliff, hallway tests to understand why people fall off it. " +
        "One without the other is half an answer.",
    },
    {
      speaker: "moderator",
      text:
        "What do you like or dislike about that toolset overall?",
    },
    {
      speaker: "participant",
      text:
        "Maze is the workhorse for unmoderated tests — I love how fast it " +
        "is, link out at night, data by morning, no scheduling. Hallway " +
        "tests need zero tooling, just my phone and some courage. For " +
        "putting it together I live in Figma, because that's where my team " +
        "already is. What I dislike is that none of it connects — Maze " +
        "numbers live in Maze, hallway quotes live in my notes app, and I'm " +
        "the human glue copying things into a Figma board by hand every " +
        "single time.",
    },
    {
      speaker: "moderator",
      text:
        "What's the most painful or time-consuming part of the whole " +
        "process?",
    },
    {
      speaker: "participant",
      text: "Honestly? Getting anyone to read the results.",
    },
    {
      speaker: "moderator",
      text:
        "Tell me more about that — what does that look like when it goes " +
        "wrong?",
    },
    {
      speaker: "participant",
      text:
        "So I'll spend a day making a genuinely good report — clear " +
        "findings, real clips, the whole thing — drop it in a channel, and " +
        "it gets two thumbs-up emojis and then nothing. Three weeks later " +
        "someone proposes building the exact thing we watched five users " +
        "fail at, because they never opened the report. The insight existed; " +
        "it just didn't reach the person making the decision at the moment " +
        "they were deciding. A report is a place people have to go, and " +
        "nobody goes. That's the real waste — not the testing, the testing " +
        "is fun. It's that good findings die in a doc nobody opens.",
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
        "Distribution — meet people where they already are. I don't want " +
        "another dashboard I have to herd people toward. I want the insight " +
        "to show up in the room where the decision is happening. So when " +
        "someone in our planning tool writes a ticket about onboarding, an " +
        "agent should surface 'hey, five users failed this exact step last " +
        "month, here's the clip.' Push, not pull. If AI could turn my " +
        "findings into the right nudge in Slack or in the ticket — with the " +
        "clip attached so it's credible — that single thing would make my " +
        "research actually change what gets built.",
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
        "Maybe whether the lightweight stuff even counts as real research. I " +
        "used to be insecure about that — it's not rigorous, it's five " +
        "people in a hallway. But a scrappy test that ships in a day and " +
        "actually changes a decision beats a beautiful study that lands two " +
        "weeks too late. Speed and reach matter more than polish, at least " +
        "at my scale.",
    },
    {
      speaker: "moderator",
      text: "That's a great note to end on — thank you so much for your time.",
    },
  ],
};
