// Host / checkout environment record and refusal rules for benchmarks.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { cpus, hostname, loadavg, totalmem, userInfo } from "node:os";
import { join, resolve } from "node:path";

const STRIPPED_ENV =
	/^(DATABASE_URL|RUN_INTEGRATION|RUN_LLM_IT|PORT|VITE_PORT|WT_.*|API_PORT|CLIENT_PORT|CLIENT_URL|APP_BASE_URL|CORS_ORIGIN|CAMEL_TEST_GATE_HELD)$/;

/** Environment for benchmark children: no DB, integration gates or ports. */
export function childEnv(env) {
	return Object.fromEntries(
		Object.entries(env).filter(([k]) => !STRIPPED_ENV.test(k)),
	);
}

/** Paths from `git status --porcelain` that are outside docs/. */
export function dirtyOutsideDocs(lines) {
	const paths = [];
	for (const line of lines) {
		if (!line.trim()) continue;
		let path = line.slice(3);
		if (path.includes(" -> ")) path = path.split(" -> ").pop();
		path = path.replace(/^"|"$/g, "");
		if (!path.startsWith("docs/")) paths.push(path);
	}
	return paths;
}

export function envRefusals({
	nvmrcMajor,
	nodeMajor,
	npmOk,
	dirty,
	linkedWorktree,
	smoke,
}) {
	const out = [];
	if (nodeMajor !== nvmrcMajor) {
		out.push(
			`node major ${nodeMajor} seen by children != .nvmrc ${nvmrcMajor}`,
		);
	}
	if (!npmOk) out.push("npm is not runnable from the child shell");
	if (dirty.length && !smoke) {
		out.push(
			`uncommitted changes outside docs/: ${dirty.join(", ")} (commit, or pass SMOKE=1)`,
		);
	}
	if (!linkedWorktree)
		out.push("not a linked git worktree; benchmark from .worktree/<slug>");
	return out;
}

const run = (cmd, args, cwd) => {
	try {
		return execFileSync(cmd, args, {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		return null;
	}
};

export function isLinkedWorktree(root) {
	const gitDir = run(
		"git",
		["rev-parse", "--path-format=absolute", "--git-dir"],
		root,
	);
	const common = run(
		"git",
		["rev-parse", "--path-format=absolute", "--git-common-dir"],
		root,
	);
	return Boolean(gitDir && common && resolve(gitDir) !== resolve(common));
}

export function headSha(root) {
	return run("git", ["rev-parse", "HEAD"], root);
}

export function loadNow() {
	return loadavg()[0];
}

function pkgVersion(root, ...path) {
	try {
		return JSON.parse(readFileSync(join(root, ...path, "package.json"), "utf8"))
			.version;
	} catch {
		return null;
	}
}

function topProcesses(limit) {
	const out = run("ps", ["-Ao", "pcpu=,comm="]) ?? "";
	return out
		.split("\n")
		.map((l) => l.trim().match(/^([\d.]+)\s+(.*)$/))
		.filter(Boolean)
		.map(([, cpu, comm]) => ({ cpu: Number(cpu), name: comm.split("/").pop() }))
		.sort((a, b) => b.cpu - a.cpu)
		.slice(0, limit);
}

function toolProcessCount() {
	const out = run("ps", ["-Ao", "comm=,args="]) ?? "";
	return out.split("\n").filter((l) => /\b(node|tsc|vitest|vite)\b/.test(l))
		.length;
}

/** Full environment record. Uses the child shell for node/npm versions. */
export function collectEnv(root, env) {
	const shell = (cmd) => {
		try {
			return execFileSync("sh", ["-c", cmd], {
				cwd: root,
				env,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
			}).trim();
		} catch {
			return null;
		}
	};
	const node = shell("node -v");
	const npm = shell("npm -v");
	const nvmrc = readFileSync(join(root, ".nvmrc"), "utf8").trim();
	// No trim: porcelain lines start with a meaningful status column.
	let porcelain = [];
	try {
		porcelain = execFileSync("git", ["status", "--porcelain"], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).split("\n");
	} catch {
		porcelain = ["?? <git status failed>"];
	}
	const swap = run("sysctl", ["-n", "vm.swapusage"]);
	return {
		createdAt: new Date().toISOString(),
		headSha: headSha(root),
		mergeBase: run("git", ["merge-base", "HEAD", "origin/main"], root),
		dirty: dirtyOutsideDocs(porcelain),
		linkedWorktree: isLinkedWorktree(root),
		hw: {
			cpu: run("sysctl", ["-n", "machdep.cpu.brand_string"]),
			ncpu: cpus().length,
			memBytes: totalmem(),
		},
		os: [
			run("sw_vers", ["-productName"]),
			run("sw_vers", ["-productVersion"]),
			run("sw_vers", ["-buildVersion"]),
		]
			.filter(Boolean)
			.join(" "),
		nvmrc,
		node,
		npm,
		tools: {
			biome: pkgVersion(root, "node_modules", "@biomejs", "biome"),
			typescript: pkgVersion(root, "node_modules", "typescript"),
			vite: pkgVersion(root, "node_modules", "vite"),
			vitest: pkgVersion(root, "node_modules", "vitest"),
		},
		lockSha256: createHash("sha256")
			.update(readFileSync(join(root, "package-lock.json")))
			.digest("hex"),
		load: loadavg(),
		swap,
		thermal: run("pmset", ["-g", "therm"]),
		battery: run("pmset", ["-g", "batt"]),
		lowPowerMode: /lowpowermode\s+1/.test(run("pmset", ["-g"]) ?? ""),
		topProcesses: topProcesses(10),
		toolProcesses: toolProcessCount(),
		refusalInputs: {
			nvmrcMajor: Number.parseInt(nvmrc, 10),
			nodeMajor: node ? Number.parseInt(node.replace(/^v/, ""), 10) : null,
			npmOk: Boolean(npm),
		},
	};
}

export function redactionContext() {
	return {
		home: process.env.HOME,
		user: userInfo().username,
		host: hostname(),
	};
}
