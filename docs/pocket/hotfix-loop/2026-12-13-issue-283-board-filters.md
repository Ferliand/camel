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
| C2 | Expose workspace timezone in the workspace list | — | AC2 | DONE | see log |
| C3 | Board filter UI: menu, chips, clear, filtered columns, empty states | AC1, AC2, AC3, AC4 | — | TODO | — |
| C4 | Playwright e2e for board filters (CI ui-screenshots job) | — | AC1, AC3 | TODO | — |

## Log

- 2026-12-13 C1 plan reviewed (APPROVED round 1, 2 WARNING adopted): (1) move validDateOnly/localDateInTimezone/sundayOnOrAfter into client/src/shared/workspaceDates.ts, my-work imports them directly (no shim); (2) boardCardFilters.test.ts first: no filters, label among several, assignee by user id, project, AND, due window in workspace tz, Sunday-only window, overdue/null excluded, done cards still match (W2), null window matches nothing (W1); (3) boardCardFilters.ts pure functions; (4) verify focused tests + my-work tests + typecheck + lint + feature-module check; (5) one commit.
- 2026-12-13 C1 DONE (commit "feat(board): add card filter model (refs #283)"). Verify: test red first (module missing, vitest exit 1), then `npm run test --workspace=client -- src/features/board/boardCardFilters.test.ts src/features/my-work` → Test Files 33 passed, Tests 305 passed; client typecheck clean; biome clean; check:feature-modules passed.
- 2026-12-13 C2 plan reviewed (APPROVED round 1; W1 adopted: serializer contract test in server/src/lib/helpers.test.ts; W2 adopted: compact select keeps workspaces.ts at 300 lines): (1) tests first: serializer passes/omits timezone, new RUN_INTEGRATION test GET /api/workspaces → "UTC" without settings row, "Asia/Jakarta" with one (workspace id 93); (2) GET list leftJoins workspace_settings, coalesce UTC; serializer passes timezone when defined; (3) client Workspace.timezone optional; (4) verify; (5) one commit. Note from review: nothing in the app writes workspace_settings yet, so the window is UTC in practice until a setter ships.
- 2026-12-13 C2 DONE (commit "feat(workspaces): include timezone in workspace list (refs #283)"). Verify: red first (helpers 1 failed; integration "expected undefined to be 'UTC'"), then `npx vitest run src/lib/helpers.test.ts src/workspaces.test.ts` → 16 passed; `RUN_INTEGRATION=1 npx vitest run src/modules/workspaces/workspaces.list.integration.test.ts` → 2 passed; typecheck clean; biome clean; check:inline-400 and check:feature-modules passed.

## Amendments
