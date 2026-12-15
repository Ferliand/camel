import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import {
	checkImports,
	collectImportViolations,
	DEEP_IMPORT_RULE_ID,
} from "./imports.mjs";
import * as map from "./map.mjs";
import {
	checkTransportEntries,
	runtimeImports,
	TRANSPORT_ENTRY_RULE_ID,
} from "./transport-entry.mjs";

/**
 * @param {Record<string, string>} files repo-relative path → source
 * @param {(dir: string) => void} run
 */
function withTree(files, run) {
	const dir = mkdtempSync(join(tmpdir(), ".tmp-fm-transport-"));
	try {
		for (const [rel, source] of Object.entries(files)) {
			mkdirSync(join(dir, dirname(rel)), { recursive: true });
			writeFileSync(join(dir, rel), source);
		}
		run(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe("runtimeImports (strict scanner)", () => {
	const typeOnly = [
		`import type { A } from "./a";`,
		`import type A from "./a";`,
		`import type {\n\tA,\n\tB,\n} from "./a";`,
		`export type { A } from "./a";`,
		`// import { a } from "./a";`,
		`/* export * from "./a"; */`,
		`export function f() { return 1; }`,
	];
	for (const source of typeOnly) {
		it(`treats as non-runtime: ${JSON.stringify(source)}`, () => {
			assert.deepEqual(runtimeImports(source), []);
		});
	}

	const runtime = [
		[`import { a } from "./a";`, "./a"],
		[`import { type A } from "./a";`, "./a"],
		[`import {\n\ttype A,\n} from "./a";`, "./a"],
		[`import a from "./a";`, "./a"],
		[`import * as a from "./a";`, "./a"],
		[`import "./a";`, "./a"],
		[`export * from "./a";`, "./a"],
		[`export { a } from "./a";`, "./a"],
		[`export { type A } from "./a";`, "./a"],
		[`const m = await import("./a");`, "./a"],
		[`const m = require("./a");`, "./a"],
	];
	for (const [source, specifier] of runtime) {
		it(`treats as runtime: ${JSON.stringify(source)}`, () => {
			assert.deepEqual(runtimeImports(source), [specifier]);
		});
	}
});

const pureLeaf = `import type { Req } from "../../shared/apiRequest";\nexport function createXApi(r: Req) { return { r }; }\nexport type XThing = { id: number };\n`;

describe("checkTransportEntries", () => {
	it("accepts an entry that re-exports a pure same-feature leaf", () => {
		withTree(
			{
				"client/src/features/x/api.ts": `export { createXApi } from "./xApi";\nexport type { XThing } from "./xApi";\n`,
				"client/src/features/x/xApi.ts": pureLeaf,
			},
			(dir) => assert.deepEqual(checkTransportEntries({ rootDir: dir }), []),
		);
	});

	it("ignores features without a transport entry", () => {
		withTree(
			{ "client/src/features/x/index.ts": `export * from "./View";\n` },
			(dir) => assert.deepEqual(checkTransportEntries({ rootDir: dir }), []),
		);
	});

	const rejected = [
		[
			"a leaf with a runtime import",
			{
				"client/src/features/x/api.ts": `export { createXApi } from "./xApi";\n`,
				"client/src/features/x/xApi.ts": `import { helper } from "../../shared/helper";\nexport const createXApi = helper;\n`,
			},
			/xApi/,
		],
		[
			"a .tsx target",
			{
				"client/src/features/x/api.ts": `export { createXApi } from "./XView";\n`,
				"client/src/features/x/XView.tsx": pureLeaf,
			},
			/XView/,
		],
		[
			"the feature index",
			{
				"client/src/features/x/api.ts": `export { createXApi } from "./index";\n`,
				"client/src/features/x/index.ts": pureLeaf,
			},
			/index/,
		],
		[
			"another feature's leaf",
			{
				"client/src/features/x/api.ts": `export { createYApi } from "../y/yApi";\n`,
				"client/src/features/y/yApi.ts": pureLeaf,
			},
			/yApi/,
		],
		[
			"a package import",
			{
				"client/src/features/x/api.ts": `export { useState } from "react";\n`,
			},
			/react/,
		],
		[
			"a dynamic import",
			{
				"client/src/features/x/api.ts": `export const load = () => import("./xApi");\n`,
				"client/src/features/x/xApi.ts": pureLeaf,
			},
			/xApi/,
		],
		[
			"a missing target",
			{
				"client/src/features/x/api.ts": `export { createXApi } from "./gone";\n`,
			},
			/gone/,
		],
	];
	for (const [name, files, pattern] of rejected) {
		it(`rejects ${name}`, () => {
			withTree(files, (dir) => {
				const violations = checkTransportEntries({ rootDir: dir });
				assert.equal(violations.length, 1, violations.join("\n"));
				assert.match(violations[0], new RegExp(TRANSPORT_ENTRY_RULE_ID));
				assert.match(violations[0], /client\/src\/features\/x\/api\.ts/);
				assert.match(violations[0], pattern);
			});
		});
	}

	it("runs as part of collectImportViolations", () => {
		withTree(
			{
				"client/src/features/x/index.ts": `export {};\n`,
				"client/src/features/x/api.ts": `export { createXApi } from "./xApi";\n`,
				"client/src/features/x/xApi.ts": `import { helper } from "../../shared/helper";\nexport const createXApi = helper;\n`,
			},
			(dir) => {
				const violations = collectImportViolations({ rootDir: dir, map });
				assert.ok(
					violations.some(
						(v) => v.includes(TRANSPORT_ENTRY_RULE_ID) && v.includes("xApi"),
					),
					violations.join("\n"),
				);
			},
		);
	});
});

describe("transport entry importers", () => {
	const check = (filePath, specifier) =>
		checkImports({
			filePath,
			source: `import { createXApi } from "${specifier}";\n`,
			map,
		});

	it("lets the api hub import a feature transport entry", () => {
		assert.deepEqual(check("client/src/api.ts", "./features/agent/api"), []);
	});

	it("lets files inside the feature import its own entry", () => {
		assert.deepEqual(
			check("client/src/features/agent/AgentComposer.tsx", "./api"),
			[],
		);
	});

	const flagged = [
		["a page", "client/src/pages/AgentPage.tsx", "../features/agent/api"],
		["another feature", "client/src/features/board/x.ts", "../agent/api"],
		["a nested path", "client/src/api.ts", "./features/agent/api/inner"],
		["a lookalike name", "client/src/api.ts", "./features/agent/apiHelpers"],
		["the old leaf", "client/src/api.ts", "./features/my-work/myWork"],
		["a server module api", "server/src/routes.ts", "./modules/board/api.js"],
	];
	for (const [name, filePath, specifier] of flagged) {
		it(`flags ${name}`, () => {
			const violations = check(filePath, specifier);
			assert.equal(violations.length, 1, violations.join("; "));
			assert.match(violations[0], new RegExp(DEEP_IMPORT_RULE_ID));
		});
	}
});
