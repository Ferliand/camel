# Labels and Triage Comment

The label set is fixed. Use only the labels below. If an issue needs a label that does not exist, propose it to the user; do not create it.

## Type (one, required)

| Label | Use for |
|---|---|
| `bug` | Behaviour differs from what the product or tests promise |
| `enhancement` | New feature or a change to intended behaviour |
| `tech-debt` | Internal improvement with no user-visible change |
| `documentation` | Docs, ADRs, skills, READMEs only |
| `test` | Test coverage, flaky tests, test infrastructure |
| `performance` | Speed, memory, bundle size, build or test time |

`test` and `performance` may also act as area labels next to `bug` or `enhancement` (for example `bug,test` for a flaky test that hides a real defect).

## Area (zero or more)

| Label | Use for |
|---|---|
| `architecture` | Module boundaries, feature-module moves, data model, cross-cutting structure |
| `security` | Auth, sessions, permissions, secrets, injection, exposure |
| `infra` | Docker, deploy, CI, Redis, PostgreSQL operations, worktree tooling |
| `code` | Local code quality: duplication, oversized files, naming |

## Priority (one, required once triaged)

`P1`, `P2`, `P3`. Rules are in [`rubric.md`](rubric.md#priority). They apply to all issue types.

## Workflow and status

| Label | Meaning |
|---|---|
| `ready` | Status `ready`: every applicable check passes; size and route are known |
| `question` | Status `needs-info`: the issue cannot proceed until someone answers the triage comment |
| `needs-decision` | Status `needs-decision`: waits on a product or architecture decision named in the triage comment |
| `blocked` | Status `blocked`: waits on another issue, PR or external change named in the triage comment |
| `epic` | Multi-item initiative; split into sub-issues |
| `pocket-plan` | Tracked through the Pocket pipeline (pitching, grinding, planning). Add when the route is L |
| `good first issue` | Size S, ready, no `schema`, `seam` or `realtime` flag |
| `help wanted` | Ready and the user wants outside help |

## Resolution (never close on your own)

| Label | Meaning |
|---|---|
| `duplicate` | Same AC as another issue; name it in the comment |
| `invalid` | Not a real problem, or cannot be reproduced after asking |
| `wontfix` | Valid but rejected by a product decision |

Adding a resolution label is a proposal. Closing the issue needs its own confirmation.

## Triage comment

Post one comment per triage pass. Start it with the marker line so later passes can find and supersede it. Write it in English. Omit sections that do not apply.

```markdown
<!-- camel-triage -->
**Triage** (YYYY-MM-DD)

- **Status:** needs-info | ready | needs-decision | blocked by #M
- **Priority:** P2 — <one-line reason>
- **Size / route:** M → `pocketto:hotfix-in-loop`
- **Flags:** schema, ui

**Code touched** (verified on `main` @ <short sha>)
- `server/src/modules/inbox/routes.ts`
- `client/src/features/inbox/InboxPanel.tsx`

**Missing before work starts**
- [ ] Expected behaviour when the thread has no replies
- [ ] Which hostname reproduced the 500

**Proposed acceptance criteria** (confirm or edit)
- [ ] Given ..., when ..., then ...
- [ ] Given ..., when ..., then ...

**Notes**
- Related: #M. Overlaps with ...
```

Rules for the comment:

- Find an earlier triage comment with `gh issue view N --json comments --jq ".comments[] | select(.author.login == \"$(gh api user --jq .login)\" and (.body | startswith(\"<!-- camel-triage -->\"))) | .url"`. If one exists, post a new comment that says what changed instead of repeating unchanged sections. Always repeat the four header lines (`Status`, `Priority`, `Size / route`, `Flags`), even when unchanged, so the latest triage comment alone is complete.
- Use `#M` for issue links and backticks for paths, roles and code. Never write a bare `@name`.
- Keep it short enough to read in a minute. Details belong in the spec, not the triage comment.
