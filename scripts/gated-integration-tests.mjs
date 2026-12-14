// Which server integration suites the default Vitest run may skip importing
// (issue #317). Every test in an excluded file is gated behind RUN_INTEGRATION
// or RUN_LLM_IT, so the default run would only import and skip it. The guard
// test (gated-integration-tests.test.mjs) checks that rule statically.
import { readdirSync } from "node:fs";
import { join } from "node:path";

// Integration files that also run ungated tests by default; never excluded.
export const DEFAULT_RUN_KEEP = [
	"src/core/allocate-work-item-key.integration.test.ts",
	"src/modules/agent/ticket-intake/routes.integration.test.ts",
	"src/modules/my-work/my-work.performance.integration.test.ts",
];

const GATE_ENVS = ["RUN_INTEGRATION", "RUN_LLM_IT"];

/** Every `src/**\/*.integration.test.ts` under serverRoot, as sorted relative paths. */
export function integrationTestFiles(serverRoot) {
	const found = [];
	const walk = (rel) => {
		for (const entry of readdirSync(join(serverRoot, rel), {
			withFileTypes: true,
		})) {
			const path = `${rel}/${entry.name}`;
			if (entry.isDirectory()) walk(path);
			else if (entry.name.endsWith(".integration.test.ts")) found.push(path);
		}
	};
	walk("src");
	return found.sort();
}

/**
 * Exclude globs for the default run. Empty when any gate env is non-empty, so
 * integration runs (CI jobs, `make test-integration`) collect every file.
 */
export function gatedIntegrationExcludes(serverRoot, env) {
	if (GATE_ENVS.some((name) => env[name])) return [];
	return integrationTestFiles(serverRoot).filter(
		(file) => !DEFAULT_RUN_KEEP.includes(file),
	);
}
