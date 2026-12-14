import { configDefaults, defineConfig } from "vitest/config";
import { gatedIntegrationExcludes } from "../scripts/gated-integration-tests.mjs";

const serverRoot = import.meta.dirname;

export default defineConfig({
	test: {
		// Keep test runs light on shared machines; CLI --maxWorkers can override.
		maxWorkers: 1,
		include: ["src/**/*.test.ts"],
		// Without RUN_INTEGRATION or RUN_LLM_IT, every test in these suites is
		// skipped, so the default run does not import them at all (#317).
		// Setting either variable collects every file again.
		exclude: [
			...configDefaults.exclude,
			...gatedIntegrationExcludes(serverRoot, process.env),
		],
		env: {
			NODE_ENV: "test",
		},
		// Opt-in via `npm run test:coverage`; informational only, no thresholds
		// until a baseline exists (#109). Env-gated integration suites are not
		// collected in this run, so modules and helpers used only by them read
		// low.
		coverage: {
			provider: "v8",
			include: ["src/**/*.ts"],
			exclude: [
				"src/**/*.test.ts",
				"src/**/*.test-support.ts",
				"src/**/*.d.ts",
				"src/**/*.generated.ts",
				"src/**/generated/**",
			],
			reporter: ["text-summary", "json-summary", "lcov"],
			reportsDirectory: "./coverage",
			reportOnFailure: true,
		},
	},
});
