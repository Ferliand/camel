// Pure helpers for the Turbo cache pilot benchmark gate (#308). No I/O.
//
// Gate (user decision, #308): hit scenarios must meet the #304 criteria
// (five valid pairs, every CPU saving positive, median >= 20%); miss
// scenarios must keep the median CPU overhead within 5% (median saving
// >= -5%). Every pair must be valid: both sides exit 0, Turbo reports the
// expected status in every lane, and every Turbo output matches npm.
import { summarize } from "./stats.mjs";

export const HIT_SCENARIOS = ["warm", "parallel"];
export const MISS_SCENARIOS = ["cold", "leaf", "shared"];
const PAIRS = 5;
const HIT_MEDIAN_MIN = 20;
const MISS_MEDIAN_MIN = -5;
const SERVER_TASK = "@camel/server#build";

/** Summed user+sys CPU in BSD time hundredths, or null if any lane is invalid. */
function cpuTicks(lanes) {
	if (!Array.isArray(lanes) || lanes.length === 0) return null;
	let ticks = 0;
	for (const { userS, sysS } of lanes) {
		if (!Number.isFinite(userS) || !Number.isFinite(sysS)) return null;
		if (userS < 0 || sysS < 0) return null;
		ticks += Math.round((userS + sysS) * 100);
	}
	return ticks;
}

/** CPU saving of B over A in percent: 100 * (A - B) / A. */
export function pairSavings(aLanes, bLanes) {
	const a = cpuTicks(aLanes);
	const b = cpuTicks(bLanes);
	if (a === null || b === null || a === 0) return null;
	return (100 * (a - b)) / a;
}

/** The npm (A) and Turbo (B) builds a paired benchmark compares for `ws`. */
export function pairTarget(ws) {
	if (ws !== "server" && ws !== "client") {
		throw new Error(`no paired build for workspace ${ws}`);
	}
	return {
		npm: ["npm", "run", "build", `--workspace=${ws}`],
		make: ["make", `build-${ws}-cached`],
		taskId: `@camel/${ws}#build`,
	};
}

/** Cache status ("hit" | "miss") of one task (default: the server build) in a Turbo run summary. */
export function parseRunSummary(summary, taskId = SERVER_TASK) {
	const task = summary?.tasks?.find((t) => t.taskId === taskId);
	const status = task?.cache?.status;
	return typeof status === "string" ? status.toLowerCase() : null;
}

/** Why a measured pair is invalid, or null when it is valid. */
export function pairProblem({ a, b, expected, observed, ref, digests }) {
	if ([...a, ...b].some((l) => l.exitCode !== 0)) return "non-zero exit";
	if (observed.length !== b.length || observed.some((s) => s !== expected)) {
		return `status ${expected}/${observed.join(",") || "none"}`;
	}
	if (digests.length !== b.length || digests.some((d) => d !== ref)) {
		return `digest ${ref}/${digests.join(",")}`;
	}
	return null;
}

function evaluateScenario(kind, pairs = []) {
	const problems = pairs
		.map((p, i) => (p.problem ? `pair ${i + 1}: ${p.problem}` : null))
		.filter(Boolean);
	const values = pairs.map((p) => p.savings);
	const stats = summarize(values);
	const complete =
		pairs.length === PAIRS && stats.n === PAIRS && problems.length === 0;
	const pass =
		complete &&
		(kind === "hit"
			? stats.min > 0 && stats.median >= HIT_MEDIAN_MIN
			: stats.median >= MISS_MEDIAN_MIN);
	return { kind, ...stats, values, problems, pass };
}

/** Apply the #308 gate to { scenario: [{ savings, problem }] }. */
export function evaluateGate(byScenario) {
	const scenarios = {};
	for (const name of HIT_SCENARIOS) {
		scenarios[name] = evaluateScenario("hit", byScenario[name]);
	}
	for (const name of MISS_SCENARIOS) {
		scenarios[name] = evaluateScenario("miss", byScenario[name]);
	}
	return {
		pass: Object.values(scenarios).every((s) => s.pass),
		scenarios,
	};
}
