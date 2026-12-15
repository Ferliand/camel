# Test inventory and property-based testing candidates · issue #318

## Summary

All 502 Vitest test files (`*.test.ts`, `*.test.tsx`) at baseline `2c0e1738` were classified by kind and by how promising they are for property-based testing (PBT). 139 files are high or medium candidates, but 103 of them are already fast Node `pure-unit` suites: a property there can add coverage, not speed. Only 11 files render React to check rules that a pure function owns (`dom-business-rule`), and they are where a DOM-to-Node move could save setup cost.

Five pilots were selected (see [Selected pilots](#selected-pilots)). Everything else is deferred or rejected by category, with reasons below. There is no migration quota. Adopt, Defer or Reject per pilot is decided in the C6 report from measured cost and mutation evidence, not here.

## Method

1. **Inventory.** `git ls-tree -r --name-only 2c0e1738`, filtered to `*.test.ts` and `*.test.tsx`: 502 files. The 23 `scripts/*.test.mjs` files, `test:guards` and `test:feature-modules` are outside the Vitest suites and outside this inventory.
2. **Classification.** Eight Haiku subagents classified 63 files each from imports, test titles and sampled bodies. Each row has a kind, a PBT rating, a target, a candidate invariant and a confidence from 0 to 1.
3. **Review.** The 89 rows below 0.7 confidence were re-read and reclassified by the main agent from titles, imports and the source of the helpers involved. The `reviewed_by` column says which rows (`main`) were changed this way.
4. **Cost.** `make test-profile` ran once per workspace with Node v22.23.4, on `2c0e1738` plus only the C1 tool change (`buildInventory` now also returns `fileTimes` for every file). No test or product code was changed. One-minute load was 3.8 to 4.3 during the runs, so treat the numbers as composition, not benchmark time.

Data: [`inventory.tsv`](2026-12-15-issue-318-baseline/inventory.tsv) (one row per file), [`profile-server.json`](2026-12-15-issue-318-baseline/profile-server.json) and [`profile-client.json`](2026-12-15-issue-318-baseline/profile-client.json) (phases, slowest files and per-file times; per-test rows and the import breakdown are dropped to keep them small).

### Kinds

| Kind | Meaning |
|---|---|
| pure-unit | Node test of a pure function or deterministic logic. |
| dom-business-rule | Renders React (`render`/`renderHook`) but mostly asserts the outcome of a pure rule, ordering or state transition. |
| dom-ui | Rendering, wiring, interaction, accessibility, loading and error states. Must stay a DOM test. |
| server-route | HTTP route or middleware behaviour, including request validation wiring. |
| server-service-mocked | Server logic against a mocked database, Redis or LLM. |
| integration | Needs a real database, Redis or LLM (`RUN_INTEGRATION`, `RUN_LLM_IT`), or the full app. |
| infra-other | Scripts, config, architecture snapshots and stubs. |

## Profile baseline

| | Server | Client |
|---|---|---|
| Files in the default suite | 182 | 238 |
| Tests (numTotalTests) | 1,846 | 2,393 |
| Vitest duration | 52.79 s | 123.06 s |
| Import (per-file sum) | 25.21 s | 33.49 s |
| Environment (per-file sum) | 0.01 s | 27.65 s |
| Tests (per-file sum) | 11.98 s | 42.38 s |

The 82 files not in the default suites are env-gated integration files that #317 stopped importing by default; they have no time in the TSV.

**What `profile_wall_ms` measures.** It is Vitest's per-file `endTime - startTime`. Its sum matches the `tests` phase (11.86 s server, 42.21 s client), so it excludes import and environment setup. For a client DOM file, the setup it would save by moving to Node is mostly environment and import cost: the client spends 27.65 s on environments over 238 files, about 116 ms per file on average, and jsdom files cost more than happy-dom ones. Per-file savings are therefore measured with paired runs in C6, not read from this column. The `tests` count in `fileTimes` includes skipped tests.

## Classification

| Kind | Files | high | medium | low | none |
|---|---|---|---|---|---|
| dom-business-rule | 11 | 2 | 6 | 3 | 0 |
| dom-ui | 148 | 0 | 1 | 54 | 93 |
| infra-other | 13 | 0 | 0 | 1 | 12 |
| integration | 95 | 0 | 2 | 15 | 78 |
| pure-unit | 136 | 64 | 39 | 20 | 13 |
| server-route | 57 | 3 | 7 | 34 | 13 |
| server-service-mocked | 42 | 4 | 11 | 23 | 4 |
| **Total** | 502 | 73 | 66 | 150 | 213 |

## Selected pilots

| Pilot | Chunk | Current test | Why |
|---|---|---|---|
| `server/src/core/position.ts` | C2 | `server/src/core/position.test.ts` (pure-unit, 7 ms) | Fractional ordering is a product contract (AGENTS.md). The invariant "an insert lands strictly between its neighbours, or a rebalance is required" depends on floating-point spacing that hand-picked examples rarely reach. Correctness pilot, not a speed one. |
| `client/src/shared/gantt/ganttDates.ts`, `client/src/features/tracker/timelineReschedule.ts` | C3 | `ganttDates.test.ts` (2 ms), `timelineReschedule.test.ts` (4 ms) | Date arithmetic behind timeline drags: a whole-bar move keeps its duration, an edge never crosses the other, a zero move is a no-op. Correctness pilot. |
| `client/src/features/board/useQueuedSave.ts` | C4 | `useQueuedSave.test.tsx` (dom-business-rule, 22 ms) | `queueReducer` is a pure state machine that is tested only through `renderHook`. A model-based Node property can cover arbitrary update, send and settle sequences. The DOM file keeps hook wiring, StrictMode and unmount tests. |
| `client/src/features/board/boardTimelineModel.ts` | C5 | `BoardTimelineView.test.tsx` (dom-business-rule, jsdom, 278 ms) | The view test checks bar geometry (start to due, due-only is one day, whole-day drags) that `boardTimelineModel` computes. The geometry permutations can move to Node; the DOM file keeps rendering, colours and opening cards. |
| `client/src/features/board/cardAttachmentUtils.ts` | C5 | `CardAttachments.test.tsx` (dom-ui, 80 ms) | One DOM test checks that the gallery is ordered by creation time with ties broken by id. That is a total-order property of a three-line sort. |

None of the pilots is env-gated.

## Deferred and rejected, by category

- **dom-ui (148): reject.** These tests check rendering, interaction, focus, accessibility and loading or error states. The issue keeps those as DOM tests, and randomised rendering loops are a non-goal.
- **integration (95): reject for now.** They need a real database, Redis or LLM. Properties would multiply the slowest tests; both high or medium rows here (search and workload) are better served by a pure model first.
- **server-route (57): defer.** Route tests check wiring: validation order, status codes and 400 bodies. Where a validator has a real invariant (`validators/*.test.ts`, the zod schemas), the property belongs on the validator, not the route.
- **server-service-mocked (42): defer.** Cursor pagination (`my-work.pagination.test.ts`) and row merging have real invariants ("pages join to the full ordered set without gaps or duplicates"), but they need a fake-database model. Revisit if the pilots show value.
- **pure-unit high or medium outside the pilots (100): defer.** These are already fast Node tests, so a property adds coverage but no speed. They stay as listed candidates for follow-up work if C6 shows that the pilots catch regressions that the examples miss at an acceptable cost.
- **dom-business-rule outside the pilots (9): defer.** `HistoryPage` bucketing, `useDelayedLoading` timers, `useNotifications` counts, `useSidebarMode` routing and the rest (see the candidate table) need an extraction or a timer model first, or a finite table test is enough.

## Seed and replay policy

Planned here, implemented in C2 with the first property:

- **Default:** a fixed seed per property, so `make test-gate` and CI are reproducible and a property cannot fail by chance on an unrelated change.
- **Exploration:** `FC_SEED=random` (or an integer) and `FC_NUM_RUNS` raise variety and volume for a local or opt-in stress run.
- **Replay:** fast-check prints the seed and counterexample path on failure. `FC_SEED=<seed> FC_PATH=<path>` replays only the shrunk counterexample.
- **Trade-off:** a fixed seed never explores new inputs on its own. The stress mode is the way to explore, and any counterexample it finds becomes a fixed example in the test.
- Client tests run on happy-dom or Node, and both expose `process.env`, so the same environment variables work in both workspaces.

## Candidates (high and medium)

`gated` means the file is env-gated and has no time in the default-suite profile.

| File | Kind | PBT | Profile wall ms | Candidate invariant |
|---|---|---|---|---|
| `server/src/validators/workspace-id.strict.test.ts` | server-route | high | 143 | only digit-only positive strings pass workspaceId validation on path and query |
| `server/src/realtime/card-editing.test.ts` | server-service-mocked | high | 108 | leases stay workspace-isolated and are never observed after expiry under any sequence of renew, stop and outage |
| `server/src/modules/tracker/tracker-items.reorder.test.ts` | server-route | high | 42 | moved item lands strictly between its neighbours and rebalancing preserves order |
| `server/src/modules/my-work/my-work.pagination.test.ts` | server-service-mocked | high | 37 | concatenated pages equal full ordered set without dupes/gaps |
| `server/src/modules/focus/focus-session.lifecycle.test.ts` | server-route | high | 34 | accumulatedSeconds never decreases and runningSince is set iff state is running; illegal actions throw |
| `client/src/features/board/useQueuedSave.test.tsx` | dom-business-rule | high | 22 | at most one save in flight; latest desired value is never lost; equal desire is not resent |
| `client/src/features/my-work/myWorkDueDate.test.ts` | pure-unit | high | 14 | dueTone is overdue iff the due date precedes today in the workspace timezone and the item is unfinished |
| `client/src/features/my-work/myWorkOrdering.test.ts` | pure-unit | high | 13 | orderMyWorkItems is a deterministic permutation and never marks terminal items overdue |
| `client/src/features/my-work/myWorkSummaryCounts.test.ts` | pure-unit | high | 12 | dueToday is at most dueThisWeek; finished or invalid-date items are never counted |
| `client/src/features/board/useAddCardDetails.test.ts` | dom-business-rule | high | 9 | Appended checklist items are trimmed, never blank, and the list never exceeds CREATE_CHECKLIST_MAX_ITEMS |
| `server/src/validators/schemas.test.ts` | pure-unit | high | 9 | legacyIntegerParam accepts a value exactly when Number.isInteger(Number(value)) |
| `client/src/features/settings/avatarEditor.test.ts` | pure-unit | high | 8 | stepping a part by +1 then -1 restores the config; count steps cycle back to start |
| `client/src/features/tracker/trackerTimelineModel.test.ts` | pure-unit | high | 7 | placeBar equals the span-window intersection; weekSpans tile the window |
| `client/src/shared/trackerRollup.test.ts` | pure-unit | high | 7 | Rollup percent is within 0-100 and excludes canceled tasks |
| `server/src/core/position.test.ts` | pure-unit | high | 7 | positionBetween returns a value strictly between neighbours while spacing is at least MIN_SPACING; repeated insertion never crosses neighbours. |
| `server/src/modules/auth/avatar/avatar-config.test.ts` | pure-unit | high | 7 | avatarConfigSchema accepts exactly in-range integer part indices and bg, rejecting fractional, out-of-range or extra keys. |
| `server/src/modules/settings/settings.test.ts` | pure-unit | high | 7 | accepts iff trimmed length in 1..15; output is trimmed input |
| `server/src/routes/workspaceAccess.test.ts` | server-service-mocked | high | 7 | manage is allowed only for owner and admin; owner is never removable and self-removal is always refused |
| `client/src/features/board/boardTimelineModel.test.ts` | pure-unit | high | 6 | Reschedule preserves duration; cardPercent stays in [0,100] and is 100 when done. |
| `server/src/modules/github/issue-payload.test.ts` | pure-unit | high | 6 | for any title and body length the card text is within limits and always ends with the issue link |
| `client/src/shared/taskMetadataDraft.test.ts` | pure-unit | high | 5 | Reducer keeps project and phase consistent and never duplicates multi-value relations |
| `client/src/shared/trackerUtils.test.ts` | pure-unit | high | 5 | Every item lands in exactly one group and each group is sorted by phase then position |
| `server/src/core/metrics.test.ts` | pure-unit | high | 5 | Throughput counts only done cards in window; averages stay within sample min/max; history returns requested bucket count. |
| `server/src/lib/integer-ids.test.ts` | pure-unit | high | 5 | Output equals input filtered to integers, in input order, duplicates kept, input not mutated. |
| `server/src/modules/agent/templates.test.ts` | pure-unit | high | 5 | Rendering with every placeholder key supplied leaves no unresolved placeholders; built-ins override accumulator keys. |
| `server/src/modules/checklist/checklist-schemas.test.ts` | pure-unit | high | 5 | accepted titles are trimmed and 1..500 chars; version is a positive integer |
| `server/src/modules/my-work/my-work-query.search.test.ts` | server-service-mocked | high | 5 | escaped pattern matches the input literally and only it (ILIKE semantics) |
| `server/src/modules/tracker/tracker-milestone-schemas.test.ts` | pure-unit | high | 5 | a milestone is accepted iff its trimmed name is valid and start is not after end |
| `client/src/features/my-work/myWorkNewTaskDefaults.test.ts` | pure-unit | high | 4 | Picks the minimum-position non-done column regardless of input order, breaking ties by lower id |
| `client/src/features/tracker/timelineReschedule.test.ts` | pure-unit | high | 4 | a whole-bar move preserves span length and a zero delta returns null |
| `client/src/features/tracker/trackerProjectOrdering.test.ts` | pure-unit | high | 4 | optimisticReorderPosition lies strictly between its neighbours; sortByPosition is total with missing last |
| `server/src/__tests__/file-validator.test.ts` | pure-unit | high | 4 | Arbitrary buffers never throw and images over 4096px are always rejected |
| `server/src/modules/board/board.test.ts` | pure-unit | high | 4 | Each card appears once in its own column, in input order. |
| `server/src/validators/http.test.ts` | pure-unit | high | 4 | parseWith succeeds exactly when the schema parses; fieldErrors keys come from the first path segment |
| `client/src/features/board/boardCardFilters.test.ts` | pure-unit | high | 3 | A card matches iff it satisfies every active filter; the due-this-week window spans today through Sunday. |
| `client/src/features/board/cardPanel.test.ts` | pure-unit | high | 3 | parseCardId(String(n)) returns n for positive safe integers; non-digit strings return null |
| `client/src/features/board/contextPanelDraft.test.ts` | pure-unit | high | 3 | draftPatch is empty exactly when isDraftDirty is false and holds only changed fields |
| `client/src/features/board/dueDateCalendarGrid.test.ts` | pure-unit | high | 3 | Every month yields 42 contiguous Sunday-start cells, inMonth true exactly for the viewed month |
| `client/src/features/my-work/myWorkNewTaskVisibility.test.ts` | pure-unit | high | 3 | Unfiltered views never hide a created task; All-scope matching mirrors the server key predicate |
| `client/src/features/my-work/myWorkUtils.test.ts` | pure-unit | high | 3 | parseMyWorkViewState(serializeMyWorkViewState(s)) equals s for valid views; pages concatenate to the source |
| `client/src/features/settings/settingsValidation.test.ts` | pure-unit | high | 3 | surrounding whitespace never changes the verdict; accepted length respects the limit |
| `client/src/shared/trackerItemMutationQueue.test.ts` | pure-unit | high | 3 | Tasks for one itemId run strictly in enqueue order and a rejection never stalls the queue |
| `server/src/__tests__/input-length.test.ts` | pure-unit | high | 3 | A value is valid iff its trimmed length is between min and max |
| `server/src/core/column-status-map.test.ts` | pure-unit | high | 3 | Slot assignment ignores input order (stable id tie-breaker), titles and categories; is_done columns never take non-done slots. |
| `server/src/core/focus-session.test.ts` | pure-unit | high | 3 | Elapsed time is non-decreasing and equals accrued plus in-flight running time; illegal transitions throw. |
| `server/src/modules/agent/artifact.test.ts` | pure-unit | high | 3 | deriveFilename yields an ASCII slug of at most 80 chars plus .md; parseQaVerdict returns pass only for an exact labelled PASS status. |
| `server/src/modules/agent/ticket-intake/retry.test.ts` | pure-unit | high | 3 | Attempts never exceed max, backoff delays follow schedule, and non-retryable statuses never sleep. |
| `server/src/modules/board/card-update-parse.test.ts` | pure-unit | high | 3 | a PATCH passes date order iff effective start_date <= due_date or either side is null |
| `server/src/modules/comments/comments-schemas.test.ts` | pure-unit | high | 3 | body is trimmed and 1..5000 chars; attachmentIds are 0..3 distinct positive integers |
| `client/src/features/agent/agentColumnState.test.ts` | pure-unit | high | 2 | Events for other boards, other slugs or __notfirst__ never change a column's derived state. |
| `client/src/features/board/commentPreview.test.ts` | pure-unit | high | 2 | Preview is at most 280 code points and never splits a surrogate pair; merge yields no duplicate ids |
| `client/src/features/focus/focusGuards.test.ts` | pure-unit | high | 2 | Deletion matches only when kind and id both match; membership removal needs user and workspace match |
| `client/src/layout/sidebar/sidebarProjectRows.test.ts` | pure-unit | high | 2 | result has at most limit rows plus the active project, with no duplicate ids |
| `client/src/shared/agentQueue.test.ts` | pure-unit | high | 2 | Each submitted message fires exactly once in FIFO order and the queue drains on settle |
| `client/src/shared/gantt/ganttDates.test.ts` | pure-unit | high | 2 | Moving a span preserves its length and an edge never crosses the other |
| `client/src/shared/trackerSearch.test.ts` | pure-unit | high | 2 | Empty search returns everything and every returned item matches the query |
| `server/src/core/column-status-reverse.test.ts` | pure-unit | high | 2 | Resolved column is a board column whose slot matches the target status, or the move is rejected. |
| `server/src/core/my-work-done-target.test.ts` | pure-unit | high | 2 | Resolved done column and status belong to the requested board or workspace, independent of input order. |
| `server/src/core/remap-card-statuses.test.ts` | pure-unit | high | 2 | Every live card maps to the new status id of its slot; soft-deleted cards are excluded and unchanged slots omitted. |
| `server/src/core/wip.test.ts` | pure-unit | high | 2 | A move is rejected iff destination count reaches limit, except same-column reorder or unlimited columns. |
| `server/src/lib/in-memory-rate-limiter.test.ts` | pure-unit | high | 2 | For any call sequence on one key the lock starts after maxAttempts; keys are independent; peek never records. |
| `server/src/lib/workspace-mutation-lock.test.ts` | pure-unit | high | 2 | Lock queries are issued in deterministic sorted order for any reference set, regardless of input order. |
| `server/src/modules/agent/service-deps-activity.format.test.ts` | pure-unit | high | 2 | toActivityItem title is always a string, preferring the live card title over payload title. |
| `server/src/modules/board/cards.assignees.test.ts` | pure-unit | high | 2 | applying the diff to prev yields the deduplicated next set; added and removed are disjoint |
| `server/src/validators/column.test.ts` | pure-unit | high | 2 | a batch with more than one done column is rejected; OKLCH colours are accepted only inside the sanity range |
| `client/src/features/agent/agentStream.test.ts` | pure-unit | high | 1 | Derived text equals in-order concatenation of only matching board and slug token events. |
| `client/src/features/board/boardColumnMoves.test.ts` | pure-unit | high | 1 | Moving a card conserves the card count with no duplicates; same source and target is identity. |
| `client/src/features/comments/mentionQuery.test.ts` | pure-unit | high | 1 | After insertMention the caret token is resolved, so activeMention returns null |
| `client/src/features/focus/focusDuration.test.ts` | pure-unit | high | 1 | formatDuration is MM:SS under one hour and H:MM:SS otherwise; running display is never below accumulated seconds |
| `server/src/core/diff-ids.test.ts` | pure-unit | high | 1 | added equals next minus prev, removed equals prev minus next, and duplicates in next are ignored. |
| `server/src/core/tracker-key.test.ts` | pure-unit | high | 1 | parseKeyFromUrl(formatKey(prefix, n)) round-trips for valid prefixes and positive integers. |
| `server/src/modules/board/attachment-response.test.ts` | pure-unit | high | 1 | Output is sorted by (created_at, id) for any input order and exposes only whitelisted metadata. |
| `server/src/modules/github/webhook-signature.test.ts` | pure-unit | high | 1 | a signature made with the secret over the exact body verifies; any other secret, body or malformed header returns false without throwing |
| `server/src/modules/agent/tools/webSearch.test.ts` | server-service-mocked | medium | 3288 | Search results are capped at 10 and each snippet is size-capped for any result list. |
| `client/src/features/notifications/useNotifications.test.ts` | dom-business-rule | medium | 703 | unreadCount stays >=0 and equals unread rows under any event sequence |
| `client/src/features/board/BoardTimelineView.test.tsx` | dom-business-rule | medium | 278 | bar span equals start..due inclusive; due-only = 1 day |
| `client/src/features/board/boardCollisionDetection.test.ts` | pure-unit | medium | 271 | A pointer inside a column targets that column; a still pointer in the gap never flips columns. |
| `client/src/features/board/CardAttachments.test.tsx` | dom-ui | medium | 80 | gallery order is a total order by createdAt then id, permutation-invariant |
| `server/src/modules/settings/settings.validation.test.ts` | server-route | medium | 78 | for any invalid patch the reported message follows the fixed check precedence |
| `client/src/features/agent/HistoryPage.test.tsx` | dom-business-rule | medium | 70 | every board lands in exactly one recency bucket, newest-first within buckets |
| `server/src/__tests__/config.test.ts` | pure-unit | medium | 51 | Kill switch resolves to only true or false, defaulting to false |
| `server/src/modules/tracker/tracker-items.write.test.ts` | server-route | medium | 49 | any date range ending before it starts is rejected with 400 and nothing is written |
| `server/src/modules/my-work/my-work.status-ordering.test.ts` | server-service-mocked | medium | 44 | Active scope excludes terminal rows; All keeps unknown categories as Other; key order stays numeric |
| `server/src/modules/my-work/my-work.authorization.test.ts` | server-service-mocked | medium | 37 | dedupe by workspace+key; order/membership preserved |
| `server/src/modules/my-work/my-work.validation.test.ts` | server-route | medium | 37 | workspaceId is accepted iff it is a digit-only positive integer string |
| `client/src/features/my-work/MyWorkRowTags.test.tsx` | dom-business-rule | medium | 36 | RowTags shows at most two labels plus a +N count for the rest; checklist percent stays 0 to 100 |
| `client/src/features/my-work/MyWorkList.test.tsx` | dom-business-rule | medium | 28 | Workspace name is shown iff the listed items span more than one workspace |
| `server/src/modules/agent/llm.test.ts` | server-service-mocked | medium | 19 | valid JSON payload wrapped in arbitrary prose/fences is extracted unchanged |
| `server/src/modules/agent/read-routes.test.ts` | server-route | medium | 17 | Any slug failing the column-slug pattern gets 400 before any lookup. |
| `client/src/features/my-work/useDelayedLoading.test.ts` | dom-business-rule | medium | 15 | indicator never shows before delay and never hides before min-visible |
| `server/src/modules/activity/activity.validation.test.ts` | server-route | medium | 15 | Card id path params that are not safe integers return 400 before any query runs. |
| `server/src/lib/tracker-item-parsers.test.ts` | server-service-mocked | medium | 14 | accepts iff both valid calendar dates and end>=start; output echoes input |
| `client/src/features/board/dashboardMetrics.test.ts` | pure-unit | medium | 11 | Changes under one minute are always flat; longer increases are always bad |
| `server/src/realtime.test.ts` | server-service-mocked | medium | 9 | a published event reaches only clients in the target workspace, for any client set |
| `client/src/features/my-work/myWorkDataLoader.test.ts` | pure-unit | medium | 8 | request key ignores Active q/page; cursor walk returns requested page |
| `server/src/lib/llm/prompt-sanitizer.test.ts` | pure-unit | medium | 8 | escapeXml output never contains raw <, > or & characters outside entities. |
| `server/src/modules/board/card-attachment-persistence.test.ts` | server-service-mocked | medium | 8 | Accepted uploads equal min(remaining slots, uploads), and a full card writes nothing. |
| `server/src/modules/focus/focus-session-parse.test.ts` | pure-unit | medium | 7 | non-integer taskId, version or sessionId and unknown action or source are always rejected |
| `server/src/modules/agent/tools/queryBoardData.test.ts` | server-service-mocked | medium | 6 | weeks is clamped into [MIN_WEEKS, MAX_WEEKS] and returns at most that many buckets. |
| `client/src/features/board/columnColorUtils.test.ts` | pure-unit | medium | 5 | Generated swatches stay in gamut and a pinned colour is always first |
| `client/src/features/board/columnStyleResolver.test.ts` | pure-unit | medium | 5 | Invalid colour strings fall back to the default palette; WIP over limit always overrides colour |
| `client/src/shared/TrackerGlyphs.test.ts` | pure-unit | medium | 5 | Progress fraction stays within 0-1 and is monotonic in workflow position |
| `server/src/__tests__/error-handler.test.ts` | server-route | medium | 5 | Sanitized messages never echo raw internal error text |
| `server/src/modules/auth/oauth-bridge.test.ts` | pure-unit | medium | 5 | getGitHubPrimaryEmail returns an email only from an entry that is both primary and verified. |
| `client/src/features/my-work/myWorkSearch.test.ts` | pure-unit | medium | 4 | Results are a subset of the candidate window and never exceed the limit |
| `client/src/shared/boardViewUtils.test.ts` | pure-unit | medium | 4 | A done card is never overdue regardless of its due date |
| `server/src/middleware/request-context.test.ts` | server-route | medium | 4 | Inbound x-request-id is kept iff it matches the safe-id pattern; otherwise a generated id is bound. |
| `server/src/modules/agent/tools/trace.test.ts` | pure-unit | medium | 4 | merge yields one step per call id, ordered, no row lost |
| `server/src/modules/auth/avatar/avatar-svg.test.ts` | pure-unit | medium | 4 | Any valid avatar config renders standalone SVG with no script or inline style. |
| `server/src/modules/board/card-attachment-cleanup.test.ts` | server-service-mocked | medium | 4 | In-flight deletions never exceed the limit and every batch is attempted despite rejections. |
| `client/src/features/my-work/myWorkMutationReconciliation.test.ts` | pure-unit | medium | 3 | A success overlay is dropped whenever the server row has an equal or newer version |
| `client/src/features/my-work/myWorkNewTaskErrors.test.ts` | pure-unit | medium | 3 | Every 5xx status maps to the non-retryable generic server kind |
| `client/src/layout/sidebar/navItems.test.ts` | pure-unit | medium | 3 | paths with an agent prefix map to agent mode, all others to kanban |
| `client/src/shared/cardVersionRegistry.test.ts` | pure-unit | medium | 3 | Chained version never skips a version written by another client |
| `client/src/shared/toolTrace.test.ts` | pure-unit | medium | 3 | Each started and result pair merges into one step and events never leak across boards |
| `client/src/shared/workspaceSwitcher.test.ts` | pure-unit | medium | 3 | Focus-session block always takes precedence over unsaved-edit confirmation |
| `server/src/core/cors.test.ts` | pure-unit | medium | 3 | An origin is allowed iff it is in the trimmed, comma-split CORS_ORIGIN allowlist (or dev default). |
| `server/src/lib/card-response.test.ts` | pure-unit | medium | 3 | updatedAt is the first non-null of done_at, started_at, created_at; checklist and comment counts default to 0. |
| `server/src/modules/auth/login-limiter.test.ts` | server-service-mocked | medium | 3 | checkAndRecordLoginAttempt returns true exactly when the recorded count exceeds the limit. |
| `server/src/modules/chat/tools/factory.activity-format.test.ts` | pure-unit | medium | 3 | cardTitle is a string or null and output never contains undefined for any payload shape |
| `client/src/features/agent/agentBoardSync.test.ts` | pure-unit | medium | 2 | Refetch fires once per new terminal board event; non-terminal events never trigger it. |
| `client/src/features/board/addCardImageStaging.test.ts` | pure-unit | medium | 2 | Slot count includes loading entries; payloads include only valid and network-error entries. |
| `client/src/features/board/boardViewPrefs.test.ts` | pure-unit | medium | 2 | Written per-workspace mode reads back unchanged; unknown or legacy values map to a valid mode |
| `client/src/features/my-work/nudgeCopy.test.ts` | pure-unit | medium | 2 | nudgeCopy output never contains emoji and pluralizes by count |
| `client/src/features/tracker/trackerDetailPatch.test.ts` | pure-unit | medium | 2 | patch contains only changed fields plus title, description and version |
| `client/src/shared/popoverPlacement.test.ts` | pure-unit | medium | 2 | Popover stays inside the viewport and flips above only when below space is short |
| `client/src/shared/workspaceSelection.test.ts` | pure-unit | medium | 2 | An invalid saved workspace is never restored and removal always lands in personal workspace |
| `server/src/auth.test.ts` | pure-unit | medium | 2 | Signup always yields a personal workspace owned by the new user |
| `server/src/lib/event-title.test.ts` | pure-unit | medium | 2 | Returns cardTitle if string, else title if string, else null, for any input value. |
| `server/src/modules/agent/ticket-intake/completeness.test.ts` | pure-unit | medium | 2 | ready is true exactly when missingFields is empty. |
| `server/src/modules/agent/tools/registry.test.ts` | pure-unit | medium | 2 | resolveTools returns exactly the known names, in input order, and never throws. |
| `server/src/modules/notifications/comment-notifications.test.ts` | pure-unit | medium | 2 | every returned mention is lowercase, unique and has no trailing punctuation |
| `server/src/modules/notifications/sse.test.ts` | server-service-mocked | medium | 2 | a notification reaches only connections whose userId and workspace match the target |
| `client/src/features/tracker/trackerItemPatch.test.ts` | pure-unit | medium | 1 | result never carries an older version than either input |
| `client/src/pages/ActivityPage.test.tsx` | pure-unit | medium | 1 | describeEvent never emits image markup and falls back to a label without cardTitle |
| `client/src/shared/workspaceReset.test.ts` | pure-unit | medium | 1 | Returns true exactly when both ids are set and differ |
| `server/src/core/work-item-latency.test.ts` | pure-unit | medium | 1 | Snapshot p50 is at most p95 and max, and percentiles lie within recorded sample range. |
| `server/src/modules/search/search.integration.test.ts` | integration | medium | gated | results are bounded, deterministically ordered and exact key matches rank first |
| `server/src/modules/workload/workload.integration.test.ts` | integration | medium | gated | per-member open and in-progress counts equal the matching item count across buckets |

## Snapshot note

This inventory is a snapshot at `2c0e1738`. Test files added from C2 onward change the count of 502.
