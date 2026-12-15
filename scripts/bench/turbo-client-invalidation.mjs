#!/usr/bin/env node
// Verify Turbo cache invalidation for the client build (#315, AC1).
//
// Usage (from the repo root, under the Node version in .nvmrc):
//   node scripts/bench/turbo-client-invalidation.mjs
//
// Each case mutates a disposable snapshot (see turbo-snapshot.mjs), runs
// `make build-client-cached`, digests client/dist, then rebuilds from an
// empty dist with npm and digests again. A case passes when both digests
// match, its own check holds and Turbo reports the expected cache hit or miss.
// `expect: "fail"` cases pass when both builds fail with `failMarker` in their
// output. Cases run in order on one snapshot and cache; each group returns the
// tree to baseline, which its last case proves with a hit on the prime hash.
// Exit code 1 on any failure.
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createSnapshot, report } from "./turbo-snapshot.mjs";

const snap = createSnapshot("turbo-client-invalidation", "client");
const t = snap.main;
const file = (p) => join(t.dir, "client", p);
const distHas = (p) => existsSync(join(t.dist, p));
const distText = (p) => readFileSync(join(t.dist, p), "utf8");
const distFiles = () =>
	existsSync(t.dist)
		? readdirSync(t.dist, { recursive: true, withFileTypes: true })
				.filter((e) => e.isFile())
				.map((e) => join(e.parentPath, e.name))
		: [];
const distContains = (token) =>
	distFiles().some((f) => readFileSync(f, "utf8").includes(token));
const restore = (...paths) => t.git("checkout", "--", ...paths);
const edit = (p, fn) => writeFileSync(p, fn(readFileSync(p, "utf8")));
const primeHit = (rows) => rows.at(-1).hash === rows[0].hash;
const MAIN = "client/src/main.tsx";
const appendMain = (line) => edit(file("src/main.tsx"), (s) => `${s}${line}\n`);
const ENV_LINE = "console.log(import.meta.env.VITE_BENCH_PROBE);";
const PROBE_A = 'import("./c2-probe-a");';
const PROBE_B = 'import("./c2-probe-b");';
const NO_PROBE_ENV = { VITE_BENCH_PROBE: undefined };

const CASES = [
	{ name: "prime", expect: "miss" },
	{ name: "repeat", expect: "hit", check: primeHit },
	{
		name: "stale file seeded in dist",
		expect: "hit",
		mutate: () => {
			mkdirSync(t.dist, { recursive: true });
			writeFileSync(join(t.dist, "stale.js"), "export const stale = 1;\n");
		},
		check: () => !distHas("stale.js"),
	},
	{
		name: "index.html probe",
		expect: "miss",
		mutate: () =>
			edit(file("index.html"), (s) =>
				s.replace("</head>", '<meta name="bench-probe" content="c1">\n</head>'),
			),
		check: () => distText("index.html").includes("bench-probe"),
		after: () => restore("client/index.html"),
	},
	{
		// A stale hit would succeed; both real builds fail type checking.
		name: "tsconfig.app.json lib without DOM",
		expect: "fail",
		failMarker: "error TS",
		mutate: () =>
			edit(file("tsconfig.app.json"), (s) =>
				s.replace(
					'"lib": ["ES2022", "DOM", "DOM.Iterable"]',
					'"lib": ["ES2022"]',
				),
			),
		after: () => restore("client/tsconfig.app.json"),
	},
	{
		// A tsconfig change that still builds: Vite's transformer reads it.
		name: "tsconfig.app.json useDefineForClassFields",
		expect: "miss",
		mutate: () =>
			edit(file("tsconfig.app.json"), (s) =>
				s.replace(
					'"useDefineForClassFields": true',
					'"useDefineForClassFields": false',
				),
			),
		after: () => restore("client/tsconfig.app.json"),
	},
	{
		name: "vite.config.ts assetsDir",
		expect: "miss",
		mutate: () =>
			edit(file("vite.config.ts"), (s) =>
				s.replace("build: {", 'build: {\n    assetsDir: "c2assets",'),
			),
		check: () => distHas("c2assets") && !distHas("assets"),
		after: () => restore("client/vite.config.ts"),
	},
	{
		name: "public robots.txt edit",
		expect: "miss",
		mutate: () =>
			edit(file("public/robots.txt"), (s) => `${s}# c2-robots-probe\n`),
		check: () => distText("robots.txt").includes("c2-robots-probe"),
		after: () => restore("client/public/robots.txt"),
	},
	{
		name: "public asset add (untracked)",
		expect: "miss",
		mutate: () => writeFileSync(file("public/c2-probe.txt"), "c2-public\n"),
		check: () => distHas("c2-probe.txt"),
	},
	{
		name: "public asset delete (untracked)",
		expect: "hit",
		mutate: () => unlinkSync(file("public/c2-probe.txt")),
		check: (rows) => primeHit(rows) && !distHas("c2-probe.txt"),
	},
	{
		name: "public asset delete (tracked sitemap.xml)",
		expect: "miss",
		mutate: () => unlinkSync(file("public/sitemap.xml")),
		check: () => !distHas("sitemap.xml"),
	},
	{
		name: "public asset restore (sitemap.xml)",
		expect: "hit",
		mutate: () => restore("client/public/sitemap.xml"),
		check: (rows) => primeHit(rows) && distHas("sitemap.xml"),
	},
	{
		// Invalidation only: node_modules is unchanged, so digests match trivially.
		name: "package-lock date-fns version",
		expect: "miss",
		mutate: () =>
			edit(join(t.dir, "package-lock.json"), (s) => {
				const next = s.replace(
					/("node_modules\/date-fns": \{\s*"version": ")([^"]+)/,
					"$1$2-bench.1",
				);
				if (next === s) throw new Error("date-fns entry not found");
				return next;
			}),
		after: () => restore("package-lock.json"),
	},
	{
		// Confounded by the main.tsx edit; the next case isolates env hashing.
		name: "declared env VITE_BENCH_PROBE (process, A)",
		expect: "miss",
		env: { VITE_BENCH_PROBE: "c2envproc7f3a1" },
		mutate: () => appendMain(ENV_LINE),
		check: () => distContains("c2envproc7f3a1"),
	},
	{
		name: "declared env VITE_BENCH_PROBE (process, B)",
		expect: "miss",
		env: { VITE_BENCH_PROBE: "c2envproc9b2c4" },
		check: () =>
			distContains("c2envproc9b2c4") && !distContains("c2envproc7f3a1"),
	},
	{
		// Gitignored .env.local: hashed only through the explicit .env.* input.
		name: "declared env from client/.env.local (C)",
		expect: "miss",
		env: NO_PROBE_ENV,
		mutate: () =>
			writeFileSync(file(".env.local"), "VITE_BENCH_PROBE=c2envfile4d8e2\n"),
		check: () => distContains("c2envfile4d8e2"),
	},
	{
		name: "declared env from client/.env.local (D)",
		expect: "miss",
		env: NO_PROBE_ENV,
		mutate: () =>
			writeFileSync(file(".env.local"), "VITE_BENCH_PROBE=c2envfile6a1f0\n"),
		check: () =>
			distContains("c2envfile6a1f0") && !distContains("c2envfile4d8e2"),
	},
	{
		name: "env probe removed",
		expect: "hit",
		env: NO_PROBE_ENV,
		mutate: () => {
			unlinkSync(file(".env.local"));
			restore(MAIN);
		},
		check: primeHit,
	},
	{
		name: "undeclared secret env",
		expect: "hit",
		env: { ANTHROPIC_API_KEY: "c2secret5e7d9" },
		check: (rows) => primeHit(rows) && !distContains("c2secret5e7d9"),
	},
	{
		name: "source add (dynamic import)",
		expect: "miss",
		mutate: () => {
			writeFileSync(
				file("src/c2-probe-a.ts"),
				'console.log("c2srcmark1a");\nexport {};\n',
			);
			appendMain(PROBE_A);
		},
		check: () => distContains("c2srcmark1a"),
	},
	{
		name: "source edit (probe only)",
		expect: "miss",
		mutate: () =>
			writeFileSync(
				file("src/c2-probe-a.ts"),
				'console.log("c2srcmark2b");\nexport {};\n',
			),
		check: () => distContains("c2srcmark2b") && !distContains("c2srcmark1a"),
	},
	{
		name: "source rename",
		expect: "miss",
		mutate: () => {
			renameSync(file("src/c2-probe-a.ts"), file("src/c2-probe-b.ts"));
			edit(file("src/main.tsx"), (s) => s.replace(PROBE_A, PROBE_B));
		},
		check: () =>
			distContains("c2srcmark2b") &&
			!distFiles().some((f) => f.includes("c2-probe-a")),
	},
	{
		name: "source delete",
		expect: "hit",
		mutate: () => {
			unlinkSync(file("src/c2-probe-b.ts"));
			restore(MAIN);
		},
		check: (rows) =>
			primeHit(rows) &&
			!distContains("c2srcmark2b") &&
			!distFiles().some((f) => f.includes("c2-probe")),
	},
	{
		// tsbuildinfo is neither a Turbo input nor output; npm must still pass.
		name: "garbage tsconfig.app.tsbuildinfo",
		expect: "hit",
		mutate: () => writeFileSync(file("tsconfig.app.tsbuildinfo"), "garbage"),
		check: primeHit,
		after: () => unlinkSync(file("tsconfig.app.tsbuildinfo")),
	},
	{
		// tsconfig.test.tsbuildinfo from the last good build is still present.
		name: "type error in src/types.test.ts",
		expect: "fail",
		failMarker: "types.test.ts",
		mutate: () =>
			edit(
				file("src/types.test.ts"),
				(s) => `${s}\nexport const c2bad: number = "x";\n`,
			),
		after: () => restore("client/src/types.test.ts"),
	},
	{ name: "final revert", expect: "hit", check: primeHit },
];

function runCase(c, rows) {
	c.mutate?.();
	const b = t.makeBuild(c.env);
	const failed = b.code !== 0;
	let observed = b.observed;
	if (failed) observed = c.expect === "fail" ? "fail" : `exit ${b.code}`;
	const row = {
		case: c.name,
		expect: c.expect,
		observed,
		hash: b.hash,
		turbo: failed ? `exit ${b.code}` : t.digest(),
	};
	rows.push(row);
	// Checks read the Turbo dist, so they run before npm rebuilds it.
	const checked = !failed && (c.check ? c.check(rows) : true);
	const n = t.npmBuild(c.env);
	row.npm = n.digest;
	const ok =
		c.expect === "fail"
			? failed &&
				row.npm.startsWith("exit ") &&
				b.out.includes(c.failMarker) &&
				n.out.includes(c.failMarker)
			: checked && row.observed === c.expect && row.turbo === row.npm;
	row.result = ok ? "PASS" : "FAIL";
	if (!ok) row.log = `${b.out}\n${n.out}`.slice(-2000);
	c.after?.();
}

const rows = [];
try {
	for (const c of CASES) {
		try {
			runCase(c, rows);
		} catch (err) {
			rows.push({
				case: c.name,
				expect: c.expect,
				result: "FAIL",
				log: String(err),
			});
		}
	}
} finally {
	snap.cleanup();
}
report(
	rows,
	["case", "expect", "observed", "hash", "turbo", "npm", "result"],
	CASES.length,
);
