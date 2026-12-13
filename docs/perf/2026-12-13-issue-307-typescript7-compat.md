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
