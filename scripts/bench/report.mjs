// Render benchmark trials (JSONL records) as a markdown report. Pure.
import { formatStat, summarize, summarizeScenario } from "./stats.mjs";

const sec = (ms) => `${(ms / 1000).toFixed(2)}s`;
const cpu = (s) => `${s.toFixed(2)}s`;
const mib = (b) => `${Math.round(b / 1024 / 1024)}`;
const load = (v) => v.toFixed(2);

function groupBy(trials, keyFn) {
	const map = new Map();
	for (const t of trials) {
		const key = keyFn(t);
		if (!map.has(key)) map.set(key, []);
		map.get(key).push(t);
	}
	return map;
}

const label = (t) => (t.lane ? t.scenario + " " + t.lane : t.scenario);
function comparisonTable(meta) {
	if (!meta.comparisons) return [];
	const fmt = meta.interleave ? (v) => v.toFixed(2) + "%" : sec;
	const rows = [
		"## A (peer) and B (local)",
		"",
		meta.interleave
			? "AB pairs in order. CPU savings = (A − B) / A. Threshold requires ≥5 valid pairs, all positive, median ≥20%. This pair comparison is CPU only; wall time, CPU and RSS medians for each arm are in the per-lane summary tables below."
			: "Parallel batch makespan from launch through completion of both lanes.",
		"",
	];
	for (const [name, c] of Object.entries(meta.comparisons)) {
		rows.push(
			`- ${name} median (min–max): ${formatStat(c.stats, fmt)}. Trials: ${c.values.map((v) => (v == null ? "n/a" : fmt(v))).join(", ")}${meta.interleave ? "; CPU threshold: " + (c.meetsThreshold ? "met" : "not established") : ""}`,
		);
	}
	return [...rows, ""];
}
function probeTable(trials) {
	const probed = trials.filter((t) => t.probe);
	if (!probed.length) return [];
	const ms = (v) => (v == null ? "n/a" : sec(v));
	const rows = [
		"## Peer responsiveness",
		"",
		"While each lane ran, the other lane's worktree ran `make test-focused WORKSPACE=server FILE=src/core/position.test.ts` back to back. Probe runs add load and warm the peer's caches, so these trials are not AC2 wall/CPU/memory trials; take those from a run without `--probe`.",
		"",
		"| Lane under load | Probes | Failed | Median (of trial medians) | p90 (of trial p90s) | Max |",
		"|---|---|---|---|---|---|",
	];
	for (const [key, group] of groupBy(probed, label)) {
		const all = group.map((t) => t.probe);
		const count = all.reduce((a, p) => a + p.count, 0);
		const failures = all.reduce((a, p) => a + p.failures, 0);
		const pick = (k) => summarize(all.map((p) => p[k])).median;
		const top = summarize(all.map((p) => p.maxMs)).max;
		rows.push(
			`| ${key} | ${count} | ${failures} | ${ms(pick("medianMs"))} | ${ms(pick("p90Ms"))} | ${ms(top)} |`,
		);
	}
	return [...rows, ""];
}
function scenarioTable(trials, set) {
	const rows = [
		"| Scenario | Mode | OK/Total | Skipped | Wall | User CPU | Sys CPU | Max 1-proc RSS MiB | Tree RSS MiB (sampled) |",
		"|---|---|---|---|---|---|---|---|---|",
	];
	for (const [key, group] of groupBy(
		trials,
		(t) => `${label(t)}\u0000${t.mode}`,
	)) {
		const [scenario, mode] = key.split("\u0000");
		const s = summarizeScenario(group);
		const m = s[set];
		rows.push(
			`| ${scenario} | ${mode} | ${s.total - s.failed - s.skipped}/${s.total} | ${s.skipped} | ${formatStat(m.wallMs, sec)} | ${formatStat(m.userS, cpu)} | ${formatStat(m.sysS, cpu)} | ${formatStat(m.maxRssBytes, mib)} | ${formatStat(m.treeRssBytes, mib)} |`,
		);
	}
	return rows.join("\n");
}

function trialTable(trials) {
	const rows = [
		"| Scenario | Mode | # | Status | Wall | User | Sys | Load before→after | Noisy | Steps |",
		"|---|---|---|---|---|---|---|---|---|---|",
	];
	for (const t of trials) {
		const steps = (t.steps ?? [])
			.map(
				(s) =>
					`${s.label} ${sec(s.wallMs)}${s.status === "ok" ? "" : ` (${s.status} ${s.exitCode ?? s.signal})`}`,
			)
			.join("; ");
		rows.push(
			`| ${label(t)} | ${t.mode} | ${t.trial} | ${t.status} | ${sec(t.wallMs)} | ${t.userS == null ? "n/a" : cpu(t.userS)} | ${t.sysS == null ? "n/a" : cpu(t.sysS)} | ${load(t.loadBefore)}→${load(t.loadAfter)} | ${t.noisy ? "yes" : "no"} | ${steps} |`,
		);
	}
	return rows.join("\n");
}

function keptLogs(trials) {
	const rows = trials.flatMap((t) =>
		(t.steps ?? [])
			.filter((s) => s.log)
			.map(
				(s) =>
					`- ${label(t)} #${t.trial} ${s.label} (${s.status}): \`${s.log}\``,
			),
	);
	if (!rows.length) return [];
	return [
		"## Kept logs",
		"",
		"Logs of non-ok steps, relative to this results directory (unredacted; the redacted last 40 lines are in `trials.jsonl`).",
		"",
		...rows,
		"",
	];
}

export function renderReport({ meta, env, trials, notes = {} }) {
	const lines = ["# Benchmark results", ""];
	if (!meta.baseline) {
		lines.push(
			`> **Not a baseline** (trials=${meta.trials}${meta.smoke ? ", smoke" : ""}). Do not quote these numbers.`,
			"",
		);
	}
	lines.push(
		"## Environment",
		"",
		"```json",
		JSON.stringify(env, null, 2),
		"```",
		"",
		...comparisonTable(meta),
		...probeTable(trials),
		"## Summary — all successful trials",
		"",
		"Values are median (min–max).",
		"",
		scenarioTable(trials, "all"),
		"",
		`## Summary — quiet trials only (load1 before ≤ ${meta.noisyLoad})`,
		"",
		scenarioTable(trials, "quiet"),
		"",
		"## Trials",
		"",
		trialTable(trials),
		"",
		...keptLogs(trials),
		"## Methodology",
		"",
		"- Wall time: `process.hrtime` around each step. User/sys CPU and max RSS: BSD `/usr/bin/time -l -o`.",
		"- Max 1-proc RSS is the largest single process in the step, not a sum. Tree RSS is a 4 Hz `ps -g` sample (n/a when a step ends before the second sample) of the process group: approximate, can miss short spikes, counts shared pages twice.",
		"- Warm: one untimed warm-up run per scenario. Cold: allowlisted build outputs/caches deleted before every trial; OS page cache not purged.",
		"- Step stdout and stderr go to a per-step log file; ok steps' logs are deleted, other logs are kept under `logs/`.",
		"- Failed and skipped trials are listed but excluded from medians. Skipped = test gate busy (exit 75, another worktree runs the full suite); rerun those cells. Noisy = load1 before the trial above the threshold.",
		"- Children run without DATABASE_URL, integration gates or worktree port variables.",
	);
	const scenarioNotes = Object.entries(notes);
	if (scenarioNotes.length) {
		lines.push("", "### Scenario notes", "");
		for (const [name, note] of scenarioNotes)
			lines.push(`- \`${name}\`: ${note}`);
	}
	return `${lines.join("\n")}\n`;
}
