# Hotfix Loop — #315: Add a Turbo local cache pilot for client builds

- Issue: https://github.com/rfxlamia/camel/issues/315
- Branch: perf/315-turbo-client
- Baseline SHA: 2c0e173
- Education: implement-by-agent (no Pocket Education section in AGENTS.md)
- Sync: off
- Pacing: batch through chunk C6 (authorized 2026-12-15, V: "Lanjut sampai habis")

## Acceptance Criteria (frozen 2026-12-15, issue text verbatim)

Assumed (not yet confirmed by V): measurements run on the Linux cloud container
(4 vCPU, 15 GiB), not the macOS host of #308; the gate is the #308 gate (hits meet
the #304 criteria: five positive paired CPU savings, median >= 20%, correct output;
every miss scenario at most 5% more median CPU).

| AC | Statement | Status | Evidence |
|----|-----------|--------|----------|
| AC1 | Turbo's client `dist` matches a clean npm build, verified by hash after changes to tsconfig, `vite.config.ts`, `index.html`, a `public/` asset, the lockfile, a declared env var, and a source add, rename and delete. No stale files remain. | PASS | `node scripts/bench/turbo-client-invalidation.mjs` → `25/25 checks passed` @ C2 commit (re-verify on final HEAD) |
| AC2 | Verify simultaneous cold writers and cache eviction across worktrees. Measure real hit rates and disk use, since client bundles are larger than server output. | FAILING | — |
| AC3 | Run five paired npm/Turbo comparisons per scenario under ordinary load, reporting CPU, wall time, peak RSS and correctness. Apply the agreed gate before changing any default. | PASS | `node scripts/bench/turbo-pairs.mjs --workspace=client` (nonce 08eb7802): 25 valid pairs, gate FAIL on shared (-6.56%), so no default changes @ C5 commit |
| AC4 | Pass `make check`, `make test-gate` and CI, and verify the rollback. | FAILING | — |

## Chunks

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | Client Turbo task + `make build-client-cached`, `build-cached` routes client through it; snapshot harness takes a workspace; client invalidation script with prime/repeat/stale-dist/index.html cases | — | AC1 | DONE | 1129431 |
| C2 | Full client invalidation matrix (tsconfig, vite.config.ts, index.html, public asset, lockfile, declared env, add/rename/delete, stale tsbuildinfo, test-file type error) | AC1 | — | DONE | 6b844ce |
| C3 | Client concurrency + eviction across worktrees; real hit-rate and disk sample | AC2 | — | DONE | 39bca88 |
| C4 | Linux (GNU time) timing support in the bench runner | — | AC3 | DONE | 3ed4e9a |
| C5 | Client paired benchmark (5 pairs x cold/warm/leaf/shared/parallel), gate applied | AC3 | — | DONE | (C5 commit) |
| C6 | Perf record, AGENTS.md, rollback rehearsal, make check + test-gate | AC4 (CI after PR) | — | TODO | — |

## Log

- 2026-12-15 C1 plan reviewed (APPROVED round 1; 0 CRITICAL, 4 WARNING applied). Plan:
  - `turbo.json` gets `@camel/client#build`: inputs `["$TURBO_DEFAULT$", ".env", ".env.*"]` (tsc -b checks test files via tsconfig.test.json; Tailwind v4 scans the whole package; Vite env files are gitignored), outputs `["dist/**"]`, env `["CAMEL_NODE_VERSION", "VITE_*", "NODE_ENV"]`. `*.tsbuildinfo` stays out of inputs and outputs (noEmit tsconfigs; dist comes only from Vite). Generic `build` stays for the server.
  - `Makefile`: one shared rule for `build-server-cached build-client-cached` using `$(patsubst build-%-cached,%,$@)` for filter and dist (no `define`, make 3.81 safe); `build-cached` = both; help text updated. `build`/`build-uncached` stay npm.
  - Harness: `createSnapshot(prefix, workspace = "server")` in `turbo-snapshot.mjs`; INPUTS adds `client`, LINKS adds `client/node_modules` (guarded by existsSync); dist/src/makeBuild/npmBuild follow the workspace.
  - Test first (e2e): `scripts/bench/turbo-client-invalidation.mjs` with prime (miss), repeat (hit), stale dist file (hit, removed), `index.html` probe (miss, probe in dist). Red before turbo.json/Makefile, green after.
  - Verify: client script 4/4; server `turbo-invalidation.mjs` (prime/repeat at least); `make build-cached` twice (first all miss because turbo.json changed the global hash, second all hit); `node --test scripts/*.test.mjs`; `make lint`.
  - Review notes: root turbo.json edit makes every server cache entry miss once (expected). `build-cached` must not ship before C2 proves the matrix. AGENTS.md line about build-cached goes in C6. `make -j build-cached` runs two Turbo processes at once; covered by C3 concurrency, no `.NOTPARALLEL` (3.81 would serialize the whole Makefile).
- 2026-12-15 C1 red: before Makefile, `node scripts/bench/turbo-client-invalidation.mjs` → 4 FAIL (`exit 2`, no rule). Makefile only (client on generic task): `index.html probe` observed `hit`, turbo `43b59f2868e4ebdf/69` vs npm `fadd6987bc03ba73/69` → 3/4.
- 2026-12-15 C1 verify (Linux container, Node 22.23.5): client script → `4/4 checks passed` (prime miss, repeat hit, stale dist hit, index.html miss; digests equal npm). `ALT_NODE_BIN=/opt/node24/bin node scripts/bench/turbo-invalidation.mjs` → `12/12 checks passed` (server dist `af49af2152da2c4c/345`, unchanged from #308). `make build-cached` x2 → first `@camel/server:build: cache miss` + `@camel/client:build: cache miss`, second both `cache hit` (`FULL TURBO`). `node --test scripts/*.test.mjs` → 143 pass. `make lint` clean. `make test` with CI env (DATABASE_URL, ANTHROPIC_API_KEY) → exit 0: server 1755 passed, client 2393 passed, feature-modules 192 pass.
- Note: Linux client dist has 69 files (the issue's 35 was V's Mac at an older commit).
- 2026-12-15 Batch run authorized by V ("Lanjut sampai habis", 03:07Z); assumptions (Linux container host, #308 gate) kept as stated to V.
- 2026-12-15 C2 plan round 1 BLOCKED (2 CRITICAL: delete cases return to baseline so they hit; `.env.production` is not gitignored and was confounded by process env). Round 2 APPROVED with 2 WARNINGs applied (probe module gets a side effect so Rolldown keeps it; add a tracked-file delete). Reviewed plan:
  - Test first, cases appended to `turbo-client-invalidation.mjs`, each digest-compared with a fresh npm build (npm removes dist only; tsbuildinfo stays, see the tsc note below): (1) `tsconfig.app.json` lib drops "DOM" → fail in both, marker `error TS`; (2) `vite.config.ts` `assetsDir: "c2assets"` → miss, `dist/c2assets/` present, `dist/assets/` absent; (3) `public/robots.txt` probe line → miss; `public/c2-probe.txt` add → miss, present; delete → hit on prime hash, absent; tracked `public/sitemap.xml` delete → miss, absent; restore → hit on prime hash; (4) lockfile `date-fns` version → miss (digest equality trivial); (5) `main.tsx` logs `import.meta.env.VITE_BENCH_PROBE`: process value token A → miss, B → miss (only B isolates env hashing); no process value, gitignored `client/.env.local` value C → miss, D → miss; unlink + restore → hit on prime hash; `ANTHROPIC_API_KEY` → hit on prime hash, value in no dist file; (6) `src/c2-probe-a.ts` with a top-level `console.log(marker)` and a dynamic import in main.tsx → miss, marker in a chunk; edit only the probe → miss, old marker gone; rename to `c2-probe-b.ts` → miss, no `c2-probe-a` chunk; delete + restore main.tsx → hit on prime hash, no probe chunk; (7) garbage `tsconfig.app.tsbuildinfo` alone → hit on prime hash, npm succeeds with equal digest; (8) type error in `src/types.test.ts` → fail in both, marker `types.test.ts` (tsconfig.test.tsbuildinfo from the last good build present); (9) final revert → hit on prime hash.
  - Harness: `expect: "fail"` needs nonzero make exit, npm failing too and `failMarker` in both outputs; `primeHit` helper.
  - Red: drop `VITE_*` from the client env, then `.env`/`.env.*` from its inputs; env cases must FAIL; restore turbo.json (`git diff --quiet turbo.json`).
  - Implementation: none expected; fix only the client task or Makefile rule if a case truly fails.
  - Verify: script all PASS, guard tests, `make lint`, `make test` (CI env).
- tsc note (reviewer checked tsc 7.0.2): with noEmit the client tsbuildinfo holds only version/root/packageJsons, no file hashes or diagnostics; `tsc -b` reports outputs missing and re-checks every run; garbage tsbuildinfo is rebuilt. So tsc never skips checking because of stale build info, and dist comes only from Vite. tsbuildinfo is neither a Turbo input nor output.
- 2026-12-15 C2 red A (drop `VITE_*` from the client env): env cases still PASS, because Turbo's Vite framework inference already adds `VITE_*`; the explicit entry stays as a guard if inference is turned off. Three source cases failed only from a test bug (probe had no export → TS2306); probe now ends with `export {};`.
- 2026-12-15 C2 red B (drop `.env`/`.env.*` from inputs): `declared env from client/.env.local (D)` observed `hit`, turbo `0cec0207bee3374e/69` (stale bundle with value C) vs npm `bd596f11c484b7a8/69` → 24/25. turbo.json restored (`git diff --quiet turbo.json`).
- 2026-12-15 C2 verify: `node scripts/bench/turbo-client-invalidation.mjs` → `25/25 checks passed` (tsconfig lib fail in both; assetsDir miss; robots.txt miss; public add miss / delete hit on prime hash; tracked sitemap.xml delete miss, absent / restore hit; lockfile miss; VITE_BENCH_PROBE process A/B miss; .env.local C/D miss; probe removed hit; secret env hit, value in no dist file; source add/edit/rename miss, delete hit with no probe chunk; garbage tsbuildinfo hit + npm ok; test-file type error fail in both; final revert hit on prime hash `2b57a6d9d1a26fb6`). Guards 143 pass, `make lint` clean, `make test` (CI env) exit 0.

- 2026-12-15 C3 plan round 1 BLOCKED (shallow clone: no client/src history to replay; warnings: e2e red not red since parseTurbo ignores the package, per-task stats, client summaries ~81 KB vs the Makefile's ~55 KB, unattributed disk bucket, `make -j build-cached` not covered). `git fetch --deepen=60 origin main` fixed the history. Round 2 APPROVED with 3 WARNINGs applied (replay with `git restore --source=<sha>` so missing files go; expected replay outcomes written before running; the -j2 step changes file content, not timestamps). Reviewed plan:
  - Unit first: `parseRunSummary(summary, "@camel/client#build")` reads the client task, default still server, missing task → null; then `parseRunSummary(summary, taskId = SERVER_TASK)`.
  - e2e first: `turbo-concurrency.mjs --workspace=server|client` (default server, unknown → exit 2); every build row also requires `@camel/<ws>:build: cache` in the output (red: client arg before support builds the server and fails). Client probe rewrites `main.tsx` from its saved original plus `import("./c3-probe");` and writes `c3-probe.ts` = side-effect log + `export {}`; eviction filter `@camel/<ws>`, `ev.code === 0`. Green: client 13/13, server 13/13.
  - `turbo-stats.mjs`: per worktree hit/miss per task (server, client), summaries without a task don't count for it; disk per task by mapping `tasks[].hash` to `<hash>.tar.zst|-meta.json|-manifest.json`, plus unattributed, adding up to the total. I/O glue, no unit test.
  - Real sample: count the 4 existing C1/C2 summaries; second worktree at HEAD: build, then `git restore --source=<sha> -- client/src` for 53f7339, adf1dde, 3433188, 03ce1d3, then restore HEAD and build. Expected before running: hit, miss, miss, miss, hit, hit (the three older commits differ only in client tests, which are client inputs because `tsc -b` checks them; 03ce1d3 equals HEAD's client/src). Failed builds skipped, summary deleted, reason recorded. One `make -j2 build-cached` after appending a comment to a server and a client source file (both miss), restore, `make build-cached` (both hit), git status clean. Rates labelled as scripted replay plus organic runs.
  - Makefile comment: measured server and client summary sizes replace "~55 KB".

- 2026-12-15 C3 red: unit `parseRunSummary(summary, "@camel/client#build")` → `not ok 4` (8 pass, 1 fail). e2e with `--workspace=client` and the task-name check before client support → `2/13 checks passed` (it built `@camel/server`).
- 2026-12-15 C3 harness bug found: with client support, B's hash differed from A's (A `2b57a6d9d1a26fb6`, B `e41924d2f9bcc37a`); B's `$TURBO_DEFAULT$` inputs held `node_modules` and `node_modules/.bin/nanoid`. Turbo in a linked worktree ignores the common `.git/info/exclude`, so the snapshot's node_modules symlinks (not matched by `node_modules/`) became client inputs. Fix: the snapshot lists the symlinks in its own committed `.gitignore` instead. Real worktrees have real node_modules directories, so this only hit the harness; but a personal `.git/info/exclude` entry for an untracked client file would not be honoured by Turbo in a linked worktree (extra misses, never stale output).
- 2026-12-15 C3 verify: `node scripts/bench/turbo-concurrency.mjs --workspace=client` → `13/13 checks passed` (3 rounds concurrent cold A+B, 100% overlap, both = npm, then hit/hit; TURBO_CACHE_MAX_AGE=1s dry-run eviction 3->0 files, B miss same hash, rebuild = npm, hit; manual prune same). Server default → `13/13`. `turbo-client-invalidation.mjs` → `25/25` (prime hash `2b57a6d9d1a26fb6` unchanged), server `turbo-invalidation.mjs` → `12/12`. `--workspace=nope` → exit 2. Guards 144 pass, `make lint` clean.
- 2026-12-15 C3 real sample (4 organic C1/C2 `make build-cached` summaries in the main clone, plus a scripted replay): second worktree at HEAD after `npm ci`: HEAD hit (entry built by the main clone), 53f7339 miss, adf1dde miss, 3433188 miss, 03ce1d3 hit, HEAD hit = 3/6, as predicted before running. The three misses are commits that changed only client tests: tests are client inputs because `tsc -b` type-checks them, so a test-only change rebuilds the bundle (unlike the server task). Then `make -j2 build-cached` after appending a comment to server/src/index.ts and client/src/main.tsx: both exit 0, both miss; restored, `make build-cached`: both hit; git status clean. `turbo-stats.mjs`: main clone server 2/2, client 2/2; sample client 3/3; total client 5 hits / 5 misses (50%), server 2/2 (50%). Cache: server 2 entries 0.67 MiB (0.33 each), client 5 entries 7.65 MiB (1.53 each), total 8.32 MiB, nothing unattributed. Summaries: client about 80 KB per run (10 runs), server about 55 KB (4). Sample worktree removed after the stats run. Makefile comment now gives both sizes.

- 2026-12-15 C4 plan reviewed (APPROVED round 1; 1 WARNING applied: the e2e writes every page of a 100 MB buffer and asserts > 100 MiB, since Node alone uses ~40-50 MiB). Plan:
  - Tests first in `scripts/bench.test.mjs`: `parseGnuTime` for `-f "%e real %U user %S sys %M maxrss_kib"` (KiB*1024; "Command exited with non-zero status" not abnormal; "Command terminated by signal" abnormal; empty → nulls); `platformTiming(file, platform)` (darwin → BSD argv + parseBsdTime, linux → GNU argv + parseGnuTime, else throw); e2e `runStep` through the real `/usr/bin/time` (skipped when absent): userS > 0.1, maxRssBytes > 100 MiB.
  - `runStep` takes optional `parseTime` (default parseBsdTime, so macOS-only `scripts/bench.mjs` is untouched); `turbo-pairs.mjs` uses `platformTiming`.
  - Review notes: GNU `%M` = ru_maxrss in KiB, largest waited process, same meaning as BSD bytes; status lines go into the `-o` file; `-o` truncates; GNU time exits 128+sig, so a signalled step reads failed + abnormal (gate unaffected: non-zero exit); `psGroupRss` works on procps because detached children are session leaders; Linux numbers are not comparable with #308's macOS numbers.
  - This container gets the Debian `time` package (container only, no repo dependency).

- 2026-12-15 C4 red: `node --test scripts/bench.test.mjs` → SyntaxError, `parse.mjs` has no export `parseGnuTime` (1 fail). Container got the Debian `time` package 1.9-0.2build1 (`/usr/bin/time --version` prints "GNU Time UNKNOWN" on this build); no repo dependency.
- 2026-12-15 C4 verify: `node --test scripts/*.test.mjs` → 147 pass, 0 fail, 0 skipped (the real-time e2e ran: 100 MiB touched buffer, 400 ms loop). `make lint` clean. `turbo-pairs.mjs` now times through `platformTiming`; the full run is C5.

- 2026-12-15 C5 plan reviewed (APPROVED round 1; 4 WARNINGs applied). Plan:
  - Unit first: `pairTarget(ws)` in `turbo-gate.mjs` gives npm argv, make argv and task id for server/client, throws otherwise.
  - `turbo-pairs.mjs --workspace=server|client` (default server, unknown → exit 2). Client leaf: `src/c5-probe.ts` (side-effect log + `export {}`) imported from main.tsx rewritten from its saved original; client shared: `git checkout` then append `export type BenchRev` to `src/types.ts` (type barrel imported by ~130 files) plus `src/c5-consumer.ts` imported the same way; both reset before every write. cold/warm/parallel unchanged. Raw JSON adds workspace, platform, CPU count; file name has the workspace.
  - Registered before running: one client run. If any pair is invalid, rerun the whole benchmark once and report both runs. Low-load run (idle container), loads recorded. Linux numbers, not comparable with #308 (macOS). leaf and shared do the same work (tsc -b noEmit rechecks everything, Vite rebundles everything); they differ only in input.
  - No default changes in C5 even on a full PASS: host assumption not confirmed by V, V builds on macOS, and `make build` is one npm build for both workspaces. Record PASS/FAIL; ask V before any flip.

- 2026-12-15 C5 red: `node --test scripts/bench-turbo-gate.test.mjs` → SyntaxError, no export `pairTarget`. Green: 10 pass. `--workspace=nope` → exit 2. Guards 148 pass, lint clean.
- 2026-12-15 C5 run 1 (the registered run; all 25 pairs valid, so no rerun): `node scripts/bench/turbo-pairs.mjs --workspace=client` at 3ed4e9a plus the C5 working tree, nonce `08eb7802`, Linux 4 vCPU, Node 22.23.5, GNU time 1.9. Load (1-min) 0.67 at the start, rising to 4.71 from the benchmark's own builds; no other workload. Turbo daemons before/after 0/0. Medians (A npm / B Turbo):
  | Scenario | Wall ms A/B | CPU s A/B | Peak MiB A/B | Load | CPU savings by pair (%) | Median | Gate |
  |---|---|---|---|---|---|---|---|
  | cold | 3547 / 3482 | 11.47 / 10.97 | 987.7 / 952.9 | 0.67–1.96 | 2.69, -5.88, -4.04, 6.64, -18.92 | -4.04% | PASS |
  | warm | 3828 / 106 | 12.35 / 0.10 | 966.1 / 76.3 | 2.12–2.33 | 99.12, 99.23, 99.19, 99.21, 99.02 | 99.19% | PASS |
  | leaf | 3774 / 3745 | 12.35 / 12.02 | 1010.0 / 974.9 | 2.50–3.24 | 0.00, 14.68, 2.67, -11.38, 3.68 | 2.67% | PASS |
  | shared | 3714 / 4031 | 11.89 / 12.56 | 979.4 / 954.8 | 2.90–3.06 | -6.56, -9.54, 8.66, -6.80, 8.96 | -6.56% | FAIL |
  | parallel | 5877 / 121 | 21.50 / 0.20 | 1017.5 / 78.1 | 2.75–4.71 | 99.21, 99.05, 98.98, 99.24, 99.15 | 99.15% | PASS |
  Every Turbo output matched a fresh npm build and Turbo reported the expected status in every lane. Gate FAIL (shared). Miss pairs spread from -19% to +15%, so miss medians are noise-dominated at a few points; the client build (~11-13 s CPU) makes Turbo's fixed overhead a smaller share than on the server. Decision: no default changes; `make build` stays npm, `build-cached`/`build-client-cached` stay opt-in. Linux numbers, not comparable with #308's macOS runs.

## Amendments
