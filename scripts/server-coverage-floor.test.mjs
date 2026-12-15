import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

// #291: server/src/core/** has an 80% coverage floor. Running coverage on one
// core test file leaves most of core uncovered, so the run must fail on it.
test("server coverage run fails when src/core/** drops below 80%", () => {
	const reportsDir = mkdtempSync(join(tmpdir(), "camel-core-floor-"));
	const { RUN_INTEGRATION, RUN_LLM_IT, ...env } = process.env;
	try {
		const result = spawnSync(
			"npm",
			[
				"run",
				"test:coverage",
				"--workspace=server",
				"--",
				"src/core/wip.test.ts",
				`--coverage.reportsDirectory=${reportsDir}`,
				"--coverage.reporter=text-summary",
			],
			{ cwd: repoRoot, encoding: "utf8", env },
		);
		const output = `${result.stdout}\n${result.stderr}`;
		assert.notEqual(result.status, 0, output);
		assert.match(output, /does not meet "src\/core\/\*\*" threshold \(80%\)/);
	} finally {
		rmSync(reportsDir, { recursive: true, force: true });
	}
});
