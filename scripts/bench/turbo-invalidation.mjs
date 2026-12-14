#!/usr/bin/env node
// Verify Turbo cache invalidation for the server build (#308, AC1a).
//
// Usage (from the repo root, under the Node version in .nvmrc):
//   ALT_NODE_BIN=/path/to/other-node/bin node scripts/bench/turbo-invalidation.mjs
//
// Each case mutates a disposable snapshot (see turbo-snapshot.mjs), runs
// `make build-server-cached`, digests server/dist, then rebuilds from an
// empty dist with npm and digests again. A case passes when both digests
// match and Turbo reports the expected cache hit or miss. Exit code 1 on any
// failure.
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";
import { createSnapshot, report } from "./turbo-snapshot.mjs";

const altNodeBin = process.env.ALT_NODE_BIN;
if (!altNodeBin || !existsSync(join(altNodeBin, "node"))) {
	console.error("Set ALT_NODE_BIN to a bin dir with a different node.");
	process.exit(2);
}

const snap = createSnapshot("turbo-invalidation");
const t = snap.main;
const distHas = (p) => existsSync(join(t.dist, p));
const restore = (...paths) => t.git("checkout", "--", ...paths);
const edit = (p, fn) => writeFileSync(p, fn(readFileSync(p, "utf8")));
const altPath = { PATH: `${altNodeBin}${delimiter}${process.env.PATH}` };

const CASES = [
	{ name: "prime", expect: "miss" },
	{ name: "repeat", expect: "hit" },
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
		name: "undeclared secret env",
		expect: "hit",
		env: { ANTHROPIC_API_KEY: "secret-x", DATABASE_URL: "postgres://x" },
	},
	{ name: "node version (ALT_NODE_BIN)", expect: "miss", env: altPath },
	{
		name: "tsconfig target ES2022->ES2023",
		expect: "miss",
		mutate: () =>
			edit(join(t.dir, "server", "tsconfig.json"), (s) =>
				s.replace('"ES2022"', '"ES2023"'),
			),
		after: () => restore("server/tsconfig.json"),
	},
	{
		// Invalidation only: npm never reads the lockfile and node_modules is
		// unchanged, so digest equality is trivial here.
		name: "package-lock cors version",
		expect: "miss",
		mutate: () =>
			edit(join(t.dir, "package-lock.json"), (s) => {
				const next = s.replace(
					/("node_modules\/cors": \{\s*"version": ")([^"]+)/,
					"$1$2-bench",
				);
				if (next === s) throw new Error("cors entry not found");
				return next;
			}),
		after: () => restore("package-lock.json"),
	},
	{
		name: "generated input db/types.ts",
		expect: "miss",
		mutate: () =>
			appendFileSync(t.src("db/types.ts"), "\nexport const benchProbe = 1;\n"),
		check: () =>
			readFileSync(join(t.dist, "db/types.js"), "utf8").includes("benchProbe"),
		after: () => restore("server/src/db/types.ts"),
	},
	{
		name: "add two probes",
		expect: "miss",
		mutate: () => {
			writeFileSync(t.src("c2-probe-a.ts"), "export const a = 1;\n");
			writeFileSync(t.src("c2-probe-b.ts"), "export const b = 2;\n");
		},
		check: () => distHas("c2-probe-a.js") && distHas("c2-probe-b.js"),
	},
	{
		name: "rename probe a",
		expect: "miss",
		mutate: () => renameSync(t.src("c2-probe-a.ts"), t.src("c2-probe-a2.ts")),
		check: () => !distHas("c2-probe-a.js") && distHas("c2-probe-a2.js"),
	},
	{
		name: "delete probe b",
		expect: "miss",
		mutate: () => unlinkSync(t.src("c2-probe-b.ts")),
		check: () => !distHas("c2-probe-b.js") && distHas("c2-probe-a2.js"),
	},
	{
		name: "revert to baseline",
		expect: "hit",
		mutate: () => unlinkSync(t.src("c2-probe-a2.ts")),
		check: (rows) => rows[0].hash === rows.at(-1).hash,
	},
];

function runCase(c, rows) {
	c.mutate?.();
	const b = t.makeBuild(c.env);
	const row = {
		case: c.name,
		expect: c.expect,
		observed: b.code === 0 ? b.observed : `exit ${b.code}`,
		hash: b.hash,
		turbo: t.digest(),
	};
	rows.push(row);
	const checked = b.code === 0 && (c.check ? c.check(rows) : true);
	const n = t.npmBuild(c.env);
	row.npm = n.digest;
	row.result =
		checked && row.observed === c.expect && row.turbo === row.npm
			? "PASS"
			: "FAIL";
	if (row.result === "FAIL") row.log = `${b.out}\n${n.out}`.slice(-2000);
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
