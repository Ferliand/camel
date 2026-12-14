import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
	DEFAULT_RUN_KEEP,
	gatedIntegrationExcludes,
	integrationTestFiles,
} from "./gated-integration-tests.mjs";

const serverRoot = fileURLToPath(new URL("../server/", import.meta.url));
// A test registered at column 0 runs by default unless a gated wrapper hides it.
const TOP_LEVEL_TEST = /^(describe|it|test)(\.(only|each|concurrent))?\(/m;
const GATE = /RUN_INTEGRATION|RUN_LLM_IT/;
const LOCAL_IMPORT = /(?:from|import)\s+["'](\.\.?\/[^"']+)["']/g;

const read = (rel) => readFileSync(join(serverRoot, rel), "utf8");

function localImports(rel) {
	return [...read(rel).matchAll(LOCAL_IMPORT)]
		.map((m) => join(dirname(rel), m[1]).replace(/\.js$/, ".ts"))
		.filter((p) => existsSync(join(serverRoot, p)));
}

test("no gate env excludes every integration file except the keep list", () => {
	const all = integrationTestFiles(serverRoot);
	const excluded = gatedIntegrationExcludes(serverRoot, {});
	assert.ok(excluded.length > 0);
	assert.deepEqual(
		excluded,
		all.filter((f) => !DEFAULT_RUN_KEEP.includes(f)),
	);
	for (const f of excluded) {
		assert.match(f, /^src\/.*\.integration\.test\.ts$/);
	}
});

test("either gate env disables the exclusion", () => {
	assert.deepEqual(
		gatedIntegrationExcludes(serverRoot, { RUN_INTEGRATION: "1" }),
		[],
	);
	assert.deepEqual(
		gatedIntegrationExcludes(serverRoot, { RUN_INTEGRATION: "0" }),
		[],
	);
	assert.deepEqual(
		gatedIntegrationExcludes(serverRoot, { RUN_LLM_IT: "1" }),
		[],
	);
	assert.ok(
		gatedIntegrationExcludes(serverRoot, { RUN_INTEGRATION: "" }).length > 0,
	);
});

test("keep-list files exist and register a test at the top level", () => {
	const all = integrationTestFiles(serverRoot);
	for (const f of DEFAULT_RUN_KEEP) {
		assert.ok(all.includes(f), `${f} is not an integration test file`);
		assert.match(read(f), TOP_LEVEL_TEST, `${f} has no ungated test`);
	}
});

test("excluded files register no top-level test and reference a gate", () => {
	for (const f of gatedIntegrationExcludes(serverRoot, {})) {
		assert.doesNotMatch(read(f), TOP_LEVEL_TEST, `${f} has an ungated test`);
		const sources = [f, ...localImports(f)];
		assert.ok(
			sources.some((s) => GATE.test(read(s))),
			`${f} references no RUN_INTEGRATION or RUN_LLM_IT gate`,
		);
	}
});
