import { describe, expect, it } from "vitest";
import type { ColumnStatusRole } from "./column-status-map.js";
import { resolveColumnForStatusChange } from "./column-status-reverse.js";

function column(
	id: number,
	position: number,
	status_role: ColumnStatusRole,
	is_done = false,
) {
	return { id, position, is_done, status_role };
}

// Display order deliberately disagrees with the roles (#284).
const board = [
	column(1, 1000, "in_progress"),
	column(2, 2000, "backlog"),
	column(3, 3000, "todo"),
	column(4, 4000, "backlog"),
	column(5, 5000, "in_progress"),
	column(6, 6000, "todo", true),
	column(7, 7000, "backlog", true),
];

describe("resolveColumnForStatusChange", () => {
	it("keeps the card when its column already has the target slot", () => {
		expect(resolveColumnForStatusChange(4, "backlog", board)).toBe(4);
		expect(resolveColumnForStatusChange(3, "todo", board)).toBe(3);
		expect(resolveColumnForStatusChange(5, "in_progress", board)).toBe(5);
		expect(resolveColumnForStatusChange(7, "done", board)).toBe(7);
	});

	it("otherwise picks the first matching column by position, not by role order", () => {
		expect(resolveColumnForStatusChange(3, "backlog", board)).toBe(2);
		expect(resolveColumnForStatusChange(2, "todo", board)).toBe(3);
		expect(resolveColumnForStatusChange(2, "in_progress", board)).toBe(1);
		expect(resolveColumnForStatusChange(2, "done", board)).toBe(6);
	});

	it("breaks position ties by id", () => {
		const tied = [
			column(12, 1000, "todo"),
			column(11, 1000, "todo"),
			column(13, 500, "backlog"),
		];
		expect(resolveColumnForStatusChange(13, "todo", tied)).toBe(11);
	});

	it("never matches a Done column's stored role", () => {
		const doneOnlyBacklog = [
			column(21, 1000, "todo"),
			column(22, 2000, "backlog", true),
		];
		expect(resolveColumnForStatusChange(21, "backlog", doneOnlyBacklog)).toBe(
			"unmappable",
		);
	});

	it("reports unmappable when no column has the target slot", () => {
		const noDone = [column(31, 1000, "backlog"), column(32, 2000, "todo")];
		expect(resolveColumnForStatusChange(31, "in_progress", noDone)).toBe(
			"unmappable",
		);
		expect(resolveColumnForStatusChange(31, "done", noDone)).toBe("unmappable");
	});

	it("keeps the column for canceled", () => {
		expect(resolveColumnForStatusChange(2, "canceled", board)).toBeNull();
	});
});
