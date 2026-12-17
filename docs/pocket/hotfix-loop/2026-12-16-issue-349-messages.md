# Hotfix Loop — #349: Evolve Inbox into Messages: conversation threads on card comments

- Issue: https://github.com/rfxlamia/camel/issues/349
- Branch: feat/messages-349 (worktree `.worktree/messages-349`, API 3061, client 5233, shared DB)
- Baseline SHA: bb5f69f1
- Education: skipped (no `## Pocket Education` heading in AGENTS.md)
- Sync: off
- Pacing: checkpoint
- Follow-ups: #347 (AI thread extras), #348 (Teams)

## Acceptance Criteria (frozen 2026-12-16)

| AC | Statement | Status | Evidence |
|----|-----------|--------|----------|
| AC1 | Kanban-mode nav shows "Messages" (not "Inbox") linking to `/messages`; visiting `/inbox` redirects to `/messages`. | PASS | 3b5e1b78: `navItems.test.ts` and `LegacyInboxRedirect.test.tsx` green; browser check against API 3061: sidebar shows Messages, `/inbox` landed on `/messages`. |
| AC2 | A threads endpoint returns the workspace's board cards (not tracker items, not deleted) with ≥1 comment, ordered by latest comment desc. Each thread has card key, title, status, latest comment (author, excerpt, time), comment count, `unread` and `mentioned` for the current user. Cursor pagination; zod-validated input (400). | PASS | 4a3428e4, e24d8565: unit/route tests green; CI run 50003559594 on d8eb7472 against Postgres 16, job `DB & Route Integration Tests`: `messages.integration.test.ts` 8/8 and `card-read-data.integration.test.ts` 2/2 (108/108 files) |
| AC3 | Messages page lists threads (avatar, card key chip, title, excerpt, relative time, unread dot) with All / Mentions / Unread tabs, plus loading, empty and error states. | PASS | f5853cef: MessagesPage/ThreadFilterTabs/useThreads/api focused tests green (loading, per-tab empty, error + retry, filter switch); browser on 5233: RW-1 listed under All, "No mentions yet." and "You're all caught up." on the other tabs. Server filter cases with data run in CI |
| AC4 | Selecting a thread opens a pane with card key, status, title, "Open task" action, full comment thread chronological, and a composer (@mention, images). A sent reply appears in the thread. | PASS | afba0b96: ThreadPane/comments focused tests green; browser on 5233: `/messages/648` shows RW-1, status, title, "Open task" -> `/board/card/648`, comment bubble, composer with @mention picker and Add image; a reply submitted with the POST stubbed in the page appeared in the thread (no write to the shared DB) |
| AC5 | Opening a thread marks the user's unread comment notifications for that card as read; the bell unread count drops. | PASS | 20d0dc24, b3a64653, afba0b96: route + hook + pane tests green; browser on 5233 with notification responses stubbed in the page: bell 3, opening RW-1 sent one card-read POST and the bell dropped to 1. SQL (mark + count) is covered by integration tests that run in CI |
| AC6 | A `comment.created` SSE event from another user moves that thread to the top with the new excerpt, and an open thread shows the new comment without reload. | PASS | a8585b51, 85387307, 17b08e3b: dispatch, list and pane tests green (incl. comment-then-notification order); browser on 5233: a `comment.created` for RW-1 from another actor, injected into the page's board EventSource with API responses stubbed, moved RW-1 to the top with the new excerpt and showed the comment in the open pane without reload. Not exercised with a second real account |
| AC7 | At 375px width only the list shows; tapping a thread opens it full width with Back, no horizontal scroll. | PASS | 935e8f1c, ce0dbe8a: MessagesPage tests green; browser at a 375px viewport (same-origin iframe, 16 rows, unbroken long title, API responses stubbed): list only, tap opens the conversation full width with a 44px Back, `main.scrollWidth` 375 = `clientWidth` on both views, Back restores scrollTop 1072.5 and focuses the row |
| AC8 | `InboxPage` removed, notification bell keeps working (bell tests green), `make check`, typecheck and lint pass. | PASS | b65fa85a: `InboxPage` and its test deleted; bell suites green (31 popover + 11 integration), thread and filter-tab coverage ported to the notifications feature; `make check`, `make typecheck`, `make lint`, `npm run test:feature-modules` green on the branch |

## Chunks

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | Server threads endpoint (new `messages` module) | AC2 | — | DONE | 4a3428e4 |
| C2 | Server mark-read notifications by card | — | AC5 | DONE | 4b739998 |
| C3 | Route/nav rename + `/inbox` redirect + page shell & thread list | AC1 | AC3 | DONE | 3b5e1b78 |
| C4 | Filter tabs All/Mentions/Unread + loading/empty/error | AC3 | — | DONE | f5853cef |
| C5a | Server single-thread endpoint + card-read `markedIds`/`unreadCount` | — | AC4, AC5 | DONE | 20d0dc24 |
| C5b | Client data: api, `markCardAsRead`, `useThread`, `useThreads.markRead` | — | AC4, AC5 | DONE | b3a64653 |
| C5c | Thread pane + composer + mark-read on open | AC4, AC5 | — | DONE | afba0b96 |
| C6a | Event plumbing: dispatch `comment.created`, `subscribeCreated` for notifications | — | AC6 | DONE | a8585b51 |
| C6b | Live thread list | — | AC6 | DONE | 85387307 |
| C6c | Live open conversation + re-mark read | AC6 | — | DONE | 17b08e3b |
| C7a | Mobile list/detail with Back | AC7 | — | DONE | 935e8f1c, ce0dbe8a |
| C7b | Remove `InboxPage`, port shared coverage, retarget bell tests | AC8 | — | DONE | b65fa85a |
| C8 | After merging main: retarget the #253 typography guard and a11y e2e off the deleted page | AC8 | — | DONE | 04657d05 |
| C9 | Visible keyboard focus cue on the conversation pane (audit follow-up, #253 pattern) | AC7 | — | DONE | 8d855483 |
| C10 | Fix two integration-test fixtures that fail on Postgres (first CI run on PR #367) | AC2, AC5 | — | DONE | e24d8565 |

## Log

- 2026-12-16 Setup. ACs frozen after user confirmation. Issues #347, #348, #349 created. Facts: `requireBoardCard` excludes `column_id NULL`; unread/mention derive from `notifications` (card_id, type, read_at); no mark-read-by-card endpoint exists; `BoardProvider` wraps whole app; bell reuses InboxDetailPane/InboxNotificationItem/InboxSkeleton/inboxFormatting.
- 2026-12-16 C1 review round 1 BLOCKED: `columns` has `title` not `name`; FEATURES addition needs `expectedFeatures` in `scripts/feature-modules/git-diff.test.mjs`.
- 2026-12-16 C1 review round 2 APPROVED. Reviewed plan (verbatim):
  1. Where: new `server/src/modules/messages/` (`index.ts` router + exports, `threads-data.ts` query, `threads-schemas.ts` zod, `threads-format.ts` pure excerpt helper); add "messages" to FEATURES in `scripts/feature-modules/map.mjs` AND `expectedFeatures` in `scripts/feature-modules/git-diff.test.mjs`; mount `api.use("/workspaces/:workspaceId", messagesRouter)` in `server/src/routes.ts`. DRY: extract `formatCardKey(workspaceName, keyNumber): string | null` into `server/src/core/tracker-key.ts`, used by `card-response.ts` `buildCardResponse`.
  2. Endpoint: `GET /workspaces/:workspaceId/messages/threads?cursor&limit`, `messagesRouter.use("/messages", requireWorkspaceMember)`. zod: cursor digits → int 1..2147483647; limit digits → int 1..50 default 30; bad input → `sendValidationError` 400.
  3. Query: subquery `latest` (max(cc.id) last_id, count(*) comment_count) over card_comments inner-joined to live board cards of the workspace, grouped by card, `having max(id) < cursor`; outer joins cards, last comment, author (left), workspace, status vocabulary (st.kind='status', st.workspace_id) with fallback to columns.title; unread = EXISTS unread comment notification (mentioned/replied/commented, read_at null, source_deleted false); mentioned = EXISTS mentioned notification (any read state, source_deleted false). ORDER BY last_id DESC LIMIT limit+1 → nextCursor. Comments document max(id) ≈ latest and the unread coverage limit.
  4. Response: `{ threads: [{ cardId, key, title, status, commentCount, unread, mentioned, lastComment: { id, excerpt, createdAt, author|null } }], nextCursor }`; excerpt whitespace-collapsed, trimmed, 200 code points.
  5. Tests first: `threads-format.test.ts`, `tracker-key.test.ts` (formatCardKey), `threads-schemas.test.ts`, `routes.test.ts` (mocked data, guard, 400/200), `messages.integration.test.ts` (RUN_INTEGRATION, CI only: tracker/deleted/other-workspace excluded, order, pagination incl. exactly-limit → null, unread/mentioned per user, mentioned-then-read, deleted author, vocabulary status); manual read-only curl; `make check`, `make typecheck`, `npm run test:feature-modules`.
  Round 2 warnings applied: deleted-author + mentioned-then-read integration cases; `source_deleted=false` on mentioned; slice extra row before nextCursor + exactly-limit case; real guard in route test; run feature-module tests early.
- 2026-12-16 C1 PAUSED by user before commit (uncommitted, staged partially — re-run `git add -A` after format). Implemented per reviewed plan: `server/src/modules/messages/{index,threads-data,threads-format,threads-schemas}.ts` + tests, `formatCardKey` in `core/tracker-key.ts` used by `lib/card-response.ts`, mount in `routes.ts`, "messages" in `map.mjs` + `git-diff.test.mjs`. Verified so far: typecheck green; `make check` green; `npm run test:feature-modules` 192 pass; focused tests tracker-key 3, card-response 7, threads-format 3, threads-schemas 11, routes 8 pass; read-only probe of `listThreads` on shared DB returned correct shape (key RW-1, vocabulary status, author). Integration test is RUN_INTEGRATION-gated (CI only). Remaining for C1: re-run `make check` after biome format, commit `feat(messages): add threads endpoint (refs #349)`, mark DONE.
- 2026-12-17 C1 DONE (4a3428e4). After format: `make check`, `make typecheck`, `npm run test:feature-modules` and the 5 focused server test files green. No soft-delete column on `card_comments`. Read-only probe on shared DB (READ ONLY transaction, limit=1 walk vs independent SQL): 0 mismatches, but data has only 1 thread and no tracker/deleted cards with comments, so AC2 stays unproven until the integration test runs in CI. Branch is 44 commits behind main; merge main before the closing gate.
- 2026-12-17 C2 started. Implementation delegated via foreman to codex `gpt-6-luna` (user request), worktree `~/.foreman/worktrees/messages-349/349-c2`. Plan APPROVED by independent review (0 critical): `POST /notifications/cards/:cardId/read`, data fn in `card-read-data.ts`, `pushReadEvent` per id, shared `COMMENT_NOTIFICATION_TYPES`, mocked route test with real guard + CI-only integration test (fixture base 2420).
- Requirements carried to C5 from the C2 review: (a) client `readNotification` ignores ids outside the loaded page, so the bell's `useNotifications` instance must refresh its count after a card read; (b) clicking a notification while the thread open marks it read can make `PATCH /:id/read` return 404 and trigger client `retry()`; handle or avoid the double read.
- 2026-12-17 C2 DONE (4b739998). One worker round; foreman read the diff and ran the checks: `make check`, `make typecheck`, `npm run test:feature-modules`, focused notification and messages tests green. Integration test is CI-only. AC5 stays FAILING until C5.
- 2026-12-17 User approved local merge of C2 and asked for C3 with worker `gpt-6-luna`.
- 2026-12-17 C3 started, worker `gpt-6-luna`, task `349-c3`. Plan review round 1 BLOCKED (new files under `client/src/pages/` fail FM-RULE-1), round 2 APPROVED: page and tests in `features/messages/`, one route `messages/:cardId?`, `/inbox` redirect, nav rename with badge behavior unchanged, `Load more` included, screenshot scripts retargeted (inbox thread shot moves to the bell), robots.txt updated.
- Carried to C5 from the C3 review: the pane column needs its own sticky/internal scroll (`<main>` owns page scroll), and `FloatingChatButton` (fixed bottom-right) overlaps the right pane.
- Open product question for the user: keep or drop the notification unread badge on the Messages nav item (the bell already shows the count).
- 2026-12-17 C3 DONE (3b5e1b78). Two worker rounds (round 1 stopped before tests). Foreman read the diff and ran: 10 focused client test files, `make check` (also after commit), `make typecheck`, `npm run test:feature-modules`, all green; browser check listed thread RW-1 and opened `/messages/648`. `ui-screenshots-collab.mjs` was only syntax-checked; first real run is in CI.
- Carried to C4: the "Messages" title renders twice (app header h1 and list panel h2).
- 2026-12-17 Finding before C4: `useBoardEventStream` dispatches only `card.*` and `attachment.*` to `subscribeCardEvents`; `comment.created` only triggers the debounced board refresh. C6 must add the dispatch path in the board feature.
- 2026-12-17 C4 started. Batch run C4-C7 with worker `gpt-6-luna`.
- 2026-12-17 C4 DONE (f5853cef). One worker round; diff inside reviewed scope. On the branch: `make check` (also after commit), `make typecheck`, `npm run test:feature-modules`, 10 focused test files green. Browser check done after restarting the dev stack (stale Vite dep cache had broken the `lottie-react` import).
- Correction to the C3 evidence: `client/src/api.test.ts` pins the exact api hub keys and has been red since 3b5e1b78 (`listMessageThreads` missing); C3's focused runs did not include it. Fixed in C5 scope.
- 2026-12-17 C5 started, worker `gpt-6-luna`, task `349-c5`. Plan review round 1 BLOCKED (`/board?card=` is a dead link; the panel route is `/board/card/:cardId`), round 2 APPROVED: `GET /messages/threads/:cardId`, `ThreadPane` reusing `CommentsSection` with a `thread` variant, card-read POST returns `markedIds` + authoritative `unreadCount` (no `retry()`), local read override keyed by last comment id.
- Carried to C6 from the C5 review: under Unread a refetch removes the open thread, and realtime inserts must respect the active filter.
- 2026-12-17 C5 split into C5a/C5b/C5c (same reviewed plan): the worker stopped twice without implementing the combined brief. C5a DONE (20d0dc24), third round of task `349-c5`; `make check`, `make typecheck`, `npm run test:feature-modules`, 7 focused server test files green. `router.test.ts`, `scheduler.test.ts`, `service.test.ts` in the notifications module are fully integration-gated and run in CI only.
- 2026-12-17 C6 plan APPROVED (round 2). Key constraint: notification rows are inserted after `comment.created` is published, so unread/mention flags and the open-thread re-mark follow `notification.created`.
- 2026-12-17 C5b DONE (b3a64653), one worker round; 16 focused client test files, `make check`, `make typecheck`, `npm run test:feature-modules` green. `api.test.ts` green again.
- 2026-12-17 C5c DONE (afba0b96), one worker round; 15 focused client test files, `make check`, `make typecheck`, `npm run test:feature-modules` green; AC4 and AC5 checked in the browser.
- 2026-12-17 C6 split into C6a/C6b for the same worker-size reason. C6a started.
- 2026-12-17 C6 DONE (a8585b51, 85387307, 17b08e3b). C6b took two worker rounds (round 1 left red tests and lost in-flight results on thread switch). `make check`, `make typecheck`, `npm run test:feature-modules` and focused tests green per commit; AC6 checked in the browser.
- 2026-12-17 C7 plan APPROVED, split into C7a/C7b. Review additions: port the `InboxFilterTabs` roving-focus and tab/panel tests (only covered by `InboxPage.test.tsx`), measure overflow on `<main>`, handle shared scroll position and focus on open/Back. C7a started.
- 2026-12-17 C7a DONE (935e8f1c + fix ce0dbe8a). The browser check caught a scroll-restore bug the unit test could not see (jsdom does not clamp `scrollTop`); fixed in the second commit. C7b started.
- 2026-12-17 C7b DONE (b65fa85a), one worker round. All chunks done. Remaining before a PR: AC2 integration run (CI), merge `origin/main`, closing gate (re-verify ACs on HEAD, independent AC audit, `make test-gate`). Push and PR not authorized yet.
- 2026-12-17 Merged origin/main 32a12168 in d1cfa35a. Conflicts: `Sidebar.tsx` (kept main's Focus/rail changes, kept the badge removal) and main's #253 edits to `InboxPage` + its test (deletion wins; `lang="id"` and the read-state description live on in the bell). Two semantic conflicts found outside git: the typography guard requires `pages/InboxPage.tsx`, and the a11y e2e drives `/inbox`. Added C8 (plan approved by the reviewer, round 1).
- 2026-12-17 C8 DONE (04657d05), one worker round. `npm run test:guards` 157/157. The retargeted a11y e2e needs a seeded disposable DB and is proven only in CI. Closing gate started.
- 2026-12-17 Closing gate on ac99c57d (main 32a12168 merged):
  - `make check`, `make typecheck`, `make lint`, `make build`: OK.
  - `make test-gate`: OK. Guards 157/157, server 1859 passed / 91 skipped, client 2719/2719, feature-modules 192/192. The first run hit one CPU-time assertion in `scripts/bench.test.mjs` (untouched by this branch); it passed 3/3 alone and the full rerun on the same HEAD was green.
  - Browser smoke after the merge, non-GET requests stubbed: AC1, AC3, AC4, AC5 (one card-read POST on open), AC7 (375px, no overflow, 44px Back) hold.
  - Independent audit (fresh context, opus, read-only): AUDIT: PASS, AC1-AC8 MET, no closing keywords in commits. AC2 and the AC5 SQL were judged by reading code and tests; they have not executed against Postgres.
  - Non-blocking findings from the audit, not fixed: (1) thread `unread` excludes `source_deleted` notifications while the bell count includes them; (2) a thread read while on the Unread tab stays listed until the tab reloads; (3) `POST /notifications/cards/:cardId/read` returns 200 with `markedCount: 0` for a card outside the workspace instead of 404.
  - AC2 stays FAILING until the CI integration run is green. PR should open with `Refs #349`; switch to `Closes #349` after that run. Push and PR not authorized yet.
- 2026-12-17 User asked for the pane focus cue to be fixed before the PR. C9 plan approved by the reviewer, round 1. User approved push + draft PR (`Refs #349`) after the fix.
- 2026-12-17 C9 DONE (8d855483), one worker round. Browser at 375px: Tab to the row + Enter focuses the pane with a computed 2px solid outline; a pointer click in a fresh frame focuses it with no outline.
- 2026-12-17 PR #367 opened as draft. First CI run: integration job red on two fixtures added by this branch (unread `mentioned` rows in the filter test; made-up `card_id` values hitting the FK in the count test). Both reproduced locally against disposable Postgres/Redis containers. C10 plan approved, round 1. User approved: once CI is green, record AC2 PASS, switch the PR to `Closes #349` and mark it ready.
- 2026-12-17 C10 DONE (e24d8565), test-only, one worker round. Against disposable Postgres 16 + Redis 7: messages integration 8/8, card-read integration 2/2. Waiting for the CI run.
- 2026-12-17 CI green on d8eb7472 (all jobs, `ci-ok` pass). UI workflow: e2e 32/32 incl. the retargeted bell a11y test with no skip, and `09-notification-thread.png` was captured. AC1-AC8 PASS. PR #367 switched to `Closes #349` and marked ready for review.

## Amendments

- 2026-12-17 (user) Remove the notification unread badge from the Messages nav item; the header bell already shows the count. Lands in C4.
- 2026-12-17 (user) The "Messages" title is shown once (app header); the list panel keeps an sr-only heading. Lands in C4.
- 2026-12-17 (user) Pacing changed to batch for C4-C7: the foreman commits each chunk to `feat/messages-349` when the diff matches the reviewed scope and the tests pass. No push or PR authorized.
