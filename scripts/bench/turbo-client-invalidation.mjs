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
// Exit code 1 on any failure.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createSnapshot, report } from "./turbo-snapshot.mjs";

const snap = createSnapshot("turbo-client-invalidation", "client");
const t = snap.main;
const file = (p) => join(t.dir, "client", p);
const distHas = (p) => existsSync(join(t.dist, p));
const distText = (p) => readFileSync(join(t.dist, p), "utf8");
const restore = (...paths) => t.git("checkout", "--", ...paths);
const edit = (p, fn) => writeFileSync(p, fn(readFileSync(p, "utf8")));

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
		name: "index.html probe",
		expect: "miss",
		mutate: () =>
			edit(file("index.html"), (s) =>
				s.replace("</head>", '<meta name="bench-probe" content="c1">\n</head>'),
			),
		check: () => distText("index.html").includes("bench-probe"),
		after: () => restore("client/index.html"),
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
