# Turbo local cache pilot for server builds · issue #308

## Result

Hits pass the #304 criteria and misses fail the miss guard. Under the #308 gate the default `make build` stays on npm until a later change. `make build-cached` stays available as an opt-in.

The benchmark ran twice, on two variants of `make build-server-cached`. Run 1 called Turbo through `npm exec`. Run 2 calls `node_modules/.bin/turbo` directly, which is the target that ships. Run 2 decides the gate. Both runs are reported below and neither replaced the other.

- **Run 2 (direct binary, decisive):** warm hits saved a median of 96.73% CPU and two concurrent hits saved 95.76%. Cold and leaf misses cost a median of 12.19% and 6.63% more CPU, so the gate fails. Shared misses saved 4.09%.
- **Run 1 (`npm exec`):** warm and concurrent hits saved 92.53% and 91.09%. Cold, leaf and shared misses cost 8.57%, 5.10% and 8.47% more CPU.
- The #308 gate allows at most 5% miss overhead. All 50 pairs were valid. Every Turbo output matched a fresh npm build byte for byte, and Turbo reported the expected hit or miss in every lane.

The gate is the one the user chose for #308. Hit scenarios (warm, parallel) must meet the #304 criteria: five positive paired CPU savings with a median of at least 20%, and correct output. Every miss scenario (cold, leaf, shared) must stay within 5% median CPU overhead.

## Measurements

A is `npm run build --workspace=server` from an empty dist. B is `make build-server-cached`. B's timed step includes its own dist removal, make, `git rev-parse`, the Turbo launcher (`npm exec` in run 1, the `node_modules/.bin/turbo` shim in run 2) and Turbo startup, because that is the real cost of the target. A's dist removal is untimed. Each scenario ran five pairs, alternating AB and BA. Columns show medians. CPU is user plus system time across the process tree from BSD `time -l`, with a resolution of 0.01 s, so it quantises hit CPU by about 3%. Peak is the largest single-process RSS. Load is the one-minute average before the first and last pair. Savings use 100 × (A − B) / A per pair.

### Run 1: `npm exec` launcher

| Scenario | Wall ms A/B | CPU s A/B | Peak MiB A/B | Load | CPU savings by pair (%) | Median | Gate |
|---|---|---|---|---|---|---|---|
| cold | 1515 / 1902 | 4.91 / 5.31 | 839.2 / 815.6 | 1.90–3.18 | -8.57, -11.06, -7.71, -9.37, -3.62 | -8.57% | FAIL |
| warm | 1572 / 376 | 5.03 / 0.38 | 860.1 / 84.9 | 3.18–4.29 | 92.49, 92.73, 92.45, 92.53, 92.99 | 92.53% | PASS |
| leaf | 1538 / 1918 | 5.10 / 5.55 | 813.9 / 777.8 | 4.26–5.30 | -17.09, -1.15, -4.18, -10.59, -5.10 | -5.10% | FAIL |
| shared | 1532 / 1885 | 4.98 / 5.47 | 821.6 / 814.7 | 5.19–6.07 | -16.57, -2.43, -8.47, -7.00, -16.47 | -8.47% | FAIL |
| parallel | 3067 / 576 | 12.22 / 1.08 | 683.1 / 85.2 | 5.98–7.15 | 91.00, 91.44, 91.09, 91.28, 90.67 | 91.09% | PASS |

### Run 2: direct binary (decisive)

| Scenario | Wall ms A/B | CPU s A/B | Peak MiB A/B | Load | CPU savings by pair (%) | Median | Gate |
|---|---|---|---|---|---|---|---|
| cold | 1765 / 1860 | 5.43 / 5.74 | 829.9 / 830.4 | 6.77–6.20 | -14.88, -12.55, -12.19, 1.28, -1.47 | -12.19% | FAIL |
| warm | 1672 / 200 | 5.21 / 0.17 | 818.0 / 40.4 | 6.10–5.85 | 96.92, 96.73, 96.65, 96.74, 96.72 | 96.73% | PASS |
| leaf | 1627 / 1793 | 5.28 / 5.52 | 813.0 / 813.6 | 6.02–6.63 | -5.51, -8.88, 0.19, -6.63, -9.44 | -6.63% | FAIL |
| shared | 2126 / 2172 | 5.95 / 6.04 | 735.0 / 767.6 | 7.06–8.60 | 5.02, -9.14, 4.09, 5.72, -1.51 | 4.09% | PASS |
| parallel | 3681 / 329 | 13.25 / 0.53 | 708.8 / 40.5 | 8.79–10.80 | 95.98, 95.02, 95.76, 96.36, 95.56 | 95.76% | PASS |

Run 2 was registered in the loop ledger before the Makefile changed. The registration fixed four things:
- the change was limited to the launcher;
- exactly one run would be made, repeated only if a pair was invalid;
- the gate thresholds stayed the same;
- run 2 would decide the gate.

It predicted a borderline fail: cold about −5.1%, shared about −5.0% and leaf about −1.6%. Run 2 started at a load of 6.8, against 1.9 for run 1, and ended at 10.8. Miss pairs spread from −15% to +6% within a scenario, so single miss medians are not stable to a few points under this load. Neither run's misses came within the 5% guard on all three scenarios.

- **cold** empties the shared cache before each pair.
- **warm** primes the current hash before each pair.
- **leaf** writes a new `src/c4-probe.ts`.
- **shared** appends a new `BenchRev` type to `src/validators/http.ts` and imports it from `src/c4-consumer.ts`.
- **parallel** primes the cache, then runs both lanes at once in two worktrees that share one cache. CPU is summed over the lanes and wall time is the makespan.

Every edit uses a random per-run nonce, so no earlier run can turn a miss into a hit. A dry run confirmed that each edit misses. tsc is not incremental here, so leaf and shared do the same work and differ only in input. No Turbo daemon was running before or after.

### Where the miss overhead comes from

`npm exec --no -- turbo --version` costs 0.17–0.19 s CPU, while `node_modules/.bin/turbo --version` costs 0.02 s. Run 2 confirmed the difference on hits: a warm hit fell from 0.38 s to 0.17 s CPU and from 85 MiB to 40 MiB peak RSS. It did not bring misses within the guard. On a miss the remaining overhead is Turbo's own work: input hashing, the zstd cache write and `--summarize`. These were not separated. The direct launcher gives the same task hash as `npm exec` (`ae12c53878fbbd94` at the pilot commit), and it fails fast with exit 2 when `node_modules/.bin/turbo` is missing.

## Correctness and invalidation

`scripts/bench/turbo-invalidation.mjs` passed 12 of 12 checks, comparing each Turbo output with a fresh npm build after each of these changes:
- a Node version change
- a tsconfig change
- a server dependency in the lockfile
- the generated `db/types.ts`
- a probe file add, rename and delete
- a stale file seeded in dist
- undeclared secret env vars, which still hit

`scripts/bench/turbo-concurrency.mjs` passed 13 of 13:
- **Concurrent cold writers:** three rounds of two writers in linked worktrees, with 100% time overlap. Both outputs matched npm and both later hit.
- **Age-based eviction:** Turbo's age-based eviction removed all three entry files. The other worktree then missed the same hash, rebuilt correctly and hit again.
- **Manual prune:** the same result as age-based eviction.

An eviction that runs inside a real build re-saves the evicted entry, so only a dry run can demonstrate removal.

## Hit rate and disk use

This sample is small and comes only from this loop, so it does not estimate daily hit rates. It counts only real `make build-cached` and `make build-server-cached` runs with `--summarize`, made after the pilot commit in two worktrees. The second worktree replayed `server/src` from the last three main commits that touched it, simulating branch switches.

| Worktree | Hits | Misses | Rate |
|---|---|---|---|
| pilot | 3 | 0 | 100% |
| sample | 3 | 2 | 60% |
| total | 6 | 2 | 75% |

One replayed commit changed only server tests and hit, because tests are not build inputs. The pilot worktree then hit a hash first built in the sample worktree. The shared cache held three entries in 1.0 MiB, about 0.33 MiB each. Run summaries take about 55 KB per run in each worktree's gitignored `.turbo/runs/` and are never pruned. The cache itself is not pruned either, unless `TURBO_CACHE_MAX_AGE` or `TURBO_CACHE_MAX_SIZE` is set.

Report current numbers with `node scripts/bench/turbo-stats.mjs`. Summaries disappear with their worktree, and checkouts without `--summarize` in their Makefile are not counted.

## Reproduction

The host was macOS 27.0.1 on an Apple A18 Pro with 8 GiB RAM. Toolchain: Node 22.23.4, npm 10.9.9, Turbo 2.11.14 and TypeScript 7.0.2. Run 1 ran at e08b6cc2 plus the C4 working tree, with nonce `1d47a32e`, and the load rose from 1.9 to 7.2. Run 2 ran at 284eefc9 plus the launcher change, with nonce `df8e1afc`, and the load ran from 6.8 to 10.8. Ordinary background activity was kept in both runs. Run from the repository root under the `.nvmrc` Node version:

```sh
ALT_NODE_BIN=/path/to/another/node/bin node scripts/bench/turbo-invalidation.mjs
node scripts/bench/turbo-concurrency.mjs
node scripts/bench/turbo-pairs.mjs   # writes .bench/turbo-pairs-<time>.json
node scripts/bench/turbo-stats.mjs
```

Each script works in a disposable snapshot under the system temp dir with its own git repo and cache. It never touches this checkout's `server/dist` or the shared cache. `node --test scripts/bench-turbo-gate.test.mjs` covers the gate arithmetic.

## Limits

- One machine, five pairs per scenario per variant, under rising and high background load.
- Client builds, CI and remote caching are out of scope.
- `node_modules` content is not hashed, only the lockfile-resolved dependencies, so run `npm ci` after lockfile changes.

## Decision

The gate was applied to run 2 before any default change, and it failed. `make build` stays `npm run build`. `make build-cached` and `make build-server-cached` stay as opt-in targets, and `make build-uncached` stays as the explicit npm route.

## Rollback

The rollback was rehearsed at 812b6495 in a disposable linked worktree, which was removed afterwards. The rehearsal took these steps:
1. Restore `package.json`, `package-lock.json`, `Makefile` and `.gitignore` from the baseline c0f190ac, and delete `turbo.json`. The four files then matched the baseline exactly. The lockfile had no `turbo` entries and `package.json` had no `packageManager`.
2. Run `npm ci`. Neither `node_modules/turbo` nor `node_modules/.bin/turbo` was installed, and `make build-cached` failed with `No rule to make target`.
3. Run `make build`, which is uncached npm for both workspaces. The guard tests under `scripts/*.test.mjs` still passed 87 of 87.

A digest is the sha256 of the sorted relative paths and file contents, the same method as `scripts/bench/turbo-snapshot.mjs`. The rolled-back build matched the pilot byte for byte:

| Build | Server dist | Client dist |
|---|---|---|
| Pilot, `make build-uncached`, run 1 | `af49af2152da2c4c`/345 | `099646a337e147a2`/35 |
| Pilot, `make build-uncached`, run 2 | `af49af2152da2c4c`/345 | `099646a337e147a2`/35 |
| Pilot, `make build-server-cached` (hit) | `af49af2152da2c4c`/345 | — |
| Rollback, `make build` | `af49af2152da2c4c`/345 | `099646a337e147a2`/35 |

The two pilot runs show that the client build is deterministic.

To roll back for real:
1. Revert the pilot commits, or restore the four files and delete `turbo.json` as in the rehearsal.
2. Run `npm ci`.
3. Delete each worktree's `.turbo/` directory and the shared cache at `$(git rev-parse --git-common-dir)/turbo-cache`. These are not cleaned automatically. Once `.gitignore` no longer lists `.turbo/`, leftover run logs show up as untracked files.

The following files have no effect once Turbo is removed and can be kept as history or deleted:
- `scripts/bench/turbo-*.mjs` call `make build-server-cached` or the Turbo binary and do not import Turbo.
- `scripts/bench/turbo-gate.mjs` and its test `scripts/bench-turbo-gate.test.mjs` are pure and keep passing.

