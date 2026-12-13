# React 19 migration verification

[Issue #122](https://github.com/rfxlamia/camel/issues/122) covers the Camel client. The [React 18 baseline](https://github.com/rfxlamia/camel/actions/runs/49067435773) at `e69f70ee` passed 2,354 tests in 232 client files on Node 22. The migration adds one StrictMode composer test.

## Compatibility decisions

- React 19 refs can contain null until mount and after unmount. The targeted `refobject-defaults` transform preserves the existing runtime checks.
- The old Assistant UI runtime lost typed text under StrictMode. Updating tap alone caused repeated snapshot updates. The lockfile now resolves the compatible Assistant UI family together. Check both text entry and submission when updating it.
- My Work passes a boolean to `inert` while stale. Restoring keyboard focus after menu removal keeps Escape on the trigger without stealing focus on outside clicks.
- Tracker conflict tests hold the first write until the second choice is queued. An immediate rejection can roll the status back before the optimistic state renders. The tests still require the refreshed version on recovery and the original version if refresh fails.
- Agent history loads in an effect after the panel appears. Verify both saved messages together.

## Reproduce the comparison

Use the Node major in `.nvmrc`. Run from the worktree root.

```sh
npm ci
npm ls --all
npm run lint
npm run typecheck
npm run build
node scripts/react-migration-smoke.mjs client/dist
npm run test:coverage --workspace=client -- --maxWorkers=2 --silent=false --reporter=verbose
```

For development StrictMode, use the worktree client URL as the smoke script argument. The script uses Playwright Chromium and intercepts workspace traffic. It checks optimistic drag before acknowledgement, a separate realtime refresh, tracker navigation, responsive chart sizing and a single chat submission with partial and final text. It does not exercise authentication, a live event transport or a model provider.

Compare `client/coverage/coverage-summary.json` and `lcov.info` with baseline artifact `16656134970` by relative source path. Check covered counts and denominators as well as percentages. The React 18 run covered 10,772/12,087 lines, 11,920/13,708 statements, 3,325/3,858 functions and 8,119/9,915 branches.

Run `make test-gate` once at the pre-PR gate. The default suite excludes opt-in live integration checks.
