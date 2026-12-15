// Disposable git snapshots of the server and client build inputs for the
// Turbo cache pilot verifiers (#308 server, #315 client). Each snapshot lives
// in os.tmpdir(), has its own git repo (so its Turbo cache sits in the
// snapshot's .git), and borrows this checkout's node_modules through symlinks.
// Nothing here touches this checkout's server/dist, client/dist or the shared
// worktree cache. Vite may briefly write a bundled config under
// node_modules/.vite-temp/ through the client/node_modules link; it removes it.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	appendFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { performance } from "node:perf_hooks";

const INPUTS = [
	".gitignore",
	"Makefile",
	"package.json",
	"package-lock.json",
	"turbo.json",
	"server/package.json",
	"server/tsconfig.json",
	"server/src",
	"client",
];
const LINKS = ["node_modules", "server/node_modules", "client/node_modules"];
const GIT_CONFIG = [
	"-c",
	"user.name=bench",
	"-c",
	"user.email=bench@localhost",
	"-c",
	"commit.gpgsign=false",
	"-c",
	"core.hooksPath=/dev/null",
];

export const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	encoding: "utf8",
}).trim();

const output = (r) => `${r.stdout ?? ""}${r.stderr ?? ""}`;

/** Parse Turbo's `cache hit|miss … <hash>` line for a package build. */
export function parseTurbo(out) {
	const m = out.match(/cache (hit|miss)[^\n]*?([0-9a-f]{16})/);
	return { observed: m?.[1] ?? "?", hash: m?.[2] ?? "-" };
}

function makeTree(dir, ws) {
	const dist = join(dir, ws, "dist");
	const target = `build-${ws}-cached`;
	const run = (cmd, args, env = {}) => {
		const r = spawnSync(cmd, args, {
			cwd: dir,
			encoding: "utf8",
			env: { ...process.env, ...env },
		});
		return { code: r.status, out: output(r) };
	};
	const runAsync = (cmd, args, env = {}) =>
		new Promise((resolve) => {
			const start = performance.now();
			const child = spawn(cmd, args, {
				cwd: dir,
				env: { ...process.env, ...env },
			});
			let out = "";
			child.stdout.on("data", (d) => {
				out += d;
			});
			child.stderr.on("data", (d) => {
				out += d;
			});
			child.on("close", (code) =>
				resolve({ code, out, start, end: performance.now() }),
			);
		});
	const git = (...args) => {
		const r = run("git", [...GIT_CONFIG, ...args]);
		if (r.code !== 0) throw new Error(`git ${args[0]} failed:\n${r.out}`);
		return r.out;
	};
	const digest = () => {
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
	};
	return {
		dir,
		dist,
		src: (p) => join(dir, ws, "src", p),
		run,
		git,
		digest,
		/** `make build-<ws>-cached`, parsed. */
		makeBuild(env) {
			const r = run("make", [target], env);
			return { code: r.code, out: r.out, ...parseTurbo(r.out) };
		},
		async makeBuildAsync(env) {
			const r = await runAsync("make", [target], env);
			return { ...r, ...parseTurbo(r.out) };
		},
		/** Fresh npm build from an empty dist; returns its digest or exit code. */
		npmBuild(env) {
			rmSync(dist, { recursive: true, force: true });
			const r = run("npm", ["run", "build", `--workspace=${ws}`], env);
			return { out: r.out, digest: r.code === 0 ? digest() : `exit ${r.code}` };
		},
		linkModules() {
			for (const l of LINKS) {
				if (existsSync(join(repo, l))) symlinkSync(join(repo, l), join(dir, l));
			}
		},
	};
}

/** Print result rows (logs of failed rows to stderr) and exit 1 on any FAIL. */
export function report(rows, columns, total) {
	console.table(
		rows.map(({ log: _log, ...r }) => r),
		columns,
	);
	for (const r of rows.filter((r) => r.log)) {
		console.error(`--- ${r.case}\n${r.log}`);
	}
	const failed = rows.filter((r) => r.result !== "PASS").length;
	console.log(`${rows.length - failed}/${total} checks passed`);
	process.exit(failed || rows.length < total ? 1 : 0);
}

/**
 * Create a snapshot repo at <tmp>/a whose trees build `ws` ("server" or
 * "client"). Call cleanup() in a finally block.
 */
export function createSnapshot(prefix, ws = "server") {
	const root = mkdtempSync(join(tmpdir(), `${prefix}-`));
	const main = makeTree(join(root, "a"), ws);
	const trees = [main];
	const cleanup = () => {
		// Remove the links first so nothing can follow them into the repo.
		for (const t of trees) {
			for (const l of LINKS) rmSync(join(t.dir, l), { force: true });
		}
		rmSync(root, { recursive: true, force: true });
	};
	try {
		const files = execFileSync("git", ["ls-files", "-z", "--", ...INPUTS], {
			cwd: repo,
			encoding: "utf8",
		})
			.split("\0")
			.filter(Boolean);
		for (const f of files) {
			mkdirSync(dirname(join(main.dir, f)), { recursive: true });
			cpSync(join(repo, f), join(main.dir, f));
		}
		// Symlinks are not directories to git, so `node_modules/` misses them.
		// The snapshot's own .gitignore (not .git/info/exclude) lists them,
		// because Turbo in a linked worktree ignores the common info/exclude
		// and would hash client/node_modules into $TURBO_DEFAULT$ inputs.
		appendFileSync(
			join(main.dir, ".gitignore"),
			`${LINKS.map((l) => `/${l}`).join("\n")}\n`,
		);
		main.git("init", "-q");
		main.git("add", ".");
		main.git("commit", "-q", "-m", "snapshot");
		main.linkModules();
	} catch (err) {
		cleanup();
		throw err;
	}
	return {
		root,
		main,
		/** Linked worktree sharing main's git common dir (and so its cache). */
		addWorktree(name) {
			const tree = makeTree(join(root, name), ws);
			main.git("worktree", "add", "-q", "--detach", tree.dir);
			tree.linkModules();
			trees.push(tree);
			return tree;
		},
		cleanup,
	};
}
