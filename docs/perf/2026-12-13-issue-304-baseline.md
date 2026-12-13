# Development workload baseline · 13 December 2026

Issue [#304](https://github.com/rfxlamia/camel/issues/304) · AC5 · Local macOS measurements

The default test suite took **306.53 s** at the median. A warm pre-push took **40.52 s** without network transfer. Its standalone typecheck consumed **31.32 CPU s**. This is the cost to investigate in C3. It does not establish how much work a safe change can remove.

## One and two worktrees

Each worktree ran the server typecheck against identical source, compiler configuration and lockfile. A is the peer and B is the current checkout. The paired run followed the single run. Each batch started both jobs together. The clock includes process launch and ends when both finish, before Git checks.

| Worktrees | Jobs per batch | Batch seconds | Jobs per minute | Batch seconds in order |
|---|---|---|---|---|
| 1 | 1 | 6.81 (6.68–7.99) | 8.81 (7.51–8.98) | 6.81, 6.68, 7.99 |
| 2 | 2 | 10.05 (9.79–12.12) | 11.94 (9.90–12.26) | 12.12, 9.79, 10.05 |

At the medians, parallel throughput was **1.35×** single-job throughput. Two sequential jobs would take an estimated 13.62 s at the single-job median. That estimate is not a measured serial batch. These three batches describe contention under the observed workload. No adoption decision follows from them.

## Measured costs

Each cell shows the median and observed range of three successful trials. CPU is user plus system time computed for each trial before aggregation. CPU can exceed elapsed time on multiple cores. Load is the host one-minute average. Pair A and pair B show individual jobs within each parallel batch.

| Scenario | Mode | Wall s | CPU s | User s | Sys s | Peak MiB | Group MiB | Load in | Load out |
|---|---|---|---|---|---|---|---|---|---|
| lint | warm | 0.65 (0.64–0.66) | 2.73 (2.71–2.77) | 2.54 (2.52–2.57) | 0.19 (0.19–0.20) | 64 (64–65) | 167 (166–168) | 4.97 (4.97–4.97) | 4.97 (4.97–4.97) |
| check | warm | 2.33 (2.19–2.35) | 5.15 (5.10–5.18) | 4.67 (4.60–4.70) | 0.48 (0.48–0.50) | 130 (129–132) | 195 (188–196) | 4.81 (4.51–4.81) | 4.51 (4.51–4.81) |
| typecheck:client | warm | 8.69 (7.38–8.74) | 17.02 (16.40–17.13) | 16.19 (15.74–16.40) | 0.73 (0.66–0.83) | 716 (700–720) | 752 (734–768) | 5.34 (4.20–5.38) | 5.38 (5.34–5.89) |
| build:server-tsc | warm | 5.46 (5.28–6.32) | 12.55 (12.31–14.14) | 12.09 (11.86–13.49) | 0.46 (0.45–0.65) | 594 (568–704) | 644 (597–745) | 5.49 (5.45–5.58) | 5.45 (5.45–5.49) |
| build:client-tsc | warm | 8.15 (7.72–9.72) | 17.07 (16.24–17.63) | 16.22 (15.58–16.71) | 0.85 (0.66–0.92) | 676 (527–688) | 719 (566–732) | 6.43 (6.26–6.96) | 6.64 (6.43–6.96) |
| build:client-vite | warm | 6.79 (6.41–6.92) | 12.93 (12.72–12.96) | 11.27 (11.21–11.39) | 1.57 (1.51–1.66) | 852 (805–859) | 914 (873–928) | 6.07 (5.91–6.17) | 6.07 (5.91–6.23) |
| test:focused-server | warm | 0.43 (0.43–0.48) | 0.45 (0.44–0.51) | 0.39 (0.38–0.44) | 0.06 (0.06–0.07) | 97 (97–98) | 156 (147–166) | 6.23 (6.23–6.23) | 6.23 (5.97–6.23) |
| test:focused-client | warm | 0.86 (0.82–0.89) | 1.18 (1.10–1.20) | 1.02 (0.96–1.05) | 0.15 (0.14–0.16) | 174 (172–175) | 352 (347–363) | 5.97 (5.97–5.97) | 5.97 (5.97–5.97) |
| prepush | warm | 40.52 (38.77–47.08) | 81.93 (78.23–88.39) | 76.83 (73.38–81.91) | 5.10 (4.85–6.48) | 851 (834–857) | 936 (889–963) | 7.44 (5.75–7.59) | 7.59 (5.75–8.76) |
| typecheck:server | warm | 6.81 (6.68–7.99) | 14.90 (14.85–15.46) | 14.16 (14.10–14.65) | 0.75 (0.74–0.81) | 713 (695–724) | 755 (740–768) | 7.75 (7.37–8.62) | 7.37 (7.26–7.75) |
| typecheck:server | pair A | 10.05 (9.79–12.05) | 17.75 (16.52–20.25) | 16.76 (15.73–19.01) | 0.99 (0.79–1.24) | 614 (451–674) | 636 (485–704) | 7.58 (6.47–8.83) | 8.45 (7.58–8.83) |
| typecheck:server | pair B | 10.00 (9.70–12.11) | 16.70 (16.61–20.12) | 15.90 (15.81–18.89) | 0.80 (0.80–1.23) | 454 (442–628) | 490 (485–673) | 7.58 (6.47–8.83) | 8.45 (7.58–8.83) |
| build:server-tsc | cold | 7.16 (6.24–7.28) | 15.39 (13.94–15.56) | 14.64 (13.35–14.80) | 0.75 (0.59–0.76) | 713 (679–747) | 756 (709–780) | 8.00 (8.00–8.17) | 8.00 (7.87–8.00) |
| build:client-tsc | cold | 7.48 (7.27–8.10) | 16.86 (16.52–16.88) | 16.22 (15.93–16.24) | 0.62 (0.59–0.66) | 708 (699–717) | 740 (740–761) | 7.56 (7.03–7.87) | 7.03 (6.86–7.56) |
| build:client-vite | cold | 7.04 (6.81–7.19) | 13.10 (12.71–13.15) | 11.45 (11.30–11.48) | 1.65 (1.41–1.67) | 805 (798–914) | 937 (898–1016) | 6.44 (6.00–6.86) | 6.32 (6.00–6.44) |
| prepush | cold | 35.16 (34.01–40.75) | 75.87 (74.67–81.21) | 71.92 (70.61–76.28) | 4.06 (3.95–4.93) | 1031 (1000–1059) | 1166 (1165–1288) | 5.89 (5.63–5.94) | 5.63 (5.39–5.94) |
| test:full | warm | 306.53 (303.61–343.28) | 424.88 (423.56–458.70) | 376.31 (375.75–402.62) | 48.57 (47.81–56.08) | 378 (358–381) | 676 (607–753) | 3.40 (3.16–4.68) | 3.16 (2.59–3.40) |

### Pre-push phases

The harness runs the three hook commands in sequence. It omits the Git ref check and does not push. Aggregate wall and CPU times sum steps within each trial. Phase medians may not add up to the aggregate median.

| Mode | Phase | Wall s | CPU s | Peak MiB | Group MiB |
|---|---|---|---|---|---|
| warm | lint | 1.06 (0.96–1.83) | 3.41 (3.34–4.67) | 65 (65–65) | 168 (166–168) |
| warm | typecheck | 15.53 (15.00–15.63) | 31.32 (30.92–31.44) | 717 (713–719) | 806 (779–821) |
| warm | build | 24.46 (22.29–29.62) | 47.08 (43.97–52.40) | 851 (834–857) | 936 (889–963) |
| cold | lint | 0.95 (0.93–1.11) | 3.27 (3.21–3.31) | 64 (64–64) | 166 (166–167) |
| cold | typecheck | 14.01 (13.30–15.47) | 29.63 (29.34–30.21) | 726 (713–729) | 817 (817–829) |
| cold | build | 20.20 (19.60–24.35) | 42.97 (42.12–47.69) | 1031 (1000–1059) | 1166 (1165–1288) |

## Measurement conditions

The initial full-suite run was interrupted before it recorded any trial. All three full-suite trials come from a new run. The other groups were retained after validation.

- Measured checkout B at `cbca17a187fb711e8fc5fd57d6aec27b986b25da`. Its merge base with origin/main was `c658b33bbe1f242f80a35ba0f67bd8eaa7408994`. Peer A was at `d33ef1e2603a3daea8a699868af8f4fcd019b50a`. The difference is the peer harness. The original project base predates the inline 400 test correction.
- Apple A18 Pro · 6 cores · 8 GiB RAM · macOS 27.0.1 26A434 · Node v22.23.4 · npm 10.9.9.
- biome 2.5.0 · typescript 5.9.3 · vite 6.4.3 · vitest 4.1.10. Lockfile SHA-256 `ced9b834a8857e9c01be8df3874580e9da0eeb489afe5729fe7622b570b34a91`.
- Ordinary background activity continued. 48 of 51 job records started above load 4.5. All successful trials contribute, including noisy ones. Process names below are snapshots at group start. They cannot establish what the user was doing throughout a run.

| Group | Run ID (UTC) | Power | Low power | Tool processes | Top three processes by CPU at start |
|---|---|---|---|---|---|
| warm | 2026-12-13T11-09-25-530Z-warm | Battery | false | 5 | com.apple.WebKit.WebContent 50.7%, WindowServer 22.3%, Search 19.2% |
| parallel | 2026-12-13T11-14-55-377Z-warm | Battery | false | 4 | WindowServer 11.1%, node 9.7%, CloudflareWARP 7.9% |
| cold | 2026-12-13T11-15-40-014Z-cold | Battery | false | 5 | T3 Code (Beta) Helper (Renderer) 46.4%, com.apple.WebKit.WebContent 35.8%, Search 15.7% |
| full | 2026-12-13T11-25-18-979Z-warm | Battery | false | 5 | com.apple.WebKit.WebContent 24.6%, WindowServer 21.8%, Search 12.8% |

## Reproduction

Use two linked worktrees at the commits above with separate dependency installations from the lockfile. Run from B with Node 22 on macOS. Leave both trees clean outside docs. Each benchmark run writes local JSONL, JSON and Markdown under `.bench/<run-id>/`. Only this report is committed.

```sh
make bench-env
make bench TRIALS=3 MODE=warm SCENARIOS=lint,check,typecheck:client,build:server-tsc,build:client-tsc,build:client-vite,test:focused-server,test:focused-client,prepush,typecheck:server
make bench TRIALS=3 MODE=warm SCENARIOS=typecheck:server PEERS=../dx-perf-b
make bench TRIALS=3 MODE=cold SCENARIOS=build:server-tsc,build:client-tsc,build:client-vite,prepush
make bench TRIALS=3 MODE=warm SCENARIOS=test:full
make test-gate
```

| Scenario | Command in each checkout |
|---|---|
| lint | `npm run lint` |
| check | `make check` |
| typecheck:server | `npm run typecheck --workspace=server` |
| typecheck:client | `npm run typecheck --workspace=client` |
| build:server-tsc | `npm run build --workspace=server` |
| build:client-tsc | `npm exec --workspace=client -- tsc -b` |
| build:client-vite | `npm exec --workspace=client -- vite build` |
| test:focused-server | `npm run test --workspace=server -- src/core/position.test.ts` |
| test:focused-client | `npm run test --workspace=client -- src/shared/CountBadge.test.tsx` |
| test:full | `scripts/test-gate.sh npm run test` |
| prepush | `npm run lint` then `npm run typecheck` then `npm run build` |

### Interpretation and checks

- Warm runs have one unmeasured warm-up per scenario and worktree except `test:full`. Each full suite trial independently acquires the shared gate. A separate visible gate run verifies counts because timed commands suppress test output.
- Cold runs remove existing allowlisted outputs and caches before every trial. They leave the OS page cache, dependencies and TypeScript build info in place. Client `tsc -b` uses `noEmit`, so cold does not imply a fresh TypeScript compilation. The appendix records actual deletions.
- Wall time uses a monotonic clock. BSD `/usr/bin/time -l` measures user and system seconds and peak single-process RSS. Group RSS sums process-group samples every 250 ms, may double-count shared pages and can miss spikes. Missing samples appear as n/a. For multi-step scenarios each RSS column uses the largest step value. Lane peaks are not simultaneous machine-wide peaks.
- The harness strips database URLs, integration flags and dev ports from child environments. `make check` passed without the database key-collision check. Focused runs passed 13 server and 2 client tests before timing. The gate below ran the default suite. Skipped cases are excluded from the pass count.
- Verified JSONL equality with summary trials, clean inputs, baseline flags, matching versions, SHA and lockfile identity, step order, successful exits, finite measurements and one makespan per batch. Local data includes 33 warm, 12 cold and 6 parallel job records.

```text
# tests 76
# pass 76
# fail 0
Tests  1767 passed | 551 skipped (2318)
Tests  2355 passed (2355)
# tests 156
# pass 156
# fail 0
```

## Trial appendix

Rows are in execution order within each group. Parallel lanes share a batch number. CPU and RSS values are rounded for display after calculation.

| Scenario | Mode | Trial | Wall s | CPU s | User s | Sys s | Peak MiB | Group MiB | Load in | Load out |
|---|---|---|---|---|---|---|---|---|---|---|
| lint | warm | 1 | 0.64 | 2.71 | 2.52 | 0.19 | 64 | 166 | 4.97 | 4.97 |
| lint | warm | 2 | 0.66 | 2.73 | 2.54 | 0.19 | 64 | 168 | 4.97 | 4.97 |
| lint | warm | 3 | 0.65 | 2.77 | 2.57 | 0.20 | 65 | 167 | 4.97 | 4.97 |
| check | warm | 1 | 2.33 | 5.10 | 4.60 | 0.50 | 129 | 196 | 4.81 | 4.81 |
| check | warm | 2 | 2.35 | 5.18 | 4.70 | 0.48 | 130 | 195 | 4.81 | 4.51 |
| check | warm | 3 | 2.19 | 5.15 | 4.67 | 0.48 | 132 | 188 | 4.51 | 4.51 |
| typecheck:client | warm | 1 | 8.69 | 17.02 | 16.19 | 0.83 | 700 | 734 | 4.20 | 5.38 |
| typecheck:client | warm | 2 | 8.74 | 17.13 | 16.40 | 0.73 | 716 | 768 | 5.38 | 5.34 |
| typecheck:client | warm | 3 | 7.38 | 16.40 | 15.74 | 0.66 | 720 | 752 | 5.34 | 5.89 |
| build:server-tsc | warm | 1 | 5.28 | 12.31 | 11.86 | 0.45 | 594 | 644 | 5.58 | 5.45 |
| build:server-tsc | warm | 2 | 5.46 | 12.55 | 12.09 | 0.46 | 568 | 597 | 5.45 | 5.49 |
| build:server-tsc | warm | 3 | 6.32 | 14.14 | 13.49 | 0.65 | 704 | 745 | 5.49 | 5.45 |
| build:client-tsc | warm | 1 | 9.72 | 17.63 | 16.71 | 0.92 | 527 | 566 | 6.26 | 6.43 |
| build:client-tsc | warm | 2 | 8.15 | 17.07 | 16.22 | 0.85 | 676 | 719 | 6.43 | 6.96 |
| build:client-tsc | warm | 3 | 7.72 | 16.24 | 15.58 | 0.66 | 688 | 732 | 6.96 | 6.64 |
| build:client-vite | warm | 1 | 6.92 | 12.96 | 11.39 | 1.57 | 805 | 873 | 6.17 | 5.91 |
| build:client-vite | warm | 2 | 6.41 | 12.72 | 11.21 | 1.51 | 852 | 914 | 5.91 | 6.07 |
| build:client-vite | warm | 3 | 6.79 | 12.93 | 11.27 | 1.66 | 859 | 928 | 6.07 | 6.23 |
| test:focused-server | warm | 1 | 0.48 | 0.51 | 0.44 | 0.07 | 98 | 147 | 6.23 | 6.23 |
| test:focused-server | warm | 2 | 0.43 | 0.45 | 0.39 | 0.06 | 97 | 156 | 6.23 | 6.23 |
| test:focused-server | warm | 3 | 0.43 | 0.44 | 0.38 | 0.06 | 97 | 166 | 6.23 | 5.97 |
| test:focused-client | warm | 1 | 0.82 | 1.10 | 0.96 | 0.14 | 172 | 352 | 5.97 | 5.97 |
| test:focused-client | warm | 2 | 0.86 | 1.20 | 1.05 | 0.15 | 175 | 363 | 5.97 | 5.97 |
| test:focused-client | warm | 3 | 0.89 | 1.18 | 1.02 | 0.16 | 174 | 347 | 5.97 | 5.97 |
| prepush | warm | 1 | 38.77 | 78.23 | 73.38 | 4.85 | 851 | 963 | 7.44 | 7.59 |
| prepush | warm | 2 | 40.52 | 81.93 | 76.83 | 5.10 | 857 | 936 | 7.59 | 5.75 |
| prepush | warm | 3 | 47.08 | 88.39 | 81.91 | 6.48 | 834 | 889 | 5.75 | 8.76 |
| typecheck:server | warm | 1 | 6.81 | 14.90 | 14.16 | 0.74 | 695 | 740 | 8.62 | 7.75 |
| typecheck:server | warm | 2 | 6.68 | 14.85 | 14.10 | 0.75 | 713 | 755 | 7.75 | 7.37 |
| typecheck:server | warm | 3 | 7.99 | 15.46 | 14.65 | 0.81 | 724 | 768 | 7.37 | 7.26 |
| typecheck:server | pair A | 1 | 12.05 | 20.25 | 19.01 | 1.24 | 614 | 636 | 6.47 | 7.58 |
| typecheck:server | pair A | 2 | 9.79 | 17.75 | 16.76 | 0.99 | 674 | 704 | 7.58 | 8.83 |
| typecheck:server | pair A | 3 | 10.05 | 16.52 | 15.73 | 0.79 | 451 | 485 | 8.83 | 8.45 |
| typecheck:server | pair B | 1 | 12.11 | 20.12 | 18.89 | 1.23 | 628 | 673 | 6.47 | 7.58 |
| typecheck:server | pair B | 2 | 9.70 | 16.70 | 15.90 | 0.80 | 454 | 490 | 7.58 | 8.83 |
| typecheck:server | pair B | 3 | 10.00 | 16.61 | 15.81 | 0.80 | 442 | 485 | 8.83 | 8.45 |
| build:server-tsc | cold | 1 | 6.24 | 13.94 | 13.35 | 0.59 | 713 | 756 | 8.17 | 8.00 |
| build:server-tsc | cold | 2 | 7.28 | 15.56 | 14.80 | 0.76 | 679 | 709 | 8.00 | 8.00 |
| build:server-tsc | cold | 3 | 7.16 | 15.39 | 14.64 | 0.75 | 747 | 780 | 8.00 | 7.87 |
| build:client-tsc | cold | 1 | 8.10 | 16.88 | 16.22 | 0.66 | 717 | 761 | 7.87 | 7.56 |
| build:client-tsc | cold | 2 | 7.48 | 16.86 | 16.24 | 0.62 | 708 | 740 | 7.56 | 7.03 |
| build:client-tsc | cold | 3 | 7.27 | 16.52 | 15.93 | 0.59 | 699 | 740 | 7.03 | 6.86 |
| build:client-vite | cold | 1 | 7.04 | 13.15 | 11.48 | 1.67 | 798 | 898 | 6.86 | 6.44 |
| build:client-vite | cold | 2 | 7.19 | 13.10 | 11.45 | 1.65 | 805 | 937 | 6.44 | 6.00 |
| build:client-vite | cold | 3 | 6.81 | 12.71 | 11.30 | 1.41 | 914 | 1016 | 6.00 | 6.32 |
| prepush | cold | 1 | 34.01 | 74.67 | 70.61 | 4.06 | 1000 | 1165 | 5.89 | 5.94 |
| prepush | cold | 2 | 40.75 | 81.21 | 76.28 | 4.93 | 1031 | 1166 | 5.94 | 5.63 |
| prepush | cold | 3 | 35.16 | 75.87 | 71.92 | 3.95 | 1059 | 1288 | 5.63 | 5.39 |
| test:full | warm | 1 | 343.28 | 458.70 | 402.62 | 56.08 | 358 | 607 | 4.68 | 3.40 |
| test:full | warm | 2 | 303.61 | 423.56 | 375.75 | 47.81 | 381 | 753 | 3.40 | 3.16 |
| test:full | warm | 3 | 306.53 | 424.88 | 376.31 | 48.57 | 378 | 676 | 3.16 | 2.59 |

### Cold cleanup

| Scenario | Trial | Removed before launch |
|---|---|---|
| build:server-tsc | 1 | server/dist, client/dist, client/node_modules/.vite |
| build:server-tsc | 2 | server/dist |
| build:server-tsc | 3 | server/dist |
| build:client-tsc | 1 | server/dist |
| build:client-tsc | 2 | none |
| build:client-tsc | 3 | none |
| build:client-vite | 1 | none |
| build:client-vite | 2 | client/dist |
| build:client-vite | 3 | client/dist |
| prepush | 1 | client/dist |
| prepush | 2 | server/dist, client/dist |
| prepush | 3 | server/dist, client/dist |
