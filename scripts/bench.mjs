#!/usr/bin/env node
// Local benchmark harness for build/lint/test workloads (issue #304).
// Usage: make bench [SCENARIOS=a,b] [TRIALS=3] [MODE=warm|cold] [SMOKE=1]
//        make bench-env
// Exit codes (priority order): 130 interrupted, 3 environment refused or
// HEAD changed, 1 a trial failed, 75 a test:full trial skipped because the
// test gate was busy, 0 ok; 2 bad arguments. macOS only (/usr/bin/time -l).
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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
import { redact } from "./bench/parse.mjs";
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
const startSha = record.headSha;

async function runScenarioOnce(name) {
	const steps = [];
	for (const step of SCENARIOS[name].steps) {
		const timeFile = join(tmpdir(), `bench-${process.pid}-${Date.now()}.time`);
		const result = await runStep({
			argv: step.argv,
			cwd: root,
			env,
			wrap: bsdTimeWrap(timeFile),
			sampler: psGroupRss,
			gate: Boolean(step.gate),
			timeFile,
		});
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

const trials = [];
let anyFailed = false;
let anySkipped = false;
outer: for (const name of opts.scenarios) {
	if (opts.mode === "warm" && SCENARIOS[name].warmup !== false) {
		console.error(`bench: ${name} warm-up`);
		await runScenarioOnce(name);
	}
	for (let i = 1; i <= opts.trials; i++) {
		if (interrupted) break outer;
		let deleted = [];
		if (opts.mode === "cold") {
			deleted = resolveColdTargets(root);
			for (const path of deleted)
				rmSync(path, { recursive: true, force: true });
		}
		const loadBefore = loadNow();
		const steps = await runScenarioOnce(name);
		const loadAfter = loadNow();
		const failedStep = steps.find((s) => s.status !== "ok");
		const trial = {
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
			steps,
		};
		trials.push(trial);
		appendFileSync(jsonl, `${JSON.stringify(trial)}\n`);
		console.error(
			`bench: ${name} #${i} ${trial.status} ${(trial.wallMs / 1000).toFixed(2)}s load ${loadBefore.toFixed(2)}`,
		);
		if (trial.status === "skipped") anySkipped = true;
		else if (trial.status !== "ok") anyFailed = true;
		if (headSha(root) !== startSha) {
			console.error("bench: HEAD changed during the run; aborting.");
			anyFailed = true;
			meta.aborted = "head-changed";
			break outer;
		}
	}
}

if (interrupted) meta.aborted = "interrupted";
const notes = Object.fromEntries(
	opts.scenarios
		.filter((n) => SCENARIOS[n].note)
		.map((n) => [n, SCENARIOS[n].note]),
);
const safeEnv = JSON.parse(redact(JSON.stringify(record), ctx));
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
