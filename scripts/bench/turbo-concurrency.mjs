#!/usr/bin/env node
// Verify the shared Turbo cache across worktrees (#308, AC1b and AC1c).
//
// Usage (from the repo root, under the Node version in .nvmrc):
//   node scripts/bench/turbo-concurrency.mjs [--workspace=server|client]
//
// The client run (#315) builds `make build-client-cached` the same way.
// Concurrent client builds share only the real client/node_modules/.vite-temp
// through the snapshot's symlink; Vite gives each temp config a unique name.
//
// Snapshot A (see turbo-snapshot.mjs) plus a linked worktree B share A's git
// common dir and so the same `<A>/.git/turbo-cache`, exactly as real
// worktrees do through the unmodified `make build-server-cached` path.
// - Concurrent cold writers: each round writes a new, byte-identical probe to
//   A and B, builds both at once, and compares both outputs with a fresh npm
//   build; a sequential rerun in each tree must then hit.
// - Eviction: Turbo's own age-based eviction (run as a dry run so it cannot
//   re-save the entry), then a manual prune; B must miss on the same hash,
//   rebuild correctly, and hit afterwards.
// Exit code 1 on any failure.
import {
	existsSync,
	readdirSync,
	readFileSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createSnapshot, report } from "./turbo-snapshot.mjs";

const WORKSPACES = ["server", "client"];
const wsArg = process.argv.find((a) => a.startsWith("--workspace="));
const WS = wsArg ? wsArg.slice("--workspace=".length) : "server";
if (!WORKSPACES.includes(WS)) {
	console.error(`--workspace must be one of ${WORKSPACES.join(", ")}`);
	process.exit(2);
}
/** Turbo names the package it built; a wrong package fails every build row. */
const TASK_LINE = `@camel/${WS}:build: cache`;
const tasked = (...rs) => rs.every((r) => r.out.includes(TASK_LINE));

const ROUNDS = 3;
const TOTAL = 1 + ROUNDS * 2 + 6;

const snap = createSnapshot(`turbo-concurrency-${WS}`, WS);
const a = snap.main;
const cacheDir = join(a.dir, ".git", "turbo-cache");
const entries = (hash) =>
	existsSync(cacheDir)
		? readdirSync(cacheDir).filter((f) => f.startsWith(hash))
		: [];
const rows = [];

function check(name, ok, detail, log = "") {
	rows.push({ case: name, ...detail, result: ok ? "PASS" : "FAIL" });
	if (!ok) rows.at(-1).log = log.slice(-2000);
}

// Server: tsc emits every module. Client: Vite bundles only what is imported,
// so main.tsx (rewritten from its original, never appended) imports a probe
// with a side effect that Rolldown keeps as its own chunk.
const mainOriginal =
	WS === "client" ? readFileSync(a.src("main.tsx"), "utf8") : "";
function writeProbe(trees, tag) {
	for (const t of trees) {
		if (WS === "client") {
			writeFileSync(
				t.src("main.tsx"),
				`${mainOriginal}import("./c3-probe");\n`,
			);
			writeFileSync(
				t.src("c3-probe.ts"),
				`console.log("${tag}");\nexport {};\n`,
			);
		} else {
			writeFileSync(t.src("c3-probe.ts"), `export const probe = "${tag}";\n`);
		}
	}
}

/** Sequential build in `tree` must hit `hash` and reproduce `ref`. */
function expectHit(name, tree, hash, ref) {
	const r = tree.makeBuild();
	const d = tree.digest();
	check(
		name,
		r.code === 0 &&
			tasked(r) &&
			r.observed === "hit" &&
			r.hash === hash &&
			d === ref,
		{ expect: "hit", observed: r.observed, hash: r.hash, turbo: d, npm: ref },
		r.out,
	);
}

/** B must miss the evicted `hash`, rebuild `ref`, then hit. */
function expectRebuild(name, b, hash, ref) {
	const r = b.makeBuild();
	const d = b.digest();
	check(
		`${name}: B rebuilds`,
		r.code === 0 &&
			tasked(r) &&
			r.observed === "miss" &&
			r.hash === hash &&
			d === ref,
		{ expect: "miss", observed: r.observed, hash: r.hash, turbo: d, npm: ref },
		r.out,
	);
	expectHit(`${name}: B hits again`, b, hash, ref);
}

async function concurrentRound(b, i) {
	writeProbe([a, b], `round-${i}-${Date.now()}`);
	const [ra, rb] = await Promise.all([a.makeBuildAsync(), b.makeBuildAsync()]);
	const da = a.digest();
	const db = b.digest();
	const ref = a.npmBuild().digest;
	const overlap = Math.min(ra.end, rb.end) - Math.max(ra.start, rb.start);
	const ratio = overlap / Math.min(ra.end - ra.start, rb.end - rb.start);
	const ms = (r) => Math.round(r.end - r.start);
	check(
		`round ${i}: concurrent cold A+B`,
		ra.code === 0 &&
			rb.code === 0 &&
			tasked(ra, rb) &&
			ra.hash === rb.hash &&
			ra.hash !== "-" &&
			ratio >= 0.5 &&
			da === ref &&
			db === ref,
		{
			expect: "both = npm, overlap>=50%",
			observed: `${ra.observed}/${rb.observed} ${Math.round(ratio * 100)}% ${ms(ra)}/${ms(rb)}ms`,
			hash: ra.hash,
			turbo: da === db ? da : `${da} ${db}`,
			npm: ref,
		},
		`${ra.out}\n${rb.out}`,
	);
	const ha = a.makeBuild();
	const hb = b.makeBuild();
	check(
		`round ${i}: sequential rerun A, B`,
		tasked(ha, hb) &&
			ha.observed === "hit" &&
			hb.observed === "hit" &&
			ha.hash === ra.hash &&
			hb.hash === ra.hash &&
			a.digest() === ref &&
			b.digest() === ref,
		{
			expect: "hit/hit",
			observed: `${ha.observed}/${hb.observed}`,
			hash: ha.hash,
			npm: ref,
		},
		`${ha.out}\n${hb.out}`,
	);
}

async function evictAndPrune(b) {
	writeProbe([a, b], `evict-${Date.now()}`);
	const cold = a.makeBuild();
	const ref = a.npmBuild().digest;
	const hash = cold.hash;

	// (a) Turbo's age-based eviction, run in A as a dry run.
	const before = entries(hash).length;
	await sleep(2000);
	const ev = a.run(
		"npm",
		[
			"exec",
			"--no",
			"--",
			"turbo",
			"run",
			"build",
			`--filter=@camel/${WS}`,
			"--cache=local:rw",
			`--cache-dir=${cacheDir}`,
			"--dry=json",
		],
		{
			TURBO_CACHE_MAX_AGE: "1s",
			TURBO_TELEMETRY_DISABLED: "1",
			DO_NOT_TRACK: "1",
			TURBO_NO_UPDATE_NOTIFIER: "1",
			CAMEL_NODE_VERSION: process.version,
		},
	);
	for (let i = 0; i < 20 && entries(hash).length > 0; i++) await sleep(250);
	const after = entries(hash).length;
	check(
		"evict: TURBO_CACHE_MAX_AGE=1s in A",
		cold.code === 0 &&
			tasked(cold) &&
			ev.code === 0 &&
			before > 0 &&
			after === 0,
		{ expect: "entry removed", observed: `${before}->${after} files`, hash },
		`${cold.out}\n${ev.out}`,
	);
	expectRebuild("evict", b, hash, ref);

	// (b) Manual prune of the entry B just re-created.
	const files = entries(hash);
	for (const f of files) unlinkSync(join(cacheDir, f));
	check(
		"prune: delete entry files",
		files.length > 0 && entries(hash).length === 0,
		{
			expect: "entry removed",
			observed: `${files.length}->${entries(hash).length} files`,
			hash,
		},
	);
	expectRebuild("prune", b, hash, ref);
}

try {
	const b = snap.addWorktree("b");
	const status = `${a.git("status", "--porcelain")}${b.git("status", "--porcelain")}`;
	check(
		"setup: linked worktree B, both clean",
		status.trim() === "",
		{ expect: "clean", observed: status.trim() || "clean" },
		status,
	);
	for (let i = 1; i <= ROUNDS; i++) await concurrentRound(b, i);
	await evictAndPrune(b);
} catch (err) {
	rows.push({ case: "error", result: "FAIL", log: String(err?.stack ?? err) });
} finally {
	snap.cleanup();
}
report(
	rows,
	["case", "expect", "observed", "hash", "turbo", "npm", "result"],
	TOTAL,
);
