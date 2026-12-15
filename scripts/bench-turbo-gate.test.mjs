import assert from "node:assert/strict";
import test from "node:test";
import {
	evaluateGate,
	pairProblem,
	pairSavings,
	pairTarget,
	parseRunSummary,
} from "./bench/turbo-gate.mjs";

const lane = (userS, sysS, exitCode = 0) => ({ userS, sysS, exitCode });
const ok = (savings) => ({ savings, problem: null });

test("pairSavings uses summed CPU ticks of every lane", () => {
	assert.equal(pairSavings([lane(1.5, 0.5)], [lane(0.1, 0.1)]), 90);
	assert.equal(
		pairSavings([lane(1, 0), lane(1, 0)], [lane(0.5, 0), lane(0.5, 0)]),
		50,
	);
	assert.equal(pairSavings([lane(1, 0)], [lane(1.1, 0)]), -10);
});

test("pairSavings is null for zero or invalid CPU", () => {
	assert.equal(pairSavings([lane(0, 0)], [lane(0.1, 0)]), null);
	assert.equal(pairSavings([lane(null, 0)], [lane(0.1, 0)]), null);
	assert.equal(pairSavings([lane(1, 0)], [lane(1, -1)]), null);
	assert.equal(pairSavings([], [lane(1, 0)]), null);
});

test("parseRunSummary reads the server build cache status", () => {
	const summary = {
		tasks: [
			{ taskId: "other#build", cache: { status: "MISS" } },
			{ taskId: "@camel/server#build", cache: { status: "HIT" } },
		],
	};
	assert.equal(parseRunSummary(summary), "hit");
	assert.equal(
		parseRunSummary({
			tasks: [{ taskId: "@camel/server#build", cache: { status: "MISS" } }],
		}),
		"miss",
	);
	assert.equal(parseRunSummary({ tasks: [] }), null);
	assert.equal(parseRunSummary(null), null);
});

test("parseRunSummary reads another task when asked", () => {
	const client = {
		tasks: [{ taskId: "@camel/client#build", cache: { status: "HIT" } }],
	};
	assert.equal(parseRunSummary(client, "@camel/client#build"), "hit");
	assert.equal(parseRunSummary(client), null);
	const server = {
		tasks: [{ taskId: "@camel/server#build", cache: { status: "MISS" } }],
	};
	assert.equal(parseRunSummary(server, "@camel/client#build"), null);
});

test("pairProblem rejects failed steps, wrong status and wrong output", () => {
	const good = {
		a: [lane(1, 0)],
		b: [lane(0.1, 0)],
		expected: "hit",
		observed: ["hit"],
		ref: "d1",
		digests: ["d1"],
	};
	assert.equal(pairProblem(good), null);
	assert.match(pairProblem({ ...good, a: [lane(1, 0, 2)] }), /exit/);
	assert.match(pairProblem({ ...good, b: [lane(1, 0, 1)] }), /exit/);
	assert.match(pairProblem({ ...good, observed: ["?"] }), /status/);
	assert.match(pairProblem({ ...good, observed: ["hit", "miss"] }), /status/);
	assert.match(pairProblem({ ...good, digests: ["d1", "d2"] }), /digest/);
	assert.match(pairProblem({ ...good, observed: [] }), /status/);
});

const five = (values) => values.map(ok);
const passing = () => ({
	warm: five([99, 98, 99, 97, 99]),
	parallel: five([98, 99, 99, 98, 97]),
	cold: five([-1, -2, 0, 3, -6]),
	leaf: five([-3, -4, -5, -2, -1]),
	shared: five([-5, -5, -5, -6, 1]),
});

test("evaluateGate passes hits >=20% with no non-positive pair and misses within 5%", () => {
	const r = evaluateGate(passing());
	assert.equal(r.pass, true);
	assert.equal(r.scenarios.shared.median, -5);
	assert.equal(r.scenarios.warm.kind, "hit");
});

test("evaluateGate fails a hit scenario with a non-positive pair or low median", () => {
	assert.equal(
		evaluateGate({ ...passing(), warm: five([99, 98, 0, 97, 99]) }).pass,
		false,
	);
	assert.equal(
		evaluateGate({ ...passing(), parallel: five([19, 19, 19, 50, 50]) }).pass,
		false,
	);
});

test("evaluateGate fails a miss scenario beyond 5% overhead", () => {
	const r = evaluateGate({ ...passing(), cold: five([-5.1, -6, -5.2, 1, 2]) });
	assert.equal(r.pass, false);
	assert.equal(r.scenarios.cold.pass, false);
});

test("evaluateGate fails on fewer than five pairs, an invalid pair or a missing scenario", () => {
	assert.equal(
		evaluateGate({ ...passing(), leaf: five([1, 1, 1, 1]) }).pass,
		false,
	);
	const bad = passing();
	bad.warm[2] = { savings: 99, problem: "status hit/miss" };
	const r = evaluateGate(bad);
	assert.equal(r.pass, false);
	assert.deepEqual(r.scenarios.warm.problems, ["pair 3: status hit/miss"]);
	const missing = passing();
	delete missing.shared;
	assert.equal(evaluateGate(missing).pass, false);
});

test("pairTarget names the npm and Turbo builds of a workspace", () => {
	assert.deepEqual(pairTarget("client"), {
		npm: ["npm", "run", "build", "--workspace=client"],
		make: ["make", "build-client-cached"],
		taskId: "@camel/client#build",
	});
	assert.deepEqual(pairTarget("server").make, ["make", "build-server-cached"]);
	assert.throws(() => pairTarget("docs"), /docs/);
});
