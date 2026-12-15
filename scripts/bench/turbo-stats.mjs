#!/usr/bin/env node
// Report real Turbo cache use for the server and client builds (#308, #315).
//
// Usage (from any worktree): node scripts/bench/turbo-stats.mjs
//
// Reads the run summaries that `make build-<ws>-cached` writes with
// --summarize to each worktree's .turbo/runs/, counts hits and misses of each
// build task per worktree, and reports the disk use of the shared cache under
// the git common dir, split by task: each summary names its task hash, and a
// cache entry is `<hash>.tar.zst` plus `<hash>-meta.json` and
// `<hash>-manifest.json`. Files no summary names are "unattributed" (runs
// without --summarize, or from removed worktrees). A summary counts only for
// the task it holds; "other" is unreadable or holds neither task.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseRunSummary } from "./turbo-gate.mjs";

const TASKS = { server: "@camel/server#build", client: "@camel/client#build" };
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const worktrees = git("worktree", "list", "--porcelain")
	.split("\n")
	.filter((l) => l.startsWith("worktree "))
	.map((l) => l.slice("worktree ".length));

const owner = new Map(); // task hash -> workspace
const rows = [];
for (const dir of worktrees) {
	const runs = join(dir, ".turbo", "runs");
	if (!existsSync(runs)) continue;
	const counts = { worktree: dir, other: 0, server: [0, 0], client: [0, 0] };
	for (const f of readdirSync(runs).filter((n) => n.endsWith(".json"))) {
		let summary = null;
		try {
			summary = JSON.parse(readFileSync(join(runs, f), "utf8"));
		} catch {
			// Unreadable summary: counted as other.
		}
		let counted = false;
		for (const [ws, taskId] of Object.entries(TASKS)) {
			const status = parseRunSummary(summary, taskId);
			if (status !== "hit" && status !== "miss") continue;
			counts[ws][status === "hit" ? 0 : 1]++;
			const hash = summary.tasks.find((t) => t.taskId === taskId)?.hash;
			if (hash) owner.set(hash, ws);
			counted = true;
		}
		if (!counted) counts.other++;
	}
	rows.push(counts);
}

const cell = ([hit, miss]) =>
	hit + miss
		? `${hit}/${miss} (${((100 * hit) / (hit + miss)).toFixed(1)}%)`
		: "-";
const total = { worktree: "TOTAL", other: 0, server: [0, 0], client: [0, 0] };
for (const r of rows) {
	total.other += r.other;
	for (const ws of Object.keys(TASKS)) {
		total[ws] = total[ws].map((n, i) => n + r[ws][i]);
	}
}
console.log("hits/misses (hit rate) per worktree and task:");
console.table(
	[...rows, total].map((r) => ({
		worktree: r.worktree,
		server: cell(r.server),
		client: cell(r.client),
		other: r.other,
	})),
);

const cache = join(
	git("rev-parse", "--path-format=absolute", "--git-common-dir"),
	"turbo-cache",
);
if (!existsSync(cache)) {
	console.log(`cache ${cache}: absent`);
} else {
	const use = {};
	for (const f of readdirSync(cache)) {
		const hash = f.replace(/(\.tar\.zst|-meta\.json|-manifest\.json)$/, "");
		const ws = owner.get(hash) ?? "unattributed";
		use[ws] ??= { entries: 0, bytes: 0 };
		if (f.endsWith(".tar.zst")) use[ws].entries++;
		use[ws].bytes += statSync(join(cache, f)).size;
	}
	const sum = Object.values(use).reduce(
		(t, u) => ({ entries: t.entries + u.entries, bytes: t.bytes + u.bytes }),
		{ entries: 0, bytes: 0 },
	);
	console.log(`cache ${cache}:`);
	console.table(
		Object.entries({ ...use, TOTAL: sum }).map(([ws, u]) => ({
			task: ws,
			entries: u.entries,
			MiB: (u.bytes / 2 ** 20).toFixed(2),
			"MiB/entry": u.entries ? (u.bytes / u.entries / 2 ** 20).toFixed(2) : "-",
		})),
	);
}
