#!/usr/bin/env node
// Paired Vite 6 vs Vite 8 client build benchmark for issue #309.
// Replay driver only; no npm script runs it. Configure through env:
//   BENCH_A    absolute root of the control peer (Vite 6.4.3, b6eb6c7d)
//   BENCH_B    absolute root of the candidate checkout (Vite 8.4.2)
//   BENCH_OUT  absolute scratch directory for results
//   BENCH_DRY  "1" runs one validation pair per workload with no load gate
// Usage: node docs/perf/2026-12-14-issue-309-bench.mjs [run|report <json>]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { childEnv, loadNow } from "../../scripts/bench/env.mjs";
import { bsdTimeWrap, psGroupRss, runStep } from "../../scripts/bench/run.mjs";

const env = process.env;
const DRY = env.BENCH_DRY === "1";
const OUT = env.BENCH_OUT;
const ORDER = [["A", "B"], ["B", "A"], ["A", "B"], ["B", "A"], ["A", "B"]];
const PAIRS = DRY ? 1 : ORDER.length;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function roots() {
	const { BENCH_A: A, BENCH_B: B } = env;
	if (!A || !B || !OUT) throw new Error("set BENCH_A/BENCH_B/BENCH_OUT");
	return { A, B };
}

const WORKLOADS = {
	// Cold compiler: both projects re-check from scratch (noEmit; build info only).
	compiler: {
		argv: (root) => [join(root, "node_modules/.bin/tsc"), "-b"],
		reset: (root) => {
			const dir = join(root, "client");
			for (const f of readdirSync(dir)) {
				if (/^tsconfig\..*\.tsbuildinfo$/.test(f)) rmSync(join(dir, f));
			}
		},
		output: (root) =>
			readdirSync(join(root, "client"))
				.filter((f) => /^tsconfig\..*\.tsbuildinfo$/.test(f))
				.sort()
				.join(","),
	},
	// Bundler alone, into an empty dist.
	bundler: {
		argv: (root) => [process.execPath, join(root, "node_modules/vite/bin/vite.js"), "build"],
		reset: (root) => rmSync(join(root, "client/dist"), { recursive: true, force: true }),
		output: (root) => manifestHash(join(root, "client/dist")),
	},
};

function walk(dir, base = dir, acc = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name);
		if (e.isDirectory()) walk(p, base, acc);
		else acc.push(relative(base, p));
	}
	return acc.sort();
}

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** One hash over the sorted path + content hash of every file. */
export function manifestHash(dir) {
	if (!existsSync(dir)) return null;
	const lines = walk(dir).map((f) => `${f} ${sha256(readFileSync(join(dir, f)))}`);
	return sha256(lines.join("\n"));
}

function swapUsedMiB() {
	try {
		const out = execFileSync("sysctl", ["-n", "vm.swapusage"], { encoding: "utf8" });
		return Number(out.match(/used = ([\d.]+)M/)?.[1] ?? Number.NaN);
	} catch {
		return null;
	}
}

async function gate(threshold) {
	if (DRY) return { load: loadNow(), flagged: false };
	const deadline = Date.now() + 180_000;
	while (loadNow() > threshold && Date.now() < deadline) await sleep(5000);
	const load = loadNow();
	return { load, flagged: load > threshold };
}

async function trial(ctx, arm, workload, pair) {
	const root = ctx.roots[arm];
	const w = WORKLOADS[workload];
	w.reset(root);
	const { load, flagged } = await gate(ctx.threshold);
	const swapMiB = swapUsedMiB();
	const timeFile = join(OUT, `time-${process.pid}.txt`);
	const r = await runStep({
		argv: w.argv(root),
		cwd: join(root, "client"),
		env: childEnv(env),
		wrap: bsdTimeWrap(timeFile),
		sampler: psGroupRss,
		timeFile,
	});
	const row = {
		arm, workload, pair, load, flagged, swapMiB, status: r.status, exitCode: r.exitCode,
		cpuS: r.userS + r.sysS, wallMs: r.wallMs, peakBytes: r.maxRssBytes,
		groupRssBytes: r.treeRssBytes, output: w.output(root),
	};
	if (!DRY) await sleep(10_000);
	return row;
}

function listFiles(root) {
	const files = new Set();
	for (const p of ["tsconfig.app.json", "tsconfig.test.json"]) {
		const out = execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", p, "--listFilesOnly"], {
			cwd: join(root, "client"),
			encoding: "utf8",
		});
		for (const line of out.split("\n")) {
			if (line.trim()) files.add(relative(root, line.trim()));
		}
	}
	return files;
}

function versionOf(root, name) {
	for (const dir of ["client/node_modules", "node_modules"]) {
		const p = join(root, dir, name, "package.json");
		if (existsSync(p)) return JSON.parse(readFileSync(p, "utf8")).version;
	}
	return null;
}

async function run() {
	mkdirSync(OUT, { recursive: true });
	const ctx = { roots: roots(), threshold: Number.POSITIVE_INFINITY };
	const fa = listFiles(ctx.roots.A);
	const fb = listFiles(ctx.roots.B);
	const meta = {
		node: process.version,
		dry: DRY,
		versions: Object.fromEntries(
			Object.entries(ctx.roots).map(([k, root]) => [
				k,
				Object.fromEntries(
					["vite", "@vitejs/plugin-react", "rollup", "rolldown", "typescript", "tailwindcss"].map((n) => [n, versionOf(root, n)]),
				),
			]),
		),
		lockSha256: Object.fromEntries(
			Object.entries(ctx.roots).map(([k, root]) => [k, sha256(readFileSync(join(root, "package-lock.json")))]),
		),
		compilerFiles: {
			A: fa.size,
			B: fb.size,
			onlyA: [...fa].filter((f) => !fb.has(f)).sort(),
			onlyB: [...fb].filter((f) => !fa.has(f)).sort(),
		},
	};
	if (!DRY) {
		const samples = [];
		for (let i = 0; i < 12; i++) {
			samples.push(loadNow());
			await sleep(5000);
		}
		samples.sort((x, y) => x - y);
		meta.baselineLoad = (samples[5] + samples[6]) / 2;
		ctx.threshold = meta.baselineLoad + 1.5;
	}
	const rows = [];
	for (const workload of Object.keys(WORKLOADS)) {
		for (const arm of ["A", "B"]) {
			const row = { ...(await trial(ctx, arm, workload, 0)), warmup: true };
			rows.push(row);
			console.log(JSON.stringify(row));
		}
		for (let pair = 1; pair <= PAIRS; pair++) {
			for (const arm of ORDER[pair - 1]) {
				const row = await trial(ctx, arm, workload, pair);
				rows.push(row);
				console.log(JSON.stringify(row));
			}
		}
	}
	const file = join(OUT, DRY ? "dry.json" : "results.json");
	writeFileSync(file, JSON.stringify({ meta, rows }, null, 2));
	console.log(`wrote ${file}`);
}

const median = (xs) => {
	const s = [...xs].sort((a, b) => a - b);
	const m = s.length >> 1;
	return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const f2 = (n) => n.toFixed(2);
const MiB = 2 ** 20;

function report(path) {
	const { meta, rows } = JSON.parse(readFileSync(path, "utf8"));
	const lines = [
		"| Workload | CPU s A/B | Wall s A/B | Peak MiB A/B | Group MiB A/B | CPU saving by pair (%) | Median CPU | Median wall | Median peak | Verdict |",
		"|---|---|---|---|---|---|---|---|---|---|",
	];
	const verdicts = {};
	for (const workload of Object.keys(WORKLOADS)) {
		const all = rows.filter((r) => r.workload === workload);
		const pick = (arm) => all.filter((r) => r.arm === arm && !r.warmup).sort((x, y) => x.pair - y.pair);
		const [a, b] = [pick("A"), pick("B")];
		// Per-pair saving 100 × (A − B) / A; positive means B is cheaper.
		const saving = (k) => a.map((r, i) => (100 * (r[k] - b[i][k])) / r[k]);
		const [cpu, wall, peak] = ["cpuS", "wallMs", "peakBytes"].map((k) => saving(k));
		const outputs = (arm) => new Set(all.filter((r) => r.arm === arm).map((r) => r.output));
		const correct =
			all.every((r) => r.status === "ok" && r.exitCode === 0) &&
			outputs("A").size === 1 &&
			outputs("B").size === 1 &&
			a.length === (meta.dry ? 1 : ORDER.length);
		const cpuBranch = cpu.every((x) => x > 0) && median(cpu) >= 20;
		const memBranch = median(peak) >= 20 && median(wall) >= -10;
		const guard = [cpu, wall, peak].every((x) => median(x) >= -10);
		const pass = correct && (workload === "bundler" ? cpuBranch || memBranch : guard);
		verdicts[workload] = { correct, cpuBranch, memBranch, guard, pass };
		const m = (xs, k, d = 1) => f2(median(xs.map((r) => r[k])) / d);
		lines.push(
			`| ${workload} | ${m(a, "cpuS")} / ${m(b, "cpuS")} | ${m(a, "wallMs", 1000)} / ${m(b, "wallMs", 1000)} | ${m(a, "peakBytes", MiB)} / ${m(b, "peakBytes", MiB)} | ${m(a, "groupRssBytes", MiB)} / ${m(b, "groupRssBytes", MiB)} | ${cpu.map((x) => x.toFixed(2)).join(", ")} | ${f2(median(cpu))}% | ${f2(median(wall))}% | ${f2(median(peak))}% | ${pass ? "pass" : "FAIL"} |`,
		);
	}
	const t = rows.filter((r) => !r.warmup);
	const loads = t.map((r) => r.load);
	const swaps = t.map((r) => r.swapMiB).filter((x) => Number.isFinite(x));
	console.log(JSON.stringify(meta, null, 2));
	console.log(lines.join("\n"));
	console.log();
	console.log(`Load ${f2(Math.min(...loads))}–${f2(Math.max(...loads))}; swap used ${f2(Math.min(...swaps))}–${f2(Math.max(...swaps))} MiB; flagged ${t.filter((r) => r.flagged).map((r) => `${r.workload}#${r.pair}${r.arm}`).join(", ") || "none"}`);
	for (const w of Object.keys(WORKLOADS)) {
		const o = (arm) => [...new Set(rows.filter((r) => r.workload === w && r.arm === arm).map((r) => r.output))];
		console.log(`${w} outputs A=${o("A").join("|")} B=${o("B").join("|")}`);
	}
	console.log(JSON.stringify(verdicts));
	console.log(`ADOPT: ${verdicts.bundler.pass && verdicts.compiler.pass}`);
}

if (process.argv[2] === "report") report(process.argv[3]);
else await run();
