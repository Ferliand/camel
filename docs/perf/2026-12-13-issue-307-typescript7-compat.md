# TypeScript 7 compatibility checks · issue #307

These checks cover the default switch from TypeScript 5.9.3 to 7.0.2. They compare peer A, main at b6fd46f9 with TypeScript 5.9.3 and a single client program, against peer B, this branch at 8bf6445a with TypeScript 7.0.2 and separate client app and test programs. Both peers ran on Node 22.23.4. The [adoption comparison](2026-12-13-issue-307-typescript7-adoption.md) covers CPU, wall time and peak RSS.

## Diagnostics

The driver uses the same compiler commands as each workspace's `typecheck` script, with `--pretty false` added. B's client runs its app and test programs separately and unconditionally, and their diagnostics are combined. A cold run deletes the workspace's `typecheck*.tsbuildinfo` first. A warm run reuses the cache from the previous run. Diagnostics are compared on file, line, column and code. Message text is compared separately.

On the clean tree, A and B report no diagnostics and exit 0 in both workspaces, cold and warm.

The driver applied each probe to both peers. For each probe it ran a warm check from the clean cache, restored the file and ran warm again, then reapplied the probe, ran cold, restored and ran warm again.

| Probe | Edit | A exit | B exit (app, test) | Diagnostics A / B | Keys and messages |
|---|---|---|---|---|---|
| a | `server/src/core/position.ts` leaf: `export const __probeA: number = "x";` | 2 | 1 | 1 / 1 TS2322 | identical |
| b | `POSITION_GAP` becomes `"1024"`, breaking callers in other files | 2 | 1 | 18 / 18 | identical |
| c-control | `process.env.X` in a server file | 0 | 0 | 0 / 0 | identical |
| c | `process.env.X` in `client/src/shared/title.ts` | 0 | 1, 0 | 0 / 1 TS2591 | intended change |
| d | TS2322 in `client/src/shared/title.test.ts` | 2 | 0, 1 | 1 / 1 TS2322 | identical |
| e | missing `}` in `client/src/shared/title.ts` | 2 | 1, 1 | 1 / 1 TS1005 | identical |

Warm and cold runs produced the same results for every probe. After each file was restored, the next warm run exited 0 in both peers, so a stale cache did not leave errors behind. TypeScript 7 exits 1 on type errors, where 5.9.3 exits 2. No repository script, hook or CI step tests for a specific exit code.

Probe c is the intended behavior change. Under 5.9.3 the single client program pulled in every hoisted `@types` package, including the server's `@types/node`. Browser code could therefore use `process` without an error. B's app program has `types: []` and rejects it. Server code still sees Node globals in both peers, as the control probe shows.

The same client file breaks both B programs in probe e, because the test program also compiles it. The combined set contains one diagnostic. The client `typecheck` script chains the two programs with `&&`, so it stops at the first program that fails.

## Emitted output

Each peer deleted `server/dist`, `client/dist` and its build info, then ran `make build`.

- **Server:** 345 files in each peer, with identical relative paths and bytes.
- **Client:** 35 Vite files in each peer, with identical paths and bytes. Vite does not run `tsc`, so the split config does not change its output.

## Server runtime smoke

Both peers ran this sequence, one after the other, against an isolated database:

- Create the scratch database `camel_ts7_307_smoke` with `createdb` in the shared Postgres container. It is dropped by a trap when the script exits.
- Copy `server/src/db/*.sql` into `server/dist/db` after the emit comparison, as the Dockerfile does.
- Run `node dist/db/migrate.js`, then `node dist/index.js` with these overrides:
  - `DATABASE_URL` set to the scratch database
  - `REDIS_URL=redis://localhost:6379/15`
  - `BACKGROUND_JOBS=off`
  - the peer's own `PORT`
  - all other values from the peer's `server/.env`

| Peer | Compiler | Migrate | `GET /health` | SIGTERM |
|---|---|---|---|---|
| A | 5.9.3 | exit 0 | 200 after 2 s | exit 0 |
| B | 7.0.2 | exit 0 | 200 after 2 s | exit 0 |

A first attempt with `NODE_ENV=production` failed in both peers in the same way. Production config validation rejects the worktree's different `APP_BASE_URL` and `CLIENT_URL` origins. That is a config check, unrelated to the compiler.

## Production builder

The Dockerfile's builder stage uses `node:22-alpine` (musl). `deploy/deploy.sh` builds for `linux/amd64`. From B, the command was:

```sh
docker build --platform linux/amd64 --target builder -t <tag> .
```

It ran on Apple silicon under emulation:
- `npm ci --workspace=server --ignore-scripts` installed only `@typescript/typescript-linux-x64`.
- `tsc -v` printed 7.0.2 inside the container, on x86_64, Alpine 3.25.0 and Node 22.24.0.
- `npm run build --workspace=server` succeeded.

TypeScript 7.0.2 publishes no separate musl package, and the linux-x64 binary ran on Alpine without one. All 345 SHA-256 hashes from the container's `server/dist` matched B's local build. The image was removed afterwards.

The repository has no `.dockerignore`. `COPY server/` therefore copies the host's `server/node_modules` over the container's install. Locally that directory holds only pure-JavaScript `@noble` and `better-auth` packages and no compiler, so the switch does not change this existing exposure.

The first two build attempts failed. One was a script error and one was a Docker Hub `Bad Gateway`. Pulling `node:22-alpine` again fixed it, and neither failure involved TypeScript.

## Concurrent builds and worker limits

### TypeScript 7 worker options

Defaults come from the typescript-go sources `internal/tsoptions/declscompiler.go`, `declsbuild.go` and `internal/compiler/checkerpool.go`.

| Option | Default | Effect |
|---|---|---|
| `--checkers <n>` | 4, or 1 with `--singleThreaded` | Type checkers per project. They run as goroutines that share one program, capped at the project's file count. |
| `--builders <n>` | 4, or 1 with `--singleThreaded` | Projects built at once in `tsc -b` mode. The client's solution config has two. |
| `--singleThreaded` | off | Sets both to 1. |

The npm `tsc` wrapper replaces itself with the native binary. Each compiler is therefore one process with Go threads, and process-group sampling covers it. TypeScript 5.9.3 has no equivalent options.

### Method

Each job is the compiler half of one worktree's `make build`. It runs `tsc -p tsconfig.json --outDir <unique dir>` for the server, then `tsc -b --force` for the client in that job's private copy of `client/`. Vite is excluded. With `--force`, concurrent jobs never read each other's build info, and the private copies keep them from writing the same files.

The driver launched one job (k=1) or three at once (k=3) from a single `sh -c '(job)& (job)& (job)& wait'`. There were four variants:
- A: main with 5.9.3
- B: 7.0.2 with defaults
- B `--checkers 2`, plus `--builders 1` for the client
- B `--singleThreaded`

Each variant ran three repetitions, with the order rotated per repetition.

Each run was guarded:
- **Before a run:** at least 35% of memory free, swap at or below 2.5 GiB, and one-minute load at or below baseline + 1.5, where the baseline was 2.67. If these conditions did not clear within three minutes, the run was skipped.
- **During a run:** the process group was killed when its summed RSS passed 4.5 GiB or swap grew by more than 512 MiB. Aborted runs record no CPU or makespan.

Aggregate peak is the process group's summed RSS, sampled every 250 ms. It is a lower bound on the true peak. Max process RSS comes from BSD `time`. Every completed job emitted the same 345 server files as its compiler's reference build. The private copies compiled the same 749 client inputs with no diagnostics. The repository's git status and build-info timestamps were unchanged afterwards.

### Results

Values are min / median / max over completed runs. Runs are listed as ok / aborted / skipped. Swap Δ is the largest growth seen in any run for that variant.

| Variant | k | Runs | Aggregate peak MiB | Max process MiB | CPU s | Makespan s | Swap Δ MiB |
|---|---|---|---|---|---|---|---|
| A 5.9.3 | 1 | 2 / 0 / 1 | 709 / 732 / 755 | 752 / 760 / 768 | 24.4 / 24.9 / 25.4 | 10.8 / 11.2 / 11.6 | 0 |
| B default | 1 | 3 / 0 / 0 | 818 / 944 / 960 | 876 / 961 / 981 | 10.1 / 10.3 / 10.6 | 2.6 / 2.7 / 3.0 | 0 |
| B `--checkers 2` | 1 | 3 / 0 / 0 | 625 / 643 / 655 | 656 / 663 / 689 | 6.2 / 6.7 / 7.8 | 2.4 / 2.7 / 3.5 | 0 |
| B `--singleThreaded` | 1 | 3 / 0 / 0 | 473 / 501 / 531 | 518 / 534 / 554 | 4.1 / 4.4 / 4.5 | 3.1 / 3.7 / 4.8 | 0 |
| A 5.9.3 | 3 | 0 / 1 / 2 | — | — | — | — | 576 (aborted) |
| B default | 3 | 1 / 1 / 1 | 1488 | 597 | 41.1 | 11.3 | 561 (aborted) |
| B `--checkers 2` | 3 | 3 / 0 / 0 | 1330 / 1420 / 1428 | 534 / 551 / 664 | 26.4 / 28.4 / 28.8 | 5.9 / 8.3 / 8.3 | 198 |
| B `--singleThreaded` | 3 | 1 / 0 / 2 | 1183 | 456 | 19.5 | 7.7 | 475 |

This 8 GiB host started with 1.4 GiB of swap in use. Swap rose to 2.5 GiB during the session, mostly from the background applications running at the time and from earlier runs. Under that pressure, three concurrent builds with either compiler's defaults could push swap past the guard. A with 5.9.3 never completed a three-job run, and B with defaults completed one of three. With `--checkers 2` B completed all three without tripping the guard, and the max process RSS also falls with fewer checkers.

An earlier run of the same matrix had no load gate, so it does not meet the plan and is excluded. In that run, B with defaults completed all three k=3 runs with aggregate peaks of 1697 / 1770 / 1939 MiB. Under its load of 6 to 27, A with 5.9.3 reached 1241 to 1675 MiB.

Fewer checkers also cost less CPU on this six-core host without a longer makespan:
- **One build:** `--checkers 2` used 6.7 s of CPU against 10.3 s with defaults, with the same 2.7 s makespan.
- **Three builds:** `--checkers 2` used 28.4 s against 41.1 s, and finished in 8.3 s against 11.3 s.

Thread counts sampled from `ps -M` include each job's shell and the Go runtime's own threads, so they are not checker counts. With one job they were 67 for defaults, 49 for `--checkers 2` and 14 for `--singleThreaded`.

### Guidance

The rule was set before the run: if the default configuration is aborted or exceeds the memory thresholds with three concurrent builds, the record recommends a limit. Defaults were aborted once, so the recommendation applies.

When several worktrees build or typecheck at once on a memory-constrained machine, run the compiler directly with `--checkers 2`. Add `--builders 1` for the client's `tsc -b`. That keeps three concurrent builds within the guard here and uses less CPU. The workspace scripts keep TypeScript 7's defaults, because this change set does not change script defaults. Setting `--checkers 2` in the scripts is a candidate follow-up. It should be measured on CI hardware first.

Limits:
- one host, three repetitions and many skipped runs
- swap state was carried over between runs and could not be reset
- aggregate peaks are sampled lower bounds
- Vite bundling was not measured

## Compiler versions per tool

This section checks the branch against Microsoft's TypeScript 7 migration guidance. Tools that only type-check or emit run on 7.0.2. The one tool that calls the compiler's JavaScript API runs on 6.0, as the guidance recommends.

| Tool | Compiler | Notes |
|---|---|---|
| `tsc`, `tsc -b`, server emit (`npm run typecheck`, `npm run build`) | 7.0.2 | `node_modules/.bin/tsc` links to `../typescript/bin/tsc`. `tsc -v` prints 7.0.2 at the root, in `client` and in `server`. |
| Vite, esbuild, tsx, Vitest | none | They strip types without calling `tsc`, so the compiler change does not affect them. |
| Inline-400 guard (`scripts/check-inline-400.mjs`) | 6.0.3 | Uses the AST API through the exact alias `"typescript-6": "npm:typescript@6.0.3"`. |
| kysely-codegen through cosmiconfig | 7.0.2, unused | cosmiconfig calls `require("typescript")` only to load a `.ts` config file. The repo has none, and no script runs kysely-codegen. A future `.ts` codegen config would fail because 7.0.2 has no `transpileModule`. Use a JSON or JS config instead. |
| `node_modules/.bin/tsserver` | 6.0.3 | TypeScript 7 ships no `tsserver` bin, so npm links the alias's bin. For TypeScript 7 behavior, editors use the TypeScript 7 language server extension (`TypeScriptTeam.native-preview` in VS Code). |
| `camel-lottie/` | ~5.7 | This standalone project sits outside the npm workspaces and is unchanged. It still uses `baseUrl`, which TypeScript 7 rejects, so moving it needs separate work. |

The guard uses 6.0 because TypeScript 7.0 has no JavaScript compiler API. The guidance keeps API consumers on 6.0 until the TypeScript 7 API ships. That API has a different shape, so moving the guard will need a code change. Before the switch, every tracked `.ts`, `.tsx`, `.mts` and `.cts` file (1374 files) was scanned with 5.9.3 and then with 6.0.3. Both runs reported the same single finding, the allowlisted `server/src/validators/http.ts:52`. `node --test scripts/check-inline-400.test.mjs scripts/check-inline-400.wiring.test.mjs` passed 21 of 21.

Do not use Microsoft's compatibility package `@typescript/typescript6` here. In a probe, `@typescript/typescript6@6.0.2` installed beside `typescript@7.0.2` pulled in `@typescript/old` (`npm:typescript@^6`). npm then linked `node_modules/.bin/tsc` to 6.0.3, so every `tsc` script would have run the old compiler. The plain alias `typescript-6` left `.bin/tsc` on 7.0.2 with either key order in `package.json`.

### Skipped 6.0-first step

The guidance suggests adopting 6.0 first and checking declaration output under `stableTypeOrdering`. This branch went straight from 5.9.3 to 7.0.2. The direct comparison covers the risk that step guards against:
- Diagnostics matched across the probes, apart from the intended TS2591.
- Server emit matched across all 345 files, including declarations, on macOS and in the Linux production builder.
- Client output was byte-identical.

The repo publishes no library declarations, so declaration ordering affects no consumers.

## Rollback

The rollback was rehearsed in a disposable worktree created from this branch at ea3b1ace. Revert the compiler switch first, then the client config split:

```sh
git revert --no-commit 8bf6445a 43cfe1bd   # TypeScript 7.0.2 switch, then the client split
git commit
rm -rf node_modules client/node_modules server/node_modules && npm ci
find . -name '*.tsbuildinfo' -not -path './node_modules/*' -delete
```

Revert both commits. On 5.9.3 the split client config costs 56–83% more client CPU (see the [adoption comparison](2026-12-13-issue-307-typescript7-adoption.md)). Reverting only the compiler switch is valid, but slower. The same revert also restores the pinned scripts in `scripts/bench.test.mjs`, `scripts/bench/scenarios.mjs` and `client/index.md`.

Rehearsal results:
- The revert applied without conflicts.
- Against main at b6fd46f9, `client/package.json`, `server/package.json` and `client/tsconfig.json` were identical. `package.json` and `package-lock.json` differed only by the `typescript-5` alias.
- `npm ci` removed every `@typescript/*` platform package.
- `tsc -v` printed 5.9.3 at the root, in `client` and in `server`.
- `make typecheck`, `make build` and `make check` exited 0, and `npm run test:guards` passed 79 of 79.

The guard alias stays. It was added as `typescript-5` in 68265689 and moved to `typescript-6` (6.0.3) after this rehearsal (see [Compiler versions per tool](#compiler-versions-per-tool)). Either version keeps the inline-400 guard independent of the workspace compiler, so a rollback today leaves `package.json` and `package-lock.json` differing from main only by the `typescript-6` alias. The perf records stay as history. The AGENTS.md worker-limit line from ea3b1ace applies only to TypeScript 7, so remove it if the rollback ships.

Two caches need regenerating after a rollback. Delete the compiler's `*.tsbuildinfo` files, as above. Editors that use the workspace TypeScript should also be restarted.
