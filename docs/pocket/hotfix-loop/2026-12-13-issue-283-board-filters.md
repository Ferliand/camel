# Hotfix Loop — #283: Add Board filters for label, assignee, project, and due this week

- Issue: https://github.com/rfxlamia/camel/issues/283
- Branch: feat/283-board-filters
- Baseline SHA: 43b0d51e2b91e7a3bce642d4f18ebf5a3d5bfd59
- Education: implement-by-agent
- Sync: off
- Pacing: batch run (user asked to run the loop on the whole issue, 2026-12-13)

## Acceptance Criteria (frozen 2026-12-13)

| AC | Statement | Status | Evidence |
|----|-----------|--------|----------|
| AC1 | In the Kanban Board view, a Filter control in the Board toolbar lets the user pick one workspace label, one assignee, one project, and toggle Due this week; a card matches a label/assignee when it is among the card's labels/assignees; active filters combine with AND (assumed: one value per dimension, AND). | FAILING | — |
| AC2 | Due this week matches cards whose due date is from workspace-local today through the Sunday on or after today, inclusive (workspace_settings.timezone, UTC fallback). Cards with no due date or a due date before today do not match. | FAILING | — |
| AC3 | Active filters are shown and can be cleared (one at a time and all at once) to restore the full Board. When filters hide every card, the Board says no cards match, which differs from an empty Board or an empty column. | FAILING | — |
| AC4 | Filters only change which cards are shown: column order, card order, and WIP calculations (column WIP badge, toolbar WIP warning, New task WIP check) still use the full Board data. | FAILING | — |

## Chunks

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | Card filter model + shared workspace date helpers | — | AC1, AC2 | DONE | d4c831f |
| C2 | Expose workspace timezone in the workspace list | — | AC2 | DONE | 6537261 |
| C3 | Board filter UI (SPLIT into C3a + C3b, see log) | — | — | SPLIT | — |
| C3a | Toolbar filter controls + filtered columns (WIP and drag on full data) | AC1, AC2, AC4 | — | DONE | 0a89199 |
| C3b | Active filter badges with ×, Clear all, column and board empty states | AC3 | — | DONE | 59795c4 |
| C4 | Playwright e2e for board filters (CI ui-screenshots job) | — | AC1, AC3 | DONE | see log |

## Log

- 2026-12-13 C1 plan reviewed (APPROVED round 1, 2 WARNING adopted): (1) move validDateOnly/localDateInTimezone/sundayOnOrAfter into client/src/shared/workspaceDates.ts, my-work imports them directly (no shim); (2) boardCardFilters.test.ts first: no filters, label among several, assignee by user id, project, AND, due window in workspace tz, Sunday-only window, overdue/null excluded, done cards still match (W2), null window matches nothing (W1); (3) boardCardFilters.ts pure functions; (4) verify focused tests + my-work tests + typecheck + lint + feature-module check; (5) one commit.
- 2026-12-13 C1 DONE (commit "feat(board): add card filter model (refs #283)"). Verify: test red first (module missing, vitest exit 1), then `npm run test --workspace=client -- src/features/board/boardCardFilters.test.ts src/features/my-work` → Test Files 33 passed, Tests 305 passed; client typecheck clean; biome clean; check:feature-modules passed.
- 2026-12-13 C2 plan reviewed (APPROVED round 1; W1 adopted: serializer contract test in server/src/lib/helpers.test.ts; W2 adopted: compact select keeps workspaces.ts at 300 lines): (1) tests first: serializer passes/omits timezone, new RUN_INTEGRATION test GET /api/workspaces → "UTC" without settings row, "Asia/Jakarta" with one (workspace id 93); (2) GET list leftJoins workspace_settings, coalesce UTC; serializer passes timezone when defined; (3) client Workspace.timezone optional; (4) verify; (5) one commit. Note from review: nothing in the app writes workspace_settings yet, so the window is UTC in practice until a setter ships.
- 2026-12-13 C2 DONE (commit "feat(workspaces): include timezone in workspace list (refs #283)"). Verify: red first (helpers 1 failed; integration "expected undefined to be 'UTC'"), then `npx vitest run src/lib/helpers.test.ts src/workspaces.test.ts` → 16 passed; `RUN_INTEGRATION=1 npx vitest run src/modules/workspaces/workspaces.list.integration.test.ts` → 2 passed; typecheck clean; biome clean; check:inline-400 and check:feature-modules passed.
- 2026-12-13 C3 SPLIT into C3a (controls + filtering) and C3b (active filter row + empty states) to keep each commit small.
- 2026-12-13 C3a plan reviewed (APPROVED round 1, warnings adopted): (1) tests first: ColumnView with cardFilter shows only matching cards, sortable ids, WIP badge/sr text on full count, Done stack counts shown cards; BoardFilterControls renders label/assignee/project selects from catalogs + Due this week toggle (aria-pressed); BoardPageSurface.filters test: picking a label hides others while toolbar WIP warning stays, switching workspace resets filters; (2) ColumnView `cardFilter` prop, Done stack uses shown cards; (3) BoardFilterControls with classes from shared/atomClasses (no my-work import); (4) BoardPageSurface: filters keyed to workspace id, cardFilter memo keyed on filters/timezone/today, TaskMetadataCatalogProvider lifted to wrap toolbar + body only in board mode with Outlet outside; filter slot only when the board has columns; (5) verify; (6) one commit.
- 2026-12-13 C3a DONE (commit "feat(board): filter board cards by label, assignee, project, due week (refs #283)"). Verify: red first (4 failed: ColumnView filter tests, no "Filter cards" group, BoardFilterControls missing), then focused 3 files → 24 passed. Full client suite surfaced 3 failures in src/pages/BoardPage.test.tsx: its pickFieldValue helper counted every role=option on the page, which now includes the filter selects; scoped the helper to the composer listboxes. Then `vitest run src/pages/BoardPage.test.tsx src/features/board` → 62 files, 593 passed (rest of full suite: 234 files passed before the fix); typecheck clean; biome clean; check:feature-modules and check:inline-400 passed.
- 2026-12-13 C3b plan reviewed (CHANGES NEEDED round 1, all adopted): W1 board says no cards match only when the Board has cards (test: empty columns + filter keep "Nothing here yet."); W2 focus moves to the next badge (or Clear all) after a remove and to the label select after Clear all (test); N1 status line stays mounted, only its text changes; N2 badges primary-200/-800, lighter primary-100 on hover per brief; N4 row uses px-6. Plan: tests first (ColumnView "No matching cards", BoardActiveFilters badges/remove/Clear all/Unavailable/status/focus, surface no-match + Clear all + single remove + empty board), then ColumnView message, BoardActiveFilters.tsx, useBoardFilterOptions.ts shared with BoardFilterControls, surface wiring.
- 2026-12-13 C3b DONE (commit "feat(board): show active board filters and no-match states (refs #283)"). Verify: red first (BoardActiveFilters import missing; 3 failed), then focused 4 files → 34 passed; `vitest run src/features/board src/pages` → 79 files, 901 passed; typecheck clean; biome clean; check:feature-modules and check:inline-400 passed.
- 2026-12-13 C4 plan reviewed (CHANGES NEEDED round 1, all adopted): CRITICAL label POST needs kind + numeric position; W assert "No matching cards" in the no-match state; W test 2 checks the label badge exists before removing it and is gone after; W wait for detached instead of one-off visibility; N timezone falls back to UTC. Plan: scripts/e2e/board-filters.e2e.mjs signs in as demo, creates a unique label, a labeled card and a card due workspace-local today, then checks label filter + badge, badge removal, Due this week, no-match message + column message, Clear all + focus on the label select; deletes both cards after.
- 2026-12-13 C4 DONE (commit "test(board): e2e for board filters (refs #283)"). Verify: `node --check` passes; biome clean; the setup API calls run against a local server (label POST 201, labeled card 201, due-today card 201, workspace list shows timezone "UTC"). The browser steps can't run here (no Playwright browser in this container); they run in CI's ui-screenshots job (Chromium, parallel batch after the login rate-limit reset).

## Amendments
