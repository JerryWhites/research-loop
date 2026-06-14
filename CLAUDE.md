# CLAUDE.md

Read [AGENTS.md](./AGENTS.md) for the full map and contracts.

Two hard rules:

1. **Keep `npm test` (token-free) green** — never commit with a red typecheck
   or failing tests.
2. **Don't break the `moderatorStep` contract** in `lib/moderator/textLoop.ts`
   — its signature and `ModeratorState` shape are frozen; the eval harness
   depends on them.
