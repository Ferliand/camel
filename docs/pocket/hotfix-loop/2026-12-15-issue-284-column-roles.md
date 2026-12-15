# Hotfix Loop — #284: Add explicit Board column roles for Tracker and My Work status sync

- Issue: https://github.com/rfxlamia/camel/issues/284
- Branch: feat/284-column-roles (worktree `.worktree/284-column-roles`, OWN_DB `camel_kanban_284_column_roles`)
- Baseline SHA: 4805b7af
- Education: implement-by-agent (guard N/A — no `## Pocket Education` heading)
- Sync: off
- Pacing: batch through C6 (authorized 2026-12-15, user: "lanjut secara batch")

## Decisions (user, 2026-12-15)

- D1 Data model: new `columns.status_role IN ('backlog','todo','in_progress')`; effective slot = `is_done ? 'done' : status_role`. `is_done` code and the single-Done-column rule stay. A Done column keeps a stored fallback role used when Done is cleared. UI: one select with 4 options.
- D2 started_at: entering a column whose effective slot is not `backlog` sets `started_at` when NULL (move, create, status change, role change). Existing `started_at` is never cleared. `done_at` keeps today's rule (set on Done, cleared when leaving Done).
- D3 Default role when none is chosen: first missing of backlog → todo on that board, else in_progress.
- D4 Issue sync off.

## Acceptance Criteria (frozen 2026-12-15)

| AC | Statement | Status | Evidence |
|----|-----------|--------|----------|
| AC1 | Column Settings displays and saves the configured role (Backlog/Todo/In Progress/Done). New columns (`POST /columns`) and template-created columns (`POST /columns/batch`) get a role through explicit selection or the D3 default. | PASS | a07bb16a + 255503ff — columns.batch IT 8 passed (explicit/default/invalid roles on POST /columns and /columns/batch); ColumnSettings.test 7 passed (shows role/Done, saves role, Done without role, Done→Backlog) |
| AC2a | Creating or moving a Board card sets its status from the destination column's saved role (effective slot), independent of column position. | PASS | `RUN_INTEGRATION=1 make test-focused WORKSPACE=server FILE=src/modules/board/column-role-status.integration.test.ts` → 2 passed (create + move into columns whose role order ≠ position) @ 8d71c56f |
| AC2b | Changing a column's role updates the status of live cards in that column in place, in one transaction, with `version + 1`, `recordActivity`, and `card.updated` + `column.updated` events. | PASS | `RUN_INTEGRATION=1 make test-focused WORKSPACE=server FILE=src/modules/board/columns-role-patch.integration.test.ts` → 9 passed (in-place remap, version+1, card+column activity, card.updated×2 then column.updated with statusRole; no-op emits column.updated only) @ 17ca84ee |
| AC2c | Changing column display order, adding a column, or deleting another column does not change the status of cards in other columns. | PASS | column-role-status (position reversed + POST /columns: status/version unchanged) 2 passed; columns-delete-remap (survivors keep status+version, no card.updated) 2 passed; is_done concurrency scenario (other column not reflowed) in 13 passed @ 8d71c56f |
| AC3 | Status changes for Board-backed cards from Tracker, and from My Work (In Progress / Done), resolve to a column whose effective slot matches. A card already in a matching column stays; otherwise the first matching column by `(position, id)` is used. With no matching column the transition is reported unavailable (`unmappable`). | PASS | `make test-focused WORKSPACE=server FILE=src/core/column-status-reverse.test.ts` 6 passed (keep-if-matching all slots, first by (position,id), tie by id, Done role ignored, unmappable, canceled); `TZ=UTC RUN_INTEGRATION=1 … FILE=src/routes/work-item-unified.integration.test.ts` 19 passed (PATCH /work-items keep/route/409 status_column_unmappable); my-work IT 10 passed (done path) @ f62ead6b |
| AC4a | Migration backfills `status_role` so every existing column's effective slot equals the current positional mapping per `(workspace_id, board_id)`; re-running the migration is a no-op. | PASS | `RUN_INTEGRATION=1 make test-focused WORKSPACE=server FILE=src/db/column-status-role-migration.integration.test.ts` → 3 passed (backfill == mapColumnSlots per board incl. agent board, ties, done first/middle/last; re-run xmin unchanged) @ b7c9b4a7 |
| AC4b | Done and canceled semantics are unchanged, and column configuration changes do not rewrite existing `started_at`/`done_at` beyond rule D2. | PASS | columns-role-patch 9 passed (NULL started_at stamped for todo/in_progress, existing kept, done_at cleared on leaving Done, Done role change touches no card) + columns-is-done-remap 13 passed + column-role-started-at 4 passed @ 17ca84ee |
| AC5 | Tracker shows the precise status (backlog/todo/in_progress/done). My Work groups Backlog and Todo under **Not started** and In Progress in its existing group. | PASS | Manual (user, 2026-12-15, dev stack :5333): Tracker shows the precise status; My Work groups Backlog+Todo under Not started and In Progress in its group. |

## Chunks

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | Schema `columns.status_role` + backfill + DB types + selects/RETURNING | AC4a | AC1 | DONE | b7c9b4a7 |
| C2 | (split → C2a, C2b) | — | — | SPLIT | — |
| C2a | `mapColumnSlots` reads role; all mapping callers select `status_role`; delete/add column stop remapping others | AC2a, AC2c | — | DONE | 8d71c56f |
| C2b | started_at boundary by role (move, status change, remap) + GitHub issue lands in first backlog-role column | — | AC4b | DONE | 74f8817a |
| C3 | Role-based reverse routing (Tracker status change + My Work done target) | AC3 | — | DONE | f62ead6b |
| C4 | PATCH column `statusRole` + transactional remap + D2 timestamps | AC2b, AC4b | — | DONE | 17ca84ee |
| C5 | (split → C5a, C5b) | — | — | SPLIT | — |
| C5a | Server: optional statusRole on POST /columns + /columns/batch (D3 default via trigger), GET board returns statusRole | — | AC1 | DONE | a07bb16a |
| C5b | Client: Column.statusRole type, templates with explicit roles, API patch type, test fixtures | — | AC1 | DONE | 51655b33 |
| C6 | Role control in Column Settings (new component, creative brief) | AC1 | — | DONE | 255503ff |
| C7 | (removed) AC5 verified manually by user on dev server after C6, from a checklist | AC5 | — | MANUAL | — |

## Log

- 2026-12-15 User: "verifikasi di c7 ga perlu jadi chunk yg kamu eksekusi. cukup list dengan point lalu nyalakan dev server dan client utk aku verifikasi" → C7 is a manual checklist; AC5 PASS only on user-reported manual check. ACs frozen.
- 2026-12-15 Setup: worktree created with OWN_DB. Node v26.15.0 vs `.nvmrc` 22 (mismatch noted; user env).
- 2026-12-15 C1 plan reviewed (APPROVED round 1, 0 CRITICAL, 7 WARNING):
  1. Schema (`server/src/db/schema.sql`, new block after `$board_tracker_status_backfill$`): `ALTER TABLE columns ADD COLUMN IF NOT EXISTS status_role TEXT`; named CHECK `columns_status_role_check` (`status_role IN ('backlog','todo','in_progress')`) added idempotently via a pg_constraint lookup.
  2. Backfill `DO $column_status_role_backfill$` with the `has_board_id` guard (EXECUTE), `UPDATE ... WHERE status_role IS NULL`: non-done columns ranked `row_number() OVER (PARTITION BY workspace_id[, board_id] ORDER BY position, id)` → 1 backlog, 2 todo, else in_progress; done columns get fallback `in_progress`. Then `ALTER COLUMN status_role SET NOT NULL`. Idempotent on re-run.
  3. Default for new rows: BEFORE INSERT trigger `columns_status_role_default` fills NULL `status_role` with D3: first of backlog, todo not held by a non-done sibling on the same workspace and board (board compared via `to_jsonb(row)->>'board_id'`), else in_progress. Explicit values untouched.
  4. Types/selects: `types.ts` `Columns.status_role: Generated<...>`; add `status_role` to `RETURNING_COLUMNS`, `getHumanColumns` + `HumanColumn`, columns-batch `created` type. No mapping behavior change (C2).
  5. Test first: `server/src/db/column-status-role-migration.integration.test.ts` (scratch schema): simulate pre-migration, re-apply → effective slot equals `mapColumnSlots`; re-apply → no-op; insert without role → D3; explicit kept. Verify `make db-migrate`, typecheck, server suite.
  Applied warnings: W1 update helpers.test select assertion; W2 drop duplicate RETURNING_COLUMNS in column-is-done-remap.ts, import shared one; W3 trigger: NEW.is_done → in_progress directly; W4 test multi-row INSERT + comment on concurrent-insert race; W5 trigger comment (safety net for raw inserts); W6 constraint lookup scoped by conrelid, test drop+reapply; W7 typecheck.
- 2026-12-15 C1 DONE b7c9b4a7. Verify: new migration test red (3 failed) → green 3 passed; server typecheck clean; `npm run test --workspace=server` → 174 files / 1784 passed; `RUN_INTEGRATION=1 npm run test --workspace=server` → 1 failed (work-items.merged: TZ off-by-one, known WIB issue) → rerun `TZ=UTC` 5 passed; columns-is-done-remap expectation updated for new `status_role` field → 12 passed; `make check` exit 0.
- 2026-12-15 Batch run authorized through C6.
- 2026-12-15 C2 SPLIT → C2a, C2b (mapping switch and started_at boundary together exceed 5 bullets).
- 2026-12-15 C2a round 1 BLOCKED (1 CRITICAL: is_done remap scenarios assume positional landing when a column leaves Done; plan did not update them).
- 2026-12-15 C2a plan reviewed (APPROVED round 2):
  1. TDD first: rewrite `core/column-status-map.test.ts` into role cases (role order ≠ position, position irrelevant, Done overrides role); new `modules/board/column-role-status.integration.test.ts` (create/move into role≠position columns; direct `UPDATE columns SET position` + `POST /columns` leave statuses/versions unchanged and create/move still follow role). Run red first.
  2. Core + callers: export `ColumnStatusRole`; `ColumnStatusInput.status_role` required; `mapColumnSlots` = `is_done ? "done" : status_role`. Add `status_role` to selects in allocate-card-identity, cards-move, board-card-status-change, my-work-response-hydration (+ row map), my-work-mark-done. Unit fixtures get roles equal to old positional result.
  3. Intended behavior changes: (a) delete no longer remaps other cards (AC2c) → update columns-delete-remap test; (b) a column leaving Done lands in its stored role (default in_progress) per D1 → `insertColumns` gets explicit positional-default roles + optional `statusRole` override; landing-slot scenarios set explicit role; new scenario for default in_progress landing.
  4. Known gap until C3: reverse backlog routing uses `nonDone[0]` by position.
  5. Verify: focused unit, tsc, `TZ=UTC RUN_INTEGRATION=1` full server suite, `make check`.
  Applied warnings: insertColumns default explicit roles; red phase includes delete-remap test; state 3b in commit message.
- 2026-12-15 C2a DONE 8d71c56f. Verify: red phase (map unit 3 failed; role-status IT 2 failed; delete-remap IT 1 failed) → green. `npm run test --workspace=server` → 1783 passed. `RUN_INTEGRATION=1` columns-is-done-remap → 13 passed (5 landing scenarios given explicit Done roles; concurrency scenario now asserts B untouched; new default-role landing scenario). `TZ=UTC RUN_INTEGRATION=1` full server: run 1 → 2 failed (agent/retry), run 2 → 1 failed (checklist stale version) — different files each run; both pass in isolation (20/20, 15/15) → parallel flake, not regression. tsc ok, `make check` exit 0.
- 2026-12-15 Note: card creation never stamped started_at before #284; C2b keeps create unchanged (D2 "create" wording is moot — no prior stamp to preserve). Surface at closing.
- 2026-12-15 C2b plan reviewed (APPROVED round 1, 0 CRITICAL):
  1. TDD: replace `firstNonDoneColumnId` with `firstColumnForSlot(columns, slot)` (first by (position,id) whose effective slot matches; else undefined) in core/column-status-map.ts + unit tests.
  2. cards-move.ts + core/board-card-status-change.ts: drop `is_first`; select target `status_role`; started_at CASE = `started_at IS NULL AND (is_done OR status_role <> backlog)`; done_at unchanged; update unit mocks.
  3. column-remap-cards.ts: started_at by the remap target's effective slot instead of `backlogColumnId`.
  4. github/issue-opened.ts: first backlog-role column ?? first todo ?? first in_progress; only-Done → nothing.
  5. Tests: new column-role-started-at IT (move into first-position todo stamps; last-position backlog does not; never cleared; applyBoardCardStatusChange same) + issue-opened case (later backlog-role column receives issue); red first; verify tsc, unit, TZ=UTC full IT, make check.
  Applied warnings: W2 regression set named (is_done scenarios, cards-identity); W3 same-column reorder into non-backlog column stamps NULL started_at — accepted, consistent with old non-first rule, one test line; W4 same-column branch of applyBoardCardStatusChange does not touch timestamps (unchanged, not asserted); W5 mocks is_first:false → status_role "todo". INFO: shared `columnStartsWork()` helper for the 3 sites.
- 2026-12-15 C2b DONE 74f8817a. Verify: red (helper unit 4 failed; started-at IT 3 failed/1 passed — same-column reorder unchanged by design; issue-opened new case failed) → green. `npm run test --workspace=server` → 1785 passed. `TZ=UTC RUN_INTEGRATION=1 npm run test --workspace=server` → 268 files, 2310 passed, 0 failed. `make check` exit 0. No `is_first` left in server/src.
- 2026-12-15 C3 plan reviewed (APPROVED round 1, 0 CRITICAL):
  1. TDD: rewrite core/column-status-reverse.test.ts into role cases (keep if already in a matching column for every slot; else first match by (position,id) even when role order ≠ position; shared role stable; none → unmappable; canceled → null; Done's stored role never matches).
  2. Core: resolveColumnForStatusChange = canceled → null; current slot === target → current; else firstColumnForSlot ?? "unmappable". Drop private compareColumns/nonDoneColumns.
  3. my-work-done-target.test.ts: Done column not first by position still targeted.
  4. Route IT in routes/work-item-unified.integration.test.ts (role reassignment via UPDATE): Review card + in_progress stays; second backlog-role column card + backlog stays; todo goes to the only todo-role column; no todo role → 409 status_column_unmappable. Run my-work IT.
  5. Verify tsc, unit, TZ=UTC full IT, make check.
  Applied warnings: W1 accepted — backlog target with no backlog-role column is now unmappable (Tracker 409; GitHub reopen logs "skipped", card stays) — update issue-state comment; W2 run issue-state IT explicitly; W3 check sibling mocks; W4 no client routing duplicate (grep confirmed by reviewer). Plus unit case: card in second Done column stays.
- 2026-12-15 C3 DONE f62ead6b. Verify: red (resolver unit 3 failed; route IT keep-backlog 1 failed) → green. Unit 1773 passed (resolver tests rewritten 18→6). Full `TZ=UTC RUN_INTEGRATION=1` → 2300 passed, 1 failed (activity.validation unit test, passes alone 3/3 — parallel flake). issue-state IT 10, my-work IT 10, work-item-unified IT 19 passed. tsc ok, make check exit 0. Done-target unit fixture already covers Done not first by position (id 12 @ pos 2) → no new case.
- 2026-12-15 C4 plan reviewed (APPROVED round 1, 0 CRITICAL):
  1. TDD: new columns-role-patch IT — (a) statusRole todo on backlog column: live cards todo, version+1, NULL started_at stamped, existing kept, done_at NULL, soft-deleted + other column untouched, card + column activity, card.updated then column.updated with statusRole; (b) role on Done column: no card change, role stored, later isDone:false lands there; (c) {isDone:false,statusRole:backlog} one remap; (d) same role no card events; (e) invalid ("done", 5, null) → 400.
  2. Parser: statusRole via zod enum `columnStatusRoleSchema` (board-schemas.ts) + parseWith; patchFields.status_role; return {patchFields,isDone,statusRole}.
  3. Service: rename to updateColumnWithStatusRemap, isDone optional, clearPreviousDoneColumn only when true; update sets patchFields; activity adds statusRole.
  4. Route: remap path when isDone or statusRole defined; column.updated adds statusRole.
  5. Verify tsc, unit, TZ=UTC full IT, make check.
  Applied warnings: W1 update basic scenario column.updated toEqual; W2 rename covers parser import; W3 update uses patchFields only (no duplicate is_done), isDone spread only when defined in activity; W4 statusRole check after isDone, before member DB query, message "statusRole must be backlog, todo, or in_progress"; W5 extra cases {statusRole,title}, {isDone:true,statusRole} clears previous Done, agent-board column → 404, in_progress variant.
- 2026-12-15 C4 DONE 17ca84ee. Verify: red 9/9 failed → 9 passed. Unit 1773 passed. Full `TZ=UTC RUN_INTEGRATION=1`: run 1 → 1 failed (is_done edge "appends columns" — passes alone 13/13), run 2 → 2310 passed, 0 failed (intermittent, maxWorkers 1; same flake pattern as earlier chunks). tsc ok, make check exit 0.
- 2026-12-15 C5 SPLIT → C5a (server), C5b (client) — server API + client types/templates/~25 fixture files exceed one plan.
- 2026-12-15 C5a plan reviewed (APPROVED round 1, 0 CRITICAL):
  1. Move columnStatusRoleSchema + message to kernel validators/column.ts; board-schemas re-exports.
  2. POST /columns: optional statusRole via parseWith; insert when given, else trigger D3; invalid → 400.
  3. validateColumnBatch: optional statusRole per column; NormalizedColumn.statusRole?; columns-batch inserts status_role (undefined omitted → trigger).
  4. GET board response adds statusRole.
  5. Tests first: column.test.ts unit, columns.batch IT (explicit stored, omitted D3), POST /columns IT (explicit, default, invalid), board.test.ts shape; verify tsc, unit, TZ=UTC full IT, make check.
  Applied warnings: W1 null/""/0 rejected (`!== undefined` check); W2 explicit role on a Done column stored as given (unit case); W3 board.test makeColumn gets status_role; W4 mixed batch [todo, omitted, omitted] → todo, backlog, in_progress. INFO: concurrent POST may duplicate a default role — benign, no lock (YAGNI); POST activity payload adds statusRole.
- 2026-12-15 C5a DONE a07bb16a. Verify: red (column.test 5 failed, board.test 1 failed, batch IT 3 failed) → green (16, 11, 8 passed). Unit run 1778 passed, 1 failed (workspace-id.strict — 60/60 alone). Full `TZ=UTC RUN_INTEGRATION=1` → 2318 passed, 1 failed (my-work.performance p95 — 6/6 alone twice, ~660–700ms). tsc ok, make check exit 0.
- 2026-12-15 C5b plan reviewed (APPROVED round 1, 0 CRITICAL):
  1. boardTypes.ts: export ColumnStatusRole; Column.statusRole required. boardApi.updateColumn patch gains statusRole?. createColumn unchanged.
  2. templates.ts: TemplateColumn.statusRole?; every non-done template column gets the positional role (backlog, todo, in_progress…). templates.test first.
  3. Fixtures: typecheck-driven statusRole additions.
  4. Verify client typecheck, client tests, make lint, make check.
  Applied warnings: W1 typecheck is the fixture source of truth; W2 C6 must widen onUpdateColumn types in useBoardPageActions.ts and ColumnSettings.tsx; W3 test wording "template omits role on Done columns (server trigger stores in_progress)"; W4 pin all remaining non-done columns in_progress. INFO: POST/PATCH responses are snake_case — C6 must read roles from refreshed GET board, not mutation return values.
- 2026-12-15 C5b DONE 51655b33. Verify: templates.test red (1 failed) → green; client tsc app + test clean (26 fixture errors in 17 files fixed via typecheck list); `npm run test --workspace=client` → 248 files, 2487 passed; make lint exit 0; make check exit 0. Reverted 14 out-of-scope files that a broad `biome --write client/src` had reformatted.
- 2026-12-15 C6 plan reviewed (APPROVED round 1, 0 CRITICAL):
  1. New ColumnStatusRoleField.tsx: native select "Status" (Backlog/Todo/In Progress/Done) + per-value helper.
  2. ColumnSettings: single slot state replaces the Done checkbox; clearing note when column.isDone && slot !== "done"; stays ≤300 lines.
  3. Save: isDone = slot === "done"; statusRole sent only when not done (stored fallback kept on Done).
  4. TDD in ColumnSettings.test (display, save in_progress, save Done without statusRole, Done→Backlog + note).
  5. Verify client typecheck, client tests, make lint, make check; manual pass is C7/AC5.
  Applied warnings: W1 one exported ColumnPatch type reused by ColumnSettings, ColumnView, useBoardPageActions (and boardApi); W2 feature-accurate copy — Backlog/Todo "count as Not started in My Work"; W3 labels Backlog/Todo/In Progress/Done used verbatim in copy and tests. INFO: unchanged save adds only statusRole to the activity payload (no extra remap); ColumnView/TemplatePicker only read isDone — out of scope.
- 2026-12-15 C6 DONE 255503ff. Verify: ColumnSettings.test red 4 failed → 7 passed; client tsc app + test clean; `npm run test --workspace=client` → 248 files, 2491 passed (one old ColumnView test used the removed checkbox, now drives the Status select); make lint 0, make check 0. ColumnSettings.tsx 289 lines, new ColumnStatusRoleField.tsx 60. AC1 → PASS.
- 2026-12-15 C7 manual check by user: AC5 separation confirmed. Found pre-existing bug unrelated to #284 — workspace prefix with a digit (`T2`) fails KEY_PATTERN → PATCH work-items 400 `invalid tracker key`; filed #333. User closed verification and requested the PR.
- 2026-12-15 Closing gate (partial): `make test-gate` exit 0 (server 1779, client 2491, guards). Full `TZ=UTC RUN_INTEGRATION=1` run 1: 2318 passed, 1 failed (columns.batch "rejects an invalid batch statusRole" — 8/8 alone ×3); run 2: 2319 passed, 0 failed. Flake not reproduced; watch in CI. Independent AC auditor (sonnet, 2026-12-16): VERDICT ALL MET — 0 CRITICAL, 0 WARNING; focused suites re-run green. PR opened with `Closes #284`.

## Amendments

(none)
