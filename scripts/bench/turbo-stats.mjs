#!/usr/bin/env node
// Report real Turbo cache use for the server build (#308, AC1d).
//
// Usage (from any worktree): node scripts/bench/turbo-stats.mjs
//
// Reads the run summaries that `make build-server-cached` writes with
// --summarize to each worktree's .turbo/runs/, counts server build hits and
// misses per worktree, and reports the entry count and disk use of the
// shared cache under the git common dir. Runs without --summarize (older
// Makefiles) and summaries of removed worktrees are not counted.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseRunSummary } from "./turbo-gate.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const worktrees = git("worktree", "list", "--porcelain")
	.split("\n")
	.filter((l) => l.startsWith("worktree "))
	.map((l) => l.slice("worktree ".length));

const rows = worktrees.map((dir) => {
	const runs = join(dir, ".turbo", "runs");
	const counts = { worktree: dir, hit: 0, miss: 0, other: 0 };
	if (!existsSync(runs)) return counts;
	for (const f of readdirSync(runs).filter((n) => n.endsWith(".json"))) {
		let status = null;
		try {
			status = parseRunSummary(JSON.parse(readFileSync(join(runs, f), "utf8")));
		} catch {
			// Unreadable summary: counted as other.
		}
		if (status === "hit" || status === "miss") counts[status]++;
		else counts.other++;
	}
	return counts;
});

const rate = (r) =>
	r.hit + r.miss ? `${((100 * r.hit) / (r.hit + r.miss)).toFixed(1)}%` : "n/a";
const total = rows.reduce(
	(t, r) => ({
		hit: t.hit + r.hit,
		miss: t.miss + r.miss,
		other: t.other + r.other,
	}),
	{ hit: 0, miss: 0, other: 0 },
);
console.table(
	[...rows, { worktree: "TOTAL", ...total }]
		.filter((r) => r.worktree === "TOTAL" || r.hit + r.miss + r.other > 0)
		.map((r) => ({ ...r, rate: rate(r) })),
);

const cache = join(
	git("rev-parse", "--path-format=absolute", "--git-common-dir"),
	"turbo-cache",
);
if (existsSync(cache)) {
	const entries = readdirSync(cache).filter((f) => f.endsWith(".tar.zst"));
	const kib = Number(
		execFileSync("du", ["-sk", cache], { encoding: "utf8" }).split("\t")[0],
	);
	console.log(
		`cache ${cache}: ${entries.length} entries, ${(kib / 1024).toFixed(1)} MiB`,
	);
} else {
	console.log(`cache ${cache}: absent`);
}
