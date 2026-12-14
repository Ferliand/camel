import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import {
	compareBudgets,
	gzipSum,
	jsPathname,
	packageVersion,
	ROUTES,
} from "./route-budget-lib.mjs";

const route = (overrides = {}) => ({
	found: true,
	stable: true,
	jsFiles: ["/assets/index-a.js"],
	jsGzip: 1000,
	postLandmarkJs: [],
	cssCount: 1,
	cssFailed: 0,
	style: { fontSize: "36px", fontWeight: "600", color: "rgb(0, 0, 0)" },
	missing: [],
	errors: [],
	...overrides,
});
const report = (routes) => ({ versions: {}, routes });
const both = (control, candidate) =>
	compareBudgets(report({ "/": control }), report({ "/": candidate }));

test("ROUTES covers the eight frozen AC1 routes with a landmark each", () => {
	assert.deepEqual(Object.keys(ROUTES).sort(), [
		"/",
		"/agent",
		"/board",
		"/chat",
		"/dashboard",
		"/login",
		"/signup",
		"/tracker",
	]);
	for (const [path, spec] of Object.entries(ROUTES)) {
		assert.equal(typeof spec.auth, "boolean", path);
		const kinds = ["heading", "text", "placeholder"].filter((k) => spec[k]);
		assert.equal(kinds.length, 1, `${path} needs exactly one landmark`);
	}
});

test("jsPathname keeps decoded .js/.mjs pathnames and drops the rest", () => {
	const base = "http://camel.test";
	assert.equal(jsPathname(`${base}/assets/a.js?v=1#x`), "/assets/a.js");
	assert.equal(jsPathname(`${base}/assets/w%20x.mjs`), "/assets/w x.mjs");
	assert.equal(jsPathname(`${base}/assets/a.css`), null);
	assert.equal(jsPathname(`${base}/assets/a.js.map`), null);
});

test("gzipSum counts each file once at gzip level 9 and reports missing", () => {
	const root = mkdtempSync(join(tmpdir(), "route-budget-"));
	try {
		mkdirSync(join(root, "assets"));
		const body = Buffer.from("export const x = 1;\n".repeat(50));
		writeFileSync(join(root, "assets", "a.js"), body);
		const result = gzipSum(root, [
			"/assets/a.js",
			"/assets/a.js",
			"/assets/gone.js",
		]);
		assert.deepEqual(result.files, ["/assets/a.js"]);
		assert.equal(result.bytes, gzipSync(body, { level: 9 }).length);
		assert.deepEqual(result.missing, ["/assets/gone.js"]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("gzipSum refuses paths that escape the dist root", () => {
	const root = mkdtempSync(join(tmpdir(), "route-budget-"));
	try {
		assert.deepEqual(gzipSum(root, ["/../etc/passwd.js"]).missing, [
			"/../etc/passwd.js",
		]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("compareBudgets passes when the candidate is equal or smaller", () => {
	assert.equal(both(route(), route()).ok, true);
	assert.equal(both(route(), route({ jsGzip: 999 })).ok, true);
});

test("compareBudgets fails on every gap that could hide a regression", () => {
	const cases = {
		"one byte over budget": [route(), route({ jsGzip: 1001 })],
		"style mismatch": [
			route(),
			route({ style: { ...route().style, fontSize: "30px" } }),
		],
		"page error": [route(), route({ errors: ["boom"] })],
		"missing asset": [route({ missing: ["/a.css"] }), route()],
		"landmark not found": [route(), route({ found: false })],
		"zero JS": [route({ jsGzip: 0, jsFiles: [] }), route()],
		"failed CSS": [route(), route({ cssFailed: 1 })],
		"no CSS": [route(), route({ cssCount: 0 })],
		nondeterministic: [route(), route({ stable: false })],
	};
	for (const [name, [control, candidate]] of Object.entries(cases)) {
		const result = both(control, candidate);
		assert.equal(result.ok, false, name);
		assert.ok(result.reasons.length > 0, name);
	}
});

test("compareBudgets fails when the route sets differ", () => {
	const result = compareBudgets(
		report({ "/": route(), "/login": route() }),
		report({ "/": route() }),
	);
	assert.equal(result.ok, false);
	assert.match(result.reasons.join("\n"), /\/login/);
});

test("compareBudgets reports per-route rows and a total", () => {
	const result = compareBudgets(
		report({ "/": route(), "/login": route({ jsGzip: 500 }) }),
		report({ "/": route({ jsGzip: 900 }), "/login": route({ jsGzip: 500 }) }),
	);
	assert.deepEqual(
		result.rows.map((r) => [r.path, r.control, r.candidate, r.delta]),
		[
			["/", 1000, 900, -100],
			["/login", 500, 500, 0],
			["total", 1500, 1400, -100],
		],
	);
});

function tree(files) {
	const root = mkdtempSync(join(tmpdir(), "route-budget-pkg-"));
	for (const [path, body] of Object.entries(files)) {
		const file = join(root, path);
		mkdirSync(join(file, ".."), { recursive: true });
		writeFileSync(file, body);
	}
	return root;
}
const pkg = (version) => JSON.stringify({ version });

test("packageVersion stops at the repo root and prefers the nearest install", () => {
	const root = tree({
		"node_modules/rollup/package.json": pkg("4.62.0"),
		"repo/.git": "gitdir: elsewhere",
		"repo/package-lock.json": "{}",
		"repo/node_modules/vite/package.json": pkg("8.4.2"),
		"repo/node_modules/rolldown/package.json": pkg("1.4.0"),
		"repo/client/node_modules/@vitejs/plugin-react/package.json": pkg("6.3.1"),
		"repo/node_modules/@vitejs/plugin-react/package.json": pkg("4.7.0"),
		"repo/.bench/c5c/package-lock.json": "{}",
		"repo/.bench/c5c/node_modules/vite/package.json": pkg("8.0.0"),
		"repo/.bench/c5c/client/index.html": "",
	});
	try {
		const client = join(root, "repo", "client");
		assert.equal(packageVersion(client, "rollup"), null);
		assert.equal(packageVersion(client, "vite"), "8.4.2");
		assert.equal(packageVersion(client, "@vitejs/plugin-react"), "6.3.1");
		const snapshot = join(root, "repo", ".bench", "c5c", "client");
		assert.equal(packageVersion(snapshot, "vite"), "8.0.0");
		assert.equal(packageVersion(snapshot, "rolldown"), null);
		assert.equal(packageVersion(client, "no-such-package-309"), null);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("packageVersion follows a symlinked node_modules", () => {
	const root = tree({
		"repo/.git": "gitdir: elsewhere",
		"repo/shared/vite/package.json": pkg("8.4.2"),
		"repo/client/index.html": "",
	});
	try {
		symlinkSync(
			join(root, "repo", "shared"),
			join(root, "repo", "client", "node_modules"),
		);
		assert.equal(packageVersion(join(root, "repo", "client"), "vite"), "8.4.2");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("compareBudgets ignores colorText but reports it on a style mismatch", () => {
	const same = both(
		route({ colorText: "oklch(0.28 0.099 290)" }),
		route({ colorText: "lab(14.9 19.7 -33.1)" }),
	);
	assert.equal(same.ok, true);
	const diff = both(
		route({ colorText: "oklch(0.28 0.099 290)" }),
		route({
			colorText: "lab(20 19.7 -33.1)",
			style: { ...route().style, color: "rgba(60,40,90,255)" },
		}),
	);
	assert.equal(diff.ok, false);
	assert.match(diff.reasons.join("\n"), /oklch\(0\.28 0\.099 290\).*lab\(20/);
});
