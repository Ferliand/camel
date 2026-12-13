// Argument parsing and validation for scripts/bench.mjs. Pure; exit code 2
// means "bad arguments" so callers can tell it apart from env refusals (3).
import { DEFAULT_SCENARIOS, SCENARIOS } from "./scenarios.mjs";

const NOT_YET = {
	"test:full":
		"test:full is not supported yet (needs test-gate integration, chunk C1a2)",
};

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
				if (raw) errors.push("--peers is not supported yet (chunk C1a2)");
				break;
			}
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
	for (const name of opts.scenarios) {
		if (NOT_YET[name]) errors.push(NOT_YET[name]);
		else if (!SCENARIOS[name]) errors.push(`unknown scenario: ${name}`);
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
	return { ...opts, baseline: !opts.smoke && opts.trials >= 3 };
}
