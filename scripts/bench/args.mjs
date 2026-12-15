// Argument parsing and validation for scripts/bench.mjs. Pure; exit code 2
// means "bad arguments" so callers can tell it apart from env refusals (3).
import { DEFAULT_SCENARIOS, SCENARIOS } from "./scenarios.mjs";

function value(argv, i, name, errors) {
	const v = argv[i + 1];
	if (v === undefined || v.startsWith("--"))
		errors.push(`${name} needs a value`);
	return v ?? "";
}

export function parseArgs(argv) {
	const opts = {
		scenarios: DEFAULT_SCENARIOS,
		trials: 3,
		mode: "warm",
		smoke: false,
		envOnly: false,
		peer: null,
		interleave: false,
		probe: false,
		noisyLoad: null,
		out: null,
	};
	const errors = [];
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		switch (arg) {
			case "--scenarios": {
				const raw = value(argv, i++, arg, errors).trim();
				if (raw)
					opts.scenarios = raw
						.split(",")
						.map((s) => s.trim())
						.filter(Boolean);
				break;
			}
			case "--trials":
				opts.trials = Number(value(argv, i++, arg, errors) || "3");
				break;
			case "--mode":
				opts.mode = value(argv, i++, arg, errors) || "warm";
				break;
			case "--noisy-load": {
				const raw = value(argv, i++, arg, errors);
				opts.noisyLoad = raw === "" ? null : Number(raw);
				break;
			}
			case "--out":
				opts.out = value(argv, i++, arg, errors);
				break;
			case "--peers": {
				const raw = value(argv, i++, arg, errors).trim();
				if (!raw || raw.includes(",") || opts.peer)
					errors.push("--peers expects one worktree path");
				opts.peer = raw;
				break;
			}
			case "--interleave":
				opts.interleave = true;
				break;
			case "--probe":
				opts.probe = true;
				break;
			case "--smoke":
				opts.smoke = true;
				break;
			case "--env-only":
				opts.envOnly = true;
				break;
			default:
				errors.push(`unknown argument: ${arg}`);
		}
	}
	if (opts.interleave && !opts.peer) errors.push("--interleave needs --peers");
	if (opts.probe && !(opts.peer && opts.interleave))
		errors.push("--probe needs --peers and --interleave");
	if (
		opts.peer &&
		(opts.envOnly ||
			opts.scenarios === DEFAULT_SCENARIOS ||
			opts.mode !== "warm" ||
			!opts.scenarios.length ||
			// Concurrent lanes would both take the test gate; interleaved lanes run one at a time.
			(!opts.interleave &&
				opts.scenarios.some((name) =>
					SCENARIOS[name]?.steps.some((step) => step.gate),
				)) ||
			new Set(opts.scenarios).size !== opts.scenarios.length)
	)
		errors.push(
			"--peers requires explicit unique warm scenarios, and gated scenarios also need --interleave",
		);
	for (const name of opts.scenarios) {
		if (!Object.hasOwn(SCENARIOS, name))
			errors.push(`unknown scenario: ${name}`);
	}
	if (!Number.isInteger(opts.trials) || opts.trials < 1) {
		errors.push("--trials must be an integer >= 1");
	}
	if (!["warm", "cold"].includes(opts.mode))
		errors.push("--mode must be warm or cold");
	if (opts.mode === "cold") {
		const noCache = opts.scenarios.filter(
			(s) => SCENARIOS[s] && !SCENARIOS[s].cold,
		);
		if (noCache.length) {
			errors.push(
				`--mode cold only applies to scenarios with deletable caches; not: ${noCache.join(", ")}`,
			);
		}
	}
	if (opts.noisyLoad !== null && !(opts.noisyLoad > 0)) {
		errors.push("--noisy-load must be a positive number");
	}
	if (errors.length) return { exitCode: 2, errors };
	return {
		...opts,
		baseline: !opts.smoke && opts.trials >= (opts.interleave ? 5 : 3),
	};
}
