# Turbo local cache pilot for client builds · issue #315

## Result

Hits pass the #304 criteria and one miss scenario fails the miss guard. Under the #308 gate the default `make build` stays on npm. `make build-cached` now sends the client through the Turbo cache too, and `make build-client-cached` builds the client alone. Both stay opt-in.

- **Hits:** a warm hit saved a median of 99.19% CPU (12.35 s to 0.10 s) and two concurrent hits saved 99.15%.
- **Misses:** cold and leaf misses stayed within the guard, with medians of 4.04% more CPU and 2.67% less. The shared miss cost a median of 6.56% more CPU, so the gate fails.
- All 25 pairs were valid. Every Turbo output matched a fresh npm build byte for byte, and Turbo reported the expected hit or miss in every lane.

Two assumptions in this record were not confirmed by the owner: the benchmark ran on a Linux cloud container rather than the macOS host of #308, and it applied the #308 gate. The numbers cannot be compared with #308's.

## Measurements

A is `npm run build --workspace=client` from an empty dist. B is `make build-client-cached`, which runs `tsc -b && vite build` through Turbo. B's timed step includes its own dist removal, make, `git rev-parse`, the Turbo binary and Turbo startup. Each scenario ran five pairs, alternating AB and BA. Columns show medians. CPU is user plus system time across the process tree from GNU `time` (resolution 0.01 s). Peak is the largest single-process RSS. Load is the one-minute average before each pair. Savings use 100 × (A − B) / A per pair.

| Scenario | Wall ms A/B | CPU s A/B | Peak MiB A/B | Load | CPU savings by pair (%) | Median | Gate |
|---|---|---|---|---|---|---|---|
| cold | 3547 / 3482 | 11.47 / 10.97 | 987.7 / 952.9 | 0.67–1.96 | 2.69, -5.88, -4.04, 6.64, -18.92 | -4.04% | PASS |
| warm | 3828 / 106 | 12.35 / 0.10 | 966.1 / 76.3 | 2.12–2.33 | 99.12, 99.23, 99.19, 99.21, 99.02 | 99.19% | PASS |
| leaf | 3774 / 3745 | 12.35 / 12.02 | 1010.0 / 974.9 | 2.50–3.24 | 0.00, 14.68, 2.67, -11.38, 3.68 | 2.67% | PASS |
| shared | 3714 / 4031 | 11.89 / 12.56 | 979.4 / 954.8 | 2.90–3.06 | -6.56, -9.54, 8.66, -6.80, 8.96 | -6.56% | FAIL |
| parallel | 5877 / 121 | 21.50 / 0.20 | 1017.5 / 78.1 | 2.75–4.71 | 99.21, 99.05, 98.98, 99.24, 99.15 | 99.15% | PASS |

- **cold** empties the shared cache before each pair.
- **warm** primes the current hash before each pair.
- **leaf** writes a new `src/c5-probe.ts` and imports it from `main.tsx`.
- **shared** appends a new `BenchRev` type to `src/types.ts`, the type barrel most client files import, and imports a consumer of it from `main.tsx`.
- **parallel** primes the cache, then runs both lanes at once in two worktrees that share one cache. CPU is summed over the lanes and wall time is the makespan.

Every edit used a random per-run nonce (`08eb7802`), and a dry run confirmed that each miss edit misses. `tsc -b` with the client's `noEmit` tsconfigs re-checks every file on every run and Vite re-bundles everything, so leaf and shared do the same work and differ only in input. No Turbo daemon ran before or after. The run was registered as a single run, to be repeated whole only if a pair was invalid; none was.

Miss pairs spread from −19% to +15% within a scenario, so a miss median moves by several points between runs. A possible reason why client misses stay closer to npm than the server's did is that Turbo's fixed cost is a smaller share of a 12 s CPU build. That was not measured.

## Correctness and invalidation

`scripts/bench/turbo-client-invalidation.mjs` passed 26 of 26. Each case compares Turbo's client dist with a fresh npm build by digest:
- A `tsconfig.app.json` change that still builds (`useDefineForClassFields` set to false, which changes Vite's output), and changes to `vite.config.ts`, `index.html`, a `public/` file (add, edit, delete, and delete of a tracked file), the lockfile, a declared env var (`VITE_*` from the process and from `client/.env.local`) and a source add, edit, rename and delete all miss and match npm.
- Returning to an earlier state hits that state's entry. Stale files left in `dist` are removed on a hit.
- An undeclared secret env var does not change the hash and its value appears in no dist file.
- A type error in a test file and a broken tsconfig fail both builds.
- A garbage `tsconfig.app.tsbuildinfo` neither changes the hash nor breaks the build. With `noEmit`, TypeScript 7 keeps no file hashes there and re-checks every run, so tsbuildinfo is neither an input nor an output.

Three red runs showed which settings matter. With `tsconfig.app.json` excluded from the inputs, the `useDefineForClassFields` change hit and replayed the old bundle (69 files instead of 70). Without the `.env` and `.env.*` inputs, a changed `client/.env.local` value hit and replayed a stale bundle. Without the explicit `VITE_*` env entry the cases still passed, because Turbo's Vite inference adds it; the entry stays as a guard.

The client task uses `$TURBO_DEFAULT$` inputs: every non-ignored file in `client/`, tests included, because `tsc -b` type-checks tests and Tailwind scans the whole package.

## Concurrency and eviction

`node scripts/bench/turbo-concurrency.mjs --workspace=client` passed 13 of 13, and the server default still passes 13 of 13:
- **Concurrent cold writers:** three rounds of two writers in linked worktrees, with 100% time overlap. Both outputs matched npm and both later hit.
- **Age-based eviction:** `TURBO_CACHE_MAX_AGE=1s` in a dry run removed the entry files. The other worktree then missed the same hash, rebuilt correctly and hit again.
- **Manual prune:** the same result.

One real `make -j2 build-cached` with a server and a client source edit ran both Turbo processes at once: both missed and exited 0, and a rerun after restoring the files hit both.

Turbo in a linked worktree does not read the shared `.git/info/exclude`, while git does. The harness found this through its `node_modules` symlinks and now lists them in its snapshot `.gitignore`. Real worktrees have real `node_modules` directories, so builds are not affected. An untracked client file excluded only through `.git/info/exclude` would still be hashed in linked worktrees, which costs extra misses but never gives stale output.

## Hit rate and disk use

This sample is small and does not estimate daily hit rates. It counts 4 real `make build-cached` runs from this loop plus a scripted replay in a second worktree after `npm ci`. The replay built HEAD, then restored `client/src` from the last four main commits that touched it, oldest first, then HEAD again. The outcomes were predicted before running:

| Step | Result |
|---|---|
| HEAD (entry built by the first worktree) | hit |
| 53f7339, adf1dde, 3433188 | miss, miss, miss |
| 03ce1d3 (same `client/src` as HEAD) | hit |
| HEAD | hit |

The three misses were commits that changed only client tests. Tests are client inputs, so unlike the server task a test-only edit rebuilds the client bundle. In total the client hit 5 times and missed 5 times, and the server hit 2 and missed 2.

| Cache use | Entries | MiB | MiB per entry |
|---|---|---|---|
| client | 5 | 7.65 | 1.53 |
| server | 2 | 0.67 | 0.33 |

A client entry takes about 4.6 times a server entry. Run summaries take about 80 KB per client run and 55 KB per server run in each worktree's gitignored `.turbo/runs/` and are never pruned. The cache is not pruned either, unless `TURBO_CACHE_MAX_AGE` or `TURBO_CACHE_MAX_SIZE` is set. `node scripts/bench/turbo-stats.mjs` now reports hits, misses and disk use per task.

## Reproduction

The host was Ubuntu 24.04 in a cloud container with 4 vCPU and 15 GiB RAM. Toolchain: Node 22.23.5, npm 10.9.9, Turbo 2.11.14, Vite 8.4.2, TypeScript 7.0.2 and GNU time 1.9 (Debian package `time`). The benchmark ran at 3ed4e9a plus the C5 working tree. Run from the repository root under the `.nvmrc` Node version. On Linux, `/usr/bin/time` must be GNU time.

```sh
node scripts/bench/turbo-client-invalidation.mjs
node scripts/bench/turbo-concurrency.mjs --workspace=client
node scripts/bench/turbo-pairs.mjs --workspace=client   # writes .bench/turbo-pairs-client-<time>.json
node scripts/bench/turbo-stats.mjs
```

The first three work in a disposable snapshot under the system temp dir with their own git repo and cache. `node --test scripts/bench-turbo-gate.test.mjs scripts/bench.test.mjs` covers the gate arithmetic, the run summary parser and the time parsers.

## Limits

- One machine, five pairs per scenario, one run. Load came from the benchmark's own builds and rose from 0.7 to 4.7 on 4 vCPU.
- Linux only; the owner builds on macOS, where the cost of misses may differ.
- CI and remote caching are out of scope.
- `node_modules` content is not hashed, only the lockfile-resolved dependencies, so run `npm ci` after lockfile changes.

## Decision

The gate was applied before any default change, and it failed on the shared miss. `make build` stays `npm run build`. `make build-cached`, `make build-server-cached` and `make build-client-cached` stay as opt-in targets, and `make build-uncached` stays as the explicit npm route.

## Rollback

The rollback was rehearsed at 442cb1c in a disposable linked worktree after `npm ci`, which was removed afterwards:
1. Restore `Makefile` and `turbo.json` from the baseline 2c0e173. `turbo.json` then has no client task, and `make -n build-cached` shows Turbo for the server and `npm run build --workspace=client` for the client.
2. Delete `client/.turbo/` and both dist directories, then run `make build-cached`. The server hit an existing baseline entry and the client was built by npm.
3. `make build-client-cached` fails with `No rule to make target`. `make build` still works, and the guard tests under `scripts/*.test.mjs` pass 148 of 148.

Digests use the method of `scripts/bench/turbo-snapshot.mjs`. The rolled-back build matched the pilot byte for byte:

| Build | Server dist | Client dist |
|---|---|---|
| Pilot, `make build-uncached`, run 1 | `af49af2152da2c4c`/345 | `43b59f2868e4ebdf`/69 |
| Pilot, `make build-uncached`, run 2 | `af49af2152da2c4c`/345 | `43b59f2868e4ebdf`/69 |
| Pilot, `make build-cached` (both hit) | `af49af2152da2c4c`/345 | `43b59f2868e4ebdf`/69 |
| Rollback, `make build-cached` | `af49af2152da2c4c`/345 | `43b59f2868e4ebdf`/69 |
| Rollback, `make build` | `af49af2152da2c4c`/345 | `43b59f2868e4ebdf`/69 |

To roll back for real:
1. Revert the #315 commits, or restore `Makefile` and `turbo.json` from 2c0e173 as in the rehearsal.
2. Delete `client/.turbo/` in each worktree and rebuild the client with `make build` or `npm run build --workspace=client`.
3. Client entries in the shared cache at `$(git rev-parse --git-common-dir)/turbo-cache`, about 1.5 MiB each, are no longer used. Prune them with `TURBO_CACHE_MAX_AGE` or delete them. A `turbo.json` change also changes the server hash, so the first server build after it misses unless an older entry for that hash is still in the cache.

These files have no effect once rolled back and can be kept as history or deleted: `scripts/bench/turbo-client-invalidation.mjs`, and the `--workspace=client` modes of `turbo-concurrency.mjs` and `turbo-pairs.mjs`, which call `make build-client-cached`. The time parsers, `platformTiming`, `pairTarget` and the per-task `turbo-stats.mjs` keep working for the server.
