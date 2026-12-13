# Pre-push compiler checks · issue #304

## Decision

Adopt the shorter hook. Keep the ref check, lint and both workspace builds. Keep the standalone typecheck command and CI. A server build runs `tsc -p tsconfig.json` and a client build runs `tsc -b && vite build`. The server includes the same production sources as its standalone check. The client project has no emit. The hook guard pins both build commands and the root chain.

Median paired CPU savings were **37.05%** (35.42–37.59%). All five pairs exceeded 20%. Median elapsed time fell from **31.53 to 20.26 seconds**. These are contemporaneous controls under daily load. The earlier 40.52-second baseline came from a different window and was excluded from the calculation.

| Pair | CPU A/B (s) | CPU saved | Wall A/B (s) | Peak A/B (MiB) | Group A/B (MiB) | Starting load A/B |
|---|---|---|---|---|---|---|
| 1 | 70.01 / 45.16 | 35.49% | 31.04 / 20.26 | 957.00 / 1084.09 | 1199.30 / 1232.00 | 3.18 / 4.25 |
| 2 | 74.00 / 46.28 | 37.46% | 33.05 / 21.57 | 969.45 / 1004.31 | 1103.58 / 1225.42 | 4.32 / 4.28 |
| 3 | 74.54 / 48.14 | 35.42% | 34.04 / 22.41 | 924.02 / 1055.22 | 1091.34 / 1285.59 | 4.89 / 9.67 |
| 4 | 71.50 / 45.01 | 37.05% | 31.16 / 19.33 | 943.59 / 1017.52 | 1147.64 / 1164.94 | 8.45 / 6.45 |
| 5 | 71.62 / 44.70 | 37.59% | 31.53 / 20.18 | 1059.50 / 959.12 | 1213.12 / 1130.30 | 6.86 / 5.88 |

CPU is user plus system time, with savings calculated as 100 × (A − B) / A per pair. Median peak single-process RSS rose from 957 to 1,018 MiB. Sampled process-group RSS rose from 1,148 to 1,225 MiB. The decision uses the CPU criterion. The experiment does not establish a memory improvement. Sampling at 250 ms can miss spikes and double-count shared pages.

## Replay

Use two clean linked worktrees at `8f766fbdda19fce7aead4b6dbbae0dfb638df99e` with the same lockfile and installed dependencies. Run from B with A at `../dx-perf-b`. The run used Node 22.23.4, npm 10.9.9, TypeScript 5.9.3, Vite 6.4.3 and Biome 2.5.0 on a six-core Apple A18 Pro with 8 GiB RAM. Local run ID: `2026-12-13T12-03-33-463Z-warm`.

Copy the entry point one directory below the root and redirect its imports. The only measurement change skips the standalone check in B. This reproduces the historical experiment without changing either tracked hook.

```sh
mkdir -p .bench
python3 - <<'PYTHON'
from pathlib import Path
s = Path('scripts/bench.mjs').read_text().replace('"./bench/', '"../scripts/bench/')
loop = 'for (const step of SCENARIOS[name].steps) {'
assert s.count(loop) == 1
skip = 'if (cwd === root && name === "prepush" && step.label === "typecheck") continue;'
Path('.bench/c3.mjs').write_text(s.replace(loop, loop + chr(10) + skip))
PYTHON
node .bench/c3.mjs --scenarios prepush --trials 5 --peers ../dx-perf-b --interleave
```

One unmeasured warm-up per lane preceded five sequential AB pairs. Every recorded A ran npm scripts lint, typecheck and build. Every B ran lint and build. All steps exited zero. The benchmark excludes Git ref validation and network transfer. The fixed order may favor B through shared OS caches.

## Correctness and trade-offs

- SHA-256 comparison by relative path after the last pair found identical output in all 353 server and 35 client files under the two dist directories.
- In separate temporary directories under the checkout, copy each workspace tsconfig and create `src/probe.ts` with `export const x: number = 1;`. Change the initializer to `"bad"` and then to `2`. At each revision run the local `tsc --noEmit` followed by the workspace compiler command above without clearing build info. Both checks passed the valid revisions and rejected the invalid one with identical TS2322 diagnostics in each workspace.
- The server compiler can emit JavaScript even on a type error. The fixture confirmed this. The hook still fails, but local dist files can change on failed pushes. Rebuild after correcting errors before running emitted code. A client error can also occur after the server has built. The client build can reuse TypeScript build info.
- Run `node --test scripts/bench.test.mjs` on the delivery commit. The hook test stubs npm to verify ref mismatch rejection, lint and build failure propagation, and success order. To roll back, restore the standalone typecheck between lint and build in the hook and benchmark and update the routing assertions together.
