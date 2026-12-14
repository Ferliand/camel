// Per-route initial JavaScript budget for a built client (issue #309).
//
//   node scripts/route-budget.mjs measure <dist> <out.json> [--client <dir>] [--runs 3]
//   node scripts/route-budget.mjs compare <control.json> <candidate.json>
//
// measure serves <dist> from memory with the API mocked and loads each route in
// a fresh browser context. --client names the client directory whose installed
// vite, plugin and bundler versions are recorded (default: client). compare
// exits 1 when any route of the candidate needs more initial gzip JS than the
// control, or when either side shows a gap. See route-budget-lib.mjs for the
// cutoff rule.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import {
	compareBudgets,
	gzipSum,
	jsPathname,
	packageVersion,
	ROUTES,
} from "./route-budget-lib.mjs";
import { fixtureFor, makeCard } from "./smoke-fixtures.mjs";

const baseURL = "http://camel.test";
const [command, ...args] = process.argv.slice(2);
const option = (name, fallback) => {
	const at = args.indexOf(name);
	return at === -1 ? fallback : args.splice(at, 2)[1];
};

function versions(clientDir) {
	const out = {};
	for (const name of ["vite", "@vitejs/plugin-react", "rollup", "rolldown"])
		out[name] = packageVersion(clientDir, name);
	return out;
}

function locate(page, spec) {
	if (spec.heading)
		return page.getByRole("heading", { name: spec.heading }).first();
	if (spec.placeholder) return page.getByPlaceholder(spec.placeholder).first();
	return page.getByText(spec.text, { exact: true }).first();
}

async function measureOnce(browser, root, path, spec) {
	const context = await browser.newContext({
		baseURL,
		viewport: { width: 1440, height: 900 },
		locale: "en-US",
		timezoneId: "UTC",
		serviceWorkers: "block",
	});
	const page = await context.newPage();
	const pre = [];
	const post = [];
	const missing = [];
	const errors = [];
	const consoleErrors = [];
	let cssCount = 0;
	let cssFailed = 0;
	let landmarkSeen = false;
	const card = makeCard();
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (msg) => {
		if (msg.type() === "error") consoleErrors.push(msg.text());
	});
	await page.addInitScript(() => {
		// Realtime streams are out of scope; keep them from erroring.
		window.EventSource = class extends EventTarget {
			close() {
				// Nothing to release: the stub never opens a connection.
			}
		};
	});
	await context.route("**/*", (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin !== baseURL) return route.fulfill({ status: 204 });
		if (url.pathname.startsWith("/api/")) {
			if (!spec.auth)
				return route.fulfill({ status: 401, json: { error: "Unauthorized" } });
			if (request.method() !== "GET") return route.fulfill({ json: {} });
			const apiPath = url.pathname.slice(4).replace(/^\/workspaces\/7\//, "/");
			return route.fulfill({ json: fixtureFor(apiPath, url, card) });
		}
		const pathname = request.isNavigationRequest()
			? "/index.html"
			: decodeURIComponent(url.pathname);
		const file = resolve(root, `.${pathname}`);
		const isCss = pathname.endsWith(".css");
		if (
			!file.startsWith(root + sep) ||
			!statSync(file, { throwIfNoEntry: false })?.isFile()
		) {
			missing.push(pathname);
			if (isCss) cssFailed++;
			return route.fulfill({ status: 404, body: "" });
		}
		if (isCss) cssCount++;
		const js = jsPathname(url.href);
		if (js) (landmarkSeen ? post : pre).push(js);
		return route.fulfill({ path: file });
	});
	let found = true;
	let style = null;
	let colorText = null;
	try {
		await page.goto(path);
		const landmark = locate(page, spec);
		await landmark.waitFor({ state: "visible", timeout: 15000 });
		landmarkSeen = true;
		const probe = await landmark.evaluate((el) => {
			const s = getComputedStyle(el);
			// Resolve the color to the pixel the browser paints. A sentinel
			// shows when fillStyle silently rejected the value.
			const canvas = document.createElement("canvas");
			canvas.width = 1;
			canvas.height = 1;
			const ctx = canvas.getContext("2d", {
				colorSpace: "srgb",
				willReadFrequently: true,
			});
			ctx.clearRect(0, 0, 1, 1);
			ctx.fillStyle = "#010203";
			ctx.fillStyle = s.color;
			const accepted =
				ctx.fillStyle !== "#010203" || /^rgb\(1, 2, 3\)$/.test(s.color);
			ctx.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1, {
				colorSpace: "srgb",
			}).data;
			return {
				accepted,
				colorText: s.color,
				style: {
					fontSize: s.fontSize,
					fontWeight: s.fontWeight,
					color: `rgba(${r},${g},${b},${a})`,
				},
			};
		});
		style = probe.style;
		colorText = probe.colorText;
		if (!probe.accepted)
			errors.push(`landmark color not parseable: ${probe.colorText}`);
		else if (!style.color.endsWith(",255)"))
			errors.push(`landmark color not opaque: ${probe.colorText}`);
		await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {
			// Long polling can keep the network busy; post-landmark JS is
			// informational, so stop collecting instead of failing.
		});
	} catch {
		found = false;
	}
	await context.close();
	return {
		found,
		style,
		colorText,
		pre,
		post,
		missing,
		errors,
		consoleErrors,
		cssCount,
		cssFailed,
	};
}

async function measure(dist, out, clientDir, runs) {
	const root = resolve(dist);
	const browser = await chromium.launch();
	const browserVersion = browser.version();
	const routes = {};
	try {
		for (const [path, spec] of Object.entries(ROUTES)) {
			const samples = [];
			for (let i = 0; i < runs; i++)
				samples.push(await measureOnce(browser, root, path, spec));
			const keys = samples.map((s) => [...new Set(s.pre)].sort().join(","));
			const first = samples[0];
			const sum = gzipSum(root, first.pre);
			routes[path] = {
				found: samples.every((s) => s.found),
				stable: keys.every((k) => k === keys[0]),
				jsFiles: sum.files,
				jsGzip: sum.bytes,
				postLandmarkJs: [...new Set(first.post)].sort(),
				cssCount: first.cssCount,
				cssFailed: first.cssFailed,
				style: first.style,
				colorText: first.colorText,
				missing: [
					...new Set([...sum.missing, ...samples.flatMap((s) => s.missing)]),
				],
				errors: [...new Set(samples.flatMap((s) => s.errors))],
				consoleErrors: [...new Set(samples.flatMap((s) => s.consoleErrors))],
			};
			const r = routes[path];
			console.log(
				`${path.padEnd(11)} ${String(r.jsGzip).padStart(9)} B gzip  ${r.jsFiles.length} js  found=${r.found} stable=${r.stable}`,
			);
		}
	} finally {
		await browser.close();
	}
	const report = {
		versions: { ...versions(clientDir), chromium: browserVersion },
		dist: root,
		routes,
	};
	writeFileSync(out, `${JSON.stringify(report, null, "\t")}\n`);
}

function compare(controlPath, candidatePath) {
	const read = (p) => JSON.parse(readFileSync(p, "utf8"));
	const control = read(controlPath);
	const candidate = read(candidatePath);
	console.log("control  ", JSON.stringify(control.versions));
	console.log("candidate", JSON.stringify(candidate.versions));
	const result = compareBudgets(control, candidate);
	console.log("route        control  candidate      delta");
	for (const row of result.rows)
		console.log(
			`${row.path.padEnd(11)} ${String(row.control).padStart(8)} ${String(row.candidate).padStart(10)} ${String(row.delta).padStart(10)}`,
		);
	for (const reason of result.reasons) console.error(`FAIL ${reason}`);
	console.log(result.ok ? "BUDGET OK" : "BUDGET EXCEEDED");
	process.exitCode = result.ok ? 0 : 1;
}

if (command === "measure" && args.length >= 2) {
	const clientDir = option("--client", "client");
	const runs = Number(option("--runs", "3"));
	await measure(args[0], args[1], clientDir, runs);
} else if (command === "compare" && args.length === 2) {
	compare(args[0], args[1]);
} else {
	console.error(
		"usage: route-budget.mjs measure <dist> <out.json> [--client <dir>] [--runs 3]\n" +
			"       route-budget.mjs compare <control.json> <candidate.json>",
	);
	process.exitCode = 2;
}
