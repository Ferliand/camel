#!/usr/bin/env node
// Paired TypeScript 5.9.3 vs 7.0.2 compiler benchmark for issue #307.
// Replay driver only; no npm script runs it. Configure through env:
//   BENCH_A    absolute root of the baseline peer (main, TS 5.9.3)
//   BENCH_B    absolute root of the candidate checkout (split client config)
//   BENCH_TS7  absolute path of the TypeScript 7 tsc executable
//   BENCH_OUT  absolute scratch directory for results, caches and outputs
//   BENCH_DRY  "1" runs one validation pair per mode with no load gate
//   BENCH_PAIRS number of timed pairs (default 5)
// Usage: node docs/perf/2026-12-13-issue-307-bench.mjs [run|report <json>]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { loadNow } from "../../scripts/bench/env.mjs";
import { bsdTimeWrap, runStep } from "../../scripts/bench/run.mjs";

const env = process.env;
const DRY = env.BENCH_DRY === "1";
const PAIRS = DRY ? 1 : Number(env.BENCH_PAIRS ?? 5);
const OUT = env.BENCH_OUT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tscOf = (root) => join(root, "node_modules/.bin/tsc");

function arms() {
	const { BENCH_A: a, BENCH_B: b, BENCH_TS7: ts7 } = env;
	if (!a || !b || !ts7 || !OUT) throw new Error("set BENCH_A/B/TS7/OUT");
	return {
		A: { root: a, tsc: tscOf(a), client: ["tsconfig.json"] },
		B: { root: b, tsc: ts7, client: ["tsconfig.app.json", "tsconfig.test.json"] },
		C: { root: b, tsc: tscOf(b), client: ["tsconfig.app.json", "tsconfig.test.json"] },
	};
}

const ORDERS = {
	server: [["A", "B"], ["B", "A"], ["A", "B"], ["B", "A"], ["A", "B"]],
	client: [
		["A", "B", "C"],
		["B", "C", "A"],
		["C", "A", "B"],
		["A", "C", "B"],
		["B", "A", "C"],
	],
};

const progs = (arm, ws) => (ws === "server" ? ["tsconfig.json"] : arm.client);
const infoPath = (name, ws, prog) =>
	join(OUT, name, `${ws}-${prog.replace(/\.json$/, "")}.tsbuildinfo`);
const q = (s) => `'${s.replaceAll("'", "'\\''")}'`;

function command(name, arm, ws, mode, pair) {
	if (mode === "build" && ws === "server") {
		const out = join(OUT, name, `out${pair}`);
		return `${q(arm.tsc)} -p tsconfig.json --outDir ${q(out)}`;
	}
	if (mode === "build") return `${q(arm.tsc)} -b`;
	return progs(arm, ws)
		.map(
			(p) =>
				`${q(arm.tsc)} -p ${p} --noEmit --incremental --tsBuildInfoFile ${q(infoPath(name, ws, p))}`,
		)
		.join(" && ");
}

function buildInfos(root) {
	const found = [];
	for (const dir of ["", "client", "server", "node_modules/.tmp"]) {
		const abs = join(root, dir);
		if (!existsSync(abs)) continue;
		for (const f of readdirSync(abs)) {
			if (f.endsWith(".tsbuildinfo")) found.push(join(dir, f));
		}
	}
	return found.sort();
}

function clearClientBuild(root) {
	for (const f of readdirSync(join(root, "client"))) {
		if (/^tsconfig.*\.tsbuildinfo$/.test(f)) rmSync(join(root, "client", f));
	}
	if (buildInfos(root).some((f) => /^client\/tsconfig.*\.tsbuildinfo$/.test(f))) {
		throw new Error(`client build info survived in ${root}`);
	}
}

function walk(dir, base = dir, acc = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, e.name);
		if (e.isDirectory()) walk(p, base, acc);
		else acc.push(relative(base, p));
	}
	return acc.sort();
}

function sameTree(x, y) {
	const fx = walk(x);
	const fy = walk(y);
	if (fx.join("\n") !== fy.join("\n")) return { same: false, files: fx.length };
	const same = fx.every((f) =>
		readFileSync(join(x, f)).equals(readFileSync(join(y, f))),
	);
	return { same, files: fx.length };
}

async function gate(threshold) {
	if (DRY) return { load: loadNow(), flagged: false };
	const deadline = Date.now() + 180_000;
	while (loadNow() > threshold && Date.now() < deadline) await sleep(5000);
	const load = loadNow();
	return { load, flagged: load > threshold };
}

async function trial(ctx, name, ws, mode, pair) {
	const arm = ctx.arms[name];
	const cwd = join(arm.root, ws);
	const infos = progs(arm, ws).map((p) => infoPath(name, ws, p));
	if (mode === "cold") for (const f of infos) rmSync(f, { force: true });
	if (mode === "warm" && !infos.every(existsSync)) {
		throw new Error(`warm cache missing for ${name} ${ws}`);
	}
	if (mode === "build" && ws === "client") clearClientBuild(arm.root);
	const before = buildInfos(arm.root);
	const { load, flagged } = await gate(ctx.threshold);
	const timeFile = join(OUT, `time-${process.pid}.txt`);
	const r = await runStep({
		argv: ["sh", "-c", command(name, arm, ws, mode, pair)],
		cwd,
		env: process.env,
		wrap: bsdTimeWrap(timeFile),
		sampler: null,
		timeFile,
	});
	const after = buildInfos(arm.root);
	const created = after.filter((f) => !before.includes(f));
	const row = {
		arm: name, ws, mode, pair, load, flagged, status: r.status,
		cpuS: r.userS + r.sysS, wallMs: r.wallMs, peakBytes: r.maxRssBytes, created,
	};
	if (mode === "build" && ws === "client") {
		const key = `${name}:client`;
		ctx.expected[key] ??= created;
		row.buildInfoOk = created.join() === ctx.expected[key].join();
	} else {
		row.buildInfoOk = created.length === 0;
	}
	if (mode === "cold" || mode === "warm") row.cacheOk = infos.every(existsSync);
	if (!DRY) await sleep(10_000);
	return row;
}

function listInputs(arm, ws) {
	const files = new Set();
	for (const p of progs(arm, ws)) {
		const out = execFileSync(arm.tsc, ["-p", p, "--listFilesOnly"], {
			cwd: join(arm.root, ws),
			encoding: "utf8",
		});
		for (const line of out.split("\n")) {
			const rel = relative(join(arm.root, ws), line.trim());
			if (rel.startsWith("src/")) files.add(rel);
		}
	}
	return [...files].sort().join("\n");
}

function sha256(path) {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function run() {
	mkdirSync(OUT, { recursive: true });
	const ctx = { arms: arms(), expected: {}, threshold: Infinity };
	const meta = {
		node: process.version,
		dry: DRY,
		versions: Object.fromEntries(
			Object.entries(ctx.arms).map(([k, a]) => [
				k,
				execFileSync(a.tsc, ["-v"], { encoding: "utf8" }).trim(),
			]),
		),
		lockSha256: { A: sha256(join(env.BENCH_A, "package-lock.json")), B: sha256(join(env.BENCH_B, "package-lock.json")) },
		inputsEqual: {},
	};
	for (const ws of ["server", "client"]) {
		const a = listInputs(ctx.arms.A, ws);
		const b = listInputs(ctx.arms.B, ws);
		meta.inputsEqual[ws] = {
			AeqB: a === b,
			BeqC: ws === "server" || b === listInputs(ctx.arms.C, ws),
			count: a.split("\n").length,
		};
	}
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
	for (const ws of ["server", "client"]) {
		for (const mode of ["cold", "warm", "build"]) {
			for (let pair = 1; pair <= PAIRS; pair++) {
				for (const name of ORDERS[ws][pair - 1]) {
					const row = await trial(ctx, name, ws, mode, pair);
					rows.push(row);
					console.log(JSON.stringify(row));
				}
				if (ws === "server" && mode === "build") {
					const cmp = sameTree(join(OUT, "A", `out${pair}`), join(OUT, "B", `out${pair}`));
					rows.push({ ws, mode, pair, emitCompare: cmp });
					console.log(JSON.stringify({ pair, emitCompare: cmp }));
				}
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

function report(path) {
	const { meta, rows } = JSON.parse(readFileSync(path, "utf8"));
	const lines = [
		"| Project | Mode | CPU s A/B | Wall s A/B | Peak MiB A/B | Load A/B | Paired CPU savings (%) | Median | Verdict |",
		"|---|---|---|---|---|---|---|---|---|",
	];
	const info = [
		"| Mode | CPU s A/C/B | Wall s A/C/B | Peak MiB A/C/B | Median CPU saving A→C | Median CPU saving C→B |",
		"|---|---|---|---|---|---|",
	];
	const t = rows.filter((r) => r.arm);
	const pick = (ws, mode, arm) => t.filter((r) => r.ws === ws && r.mode === mode && r.arm === arm).sort((x, y) => x.pair - y.pair);
	const saving = (x, y) => x.map((r, i) => (100 * (r.cpuS - y[i].cpuS)) / r.cpuS);
	let adopt = true;
	for (const ws of ["server", "client"]) {
		for (const mode of ["cold", "warm", "build"]) {
			const [a, b] = [pick(ws, mode, "A"), pick(ws, mode, "B")];
			const s = saving(a, b);
			const ok = a.length === 5 && [...a, ...b].every((r) => r.status === "ok" && r.buildInfoOk !== false && r.cacheOk !== false);
			const pass = ok && s.every((x) => x > 0) && median(s) >= 20;
			adopt &&= pass;
			const m = (xs, k, d = 1) => f2(median(xs.map((r) => r[k])) / d);
			const unflagged = s.filter((_, i) => !a[i].flagged && !b[i].flagged);
			lines.push(
				`| ${ws} | ${mode} | ${m(a, "cpuS")} / ${m(b, "cpuS")} | ${m(a, "wallMs", 1000)} / ${m(b, "wallMs", 1000)} | ${m(a, "peakBytes", 2 ** 20)} / ${m(b, "peakBytes", 2 ** 20)} | ${m(a, "load")} / ${m(b, "load")} | ${s.map((x) => x.toFixed(1)).join(", ")} | ${f2(median(s))}%${unflagged.length < 5 ? ` (unflagged ${unflagged.length}: ${unflagged.length ? f2(median(unflagged)) : "n/a"}%)` : ""} | ${pass ? "pass" : "FAIL"} |`,
			);
			if (ws === "client") {
				const c = pick(ws, mode, "C");
				const m3 = (k, d = 1) => [a, c, b].map((x) => m(x, k, d)).join(" / ");
				info.push(`| ${mode} | ${m3("cpuS")} | ${m3("wallMs", 1000)} | ${m3("peakBytes", 2 ** 20)} | ${f2(median(saving(a, c)))}% | ${f2(median(saving(c, b)))}% |`);
			}
		}
	}
	const emits = rows.filter((r) => r.emitCompare);
	const flagged = t.filter((r) => r.flagged).length;
	console.log(JSON.stringify({ ...meta, flaggedTrials: flagged }, null, 2));
	console.log(lines.join("\n"));
	console.log();
	console.log(info.join("\n"));
	console.log();
	console.log(`Server emit: ${emits.map((e) => `${e.emitCompare.same ? "identical" : "DIFFERENT"} (${e.emitCompare.files})`).join(", ")}`);
	console.log(`ADOPT: ${adopt && emits.every((e) => e.emitCompare.same)}`);
}

if (process.argv[2] === "report") report(process.argv[3]);
else await run();
