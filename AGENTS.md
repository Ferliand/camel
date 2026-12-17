# AGENTS.md

## Code and data

- Server imports use `.js` extensions under NodeNext. Client imports use bundler resolution, and unused locals/imports fail typecheck.
- Use fractional card positions. Rebalance at `MIN_SPACING = 1e-9`. Card writes use `version` for optimistic locking and return HTTP 409 on stale versions. Every mutation must call `recordActivity()` to write `card_events`. Only `recordActivity` may insert into `card_events` (`check:event-write-routing`).
- Validate route input with zod via `server/src/validators/http.ts` (`parseWith`, `sendValidationError`). 400 bodies are `{ error, fieldErrors? }`. Inline `res.status(400)` fails `check:inline-400`.
- No per-user workspace limit (removed in `2e5371af`). Do not reintroduce one without a product decision.
- Follow the [feature-module ADR](docs/pocket/adr/2026-09-16-feature-module-convention.md) and [module map](scripts/feature-modules/map.mjs). Put product code in `client/src/features/<name>/` or `server/src/modules/<name>/`. Import cross-module APIs through `index.ts` and respect the direction and kernel allowlist in the ADR. The api hub (`client/src/api.ts`) imports each feature's `features/<name>/api.ts` transport entry instead, which may re-export only pure same-feature leaves. New TypeScript files are capped at 300 lines. Extract code on non-trivial edits to oversized files. Tests and generated files are exempt.
- All work items live in `cards`; tracker items use `column_id NULL`, and `uq_cards_workspace_key` keeps one key per workspace. The legacy tracker tables are dropped by a guarded block at the end of `server/src/db/schema.sql`; never write code against them. See the [single-table ADR](docs/pocket/adr/2026-12-work-items-single-table.md) (the `work_items` rename was skipped; the [dual-table ADR](docs/pocket/adr/2026-09-board-tracker-dual-table.md) is history only). Route tracker and unified edits through `client/src/shared/workItemMutations.ts`. `BoardContext.tsx` may use direct APIs for board-native edits. Board field edits use `PATCH /cards` and reverse status edits use `PATCH /work-items`. Verify mutation routing with `make check`.
- Load the [creative brief](docs/pocket/rule/creative-brief.md) before making UI decisions.
- Use the `db-migration` skill for schema changes. `make db-migrate` applies the base, agent, and chat schemas in one transaction through the [migration entry point](server/src/db/migrate.ts).

## Investigation

- Verify Graphify paths and historical guidance against this checkout. Ask before regenerating the graph.
- For API failures, capture method, path, and status. Trace the client request through `server/src/index.ts` and `server/src/routes.ts`. Reproduce middleware and mount-order failures through the composed router.
- Match the live deployment to the reported hostname. The `camel-server` skill covers `camel.web.id` and `api.camel.web.id`.
- Redis Pub/Sub backs SSE. If Redis is unreachable, real-time events fall back to in-process fan-out.

## Worktrees and verification

- Use one task, branch, and agent per worktree. For feature work, use `make wt-new SLUG=<slug> [BRANCH=<branch>]` from the main checkout. Keep the main checkout untouched while worktrees are active. Each worktree needs its own ports. Main uses API 3001 and client 5173.
- For UI work, start `make wt-dev SLUG=<slug>` at the beginning and report the client URL. Use `make wt-list` and `make wt-stop SLUG=<slug>` to manage the stack. Avoid plain `npm run dev` inside worktrees and keep dev servers out of hooks.
- Worktrees share PostgreSQL and Redis by default. Run migrations, resets, destructive seeds, and integration tests only against an isolated worktree database. Use `make wt-new SLUG=<slug> OWN_DB=1` only when the task changes the schema; every other task uses the shared database. An own-DB browser session needs a separate profile or private window because cookies are shared across ports. Redis events may still cross worktrees.
- Log in to a worktree stack with a password, not Google: Google's redirect URI is bound to port 3001, so Google sign-in fails with `redirect_uri_mismatch` on any other slot. An own-DB worktree is seeded with the verified `demo` / `password` account. On the shared database, use your own username and a password set once in Settings → Password; a session from any localhost port also carries over, because the cookie ignores the port. After pulling a `main` that changes the schema, run `make db-migrate` on the shared database, or pages fail with missing-column 500s.
- Match `node --version` to `.nvmrc`. From the root, run `make test-focused WORKSPACE=server FILE=src/core/position.test.ts`. Choose server or client and a workspace-relative path. Use a space-free regex such as `TEST_NAME=base.gap`. Avoid direct runner calls and root test scripts with path arguments. See the [test runner guide](.agents/skills/test-runner/SKILL.md).
- Property tests (`*.property.test.ts`, fast-check) run with fixed seeds. Replay a failure with `FC_SEED=<seed> FC_PATH=<path>` plus `TEST_NAME`, explore with `FC_SEED=random`, stress with `FC_NUM_RUNS=1000`, and run date properties under `TZ=America/New_York` after date-math changes. See the [property test section](.agents/skills/test-runner/SKILL.md#property-tests) and the [#318 report](docs/perf/2026-12-15-issue-318-report.md).
- Client tests run on happy-dom by default. Pin `// @vitest-environment jsdom` only where jsdom behaviour is needed and `node` for pure suites. Never add a package that any test mocks to `client/vitest.optimizer-include.mjs`. The server default run skips the env-gated integration files, so focused runs of them need `RUN_INTEGRATION=1` or `RUN_LLM_IT=1`. Profile a suite with `make test-profile WORKSPACE=server|client`; rollback steps are in the [#317 profile record](docs/perf/2026-12-14-issue-317-profile.md#rollback).
- TypeScript 7 runs 4 checkers per project and builds 4 projects at once by default. When several worktrees compile at the same time on a memory-constrained machine, run `tsc` directly with `--checkers 2`, and add `--builders 1` for the client's `tsc -b`. See the [TypeScript 7 compatibility record](docs/perf/2026-12-13-issue-307-typescript7-compat.md).
- `make build` uses npm. The opt-in `make build-cached` (or `make build-server-cached` / `make build-client-cached` for one workspace) replays both builds from a Turbo cache in `<git-common-dir>/turbo-cache` that every worktree shares. It pays off when you rebuild unchanged sources, for example after switching branches or when another worktree already built the commit. For the server, editing only `*.test.ts` files also hits, and while you edit `server/src` it costs 5–12% more CPU than npm. For the client, any change in `client/`, tests included, misses; a miss cost up to about 4% more CPU, and 6.6% in one scenario, measured on Linux only. A client cache entry takes about 1.5 MiB. Run `npm ci` after lockfile changes. See the [server pilot record](docs/perf/2026-12-14-issue-308-turbo-pilot.md) and the [client pilot record](docs/perf/2026-12-15-issue-315-turbo-client.md).
- Run `make test-gate` once before a PR. If another worktree holds the lock (gate script exit 75, which Make may report as Error 75), wait and retry through the gate.
- Use `make lint` for lint alone or `make check` for lint, mutation and event-write routing, feature-module and inline-400 guards. The feature-module guard needs an `origin/main` merge base. Use `make typecheck` for an incremental type check.
- Never use shared `git stash`/`git stash pop`, `git reset --hard`, or forced worktree removal. Work only in your worktree and preserve other agents' branches. After merge, use `make wt-rm SLUG=<slug>`. Add `DROP_DB=1` only to drop that worktree's own database.

<!-- pocket-init:start -->
## Loop engineering

Agents develop in a loop under the standing authorizations below. They override the confirmation defaults of `pocketto:hotfix`, `pocketto:hotfix-in-loop` and `issue-triage` only where stated. Every plan review, per-chunk review, verification and audit gate in those skills still applies. The user starts the day with the `morning-warmup` skill; never run it unless the user asks, because it writes to GitHub.

- **File what you find.** When work surfaces a bug, flaky test or existing tech debt outside the current scope, get a second opinion first: ask the advisor, and if the advisor is unavailable or disagrees, dispatch a reviewer subagent with the evidence. File only when at least one opinion besides the main agent agrees the code needs fixing. Then, without asking the user, search for a duplicate (`gh issue list --state all --search "<keywords>"`) and file with `gh issue create --body-file`, using only the labels in the [issue-triage label set](.agents/skills/issue-triage/references/labels.md) and citing evidence (`file:line`, command, output excerpt). Fix it on the current branch only when it blocks a current acceptance criterion. The repository is public: never put credentials, tokens, user data or production logs in an issue, and report a security vulnerability to the user instead of filing it.
- **`hotfix-in-loop` defaults.** Issue sync is `off`; do not ask. A batch run is authorized from the start; record it in the ledger. The advisor (or a reviewer subagent when no advisor exists) analyses and approves the extracted or normalized acceptance criteria before they freeze, and the ledger names the approver. Ask the user only when a criterion needs a product decision, or to change what a frozen criterion requires, defer one or cut scope. Wording-only amendments that make a criterion testable go to the advisor.
- **Commit the ledger.** Commit the `hotfix-in-loop` ledger (`docs/pocket/hotfix-loop/<date>-issue-<N>-<slug>.md`) on the feature branch as `docs(pocket): ... (refs #N)` commits, separate from chunk commits, and push it with the PR. This overrides the skill's "ledger is local state, do not commit" default: `docs/pocket/` is tracked here, and the worktree must be clean so `make wt-rm` after merge loses nothing. Never use a closing keyword in these commits.
- **Close out every `hotfix` and `hotfix-in-loop` in this order:**
  1. **Audit passes.** For `hotfix-in-loop`, the AC auditor returns `MET` for every criterion. For `hotfix`, a reviewer subagent checks the final diff (`git diff origin/main...HEAD`) against the reviewed plan and reports no critical issue.
  2. **Proactive bug hunt.** Invoke `pocketto:bug-hunting` in proactive mode and hand it to a `sonnet` subagent that hunts in this worktree, scoped to the branch diff and the code it calls. One hunt per PR.
  3. **Prove, then fix.** For each finding, reproduce it with a failing test or command output. Record unproven findings in the ledger or PR body as dismissed, with the reason. Fix each proven finding as a new chunk (`hotfix-in-loop`) or a new hotfix cycle with its own plan review. File a proven bug that predates the branch as an issue under the first rule instead. After any fix, re-verify every criterion on the final HEAD and repeat the audit, because earlier evidence is stale.
  4. **Ship.** Run `make test-gate`, then push and open the PR without asking. Merging stays with the user.
- **UI PRs show the work.** A PR touches UI when it changes any non-test file under `client/src/`. Its body embeds at least one screenshot of the changed area, before and after when it changes existing UI. Capture from the worktree stack (`make wt-dev`) with demo or seeded data, never with real user data, emails or tokens on screen. Upload with `scripts/pr-asset.sh <image>`, which commits to the orphan `pr-assets` branch and prints a SHA-pinned raw URL, then embed it as `![<area>](<url>)`. Never commit screenshots to a feature branch.

## Project Guide (generated by pocket-init)

- npm workspaces for `client/` (React, Vite, Tailwind) and `server/` (Express, TypeScript, Kysely). PostgreSQL and Redis run in Docker.
- Use Biome. React hooks rules apply only under `client/src/`. Tests allow explicit `any` and empty blocks. Root lint excludes the standalone `camel-lottie/` project. Commit messages follow Conventional Commits.
- Husky formats and checks fully staged files on commit. Pre-push requires the ref's local SHA to match checked-out HEAD and runs `make lint` followed by `make build`. Both workspace builds run TypeScript. Tests and architecture guards run in CI. Avoid concurrent pushes from multiple worktrees.
- Git tracks the Pocket and Superpowers docs. Legacy docs are archived remotely. Preserve needed ignored local docs in access-controlled backups.
<!-- pocket-init:end -->

## Pocket Enterprise

```
enterprise: true
branch_strategy: branch
create_pr: true
```
