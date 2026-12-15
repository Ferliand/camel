# Hotfix Loop — #318: test: evaluate property-based testing and decompose redundant DOM scenarios

- Issue: https://github.com/rfxlamia/camel/issues/318
- Branch: test/318-property-based (worktree `.worktree/318-pbt`, `make wt-new SLUG=318-pbt`)
- Baseline SHA: 2c0e1738 (post-#317 merge, so #317 gains are not counted twice)
- Node: v22.23.4 (matches `.nvmrc`)
- Education: implement-by-agent (no `## Pocket Education` heading in AGENTS.md/CLAUDE.md)
- Sync: off
- Pacing: batch through chunk C7 (authorized 2026-12-15)
- Per-chunk verify rule: focused tests (`make test-focused`) + `make check` per chunk; the full suite and `make test-gate` run at the closing gate (user feedback memory "hotfix loop: focused tests per chunk" overrides the skill default of a full suite per chunk).

## Acceptance Criteria (frozen 2026-12-15)

| AC | Statement | Status | Evidence |
|----|-----------|--------|----------|
| AC1 | An inventory of all 502 test files and the candidate selection are documented in `docs/perf/2026-12-15-issue-318-inventory.md` (kind, PBT potential, confidence, per-file cost for candidates, reason to select or reject). No migration quota. | PASS | inventory check script → `rows 502 git 502 timed 420`, untimed high/medium only 2 gated integration files; doc has kinds, counts, candidate table with profile ms, pilots, rejection reasons @ C1 commit |
| AC2 | Every adopted property has a domain generator, an explicit invariant, a replayable failure (seed/path printed and a documented replay command), and regression-detection evidence from a temporary mutation that fails (output and shrunk counterexample recorded; mutation not committed). Retained example/DOM tests are mapped to the behaviour they must cover. | FAILING | — |
| AC3 | A before/after report with at least 5 alternating paired trials (wall, CPU, memory, generated case count) on equivalent behaviour, plus the full-suite impact and any added cost. No claim rests on test-declaration or generated-input counts. | FAILING | — |
| AC4 | No weakened verification: required scenarios and known-regression coverage are kept. `make check` and `make test-gate` pass, and required CI passes. | FAILING | — |
| AC5 | Adopt / Defer / Reject per candidate, each with evidence and rollback guidance. Any stress or replay mode is documented in AGENTS.md and the test-runner skill. | FAILING | — |

## Chunks

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | Baseline metrics, inventory doc, seed/replay policy (fast-check dependency and helpers moved to C2 by review) | AC1 | AC2 | DONE | acaf36c8 |
| C2 | Node pilot: `server/src/core/position.ts` properties + mutation evidence (+ server fast-check dep and seed helper) | — | AC2, AC5 | DONE | see C2 commit (refs #318) |
| C3 | Date pilot: `ganttDates` / `timelineReschedule` properties + mutation evidence | — | AC2, AC5 | TODO | — |
| C4 | DOM→Node: extract `queueReducer` from `useQueuedSave`, Node model-based property, trim redundant renderHook permutations, keep wiring tests | — | AC2, AC5 | TODO | — |
| C5 | DOM→Node: `BoardTimelineView` geometry → `boardTimelineModel`, `CardAttachments` ordering → `cardAttachmentUtils`, map retained DOM tests | AC2 | AC5 | TODO | — |
| C6 | 5× paired bench (#317 tooling), full-suite impact, Adopt/Defer/Reject report + rollback | AC3, AC5 | — | TODO | — |
| C7 | AGENTS.md + test-runner skill docs (replay/stress), `make check` + `make test-gate` | AC4 | — | TODO | — |

Coverage matrix: AC1 ← C1; AC2 advanced by C1–C4, completed by C5; AC3 ← C6; AC4 ← C7; AC5 advanced by C2–C5, completed by C6 (docs part also touched in C7, re-verified at the closing gate).

## Log

- 2026-12-15 Setup. Inventory: 8 Haiku classifiers over 502 files (63 per batch); 89 rows under 0.7 confidence were re-read and reclassified by the main agent (titles, imports, and source of key helpers). Result: dom-ui 148, pure-unit 136, integration 95, server-route 57, server-service-mocked 42, infra-other 13, dom-business-rule 11; PBT high 73, medium 66, low 150, none 213.
- 2026-12-15 fast-check review: `fast-check@4.11.0` (published 2026-11-21, single dependency `pure-rand@^8`), maintained, runner-agnostic. `@fast-check/vitest@0.6.2` requires vitest ^4.1 but adds a dependency for little gain; plain `fc.assert` chosen.

- 2026-12-15 C1 review round 1 BLOCKED (sonnet reviewer): profile output kept only the top-20 file times, so "per-file cost for candidates" had no source; `.bench/` is gitignored; glob must be pinned. WARNING (YAGNI): move fast-check + helpers to C2.
- 2026-12-15 C1 plan reviewed (APPROVED round 2). Plan verbatim:
  - Profile tool: `buildInventory` (`scripts/bench/profile.mjs`) also returns `fileTimes` (every file `{file, wallMs, tests}`, sorted by code point); `slowestFiles` unchanged. TDD: extend the `buildInventory` test in `scripts/test-profile.test.mjs` first (failing assertion), then implement; `node --test scripts/test-profile.test.mjs`.
  - Baseline: rerun `make test-profile WORKSPACE=server` and `WORKSPACE=client` (Node 22) on 2c0e1738 + this tool change only (no test/product change; recorded in the doc). Copy a reduced summary to `docs/perf/2026-12-15-issue-318-baseline/profile-{server,client}.json` (env, phases, wallMs, counts, slowestFiles, fileTimes; drop per-test `tests` array and `imports`).
  - Inventory: `docs/perf/2026-12-15-issue-318-baseline/inventory.tsv` (header + 502 rows: file, kind, pbt, confidence, reviewed_by, wallMs joined from fileTimes, target, invariant, note). Scratch script asserts the file set equals `git ls-files '*.test.ts' '*.test.tsx'` at 2c0e1738 and every high/medium row in the default suites has a wallMs.
  - Doc `docs/perf/2026-12-15-issue-318-inventory.md`: method, category counts, high/medium candidate table with wallMs, selected pilots with reasons, rejection reasons by category, planned seed policy (implemented in C2), snapshot note.
  - Test: `node --test scripts/test-profile.test.mjs`; scratch inventory check output pasted here; `make check` green; doc relative links resolve.
  - Review warnings adopted: label wallMs as profile wall time (not benchmark); gated files untimed; `tests` counts include skipped; sort a copy and assert `slowestFiles` unchanged; grep committed JSON for absolute paths; note default suites exclude `.test.mjs`/guards.

- 2026-12-15 C1 implemented. TDD: `node --test scripts/test-profile.test.mjs` → `not ok 4 - buildInventory ...` / `# fail 1` before the change, `# pass 8` / `# fail 0` after.
- 2026-12-15 C1 baseline: `make test-profile WORKSPACE=server` → 182 files, 1,846 tests, 52.79 s (import 25.21 s, tests 11.98 s); `WORKSPACE=client` → 238 files, 2,393 tests, 123.06 s (import 33.49 s, environment 27.65 s, tests 42.38 s). Node v22.23.4, load 3.8–4.3. Finding: `fileTimes` sums equal the `tests` phase (11.86 s / 42.21 s), so per-file time excludes import and environment; documented.
- 2026-12-15 C1 verify: inventory check → `rows 502 git 502 timed 420 profile files 420`, `untimed high/medium: 2` (search.integration, workload.integration; both gated), `timed but not in inventory: []`; all 82 untimed rows are integration. Doc links resolve (3/3 ok). Committed JSON has 0 `/Users/` matches. `make check` → exit 0 (mutation routing, event-write routing, feature-module, inline-400 passed).

- 2026-12-15 C1 DONE acaf36c8 (amended once before push to force-add the `docs/perf` files, which `docs/**` ignores; precedent: #304/#317 perf records are tracked the same way).
- 2026-12-15 C2 plan reviewed (APPROVED round 1, 0 CRITICAL, 6 WARNING adopted). Plan verbatim:
  - Dependency: `fast-check@4.11.0` exact, `npm install -D -E -w server` (Node 22), server only; commit package.json + lockfile; `npm ls fast-check pure-rand`.
  - Seed helper (test-first): `server/src/lib/property-params.test-support.ts` exporting `propertyParams({ seed, numRuns }, env = process.env)` returning a plain fc.assert parameters object (no runtime fast-check import). `FC_SEED` integer or `random`, else throw; `FC_PATH` sets `path` + `endOnFailure`, requires `FC_SEED`; `FC_NUM_RUNS` positive integer. Unit test `server/src/lib/property-params.test.ts`.
  - Properties in `server/src/core/position.property.test.ts`; every example in `position.test.ts` stays (precise outputs and boundaries). (a) model-based insert sequence mirroring `cards-move.ts`: start `rebalance(n)`, apply inserts at generated indices with rebalance-and-retry on RangeError; invariant: strictly increasing and the new item sits at the clamped index. (b) direct: realistic magnitude, strictly between or RangeError; null sides return ±POSITION_GAP. (c) neighborsAt adjacency around the clamped index. Float issue above the ulp threshold investigated and recorded, not fixed here.
  - Mutations (temporary, reverted): M1 `Math.floor` midpoint, M2 drop the MIN_SPACING guard, M3 neighborsAt upper clamp `length - 1`; record which suite catches each, seed/path/counterexample, and one FC_SEED/FC_PATH replay.
  - Budget + verify: time numRuns 100 vs 1000; `make test-focused` for the three files; typecheck; `make check`.
  - Review warnings adopted: (1) (b) generates `before` + log-uniform `delta`; asserts no throw and strictly between for delta >= 2e-9 and RangeError for delta <= 5e-10, band unasserted; null sides via `|result - side| === 1024`; domain excludes before >= after. (2) (a) biases toward a hot index so the rebalance path runs (proved by statistics or a counter), oracle is an id-sequence array-splice model, catch only RangeError, retry must not throw, integer indices only. (3) Ulp exceeds 1e-9 from 2^23 ≈ 8.4e6, not 4e6; probe and record the exact boundary; |x| ≤ 1e6 is about 1000 appends without a rebalance. (4) Mutations run under the default fixed seed and numRuns, plus a few random seeds; record whether `position.test.ts` alone catches each. (5) Strict env parsing (`/^-?\d+$/` + safe integer), random seed `>>> 0`, `env` parameter. (6) DRY decision: the client gets a deliberate small duplicate helper in C3 (`client/src/shared/propertyParams.test-support.ts`), because the npm workspaces share no test-support package and a new shared package is out of scope. INFO adopted: fold (c) into (a) unless M3 escapes (a); time with in-test `performance.now()`.

- 2026-12-15 C2 implemented. `fast-check@4.11.0` (server devDependency, exact) → `npm ls`: `@camel/server -> fast-check@4.11.0 -> pure-rand@8.4.2` (pure-rand published 2026-07-10). Helper TDD: `make test-focused WORKSPACE=server FILE=src/lib/property-params.test.ts` failed before the module existed (`make: *** [test-focused] Error 1`), then `Tests 15 passed (15)`.
- 2026-12-15 C2 model bug fixed during implementation: the first draft kept items in insertion order, so `neighborsAt` and `rebalance` saw an unsorted list (`expected 0 to be greater than 0`); production passes siblings ordered by position, so the model now keeps items sorted. Generator realism fix: `fc.double({min,max})` samples bit patterns and put most `before` values near zero; replaced by a signed log-uniform position.
- 2026-12-15 C2 mutation evidence (default config: fixed seeds 318001–318003, numRuns 100; each mutation reverted with `git checkout server/src/core/position.ts`):
  - M1 `return Math.floor((before + after) / 2);` → `position.test.ts`: `Tests 2 failed | 11 passed (13)`; property file: `Tests 2 failed | 1 passed (3)`, insert-sequence `{ seed: 318001, path: "0:1:0:0:3:1:1:0" }`, split `{ seed: 318002, path: "0:0:0" }` `Counterexample: [1,1]`; FC_SEED 11, 2024, 777777 → `2 failed` each.
  - M2 guard removed (`if (false)`) → `position.test.ts`: `1 failed | 12 passed`; property file: `2 failed | 1 passed`, split `Counterexample: [1,4.999999303478818e-10]` (a too-close pair no longer throws); random seeds → `2 failed` each.
  - M3 `Math.min(index, positions.length - 1)` → `position.test.ts`: `2 failed | 11 passed`; property file: `1 failed | 2 passed`, `{ seed: 318001, path: "2:1:0:0:0:1:2:1:1:1:1:1:1" }` `Counterexample: [0,[0,1]]`; random seeds → `1 failed` each.
  - Conclusion: the existing examples also catch M1–M3, so for these mutations the properties add no detection; their added value is the sequence-level contract (order kept through rebalance-and-retry, as `cards-move.ts` does) over generated inputs.
  - Replay: `FC_SEED=318001 FC_PATH=2:1:0:0:0:1:2:1:1:1:1:1:1 make test-focused WORKSPACE=server FILE=src/core/position.property.test.ts TEST_NAME=requested.index` under M3 → `Error: Property failed after 1 tests`, `Counterexample: [0,[0,1]]`, `Tests 1 failed | 2 skipped (3)`.
- 2026-12-15 C2 budget: property file at numRuns 100 → 33/35/36 ms; at `FC_NUM_RUNS=1000` → 318/326/325 ms (in-test time from Vitest). Default 100, 1000 is opt-in stress. `position.test.ts` → 3 ms.
- 2026-12-15 **Finding F1 (product, outside #318 scope)**: probe with adjacent doubles: at 2^20–2^22 `positionBetween` throws RangeError as intended; from 2^23 = 8,388,608 (ulp 1.86e-9 > MIN_SPACING) it returns a neighbour (`mid=before`) without RangeError, so two cards can share a position. Reached after about 8,192 appends (or prepends) of 1024 without a rebalance. The gated property keeps |position| ≤ 1e6. A temporary widening to 1e8 with 1000 runs did NOT find it (random search rarely hits ulp-adjacent pairs, and the unasserted 5e-10–2e-9 band hides 2^23–2^24), so an explicit boundary example is the right test once fixed. Not fixed here (issue non-goal: unrelated product rewrites); proposed as a follow-up issue for the user to decide. Not a new loop chunk.
- 2026-12-15 C2 verify: `make test-focused` → property-params `15 passed`, position.property `3 passed`, position `13 passed`; ad-hoc `tsc` over the two new test files (temporary tsconfig, removed) → exit 0; `npx tsc --noEmit -p server/tsconfig.json` → ok; Biome on the 3 new files → no fixes; `make check` → exit 0.

## Amendments

- none
