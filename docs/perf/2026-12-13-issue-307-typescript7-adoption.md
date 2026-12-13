# TypeScript 7 adoption comparison · issue #307

## Decision

Adopt TypeScript 7.0.2 as the default compiler. All six compiler workloads passed the pre-registered rule. All 75 timed trials exited 0, and the server build emitted identical paths and bytes in all five pairs.

This compares the full default change. Arm A is main at b6fd46f9, which uses TypeScript 5.9.3 and one client program. Arm B is this branch's split client configuration compiled by 7.0.2. The split config only pays off with 7.0.2. On 5.9.3 it costs 56–83% more client CPU (arm C below). A rollback must therefore restore the old single client config together with the 5.9.3 compiler.

Peak single-process RSS rose in three workloads:

| Workload | Peak RSS (MiB) |
|---|---|
| server cold | 604 → 828 |
| server build | 690 → 838 |
| client build | 736 → 958 |

The concurrent memory check lives in the compatibility record for AC1.

## Pre-registered rule

This rule was written before the timed run. A workload passes only if all five paired CPU savings, 100 × (A − B) / A, are positive and their median is at least 20%. The #304 memory and load prong is not used. Adoption requires all six workloads to pass. That is stricter than #304, which judges each named workload on its own. If any workload failed, the default would not change and the user would decide.

## Paired results

CPU is user plus system time from BSD `time -l` and includes waited-for children. Wall time is measured with hrtime. Peak is the largest single process, not the aggregate of a process tree. Load is the one-minute average when a trial starts. Columns show the median for A / B.

| Project | Mode | CPU s A/B | Wall s A/B | Peak MiB A/B | Load A/B | Paired CPU savings (%) | Median | Verdict |
|---|---|---|---|---|---|---|---|---|
| server | cold | 10.41 / 4.05 | 4.94 / 1.34 | 603.63 / 827.59 | 3.25 / 3.68 | 58.5, 63.7, 60.2, 62.0, 50.1 | 60.23% | pass |
| server | warm | 2.53 / 0.78 | 1.21 / 0.35 | 372.67 / 253.19 | 2.54 / 2.30 | 70.9, 71.8, 67.9, 72.7, 68.4 | 70.88% | pass |
| server | build | 10.29 / 4.26 | 4.15 / 1.24 | 689.92 / 838.19 | 2.51 / 2.70 | 55.4, 57.8, 65.7, 57.2, 57.8 | 57.76% | pass |
| client | cold | 13.29 / 5.38 | 5.83 / 1.51 | 714.91 / 704.53 | 3.45 / 3.19 | 58.7, 64.8, 68.9, 59.2, 56.8 | 59.23% | pass |
| client | warm | 3.26 / 1.80 | 1.60 / 0.61 | 520.94 / 347.25 | 2.91 / 3.22 | 46.5, 43.9, 45.3, 40.8, 45.7 | 45.26% | pass |
| client | build | 13.24 / 4.94 | 5.92 / 1.22 | 735.98 / 957.73 | 2.83 / 3.52 | 62.7, 65.1, 65.0, 62.1, 61.0 | 62.69% | pass |

Output correctness:
- **Server build:** all five pairs produced identical relative paths and bytes for 345 emitted files.
- **Compiler inputs:** the sorted `src/` inputs from `--listFilesOnly` were equal across arms, 345 for server and 749 for client. For the split client, these are the union of the app and test programs.
- **Build info:** the expected client build-info files appeared after each build: `tsconfig.tsbuildinfo` for A, and `tsconfig.app.tsbuildinfo` plus `tsconfig.test.tsbuildinfo` for B and C. No stray build info appeared elsewhere.
- **Load gate:** the idle baseline was 2.67. No trial started above the gate of baseline + 1.5.

### Separating compiler and config effects (informational)

Arm C uses this branch's split client config with 5.9.3. It does not affect the decision. A large A→C increase means the split itself costs CPU. A large C→B saving means the compiler is the source of the gain. B's client build includes any parallel project building TypeScript 7 does by default with `tsc -b`.

| Mode | CPU s A/C/B | Wall s A/C/B | Peak MiB A/C/B | Median CPU saving A→C | Median CPU saving C→B |
|---|---|---|---|---|---|
| cold | 13.29 / 23.71 / 5.38 | 5.83 / 10.11 / 1.51 | 714.91 / 705.80 / 704.53 | -73.91% | 77.18% |
| warm | 3.26 / 5.93 / 1.80 | 1.60 / 2.46 / 0.61 | 520.94 / 497.17 / 347.25 | -83.18% | 69.80% |
| build | 13.24 / 20.69 / 4.94 | 5.92 / 8.76 / 1.22 | 735.98 / 905.73 / 957.73 | -56.39% | 77.23% |

Two programs re-check the app files that tests import. TypeScript 7 absorbs that cost and still saves 45–63% against the old default. Client warm checks saved the least, at a 45.26% median.

## Limits

- Only the compiler step is measured. Vite bundling, Vitest and editor latency are excluded.
- Peak RSS is per process, so it cannot show aggregate memory under concurrent builds. That check belongs to AC1.
- One host and one run under ordinary background load. The OS page cache was not purged. Arm order rotated per pair (ABC, BCA, CAB, ACB, BAC; server AB/BA) so that no arm always runs first.

## Environment

- macOS 27.0.1 on an Apple A18 Pro with six cores and 8 GiB of RAM.
- Node 22.23.4 and npm 10.9.9.
- A used TypeScript 5.9.3 installed from main's committed lockfile, SHA-256 `ced9b834a8857e9c01be8df3874580e9da0eeb489afe5729fe7622b570b34a91` (the same file #304 measured). The SHA-256 the driver recorded for A, `b4eaadf2953ee52ebca870f3f43ea0c38c82c3041ef2a792f23d3166c86df149`, is that lockfile after `make wt-new` ran npm 10. npm 10 rewrote only the `dev`, `devOptional` and `peer` flags and changed no `version` or `resolved` entry.
- B and C used the branch lockfile at 43cfe1bd, SHA-256 `ed5a08404d3213089d3e492b35c64d3c6a14c18f4d66cef48c65336f370b189b`. That lockfile adds the `typescript-5` guard alias and an explicit client `@types/node`. Both peers resolve `@types/node` 22.19.21 and workspace `typescript` 5.9.3.
- B's TypeScript 7.0.2 came from an isolated install outside both checkouts.

## Replay

1. Create a baseline peer from main with `make wt-new SLUG=<base> BRANCH=<branch>` and check out the candidate commit in a second worktree.
2. Install the candidate compiler outside both checkouts with `npm install --prefix "$DIR/ts7" --ignore-scripts --no-audit --no-fund typescript@7.0.2`.
3. From the candidate root, run the [driver](2026-12-13-issue-307-bench.mjs):

```sh
BENCH_A=/abs/base BENCH_B=/abs/candidate BENCH_TS7="$DIR/ts7/node_modules/.bin/tsc" \
BENCH_OUT="$DIR/bench" node docs/perf/2026-12-13-issue-307-bench.mjs
node docs/perf/2026-12-13-issue-307-bench.mjs report "$DIR/bench/results.json"
```

4. Before the timed run, use `BENCH_DRY=1` for a one-pair validation pass with a separate `BENCH_OUT`.

The driver works as follows:
- **Configs:** every compiler call uses the real config in its real directory. Only the check build-info files and the server `--outDir` point outside the repository.
- **Cold and warm:** cold checks delete their private build info first. Warm checks require it to exist.
- **Client builds:** each build deletes `client/tsconfig*.tsbuildinfo` first, then asserts the expected files appear.
- **Load gate:** the driver takes a median baseline from twelve samples, five seconds apart. Before each trial it waits until load is at or below baseline + 1.5, for at most three minutes, and flags any trial that starts above it. It sleeps ten seconds after each trial.
