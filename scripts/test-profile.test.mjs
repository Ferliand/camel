import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
	buildInventory,
	parseDurationToken,
	parseImportBreakdown,
	parsePhases,
	profileArgv,
	profileExit,
	relativizePaths,
	spawnOptions,
	stripAnsi,
} from "./bench/profile.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

test("parseDurationToken reads ms, s and minute forms and rejects junk", () => {
	assert.equal(parseDurationToken("831ms"), 831);
	assert.equal(parseDurationToken("2.51s"), 2510);
	assert.equal(parseDurationToken("90.00s"), 90000);
	assert.equal(parseDurationToken("1m 12s"), 72000);
	assert.equal(parseDurationToken("1m 12.5s"), 72500);
	assert.equal(parseDurationToken("soon"), null);
	assert.equal(parseDurationToken(undefined), null);
});

test("parsePhases reads the Vitest Duration summary, colored or not", () => {
	const line =
		"\u001b[2m   Duration \u001b[22m 3.18s\u001b[2m (transform 831ms, setup 21ms, import 8ms, tests 2.51s, environment 568ms)\u001b[22m";
	assert.deepEqual(parsePhases(stripAnsi(`noise\n${line}\n`)), {
		durationMs: 3180,
		transform: 831,
		setup: 21,
		import: 8,
		tests: 2510,
		environment: 568,
	});
	assert.deepEqual(
		parsePhases("Duration  1m 5s (transform 1m 2s, tests 1.00s)"),
		{ durationMs: 65000, transform: 62000, tests: 1000 },
	);
	assert.equal(parsePhases("no summary here"), null);
});

test("parseImportBreakdown reads the table rows and totals", () => {
	const text = stripAnsi(
		[
			"Import Duration Breakdown (Top 2)",
			"",
			"Module                                Self  Total",
			"src/pages/Page.test.tsx               23ms  2.99s  \u001b[31m████\u001b[39m",
			" \u21b3 ...board/card-create.support.ts  7ms  1.43s  ███░",
			"/abs/client/src/api.ts                12ms  1m 2s  ███░",
			"",
			"Total imports: 2",
			"Slowest import (total-time): 2.99s",
			"Total import time (self/total): 111ms / 12.96s",
		].join("\n"),
	);
	assert.deepEqual(parseImportBreakdown(text), {
		rows: [
			{
				module: "src/pages/Page.test.tsx",
				nested: false,
				selfMs: 23,
				totalMs: 2990,
			},
			{
				module: "...board/card-create.support.ts",
				nested: true,
				selfMs: 7,
				totalMs: 1430,
			},
			{
				module: "/abs/client/src/api.ts",
				nested: false,
				selfMs: 12,
				totalMs: 62000,
			},
		],
		totalSelfMs: 111,
		totalTotalMs: 12960,
	});
	assert.deepEqual(parseImportBreakdown("nothing"), {
		rows: [],
		totalSelfMs: null,
		totalTotalMs: null,
	});
});

test("buildInventory keeps every test, counts statuses and flags import failures", () => {
	const root = "/repo/client";
	const report = {
		numTotalTests: 6,
		numFailedTestSuites: 1,
		testResults: [
			{
				name: "/repo/client/src/b.test.ts",
				status: "passed",
				startTime: 100,
				endTime: 400,
				assertionResults: [
					{ fullName: "b works", status: "passed" },
					{ fullName: "b works", status: "passed" },
					{ fullName: "b later", status: "todo" },
				],
			},
			{
				name: "/repo/client/src/a.test.ts",
				status: "passed",
				startTime: 0,
				endTime: 50,
				assertionResults: [
					{ fullName: "a :: odd", status: "failed" },
					{ fullName: "a skip", status: "skipped" },
					{ fullName: "a pend", status: "pending" },
					{ fullName: "a off", status: "disabled" },
				],
			},
			{
				name: "/repo/client/src/broken.test.ts",
				status: "failed",
				startTime: 0,
				endTime: 5,
				assertionResults: [],
			},
		],
	};
	const inv = buildInventory(report, root);
	assert.deepEqual(
		inv.tests.map((t) => [t.file, t.name, t.status]),
		[
			["src/a.test.ts", "a :: odd", "failed"],
			["src/a.test.ts", "a off", "disabled"],
			["src/a.test.ts", "a pend", "pending"],
			["src/a.test.ts", "a skip", "skipped"],
			["src/b.test.ts", "b later", "todo"],
			["src/b.test.ts", "b works", "passed"],
			["src/b.test.ts", "b works", "passed"],
		],
	);
	assert.deepEqual(inv.counts, {
		passed: 2,
		failed: 1,
		skipped: 1,
		pending: 1,
		todo: 1,
		other: 1,
	});
	assert.equal(inv.numTotalTests, 6);
	assert.equal(inv.numFailedTestSuites, 1);
	assert.equal(inv.files, 3);
	assert.deepEqual(inv.importFailedFiles, ["src/broken.test.ts"]);
	assert.deepEqual(
		inv.slowestFiles.map((f) => f.file),
		["src/b.test.ts", "src/a.test.ts", "src/broken.test.ts"],
	);
	assert.deepEqual(inv.slowestFiles[0], {
		file: "src/b.test.ts",
		wallMs: 300,
		tests: 3,
	});
	// Every file's time, in code-point order, for per-file cost lookups (#318).
	assert.deepEqual(inv.fileTimes, [
		{ file: "src/a.test.ts", wallMs: 50, tests: 4 },
		{ file: "src/b.test.ts", wallMs: 300, tests: 3 },
		{ file: "src/broken.test.ts", wallMs: 5, tests: 0 },
	]);
});

test("profileExit writes only with a valid report and never turns failure into success", () => {
	assert.deepEqual(profileExit({ code: 0, signal: null, reportOk: true }), {
		write: true,
		code: 0,
	});
	assert.deepEqual(profileExit({ code: 1, signal: null, reportOk: true }), {
		write: true,
		code: 1,
	});
	assert.deepEqual(profileExit({ code: 0, signal: null, reportOk: false }), {
		write: false,
		code: 1,
	});
	assert.deepEqual(profileExit({ code: 3, signal: null, reportOk: false }), {
		write: false,
		code: 3,
	});
	for (const code of [75, 130])
		assert.deepEqual(profileExit({ code, signal: null, reportOk: true }), {
			write: false,
			code,
		});
	assert.deepEqual(
		profileExit({ code: null, signal: "SIGINT", reportOk: false }),
		{ write: false, code: 130 },
	);
	assert.deepEqual(
		profileExit({ code: null, signal: "SIGKILL", reportOk: true }),
		{ write: false, code: 1 },
	);
});

test("profile children run through the gate without DB or integration env", () => {
	assert.deepEqual(profileArgv("client", "/tmp/x/r.json").slice(0, 7), [
		"scripts/test-gate.sh",
		"npm",
		"run",
		"test",
		"--workspace=client",
		"--",
		"--reporter=default",
	]);
	assert.ok(
		profileArgv("server", "/tmp/x/r.json").includes(
			"--outputFile.json=/tmp/x/r.json",
		),
	);
	const opts = spawnOptions(
		{ PATH: "/bin", RUN_INTEGRATION: "1", DATABASE_URL: "postgres://x" },
		"/repo",
	);
	assert.equal(opts.cwd, "/repo");
	assert.equal(opts.env.PATH, "/bin");
	assert.equal(opts.env.RUN_INTEGRATION, undefined);
	assert.equal(opts.env.DATABASE_URL, undefined);
});

test("relativizePaths removes the checkout root", () => {
	assert.equal(
		relativizePaths('{"f":"/repo/client/src/a.ts","g":"/repo/x"}', "/repo"),
		'{"f":"client/src/a.ts","g":"x"}',
	);
});

test("test-profile rejects an unknown workspace before doing anything", () => {
	const result = spawnSync(process.execPath, ["scripts/test-profile.mjs"], {
		cwd: repoRoot,
		env: { ...process.env, PROFILE_WORKSPACE: "bogus" },
		encoding: "utf8",
	});
	assert.equal(result.status, 2);
	assert.match(result.stderr, /WORKSPACE must be server or client/);
});
