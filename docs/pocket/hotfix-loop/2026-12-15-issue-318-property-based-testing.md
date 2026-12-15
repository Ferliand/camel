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
| C1 | Baseline metrics, inventory doc, seed/replay policy (fast-check dependency and helpers moved to C2 by review) | AC1 | AC2 | DONE | see `git log` (refs #318, C1) |
| C2 | Node pilot: `server/src/core/position.ts` properties + mutation evidence | — | AC2, AC5 | TODO | — |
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

## Amendments

- none
