import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { isLinkedWorktree } from "./env.mjs";
import { summarize } from "./stats.mjs";

export function peerRoot(root, path) {
	const peer = realpathSync(path);
	const gitPath = (cwd, flag) =>
		realpathSync(
			execFileSync("git", ["rev-parse", "--path-format=absolute", flag], {
				cwd,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
			}).trim(),
		);
	if (
		peer === realpathSync(root) ||
		!isLinkedWorktree(peer) ||
		gitPath(peer, "--show-toplevel") !== peer ||
		gitPath(peer, "--git-common-dir") !== gitPath(root, "--git-common-dir")
	)
		throw new Error("invalid peer");
	return peer;
}

export async function runBatch(
	lanes,
	interleave,
	run,
	stopped,
	warmup = false,
) {
	const start = performance.now();
	let rows = [];
	if (interleave) {
		for (const lane of lanes) {
			if (stopped()) break;
			const row = await run(lane);
			rows.push(row);
			if (warmup && row.status !== "ok") break;
		}
	} else if (!stopped()) rows = await Promise.all(lanes.map(run));
	return { rows, makespanMs: performance.now() - start };
}

function totalCpu({ userS, sysS }) {
	if (
		!Number.isFinite(userS) ||
		!Number.isFinite(sysS) ||
		userS < 0 ||
		sysS < 0
	)
		return null;
	// BSD time reports hundredths. Sum integer ticks before testing the threshold.
	return Math.round((userS + sysS) * 100);
}

export function compareBatches(batches, meta) {
	const values = batches.map(({ rows, makespanMs }) => {
		if (rows.length !== 2 || rows.some((r) => r.status !== "ok")) return null;
		if (!meta.interleave) return makespanMs;
		const [a, b] = rows.map(totalCpu);
		return a && b ? (100 * (a - b)) / a : null;
	});
	const stats = summarize(values);
	const meetsThreshold = Boolean(
		meta.interleave &&
			!meta.smoke &&
			!meta.aborted &&
			stats.n === meta.trials &&
			stats.n >= 5 &&
			stats.min > 0 &&
			stats.median >= 20,
	);
	return { values, stats, meetsThreshold };
}
