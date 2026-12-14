import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { OPTIMIZER_INCLUDE } from "../client/vitest.optimizer-include.mjs";

const clientSrc = fileURLToPath(new URL("../client/src/", import.meta.url));
// vi.mock / vi.doMock / vi.importMock / vi.doUnmock of a bare package id.
const MOCK_CALL =
	/vi\.(?:mock|doMock|importMock|doUnmock|unmock)\(\s*["'`]([^"'`.][^"'`]*)["'`]/g;

function sourceFiles(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) sourceFiles(path, out);
		else if (/\.(ts|tsx)$/.test(entry.name)) out.push(path);
	}
	return out;
}

const packageOf = (id) => {
	const parts = id.split("/");
	return id.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};

test("the optimizer include list is non-empty and has no duplicates", () => {
	assert.ok(OPTIMIZER_INCLUDE.length > 0);
	assert.equal(new Set(OPTIMIZER_INCLUDE).size, OPTIMIZER_INCLUDE.length);
});

test("both Testing Library packages are pre-bundled together", () => {
	// configure() and the act environment flag must live in one copy.
	const rtl = OPTIMIZER_INCLUDE.includes("@testing-library/react");
	const dom = OPTIMIZER_INCLUDE.includes("@testing-library/dom");
	assert.equal(rtl, dom);
});

test("packages whose chain resolves Node entries are not pre-bundled", () => {
	// react-markdown pulls micromark's development build (debug) and vfile,
	// which call util.deprecate and process.cwd on the browser stubs (#317).
	for (const id of OPTIMIZER_INCLUDE) {
		assert.notEqual(packageOf(id), "react-markdown", id);
	}
});

test("react subpaths are pre-bundled with react and react-dom", () => {
	for (const id of [
		"react",
		"react/jsx-runtime",
		"react/jsx-dev-runtime",
		"react-dom",
		"react-dom/client",
	]) {
		assert.ok(OPTIMIZER_INCLUDE.includes(id), `${id} is missing`);
	}
});

test("no pre-bundled package is mocked by any client test or setup file", () => {
	const optimized = new Set(OPTIMIZER_INCLUDE.map(packageOf));
	const offenders = [];
	for (const file of sourceFiles(clientSrc)) {
		for (const match of readFileSync(file, "utf8").matchAll(MOCK_CALL)) {
			if (optimized.has(packageOf(match[1])))
				offenders.push(`${file.slice(clientSrc.length)}: ${match[1]}`);
		}
	}
	assert.deepEqual(offenders, []);
});

test("the mock scan detects a mocked package", () => {
	const sample = 'vi.mock("date-fns/format", () => ({}));\nvi.doMock(`react`);';
	const ids = [...sample.matchAll(MOCK_CALL)].map((m) => packageOf(m[1]));
	assert.deepEqual(ids, ["date-fns", "react"]);
});
