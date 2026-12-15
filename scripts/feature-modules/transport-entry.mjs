import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { resolveRelativeSpecifier, stripExtension } from "./import-paths.mjs";

/**
 * Transport entries (#317): `client/src/features/<f>/api.ts` is a second,
 * narrow public entry that the api hub imports instead of the UI barrel, so
 * loading the hub no longer evaluates every feature's components. The entry
 * may only re-export same-feature `.ts` leaves that have no runtime imports.
 */
export const TRANSPORT_ENTRY_RULE_ID = "FM-RULE-4";

/** Files outside a feature that may import its transport entry. */
export const TRANSPORT_ENTRY_IMPORTERS = ["client/src/api.ts"];

const FEATURES_DIR = "client/src/features";

/**
 * Drop comments so commented-out imports do not count.
 * @param {string} source
 */
function stripComments(source) {
	return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * Specifiers of every runtime import in `source`. Only `import type` and
 * `export type` statements are non-runtime; inline `type` modifiers, side
 * effect imports, `export *`, dynamic `import()` and `require()` all count.
 * @param {string} source
 * @returns {string[]}
 */
export function runtimeImports(source) {
	const code = stripComments(source);
	/** @type {string[]} */
	const out = [];
	const statement =
		/^[ \t]*(import|export)\b(?![ \t]+type\b)([^;"'`]*?)\bfrom[ \t]*["']([^"']+)["']/gm;
	for (const match of code.matchAll(statement)) out.push(match[3]);
	const sideEffect = /^[ \t]*import[ \t]*["']([^"']+)["']/gm;
	for (const match of code.matchAll(sideEffect)) out.push(match[1]);
	out.push(...dynamicImports(code));
	return out;
}

/**
 * Specifiers of dynamic `import()` and `require()` calls.
 * @param {string} source
 * @returns {string[]}
 */
export function dynamicImports(source) {
	const code = stripComments(source);
	const dynamic = /\b(?:import|require)[ \t]*\([ \t]*["'`]([^"'`]+)["'`]/g;
	return [...code.matchAll(dynamic)].map((match) => match[1]);
}

/**
 * True when `resolved` (POSIX, from a relative specifier) is the transport
 * entry of a client feature: exactly `client/src/features/<f>/api`.
 * @param {string} resolved
 */
export function isTransportEntryPath(resolved) {
	return /^client\/src\/features\/[^/]+\/api$/.test(stripExtension(resolved));
}

/**
 * @param {string} rootDir
 * @param {string} feature
 * @param {string} specifier
 * @returns {string | null} reason the target is not allowed, or null
 */
function targetProblem(rootDir, feature, specifier) {
	const featureDir = `${FEATURES_DIR}/${feature}`;
	if (!specifier.startsWith(".")) return "must be a same-feature relative path";
	const resolved = stripExtension(
		resolveRelativeSpecifier(featureDir, specifier),
	);
	if (!resolved.startsWith(`${featureDir}/`)) {
		return "must stay inside the feature";
	}
	if (/\/index$/.test(resolved)) return "must not be the feature index";
	if (existsSync(join(rootDir, `${resolved}.tsx`))) {
		return "must be a .ts leaf, not .tsx";
	}
	const leaf = join(rootDir, `${resolved}.ts`);
	if (!existsSync(leaf)) return "must resolve to an existing .ts leaf";
	const nested = runtimeImports(readFileSync(leaf, "utf8"));
	if (nested.length > 0) {
		return `leaf has runtime imports (${nested.join(", ")})`;
	}
	return null;
}

/**
 * @param {{ rootDir: string }} input
 * @returns {string[]}
 */
export function checkTransportEntries({ rootDir }) {
	/** @type {string[]} */
	const violations = [];
	const featuresAbs = join(rootDir, FEATURES_DIR);
	if (!existsSync(featuresAbs)) return violations;

	for (const entry of readdirSync(featuresAbs, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const entryPath = `${FEATURES_DIR}/${entry.name}/api.ts`;
		const entryAbs = join(rootDir, entryPath);
		if (!existsSync(entryAbs)) continue;
		const source = readFileSync(entryAbs, "utf8");
		const dynamic = new Set(dynamicImports(source));
		for (const specifier of runtimeImports(source)) {
			const problem = dynamic.has(specifier)
				? "must be static (no dynamic import)"
				: targetProblem(rootDir, entry.name, specifier);
			if (problem) {
				violations.push(
					`${entryPath}: ${TRANSPORT_ENTRY_RULE_ID}: transport entry import ${specifier} ${problem}`,
				);
			}
		}
	}
	return violations;
}
