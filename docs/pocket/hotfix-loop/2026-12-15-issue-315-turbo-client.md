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
| AC3 | Run five paired npm/Turbo comparisons per scenario under ordinary load, reporting CPU, wall time, peak RSS and correctness. Apply the agreed gate before changing any default. | FAILING | — |
| AC4 | Pass `make check`, `make test-gate` and CI, and verify the rollback. | FAILING | — |

## Chunks

| # | Scope | Completes | Advances | Status | Commit |
|---|-------|-----------|----------|--------|--------|
| C1 | Client Turbo task + `make build-client-cached`, `build-cached` routes client through it; snapshot harness takes a workspace; client invalidation script with prime/repeat/stale-dist/index.html cases | — | AC1 | DONE | 1129431 |
| C2 | Full client invalidation matrix (tsconfig, vite.config.ts, index.html, public asset, lockfile, declared env, add/rename/delete, stale tsbuildinfo, test-file type error) | AC1 | — | TODO | — |
| C3 | Client concurrency + eviction across worktrees; real hit-rate and disk sample | AC2 | — | TODO | — |
| C4 | Linux (GNU time) timing support in the bench runner | — | AC3 | TODO | — |
| C5 | Client paired benchmark (5 pairs x cold/warm/leaf/shared/parallel), gate applied | AC3 | — | TODO | — |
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

## Amendments
