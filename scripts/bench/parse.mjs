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
