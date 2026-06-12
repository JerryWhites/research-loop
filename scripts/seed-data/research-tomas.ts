/**
 * Synthetic research-workflow fixture: Tomáš, a PM who does customer research
 * on the side rather than as his main job. Follows GUIDE_RESEARCH topic order:
 * role → last-study → tools → pain → automate. Text mode, synthetic.
 *
 * His defining pain is the lack of a searchable history ("I know someone said
 * it, I can never find who") plus recruiting friction, and he's openly
 * skeptical of AI summaries that flatten nuance — a deliberate contrast to
 * Maya's synthesis-backlog pain and Priya's stakeholder-reach pain, so
 * cross-session questions get multi-source, multi-angle answers. Includes a
 * visible probe on the last-study topic.
 */

import type { SeedSession } from "./types";

export const researchTomas: SeedSession = {
  sessionId: "session-research-tomas",
  guideId: "guide-research-workflow",
  participantLabel: "Tomáš — PM who does research (synthetic)",
  mode: "text",
  synthetic: true,
  turns: [
    {
      speaker: "moderator",
      text:
        "Thanks for joining. This is a short conversation about how you run " +
        "customer research today — your workflow, your tools, and where it " +
        "gets painful. It's recorded and transcribed, about ten minutes. To " +
        "start: tell me about your role and how research fits into your work.",
    },
    {
      speaker: "participant",
      text:
        "I'm a product manager on a payments team, and research is maybe a " +
        "fifth of my job — nobody gave me that fifth, I carved it out " +
        "because the alternative is guessing. We don't have a dedicated " +
        "researcher on my squad, so if I want to actually hear from " +
        "customers, I'm the one setting up the calls. It's very ad hoc. " +
        "Whenever a roadmap debate gets heated, I go talk to five or six " +
        "customers to settle it.",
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
        "Honestly it was pretty scrappy.",
    },
    {
      speaker: "moderator",
      text:
        "That's okay — walk me through the scrappy version step by step, " +
        "what did you actually do?",
    },
    {
      speaker: "participant",
      text:
        "Fair. We were debating whether to build instant payouts. I pinged " +
        "maybe a dozen customers I had relationships with, got six to take a " +
        "thirty-minute call over a week, and just talked to them on Meet " +
        "with a Notion doc open, typing as fast as I could. No real script — " +
        "I had four questions in my head and followed whatever was " +
        "interesting. Afterward I had six messy Notion pages. I skimmed " +
        "them, pulled out a few quotes that backed the direction I already " +
        "suspected, dropped them in a Slack thread, and we made the call. " +
        "It worked, but I know I cherry-picked, and those six Notion pages " +
        "have never been opened again.",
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
        "Google Meet for the calls, Notion for notes, Slack for sharing. " +
        "And the gaps between those tools are exactly where everything falls " +
        "apart. Recruiting is the worst part — I don't have a panel, so it's " +
        "me digging through our CRM and sending awkward 'can I borrow thirty " +
        "minutes' emails, and half don't reply. Notion is fine for writing " +
        "but it's a graveyard; notes rot in there the second the meeting " +
        "ends. And Slack means insights live for about a day and then scroll " +
        "off into the void. None of these tools is built for research, I'm " +
        "just bending general tools into the shape I need.",
    },
    {
      speaker: "moderator",
      text:
        "You mentioned recruiting is the worst part — what does a bad " +
        "recruiting week actually look like for you?",
    },
    {
      speaker: "participant",
      text:
        "A bad week is me sending fifteen emails and getting three replies, " +
        "two of which want a gift card I don't have budget for. Then the one " +
        "person who says yes reschedules twice and finally no-shows. " +
        "Meanwhile the roadmap decision I needed the research for has already " +
        "been made without it, because the team couldn't wait a week and a " +
        "half for me to wrangle six calls. So the cost isn't just my time — " +
        "it's that slow recruiting means research arrives after the decision, " +
        "which makes people quietly stop asking for it.",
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
        "The thing that actually kills me is that there's no searchable " +
        "history. I'll be in a planning meeting and think, I know a customer " +
        "told us exactly this six months ago — I can picture the call — and " +
        "I can never find who said it. It's buried in some Notion page or a " +
        "dead Slack thread. So we end up re-litigating questions we already " +
        "answered, or worse, re-interviewing people about something we " +
        "already learned. All that signal we paid for in customer time just " +
        "evaporates because nothing is searchable across calls.",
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
        "Recruiting and searchable memory — but I'll be straight with you, " +
        "I'm skeptical of the summary part. Every AI summary I've seen " +
        "flattens the nuance; it gives me the gist and quietly drops the one " +
        "weird caveat that was the actual insight. So what I'd trust isn't a " +
        "summary, it's search. Let me ask a question in plain language and " +
        "get back the exact moments people said things, with who said it and " +
        "a link to the clip — don't paraphrase it for me, show me the " +
        "receipt. If it does that, I'll do my own synthesis. The day it " +
        "tells me 'customers want X' with no quote attached is the day I " +
        "stop trusting it.",
    },
    {
      speaker: "moderator",
      text:
        "If that searchable memory existed across all your past calls, how " +
        "would it change a week for you?",
    },
    {
      speaker: "participant",
      text:
        "It'd flip the order of operations. Right now I interview first and " +
        "hope I remember it later. With real search, I'd start a planning " +
        "debate by asking what we already know — 'have customers mentioned " +
        "instant payouts before, and who?' — and only go run new calls to " +
        "fill the actual gaps. I'd stop re-interviewing people about things " +
        "we already learned. Honestly the biggest change is political: when " +
        "I can pull up three customers by name who said the thing, in the " +
        "meeting, the decision stops being whoever argues loudest and starts " +
        "being whoever has evidence. That's worth more than any summary.",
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
        "Maybe whether I'd ever hand the actual interviewing to AI. And " +
        "yeah, the early scrappy calls, the ones where I'm just settling a " +
        "debate — I'd let an AI run some of those, as long as I can read the " +
        "transcript after and it didn't lead the witness. The high-stakes " +
        "ones I'd still do myself. But screening calls? Take them, please.",
    },
    {
      speaker: "moderator",
      text: "That's genuinely useful — thank you so much for your time.",
    },
  ],
};
