// Composition profile of one workspace's default Vitest suite (issue #317):
// phase totals, import breakdown, slowest files and the full test inventory.
// Timing baselines come from `make bench`; this adds reporter and
// import-duration overhead. Usage: make test-profile WORKSPACE=server|client
import { spawn } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { collectEnv, headSha, redactionContext } from "./bench/env.mjs";
import { redact } from "./bench/parse.mjs";
import {
	buildInventory,
	PROFILE_WORKSPACES,
	parseImportBreakdown,
	parsePhases,
	profileArgv,
	profileExit,
	relativizePaths,
	spawnOptions,
	stripAnsi,
} from "./bench/profile.mjs";

const workspace = process.env.PROFILE_WORKSPACE;
if (!PROFILE_WORKSPACES.includes(workspace)) {
	console.error("test-profile: WORKSPACE must be server or client");
	process.exit(2);
}

const root = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outFile = join(root, ".bench", `profile-${workspace}-${stamp}.json`);
const opts = spawnOptions(process.env, root);
const full = collectEnv(root, opts.env);
const env = {
	headSha: full.headSha,
	dirty: full.dirty,
	nvmrc: full.nvmrc,
	node: full.node,
	nodeMatchesNvmrc:
		full.refusalInputs.nodeMajor === full.refusalInputs.nvmrcMajor,
	tools: full.tools,
	lockSha256: full.lockSha256,
	hw: full.hw,
	os: full.os,
};

const dir = mkdtempSync(join(tmpdir(), "camel-profile-"));
const reportPath = join(dir, "results.json");
const argv = profileArgv(workspace, reportPath);
let output = "";
let exitCode = 1;
try {
	const started = process.hrtime.bigint();
	const child = spawn(argv[0], argv.slice(1), opts);
	const forward = (signal) => child.kill(signal);
	process.on("SIGINT", forward);
	process.on("SIGTERM", forward);
	for (const [stream, sink] of [
		[child.stdout, process.stdout],
		[child.stderr, process.stderr],
	]) {
		stream.on("data", (chunk) => {
			output += chunk;
			sink.write(chunk);
		});
	}
	const { code, signal } = await new Promise((resolve) => {
		child.on("error", () => resolve({ code: 127, signal: null }));
		child.on("close", (c, s) => resolve({ code: c, signal: s }));
	});
	const wallMs = Number(process.hrtime.bigint() - started) / 1e6;
	process.off("SIGINT", forward);
	process.off("SIGTERM", forward);

	let report = null;
	try {
		report = JSON.parse(readFileSync(reportPath, "utf8"));
	} catch {
		// Missing or partial report: profileExit refuses to write.
	}
	const decision = profileExit({
		code,
		signal,
		reportOk: Boolean(report?.testResults),
	});
	exitCode = decision.code;
	if (decision.write) {
		const text = stripAnsi(output);
		const profile = {
			note: "Composition profile, not a timing baseline: the JSON reporter and import-duration collection add overhead (use make bench for time). Covers only this workspace's default Vitest suite, not test:guards or test:feature-modules. File wall time includes import and setup and is meaningful because maxWorkers is 1. Redaction may rewrite user or host names inside test titles.",
			workspace,
			argv,
			vitestExitCode: code,
			wallMs,
			env,
			headShaAfter: headSha(root),
			phases: parsePhases(text),
			imports: parseImportBreakdown(text),
			inventory: buildInventory(report, join(root, workspace)),
		};
		const serialized = relativizePaths(
			`${JSON.stringify(profile, null, 2)}\n`,
			root,
		);
		mkdirSync(join(root, ".bench"), { recursive: true });
		writeFileSync(outFile, redact(serialized, redactionContext()));
		console.error(`test-profile: wrote ${outFile.slice(root.length + 1)}`);
	} else {
		console.error(`test-profile: no profile written (exit ${exitCode})`);
	}
} finally {
	rmSync(dir, { recursive: true, force: true });
}
process.exit(exitCode);
