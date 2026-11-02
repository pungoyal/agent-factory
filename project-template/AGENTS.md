# Agent map

<!-- A map, not a manual. ~100 lines max. Long instruction files cost more and don't help; rules live in lint, tests and hooks. -->

## Layout
- `apps/web` — Next.js app (UI). Talks to `packages/core` only.
- `apps/api` — HTTP API.
- `packages/core` — domain logic. Pure, fully tested.
- `packages/db` — schema, migrations, queries. Only `packages/core` imports it.
- `tests/acceptance/<issue>` — written by QA. Read-only for builders.

## Commands
- `pnpm dev` — run everything locally (uses `$DATABASE_URL`)
- `pnpm test:affected` — tests for changed packages
- `pnpm typecheck`, `pnpm lint`, `pnpm knip`, `pnpm dup:changed`, `pnpm depcruise`

## Where things are decided
- Product intent: `PROJECT.md`. Process and risk lanes: `WORKFLOW.md`. Machine policy: `.factory/`.

## Non-obvious rules
- Money values are integer minor units. Never floats.
- All times stored UTC; convert at the edge.
- <add only rules a smart newcomer would get wrong>
