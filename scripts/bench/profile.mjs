// Pure helpers for scripts/test-profile.mjs (issue #317). No I/O here.
import { childEnv } from "./env.mjs";
import { GATE_BUSY } from "./run.mjs";

export const PROFILE_WORKSPACES = ["server", "client"];
export const INTERRUPTED = 130;
const IMPORT_LIMIT = 25;
const SLOWEST_FILES = 20;
const KNOWN_STATUSES = ["passed", "failed", "skipped", "pending", "todo"];

// CSI sequences (colors, cursor moves) that Vitest may emit when FORCE_COLOR leaks.
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching ESC is the point.
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

export function stripAnsi(text) {
	return text.replace(ANSI, "");
}

/** Vitest formatTime output (`831ms`, `2.51s`, `1m 12s`) → ms, else null. */
export function parseDurationToken(token) {
	const t = token?.trim();
	if (!t) return null;
	let m = t.match(/^(\d+)m(?:\s+([\d.]+)s)?$/);
	if (m) return Math.round(Number(m[1]) * 60000 + Number(m[2] ?? 0) * 1000);
	m = t.match(/^([\d.]+)ms$/);
	if (m) return Math.round(Number(m[1]));
	m = t.match(/^([\d.]+)s$/);
	if (m) return Math.round(Number(m[1]) * 1000);
	return null;
}

/** Summary `Duration <total> (<phase> <time>, ...)` → ms per phase, or null. */
export function parsePhases(text) {
	const m = text.match(/Duration\s+([^(\n]+?)\s*\(([^)\n]*)\)/);
	if (!m) return null;
	const phases = { durationMs: parseDurationToken(m[1]) };
	for (const part of m[2].split(",")) {
		const pm = part.trim().match(/^([a-z]+)\s+(.+)$/i);
		if (pm) phases[pm[1]] = parseDurationToken(pm[2]);
	}
	return phases;
}

const TIME = String.raw`(\d+m(?:\s+[\d.]+s)?|[\d.]+m?s)`;
// Nested rows (imports of the row above) start with "↳ ".
const ROW = new RegExp(
	String.raw`^(\u21b3\s+)?(\S+)\s+${TIME}\s+${TIME}(?:\s|$)`,
);

/** The `--experimental.importDurations.print` table → rows and totals. */
export function parseImportBreakdown(text) {
	const lines = text.split("\n");
	const start = lines.findIndex((l) =>
		l.startsWith("Import Duration Breakdown"),
	);
	const rows = [];
	if (start !== -1) {
		for (const line of lines.slice(start + 1)) {
			if (line.startsWith("Total imports")) break;
			const m = line.trim().match(ROW);
			if (m)
				rows.push({
					module: m[2],
					nested: Boolean(m[1]),
					selfMs: parseDurationToken(m[3]),
					totalMs: parseDurationToken(m[4]),
				});
		}
	}
	const total = text.match(
		/Total import time \(self\/total\):\s*(\S+)\s*\/\s*(\S+)/,
	);
	return {
		rows,
		totalSelfMs: total ? parseDurationToken(total[1]) : null,
		totalTotalMs: total ? parseDurationToken(total[2]) : null,
	};
}

const byCodepoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function relative(path, root) {
	const prefix = root.endsWith("/") ? root : `${root}/`;
	return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

/** Vitest JSON reporter output → full test inventory and per-file wall time. */
export function buildInventory(report, workspaceRoot) {
	const tests = [];
	const counts = Object.fromEntries(
		[...KNOWN_STATUSES, "other"].map((s) => [s, 0]),
	);
	const importFailedFiles = [];
	const fileTimes = [];
	for (const result of report.testResults ?? []) {
		const file = relative(result.name, workspaceRoot);
		const assertions = result.assertionResults ?? [];
		if (!assertions.length && result.status === "failed")
			importFailedFiles.push(file);
		for (const a of assertions) {
			tests.push({ file, name: a.fullName, status: a.status });
			counts[KNOWN_STATUSES.includes(a.status) ? a.status : "other"]++;
		}
		fileTimes.push({
			file,
			wallMs: (result.endTime ?? 0) - (result.startTime ?? 0),
			tests: assertions.length,
		});
	}
	tests.sort(
		(a, b) =>
			byCodepoint(a.file, b.file) ||
			byCodepoint(a.name, b.name) ||
			byCodepoint(a.status, b.status),
	);
	importFailedFiles.sort(byCodepoint);
	const slowest = [...fileTimes].sort(
		(a, b) => b.wallMs - a.wallMs || byCodepoint(a.file, b.file),
	);
	fileTimes.sort((a, b) => byCodepoint(a.file, b.file));
	return {
		files: fileTimes.length,
		numTotalTests: report.numTotalTests ?? null,
		numFailedTestSuites: report.numFailedTestSuites ?? null,
		counts,
		importFailedFiles,
		slowestFiles: slowest.slice(0, SLOWEST_FILES),
		fileTimes,
		tests,
	};
}

/**
 * Whether to write a profile and which code to exit with. A busy gate or an
 * interrupt writes nothing; a missing report never turns into success.
 */
export function profileExit({ code, signal, reportOk }) {
	if (code === null || code === undefined)
		return {
			write: false,
			code: signal === "SIGINT" || signal === "SIGTERM" ? INTERRUPTED : 1,
		};
	if (code === GATE_BUSY || code === INTERRUPTED) return { write: false, code };
	if (reportOk) return { write: true, code };
	return { write: false, code: code || 1 };
}

export function profileArgv(workspace, reportPath) {
	return [
		"scripts/test-gate.sh",
		"npm",
		"run",
		"test",
		`--workspace=${workspace}`,
		"--",
		"--reporter=default",
		"--reporter=json",
		`--outputFile.json=${reportPath}`,
		"--experimental.importDurations.print",
		"--experimental.importDurations.limit",
		String(IMPORT_LIMIT),
	];
}

/** Same stripped environment as bench children: no DB or integration gates. */
export function spawnOptions(env, cwd) {
	return { cwd, env: childEnv(env), stdio: ["ignore", "pipe", "pipe"] };
}

export function relativizePaths(text, root) {
	const prefix = root.endsWith("/") ? root : `${root}/`;
	return text.split(prefix).join("");
}
