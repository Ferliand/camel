import { describe, expect, it } from "vitest";
import {
	columnStartsWork,
	firstColumnForSlot,
	mapColumnSlots,
	type StatusSlot,
	statusIdForSlot,
} from "./column-status-map.js";

describe("mapColumnSlots", () => {
	it("maps each column to its saved role, independent of position", () => {
		const mapped = mapColumnSlots([
			{ id: 11, position: 1024, is_done: false, status_role: "in_progress" },
			{ id: 12, position: 2048, is_done: false, status_role: "backlog" },
			{ id: 13, position: 3072, is_done: false, status_role: "todo" },
			{ id: 14, position: 4096, is_done: true, status_role: "in_progress" },
		]);

		expect([...mapped.entries()]).toEqual([
			[11, "in_progress"],
			[12, "backlog"],
			[13, "todo"],
			[14, "done"],
		]);
	});

	it("lets several columns share a role", () => {
		const mapped = mapColumnSlots([
			{ id: 21, position: 1, is_done: false, status_role: "todo" },
			{ id: 22, position: 2, is_done: false, status_role: "todo" },
			{ id: 23, position: 3, is_done: false, status_role: "todo" },
		]);

		expect([...mapped.values()]).toEqual(["todo", "todo", "todo"]);
	});

	it("does not change any slot when positions change or tie", () => {
		const columns = [
			{
				id: 31,
				position: 1024,
				is_done: false,
				status_role: "backlog" as const,
			},
			{ id: 32, position: 2048, is_done: false, status_role: "todo" as const },
			{
				id: 33,
				position: 3072,
				is_done: true,
				status_role: "backlog" as const,
			},
		];
		// Reverse the display order: positional geometry would swap backlog/todo.
		const reordered = columns.map((column) => ({
			...column,
			position: 10_000 - column.position,
		}));

		expect(mapColumnSlots(reordered)).toEqual(mapColumnSlots(columns));
	});

	it("maps a Done column to done whatever its stored role", () => {
		for (const status_role of ["backlog", "todo", "in_progress"] as const) {
			const mapped = mapColumnSlots([
				{ id: 41, position: 1, is_done: true, status_role },
			]);
			expect(mapped.get(41)).toBe("done");
		}
	});

	it("does not use column title when assigning slots", () => {
		const renamed = mapColumnSlots([
			{
				id: 61,
				title: "QA Gate",
				position: 1,
				is_done: false,
				status_role: "todo",
			},
			{
				id: 62,
				title: "Renamed Done",
				position: 2,
				is_done: true,
				status_role: "todo",
			},
		]);
		const original = mapColumnSlots([
			{
				id: 61,
				title: "Backlog",
				position: 1,
				is_done: false,
				status_role: "todo",
			},
			{
				id: 62,
				title: "Done",
				position: 2,
				is_done: true,
				status_role: "todo",
			},
		]);

		expect(renamed).toEqual(original);
	});
});

describe("firstColumnForSlot", () => {
	const columns = [
		{ id: 31, position: 1024, is_done: true, status_role: "backlog" as const },
		{ id: 32, position: 2048, is_done: false, status_role: "todo" as const },
		{ id: 34, position: 4096, is_done: false, status_role: "backlog" as const },
		{ id: 33, position: 4096, is_done: false, status_role: "backlog" as const },
	];

	it("returns the first column whose role matches, not the first by position", () => {
		expect(firstColumnForSlot(columns, "todo")).toBe(32);
	});

	it("breaks position ties by id and ignores a Done column's stored role", () => {
		expect(firstColumnForSlot(columns, "backlog")).toBe(33);
		expect(firstColumnForSlot(columns, "done")).toBe(31);
	});

	it("returns undefined when no column has the slot", () => {
		expect(firstColumnForSlot(columns, "in_progress")).toBeUndefined();
	});
});

describe("columnStartsWork", () => {
	it("starts work for every effective slot except backlog", () => {
		expect(columnStartsWork({ is_done: false, status_role: "backlog" })).toBe(
			false,
		);
		expect(columnStartsWork({ is_done: false, status_role: "todo" })).toBe(
			true,
		);
		expect(
			columnStartsWork({ is_done: false, status_role: "in_progress" }),
		).toBe(true);
		expect(columnStartsWork({ is_done: true, status_role: "backlog" })).toBe(
			true,
		);
	});
});

describe("statusIdForSlot", () => {
	const slottedStatuses = [
		{ id: 101, kind: "status", slot: "backlog" as StatusSlot },
		{ id: 102, kind: "status", slot: "todo" as StatusSlot },
		{ id: 103, kind: "status", slot: "in_progress" as StatusSlot },
		{ id: 104, kind: "status", slot: "done" as StatusSlot },
		{ id: 105, kind: "status", slot: "canceled" as StatusSlot },
	];

	it("resolves each slot only from kind=status rows with non-null slots", () => {
		const rows = [
			...slottedStatuses,
			{ id: 199, kind: "status", slot: null },
			{ id: 299, kind: "priority", slot: "backlog" as StatusSlot },
		];

		expect(statusIdForSlot(rows, "backlog")).toBe(101);
		expect(statusIdForSlot(rows, "todo")).toBe(102);
		expect(statusIdForSlot(rows, "in_progress")).toBe(103);
		expect(statusIdForSlot(rows, "done")).toBe(104);
		expect(statusIdForSlot(rows, "canceled")).toBe(105);
	});

	it("returns null when a slot has no eligible vocabulary row", () => {
		expect(
			statusIdForSlot([{ id: 199, kind: "status", slot: null }], "in_progress"),
		).toBeNull();
	});
});
