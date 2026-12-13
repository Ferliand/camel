import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("Make routes checks and requires a successful focused selection", (t) => {
	const cwd = realpathSync(mkdtempSync(join(tmpdir(), "camel-focused-")));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const file = "src/example.test.ts";
	for (const dir of ["scripts", "server/src", "client/src"])
		mkdirSync(join(cwd, dir), { recursive: true });
	for (const path of ["Makefile", "scripts/test-focused.mjs"])
		if (existsSync(path)) copyFileSync(path, join(cwd, path));
	for (const path of ["test-gate", "server/" + file, "client/" + file + "x"])
		writeFileSync(join(cwd, path), "");
	symlinkSync("example.test.ts", join(cwd, "server/src/link.test.ts"));
	writeFileSync(join(cwd, "scripts/test-gate.sh"), "#!/bin/sh\necho gate\n", {
		mode: 0o755,
	});
	writeFileSync(
		join(cwd, "npm"),
		`#!/usr/bin/env node
const args=process.argv.slice(2);
console.log(JSON.stringify(args));
const mode=process.env.STUB;
if(mode==="fail")process.exit(7);
const report=args.find(a=>a.startsWith("--outputFile.json="));
if(report&&mode!=="missing")require("node:fs").writeFileSync(report.slice(18),mode==="broken"?"{":JSON.stringify({numPassedTests:mode==="skip"?0:1,testResults:[{name:process.cwd()+"/"+args[2].split("=")[1]+"/"+args[4]+(mode==="wrong"?"x":"")}]}));
`,
		{ mode: 0o755 },
	);
	function run(args, mode = "ok") {
		return spawnSync("make", args, {
			cwd,
			encoding: "utf8",
			env: { PATH: cwd + ":" + process.env.PATH, STUB: mode },
		});
	}
	for (const name of ["lint", "typecheck", "build", "test"])
		assert.equal(run([name]).stdout.trim(), JSON.stringify(["run", name]));
	assert.equal(run(["test-gate"]).stdout.trim(), "gate");
	const valid = ["test-focused", "WORKSPACE=server", "FILE=" + file];
	const ok = run([...valid, "TEST_NAME=base.gap$"]);
	assert.equal(ok.status, 0, ok.stderr);
	assert.deepEqual(JSON.parse(ok.stdout).slice(0, 7), [
		"run",
		"test",
		"--workspace=server",
		"--",
		file,
		"-t",
		"base.gap$",
	]);
	assert.equal(
		run(["test-focused", "WORKSPACE=client", "FILE=" + file + "x"]).status,
		0,
	);
	for (const bad of [
		"WORKSPACE=",
		"WORKSPACE=other",
		"FILE=",
		"FILE=/tmp/x",
		"FILE=src/../" + file,
		"FILE=src/link.test.ts",
		"FILE=src/missing.test.ts",
		"TEST_NAME=[",
		"TEST_NAME=two words",
		"TEST_NAME=--help",
	]) {
		const r = run([...valid, bad]);
		assert.notEqual(r.status, 0, bad);
		assert.equal(r.stdout, "");
		assert.match(r.stderr, /WORKSPACE|FILE|TEST_NAME/);
	}
	for (const mode of ["fail", "skip", "missing", "broken", "wrong"])
		assert.notEqual(run(valid, mode).status, 0, mode);
});
