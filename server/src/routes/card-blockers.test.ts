import { describe, expect, it } from "vitest";
import { blockerRequest } from "./card-blockers.js";

describe("blocker update", () => {
	it("requires a reason and an owner to start a blocker", () => {
		expect(
			blockerRequest.safeParse({ version: 2, blocker: { reason: " " } })
				.success,
		).toBe(false);
		expect(
			blockerRequest.safeParse({
				version: 2,
				blocker: {
					reason: " Waiting for parts ",
					ownerId: 4,
					followUpDate: "2026-12-16",
				},
			}).data,
		).toEqual({
			version: 2,
			blocker: {
				reason: "Waiting for parts",
				ownerId: 4,
				followUpDate: "2026-12-16",
			},
		});
	});

	it("accepts resolving a blocker and rejects an invalid follow-up date", () => {
		expect(
			blockerRequest.safeParse({ version: 2, blocker: null }).success,
		).toBe(true);
		expect(
			blockerRequest.safeParse({
				version: 2,
				blocker: {
					reason: "Waiting for parts",
					ownerId: 4,
					followUpDate: "2026-02-31",
				},
			}).success,
		).toBe(false);
	});
});
