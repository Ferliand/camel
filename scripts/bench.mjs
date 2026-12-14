#!/usr/bin/env node
// Local benchmark harness for build/lint/test workloads (issue #304).
// Usage: make bench [SCENARIOS=a,b] [TRIALS=3] [MODE=warm|cold] [SMOKE=1]
//        make bench-env
// Exit codes (priority order): 130 interrupted, 3 environment refused or
// HEAD changed, 1 a trial failed, 75 a test:full trial skipped because the
// test gate was busy, 0 ok; 2 bad arguments. macOS only (/usr/bin/time -l).
import { spawnSync } from "node:child_process";
import {
	appendFileSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "./bench/args.mjs";
import {
	childEnv,
	collectEnv,
	envRefusals,
	headSha,
	loadNow,
	redactionContext,
} from "./bench/env.mjs";
import { logTail, stepLogName } from "./bench/logs.mjs";
import { redact } from "./bench/parse.mjs";
import { compareBatches, peerRoot, runBatch } from "./bench/peers.mjs";
import { PROBE_ARGV, probeWhile, summarizeProbe } from "./bench/probe.mjs";
import { renderReport } from "./bench/report.mjs";
import {
	abortAll,
	bsdTimeWrap,
	psGroupRss,
	runExitCode,
	runStep,
} from "./bench/run.mjs";
import { resolveColdTargets, SCENARIOS } from "./bench/scenarios.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

function fail(code, messages) {
	for (const m of messages) console.error(`bench: ${m}`);
	process.exit(code);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.exitCode) fail(opts.exitCode, opts.errors);
if (process.platform !== "darwin")
	fail(3, ["macOS only (needs BSD /usr/bin/time -l)"]);

const env = childEnv(process.env);
const ctx = redactionContext();
const record = collectEnv(root, env);
const refusals = envRefusals({
	...record.refusalInputs,
	dirty: record.dirty,
	linkedWorktree: record.linkedWorktree,
	smoke: opts.smoke,
});
const noisyLoad = opts.noisyLoad ?? 0.75 * cpus().length;

if (opts.envOnly) {
	console.log(redact(JSON.stringify(record, null, 2), ctx));
	console.log(
		refusals.length
			? `\nWould refuse:\n- ${refusals.join("\n- ")}`
			: "\nNo refusals: ready to benchmark.",
	);
	console.log(`Noisy threshold: load1 > ${noisyLoad}`);
	process.exit(0);
}
if (refusals.length) fail(3, refusals);

// Keep the laptop awake for multi-hour runs; re-exec once under caffeinate.
if (!process.env.BENCH_CAFFEINATED) {
	const res = spawnSync(
		"caffeinate",
		["-i", process.execPath, ...process.argv.slice(1)],
		{
			stdio: "inherit",
			env: { ...process.env, BENCH_CAFFEINATED: "1" },
		},
	);
	process.exit(res.status ?? 130);
}

let interrupted = false;
for (const sig of ["SIGINT", "SIGTERM"]) {
	process.on(sig, () => {
		interrupted = true;
		abortAll("SIGTERM");
	});
}

const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${opts.mode}${opts.smoke ? "-smoke" : ""}`;
const outDir = opts.out ?? join(root, ".bench", runId);
mkdirSync(outDir, { recursive: true });
const jsonl = join(outDir, "trials.jsonl");
const meta = {
	runId,
	baseline: opts.baseline,
	smoke: opts.smoke,
	mode: opts.mode,
	trials: opts.trials,
	noisyLoad,
	scenarios: opts.scenarios,
};
const lanes = [{ cwd: root, record, lane: opts.peer ? "B" : undefined }];
if (opts.peer) {
	let cwd, peer;
	try {
		cwd = peerRoot(root, opts.peer);
		peer = collectEnv(cwd, env);
	} catch {
		fail(3, ["expected a distinct linked peer root from the same repository"]);
	}
	const errors = envRefusals({
		...peer.refusalInputs,
		dirty: peer.dirty,
		linkedWorktree: peer.linkedWorktree,
		smoke: opts.smoke,
	});
	if (!peer.headSha || !record.headSha) errors.push("missing HEAD");
	if (errors.length)
		fail(
			3,
			errors.map((e) => "peer A: " + redact(e, ctx)),
		);
	lanes.unshift({ cwd, record: peer, lane: "A" });
	meta.interleave = opts.interleave;
	meta.probe = opts.probe;
	meta.comparisons = {};
}
let stepId = 0;

const logDir = join(outDir, "logs");
mkdirSync(logDir, { recursive: true });

async function runScenarioOnce(name, cwd, trial, lane) {
	const steps = [];
	for (const step of SCENARIOS[name].steps) {
		if (interrupted) break;
		const timeFile = join(
			tmpdir(),
			`bench-${process.pid}-${Date.now()}-${++stepId}.time`,
		);
		const logName = stepLogName({
			scenario: name,
			lane,
			trial,
			label: step.label,
		});
		const logFile = join(logDir, logName);
		const result = await runStep({
			argv: step.argv,
			cwd,
			env,
			wrap: bsdTimeWrap(timeFile),
			sampler: psGroupRss,
			gate: Boolean(step.gate),
			timeFile,
			logFile,
		});
		// Raw logs stay unredacted under the gitignored .bench/; only the tail is redacted.
		if (result.status === "ok") rmSync(logFile, { force: true });
		else {
			result.log = `logs/${logName}`;
			try {
				result.logTail = logTail(readFileSync(logFile, "utf8"), ctx);
			} catch {
				result.logTail = null;
			}
		}
		steps.push({ label: step.label, ...result });
		if (result.status !== "ok") break;
	}
	return steps;
}

const sum = (steps, key) =>
	steps.some((s) => s[key] == null)
		? null
		: steps.reduce((a, s) => a + s[key], 0);
const max = (steps, key) =>
	Math.max(0, ...steps.map((s) => s[key] ?? 0)) || null;

/** One probe run in the peer worktree; its log is kept only when it fails. */
async function runProbe(cwd, name, trial, lane, n) {
	const logName = stepLogName({
		scenario: name,
		lane,
		trial,
		label: `probe-${n}`,
	});
	const logFile = join(logDir, logName);
	const result = await runStep({
		argv: PROBE_ARGV,
		cwd,
		env,
		wrap: (argv) => argv,
		sampler: null,
		gate: false,
		logFile,
	});
	if (result.status === "ok") rmSync(logFile, { force: true });
	return { status: result.status, wallMs: result.wallMs };
}

const trials = [];
let anyFailed = false;
let anySkipped = false;
async function measure(name, i, { cwd, lane }) {
	let deleted = [];
	if (opts.mode === "cold") {
		deleted = resolveColdTargets(root);
		for (const path of deleted) rmSync(path, { recursive: true, force: true });
	}
	const loadBefore = loadNow();
	const peerCwd = opts.probe ? lanes.find((l) => l.cwd !== cwd)?.cwd : null;
	let probe = null;
	let steps;
	if (peerCwd) {
		let probeId = 0;
		const result = await probeWhile(
			runScenarioOnce(name, cwd, i, lane),
			() => runProbe(peerCwd, name, i, lane, ++probeId),
			() => interrupted,
		);
		steps = result.value;
		probe = summarizeProbe(result.probes);
	} else steps = await runScenarioOnce(name, cwd, i, lane);
	const loadAfter = loadNow();
	const failedStep = steps.find((s) => s.status !== "ok");
	return {
		lane,
		scenario: name,
		mode: opts.mode,
		trial: i,
		status: failedStep ? failedStep.status : "ok",
		noisy: loadBefore > noisyLoad,
		wallMs: steps.reduce((a, s) => a + s.wallMs, 0),
		userS: sum(steps, "userS"),
		sysS: sum(steps, "sysS"),
		maxRssBytes: max(steps, "maxRssBytes"),
		treeRssBytes: max(steps, "treeRssBytes"),
		loadBefore,
		loadAfter,
		deleted: deleted.map((p) => p.slice(root.length)),
		...(probe ? { probe } : {}),
		steps,
	};
}
outer: for (const name of opts.scenarios) {
	const batches = [];
	const warm = opts.mode === "warm" && SCENARIOS[name].warmup !== false;
	for (let i = warm ? 0 : 1; i <= opts.trials; i++) {
		if (interrupted) break outer;
		if (!i) console.error(`bench: ${name} warm-up`);
		const batch = await runBatch(
			lanes,
			opts.interleave,
			(l) => measure(name, i, l),
			() => interrupted,
			i === 0,
		);
		if (i === 0 && batch.rows.some((t) => t.status !== "ok")) {
			const kept = batch.rows
				.flatMap((t) => t.steps)
				.filter((s) => s.log)
				.map((s) => s.log);
			console.error(
				`bench: ${name} warm-up failed${kept.length ? `; log ${kept.join(", ")}` : ""}`,
			);
			anyFailed = true;
			break outer;
		}
		if (i) {
			batches.push(batch);
			for (const trial of batch.rows) {
				if (opts.peer && !opts.interleave) trial.makespanMs = batch.makespanMs;
				trials.push(trial);
				appendFileSync(jsonl, `${JSON.stringify(trial)}\n`);
				console.error(
					`bench: ${name} ${trial.lane ?? ""}#${i} ${trial.status} ${(trial.wallMs / 1000).toFixed(2)}s load ${trial.loadBefore.toFixed(2)}`,
				);
				if (trial.status === "skipped") anySkipped = true;
				else if (trial.status !== "ok") anyFailed = true;
			}
		}
		if (lanes.some((l) => headSha(l.cwd) !== l.record.headSha)) {
			console.error("bench: HEAD changed during the run; aborting.");
			anyFailed = true;
			meta.aborted = "head-changed";
			break outer;
		}
	}
	if (opts.peer) {
		meta.comparisons[name] = compareBatches(batches, meta);
		if (meta.comparisons[name].stats.n !== opts.trials) meta.baseline = false;
	}
}
if (anyFailed || anySkipped || interrupted || meta.aborted) {
	meta.baseline = false;
	for (const c of Object.values(meta.comparisons ?? {}))
		c.meetsThreshold = false;
}
if (interrupted) meta.aborted = "interrupted";
const notes = Object.fromEntries(
	opts.scenarios
		.filter((n) => SCENARIOS[n].note)
		.map((n) => [n, SCENARIOS[n].note]),
);
const safeEnv = JSON.parse(
	redact(
		JSON.stringify(opts.peer ? { A: lanes[0].record, B: record } : record),
		ctx,
	),
);
writeFileSync(
	join(outDir, "summary.json"),
	`${JSON.stringify({ meta, env: safeEnv, trials }, null, 2)}\n`,
);
writeFileSync(
	join(outDir, "report.md"),
	renderReport({ meta, env: safeEnv, trials, notes }),
);
console.error(`bench: results in ${redact(outDir, ctx)}`);
process.exit(
	runExitCode({ interrupted, aborted: meta.aborted, anyFailed, anySkipped }),
);
