#!/usr/bin/env node
// Paired npm (A) vs Turbo (B) build benchmark (#308 server, #315 client).
//
// Usage (from the repo root, under the Node version in .nvmrc; macOS, or
// Linux with the GNU time package for /usr/bin/time):
//   node scripts/bench/turbo-pairs.mjs [--workspace=server|client]
//
// A = `npm run build --workspace=<ws>` from an empty dist (removal untimed).
// B = `make build-<ws>-cached` (its dist removal, make, the Turbo shim and Turbo
// startup are timed: that is the real cost of the target).
// Client edits import their probe from main.tsx (rewritten from its original)
// so Vite emits it; tsc -b (noEmit) and Vite redo all work on any miss, so
// leaf and shared differ only in input.
// Five pairs per scenario, AB/BA alternating, in a disposable snapshot (see
// turbo-snapshot.mjs). Sequential scenarios run A and B in the same tree;
// parallel runs both lanes in two worktrees that share one cache. Each pair
// must pass pairProblem() and the scenarios are scored by evaluateGate().
// Raw results go to .bench/turbo-pairs-<time>.json.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { cpus, loadavg, platform, tmpdir } from "node:os";
import { join } from "node:path";
import { childEnv } from "./env.mjs";
import { runBatch } from "./peers.mjs";
import { abortAll, platformTiming, psGroupRss, runStep } from "./run.mjs";
import {
	evaluateGate,
	pairProblem,
	pairSavings,
	pairTarget,
	parseRunSummary,
} from "./turbo-gate.mjs";
import { createSnapshot, repo } from "./turbo-snapshot.mjs";

const wsArg = process.argv.find((x) => x.startsWith("--workspace="));
const WS = wsArg ? wsArg.slice("--workspace=".length) : "server";
if (WS !== "server" && WS !== "client") {
	console.error("--workspace must be one of server, client");
	process.exit(2);
}
const target = pairTarget(WS);
const PAIRS = 5;
const nonce = randomBytes(4).toString("hex");
const env = childEnv(process.env);
const snap = createSnapshot(`turbo-pairs-${WS}`, WS);
const a = snap.main;
const b = snap.addWorktree("b");
const cacheDir = join(a.dir, ".git", "turbo-cache");
// The shared module each workspace's "shared" scenario edits.
const SHARED =
	WS === "client" ? "client/src/types.ts" : "server/src/validators/http.ts";
const MAIN = "client/src/main.tsx";
const mainOriginal =
	WS === "client" ? readFileSync(join(a.dir, MAIN), "utf8") : "";
let seq = 0;

process.on("SIGINT", () => {
	abortAll();
	snap.cleanup();
	process.exit(130);
});

function daemons() {
	try {
		return execFileSync("pgrep", ["-f", "turbo.*daemon"], { encoding: "utf8" })
			.trim()
			.split("\n").length;
	} catch {
		return 0;
	}
}

function summaries(tree) {
	const dir = join(tree.dir, ".turbo", "runs");
	return existsSync(dir) ? new Set(readdirSync(dir)) : new Set();
}

/** One timed build. side "A" = npm, "B" = make build-<ws>-cached. */
async function measure(tree, side) {
	if (side === "A") rmSync(tree.dist, { recursive: true, force: true });
	const before = summaries(tree);
	const timeFile = join(tmpdir(), `turbo-pairs-${process.pid}-${seq++}.time`);
	const argv = side === "A" ? target.npm : target.make;
	const { wrap, parse } = platformTiming(timeFile);
	const r = await runStep({
		argv,
		cwd: tree.dir,
		env,
		wrap,
		parseTime: parse,
		sampler: psGroupRss,
		timeFile,
	});
	const lane = { ...r, digest: tree.digest() };
	if (side === "B") {
		const fresh = [...summaries(tree)].filter((f) => !before.has(f));
		lane.status =
			fresh.length === 1
				? parseRunSummary(
						JSON.parse(
							readFileSync(join(tree.dir, ".turbo", "runs", fresh[0]), "utf8"),
						),
						target.taskId,
					)
				: "?";
	}
	return lane;
}

function resetInputs() {
	for (const t of [a, b]) {
		t.git("checkout", "--", SHARED);
		if (WS === "client") t.git("checkout", "--", MAIN);
		for (const p of [
			"c4-probe.ts",
			"c4-consumer.ts",
			"c5-probe.ts",
			"c5-consumer.ts",
		]) {
			rmSync(t.src(p), { force: true });
		}
		const dirty = t.git("status", "--porcelain").trim();
		if (dirty) throw new Error(`baseline not restored in ${t.dir}:\n${dirty}`);
	}
}

const prime = () => {
	const r = a.makeBuild(env);
	if (r.code !== 0) throw new Error(`prime failed:\n${r.out}`);
};

/** Client: main.tsx = its original plus a dynamic import of `mod`. */
const importFromMain = (t, mod) =>
	writeFileSync(join(t.dir, MAIN), `${mainOriginal}import("./${mod}");\n`);

const writeProbe = (tag) => {
	for (const t of [a, b]) {
		if (WS === "client") {
			writeFileSync(
				t.src("c5-probe.ts"),
				`console.log("${tag}");\nexport {};\n`,
			);
			importFromMain(t, "c5-probe");
		} else {
			writeFileSync(t.src("c4-probe.ts"), `export const probe = "${tag}";\n`);
		}
	}
};

const writeShared = (tag) => {
	for (const t of [a, b]) {
		t.git("checkout", "--", SHARED);
		appendFileSync(join(t.dir, SHARED), `\nexport type BenchRev = "${tag}";\n`);
		if (WS === "client") {
			writeFileSync(
				t.src("c5-consumer.ts"),
				`import type { BenchRev } from "./types";\nexport const rev: BenchRev = "${tag}";\nconsole.log(rev);\n`,
			);
			importFromMain(t, "c5-consumer");
		} else {
			writeFileSync(
				t.src("c4-consumer.ts"),
				`import type { BenchRev } from "./validators/http.js";\nexport const rev: BenchRev = "${tag}";\n`,
			);
		}
	}
};

const SCENARIOS = [
	{
		name: "cold",
		expect: "miss",
		before: () => rmSync(cacheDir, { recursive: true, force: true }),
	},
	{ name: "warm", expect: "hit", before: prime },
	{ name: "leaf", expect: "miss", before: writeProbe, dry: true },
	{ name: "shared", expect: "miss", before: writeShared, dry: true },
	{ name: "parallel", expect: "hit", before: prime, parallel: true },
];

async function runPair(s, i) {
	const tag = `${nonce}-${s.name}-${i}`;
	s.before(tag);
	const load1 = loadavg()[0];
	const trees = s.parallel ? [a, b] : [a];
	const batch = (side) =>
		runBatch(
			trees,
			false,
			(t) => measure(t, side),
			() => false,
		);
	const order = i % 2 ? ["A", "B"] : ["B", "A"];
	const out = {};
	for (const side of order) out[side] = await batch(side);
	const aLanes = out.A.rows;
	const bLanes = out.B.rows;
	const ref = aLanes[0].digest;
	const problem = aLanes.some((l) => l.digest !== ref)
		? `A digests ${aLanes.map((l) => l.digest).join(",")}`
		: pairProblem({
				a: aLanes,
				b: bLanes,
				expected: s.expect,
				observed: bLanes.map((l) => l.status),
				ref,
				digests: bLanes.map((l) => l.digest),
			});
	const cpu = (lanes) =>
		Math.round(
			lanes.reduce((t, l) => t + (l.userS ?? 0) + (l.sysS ?? 0), 0) * 100,
		) / 100;
	const rss = (lanes) =>
		Math.max(...lanes.map((l) => l.maxRssBytes ?? 0)) / 2 ** 20;
	return {
		pair: i,
		order: order.join(""),
		load1,
		wallA: out.A.makespanMs,
		wallB: out.B.makespanMs,
		cpuA: cpu(aLanes),
		cpuB: cpu(bLanes),
		rssA: rss(aLanes),
		rssB: rss(bLanes),
		status: bLanes.map((l) => l.status).join(","),
		ref,
		savings: pairSavings(aLanes, bLanes),
		problem,
	};
}

/** Fail fast if a miss scenario's edit does not change the Turbo hash. */
function dryRun(s) {
	s.before(`${nonce}-${s.name}-dry`);
	const r = a.makeBuild(env);
	if (r.observed !== "miss") {
		throw new Error(`${s.name} dry run expected miss, got ${r.observed}`);
	}
}

const results = {};
const daemonsBefore = daemons();
try {
	for (const s of SCENARIOS) {
		resetInputs();
		if (s.dry) dryRun(s);
		results[s.name] = [];
		for (let i = 1; i <= PAIRS; i++) {
			const row = await runPair(s, i);
			results[s.name].push(row);
			const pct = row.savings === null ? "n/a" : `${row.savings.toFixed(2)}%`;
			console.log(
				`${s.name} ${i} ${row.order} load ${row.load1.toFixed(2)} wall ${row.wallA.toFixed(0)}/${row.wallB.toFixed(0)}ms cpu ${row.cpuA}/${row.cpuB}s rss ${row.rssA.toFixed(1)}/${row.rssB.toFixed(1)}MiB ${row.status} ${pct}${row.problem ? ` INVALID ${row.problem}` : ""}`,
			);
		}
	}
	resetInputs();
} finally {
	snap.cleanup();
}

const gate = evaluateGate(results);
for (const [name, g] of Object.entries(gate.scenarios)) {
	const med = g.median === null ? "n/a" : `${g.median.toFixed(2)}%`;
	console.log(
		`${g.pass ? "PASS" : "FAIL"} ${name} (${g.kind}) median ${med} min ${g.min?.toFixed(2)} n ${g.n}${g.problems.length ? ` — ${g.problems.join("; ")} (rerun needed)` : ""}`,
	);
}
console.log(
	`gate ${gate.pass ? "PASS" : "FAIL"} · turbo daemons before/after ${daemonsBefore}/${daemons()}`,
);
const outDir = join(repo, ".bench");
mkdirSync(outDir, { recursive: true });
const file = join(
	outDir,
	`turbo-pairs-${WS}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
);
writeFileSync(
	file,
	`${JSON.stringify(
		{
			nonce,
			workspace: WS,
			platform: platform(),
			cpus: cpus().length,
			node: process.version,
			results,
			gate,
		},
		null,
		2,
	)}\n`,
);
console.log(`raw: ${file}`);
// A failing gate is a measurement; only invalid or missing pairs fail the run.
const invalid = Object.values(gate.scenarios).some(
	(g) => g.problems.length || g.n !== PAIRS,
);
process.exit(invalid ? 1 : 0);
