// Run one measured command in its own process group.
import { execFileSync, spawn } from "node:child_process";
import { closeSync, openSync, readFileSync, rmSync } from "node:fs";
import { GNU_TIME_FORMAT, parseBsdTime, parseGnuTime } from "./parse.mjs";

const active = new Set();
const SAMPLE_MS = 250;

/** Default wrapper: BSD time writes rusage to a file, never to stderr. */
export const bsdTimeWrap = (timeFile) => (argv) => [
	"/usr/bin/time",
	"-l",
	"-o",
	timeFile,
	...argv,
];

/** Timing wrapper and its parser: BSD time on macOS, GNU time on Linux. */
export function platformTiming(timeFile, platform = process.platform) {
	if (platform === "darwin") {
		return { wrap: bsdTimeWrap(timeFile), parse: parseBsdTime };
	}
	if (platform === "linux") {
		return {
			wrap: (argv) => [
				"/usr/bin/time",
				"-f",
				GNU_TIME_FORMAT,
				"-o",
				timeFile,
				...argv,
			],
			parse: parseGnuTime,
		};
	}
	throw new Error(`no timing wrapper for platform ${platform}`);
}

/** Sum RSS (bytes) of every process in a process group via `ps`. */
export function psGroupRss(pgid) {
	try {
		const out = execFileSync("ps", ["-o", "rss=", "-g", String(pgid)], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		});
		return out
			.split("\n")
			.map((l) => Number(l.trim()))
			.filter((n) => Number.isFinite(n) && n > 0)
			.reduce((a, b) => a + b * 1024, 0);
	} catch {
		return 0;
	}
}

/** The test gate exits 75 when another worktree holds the lock. */
export const GATE_BUSY = 75;

function stepStatus({ exitCode, signal, abnormal, gate }) {
	if (signal) return "signal";
	if (exitCode === 0 && !abnormal) return "ok";
	if (gate && exitCode === GATE_BUSY) return "skipped";
	return "failed";
}

/** Bench exit code: interrupt > env abort > failure > skipped > ok. */
export function runExitCode({ interrupted, aborted, anyFailed, anySkipped }) {
	if (interrupted) return 130;
	if (aborted) return 3;
	if (anyFailed) return 1;
	if (anySkipped) return GATE_BUSY;
	return 0;
}

/** Kill every running step's process group (used on SIGINT/SIGTERM). */
export function abortAll(signal = "SIGTERM") {
	for (const child of active) {
		try {
			process.kill(-child.pid, signal);
		} catch {
			// Group already exited.
		}
	}
}

/**
 * Run argv once. `wrap` adds the timing wrapper (identity in tests);
 * `sampler(pgid)` returns current process-tree RSS bytes, or null to skip;
 * `logFile` sends the step's stdout and stderr to that file instead of discarding them;
 * `parseTime` reads `timeFile` (see platformTiming).
 */
export function runStep({
	argv,
	cwd,
	env,
	wrap,
	sampler,
	gate = false,
	timeFile = null,
	stdio,
	logFile = null,
	parseTime = parseBsdTime,
}) {
	if (logFile && stdio !== undefined)
		throw new Error("runStep: pass either logFile or stdio, not both");
	return new Promise((resolvePromise) => {
		const full = wrap(argv);
		const started = process.hrtime.bigint();
		// The child gets its own copy of the fd, so the parent closes it at once.
		const fd = logFile ? openSync(logFile, "w") : null;
		let child;
		try {
			child = spawn(full[0], full.slice(1), {
				cwd,
				env,
				detached: true,
				stdio: fd === null ? (stdio ?? "ignore") : ["ignore", fd, fd],
			});
		} finally {
			if (fd !== null) closeSync(fd);
		}
		active.add(child);
		let treeRssBytes = null;
		let samples = 0;
		let timer = null;
		const sample = () => {
			const rss = sampler(child.pid);
			samples++;
			if (rss > (treeRssBytes ?? 0)) treeRssBytes = rss;
		};
		if (sampler) {
			sample();
			timer = setInterval(sample, SAMPLE_MS);
		}
		let done = false;
		const finish = (exitCode, signal) => {
			if (done) return;
			done = true;
			if (timer) clearInterval(timer);
			active.delete(child);
			// Reap anything the step left behind in its group.
			try {
				process.kill(-child.pid, "SIGKILL");
			} catch {
				// Nothing left in the group.
			}
			const wallMs = Number(process.hrtime.bigint() - started) / 1e6;
			let timing = null;
			if (timeFile) {
				try {
					timing = parseTime(readFileSync(timeFile, "utf8"));
				} catch {
					// No timing file (wrapper failed to start): metrics stay null.
				}
				rmSync(timeFile, { force: true });
			}
			const abnormal = Boolean(signal) || Boolean(timing?.abnormal);
			resolvePromise({
				status: stepStatus({ exitCode, signal, abnormal, gate }),
				exitCode,
				signal: signal ?? null,
				abnormal,
				wallMs,
				userS: timing?.user ?? null,
				sysS: timing?.sys ?? null,
				maxRssBytes: timing?.maxRssBytes ?? null,
				// Only the start sample means the step ended too fast to sample.
				treeRssBytes: samples > 1 ? treeRssBytes : null,
			});
		};
		child.on("error", () => finish(127, null));
		child.on("exit", (code, signal) => finish(code, signal));
	});
}
