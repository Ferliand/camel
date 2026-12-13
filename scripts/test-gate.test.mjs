import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
	chmodSync,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Every case runs in a throwaway repo so the real cross-worktree lock (held
// while `make test-gate` runs this very suite) is never touched.
const gateSource = fileURLToPath(new URL("./test-gate.sh", import.meta.url));

function makeRepo() {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), "test-gate-")));
	execFileSync("git", ["init", "-q"], { cwd: dir });
	mkdirSync(join(dir, "scripts"));
	copyFileSync(gateSource, join(dir, "scripts/test-gate.sh"));
	chmodSync(join(dir, "scripts/test-gate.sh"), 0o755);
	const bin = join(dir, "bin");
	mkdirSync(bin);
	writeFileSync(join(bin, "npm"), `#!/bin/sh\necho "$@" > "${dir}/npm-args"\n`);
	chmodSync(join(bin, "npm"), 0o755);
	const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
	delete env.CAMEL_TEST_GATE_HELD;
	return { dir, env, lock: join(dir, ".git/camel-full-test.lock") };
}

function runGate(repo, args = [], extraEnv = {}) {
	return new Promise((resolve) => {
		const child = spawn("scripts/test-gate.sh", args, {
			cwd: repo.dir,
			env: { ...repo.env, ...extraEnv },
			stdio: ["ignore", "pipe", "pipe"],
		});
		let out = "";
		let err = "";
		child.stdout.on("data", (d) => {
			out += d;
		});
		child.stderr.on("data", (d) => {
			err += d;
		});
		child.on("close", (code) => resolve({ code, out, err }));
	});
}

function holdLock(repo, pid) {
	mkdirSync(repo.lock);
	writeFileSync(join(repo.lock, "pid"), String(pid));
	writeFileSync(join(repo.lock, "path"), "/elsewhere");
}

async function withRepo(run) {
	const repo = makeRepo();
	try {
		await run(repo);
	} finally {
		rmSync(repo.dir, { recursive: true, force: true });
	}
}

test("without arguments the gate runs npm run test and releases the lock", async () => {
	await withRepo(async (repo) => {
		const { code } = await runGate(repo);
		assert.equal(code, 0);
		assert.equal(
			readFileSync(join(repo.dir, "npm-args"), "utf8").trim(),
			"run test",
		);
		assert.equal(existsSync(repo.lock), false);
	});
});

test("a custom command keeps its exit code and the lock is removed", async () => {
	await withRepo(async (repo) => {
		const { code } = await runGate(repo, [
			"sh",
			"-c",
			"echo marker=$CAMEL_TEST_GATE_HELD; exit 7",
		]);
		assert.equal(code, 7);
		assert.equal(existsSync(repo.lock), false);
	});
});

test("the child sees the holder pid as marker", async () => {
	await withRepo(async (repo) => {
		const { code, out } = await runGate(repo, [
			"sh",
			"-c",
			'echo "marker=$CAMEL_TEST_GATE_HELD"',
		]);
		assert.equal(code, 0);
		assert.match(out, /marker=\d+/);
	});
});

test("a lock held by a live pid exits 75 without running the command", async () => {
	await withRepo(async (repo) => {
		holdLock(repo, process.pid);
		const { code, err } = await runGate(repo, ["sh", "-c", "touch ran"]);
		assert.equal(code, 75);
		assert.match(err, /already running/);
		assert.equal(existsSync(join(repo.dir, "ran")), false);
		assert.equal(existsSync(repo.lock), true);
	});
});

test("a live marker inside a held gate runs the command without locking", async () => {
	await withRepo(async (repo) => {
		holdLock(repo, process.pid);
		const { code } = await runGate(repo, ["sh", "-c", "exit 5"], {
			CAMEL_TEST_GATE_HELD: String(process.pid),
		});
		assert.equal(code, 5);
		assert.equal(
			readFileSync(join(repo.lock, "pid"), "utf8"),
			String(process.pid),
		);
	});
});

test("a dead marker is ignored and the gate still locks", async () => {
	await withRepo(async (repo) => {
		const dead = await deadPid();
		holdLock(repo, process.pid);
		const { code } = await runGate(repo, ["true"], {
			CAMEL_TEST_GATE_HELD: String(dead),
		});
		assert.equal(code, 75);
	});
});

test("a stale lock from a dead pid is recovered", async () => {
	await withRepo(async (repo) => {
		holdLock(repo, await deadPid());
		const { code, err } = await runGate(repo, ["true"]);
		assert.equal(code, 0);
		assert.match(err, /stale/i);
		assert.equal(existsSync(repo.lock), false);
	});
});

test("SIGINT to the gate's process group exits 130 and removes the lock", {
	timeout: 15000,
}, async () => {
	await withRepo(async (repo) => {
		// The gate publishes its PID before it installs traps or starts the command.
		const child = spawn(
			"scripts/test-gate.sh",
			[
				process.execPath,
				"-e",
				"console.log('ready'); setTimeout(() => {}, 30000)",
			],
			{
				cwd: repo.dir,
				env: repo.env,
				detached: true,
				stdio: ["ignore", "pipe", "ignore"],
			},
		);
		try {
			const [message] = await once(child.stdout, "data", {
				signal: AbortSignal.timeout(5000),
			});
			assert.equal(message.toString().trim(), "ready");
			assert.equal(existsSync(join(repo.lock, "pid")), true);
			const exited = once(child, "exit", { signal: AbortSignal.timeout(5000) });
			process.kill(-child.pid, "SIGINT");
			const [code] = await exited;
			assert.equal(code, 130);
			assert.equal(existsSync(repo.lock), false);
		} finally {
			if (child.pid && child.exitCode === null && child.signalCode === null) {
				process.kill(-child.pid, "SIGKILL");
			}
		}
	});
});

function deadPid() {
	return new Promise((resolve) => {
		const child = spawn("true");
		child.on("exit", () => resolve(child.pid));
	});
}

test("nested gate preserves both streams and failure status", {
	timeout: 10000,
}, async () => {
	await withRepo(async (repo) => {
		const { code, out, err } = await runGate(repo, [
			"scripts/test-gate.sh",
			"sh",
			"-c",
			"echo out; echo err >&2; exit 7",
		]);
		assert.equal(code, 7);
		assert.equal(out, "out\n");
		assert.equal(err, "err\n");
		assert.equal(existsSync(repo.lock), false);
	});
});
