# Development performance decisions for [#304](https://github.com/rfxlamia/camel/issues/304)

Keep the shorter pre-push, incremental standalone checks and Node for four pure suites. Prioritize TypeScript 7 for follow-up. It reduced compiler CPU even on cold builds and edited caches are not required to see a gain. Establish compatibility before changing project dependencies.

## Nine candidates

The [baseline](2026-12-13-issue-304-baseline.md) identifies costs. Each linked experiment records its own control, versions, commands and trade-offs. Use the median of five paired (A − B) / A differences. Require five positive CPU results and at least 20% median savings on the named workload, or at least 20% lower memory or load with at most 10% longer makespan. Correctness is required. Do not add percentages across different workloads.

| Candidate | Decision | Evidence and boundary |
|---|---|---|
| [Incremental TypeScript](2026-12-13-issue-304-incremental.md) | Adopt | Standalone typecheck only. Warm server/client CPU fell 72.1% / 74.0% and leaf edits saved 71.2% / 73.3%. Shared edits cost 6.5% more on server and saved 6.8% on client. No cold win established. Separate workspace caches from build metadata. |
| [TypeScript 7](2026-12-13-issue-304-typescript7.md) | Defer | First migration priority. Server/client compiler build CPU fell 59.3% / 72.0%. All 353 server outputs matched. The client needed explicit Node types to clear 13 diagnostics. Ambient declarations changed. Check runtime, tooling and memory before switching. |
| [Turborepo](2026-12-13-issue-304-turbo.md) | Defer | Local server build hits saved 99.13% CPU and concurrent hits saved 99.09%. Cold and edited misses cost more. Test invalidation and simultaneous writers before trusting restored outputs. |
| Vitest changed selection | Reject | Keep explicit file selection. The same five assertions took more CPU in every changed run. Broken imports after deletion or rename returned success with zero selected tests. |
| [Test environment](2026-12-13-issue-304-vitest.md) | Adopt | Node saved 72.01% CPU on 36 assertions across four pure files. Keep jsdom elsewhere. No full-suite gain established. |
| [Vite 8 and Rolldown](2026-12-13-issue-304-rolldown.md) | Defer | Bundler CPU fell 81.46% with the React plugin upgrade. Initial gzip JS requested per tested public route rose from 550,726 to 811,486 bytes. Revisit chunking first. |
| [Oxlint](2026-12-13-issue-304-oxlint.md) | Defer | Biome passed. Oxlint failed with 46 findings and a median peak of 381.75 versus 63.91 MiB. The timing cannot demonstrate equivalent savings. Keep formatting and import organization. |
| Shared scheduling | Reject | Reject a blanket single slot for mixed short jobs. Median paired CPU fell only 6.48% while makespan grew 37.48%. Keep the existing full-suite lock and one Vitest worker. [Two workers](2026-12-13-issue-304-vitest.md) increased CPU on every pair. |
| Remote execution | Defer | Unmeasured. No authorized experiment runner was identified. No savings assumed. |

Separately, [removing the duplicate pre-push typecheck](2026-12-13-issue-304-prepush.md) saved 37.05% median paired CPU. Keep SHA validation, lint and both compiling builds. The measurement predates the Make wrappers. A failed server build can still write output. Rebuild after fixing errors.

## Selection and scheduling measurements

Both linked worktrees used 29578d6b on macOS arm64, Apple A18 Pro, 8 GiB, Node 22.23.4, npm 10.9.9, Vitest 4.1.10 and Biome 2.5.0. Compare lockfiles, Vitest manifests and test bytes first. Keep ordinary background activity. Warm A and B once per comparison and alternate AB five times. Fixed order can favor B.

- Select A runs an explicit path and B uses changed selection. In a clean peer append a newline to the tracked test file before warm-up and restore the original bytes after all pairs. From the root run the commands below with a unique absolute JSON path for each invocation. The direct workspace commands isolate selection from the Make wrapper. Require exactly that file and the same five passing full assertion names on every run.
- Slots A runs two jobs concurrently, B runs lint then the test. Use the clean peer for the explicit test and the primary worktree for lint. Verify both exit zero and compare the same assertions. This tests concurrency limits without adding a queue. It does not estimate heavy build contention, priority changes or machine-wide scheduling.

```sh
npm run test --workspace=client -- src/features/focus/focusDuration.test.ts --reporter=json --outputFile="$report"
npm run test --workspace=client -- --changed=HEAD --reporter=json --outputFile="$report"
make lint
```

Use runStep, bsdTimeWrap and psGroupRss from scripts/bench/run.mjs with separate logs. Call runBatch from scripts/bench/peers.mjs with one test lane for selection and [lint, test] for slots, interleave true only for one slot. CPU sums user and system across jobs. Wall is batch makespan including waiting. Peak is the largest single-process BSD time RSS, which cannot establish concurrent aggregate savings. Load is loadNow before the batch.

| Pair | CPU s A/B | Wall ms A/B | Peak MiB A/B | Load A/B |
|---|---:|---:|---:|---:|
| select 1 | 0.36 / 4.10 | 367.38 / 1929.73 | 96.62 / 269.91 | 2.02 / 2.02 |
| select 2 | 0.37 / 4.23 | 375.74 / 2033.76 | 96.58 / 270.45 | 2.02 / 2.02 |
| select 3 | 0.38 / 4.27 | 382.35 / 2032.37 | 96.64 / 283.06 | 2.18 / 2.18 |
| select 4 | 0.43 / 4.91 | 429.86 / 2378.47 | 96.69 / 319.45 | 2.18 / 2.18 |
| select 5 | 0.39 / 4.43 | 398.45 / 2118.28 | 96.50 / 291.31 | 2.24 / 2.24 |
| slots 1 | 3.75 / 3.66 | 820.25 / 1281.90 | 107.05 / 105.94 | 3.34 / 3.34 |
| slots 2 | 3.89 / 3.61 | 965.67 / 1283.96 | 107.69 / 97.08 | 3.34 / 3.34 |
| slots 3 | 3.86 / 3.61 | 881.29 / 1211.62 | 97.23 / 96.94 | 3.32 / 3.32 |
| slots 4 | 3.92 / 3.58 | 955.17 / 1197.42 | 106.45 / 96.64 | 3.32 / 3.32 |
| slots 5 | 3.82 / 3.60 | 835.13 / 1328.16 | 97.11 / 96.80 | 3.32 / 5.13 |

Median explicit versus changed CPU was 0.38 versus 4.27 seconds. Median elapsed was 382 versus 2,034 ms. Two slots versus one consumed 3.86 versus 3.61 CPU seconds with median makespans of 881 versus 1,282 ms. Paired percentages use individual trials, so they can differ from ratios of column medians.

### Selection failure replay

Use a disposable Git repository with the same node_modules linked at its root and ignored. Set package.json to `{"type":"module","scripts":{"test":"vitest run"}}`. Commit the following files as a baseline. Each test imports test and expect from vitest.

| File | Contents |
|---|---|
| shared/x.ts | `export const x=1` |
| feature/index.ts | `export {x} from '../shared/x'` |
| cross.test.ts | `import {x} from './feature/index'; test('cross',()=>expect(x).toBe(1))` |
| fixture.txt | `ok` |
| disk.test.ts | `import {readFileSync} from 'node:fs'; test('disk',()=>expect(readFileSync('fixture.txt','utf8').trim()).toBe('ok'))` |
| vitest.config.ts | `export default {test:{maxWorkers:1}}` |

Run `npm run test -- --reporter=json --outputFile="$report"` with the report outside the fixture. Both assertions pass. For each independent edit run `npm run test -- --changed=HEAD --reporter=json --outputFile="$report"`. Restore the fixture between probes.

| Independent edit | Expected coverage | Observed |
|---|---|---|
| Append newline to shared/x.ts | cross | cross passed |
| Append newline to fixture.txt | disk | Exit 0, zero tests |
| Append newline to vitest.config.ts | both | Exit 0, zero tests |
| Delete shared/x.ts | cross import failure | Exit 0, zero tests |
| git mv shared/x.ts shared/y.ts without repairing imports | cross import failure | Exit 0, zero tests |

For the final two probes, `npm run test -- cross.test.ts` exited 1 as expected. None of the empty selections contributed timings. Keep `make test-focused` for known files and `make test-gate` before a PR.

## Remote prerequisites

At review time the linked environment inventory was empty. The repository workflows use ubuntu-latest for CI. The Makefile, scripts and workflows did not identify an authorized remote execution service for local changes. No source was uploaded and no infrastructure was provisioned. Hosted CI alone cannot verify an uncommitted worktree snapshot.

Before a pilot, identify an approved host, budget and transfer policy. Isolate each checkout, exclude secrets, preserve uncommitted edits and deletions, and verify source hashes. Compare five paired local and remote jobs including queue, upload, dependency setup, execution and download. Record bytes, end-to-end time, local CPU and RSS, cost, exit status, diagnostics and output hashes. Keep local execution available on failure.

## Delivery scope

The diff from c658b33b through 29578d6b changes four test files under client/src and no server/src files. The workspace manifests change only standalone typecheck commands. CI workflows and package-lock.json are unchanged. No remote service, scheduler daemon or experimental dependency is required. Verify with `git diff --stat c658b33b..HEAD` and `git diff c658b33b..HEAD -- client/src server/src client/package.json server/package.json package-lock.json .github/workflows`.

## Migration follow-ups

1. [TypeScript 7 compatibility and migration](https://github.com/rfxlamia/camel/issues/307) covers ambient types, runtime verification and worker limits.
2. [Local Turbo server build pilot](https://github.com/rfxlamia/camel/issues/308) covers invalidation and isolated rollback to an uncached build.
3. [Vite 8 startup budget](https://github.com/rfxlamia/camel/issues/309) covers chunk loading and route verification.
4. [Oxlint rule parity](https://github.com/rfxlamia/camel/issues/310) covers diagnostic differences and memory use.

Each follow-up includes its measured baseline, acceptance checks and rollback. No migration is part of the delivery branch.
