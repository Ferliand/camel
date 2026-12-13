import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parseArgs } from "./bench/args.mjs";
import { compareBatches, peerRoot, runBatch } from "./bench/peers.mjs";

test("peers require explicit warm scenarios and a single path", () => {
	const args = ["--peers", "../peer", "--scenarios", "lint"];
	assert.equal(parseArgs([...args, "--interleave"]).interleave, true);
	for (const bad of [
		["--interleave"],
		["--peers", "a,b", "--scenarios", "lint"],
		[...args, "--scenarios", "test:full"],
		[...args, "--scenarios", "build:server-tsc", "--mode", "cold"],
		[...args, "--scenarios", "lint,lint"],
	])
		assert.equal(parseArgs(bad).exitCode, 2);
});

test("only a distinct linked root from this repo qualifies", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "bench-peer-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const git = (...args) =>
		execFileSync("git", args, { cwd: dir, stdio: "ignore" });
	git("init");
	git(
		"-c",
		"user.name=test",
		"-c",
		"user.email=test@example.org",
		"commit",
		"--allow-empty",
		"-m",
		"base",
	);
	const a = join(dir, "a"),
		b = join(dir, "b");
	for (const path of [a, b]) git("worktree", "add", "--detach", path);
	mkdirSync(join(a, "sub"));
	symlinkSync(b, join(dir, "alias"), "dir");
	git("init", "foreign");
	assert.equal(peerRoot(b, a), realpathSync(a));
	for (const path of [
		b,
		dir,
		join(dir, "alias"),
		join(a, "sub"),
		join(dir, "foreign"),
	])
		assert.throws(() => peerRoot(b, path));
});

test("ABAB is sequential and interruption or failed warm-up stops B", async () => {
	const log = [];
	for (const i of [1, 2])
		await runBatch(
			["A", "B"],
			true,
			async (lane) => {
				await Promise.resolve();
				log.push(lane + i);
				return { status: "ok" };
			},
			() => false,
		);
	assert.deepEqual(log, ["A1", "B1", "A2", "B2"]);
	for (const status of ["ok", "failed"]) {
		let calls = 0;
		await runBatch(
			["A", "B"],
			true,
			async () => {
				calls++;
				return { status };
			},
			() => status === "ok" && calls > 0,
			true,
		);
		assert.equal(calls, 1);
	}
});
test("parallel launches both before either resolves", async () => {
	const starts = [];
	let release;
	const pending = new Promise((resolve) => {
		release = resolve;
	});
	const batch = runBatch(
		["A", "B"],
		false,
		async (lane) => {
			starts.push(lane);
			await pending;
			return { status: "ok" };
		},
		() => false,
	);
	assert.deepEqual(starts, ["A", "B"]);
	release();
	assert.ok((await batch).makespanMs >= 0);
});
test("CPU threshold needs five valid wins, full coverage and no smoke or abort", () => {
	const meta = { trials: 5, interleave: true };
	const row = (lane, userS) => ({ lane, userS, sysS: 1, status: "ok" });
	const batches = Array.from({ length: 5 }, () => ({
		rows: [row("A", 9), row("B", 7)],
		makespanMs: 42,
	}));
	const compare = (extra = {}) =>
		compareBatches(batches, { ...meta, ...extra });
	assert.equal(compare().meetsThreshold, true);
	assert.equal(compare({ smoke: true }).meetsThreshold, false);
	assert.equal(compare({ aborted: "head-changed" }).meetsThreshold, false);
	assert.equal(compare({ trials: 6 }).meetsThreshold, false);
	assert.equal(compare({ interleave: false }).stats.median, 42);
	const b = batches[0].rows[1];
	b.userS = 10;
	assert.equal(compare().meetsThreshold, false);
	b.userS = null;
	assert.equal(compare().stats.n, 4);
	b.userS = b.sysS = 0;
	assert.equal(compare().stats.n, 4);
	b.status = "failed";
	assert.equal(compare({ interleave: false }).stats.n, 4);
});
