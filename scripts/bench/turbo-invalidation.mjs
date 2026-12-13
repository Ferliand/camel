#!/usr/bin/env node
// Verify Turbo cache invalidation for the server build (#308, AC1a).
//
// Usage (from the repo root, under the Node version in .nvmrc):
//   ALT_NODE_BIN=/path/to/other-node/bin node scripts/bench/turbo-invalidation.mjs
//
// Builds a disposable snapshot of the tracked server inputs in os.tmpdir(),
// with its own git repo, so its Turbo cache lives in the snapshot's .git and
// never touches this checkout's server/dist or the shared worktree cache.
// Each case mutates the snapshot, runs `make build-server-cached`, digests
// server/dist, then rebuilds from an empty dist with npm and digests again.
// A case passes when both digests match and Turbo reports the expected
// cache hit or miss. Exit code 1 on any failure.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	appendFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative } from "node:path";

const INPUTS = [
	".gitignore",
	"Makefile",
	"package.json",
	"package-lock.json",
	"turbo.json",
	"server/package.json",
	"server/tsconfig.json",
	"server/src",
];

const altNodeBin = process.env.ALT_NODE_BIN;
if (!altNodeBin || !existsSync(join(altNodeBin, "node"))) {
	console.error("Set ALT_NODE_BIN to a bin dir with a different node.");
	process.exit(2);
}

const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	encoding: "utf8",
}).trim();
const snap = mkdtempSync(join(tmpdir(), "turbo-invalidation-"));
const dist = join(snap, "server", "dist");
const src = (p) => join(snap, "server", "src", p);
const links = [
	join(snap, "node_modules"),
	join(snap, "server", "node_modules"),
];

function sh(cmd, args, env = {}) {
	const r = spawnSync(cmd, args, {
		cwd: snap,
		encoding: "utf8",
		env: { ...process.env, ...env },
	});
	return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

function git(...args) {
	const r = sh("git", [
		"-c",
		"user.name=bench",
		"-c",
		"user.email=bench@localhost",
		"-c",
		"commit.gpgsign=false",
		"-c",
		"core.hooksPath=/dev/null",
		...args,
	]);
	if (r.code !== 0) throw new Error(`git ${args[0]} failed:\n${r.out}`);
}

function setup() {
	const files = execFileSync("git", ["ls-files", "-z", "--", ...INPUTS], {
		cwd: repo,
		encoding: "utf8",
	})
		.split("\0")
		.filter(Boolean);
	for (const f of files) {
		mkdirSync(dirname(join(snap, f)), { recursive: true });
		cpSync(join(repo, f), join(snap, f));
	}
	git("init", "-q");
	git("add", ".");
	git("commit", "-q", "-m", "snapshot");
	// Linked after the commit so the links stay untracked and unhashed.
	symlinkSync(join(repo, "node_modules"), links[0]);
	symlinkSync(join(repo, "server", "node_modules"), links[1]);
}

function digest() {
	if (!existsSync(dist)) return "missing";
	const files = readdirSync(dist, { recursive: true, withFileTypes: true })
		.filter((e) => e.isFile())
		.map((e) => relative(dist, join(e.parentPath, e.name)))
		.sort();
	const h = createHash("sha256");
	for (const f of files) {
		h.update(f)
			.update("\0")
			.update(readFileSync(join(dist, f)))
			.update("\0");
	}
	return `${h.digest("hex").slice(0, 16)}/${files.length}`;
}

const distHas = (p) => existsSync(join(dist, p));
const restore = (...paths) => git("checkout", "--", ...paths);
const altPath = { PATH: `${altNodeBin}${delimiter}${process.env.PATH}` };

const CASES = [
	{ name: "prime", expect: "miss" },
	{ name: "repeat", expect: "hit" },
	{
		name: "stale file seeded in dist",
		expect: "hit",
		mutate: () => {
			mkdirSync(dist, { recursive: true });
			writeFileSync(join(dist, "stale.js"), "export const stale = 1;\n");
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
		mutate: () => {
			const p = join(snap, "server", "tsconfig.json");
			writeFileSync(p, readFileSync(p, "utf8").replace('"ES2022"', '"ES2023"'));
		},
		after: () => restore("server/tsconfig.json"),
	},
	{
		// Invalidation only: npm never reads the lockfile and node_modules is
		// unchanged, so digest equality is trivial here.
		name: "package-lock cors version",
		expect: "miss",
		mutate: () => {
			const p = join(snap, "package-lock.json");
			const next = readFileSync(p, "utf8").replace(
				/("node_modules\/cors": \{\s*"version": ")([^"]+)/,
				"$1$2-bench",
			);
			if (!next.includes("-bench")) throw new Error("cors entry not found");
			writeFileSync(p, next);
		},
		after: () => restore("package-lock.json"),
	},
	{
		name: "generated input db/types.ts",
		expect: "miss",
		mutate: () =>
			appendFileSync(src("db/types.ts"), "\nexport const benchProbe = 1;\n"),
		check: () =>
			readFileSync(join(dist, "db/types.js"), "utf8").includes("benchProbe"),
		after: () => restore("server/src/db/types.ts"),
	},
	{
		name: "add two probes",
		expect: "miss",
		mutate: () => {
			writeFileSync(src("c2-probe-a.ts"), "export const a = 1;\n");
			writeFileSync(src("c2-probe-b.ts"), "export const b = 2;\n");
		},
		check: () => distHas("c2-probe-a.js") && distHas("c2-probe-b.js"),
	},
	{
		name: "rename probe a",
		expect: "miss",
		mutate: () => renameSync(src("c2-probe-a.ts"), src("c2-probe-a2.ts")),
		check: () => !distHas("c2-probe-a.js") && distHas("c2-probe-a2.js"),
	},
	{
		name: "delete probe b",
		expect: "miss",
		mutate: () => unlinkSync(src("c2-probe-b.ts")),
		check: () => !distHas("c2-probe-b.js") && distHas("c2-probe-a2.js"),
	},
	{
		name: "revert to baseline",
		expect: "hit",
		mutate: () => unlinkSync(src("c2-probe-a2.ts")),
		check: (rows) => rows[0].hash === rows.at(-1).hash,
	},
];

function runCase(c, rows) {
	c.mutate?.();
	const t = sh("make", ["build-server-cached"], c.env);
	const m = t.out.match(/cache (hit|miss)[^\n]*?([0-9a-f]{16})/);
	const row = {
		case: c.name,
		expect: c.expect,
		observed: t.code === 0 ? (m?.[1] ?? "?") : `exit ${t.code}`,
		hash: m?.[2] ?? "-",
		turbo: digest(),
	};
	rows.push(row);
	const checked = t.code === 0 && (c.check ? c.check(rows) : true);
	rmSync(dist, { recursive: true, force: true });
	const n = sh("npm", ["run", "build", "--workspace=server"], c.env);
	row.npm = n.code === 0 ? digest() : `exit ${n.code}`;
	row.result =
		checked && row.observed === c.expect && row.turbo === row.npm
			? "PASS"
			: "FAIL";
	if (row.result === "FAIL") row.log = `${t.out}\n${n.out}`.slice(-2000);
	c.after?.();
}

const rows = [];
try {
	setup();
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
	for (const l of links) rmSync(l, { force: true });
	rmSync(snap, { recursive: true, force: true });
}

console.table(
	rows.map(({ log: _log, ...r }) => r),
	["case", "expect", "observed", "hash", "turbo", "npm", "result"],
);
for (const r of rows.filter((r) => r.log))
	console.error(`--- ${r.case}\n${r.log}`);
const failed = rows.filter((r) => r.result !== "PASS").length;
console.log(`${rows.length - failed}/${CASES.length} cases passed`);
process.exit(failed ? 1 : 0);
