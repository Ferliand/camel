// Peer responsiveness probe (#317): while one lane runs a suite, run a small
// command in the other lane's worktree back to back and record how long each
// run takes. Pure apart from the injected runner.

/** A focused server test: exists at both arms and does not take the test gate. */
export const PROBE_ARGV = [
	"make",
	"test-focused",
	"WORKSPACE=server",
	"FILE=src/core/position.test.ts",
];

/**
 * Run `runProbe` repeatedly, one at a time, until `work` settles or `stopped()`
 * turns true. The in-flight probe is awaited before this resolves, so the next
 * lane never starts under a leftover probe. Rejects with `work`'s error.
 * @template T
 * @param {Promise<T>} work
 * @param {() => Promise<{ status: string, wallMs: number }>} runProbe
 * @param {() => boolean} [stopped]
 * @returns {Promise<{ value: T, probes: { status: string, wallMs: number }[] }>}
 */
export async function probeWhile(work, runProbe, stopped = () => false) {
	let settled = false;
	const outcome = work.then(
		(value) => {
			settled = true;
			return { value };
		},
		(error) => {
			settled = true;
			return { error };
		},
	);
	/** @type {{ status: string, wallMs: number }[]} */
	const probes = [];
	// At least one probe per lane, even when the lane finishes quickly.
	do {
		if (stopped()) break;
		probes.push(await runProbe());
	} while (!settled && !stopped());
	const result = await outcome;
	if ("error" in result) throw result.error;
	return { value: result.value, probes };
}

/**
 * Median, p90 (nearest rank) and max over successful probes; failures counted.
 * @param {{ status: string, wallMs: number }[]} probes
 */
export function summarizeProbe(probes) {
	const ok = probes
		.filter((p) => p.status === "ok")
		.map((p) => p.wallMs)
		.sort((a, b) => a - b);
	const failures = probes.length - ok.length;
	if (!ok.length) {
		return {
			count: probes.length,
			failures,
			medianMs: null,
			p90Ms: null,
			maxMs: null,
		};
	}
	const mid = Math.floor(ok.length / 2);
	const medianMs = ok.length % 2 ? ok[mid] : (ok[mid - 1] + ok[mid]) / 2;
	const p90Ms = ok[Math.min(ok.length - 1, Math.ceil(0.9 * ok.length) - 1)];
	return {
		count: probes.length,
		failures,
		medianMs,
		p90Ms,
		maxMs: ok[ok.length - 1],
	};
}
