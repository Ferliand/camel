// Pure helpers for scripts/route-budget.mjs (issue #309).
//
// Cutoff rule: a route's initial JS is every distinct JS pathname fulfilled
// from dist that the page requested before its landmark became visible.
// Requests made after that, until network idle, are kept as postLandmarkJs
// and never count toward the budget. Size is the sum of gzip level 9 over
// each file's bytes on disk, which is a local proxy, not transfer size.
//
// Landmark styles compare font size and weight exactly and color as the
// rendered 8-bit sRGB pixel, so oklch() and its lowered lab()/hex forms match
// while any visible change fails. The raw computed text is kept as colorText
// for diagnostics only. Blind spots: changes smaller than one 8-bit step and
// differences between colors outside sRGB, which both clamp to one pixel.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

// One landmark per route. Texts come from the client source and from
// scripts/smoke-fixtures.mjs (board card, tracker item), so edits there must
// keep these in sync; route-budget.test.mjs asserts the table's shape.
export const ROUTES = {
	"/": { auth: false, heading: "Move the work forward" },
	"/login": { auth: false, heading: "Welcome back" },
	"/signup": { auth: false, heading: "Create your account" },
	"/board": { auth: true, text: "Review release" },
	"/dashboard": { auth: true, heading: "Throughput per week" },
	"/tracker": { auth: true, text: "Tracker review" },
	"/agent": { auth: true, heading: "What should the agent look into?" },
	"/chat": { auth: true, placeholder: "Message Camel…" },
};

// Version of the package Node would resolve from startDir, read from its
// package.json (some exports maps hide it from require). The walk stops after
// the first directory holding .git or package-lock.json, so a worktree nested
// in another checkout, or a scratch snapshot with its own install, never
// reports packages from outside its own install.
export function packageVersion(startDir, name) {
	for (let dir = resolve(startDir); ; dir = dirname(dir)) {
		const file = join(dir, "node_modules", name, "package.json");
		if (statSync(file, { throwIfNoEntry: false }))
			return JSON.parse(readFileSync(file, "utf8")).version;
		const boundary =
			existsSync(join(dir, ".git")) ||
			existsSync(join(dir, "package-lock.json"));
		if (boundary || dirname(dir) === dir) return null;
	}
}

export function jsPathname(url) {
	const pathname = decodeURIComponent(new URL(url).pathname);
	return /\.m?js$/.test(pathname) ? pathname : null;
}

export function gzipSum(root, pathnames) {
	const base = resolve(root);
	const files = [];
	const missing = [];
	let bytes = 0;
	for (const pathname of [...new Set(pathnames)].sort()) {
		const file = resolve(base, `.${pathname}`);
		if (!file.startsWith(base + sep)) {
			missing.push(pathname);
			continue;
		}
		let body;
		try {
			body = readFileSync(file);
		} catch {
			missing.push(pathname);
			continue;
		}
		files.push(pathname);
		bytes += gzipSync(body, { level: 9 }).length;
	}
	return { files, bytes, missing };
}

function problems(side, path, r) {
	const out = [];
	if (!r.found) out.push(`${side} ${path}: landmark not found`);
	if (!r.stable)
		out.push(`${side} ${path}: pre-landmark JS differs across runs`);
	if (!(r.jsGzip > 0) || r.jsFiles.length === 0)
		out.push(`${side} ${path}: no initial JS recorded`);
	if (r.cssCount === 0) out.push(`${side} ${path}: no stylesheet loaded`);
	if (r.cssFailed > 0) out.push(`${side} ${path}: ${r.cssFailed} CSS failed`);
	if (r.missing.length) out.push(`${side} ${path}: missing ${r.missing}`);
	if (r.errors.length) out.push(`${side} ${path}: errors ${r.errors}`);
	return out;
}

export function compareBudgets(control, candidate) {
	const reasons = [];
	const rows = [];
	const paths = [
		...new Set([
			...Object.keys(control.routes),
			...Object.keys(candidate.routes),
		]),
	].sort();
	let controlTotal = 0;
	let candidateTotal = 0;
	for (const path of paths) {
		const a = control.routes[path];
		const b = candidate.routes[path];
		if (!a || !b) {
			reasons.push(`${path}: only measured in ${a ? "control" : "candidate"}`);
			continue;
		}
		reasons.push(...problems("control", path, a));
		reasons.push(...problems("candidate", path, b));
		if (b.jsGzip > a.jsGzip)
			reasons.push(`${path}: candidate ${b.jsGzip} > control ${a.jsGzip}`);
		if (JSON.stringify(a.style) !== JSON.stringify(b.style))
			reasons.push(
				`${path}: style ${JSON.stringify(a.style)} != ${JSON.stringify(b.style)} (color text ${a.colorText} vs ${b.colorText})`,
			);
		rows.push({
			path,
			control: a.jsGzip,
			candidate: b.jsGzip,
			delta: b.jsGzip - a.jsGzip,
		});
		controlTotal += a.jsGzip;
		candidateTotal += b.jsGzip;
	}
	rows.push({
		path: "total",
		control: controlTotal,
		candidate: candidateTotal,
		delta: candidateTotal - controlTotal,
	});
	return { ok: reasons.length === 0, rows, reasons };
}
