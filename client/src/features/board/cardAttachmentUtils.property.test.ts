// @vitest-environment node
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propertyParams } from "../../shared/propertyParams.test-support";
import type { CardAttachment } from "../../types";
import { orderCardAttachments } from "./cardAttachmentUtils";

// Property test for gallery order (#318). CardAttachments.test.tsx keeps one
// rendered example to prove the gallery uses this order.
// Replay a failure with FC_SEED=<seed> FC_PATH=<path>.

// The server always sends `toISOString()` timestamps (UTC, `Z`), so only those
// are generated. A few instants force ties; ids such as 2 and 10 sort
// differently as numbers and as strings.
const INSTANTS = [
	"2026-09-05T10:00:00.000Z",
	"2026-09-05T10:00:00.001Z",
	"2026-09-05T11:00:00.000Z",
	"2025-12-31T23:59:59.999Z",
];

const attachments = fc
	.uniqueArray(
		fc.oneof(
			fc.constantFrom(1, 2, 3, 10, 20, 100),
			fc.integer({ min: 1, max: 999 }),
		),
		{ maxLength: 8 },
	)
	.chain((ids) =>
		fc.tuple(
			...ids.map((id) =>
				fc.constantFrom(...INSTANTS).map(
					(createdAt): CardAttachment => ({
						id,
						thumbnailUrl: `/t/${id}`,
						originalUrl: `/o/${id}`,
						downloadUrl: `/d/${id}`,
						mimeType: "image/png",
						createdAt,
					}),
				),
			),
		),
	);

describe("attachment order properties", () => {
	it("orders by creation time then id, whatever the input order", () => {
		fc.assert(
			fc.property(
				attachments.chain((list) =>
					fc.tuple(
						fc.constant(list),
						fc.shuffledSubarray(list, {
							minLength: list.length,
							maxLength: list.length,
						}),
					),
				),
				([list, shuffled]) => {
					const before = JSON.stringify(list);
					const out = orderCardAttachments(list);
					expect(JSON.stringify(list)).toBe(before);
					expect([...out].sort((a, b) => a.id - b.id)).toEqual(
						[...list].sort((a, b) => a.id - b.id),
					);
					for (let i = 1; i < out.length; i++) {
						const a = Date.parse(out[i - 1].createdAt);
						const b = Date.parse(out[i].createdAt);
						expect(a < b || (a === b && out[i - 1].id < out[i].id)).toBe(true);
					}
					expect(orderCardAttachments(shuffled)).toEqual(out);
				},
			),
			propertyParams({ seed: 318_401, numRuns: 100 }),
		);
	});
});
