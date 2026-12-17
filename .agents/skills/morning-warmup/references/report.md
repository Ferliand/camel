# Warmup Report

Write the report in the user's language. Issue titles stay as they are. Keep it short enough to read over coffee: one line per item, details only where a decision is needed.

## Template

```markdown
# Warmup YYYY-MM-DD

**main CI:** green | red — <run title, url>

## Pull requests
| PR | Title | Result |
|---|---|---|
| #371 | fix(messages): ... | commented: 1 blocking, 2 nits |
| #367 | feat(messages): ... | reviewed earlier, no new commits |
| #365 | wip: ... | draft, not reviewed |

## Triage applied
| Issue | Labels added / removed | Status | Size → route |
|---|---|---|---|
| #370 | +bug +P2 +ready | ready | S → pocketto:hotfix |

Priority changes proposed (not applied): #362 P2 → P1, because ...
Pending triage (over the 15-issue limit): #301, #298

## 1. Quick wins
- #370 <title> — S, ready. <why it is quick>

## 2. Bugs
- #369 <title> — P2, root cause known → pocketto:hotfix
- #352 <title> — P2, root cause unknown → pocketto:bug-hunting

## 3. Decisions and clarifications
- #360 <title> — needs-decision: <the exact question, with the options>
- #358 <title> — question: <what is missing>

## 4. Close as not planned
- #312 <title> — <reason>. Evidence: <merged PR, commit, removed code or duplicate #M>

## Today's plan
1. #370 → pocketto:hotfix (quick win, unblocks ...)
2. #369 → pocketto:hotfix
3. Decide #360
```

## Bucket rules

| Bucket | Include | Exclude |
|---|---|---|
| 1. Quick wins | Status `ready`, size S, no `schema` or `seam` flag, not `bug` with unknown root cause | Anything with an open question |
| 2. Bugs | Every open `bug`, sorted P1 → P3, then oldest first | Bugs already listed as quick wins (list once) |
| 3. Decisions and clarifications | `needs-decision` and `question` issues | Issues where the triage comment has already been answered; re-triage them instead |
| 4. Close as not planned | Obsolete (feature or environment gone), overtaken by merged work, duplicate, or no product benefit with a stated reason | Anything the user labelled `P1`, or that has an open PR |

Each item appears in exactly one bucket. Empty buckets say "none".

## Choosing today's plan

- A red `main` CI or a `P1` comes first.
- Then quick wins, at most two, preferring ones that unblock other issues.
- Then one bug or one size M issue, not both.
- A decision the user can make in a minute may be a plan item; name it.
- Never plan an issue with an open PR; list the PR instead.

## "No product benefit" needs a reason

Tie the reason to the product direction in `docs/pocket/rule/creative-brief.md` and the shipped feature set, for example: duplicates an existing feature, serves a view the user already rejected, or fixes code that no longer exists. Without such a reason, the issue belongs in bucket 3 as a question, not bucket 4.
