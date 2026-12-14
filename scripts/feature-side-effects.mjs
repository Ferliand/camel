// Statement-level check of the feature side-effect contract described in
// client/feature-side-effects.mjs. Returns one violation per offending
// top-level statement; an empty array means the contract holds.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import ts from "typescript-6";
import { isSideEffectFreeFeatureModule } from "../client/feature-side-effects.mjs";

const SOURCE = /\.tsx?$/;
const TEST = /\.(test|spec)\.tsx?$|\.test-support\.tsx?$|\.d\.ts$/;

function sourceFiles(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) sourceFiles(path, out);
		else if (SOURCE.test(entry.name) && !TEST.test(entry.name)) out.push(path);
	}
	return out;
}

function isDeclaration(statement) {
	return (
		(ts.isImportDeclaration(statement) && statement.importClause) ||
		ts.isExportDeclaration(statement) ||
		ts.isExportAssignment(statement) ||
		ts.isFunctionDeclaration(statement) ||
		ts.isClassDeclaration(statement) ||
		ts.isInterfaceDeclaration(statement) ||
		ts.isTypeAliasDeclaration(statement) ||
		ts.isEnumDeclaration(statement) ||
		ts.isVariableStatement(statement)
	);
}

// Resolve a relative specifier the way the bundler would for TS sources.
function resolvesIntoFeatures(file, specifier) {
	if (!specifier.startsWith(".")) return false;
	const base = resolve(dirname(file), specifier);
	const candidates = [
		base,
		`${base}.ts`,
		`${base}.tsx`,
		join(base, "index.ts"),
		join(base, "index.tsx"),
	];
	return candidates.some(isSideEffectFreeFeatureModule);
}

export function findFeatureSideEffects(srcRoot) {
	const violations = [];
	for (const file of sourceFiles(srcRoot)) {
		const isFeature = isSideEffectFreeFeatureModule(file);
		const text = readFileSync(file, "utf8");
		const source = ts.createSourceFile(
			file,
			text,
			ts.ScriptTarget.Latest,
			true,
			file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
		);
		const name = relative(srcRoot, file).split(sep).join("/");
		for (const statement of source.statements) {
			if (ts.isImportDeclaration(statement) && !statement.importClause) {
				const specifier = statement.moduleSpecifier.text;
				const isCss = specifier.endsWith(".css");
				if (
					(isFeature && !isCss) ||
					(!isCss && resolvesIntoFeatures(file, specifier))
				)
					violations.push({ file: name, reason: `bare import "${specifier}"` });
				continue;
			}
			if (isFeature && !isDeclaration(statement))
				violations.push({
					file: name,
					reason: `top-level ${ts.SyntaxKind[statement.kind]}`,
				});
		}
	}
	return violations;
}
