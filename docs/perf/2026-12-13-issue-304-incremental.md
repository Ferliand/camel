# Incremental typecheck experiment · issue #304

## Decision

Adopt incremental no-emit checks for both workspace typecheck scripts. The target is repeated local checks with unchanged compiler inputs (including documentation-only changes outside the project inputs) and leaf edits. Both workspaces saved over 70% median CPU on each target and won every pair. The standalone command still checks the project on each invocation.

The original plan required warm, leaf and shared edits all to qualify and would have deferred adoption. After seeing the measurements, the user prioritized repeated checks with unchanged inputs. The revised target was selected after measurement. No trials were dropped to make that decision. Shared signature changes saved only 6.8% median CPU on the client and increased server CPU by 6.5%.

A separate end-to-end smoke check of both workspaces via `make typecheck` took 14.04 seconds cold and 4.95 seconds warm. These single runs verify routing and are excluded from the paired statistics. Git ignores the separate workspace-local `typecheck.tsbuildinfo` files. The hash of the existing client build cache stayed unchanged. To roll back, restore both workspace typecheck scripts to `tsc --noEmit` and update their routing assertions.

This experiment concerns standalone type checking. C3 already removed the separate typecheck from pre-push, so the savings here cannot be added to C3. A clean CI runner without retained build info would pay the cold cost. The local cold measurements show no consistent CPU benefit. CI itself was not timed.

## Results

A is the current compiler invocation and B enables incremental checks. Each A/B column shows medians over five pairs. Positive savings indicate lower CPU for B. Each paired saving is 100 × (A − B) / A using user plus system CPU seconds. The decision requires five wins and at least 20% median paired savings for each of warm, leaf and shared. Cold and parallel results are reported separately.

| Workspace | Scenario | CPU s A/B | Wall s A/B | Peak MiB A/B | Initial load A/B | CPU savings by pair (%) | Median |
|---|---|---|---|---|---|---|---|
| server | cold | 11.72 / 11.80 | 4.96 / 5.05 | 712.02 / 693.75 | 3.65 / 3.58 | 2.6, -2.9, -0.9, 4.1, 1.9 | 1.9% |
| server | warm | 12.17 / 3.32 | 5.81 / 1.62 | 615.72 / 370.70 | 5.43 / 5.43 | 72.1, 73.3, 71.9, 72.7, 71.7 | 72.1% |
| server | leaf | 11.48 / 3.33 | 4.87 / 1.33 | 674.08 / 372.91 | 5.97 / 5.82 | 70.9, 71.2, 71.2, 66.8, 73.9 | 71.2% |
| server | shared | 11.69 / 12.04 | 5.09 / 5.32 | 692.89 / 665.81 | 5.33 / 4.98 | -10.7, -6.5, 6.0, 0.7, -6.6 | -6.5% |
| server | parallel | 30.65 / 7.96 | 8.04 / 1.91 | 656.53 / 372.09 | 7.41 / 7.70 | 74.7, 73.1, 73.7, 73.4, 73.4 | 73.4% |
| client | cold | 15.61 / 15.58 | 6.83 / 6.95 | 748.27 / 742.28 | 6.48 / 6.26 | -3.7, 7.6, 0.2, -1.7, -2.8 | -1.7% |
| client | warm | 15.32 / 4.08 | 6.36 / 1.66 | 754.56 / 523.30 | 5.15 / 4.82 | 74.6, 74.0, 73.0, 72.3, 75.2 | 74.0% |
| client | leaf | 15.81 / 4.24 | 6.72 / 1.73 | 722.33 / 528.53 | 3.78 / 3.72 | 73.5, 72.7, 73.6, 73.2, 73.3 | 73.3% |
| client | shared | 15.94 / 14.50 | 7.16 / 6.20 | 713.59 / 693.06 | 3.49 / 3.53 | 6.8, 8.3, 6.8, 4.1, 11.3 | 6.8% |
| client | parallel | 41.09 / 10.81 | 11.42 / 2.99 | 699.88 / 505.89 | 5.47 / 5.55 | 75.0, 73.7, 74.3, 73.1, 74.5 | 74.3% |

Parallel rows sum CPU across two simultaneous jobs per arm and use batch makespan and the largest individual process RSS. Peak RSS is not total memory. Load is the one-minute host average. The first server parallel series had a stale peer cache in pair one (43.5% CPU saving). Its median was 71.7%. The table uses a complete rerun after priming both worktrees at the same final revision.

## Reproduction

Use two linked worktrees at `d1451eb8` with the same lockfile and dependencies. Measurements used Node 22.23.4, TypeScript 5.9.3 and macOS on an Apple A18 Pro with six cores and 8 GiB RAM under normal background load. Run server then client. In each worktree copy the workspace's src directory, package.json and tsconfig.json into a new directory under root .bench and link its node_modules to the workspace node_modules. Run the checkout's node_modules/.bin/tsc from the copy. Before adding probes, compare sorted `tsc --noEmit --listFilesOnly` paths after normalizing source and workspace dependency prefixes. All copies matched their originals (1,661 server and 2,548 client entries).

1. In each copy append `export type Probe = {x:number, v0?:string};` to server `src/validators/http.ts` or client `src/types.ts`. Create `src/c4Probe.ts` containing `import type { Probe } from "./validators/http.js"; export const probe: Probe = {x:0};` on server. Use `./types.js` on client.
2. Run A with `tsc --noEmit` and B with `tsc --noEmit --incremental --tsBuildInfoFile typecheck.tsbuildinfo`. On the candidate copy compare exit status and diagnostics on the valid input, after changing Probe.x to string, and after reverting to number without clearing cache. Both commands passed valid revisions and returned exit 2 with identical TS2322 errors in the untouched consumer for both invalid revisions. No application source was edited.
3. Use `runStep` with `bsdTimeWrap` and `psGroupRss` from scripts/bench/run.mjs, recording start load and timing each arm with `runBatch` from scripts/bench/peers.mjs. Alternate A on the peer and B locally five times per scenario. All measured invocations must exit zero. Cold removes only B's own build info before each pair. Warm repeats the final cold input unchanged. The OS page cache remains warm.
4. For leaf pairs 1 through 5 change the consumer initializer to the pair number in both copies. For shared pairs leave the initializer at 5 and rename the optional member from v0 through v5, one revision per pair. Preserve B's cache across edits. Each signature change affects a real shared module but uses a synthetic exported type. Results do not estimate how frequently these edits occur.
5. Prime both copies with B at the final revision. Run A in both worktrees concurrently, then B in both concurrently. Repeat five times. Keep each cache local and separate from client build mode. The fixed A-first order and synthetic edits limit generalization.

CI still calls the same npm script and now receives the incremental flags. Neither the commit hook nor the dev server runs this standalone command. The test does not establish a speedup for emitted builds or alternate TypeScript versions.
