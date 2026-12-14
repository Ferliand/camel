import assert from "node:assert/strict";
import test from "node:test";
import { parseArgs } from "./bench/args.mjs";
import { PROBE_ARGV, probeWhile, summarizeProbe } from "./bench/probe.mjs";
import { renderReport } from "./bench/report.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));

// ---- gated scenarios across worktrees (C7a) -----------------------------------

test("gated scenarios pair across worktrees only when interleaved", () => {
	for (const name of ["test:server", "test:client", "test:full"]) {
		const paired = parseArgs([
			"--scenarios",
			name,
			"--peers",
			"../x",
			"--interleave",
		]);
		assert.equal(paired.exitCode, undefined, paired.errors?.join("; "));
		assert.equal(paired.interleave, true);
		const concurrent = parseArgs(["--scenarios", name, "--peers", "../x"]);
		assert.equal(concurrent.exitCode, 2);
		assert.match(concurrent.errors.join("; "), /--interleave/);
	}
});

test("--probe needs interleaved peers", () => {
	assert.equal(
		parseArgs(["--scenarios", "test:server", "--probe"]).exitCode,
		2,
	);
	assert.equal(
		parseArgs(["--scenarios", "test:server", "--peers", "../x", "--probe"])
			.exitCode,
		2,
	);
	const ok = parseArgs([
		"--scenarios",
		"test:server",
		"--peers",
		"../x",
		"--interleave",
		"--probe",
	]);
	assert.equal(ok.exitCode, undefined, ok.errors?.join("; "));
	assert.equal(ok.probe, true);
	assert.equal(parseArgs(["--scenarios", "lint"]).probe, false);
});

test("the probe is a focused server test that does not take the gate", () => {
	assert.deepEqual(PROBE_ARGV, [
		"make",
		"test-focused",
		"WORKSPACE=server",
		"FILE=src/core/position.test.ts",
	]);
});

// ---- probeWhile ---------------------------------------------------------------

test("probeWhile reruns the probe back to back until the work settles", async () => {
	let finishWork;
	const work = new Promise((resolve) => {
		finishWork = resolve;
	});
	let running = 0;
	let maxRunning = 0;
	let calls = 0;
	const runProbe = async () => {
		calls++;
		running++;
		maxRunning = Math.max(maxRunning, running);
		await tick();
		running--;
		if (calls === 3) finishWork("done");
		return { status: "ok", wallMs: 10 * calls };
	};
	const result = await probeWhile(work, runProbe);
	assert.equal(result.value, "done");
	assert.equal(maxRunning, 1);
	assert.equal(result.probes.length, 3);
	assert.deepEqual(
		result.probes.map((p) => p.wallMs),
		[10, 20, 30],
	);
});

test("probeWhile awaits the in-flight probe before resolving", async () => {
	let probeDone = false;
	const runProbe = async () => {
		await tick();
		await tick();
		probeDone = true;
		return { status: "ok", wallMs: 1 };
	};
	const result = await probeWhile(Promise.resolve("w"), runProbe);
	assert.equal(probeDone, true);
	assert.equal(result.probes.length, 1);
});

test("probeWhile starts no new probe after interruption", async () => {
	let finishWork;
	const work = new Promise((resolve) => {
		finishWork = resolve;
	});
	let stopped = false;
	let calls = 0;
	const runProbe = async () => {
		calls++;
		await tick();
		stopped = true;
		return { status: "signal", wallMs: 5 };
	};
	const pending = probeWhile(work, runProbe, () => stopped);
	await tick();
	await tick();
	await tick();
	assert.equal(calls, 1);
	finishWork("w");
	const result = await pending;
	assert.equal(calls, 1);
	assert.equal(result.probes.length, 1);
});

test("probeWhile passes a work rejection through after the probe ends", async () => {
	const runProbe = async () => ({ status: "ok", wallMs: 1 });
	await assert.rejects(
		probeWhile(Promise.reject(new Error("boom")), runProbe),
		/boom/,
	);
});

// ---- summarizeProbe and report ------------------------------------------------

test("summarizeProbe reports count, median, p90, max and failures", () => {
	const probes = [100, 300, 200, 500, 400].map((wallMs) => ({
		status: "ok",
		wallMs,
	}));
	probes.push({ status: "failed", wallMs: 9000 });
	assert.deepEqual(summarizeProbe(probes), {
		count: 6,
		failures: 1,
		medianMs: 300,
		p90Ms: 500,
		maxMs: 500,
	});
	assert.deepEqual(summarizeProbe([]), {
		count: 0,
		failures: 0,
		medianMs: null,
		p90Ms: null,
		maxMs: null,
	});
});

const trial = (lane, probe) => ({
	lane,
	scenario: "test:server",
	mode: "warm",
	trial: 1,
	status: "ok",
	noisy: false,
	wallMs: 50000,
	userS: 60,
	sysS: 8,
	maxRssBytes: 2e8,
	treeRssBytes: 4e8,
	loadBefore: 2,
	loadAfter: 2.5,
	steps: [],
	...(probe ? { probe } : {}),
});

test("the report shows a peer responsiveness table only with probe data", () => {
	const meta = {
		baseline: false,
		mode: "warm",
		trials: 1,
		noisyLoad: 4.5,
		interleave: true,
		comparisons: {},
	};
	const env = { headSha: "abc" };
	const plain = renderReport({
		meta,
		env,
		trials: [trial("A"), trial("B")],
	});
	assert.doesNotMatch(plain, /Peer responsiveness/);
	const summary = {
		count: 4,
		failures: 0,
		medianMs: 2500,
		p90Ms: 3100,
		maxMs: 3200,
	};
	const probed = renderReport({
		meta: { ...meta, probe: true },
		env,
		trials: [trial("A", summary), trial("B", summary)],
	});
	assert.match(probed, /## Peer responsiveness/);
	assert.match(
		probed,
		/\| test:server A \| 4 \| 0 \| 2\.50s \| 3\.10s \| 3\.20s \|/,
	);
	assert.match(probed, /not AC2|not.*wall/i);
});

test("interleaved reports say the pair comparison is CPU only", () => {
	const md = renderReport({
		meta: {
			baseline: false,
			mode: "warm",
			trials: 1,
			noisyLoad: 4.5,
			interleave: true,
			comparisons: {
				"test:server": {
					values: [null],
					stats: { n: 0, median: null, min: null, max: null },
					meetsThreshold: false,
				},
			},
		},
		env: { headSha: "abc" },
		trials: [trial("A"), { ...trial("B"), status: "skipped" }],
	});
	assert.match(md, /per-lane/i);
	assert.match(md, /\| test:server B \| warm \| 0\/1 \| 1 \|/);
});
