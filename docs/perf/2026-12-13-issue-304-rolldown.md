# Vite 8 and Rolldown · issue #304

## Decision

Defer migration until route-level JavaScript delivery is addressed. The candidate exceeded the CPU threshold in all five pairs, but the three public routes requested about 47% more JavaScript by local gzip size. Measure a revised chunk strategy and authenticated routes before rollout. The experiment changed Vite and its React plugin together, so it cannot isolate Rolldown's contribution.

## Bundling results

A used Vite 6.4.3, Rollup 4.62.0 and @vitejs/plugin-react 4.7.0. B used Vite 8.4.2, Rolldown 1.4.0 and @vitejs/plugin-react 6.3.1. The installed React plugin in A declares support only through Vite 7. Tailwind and @tailwindcss/vite were 4.3.1 in both. The host ran macOS on Apple A18 Pro with 8 GiB RAM, Node 22.23.4 and npm 10.9.9.

| Median | A | B | Paired reduction |
|---|---:|---:|---:|
| CPU seconds | 10.79 | 2.00 | 81.46% |
| Elapsed seconds | 4.820 | 0.763 | 84.23% |
| Single-process peak RSS MiB | 1103.27 | 622.56 | 44.32% |
| Sampled group RSS MiB | 1158.00 | 523.03 | 51.86% |
| Initial one-minute load | 3.42 | 3.54 | — |

CPU is user plus system time. Paired CPU reductions in order were 79.84%, 81.72%, 81.73%, 81.13% and 81.46%. Compute each as 100 × (A − B) / A before taking the median. Group RSS samples every 250 ms can miss short peaks, particularly for B. Fixed A-first order can favor B. These are warm bundling measurements only. They exclude TypeScript, installation and dev startup.

## Output and browser checks

| Artifact | A bytes | B bytes |
|---|---:|---:|
| All JS, raw | 3,016,275 | 3,148,491 |
| All JS, individually gzipped | 842,637 | 822,011 |
| All CSS, raw | 104,634 | 105,107 |
| All CSS, gzipped | 17,025 | 16,961 |
| Public files | 778,453 | 778,453 |
| JS requested per public route, gzipped | 550,726 | 811,486 |

JS file count fell from 23 to 11. Each public route requested one JS file in A and two in B. The smaller total compressed bundle masks a larger initial payload. Sizes use gzip level 9 on local files, not production transfer measurements. B warned about ineffective dynamic imports for the agent and tracker barrels and direct eval in lottie-web. A also reported chunk dependency warnings. The warnings alone do not establish the cause of the payload change.

All builds exited zero. Sorted output paths and SHA-256 hashes were stable across each lane's warm-up and five measured builds. Public files matched the inputs byte for byte. Local entry assets referenced in index.html existed.

Playwright 1.65.2 ran headless Chromium on warm-up and final outputs. Use a fresh page for each of /, /login and /signup with service workers blocked. Intercept requests to a synthetic origin, serve index.html for documents, fulfill local files from dist, return HTTP 401 JSON for /api/ and block external requests. Check the visible headings “Move the work forward, calmly.”, “Welcome back” and “Create your account”, and password inputs on both auth pages. After 700 ms compare heading font size, weight, color, opacity and stylesheet count. These matched without page errors or missing local assets. Repeat counting distinct JS paths requested per page and sum their individual gzip sizes. This smoke check excludes authenticated flows, live APIs, external fonts and full visual parity.

## Replay and rollback

Use two worktrees at `133f0cb5` with the existing lockfile installed. In each worktree run:

```sh
mkdir -p .bench/c5c
git archive HEAD client | tar -xf - -C .bench/c5c
ln -s "$PWD/client/node_modules" .bench/c5c/client/node_modules
```

The link supplies workspace-local dependencies including assistant-stream. An initial control setup without it failed before measurement. In B only, from the worktree root:

```sh
cd .bench/c5c
echo '{"private":true}' > package.json
npm install --prefer-offline --ignore-scripts --no-audit --no-fund --save-exact vite@8.4.2 @vitejs/plugin-react@6.3.1 @tailwindcss/vite@4.3.1 tailwindcss@4.3.1
```

Resolve package versions from each snapshot's client directory, verify direct runtime versions match and compare source and public hashes. Keep vite.config.ts unchanged. From .bench/c5c/client run `node ../../../node_modules/vite/bin/vite.js build` in A and `node ../node_modules/vite/bin/vite.js build` in B. Use absolute executable paths with runStep, bsdTimeWrap and psGroupRss from scripts/bench/run.mjs. Remove only snapshot dist before each invocation. Warm each once and run five sequential AB pairs.

No tracked dependencies changed. For a future rollback restore the previous Vite and React plugin versions, lockfile and config, reinstall from the lockfile and rebuild from a clean output directory.
