import { describe, expect, it } from "vitest";
import {
	MIN_SPACING,
	neighborsAt,
	POSITION_GAP,
	positionBetween,
	rebalance,
} from "./position.js";

describe("positionBetween", () => {
	it("returns the base gap for an empty list", () => {
		expect(positionBetween(null, null)).toBe(POSITION_GAP);
	});

	it("places before the first item", () => {
		expect(positionBetween(null, 1024)).toBe(0);
		expect(positionBetween(null, 0)).toBe(-POSITION_GAP);
	});

	it("places after the last item", () => {
		expect(positionBetween(2048, null)).toBe(2048 + POSITION_GAP);
	});

	it("takes the midpoint between two items", () => {
		expect(positionBetween(1024, 2048)).toBe(1536);
		expect(positionBetween(0, 1)).toBe(0.5);
	});

	it("stays strictly between its neighbors over repeated insertions", () => {
		let before = 0;
		const after = 1024;
		for (let i = 0; i < 40; i++) {
			const mid = positionBetween(before, after);
			expect(mid).toBeGreaterThan(before);
			expect(mid).toBeLessThan(after);
			before = mid;
		}
	});

	it("throws when neighbors are too close to split", () => {
		expect(() => positionBetween(1, 1 + 1e-12)).toThrow(RangeError);
	});

	describe("adjacent doubles at large magnitudes (#323)", () => {
		// For a power of two `b`, the next double above `b` is b + EPSILON * b.
		const adjacentAbove = (b: number) => b + Number.EPSILON * b;

		it("builds truly adjacent pairs whose gap exceeds MIN_SPACING", () => {
			for (const b of [2 ** 23, 2 ** 24]) {
				const a = adjacentAbove(b);
				expect(a).toBeGreaterThan(b);
				expect(a - b).toBeGreaterThan(MIN_SPACING);
				// Nothing representable lies strictly between them.
				const mid = (a + b) / 2;
				expect(mid === a || mid === b).toBe(true);
			}
		});

		it("still throws just below 2^23, where the gap guard applies", () => {
			const after = 2 ** 23;
			const before = after - 2 ** -30;
			expect(before).toBeLessThan(after);
			expect(() => positionBetween(before, after)).toThrow(RangeError);
		});

		it.each([
			["2^23", 2 ** 23],
			["2^24", 2 ** 24],
		])("throws for adjacent doubles at %s", (_label, b) => {
			expect(() => positionBetween(b, adjacentAbove(b))).toThrow(RangeError);
		});

		it.each([
			["-2^23", 2 ** 23],
			["-2^24", 2 ** 24],
		])("throws for adjacent doubles at %s", (_label, magnitude) => {
			// Mirror the positive pair so the negative pair stays adjacent.
			const before = -adjacentAbove(magnitude);
			const after = -magnitude;
			expect(before).toBeLessThan(after);
			expect(() => positionBetween(before, after)).toThrow(RangeError);
		});

		it("still splits a normal gap at large magnitudes", () => {
			const before = 2 ** 20;
			const after = before + POSITION_GAP;
			expect(positionBetween(before, after)).toBe(before + POSITION_GAP / 2);
		});

		it("recovers via rebalance and retry", () => {
			const b = 2 ** 23;
			const positions = [b - POSITION_GAP, b, adjacentAbove(b)];
			const index = 2;
			const { before, after } = neighborsAt(positions, index);
			expect(() => positionBetween(before as number, after as number)).toThrow(
				RangeError,
			);

			const fresh = rebalance(positions.length);
			const retry = neighborsAt(fresh, index);
			const mid = positionBetween(retry.before, retry.after);
			expect(mid).toBeGreaterThan(retry.before as number);
			expect(mid).toBeLessThan(retry.after as number);
		});
	});
});

describe("neighborsAt", () => {
	const positions = [1024, 2048, 3072];

	it("maps index 0 to (null, first)", () => {
		expect(neighborsAt(positions, 0)).toEqual({ before: null, after: 1024 });
	});

	it("maps a middle index to surrounding positions", () => {
		expect(neighborsAt(positions, 1)).toEqual({ before: 1024, after: 2048 });
	});

	it("maps the end index to (last, null)", () => {
		expect(neighborsAt(positions, 3)).toEqual({ before: 3072, after: null });
	});

	it("clamps out-of-range indexes", () => {
		expect(neighborsAt(positions, -5)).toEqual({ before: null, after: 1024 });
		expect(neighborsAt(positions, 99)).toEqual({ before: 3072, after: null });
	});

	it("handles an empty list", () => {
		expect(neighborsAt([], 0)).toEqual({ before: null, after: null });
	});
});

describe("rebalance", () => {
	it("spaces items evenly by the base gap", () => {
		expect(rebalance(3)).toEqual([1024, 2048, 3072]);
	});

	it("returns an empty list for zero items", () => {
		expect(rebalance(0)).toEqual([]);
	});
});
