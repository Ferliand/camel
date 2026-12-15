import { describe, expect, it } from "vitest";
import { propertyParams } from "./property-params.test-support.js";

describe("propertyParams", () => {
	const defaults = { seed: 318, numRuns: 100 };

	it("uses the fixed default seed and run count without overrides", () => {
		expect(propertyParams(defaults, {})).toEqual({ seed: 318, numRuns: 100 });
	});

	it("takes an integer FC_SEED, including negative seeds", () => {
		expect(propertyParams(defaults, { FC_SEED: "-1819918769" }).seed).toBe(
			-1819918769,
		);
	});

	it("draws a 32-bit unsigned seed for FC_SEED=random", () => {
		const { seed } = propertyParams(defaults, { FC_SEED: "random" });
		expect(Number.isInteger(seed)).toBe(true);
		expect(seed).toBeGreaterThanOrEqual(0);
		expect(seed).toBeLessThanOrEqual(0xffffffff);
	});

	it("replays a counterexample path with its seed and stops on failure", () => {
		expect(
			propertyParams(defaults, { FC_SEED: "42", FC_PATH: "0:1:3" }),
		).toEqual({ seed: 42, numRuns: 100, path: "0:1:3", endOnFailure: true });
	});

	it("overrides the run count with FC_NUM_RUNS for stress runs", () => {
		expect(propertyParams(defaults, { FC_NUM_RUNS: "1000" }).numRuns).toBe(
			1000,
		);
	});

	it.each([
		["FC_SEED", ""],
		["FC_SEED", "1e3"],
		["FC_SEED", "12.5"],
		["FC_SEED", "seed"],
		["FC_SEED", "99999999999999999999"],
		["FC_NUM_RUNS", "0"],
		["FC_NUM_RUNS", "-5"],
		["FC_NUM_RUNS", "1e3"],
		["FC_NUM_RUNS", ""],
	])("rejects %s=%j", (name, value) => {
		expect(() => propertyParams(defaults, { [name]: value })).toThrow(name);
	});

	it("rejects FC_PATH without the FC_SEED that produced it", () => {
		expect(() => propertyParams(defaults, { FC_PATH: "0:1" })).toThrow(
			"FC_PATH",
		);
	});
});
