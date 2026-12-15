/**
 * fast-check run parameters for property tests (#318).
 *
 * The default seed is fixed per property, so the test gate and CI are
 * reproducible. Environment overrides:
 * - FC_SEED: an integer seed, or `random` to explore new inputs.
 * - FC_PATH: the counterexample path fast-check printed; with FC_SEED it
 *   replays only the shrunk failure.
 * - FC_NUM_RUNS: a positive run count for an opt-in stress run.
 *
 * Returns a plain parameters object so this module never imports fast-check
 * at runtime.
 *
 * A deliberate copy of server/src/lib/property-params.test-support.ts; keep
 * the two in sync (the npm workspaces share no test-support package).
 */
export interface PropertyParams {
	seed: number;
	numRuns: number;
	path?: string;
	endOnFailure?: boolean;
}

type Env = Record<string, string | undefined>;

const INTEGER = /^-?\d+$/;

function parseInteger(name: string, value: string): number {
	const parsed = Number(value);
	if (!INTEGER.test(value) || !Number.isSafeInteger(parsed)) {
		throw new Error(`${name} must be an integer, got ${JSON.stringify(value)}`);
	}
	return parsed;
}

export function propertyParams(
	defaults: { seed: number; numRuns: number },
	env: Env = process.env,
): PropertyParams {
	const params: PropertyParams = { ...defaults };
	const seed = env.FC_SEED;
	if (seed !== undefined) {
		params.seed =
			seed === "random"
				? (Math.random() * 0x1_0000_0000) >>> 0
				: parseInteger("FC_SEED", seed);
	}
	const runs = env.FC_NUM_RUNS;
	if (runs !== undefined) {
		const parsed = parseInteger("FC_NUM_RUNS", runs);
		if (parsed < 1) {
			throw new Error(`FC_NUM_RUNS must be positive, got ${parsed}`);
		}
		params.numRuns = parsed;
	}
	const path = env.FC_PATH;
	if (path !== undefined) {
		if (seed === undefined || seed === "random") {
			throw new Error("FC_PATH needs the integer FC_SEED that produced it");
		}
		params.path = path;
		params.endOnFailure = true;
	}
	return params;
}
