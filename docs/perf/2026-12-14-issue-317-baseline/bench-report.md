# Benchmark results

> **Not a baseline** (trials=5). Do not quote these numbers.

## Environment

```json
{
  "createdAt": "2026-12-14T13:37:15.900Z",
  "headSha": "b1aa297519a27ccc147d2ddfa606db74753e17c5",
  "mergeBase": "61e227364fee8c33ff056abd025f6d0478e90e9e",
  "dirty": [],
  "linkedWorktree": true,
  "hw": {
    "cpu": "Apple A18 Pro",
    "ncpu": 6,
    "memBytes": 8589934592
  },
  "os": "macOS 27.0.1 26A434",
  "nvmrc": "22",
  "node": "v22.23.4",
  "npm": "10.9.9",
  "tools": {
    "biome": "2.5.0",
    "typescript": "7.0.2",
    "vite": "8.4.2",
    "vitest": "4.1.10"
  },
  "lockSha256": "94417c9cf85f2dcf0b2f8495ed90bc7a05c74f8f8ab3edeecc50b4db9a46b664",
  "load": [
    2.73486328125,
    3.22412109375,
    3.9951171875
  ],
  "swap": "total = 2048.00M  used = 1052.88M  free = 995.12M  (encrypted)",
  "thermal": "Note: No thermal warning level has been recorded\nNote: No performance warning level has been recorded\nNote: No CPU power status has been recorded",
  "battery": "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=23461987)\t54%; discharging; 2:36 remaining present: true",
  "lowPowerMode": false,
  "topProcesses": [
    {
      "cpu": 16.1,
      "name": "WindowServer"
    },
    {
      "cpu": 8.1,
      "name": "node"
    },
    {
      "cpu": 7.6,
      "name": "T3 Code (Beta) Helper (Renderer)"
    },
    {
      "cpu": 7,
      "name": "node"
    },
    {
      "cpu": 4.7,
      "name": "loginwindow"
    },
    {
      "cpu": 4.6,
      "name": "T3 Code (Beta) Helper"
    },
    {
      "cpu": 4.6,
      "name": "T3 Code (Beta)"
    },
    {
      "cpu": 4.2,
      "name": "syspolicyd"
    },
    {
      "cpu": 3.7,
      "name": "launchservicesd"
    },
    {
      "cpu": 3.4,
      "name": "Battery"
    }
  ],
  "toolProcesses": 5,
  "refusalInputs": {
    "nvmrcMajor": 22,
    "nodeMajor": 22,
    "npmOk": true
  }
}
```

## Summary — all successful trials

Values are median (min–max).

| Scenario | Mode | OK/Total | Skipped | Wall | User CPU | Sys CPU | Max 1-proc RSS MiB | Tree RSS MiB (sampled) |
|---|---|---|---|---|---|---|---|---|
| test:server | warm | 5/5 | 0 | 73.56s (68.40s–79.59s) | 76.32s (71.73s–79.75s) | 13.23s (12.33s–14.62s) | 181 (175–182) | 394 (387–401) |
| test:client | warm | 5/5 | 0 | 250.78s (242.07s–291.68s) | 304.46s (299.45s–328.75s) | 36.63s (34.50s–45.13s) | 363 (352–378) | 585 (548–637) |
| test:full | warm | 0/1 | 0 | n/a | n/a | n/a | n/a | n/a |

## Summary — quiet trials only (load1 before ≤ 4.5)

| Scenario | Mode | OK/Total | Skipped | Wall | User CPU | Sys CPU | Max 1-proc RSS MiB | Tree RSS MiB (sampled) |
|---|---|---|---|---|---|---|---|---|
| test:server | warm | 5/5 | 0 | 73.65s (68.40s–79.59s) | 76.63s (71.73s–79.75s) | 13.31s (12.33s–14.62s) | 179 (175–182) | 393 (387–401) |
| test:client | warm | 5/5 | 0 | 250.78s (242.07s–291.68s) | 304.46s (299.45s–328.75s) | 36.63s (34.50s–45.13s) | 363 (352–378) | 585 (548–637) |
| test:full | warm | 0/1 | 0 | n/a | n/a | n/a | n/a | n/a |

## Trials

| Scenario | Mode | # | Status | Wall | User | Sys | Load before→after | Noisy | Steps |
|---|---|---|---|---|---|---|---|---|---|
| test:server | warm | 1 | ok | 68.40s | 71.73s | 12.33s | 2.73→2.99 | no | test-gate 68.40s |
| test:server | warm | 2 | ok | 73.56s | 76.32s | 13.39s | 2.99→3.90 | no | test-gate 73.56s |
| test:server | warm | 3 | ok | 73.74s | 76.93s | 13.23s | 3.90→3.94 | no | test-gate 73.74s |
| test:server | warm | 4 | ok | 79.59s | 79.75s | 14.62s | 3.94→6.27 | no | test-gate 79.59s |
| test:server | warm | 5 | ok | 71.66s | 75.72s | 13.01s | 6.27→3.97 | yes | test-gate 71.66s |
| test:client | warm | 1 | ok | 291.68s | 328.75s | 45.13s | 3.97→3.18 | no | test-gate 291.68s |
| test:client | warm | 2 | ok | 242.07s | 299.45s | 34.50s | 3.18→3.03 | no | test-gate 242.07s |
| test:client | warm | 3 | ok | 250.78s | 304.50s | 36.63s | 3.03→3.59 | no | test-gate 250.78s |
| test:client | warm | 4 | ok | 252.61s | 304.46s | 36.93s | 3.59→4.09 | no | test-gate 252.61s |
| test:client | warm | 5 | ok | 248.78s | 300.38s | 36.42s | 4.09→4.74 | no | test-gate 248.78s |
| test:full | warm | 1 | signal | 0.77s | n/a | n/a | 4.74→4.74 | yes | test-gate 0.77s (signal SIGTERM) |

## Kept logs

Logs of non-ok steps, relative to this results directory (unredacted; the redacted last 40 lines are in `trials.jsonl`).

- test:full #1 test-gate (signal): `logs/test-full-t1-test-gate.log`

## Methodology

- Wall time: `process.hrtime` around each step. User/sys CPU and max RSS: BSD `/usr/bin/time -l -o`.
- Max 1-proc RSS is the largest single process in the step, not a sum. Tree RSS is a 4 Hz `ps -g` sample (n/a when a step ends before the second sample) of the process group: approximate, can miss short spikes, counts shared pages twice.
- Warm: one untimed warm-up run per scenario. Cold: allowlisted build outputs/caches deleted before every trial; OS page cache not purged.
- Step stdout and stderr go to a per-step log file; ok steps' logs are deleted, other logs are kept under `logs/`.
- Failed and skipped trials are listed but excluded from medians. Skipped = test gate busy (exit 75, another worktree runs the full suite); rerun those cells. Noisy = load1 before the trial above the threshold.
- Children run without DATABASE_URL, integration gates or worktree port variables.

### Scenario notes

- `test:server`: Default server Vitest suite through the cross-worktree test gate (lock held per trial only; no warm-up).
- `test:client`: Default client Vitest suite through the cross-worktree test gate (lock held per trial only; no warm-up).
- `test:full`: Full default suite through the cross-worktree test gate (lock held per trial only; no warm-up).
