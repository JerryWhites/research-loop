# AGENTS.md

Guidance for AI agents (and people) working in this repo. The posting asked for
code documented "for people and agents" — this is that file. Read the
[README](./README.md) for the product story; read this for the map and the
contracts you must not break.

## What this repo is

`research-loop` is a Next.js 15 (App Router) app that runs AI-moderated
interviews, auto-analyzes each session into summary/chapters/highlights/tags,
and serves a semantically searchable transcript repository whose answers cite
the exact transcript moment — all also exposed as a 5-tool MCP server, plus an
eval harness. One deployable artifact: UI + API + MCP.

## Map — where things live, and the load-bearing contracts

- `lib/moderator/textLoop.ts` — the shared moderator brain. **`moderatorStep`,
  `ModeratorState`, `initialModeratorState`, and `stepResponseSchema` are a
  FROZEN contract**: the eval harness (persona-bot ↔ moderator) and the text
  UI both call `moderatorStep`. Don't change its signature or the state shape
  without updating evals in lockstep.
- `lib/moderator/instructions.ts` — `buildInstructions(guide, { mode })`, the
  single source of moderator behavior for *both* voice and text. Pure (no
  env/db) so it's unit-testable. The probing/neutrality/closing wording is
  asserted by tests.
- `lib/mcp/tools.ts` — the **single source of truth** for MCP tool defs (names,
  descriptions, input schemas, handlers). The route (`app/api/mcp/route.ts`)
  and the tests both consume it; it imports no Next.js so tests can too.
- `lib/db/queries.ts` — **all DB access goes through here.** Compose existing
  queries; don't reach into the client elsewhere. The DB is libSQL/SQLite.
- `lib/env.ts` — **lazy env rule: importing any module must never require a
  key.** Only `requireEnv()` throws, and only when called. The token-free test
  suite depends on this; don't read keys at module top level.
- `lib/search/` — `cosine` (pure math), `retrieve` (`searchRepository`,
  brute-force cosine + optional rerank, participant-only by default), `ask`
  (`askRepository` + `parseCitationMarkers` — every claim must carry a `[n]`).
- `lib/analysis/analyze.ts` — one structured Claude call → summary/chapters/
  highlights/tags, then embeddings. Idempotent.

## How to verify a change

- **Always:** `npm run typecheck && npm test` — both are token-free and must be
  green. Never commit with a red typecheck.
- **When touching moderator / ask / retrieval prompts:** also run
  `npm run evals -- --quick` (needs API keys) and keep or revert the prompt
  change based on the numbers. That loop is the point — prompt changes are
  gated on evals, not vibes.
- **Build:** `npm run build` requires **Node 20–24**. Node 26 breaks Next's
  resolver (`EISDIR … readlink`) — not an app bug; see the README. `.nvmrc`
  pins 22 and CI builds on 22.

## Conventions

- **Conventional commits** (`feat:`, `fix:`, `docs:`, …) with a real history.
- **Named exports in `lib/`** (no default exports outside Next.js pages/routes).
- **Zod for every parse of model output**, via `completeStructured(schema, …)`.
- **MCP responses use snake_case stable keys**, compact JSON, no prose wrappers
  — agents parse them.
- **Model choice via `config`**, never hardcoded ids: quality work
  (analysis/ask/judge) uses `config.anthropicModel()` (free by default); cheap/fast
  work (rerank/persona bots) uses `config.anthropicFastModel()`.
- **All-free fallback chain**: all chat goes through `complete()` in
  `lib/llm/anthropic.ts`, which walks `config.anthropicFallbackModels()` (free
  models, different providers) when the prior model 429s / 5xxs / returns an
  empty body. Keep the chain all-free; don't add a call path that bypasses it.
  Covered by `tests/llm-fallback.test.ts`.
- **No new npm dependencies** without a reason written in the PR/commit body.
- TypeScript strict, `type: module`, path alias `@/*` → repo root, double
  quotes, semicolons, file-top block comment stating non-obvious decisions.

## Cost warnings — which scripts spend tokens

- `npm run typecheck`, `npm test`, `npm run db:init`, and the transcript stage
  of `npm run seed` are **free** (no API calls).
- `npm run seed` **with keys** spends a little (analysis + embeddings over four
  short sessions) — cents.
- `npm run evals` is the spendy one: persona interviews × seeds × ~22 turns,
  plus judge and faithfulness calls — roughly **$5–15** for the full suite. Use
  `--quick` first (3 personas, fewer questions) when iterating.
