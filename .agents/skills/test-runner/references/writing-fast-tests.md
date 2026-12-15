# Writing fast tests

Lessons from #317 (PR #320), which cut `test:server` from 65.8 s to 40.1 s and `test:client` from 215.7 s to 97.3 s without weakening any test. A suite runs with one worker and per-file isolation, so **every test file pays its own environment setup and its own import graph**. Most of the time went to import and environment setup, not to the assertions. Read this before adding or restructuring test files.

## Checklist for a new test file

1. Pick the lightest environment that the assertions need.
2. Import the narrowest module that holds the code under test.
3. Mock heavy collaborators at the module boundary.
4. Keep DB, Redis and live-provider tests in gated `*.integration.test.ts` files.
5. Use fake timers. Never sleep or wait on wall-clock time.
6. Make the result independent of machine load, file order and other tests.
7. Run it with `make test-focused` and check its duration in the report.

## Environment

Client files run on happy-dom by default.

- A file that renders nothing, such as reducers, formatters, query-key builders or API clients with a mocked `fetch`, starts with `// @vitest-environment node`. In #317, 56 client files needed no DOM at all.
- Pin `// @vitest-environment jsdom` only for behaviour happy-dom lacks: CSS colour parsing, `<dialog>`, caret geometry or jsdom storage. Before you pin, check whether the assertion really depends on jsdom.
- Environment setup was 64.8 s of the old client run and is 20.6 s now. Each unneeded DOM environment adds to it again.

## Imports

Import cost is paid once per file, and it often costs more than the tests in that file.

- Import the leaf module under test, not a feature barrel. `features/<f>/index.ts` re-exports UI components, so importing it pulls in React, the component tree and their libraries.
- Code that only needs request functions or types goes through the transport entry `features/<f>/api.ts`. That entry re-exports only pure leaves with no runtime imports. `client/src/api.ts` switched from barrels to these entries in C5d. That one change saved about 25 s per client run.
- In a transport entry, re-export pure `.ts` leaves only. `scripts/feature-modules/transport-entry.mjs` rejects anything else.
- Check heavy imports with `make test-profile WORKSPACE=client`. The "slowest imports" section shows which modules a file drags in.

## Mocks and the dependency optimizer

- Mock heavy collaborators with `vi.mock` at the top level, at the boundary your code calls: a DB pool, an LLM client or a chart library. Mock that boundary, not the internals.
- Never add a package that any test mocks to `client/vitest.optimizer-include.mjs`. A pre-bundled package ignores the mock factory. `scripts/client-deps-optimizer.test.mjs` enforces this.
- Packages whose chain resolves Node entries break under the optimizer. `react-markdown` is one: `debug` calls `util.deprecate` and `vfile` calls `process.cwd`. Leave such a package out of the list.
- Widening the optimizer list made the suite slower in #317 (C5c: 132.8 s vs 122.6 s). Add an entry only after a measured gain.

## Server integration tests

- A test that needs PostgreSQL, Redis or a live provider goes in a `*.integration.test.ts` file. Gate the whole file with `RUN_INTEGRATION=1`, or with `RUN_LLM_IT=1` for live LLM calls. Do not mix it into a unit file.
- A skipped file still pays its import cost if Vitest collects it. That is why the default run excludes fully gated files through `scripts/gated-integration-tests.mjs`. Before #317, those 82 files cost about 20 s of import per run.
- Keep integration helpers in `*.support.ts`, `*.scenarios.ts` or `*.integration.*.ts` files that only integration tests import. Unit tests that import them pull in the DB layer.
- For route validation, mount the router on a small Express app with mocked auth and DB, as `ticket-intake/routes.validation.test.ts` does. Do not import the whole `src/routes.ts` unless the test checks mount order or composed middleware. A file that imports `routes.ts` pays about 350 ms of import.

## Time and determinism

- Use `vi.useFakeTimers()` and `vi.advanceTimersByTimeAsync()` for timeouts, retries, debounce and backoff. A test that really waits 3 s costs 3 s on every run. `webSearch.test.ts` and `timeout.test.ts` are the slowest server bodies today (#321).
- Never use `setTimeout` sleeps or poll loops to wait for a state. Await the promise, use `findBy*`, or use `waitFor` with a condition.
- Do not depend on load, the order of test files, a fixed port or state left by another test. Flakes from #317 appeared only when the machine was busy: focus timing in `MyWorkDetailSheet`, and route validation returning 404 instead of 400. Reset module state in `beforeEach` and keep each test's data local.

## Speeding up tests without weakening them

An optimization must keep the same tests and the same coverage:

- The test inventory (file, name, status) must stay identical. Every added or removed test needs a stated reason.
- Compare coverage location by location before and after. Any covered → uncovered change needs explicit approval.
- Do not raise `maxWorkers`, set global `isolate: false`, skip tests or delete assertions to gain speed.
- Measure with alternating runs of the change and a control in the same session, with the machine idle, and compare total duration (`make bench … PEERS=<control worktree> INTERLEAVE=1`). A smaller phase alone does not prove a gain: in C5c the import phase dropped but total time rose.

## Smells to catch in review

| Smell | Cost | Fix |
|---|---|---|
| A pure logic test on happy-dom or jsdom | Environment setup per file | `// @vitest-environment node` |
| `import { x } from "../features/<f>"` in non-UI code | Pulls in the UI tree | Import the leaf, or `features/<f>/api.ts` for transport |
| A unit test importing `src/routes.ts` | About 350 ms of import | Mount the one router you test |
| A DB-backed test in a unit file | Runs or fails without isolation, slows everyone | Gated `*.integration.test.ts` |
| `await new Promise(r => setTimeout(r, n))` | n ms on every run, and flaky | Fake timers or await the real signal |
| A mocked package added to the optimizer list | Silently ignored mock | Keep it out of the list |
