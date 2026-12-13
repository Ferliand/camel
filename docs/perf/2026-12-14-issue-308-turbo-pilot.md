# Turbo local cache pilot for server builds · issue #308

## Result

Hits pass the #304 criteria and misses fail the miss guard. Under the #308 gate the default `make build` stays on npm until a later change. `make build-cached` stays available as an opt-in.

- Warm hits saved a median of 92.53% CPU, and two concurrent hits saved 91.09%. All ten hit pairs were positive.
- Cold, leaf and shared misses cost a median of 8.57%, 5.10% and 8.47% more CPU. The #308 gate allows at most 5%.
- All 25 pairs were valid. Every Turbo output matched a fresh npm build byte for byte, and Turbo reported the expected hit or miss in every lane.

The gate is the one the user chose for #308. Hit scenarios (warm, parallel) must meet the #304 criteria: five positive paired CPU savings with a median of at least 20%, and correct output. Every miss scenario (cold, leaf, shared) must stay within 5% median CPU overhead.

## Measurements

A is `npm run build --workspace=server` from an empty dist. B is `make build-server-cached`. B's timed step includes its own dist removal, make, `git rev-parse`, `npm exec` and Turbo startup, because that is the real cost of the target. A's dist removal is untimed. Each scenario ran five pairs, alternating AB and BA. Columns show medians. CPU is user plus system time across the process tree from BSD `time -l`, with a resolution of 0.01 s, so it quantises hit CPU by about 3%. Peak is the largest single-process RSS. Load is the one-minute average before the first and last pair. Savings use 100 × (A − B) / A per pair.

| Scenario | Wall ms A/B | CPU s A/B | Peak MiB A/B | Load | CPU savings by pair (%) | Median | Gate |
|---|---|---|---|---|---|---|---|
| cold | 1515 / 1902 | 4.91 / 5.31 | 839.2 / 815.6 | 1.90–3.18 | -8.57, -11.06, -7.71, -9.37, -3.62 | -8.57% | FAIL |
| warm | 1572 / 376 | 5.03 / 0.38 | 860.1 / 84.9 | 3.18–4.29 | 92.49, 92.73, 92.45, 92.53, 92.99 | 92.53% | PASS |
| leaf | 1538 / 1918 | 5.10 / 5.55 | 813.9 / 777.8 | 4.26–5.30 | -17.09, -1.15, -4.18, -10.59, -5.10 | -5.10% | FAIL |
| shared | 1532 / 1885 | 4.98 / 5.47 | 821.6 / 814.7 | 5.19–6.07 | -16.57, -2.43, -8.47, -7.00, -16.47 | -8.47% | FAIL |
| parallel | 3067 / 576 | 12.22 / 1.08 | 683.1 / 85.2 | 5.98–7.15 | 91.00, 91.44, 91.09, 91.28, 90.67 | 91.09% | PASS |

- **cold** empties the shared cache before each pair.
- **warm** primes the current hash before each pair.
- **leaf** writes a new `src/c4-probe.ts`.
- **shared** appends a new `BenchRev` type to `src/validators/http.ts` and imports it from `src/c4-consumer.ts`.
- **parallel** primes the cache, then runs both lanes at once in two worktrees that share one cache. CPU is summed over the lanes and wall time is the makespan.

Every edit uses a random per-run nonce, so no earlier run can turn a miss into a hit. A dry run confirmed that each edit misses. tsc is not incremental here, so leaf and shared do the same work and differ only in input. No Turbo daemon was running before or after.

### Where the miss overhead comes from

Hits on this target cost about 0.38 s CPU, compared with about 0.11 s in #304, which called the Turbo binary directly. `npm exec --no -- turbo --version` costs 0.17–0.19 s CPU, while `node_modules/.bin/turbo --version` costs 0.02 s. The `npm exec` wrapper therefore accounts for roughly 3.5 points of the 8–9% miss overhead. Input hashing, zstd cache writes and `--summarize` account for the rest, but were not separated. Calling the binary directly is a candidate change. It was not measured as a whole and is not part of this pilot.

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

The host was macOS 27.0.1 on an Apple A18 Pro with 8 GiB RAM. Toolchain: Node 22.23.4, npm 10.9.9, Turbo 2.11.14 and TypeScript 7.0.2. The pairs ran at e08b6cc2 plus the C4 working tree, with nonce `1d47a32e`. Ordinary background activity was kept, and the load rose from 1.9 to 7.2 during the run. Run from the repository root under the `.nvmrc` Node version:

```sh
ALT_NODE_BIN=/path/to/another/node/bin node scripts/bench/turbo-invalidation.mjs
node scripts/bench/turbo-concurrency.mjs
node scripts/bench/turbo-pairs.mjs   # writes .bench/turbo-pairs-<time>.json
node scripts/bench/turbo-stats.mjs
```

Each script works in a disposable snapshot under the system temp dir with its own git repo and cache. It never touches this checkout's `server/dist` or the shared cache. `node --test scripts/bench-turbo-gate.test.mjs` covers the gate arithmetic.

## Limits

- One machine, one run of five pairs per scenario, under rising background load.
- Client builds, CI and remote caching are out of scope.
- `node_modules` content is not hashed, only the lockfile-resolved dependencies, so run `npm ci` after lockfile changes.
- Roll back by running `make build-uncached` or `make build`, which is unchanged. The full rollback (remove the targets, `turbo.json`, the dependency and `packageManager`) is verified in a separate step.
