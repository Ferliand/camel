import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propertyParams } from "../lib/property-params.test-support.js";
import {
	MIN_SPACING,
	neighborsAt,
	POSITION_GAP,
	positionBetween,
	rebalance,
} from "./position.js";

// Property tests for fractional positions (#318). position.test.ts keeps the
// exact outputs and boundary examples; these check the ordering contract over
// generated lists and insert sequences. Replay a failure with
// FC_SEED=<seed> FC_PATH=<path>.

/** Positions large enough to need about 1000 appends without a rebalance. */
const MAGNITUDE = 1e6;

/**
 * Insert one item the way cards-move.ts does: split the neighbours, and on a
 * RangeError rebalance the list and split again. Like the siblings query,
 * `items` is ordered by position; the result is re-sorted by position only,
 * so the id order it yields comes from the positions alone.
 */
function insertAt(
	items: { id: number; position: number }[],
	id: number,
	index: number,
): { items: { id: number; position: number }[]; rebalanced: boolean } {
	const positions = items.map((item) => item.position);
	let rebalanced = false;
	let list = items;
	let position: number;
	try {
		const { before, after } = neighborsAt(positions, index);
		position = positionBetween(before, after);
	} catch (error) {
		if (!(error instanceof RangeError)) throw error;
		rebalanced = true;
		const fresh = rebalance(items.length);
		list = items.map((item, i) => ({ id: item.id, position: fresh[i] }));
		const { before, after } = neighborsAt(fresh, index);
		position = positionBetween(before, after);
	}
	const next = [...list, { id, position }].sort(
		(a, b) => a.position - b.position,
	);
	return { items: next, rebalanced };
}

/**
 * A signed position up to MAGNITUDE, log-uniform in size. fc.double samples
 * bit patterns, so most of its values sit near zero, far from real positions.
 */
const realisticPosition = fc
	.tuple(
		fc.boolean(),
		fc.double({ min: -3, max: Math.log10(MAGNITUDE), noNaN: true }),
	)
	.map(([negative, exponent]) => (negative ? -1 : 1) * 10 ** exponent);

/** Index sequences biased to one hot spot, so spacing shrinks to a rebalance. */
const insertIndexes = fc.oneof(
	fc.array(fc.integer({ min: -3, max: 250 }), { minLength: 1, maxLength: 200 }),
	fc
		.tuple(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 40, max: 120 }))
		.map(([hot, count]) => Array.from({ length: count }, () => hot)),
);

describe("fractional position properties", () => {
	it("keeps every item at its requested index through any insert sequence", () => {
		let rebalances = 0;
		fc.assert(
			fc.property(
				fc.integer({ min: 0, max: 30 }),
				insertIndexes,
				(initial, indexes) => {
					const start = rebalance(initial);
					let items = start.map((position, id) => ({ id, position }));
					// Independent oracle: the id order an array splice produces.
					const expected = items.map((item) => item.id);
					for (const [step, index] of indexes.entries()) {
						const id = initial + step;
						const result = insertAt(items, id, index);
						if (result.rebalanced) rebalances++;
						items = result.items;
						const clamped = Math.max(0, Math.min(index, expected.length));
						expected.splice(clamped, 0, id);
					}
					const sorted = [...items].sort((a, b) => a.position - b.position);
					for (let i = 1; i < sorted.length; i++) {
						expect(sorted[i].position).toBeGreaterThan(sorted[i - 1].position);
					}
					expect(sorted.map((item) => item.id)).toEqual(expected);
				},
			),
			propertyParams({ seed: 318_001, numRuns: 100 }),
		);
		// The hot-spot generator must reach the rebalance-and-retry path.
		expect(rebalances).toBeGreaterThan(0);
	});

	it("splits any well-spaced pair strictly between and refuses a too-close pair", () => {
		fc.assert(
			fc.property(
				realisticPosition,
				// Log-uniform gap from 1e-12 to 1e4, so both sides of MIN_SPACING occur.
				fc.double({ min: -12, max: 4, noNaN: true }).map((e) => 10 ** e),
				(before, delta) => {
					const after = before + delta;
					const gap = after - before;
					if (gap >= 2 * MIN_SPACING) {
						const mid = positionBetween(before, after);
						expect(mid).toBeGreaterThan(before);
						expect(mid).toBeLessThan(after);
					} else if (gap <= MIN_SPACING / 2) {
						expect(() => positionBetween(before, after)).toThrow(RangeError);
					}
				},
			),
			propertyParams({ seed: 318_002, numRuns: 100 }),
		);
	});

	it("places an item one gap beyond the only neighbour at either end", () => {
		fc.assert(
			fc.property(fc.integer({ min: -MAGNITUDE, max: MAGNITUDE }), (side) => {
				expect(positionBetween(side, null) - side).toBe(POSITION_GAP);
				expect(side - positionBetween(null, side)).toBe(POSITION_GAP);
			}),
			propertyParams({ seed: 318_003, numRuns: 100 }),
		);
	});
});
