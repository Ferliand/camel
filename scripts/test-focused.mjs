import { spawnSync } from "node:child_process";
import {
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function focusedTest() {
	const {
		FOCUSED_WORKSPACE: workspace,
		FOCUSED_FILE: file,
		FOCUSED_TEST_NAME: pattern,
	} = process.env;
	if (workspace !== "server" && workspace !== "client")
		throw new Error("WORKSPACE must be server or client");
	const root = join(process.cwd(), workspace);
	const target = join(root, file || "");
	if (
		!file?.startsWith("src/") ||
		(!file.endsWith(".test.ts") &&
			!(workspace === "client" && file.endsWith(".test.tsx"))) ||
		file.split("/").some((part) => !part || part === "." || part === "..") ||
		!statSync(target, { throwIfNoEntry: false })?.isFile() ||
		realpathSync(target) !== target
	)
		throw new Error(
			"FILE must be an existing workspace-relative test file under src/ (no symlinks)",
		);
	const args = ["run", "test", "--workspace=" + workspace, "--", file];
	if (pattern) {
		if (pattern.startsWith("-") || /\s/.test(pattern))
			throw new Error(
				"TEST_NAME must be a regex without spaces or leading dash (use base.gap)",
			);
		try {
			new RegExp(pattern);
		} catch (error) {
			throw new Error("TEST_NAME must be a valid regex", { cause: error });
		}
		args.push("-t", pattern);
	}
	const dir = mkdtempSync(join(tmpdir(), "camel-tests-"));
	try {
		const report = join(dir, "results.json");
		args.push(
			"--reporter=default",
			"--reporter=json",
			"--outputFile.json=" + report,
		);
		const result = spawnSync("npm", args, { stdio: "inherit" });
		if (result.error) throw result.error;
		if (result.status !== 0) return result.status ?? 1;
		let summary;
		try {
			summary = JSON.parse(readFileSync(report, "utf8"));
		} catch (error) {
			throw new Error("Missing or invalid Vitest JSON report", {
				cause: error,
			});
		}
		if (
			summary?.testResults?.length !== 1 ||
			summary.testResults[0]?.name !== target
		)
			throw new Error("Vitest did not select exactly the requested FILE");
		if (!(summary.numPassedTests > 0))
			throw new Error("No tests ran. Check TEST_NAME and suite prerequisites.");
		return 0;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
try {
	process.exitCode = focusedTest();
} catch (error) {
	console.error("test-focused:", error.message);
	process.exitCode = 2;
}
