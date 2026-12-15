// Parsers for benchmark tool output. Pure functions; no I/O.

const num = (value) => (value === undefined ? null : Number(value));

/**
 * Parse the file written by BSD `/usr/bin/time -l -o <file>` (macOS).
 * `maxRssBytes` is the largest single process in the waited-for tree (BSD
 * reports bytes), not the sum of the process tree.
 */
export function parseBsdTime(text) {
	const times = text.match(
		/([\d.]+)\s+real\s+([\d.]+)\s+user\s+([\d.]+)\s+sys/,
	);
	const rss = text.match(/(\d+)\s+maximum resident set size/);
	return {
		real: num(times?.[1]),
		user: num(times?.[2]),
		sys: num(times?.[3]),
		maxRssBytes: num(rss?.[1]),
		abnormal: /terminated abnormally/.test(text),
	};
}

/** GNU time format whose output parseGnuTime reads. */
export const GNU_TIME_FORMAT = "%e real %U user %S sys %M maxrss_kib";

/**
 * Parse the file written by GNU `/usr/bin/time -f GNU_TIME_FORMAT -o <file>`
 * (Linux). `%M` is ru_maxrss in KiB: the largest single waited-for process,
 * the same meaning as BSD's. GNU time writes "Command exited with non-zero
 * status N" or "Command terminated by signal N" before the format line; only
 * the signal counts as abnormal (GNU time then exits 128+N, not by signal).
 */
export function parseGnuTime(text) {
	const m = text.match(
		/([\d.]+) real ([\d.]+) user ([\d.]+) sys (\d+) maxrss_kib/,
	);
	return {
		real: num(m?.[1]),
		user: num(m?.[2]),
		sys: num(m?.[3]),
		maxRssBytes: m ? Number(m[4]) * 1024 : null,
		abnormal: /Command terminated by signal/.test(text),
	};
}

function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replace machine-identifying strings before results leave the host. */
export function redact(text, { home, user, host }) {
	let out = text;
	if (home) out = out.split(home).join("~");
	if (host) out = out.replace(new RegExp(escapeRegExp(host), "g"), "<host>");
	if (user) {
		out = out.replace(new RegExp(`\\b${escapeRegExp(user)}\\b`, "g"), "<user>");
	}
	return out;
}
