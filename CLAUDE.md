# CLAUDE.md

This file provides guidance to agents when working with code in this repository.

## Non-Obvious Patterns

**Module system**: Server uses `NodeNext` (ESM) — MUST use `.js` extensions in imports even for `.ts` files. Client uses bundler resolution (no extensions).

**Fractional positioning**: `MIN_SPACING = 1e-9` triggers rebalance. Don't use integer positions.

**Database migrations**: `make db-migrate` applies `schema.sql`, `agent-schema.sql`, and `chat-schema.sql` (not separate commands).

**Integration tests**: Require `RUN_LLM_IT=1` env var AND running DB. Not run by default `make test`.

**Running tests**: Use the npm scripts, never `npx vitest run` directly — it skips important setup. The full default suite (`npm run test`) runs only once, at the closing gate before a PR, via `make test-gate` (see Parallel Development).
**Single test execution**: Must be workspace-scoped AND workspace-relative — `npm run test --workspace=server -- src/core/position.test.ts`, `npm run test --workspace=client -- src/context/BoardContext.viewMode.test.tsx`. `npm run test -- <path>` from the repo root does NOT filter: the root script is `A && B`, so npm appends the path to the *client* command only — the server suite runs unfiltered and the client run exits 1 with "No test files found".

**Never filter with `-t "multi word"`**: npm strips the quotes, so vitest receives `-t first` plus a stray positional filter and can report `Tests N skipped (N)` at exit 0 — a green gate that ran nothing. Run the whole file, or use a regex dot for the space (`-t no.preference`).

**Client typecheck**: `noUnusedLocals` and `noUnusedParameters` enabled — unused imports WILL fail typecheck.

**Biome overrides**: Test files can use `noExplicitAny` and empty blocks. React hooks rules (`useExhaustiveDependencies`, `useHookAtTopLevel`) enforced ONLY in `client/src/`.

**Workspace limit**: None. The per-user cap was removed in `2e5371af`; neither server nor client enforces a workspace count. Do not reintroduce one without a product decision.

**Real-time degradation**: Redis Pub/Sub → SSE. Gracefully degrades to in-process fan-out if Redis unreachable (not an error state).

**Optimistic locking**: Cards have `version` field. Stale writes return HTTP 409 (not 500).

**Request validation (issue #117)**: New/touched routes validate input with zod via [`server/src/validators/http.ts`](server/src/validators/http.ts) (`parseWith`, `sendValidationError`) and shared primitives in `validators/schemas.ts`. Every 400 body is `{ error: string; fieldErrors?: Record<string,string> }` (the client `throwRequestError` already reads it). Pass `{ message }` to keep a legacy string pinned by tests; never throw zod errors into `error-handler.ts` (they would become 500s). The `check:inline-400` guard means a new inline `res.status(400)` in `server/src/**` fails `make check`/CI; only `validators/http.ts` may send 400.

**Activity logging**: Every mutation MUST call `recordActivity()` to write `card_events` (not automatic). Only `recordActivity` / `recordTrackerActivity` may insert into `card_events` / `tracker_events` — enforced by `npm run check:event-write-routing` (allowlist: helpers, tracker-activity, seed).

**UI design authority**: `docs/pocket/rule/creative-brief.md` is the source of truth for colors (OKLCH), typography (Work Sans), spacing. Load before making UI decisions.

**Subproject isolation**: `camel-lottie/` excluded from monorepo lint, has own `package.json`. Don't apply root lint rules there.

**Work items single table (PR #204, supersedes dual-table ADR / issue #103)**: All work items now live in `cards`. Tracker/work-item creates insert into `cards` with `column_id NULL`; `tracker_items` is closed for new rows by a trigger (`server/src/db/work-item-merge-guard.sql`) and kept only until the contract phase (T20–T22 in [`docs/pocket/plans/2026-10-06-work-items-single-table/`](docs/pocket/plans/2026-10-06-work-items-single-table/), still WAITING) drops it, removes shim code, and renames `cards` → `work_items`. Treat [`docs/pocket/adr/2026-09-board-tracker-dual-table.md`](docs/pocket/adr/2026-09-board-tracker-dual-table.md) as historical context only. Tracker/unified work item edits MUST still route through [`client/src/shared/workItemMutations.ts`](client/src/shared/workItemMutations.ts) — never call `api.updateWorkItem`, `api.updateTrackerItem` or `api.updateCard` directly (exception: `BoardContext.tsx` for board-native edits); enforced by `npm run check:mutation-routing`. Do not write new code against `tracker_items`. Verify with `make check` and `npm run check:key-collisions --workspace=server` (local, needs DB); production cron: [`deploy/DEBT-CHECKS.md`](deploy/DEBT-CHECKS.md).

**Feature-module convention (issue #129)**: New product code belongs in `client/src/features/<name>/` and `server/src/modules/<name>/`; kernel shared code in `client/src/shared/` and server platform dirs — not new files in type-folders or legacy trees (`server/src/agent/`, etc.). Read [`docs/pocket/adr/2026-09-16-feature-module-convention.md`](docs/pocket/adr/2026-09-16-feature-module-convention.md). Canonical feature names and shrinking kernel-in-waiting paths: [`scripts/feature-modules/map.mjs`](scripts/feature-modules/map.mjs). CI guard: [`scripts/check-feature-modules.mjs`](scripts/check-feature-modules.mjs). Rules: new `.ts`/`.tsx` ≤300 lines; **300-on-touch** on non-trivial edits to files already >300 (extract in same PR; tests and `*.generated.ts(x)` / `/generated/` excluded); public API via each module’s `index.ts` only from outside; one-way imports (modules → kernel-in-waiting allowlist OK, not deep imports into leftover type-folder feature files). Unmapped features fail against the working-tree map. Missing `origin/main` merge-base fails loud — CI needs full fetch. Hotfix order after the convention PR: kernel extract → tracker `git mv` → later splits (#115/#121/BoardContext on next touch) into modules/features. Work-items merge adapter stays kernel (not a product feature). Do not big-bang move everything in the convention PR.

## Parallel Development (worktrees)

Several agents may work on this repo at once. Follow these rules so they do not collide on ports, data, CPU, or git state.

- **One task = one worktree = one branch = one agent.** Do feature work in `.worktree/<slug>`, created with `make wt-new SLUG=<slug> [BRANCH=<type>/<issue>-<name>]`. Never edit the main checkout while worktrees are active; it stays on slot 0 (API 3001, client 5173) for the maintainer. `wt-new` branches from a fresh `origin/main`, copies `server/.env`, assigns a free port slot N (API `3001+10N`, client `5173+10N`), rewrites `PORT`/`CLIENT_URL`/`APP_BASE_URL`/`CORS_ORIGIN`, and runs `npm install`. Worktrees made by other tools (T3, Codex) outside `.worktree/` follow the same rules but must set their own ports.
- **Start the dev stack at the beginning of UI work** so the maintainer can review it in the browser: `make wt-dev SLUG=<slug>` (background; logs in `.worktree/<slug>/.wt/`), then report the client URL. `make wt-list` shows every worktree's ports and status; `make wt-stop SLUG=<slug>` stops it. Do not start dev servers from hooks, and do not run plain `npm run dev` in a worktree (it would claim 3001/5173). Vite uses `strictPort`, so a port clash fails loudly instead of silently proxying to another worktree's API.
- **Database is shared by default** (`camel_kanban`, same Redis). Treat it as shared state: no `make db-migrate`, `db-reset`, destructive seeds, or schema changes against it from a worktree. A branch that changes schema MUST use `make wt-new SLUG=<slug> OWN_DB=1` (creates, migrates, and seeds `camel_kanban_<slug>` via `docker exec camel-kanban-db` as user `camel`; slugs are capped at 40 chars; it refuses if that database already exists). Make flags take `1` only: `OWN_DB=0` / `DROP_DB=0` are no-ops. Browser cookies are per host, not per port, so review an own-DB worktree in a separate browser profile or private window; Redis Pub/Sub is still shared, so stray SSE events across worktrees are expected noise.
- **Tests: focused per change, full suite once.** While iterating, run only the affected files, workspace-scoped (`npm run test --workspace=<server|client> -- <workspace-relative-path>`), plus `npm run typecheck` / `npm run lint` when relevant. Run the full suite only at the closing gate before opening a PR, via `make test-gate`: it holds a cross-worktree lock and exits 75 if another worktree is already running it — wait, do not bypass it with `npm run test`. Integration tests (`make test-integration`) only against an own-DB worktree. The husky pre-push hook runs lint + typecheck + build, so avoid pushing from several worktrees at the same moment.
- **Git hygiene.** Never use bare `git stash` / `git stash pop` (the stash stack is shared across worktrees; use a WIP commit). Never `git worktree remove --force`, `git reset --hard`, or delete another agent's branch. Do not touch files outside your worktree.
- **Cleanup after merge.** `make wt-rm SLUG=<slug>` stops the servers, removes the worktree (refuses if it has uncommitted changes), and prunes; the branch is kept. Add `DROP_DB=1` to drop its own database.

<!-- pocket-init:start -->
## Project Guide (generated by pocket-init)

### Stack

- **Monorepo**: npm workspaces (`client/`, `server/`)
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS v4
- **Backend**: Express 5 + TypeScript (NodeNext ESM)
- **Database**: PostgreSQL 16 (Docker)
- **Real-time**: Redis 7 (Docker) — presence + Pub/Sub → SSE
- **Lint**: Biome 2.5
- **Tests**: Vitest (server + client)

### Commands

- Build: `npm run build`
- Test: focused `npm run test --workspace=<server|client> -- <path>`; full suite `make test-gate` (pre-PR only)
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Check: `make check` (lint + mutation routing + feature-module guards; key-collision when `DATABASE_URL` set)
- Dev: `make dev` (main checkout only); worktrees: `make wt-new SLUG=x` → `make wt-dev SLUG=x` (see Parallel Development)
- Full-suite gate before PR: `make test-gate`
- DB Migrate: `make db-migrate`
- DB Seed: `make db-seed`

### Layout

- `client/` — React frontend (Vite, Tailwind CSS v4, dnd-kit)
- `server/` — Express 5 backend (Kysely, Redis, Anthropic SDK)
- `camel-lottie/` — Standalone Lottie subproject (excluded from root lint)
- `deploy/` — Deployment configs
- `docs/` — Pocket/Superpowers docs tracked here; legacy docs remote archived read-only (per maintainer). Other docs are ignored/local and not backed up by Git; preserve needed local docs in access-controlled backup storage.

### Conventions

- **Biome** for lint + format (not ESLint/Prettier)
- **Husky** git hooks: commit runs `biome check --write --staged` on fully staged files only (rejects partial staging; BSD-safe `xargs`); push rejects a ref whose local SHA is not the checked-out HEAD, then runs `npm run lint`, `npm run typecheck`, and `npm run build` on the working tree, without Vitest or architecture guards. Tests and guards stay in CI. CI does not run `npm run build`.
- **Conventional commits**: feat/fix/refactor/test scopes
- **NodeNext ESM** on server: `.js` extensions required in imports
- **Bundler resolution** on client: no extensions
- **Fractional positioning**: `MIN_SPACING = 1e-9`, never integers
- **Optimistic locking**: `version` field on cards, HTTP 409 on stale writes
<!-- pocket-init:end -->

## Pocket Enterprise

```
enterprise: true
branch_strategy: branch
create_pr: true
```
