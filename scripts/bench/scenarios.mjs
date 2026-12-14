// Benchmark scenario table. Argv is pinned here and checked against
// package.json scripts and .husky/pre-push by scripts/bench.test.mjs.
import { existsSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";

const npmRun = (...args) => ["npm", "run", ...args];

// One whole workspace suite through the gate. Opt-in (`default: false`) so a
// plain `make bench` does not repeat what test:full already runs.
const workspaceSuite = (workspace) => ({
	warmup: false,
	default: false,
	steps: [
		{
			label: "test-gate",
			gate: true,
			argv: [
				"scripts/test-gate.sh",
				...npmRun("test", `--workspace=${workspace}`),
			],
		},
	],
	note: `Default ${workspace} Vitest suite through the cross-worktree test gate (lock held per trial only; no warm-up).`,
});

export const SCENARIOS = {
	lint: { steps: [{ label: "lint", argv: npmRun("lint") }] },
	check: {
		steps: [{ label: "check", argv: ["make", "check"] }],
		note: "Includes lint and architecture guards.",
	},
	"typecheck:server": {
		steps: [{ label: "tsc", argv: npmRun("typecheck", "--workspace=server") }],
	},
	"typecheck:client": {
		steps: [{ label: "tsc", argv: npmRun("typecheck", "--workspace=client") }],
	},
	"build:server-tsc": {
		cold: true,
		steps: [{ label: "tsc", argv: npmRun("build", "--workspace=server") }],
		note: "Server compiler with emit to server/dist.",
	},
	"build:client-tsc": {
		cold: true,
		steps: [
			{
				label: "tsc -b",
				argv: ["npm", "exec", "--workspace=client", "--", "tsc", "-b"],
			},
		],
		note: "tsc -b on the noEmit app and test configs = duplicate client typecheck, not emit cost.",
	},
	"build:client-vite": {
		cold: true,
		steps: [
			{
				label: "vite build",
				argv: ["npm", "exec", "--workspace=client", "--", "vite", "build"],
			},
		],
		note: "Bundler only (second half of the client build script).",
	},
	"test:focused-server": {
		workspace: "server",
		file: "src/core/position.test.ts",
		steps: [
			{
				label: "vitest",
				argv: npmRun(
					"test",
					"--workspace=server",
					"--",
					"src/core/position.test.ts",
				),
			},
		],
	},
	"test:focused-client": {
		workspace: "client",
		file: "src/shared/CountBadge.test.tsx",
		steps: [
			{
				label: "vitest",
				argv: npmRun(
					"test",
					"--workspace=client",
					"--",
					"src/shared/CountBadge.test.tsx",
				),
			},
		],
		note: "Small jsdom suite: mostly environment + testSetup.ts overhead.",
	},
	"test:full": {
		warmup: false,
		steps: [
			{
				label: "test-gate",
				gate: true,
				argv: ["scripts/test-gate.sh", "npm", "run", "test"],
			},
		],
		note: "Full default suite through the cross-worktree test gate (lock held per trial only; no warm-up).",
	},
	"test:server": workspaceSuite("server"),
	"test:client": workspaceSuite("client"),
	prepush: {
		cold: true,
		steps: [
			{ label: "lint", argv: ["make", "lint"] },
			{ label: "build", argv: ["make", "build"] },
		],
		note: "Same commands as .husky/pre-push, without its ref/HEAD SHA check.",
	},
};

export const DEFAULT_SCENARIOS = Object.keys(SCENARIOS).filter(
	(name) => SCENARIOS[name].default !== false,
);

// Only these paths are deleted in cold mode. Anchored at the checkout root.
export const COLD_ALLOWLIST = [
	"server/dist",
	"client/dist",
	"client/node_modules/.vite",
	"node_modules/.vite",
];

/** Existing allowlisted paths, refusing anything that resolves outside root. */
export function resolveColdTargets(root) {
	const realRoot = realpathSync(root);
	const targets = [];
	for (const rel of COLD_ALLOWLIST) {
		const path = join(realRoot, rel);
		if (!existsSync(path)) continue;
		const real = realpathSync(path);
		const back = relative(realRoot, real);
		if (back.startsWith("..") || back.startsWith(sep) || back !== rel) {
			throw new Error(
				`cold target ${rel} resolves outside the checkout: ${real}`,
			);
		}
		targets.push(path);
	}
	return targets;
}
