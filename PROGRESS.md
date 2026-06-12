# research-loop — Build Progress

**Last updated:** 2026-06-12 (paused mid-build for sleep)
**Plan being executed:** `E:\Projects\gq-demo\BUILD_PLAN.md`
**Working dir:** `E:\Projects\gq-demo\research-loop\`

This file is the resume point. Read it + `BUILD_PLAN.md` to continue.

---

## TL;DR

Foundation is built and **verified working**: project scaffold, full toolchain,
the database layer, the LLM client wrappers, vector math, and the discussion
guides. Roughly **30%** of the plan is done — the unglamorous-but-load-bearing
half (data + infra + clients) that everything else sits on. No API keys are
configured yet, so nothing that calls OpenAI/Anthropic has been run live, but
all of it is structured to run once keys are in `.env.local`.

---

## Environment / toolchain (DONE + verified)

- Node v26.3.0, npm 11.16.0, git 2.44 present.
- `npm install` works (226 packages). **esbuild + sharp install scripts were
  approved** (npm security wrapper blocks them by default) and rebuilt — `tsx`
  and `vitest` confirmed working via smoke tests.
- Next.js pinned to **15.5.19** (the initial 15.1.3 had CVE-2025-66478; patched).

## Files that exist and are VERIFIED

| File | What it is | Verified? |
|---|---|---|
| `package.json` | deps + scripts (dev/build/typecheck/seed/evals/test) | installs clean |
| `tsconfig.json`, `next.config.mjs`, `next-env.d.ts`, `vitest.config.ts` | configs (path alias `@/*` → `./*`) | tsx resolves alias ✓ |
| `.gitignore`, `.env.example` | secrets template documents every env var | — |
| `lib/env.ts` | lazy typed env access; loads `.env`/`.env.local` for tsx | used by smoke test ✓ |
| `lib/pii.ts` | regex PII scrub (email/phone/long-number) | pure, ready for unit test |
| `lib/db/schema.sql` | full schema: guides, sessions, segments, chapters, highlights, tags, session_tags, eval_runs | applied ✓ |
| `lib/db/client.ts` | libSQL client + `ensureSchema()` (idempotent) | ✓ |
| `lib/db/types.ts` | domain TS types | ✓ |
| `lib/db/queries.ts` | all CRUD: guides/sessions/segments/embeddings/chapters/highlights/tags/eval_runs | **roundtrip tested** ✓ |
| `lib/search/cosine.ts` | float32↔blob serialization, cosineSim, topKByCosine (pure) | embedding blob roundtrip ✓ |
| `lib/llm/json.ts` | robust JSON extraction from model output (fences/balanced spans) | pure, ready for unit test |
| `lib/llm/anthropic.ts` | `complete()` + `completeStructured(zodSchema)` with retry | written, untested live (no key) |
| `lib/llm/openai.ts` | `embed()`, `embedOne()`, `mintRealtimeSession()` | written, untested live (no key) |
| `lib/moderator/guide.ts` | 2 discussion guides: **"Why Great Question?" self-interview** + "How teams do research" | ✓ |
| `scripts/init-db.ts` | applies schema; `npm run db:init` | ran ✓ |

**Verification done:** `npx tsx scripts/init-db.ts` → "Schema applied." A query
roundtrip inserted a guide/session/segment, stored a `[0.1,0.2,0.3]` embedding
as a float32 blob, and read it back exactly. Test DB + temp files cleaned up.

---

## What REMAINS (in suggested build order)

These map to tasks #3–#10 in the session task list and §3–§6 of BUILD_PLAN.

1. **Moderator brain — finish** (task #3, ~½ done)
   - [ ] `lib/moderator/instructions.ts` — `buildInstructions(guide)`: warm/neutral
     persona, probing rule (≤2 probes on shallow answers), no leading questions,
     time-box, consent open + "anything I didn't ask?" close. Used by BOTH the
     Realtime session (voice) and the text loop.
   - [ ] `lib/moderator/textLoop.ts` — `moderatorStep(guide, transcript)`:
     produces the next moderator utterance + covered-topic state via Claude.
     This is the shared "brain" for text mode AND the eval persona-vs-moderator runs.

2. **Analysis pipeline** (task #4) — `lib/analysis/analyze.ts`: one
   `completeStructured` call over the full transcript → `{summary_md, chapters,
   highlights[segmentId,label,why], tags[]}` (Zod schema), then `embed()` all
   segments and persist. Idempotent / retriggerable.

3. **Search + Ask** (task #5) — `lib/search/embed.ts` (batch embed segments),
   `retrieve.ts` (load all segments, brute-force topK cosine, optional Haiku
   rerank), `ask.ts` (Claude synthesis with **numbered citations → segment id +
   deep link**; hard rule: no uncited claims).

4. **MCP server** (task #6) — `lib/mcp/tools.ts` (5 pure tool handlers:
   list_sessions, get_session, search_repository, ask_repository,
   get_eval_results) + `app/api/mcp/route.ts` via `mcp-handler`. Keep responses
   compact JSON with stable keys.

5. **Eval harness** (task #7) — `evals/personas/*`, `evals/suites/{moderator,
   retrieval,faithfulness}.ts`, `evals/gold/retrieval.json`, `evals/run.ts` →
   writes `evals/REPORT.md` + records `eval_runs`. `npm run evals`.

6. **UI** (task #8) — `app/layout.tsx`, `globals.css`, landing `page.tsx`,
   `interview/[id]` (text client now; voice WebRTC client + `api/realtime/token`
   route), `sessions` list + `[id]` detail (transcript/chapters/highlights,
   `#t=<ms>` scroll-highlight target), `ask` page. Plus API routes:
   `api/interview/[id]/turn`, `api/interview/[id]/end`, `api/ask`.

7. **Seed + tests** (task #9) — `scripts/seed.ts` (insert default guides; create
   the self-interview session content + 2–3 research sessions; run analysis +
   embeddings). `tests/*.test.ts`: cosine, pii, json-extraction, guide schema,
   mcp input schemas — **must pass token-free**.

8. **Docs + verify** (task #10) — `README.md` (quickstart `claude mcp add` first,
   eval table, tradeoffs), `AGENTS.md`, GitHub Actions CI, **`git init` + real
   conventional-commit history**, `npm run typecheck` + `npm test` green.

---

## Decisions already locked (don't re-litigate)

- TS + Next.js 15 App Router; one deployable artifact for UI + API + MCP.
- libSQL local file (`file:./data/research-loop.db`) — **no vector DB on
  purpose**; brute-force cosine over a few hundred segments. Say so in README.
- Embeddings: OpenAI `text-embedding-3-small`. Analysis/Ask/judge: Claude
  (`claude-fable-5`; `claude-haiku-4-5` for rerank/persona bots).
- Voice: OpenAI Realtime API via WebRTC, ephemeral token minted server-side
  (`mintRealtimeSession` already written). **Day-1 voice go/no-go gate still
  applies** — if it's flaky, ship text-mode-first with voice "experimental".
- MCP via `mcp-handler` (installed) on `/api/mcp`, Streamable HTTP.

## Gotchas for whoever resumes

- **npm install scripts are blocked by default** here. If deps change, run
  `npm approve-scripts esbuild` / `sharp` then `npm install` again, or `tsx`/
  `vitest`/`next` image opt will break.
- PowerShell mangles inline TS passed via here-strings (esp. `=>`, `/`). Write
  temp `.ts` files and run with `npx tsx`, don't inline.
- `@/*` path alias works in tsx and vitest (alias set in `vitest.config.ts`).
- No `.env.local` exists yet → anything calling OpenAI/Anthropic throws
  `Missing required environment variable`. Add keys before seed/evals/live UI.
- Run `npm run typecheck` after the next batch of files — nothing has been
  type-checked as a whole project yet (individual modules compile via tsx).

## Resume command

```
cd E:\Projects\gq-demo\research-loop
# continue at "What REMAINS" item 1 (lib/moderator/instructions.ts)
```
