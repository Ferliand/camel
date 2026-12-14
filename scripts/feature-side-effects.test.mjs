import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { isSideEffectFreeFeatureModule } from "../client/feature-side-effects.mjs";
import { findFeatureSideEffects } from "./feature-side-effects.mjs";

const repo = "/repo/client/src";

test("the predicate covers only non-test feature TS modules", () => {
	const yes = [
		`${repo}/features/board/CardView.tsx`,
		`${repo}/features/board/index.ts`,
		`${repo}/features/agent/deep/agentApi.ts`,
		`${repo}/features/board/CardView.tsx?v=1`,
		"C:\\repo\\client\\src\\features\\board\\CardView.tsx",
	];
	const no = [
		`${repo}/features/board/CardView.test.tsx`,
		`${repo}/features/board/cards.spec.ts`,
		`${repo}/features/board/api.test-support.ts`,
		`${repo}/features/board/types.d.ts`,
		`${repo}/features/tracker/trackerRoadmap.css`,
		`${repo}/shared/apiRequest.ts`,
		`${repo}/pages/BoardPage.tsx`,
		`${repo}/layout/AppLayout.tsx`,
		`${repo}/api.ts`,
		"/repo/node_modules/pkg/features/x.ts",
		"/repo/node_modules/recharts/es6/index.js",
	];
	for (const id of yes)
		assert.equal(isSideEffectFreeFeatureModule(id), true, id);
	for (const id of no)
		assert.equal(isSideEffectFreeFeatureModule(id), false, id);
});

function fixture(files) {
	const root = mkdtempSync(join(tmpdir(), "feature-effects-"));
	const src = join(root, "client", "src");
	for (const [path, body] of Object.entries(files)) {
		const file = join(src, path);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, body);
	}
	return { root, src };
}

function scan(files) {
	const { root, src } = fixture(files);
	try {
		return findFeatureSideEffects(src).map((v) => `${v.file}: ${v.reason}`);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

test("declarations, bound imports, exports and CSS imports are allowed", () => {
	assert.deepEqual(
		scan({
			"features/a/index.ts": [
				'import { make } from "./make";',
				'import "./a.css";',
				"export { make };",
				'export type { T } from "./make";',
				"export const value = make();",
				"export function f() { window.alert(1); }",
				"export class C {}",
				"interface I { x: number }",
				"type U = I;",
				"enum E { A }",
				"export default f;",
			].join("\n"),
			"features/a/make.ts": "export const make = () => 1; export type T = 1;",
			"features/a/a.css": "",
		}),
		[],
	);
});

test("top-level expression statements in feature modules are flagged", () => {
	const found = scan({
		"features/a/register.ts":
			'window.addEventListener("load", () => {});\nexport const x = 1;',
	});
	assert.equal(found.length, 1);
	assert.match(
		found[0],
		/features\/a\/register\.ts: top-level ExpressionStatement/,
	);
});

test("bare non-CSS imports inside feature modules are flagged", () => {
	const found = scan({
		"features/a/View.tsx": 'import "./polyfill";\nexport const V = 1;',
		"features/a/polyfill.ts": "export {};",
	});
	assert.equal(found.length, 1);
	assert.match(found[0], /features\/a\/View\.tsx: bare import "\.\/polyfill"/);
});

test("bare imports of feature modules from outside features are flagged", () => {
	const found = scan({
		"main.tsx": 'import "./features/a/register";\nexport {};',
		"features/a/register.ts": "export const x = 1;",
		"pages/Page.tsx": 'import "../shared/styles.css";\nexport {};',
	});
	assert.equal(found.length, 1);
	assert.match(found[0], /main\.tsx: bare import "\.\/features\/a\/register"/);
});

test("test files are not scanned", () => {
	assert.deepEqual(
		scan({ "features/a/a.test.ts": 'vi.mock("./x");\nexport {};' }),
		[],
	);
});

test("the client source tree has no feature side effects", () => {
	const src = join(import.meta.dirname, "..", "client", "src");
	assert.deepEqual(
		findFeatureSideEffects(src).map((v) => `${v.file}: ${v.reason}`),
		[],
	);
});
