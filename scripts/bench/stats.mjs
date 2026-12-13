// Summary statistics over benchmark trials. Pure functions; no I/O.

export const METRICS = [
	"wallMs",
	"userS",
	"sysS",
	"maxRssBytes",
	"treeRssBytes",
];

export function summarize(values) {
	const sorted = values
		.filter((v) => typeof v === "number" && Number.isFinite(v))
		.sort((a, b) => a - b);
	const n = sorted.length;
	if (n === 0) return { n: 0, median: null, min: null, max: null };
	const mid = Math.floor(n / 2);
	const median = n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
	return { n, median, min: sorted[0], max: sorted[n - 1] };
}

/** "median (min–max)", or "n/a" when no trial qualified. */
export function formatStat(stat, fmt) {
	if (stat.n === 0) return "n/a";
	if (stat.n === 1) return fmt(stat.median);
	return `${fmt(stat.median)} (${fmt(stat.min)}–${fmt(stat.max)})`;
}

function byMetric(trials) {
	return Object.fromEntries(
		METRICS.map((m) => [m, summarize(trials.map((t) => t[m]))]),
	);
}

/** Failed and skipped trials are counted but excluded from every median. */
export function summarizeScenario(trials) {
	const ok = trials.filter((t) => t.status === "ok");
	const skipped = trials.filter((t) => t.status === "skipped").length;
	return {
		total: trials.length,
		skipped,
		failed: trials.length - ok.length - skipped,
		all: byMetric(ok),
		quiet: byMetric(ok.filter((t) => !t.noisy)),
	};
}
