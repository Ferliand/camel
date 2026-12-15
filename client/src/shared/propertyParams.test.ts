// @vitest-environment node
import { describe, expect, it } from "vitest";
import { propertyParams } from "./propertyParams.test-support";

// The server copy's test covers every parsing edge case; this one pins the
// same contract on the client copy.
describe("propertyParams", () => {
	const defaults = { seed: 318, numRuns: 100 };

	it("uses the fixed defaults without overrides", () => {
		expect(propertyParams(defaults, {})).toEqual({ seed: 318, numRuns: 100 });
	});

	it("applies FC_SEED, FC_PATH and FC_NUM_RUNS", () => {
		expect(
			propertyParams(defaults, {
				FC_SEED: "-7",
				FC_PATH: "0:2",
				FC_NUM_RUNS: "1000",
			}),
		).toEqual({ seed: -7, numRuns: 1000, path: "0:2", endOnFailure: true });
	});

	it("draws a 32-bit unsigned seed for FC_SEED=random", () => {
		const { seed } = propertyParams(defaults, { FC_SEED: "random" });
		expect(seed).toBeGreaterThanOrEqual(0);
		expect(seed).toBeLessThanOrEqual(0xffffffff);
	});

	it.each([
		["FC_SEED", "1e3"],
		["FC_NUM_RUNS", "0"],
	])("rejects %s=%j", (name, value) => {
		expect(() => propertyParams(defaults, { [name]: value })).toThrow(name);
	});

	it("rejects FC_PATH without an integer FC_SEED", () => {
		expect(() => propertyParams(defaults, { FC_PATH: "0:1" })).toThrow(
			"FC_PATH",
		);
		expect(() =>
			propertyParams(defaults, { FC_SEED: "random", FC_PATH: "0:1" }),
		).toThrow("FC_PATH");
	});
});
