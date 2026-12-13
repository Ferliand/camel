# TypeScript 7 compiler experiment · issue #304

## Decision

Defer migration to a dedicated change. TypeScript 7.0.2 used less CPU in all 30 pairs and exceeded the 20% median CPU threshold in each measured workload. The unmodified client fails with 13 diagnostics. The measured client candidate explicitly includes Node ambient types. These results describe that configuration, not a drop-in compiler upgrade. No project dependency, lockfile, build script or CI setting changed.

Server build peak RSS increased from 756 to 845 MiB even as elapsed time fell. All five pairs produced identical relative paths and identical bytes for all 353 emitted files. The client compiler build emits no application files. Vite, editor integration, the compiler API and third-party tools using TypeScript were outside the experiment. The delivery branch's test gate runs with its original dependencies.

## Paired results

Columns use median A / B. A is TypeScript 5.9.3 and B is 7.0.2. CPU sums user and system time per trial. Each saving is 100 × (A − B) / A. Peak RSS is the largest single process from BSD time. Load is the initial one-minute average. Times include compiler launch but exclude npm and bundling.

| Project | Mode | CPU s | Wall s | Peak MiB | Load | Paired CPU savings (%) | Median |
|---|---|---|---|---|---|---|---|
| server | cold | 11.72 / 5.02 | 4.88 / 1.48 | 777.42 / 832.52 | 1.91 / 2.00 | 56.5, 54.1, 55.4, 62.1, 56.5 | 56.5% |
| server | warm | 3.30 / 0.86 | 1.32 / 0.24 | 375.77 / 250.23 | 3.13 / 3.13 | 73.9, 73.6, 74.3, 75.0, 71.3 | 73.9% |
| server | build | 13.04 / 5.39 | 5.39 / 1.54 | 756.12 / 845.16 | 3.04 / 3.12 | 59.3, 60.5, 57.2, 58.6, 59.9 | 59.3% |
| client | cold | 16.52 / 4.28 | 7.14 / 1.00 | 748.75 / 703.22 | 4.95 / 4.95 | 76.7, 74.2, 74.3, 73.8, 74.0 | 74.2% |
| client | warm | 4.29 / 1.35 | 1.75 / 0.32 | 526.44 / 334.47 | 5.54 / 5.34 | 71.4, 71.6, 68.5, 67.7, 67.9 | 68.5% |
| client | build | 16.95 / 4.82 | 7.37 / 1.13 | 743.53 / 693.95 | 5.12 / 4.98 | 69.1, 70.8, 76.1, 72.0, 73.5 | 72.0% |

## Compatibility checks

- On the unchanged client, B reported twelve TS2591 errors for `process` and one TS2304 for `global` in tests. No failed invocation contributed a timing. Adding `--types node` resolved all 13. No packages were added to the client.
- Compare sorted workspace-relative paths under src from `--listFilesOnly`. Both compilers included exactly the same 353 server and 738 client application inputs. Server totals were 1,661 each. Client totals were 2,548 and 2,491. The list of paths ending in a lib.*.d.ts pattern had equal counts (57 server, 59 client). Equal counts do not prove declaration equivalence.
- The timed client B omitted 31 ambient @types package names present in A, including Express and Babel packages. An untimed B check explicitly passing all 46 @types names extracted from A's input paths as a comma-separated `--types` list passed with 2,543 total inputs. A migration should review which globals belong in browser and test configurations and repeat measurements with that selection.
- In isolated directories use a project with target ES2022, strict, skipLibCheck, types set to an empty array and files probe.ts and use.ts. In probe.ts export `type Value = number`. In use.ts write `import type { Value } from "./probe"; export const x: Value = 1;`. Run `tsc --noEmit --incremental --pretty false`, change Value to string, repeat, then restore number and repeat without cache cleanup. Both passed valid states and reported TS2322 at use.ts(1,52) on the invalid state. Exit sequences differed (0/2/0 versus 0/1/0). Consumers should test for nonzero failure.

## Replay

Use two linked worktrees at `d586cc8a820869cb681f13d8aa1541084d65d466` with project dependencies installed from the same lockfile (SHA-256 `ced9b834a8857e9c01be8df3874580e9da0eeb489afe5729fe7622b570b34a91`). The host ran macOS on Apple A18 Pro, six cores, 8 GiB RAM, Node 22.23.4 and npm 10.9.9. Install only in B with `npm install --prefix .bench/ts7 --ignore-scripts --no-audit --no-fund typescript@7.0.2`. The isolated install added TypeScript and its Darwin ARM64 package. Check both executables with `-v`.

Run from each workspace directory. Use absolute paths for A's root node_modules/.bin/tsc and B's root .bench/ts7/node_modules/.bin/tsc. Set D to each root's absolute .bench/c5a directory. Run server then client. For each mode alternate A then B five times using scripts/bench/run.mjs runStep, bsdTimeWrap and psGroupRss. Fixed order can favor B. Do not purge the OS page cache.

1. Cold and warm use `"$tsc" --noEmit --incremental --tsBuildInfoFile "$D/$workspace-check.tsbuildinfo"`. Append `--types node` only for client B. Remove that private build info before each cold invocation. Warm starts with the final cold cache and leaves inputs unchanged.
2. Server build uses `"$tsc" -p tsconfig.json --outDir "$D/out$pair"` with a fresh output directory per pair. Compare relative paths and file bytes after each pair.
3. Client build uses `"$tsc" -b "$D/client.json"`. The temporary config extends the absolute client tsconfig path and sets compilerOptions.tsBuildInfoFile to the absolute D/client-build.tsbuildinfo path. B also sets compilerOptions.types to ["node"]. Remove only the experiment build info before each build.

For rollback of a future migration, restore the pinned 5.9.3 manifests, lockfile and compiler settings, reinstall from the lockfile and regenerate version-specific caches. The experiment itself requires no rollback of tracked dependencies.
