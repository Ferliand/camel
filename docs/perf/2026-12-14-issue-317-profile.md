# Vitest profile and ranked selection · issue #317

## Summary

The client suite costs three to four times the server suite: a median of 250.78 s against 73.56 s wall time, with one worker each on Node 22. Per-file sums show where the time goes:

- **Client:** imports (96.6 s), creating jsdom for every file (80.7 s) and test bodies (60.8 s). Transform (3.8 s) and setup (1.1 s) are small.
- **Server:** imports (49.3 s) and test bodies (12.5 s). The environment costs almost nothing (17 ms). 93 of 264 server files skip every test by default, yet Vitest still imports them.

The ranked candidates are, in order: move 56 client files to the Node environment (C2), stop importing server suites that are skipped anyway (C3), try other Vitest pools (C4), and reduce the client's per-file setup and DOM cost (C5). Selective non-isolation, a Vitest upgrade and a native server loader go to follow-up issues.

This record is the anchor that C2–C5 compare against. The AC2 before/after report is measured separately in C7, with paired arms in one session.

## Environment

| | |
|---|---|
| Commit | `b1aa2975` (`98ae31c1` plus the C1a2 bench log change; no test or product code changed) |
| Lockfile SHA-256 | `94417c9cf85f2dcf0b2f8495ed90bc7a05c74f8f8ab3edeecc50b4db9a46b664` |
| Node | v22.23.4, matching `.nvmrc` 22 |
| Vitest / Vite / jsdom | 4.1.10 / 8.4.2 / 29.1.1 |
| Workers | `maxWorkers: 1` in both workspace configs, default pool (forks) |
| Host | Apple A18 Pro, 6 CPUs, 8 GiB RAM, macOS 27.0.1 (26A434) |

Before the run, `make bench-env` reported no refusals. The one-minute load was 2.89, swap use was 1,052.88 MiB of 2,048 MiB, and 41% of memory was free. After the run, swap use was 1,231.19 MiB and 36% of memory was free. Spotlight indexing stayed enabled. The run was wrapped in `caffeinate -ims` because an earlier reproduction run spanned a host sleep.

## Baseline timing

The command was `make bench SCENARIOS=test:server,test:client,test:full TRIALS=5`: warm mode, through the cross-worktree test gate, no peers. Each trial runs `npm run test --workspace=<ws>` with the workspace config unchanged.

| Scenario | OK | Wall | User CPU | Sys CPU | Max 1-proc RSS MiB | Tree RSS MiB (sampled) |
|---|---|---|---|---|---|---|
| test:server | 5/5 | 73.56 s (68.40–79.59) | 76.32 s (71.73–79.75) | 13.23 s (12.33–14.62) | 181 (175–182) | 394 (387–401) |
| test:client | 5/5 | 250.78 s (242.07–291.68) | 304.46 s (299.45–328.75) | 36.63 s (34.50–45.13) | 363 (352–378) | 585 (548–637) |

Values are medians with the range in brackets, over all successful trials. One trial was flagged noisy (load1 above 4.5 before it started): test:server #5, which started at load 6.27. It is kept, and the quiet-only server median is 73.65 s. Every trial is listed in [`bench-report.md`](2026-12-14-issue-317-baseline/bench-report.md).

`test:full` was dropped by the user's decision. It runs `npm run test` (`test:guards`, the server suite, the client suite and `test:feature-modules` in sequence), so the per-workspace trials cover what C2–C5 change. The bench was stopped with SIGINT 0.77 s into `test:full` #1. That is why [`bench-summary.json`](2026-12-14-issue-317-baseline/bench-summary.json) says `aborted: interrupted` and `baseline: false`, and why [`bench-report.md`](2026-12-14-issue-317-baseline/bench-report.md) opens with a "Not a baseline" banner. Both come only from that deliberate stop: all ten workspace trials had finished ok before it, so their medians are the C1b baseline quoted here.

An earlier attempt at `98ae31c1` had one failed `test:server` trial (exit 1). The bench discarded child output then, and eight later sequential runs all passed, so the cause is unknown. C1a2 (`b1aa2975`) now keeps the log of any failed step; none failed in this run.

## Where the time goes

One `make test-profile` run per workspace, on the same tree right after the bench. Vitest sums each phase over files, so the phases overlap and can exceed wall time with more than one worker. With one worker they are an upper bound per phase. **n = 1; do not add these to the bench medians.**

| Phase (per-file sum) | Server | Client |
|---|---|---|
| Duration (wall, as Vitest reports it) | 82.92 s | 258.61 s |
| Import | 49.25 s | 96.56 s |
| Environment | 0.02 s | 80.65 s |
| Tests | 12.48 s | 60.81 s |
| Transform | 2.63 s | 3.82 s |
| Setup | 0.00 s | 1.14 s |

The profile also records the top 25 import rows and the 20 slowest files for each workspace ([`profile-summary.json`](2026-12-14-issue-317-baseline/profile-summary.json)). Notes:

- **Client environment:** 223 of 237 client files use the default jsdom environment, at about 0.36 s per file (80.65 s / 223). The other 14 already opt into Node.
- **Client imports:** each file re-imports large barrels because Vitest isolates every file. For example, `src/features/board/index.ts` costs 1.87 s in total under one test, and `src/api.ts` 1.5–1.7 s under several.
- **Server imports:** 93 server files skip every test unless an opt-in variable is set; 82 of them are `*.integration.test.ts`. 9 of the top 17 top-level import rows are integration files, 4.66 s together, and `src/routes.ts` appears repeatedly at 0.5–0.7 s.
- **Server tests:** `src/modules/agent/tools/webSearch.test.ts` (3.29 s) and `src/__tests__/timeout.test.ts` (3.06 s) are the slowest files; together they hold about half of the 12.48 s test-body time.

## Inventory

| | Server | Client |
|---|---|---|
| Files | 264 | 237 |
| Tests (numTotalTests) | 2,279 | 2,387 |
| Passed / skipped / failed | 1,755 / 524 / 0 | 2,387 / 0 / 0 |
| Files that failed to import | 0 | 0 |
| Inventory rows | 2,279 | 2,387 |

The inventory lists each test as file, name and status, sorted by code point with no deduplication. It is committed as [`inventory-server.tsv`](2026-12-14-issue-317-baseline/inventory-server.tsv) and [`inventory-client.tsv`](2026-12-14-issue-317-baseline/inventory-client.tsv). Tabs and newlines inside names become spaces. These are the AC4 baseline; C7 diffs the final inventory against them.

```sh
cd docs/perf/2026-12-14-issue-317-baseline
shasum -a 256 inventory-server.tsv inventory-client.tsv
# 5c135166b4f3152e6184ff0894df5ad3af9c7ff3787104dcf57371c3e9ad8581  inventory-server.tsv
# 9ec2c4e021c9adbbaa25f4da0eea845cb2212a57d947eb362fcbc03098e2cfca  inventory-client.tsv
```

## Ranked candidates

Addressable time is the measured per-file sum the change can remove, not a wall-time promise. Risk is the chance of hiding a regression. Cost is the upkeep it adds.

| Rank | Area (issue table) | Addressable time | Risk | Cost | Decision |
|---|---|---|---|---|---|
| 1 | Client environment: Node for files that need no DOM | ~20 s environment (56 × ~0.36 s) | Low: same test identity and status on Node 22 and 26 in exploration; coverage gap limited to `readCookie` (see below) | One directive per file | **C2** |
| 2 | Server collection of suites that skip by default | Part of 49.25 s import; the 93 skipped files are measured in C3 | Low if the opt-in path still runs them | Config or script only | **C3** experiment |
| 3 | Vitest pool (forks, threads, vmThreads) | Startup and import across both workspaces | Medium: vmThreads changes globals and module identity | Config only | **C4** experiment |
| 4 | Client per-file DOM and setup cost (remaining 167 jsdom files, happy-dom for some) | Up to ~60 s environment | Medium: DOM behaviour differs | Per-file directives | **C5** experiment |
| 5 | Client import cost from barrels under per-file isolation | Large share of 96.56 s | High: turning isolation off can leak state between files; AC4 forbids a global disable | Ongoing | Follow-up issue (selective non-isolation) |
| 6 | Toolchain: Vitest upgrade, native server loader | Unknown | Medium | Migration | Follow-up issues |
| 7 | Slow server test bodies (`webSearch`, `timeout`) | ~6 s of test time | Needs per-test review | Test edits | Not in scope (#317 does not rewrite tests); noted for a follow-up |

## Client environment selection

The client has 237 test files. 14 already opt into Node. Of the other 223, 160 match an obvious DOM pattern (`@testing-library`, `renderHook`, `createRoot`, `document.`, `window.`, `userEvent`, `fireEvent`) and stay on jsdom. The remaining 63 were classified by four Haiku subagents, each giving a verdict and a confidence from 0.1 to 1.0. Every answer under 0.7, and every disagreement with the evidence, was re-read by hand.

Result: 56 files move to Node in C2 and 7 stay on jsdom.

**Lottie guard.** Several import chains reach `lottie-web` through `api.ts` → `features/agent/index.ts` → `AgentBoardVisual.tsx` → `LoadingCamel.tsx` → `lottie-react`. Line 1 of `node_modules/lottie-web/build/player/lottie.js` starts with `(typeof document !== "undefined") && (typeof navigator !== "undefined") && (function (global, factory) {`, so the whole factory, including the `document` access at line 4459 that two Haiku answers cited, never runs under Node. `apiRequest.ts` `readCookie` also returns early when `document` is undefined.

**Exploration evidence, not AC evidence.** With the Node directive applied temporarily to the 56 files and then reverted:
- Node 22.23.4 and 26.15.0: 447 of 447 tests passed under both jsdom and Node, and the per-test identity and status diff was empty on both versions.
- The 56-file subset (Node 22, two workers) took 12.92 s instead of 23.54 s, and its environment time fell from 22.19 s to 3 ms.
- Coverage over 502 source files differed in two files only: `restoreJsdomWebStorage.ts` (jsdom-only setup) and `apiRequest.ts` statements 15–17 and branches 3–4 (`readCookie`, which takes the early return under Node). C7 must confirm the full suite still covers the `readCookie` cookie-regex branch.

**Staying on jsdom (7):**

| File | Reason |
|---|---|
| `src/shared/apiFacade.test.ts` | Haiku said Node at 0.65. Re-read: a real-graph smoke test over about 410 modules with no Lottie mocks, so a Node run would stop exercising the DOM-side graph it exists to check. |
| `src/features/board/boardViewPrefs.test.ts` | Uses `localStorage` and spies on `Storage.prototype`; Node 22 has no Web Storage global. |
| `src/features/my-work/myWorkNewTaskDefaults.test.ts` | Uses `localStorage` and `Storage.prototype`. |
| `src/features/tracker/trackerProjectOrdering.test.ts` | Uses `sessionStorage` and `Storage.prototype`. |
| `src/pages/MyWorkPage.integration.test.tsx` | Renders through Testing Library and sets `window.innerWidth`. |
| `src/shared/restoreJsdomWebStorage.test.ts` | Reads `globalThis.jsdom.window` at module scope. |
| `src/shared/trackerViewPrefs.test.ts` | Uses `localStorage`; the source swallows storage errors on Node 26, which would hide a failure. |

**Moving to Node (56).** Source is the Haiku confidence, or "own re-read" where the file was re-read and classified by hand. When applying, a first-line `// @vitest-environment jsdom` is replaced; otherwise the Node directive is prepended.

| File (under `client/`) | Source | Rationale |
|---|---|---|
| `src/api.my-work.test.ts` | own re-read | Re-read (haiku 0.65): the only DOM-bearing import is the lottie-web chain via `api.ts`, and `lottie.js` line 1 skips the whole factory when `document` is undefined. Fetch is stubbed. |
| `src/api.tracker.test.ts` | own re-read | Re-read (haiku 0.65): same inert lottie chain through `await import("./api")`; fetch is stubbed; no DOM globals in the test. |
| `src/features/agent/agentBoardSync.test.ts` | haiku 0.95 | agentBoardSync.ts:1 and the test import only types; the logic is pure Set and array code with no globals. |
| `src/features/agent/agentStream.test.ts` | haiku 0.95 | agentStream.ts:1 imports only a type; all exported functions are pure filter, join and fallback logic. |
| `src/features/board/addCardImageStaging.test.ts` | own re-read | Re-read (haiku 0.6): the jsdom directive came from relocation refactor `a1faf421` with no stated reason. It needs `File`, which Node 22 provides, and `ApiError`, which reaches only the inert lottie chain. The directive is replaced, not added. |
| `src/features/board/boardCardFilters.test.ts` | haiku 0.95 | Runtime imports reach only workspaceDates.ts (Intl.DateTimeFormat, Date.UTC); Node ships full ICU for Asia/Jakarta. |
| `src/features/board/boardCollisionDetection.test.ts` | haiku 0.9 | @dnd-kit/core imports in plain Node; closestCorners and pointerWithin are rect math (core.esm.js:360,472); canUseDOM is guarded (utilities.esm.js:15). |
| `src/features/board/boardColumnMoves.test.ts` | haiku 0.97 | boardColumnMoves.ts:1 imports only types; pure array mapping with no globals. |
| `src/features/board/boardTimelineModel.test.ts` | haiku 0.9 | boardViewUtils.ts re-exports UserAvatar.tsx (React import only); ganttDates.ts is dependency-free; no DOM is read or rendered. |
| `src/features/board/cardPanel.test.ts` | haiku 0.97 | cardPanel.ts has no runtime imports; pure parsing, lookup and string-formatting functions; test imports only types. |
| `src/features/board/columnColorUtils.test.ts` | haiku 0.9 | culori bundled CJS has zero DOM tokens; columnColors.ts is plain data; output comes from culori math, not the environment. |
| `src/features/board/columnStyleResolver.test.ts` | haiku 0.9 | Runtime closure is columnColorUtils.ts (culori) and columnColors.ts (plain data); no DOM tokens anywhere in it. |
| `src/features/board/columnTimelineTone.test.ts` | haiku 0.9 | Runtime closure is trackerPalette.ts (class strings), columnStyleResolver.ts and culori; the React import at columnTimelineTone.ts:1 is type-only. |
| `src/features/board/commentPreview.test.ts` | haiku 0.95 | commentPreview.ts has no runtime imports; the `../comments` import is type-only; pure string and sort logic. |
| `src/features/board/contextPanelDraft.test.ts` | haiku 0.85 | contextPanelPrimitives.tsx imports React types only and types.ts, whose runtime export is formatting.ts; no module-scope DOM access. |
| `src/features/board/dashboardMetrics.test.ts` | haiku 0.9 | Runtime chain is dashboardMetrics.ts \u2192 shared/formatting.ts, which has no imports and no DOM refs; boardTypes import is type-only (test:2). |
| `src/features/board/dueDateCalendarGrid.test.ts` | haiku 0.85 | dueDateCalendarGrid.ts imports only date-fns; no window/document/storage refs in the module. |
| `src/features/board/templates.test.ts` | haiku 0.9 | templates.ts has no imports and no DOM references; test is pure data assertions. |
| `src/features/comments/mentionQuery.test.ts` | haiku 0.9 | mentionQuery.ts has no imports and no DOM references. |
| `src/features/focus/focusGuards.test.ts` | haiku 0.9 | focusGuards.ts imports only a type from ../../types (focusGuards.ts:1); no DOM refs. |
| `src/features/my-work/myWorkDataLoader.test.ts` | haiku 0.8 | vi.mock("../../api") at test:9 replaces src/api.ts, so the lottie chain never loads; no DOM refs in the loader. |
| `src/features/my-work/myWorkDueDate.test.ts` | haiku 0.85 | Chain is myWorkDueDate, myWorkOrdering, myWorkSummaryCounts (imports workspaceDates, no DOM); test support is type-only. |
| `src/features/my-work/myWorkGroupStyle.test.ts` | haiku 0.7 | Runtime imports are lucide-react and myWorkGroupIcons.tsx (SVG JSX only, type-only lucide import); no window/document at load. lucide internals not inspected. |
| `src/features/my-work/myWorkMutationReconciliation.test.ts` | own re-read | Override of haiku NEEDS_DOM 0.85: the cited `lottie.js:4459` `document` access sits inside the factory that line 1 skips under Node, so it never runs. The test has no DOM globals. |
| `src/features/my-work/myWorkNewTaskErrors.test.ts` | own re-read | Override of haiku NEEDS_DOM 0.85: the same `lottie.js` line-1 guard applies to the `ApiError` import chain. The test has no DOM globals. |
| `src/features/my-work/myWorkNewTaskVisibility.test.ts` | haiku 0.85 | Chain is myWorkNewTaskVisibility → myWorkSearch → fuse.js only; type-only imports otherwise. |
| `src/features/my-work/myWorkOrdering.test.ts` | haiku 0.9 | Chain is myWorkOrdering and myWorkUtils → myWorkSearch → fuse.js; no DOM refs. |
| `src/features/my-work/myWorkSearch.test.ts` | haiku 0.9 | "Image" hits are only test string literals; myWorkSearch.ts imports only fuse.js and a type. |
| `src/features/my-work/myWorkSessionPredicate.test.ts` | haiku 0.95 | myWorkSessionPredicate.ts has no imports and no DOM or storage refs. |
| `src/features/my-work/myWorkSummaryCopy.test.ts` | haiku 0.9 | myWorkSummaryCopy.ts imports only a type (myWorkSummaryCopy.ts:1); no DOM refs. |
| `src/features/my-work/myWorkSummaryCounts.test.ts` | haiku 0.9 | Pure date math; Intl timezone formatting in workspaceDates.ts is covered by Node's full ICU; no DOM globals in its 8-file closure. |
| `src/features/my-work/myWorkUtils.test.ts` | haiku 0.9 | myWorkSearch.ts:1 imports fuse.js (pure); URLSearchParams is a Node global; no DOM in the 9-file closure. |
| `src/features/my-work/nudgeCopy.test.ts` | haiku 0.9 | nudgeCopy.ts has no imports; localDateKey (nudgeCopy.ts:24) uses local getters and the test builds local Dates, so it is TZ-invariant. |
| `src/features/my-work/useMyWorkNewTaskBody.test.ts` | haiku 0.7 | Body only calls isDoneStatus, but the runtime chain reaches api.ts via TaskMetadataCatalogProvider.tsx:11 (420-file closure); AST scan clean; no node suite loads api. |
| `src/features/notifications/notificationTypeMeta.test.ts` | haiku 0.85 | InboxNotificationItem.tsx imports only lucide-react, react, UserAvatar, inboxFormatting; module scope has only Intl objects; no api import. |
| `src/features/settings/avatarEditor.test.ts` | haiku 0.95 | The `import type` from ../auth is erased; avatarEditor.ts is pure (Math.random, URLSearchParams). |
| `src/features/settings/settingsValidation.test.ts` | haiku 0.95 | settingsValidation.ts imports only `import type` from ../../types; every function is pure string and object logic. |
| `src/features/tracker/timelineReschedule.test.ts` | haiku 0.7 | Body is pure, but timelineReschedule.ts:2 to trackerItemPatch.ts:2 imports ApiError from ../../api, reaching the 420-file closure; AST scan clean. |
| `src/features/tracker/trackerDetailPatch.test.ts` | haiku 0.9 | trackerDetailPatch.ts imports only shared/trackerUtils.ts (pure resolveToggle) and types; no DOM in its 5-file closure. |
| `src/features/tracker/trackerItemPatch.test.ts` | haiku 0.7 | vi.mock (test:8) only stubs workItemMutations; trackerItemPatch.ts:2 still imports ApiError from ../../api, reaching the 420-file closure; AST scan clean. |
| `src/features/tracker/trackerTimelineModel.test.ts` | haiku 0.9 | Imports only ganttDates, trackerRollup and trackerTimelineModel, all pure date and array logic; the "window" matches are test titles. |
| `src/layout/sidebar/navItems.test.ts` | haiku 0.95 | navItems.ts imports lucide-react (plain Node import succeeds) and `import type` from ./shared; no DOM. |
| `src/layout/sidebar/shared.test.ts` | haiku 0.9 | shared.tsx document and HTMLElement uses sit inside function bodies (lines 24-34); atomClasses.ts has no imports, only string constants. |
| `src/layout/sidebar/sidebarProjectRows.test.ts` | haiku 0.7 | Test calls pure visibleProjectRows, but sidebarProjectRows.ts:2-3 imports ../../api and ../../features/board (420-file closure); AST scan clean. |
| `src/pages/ActivityPage.test.tsx` | haiku 0.7 | Test calls pure describeEvent, but ActivityPage.tsx:3 and the vi.mock importOriginal (test:4-5) load the real board barrel into the api closure; AST scan clean. |
| `src/shared/TrackerGlyphs.test.ts` | haiku 0.9 | Pure functions; runtime graph is TrackerGlyphs.tsx and UserAvatar.tsx (React hooks only, no DOM globals). No rendering. |
| `src/shared/agentQueue.test.ts` | haiku 0.97 | Pure reducer functions in agentQueue.ts; no imports beyond vitest. |
| `src/shared/apiMock.test.ts` | haiku 0.85 | apiMock.test-support.ts imports api as type only; apiRequest.ts:59 guards document with typeof; only vi.fn and Proxy used. |
| `src/shared/atomClasses.test.ts` | haiku 0.97 | Only string constants in atomClasses.ts and inputClass.ts; no globals or DOM. |
| `src/shared/cardVersionRegistry.test.ts` | haiku 0.97 | Pure Map logic in cardVersionRegistry.ts; no imports beyond vitest. |
| `src/shared/taskFieldDefinitions.test.tsx` | haiku 0.85 | Runtime imports are lucide-react and React only (TrackerGlyphs, UserAvatar); no DOM globals; test never renders. |
| `src/shared/taskMetadataDraft.test.ts` | haiku 0.9 | taskMetadataDraft.ts:1 imports only date-fns; fake timers used (test:85, :98); no DOM globals. |
| `src/shared/trackerItemMutationQueue.test.ts` | haiku 0.97 | Pure Promise-chain logic in trackerItemMutationQueue.ts; no globals. |
| `src/shared/workItemMutations.test.ts` | haiku 0.85 | vi.mock("../api") factory at line 12 prevents the real api from loading; workItemMutations.ts has no DOM globals. |
| `src/shared/workspaceReset.test.ts` | haiku 0.97 | Pure function in workspaceReset.ts:4; no imports beyond vitest. |
| `src/types.test.ts` | haiku 0.9 | All src imports are `import type` (lines 2, 40, 81, 106); runtime graph is the file alone. |

## Limits

- The OS page cache was not purged and no cold-mode trials were run. Test runs read the same files every time, so warm numbers match how developers run the suite.
- Peer-worktree responsiveness was not measured here. The bench rejects `--peers` for gated scenarios; C7a adds that harness and C7 measures it.
- Phase times are n = 1 and come from Vitest's per-file sums.
- `test:server` failed once at `98ae31c1` without a kept log (see Baseline timing).
- The host was not idle (Spotlight indexing on, normal desktop use). Noisy trials are flagged rather than dropped.

## Replay

```sh
PATH="$HOME/.nvm/versions/node/v22.23.4/bin:$PATH"   # match .nvmrc
make bench-env
caffeinate -ims make bench SCENARIOS=test:server,test:client TRIALS=5
make test-profile WORKSPACE=server
make test-profile WORKSPACE=client
```

`make bench` writes `.bench/<stamp>-warm/` (`trials.jsonl`, `summary.json`, `report.md`, `logs/` for failed steps). `make test-profile` writes `.bench/profile-<workspace>-<stamp>.json`. The committed `profile-summary.json` replaces the temp JSON report path in `argv` with `<tmpdir>`. `.bench/` is gitignored; the committed copies live in [`2026-12-14-issue-317-baseline/`](2026-12-14-issue-317-baseline/).

## Rollback

Each adopted change is its own commit. Revert one commit per command, in the order below, and run `npm ci` after any revert that touches `package-lock.json`. A single multi-argument `git revert` sorts commits by date, which would revert the line-budget waiver before C5 and trip FM-RULE-3 in between. The C1a/C1a2 profiling harness (`make test-profile`, the `test:server`/`test:client` bench scenarios and kept step logs) does not change how tests run and stays.

| Order | Commit | Change | What the revert restores |
|---|---|---|---|
| 1 | `03ce1d37` | C5d: per-feature `features/<f>/api.ts` transport entries, guard check, ADR amendment | `client/src/api.ts` imports feature barrels again; client suite about 25 s slower |
| 2 | `5add3d4b` | C5c: drop the widened optimizer include | Re-adds `recharts`, `@assistant-ui/react`, `remark-gfm` to the include (only as a step toward reverting 3) |
| 3 | `3433188f` | C5c: widened include, react-markdown guard, GitHub settings load-failure test | Removes the guard test and the explicit test |
| 4 | `e3da5847` | C5b: Vitest deps optimizer for unmocked UI packages | Optimizer off; needs 2 and 3 reverted first (otherwise modify/delete conflicts in `client/vitest.optimizer-include.mjs` and `scripts/client-deps-optimizer.test.mjs`) |
| 5 | `adf1dde6` | C5: happy-dom default environment, `happy-dom` devDependency, storage setup | jsdom default again; run `npm ci` |
| 6 | `0fcbea3e` | Line-budget waiver for the C5 directive edit | Revert only after 5 |
| 7 | `53f73396` | C2: 56 audited pure client suites on the node environment | Those suites run in the default DOM environment again (happy-dom if C5 is still in place) |
| 8 | `39f81179` | C3: server default run excludes fully gated integration files | Gated files are collected (and skipped) in every default server run again |

Single changes revert cleanly on their own (checked with `git merge-tree`), except C5b, which needs rows 2 and 3 first, and the waiver, which follows C5.
