# PR Review Brief and Comment Format

## Reviewer subagent brief

Dispatch one subagent per PR with `model: sonnet`. Fill in the placeholders and send the brief as the prompt.

```text
Review pull request #<N> in rfxlamia/camel at head <headRefOid>. You are read-only:
never comment, push, approve, edit files or switch the caller's branch.

Get the change:
  gh pr view <N> --json title,body,baseRefName,headRefOid,files,closingIssuesReferences
  gh pr diff <N>
  gh pr checks <N>
  git fetch -q origin pull/<N>/head   # read files at the head with: git show <headRefOid>:<path>

Read AGENTS.md at the PR head first; its rules are the review standard.

Check, in this order:
1. Correctness: logic errors, unhandled cases, races, broken error paths, missing
   optimistic-lock (version / 409) handling on card writes.
2. Project rules: zod validation via server/src/validators/http.ts, recordActivity on
   every mutation, .js imports on the server, feature-module boundaries, the
   board/tracker seam, the 300-line cap on new TypeScript files.
3. Tests: new behaviour has a test; no test was weakened to pass.
4. Linked issue: each acceptance criterion of a "Closes #M" issue is covered or the
   body says why not.
5. PR hygiene: a PR that changes any non-test file under client/src/ embeds at least
   one screenshot in its body; failing CI checks; more than 20 files.

Report only problems you can point to. For each finding give: severity
(blocking | should-fix | nit), file:line at the head, the problem, a concrete failure
scenario, and a suggested fix. Report security issues separately and do not quote
secrets. If you find nothing, say so. No praise, no summary of the diff.
```

## Verifying findings

Before posting, the main agent opens every cited `file:line` at the head SHA (`git show <sha>:<path>`) and keeps a finding only when:

- the code at that line matches the description;
- the failure scenario is reachable from a real caller, not only in theory;
- it is not already handled elsewhere in the diff.

Downgrade a `blocking` finding you cannot reproduce to `should-fix` with "unverified" in the text, or drop it. Keep at most 10 findings; merge duplicates.

## Comment format

Write the body to a file in the session scratchpad and post it with `gh pr comment N --body-file <file>`.

```markdown
<!-- camel-warmup sha=<headRefOid> -->
**Warmup review** (YYYY-MM-DD, head `<short sha>`)

**Verdict:** no blocking findings | <k> blocking finding(s)
**CI:** passing | failing: <check name> | pending

**Findings**
1. **blocking** `server/src/modules/cards/routes.ts:142` — <problem>. Fails when <scenario>. Fix: <suggestion>.
2. **should-fix** `client/src/features/board/Column.tsx:88` — ...
3. **nit** ...

**Linked issue**
- #M AC2 not covered: <which criterion and why>

**PR hygiene**
- Touches `client/src/` but the body has no screenshot.
```

Rules:

- Omit empty sections. With no findings, the body is the marker, the header line, the verdict and CI.
- Never write a bare `@name`. Use backticks for paths, roles and code.
- Security concerns appear only as "security concern, details shared with the maintainer"; give the details to the user in the session.
- The verdict is advice. Never use `gh pr review --approve` or `--request-changes`.
