import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propertyParams } from "../lib/property-params.test-support.js";
import { derivePrefix, formatKey, parseKeyFromUrl } from "./tracker-key.js";

// Round-trip for every workspace name (#333). Example cases stay in
// tracker-key.test.ts. Replay a failure with FC_SEED=<seed> FC_PATH=<path>.

const PREFIX = /^[A-Z0-9?]{1,2}$/;

describe("tracker key round-trip", () => {
	it("round-trips any workspace name", () => {
		fc.assert(
			fc.property(
				fc.string(),
				fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
				(name, n) => {
					const prefix = derivePrefix(name);
					expect(prefix).toMatch(PREFIX);
					expect(parseKeyFromUrl(formatKey(prefix, n))).toEqual({
						prefix,
						keyNumber: n,
					});
				},
			),
			propertyParams({ seed: 333_001, numRuns: 100 }),
		);
	});
});
