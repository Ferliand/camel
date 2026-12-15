import { describe, expect, it } from "vitest";
import { buildBoardResponse } from "./board.js";
import type { HumanColumn } from "./helpers.js";

function makeColumn(
	overrides: Partial<HumanColumn> & { id: number },
): HumanColumn {
	return {
		title: `Col ${overrides.id}`,
		position: overrides.id,
		wip_limit: null,
		policy: "manual",
		is_done: false,
		is_signable: false,
		signable_assignee_id: null,
		color: null,
		...overrides,
	};
}

function makeCard(overrides: {
	id: number;
	column_id: number;
	position?: number;
}) {
	return {
		id: overrides.id,
		column_id: overrides.column_id,
		title: `Card ${overrides.id}`,
		description: `Description ${overrides.id}`,
		position: overrides.position ?? overrides.id,
		version: 1,
		created_at: "2026-06-26T00:00:00Z",
		started_at: null,
		done_at: null,
		due_date: null,
	};
}

describe("buildBoardResponse", () => {
	it("exposes when a card entered its current column when the history exists", () => {
		const columns = [makeColumn({ id: 1, title: "In Review" })];
		const cards = [
			{
				...makeCard({ id: 10, column_id: 1 }),
				entered_column_at: "2026-12-14T09:00:00.000Z",
			},
			{ ...makeCard({ id: 11, column_id: 1 }), entered_column_at: null },
		];

		expect(
			buildBoardResponse(columns, cards, new Map()).columns[0].cards,
		).toMatchObject([
			{ id: 10, enteredColumnAt: "2026-12-14T09:00:00.000Z" },
			{ id: 11, enteredColumnAt: null },
		]);
	});
	it("groups cards into the correct columns", () => {
		const columns = [makeColumn({ id: 1 }), makeColumn({ id: 2 })];
		const cards = [
			makeCard({ id: 10, column_id: 1 }),
			makeCard({ id: 20, column_id: 2 }),
			makeCard({ id: 30, column_id: 1 }),
		];

		const result = buildBoardResponse(columns, cards, new Map());

		expect(result.columns).toHaveLength(2);
		expect(result.columns[0].cards).toHaveLength(2);
		expect(result.columns[0].cards.map((c) => c.id)).toEqual([10, 30]);
		expect(result.columns[1].cards).toHaveLength(1);
		expect(result.columns[1].cards[0].id).toBe(20);
	});

	it("returns empty cards array for columns with no cards", () => {
		const columns = [
			makeColumn({ id: 1 }),
			makeColumn({ id: 2 }),
			makeColumn({ id: 3 }),
		];
		const cards = [makeCard({ id: 10, column_id: 1 })];

		const result = buildBoardResponse(columns, cards, new Map());

		expect(result.columns[0].cards).toHaveLength(1);
		expect(result.columns[1].cards).toHaveLength(0);
		expect(result.columns[2].cards).toHaveLength(0);
	});

	it("returns empty assignees when card has none", () => {
		const columns = [makeColumn({ id: 1 })];
		const cards = [makeCard({ id: 10, column_id: 1 })];

		const result = buildBoardResponse(columns, cards, new Map());

		expect(result.columns[0].cards[0].assignees).toEqual([]);
	});

	it("maps assignees from the lookup map", () => {
		const columns = [makeColumn({ id: 1 })];
		const cards = [makeCard({ id: 10, column_id: 1 })];
		const assignees = new Map([
			[
				10,
				[
					{
						id: 42,
						username: "alice",
						displayName: "Alice W",
					},
				],
			],
		]);

		const result = buildBoardResponse(columns, cards, assignees);

		expect(result.columns[0].cards[0].assignees).toEqual([
			{ id: 42, username: "alice", displayName: "Alice W" },
		]);
	});

	it("preserves card ordering from input", () => {
		const columns = [makeColumn({ id: 1 })];
		const cards = [
			makeCard({ id: 30, column_id: 1, position: 3 }),
			makeCard({ id: 10, column_id: 1, position: 1 }),
			makeCard({ id: 20, column_id: 1, position: 2 }),
		];

		const result = buildBoardResponse(columns, cards, new Map());

		expect(result.columns[0].cards.map((c) => c.id)).toEqual([30, 10, 20]);
	});

	it("maps all card fields correctly", () => {
		const columns = [makeColumn({ id: 1 })];
		const cards = [
			{
				id: 10,
				column_id: 1,
				title: "My Card",
				description: "Details here",
				position: 5,
				version: 3,
				created_at: "2026-06-01T10:00:00Z",
				started_at: "2026-06-02T08:00:00Z",
				done_at: "2026-06-03T16:00:00Z",
				due_date: "2026-06-10",
			},
		];

		const result = buildBoardResponse(columns, cards, new Map());
		const card = result.columns[0].cards[0];

		expect(card).toEqual({
			id: 10,
			columnId: 1,
			title: "My Card",
			description: "Details here",
			position: 5,
			version: 3,
			createdAt: "2026-06-01T10:00:00Z",
			startedAt: "2026-06-02T08:00:00Z",
			doneAt: "2026-06-03T16:00:00Z",
			dueDate: "2026-06-10",
			enteredColumnAt: null,
			assignees: [],
		});
	});

	it("maps column fields correctly", () => {
		const columns = [
			{
				id: 5,
				title: "Done",
				position: 3,
				wip_limit: 5,
				policy: "auto",
				is_done: true,
				is_signable: false,
				signable_assignee_id: null,
				color: "powder-blue",
			},
		];

		const result = buildBoardResponse(columns, [], new Map());

		expect(result.columns[0]).toEqual({
			id: 5,
			title: "Done",
			position: 3,
			wipLimit: 5,
			policy: "auto",
			isDone: true,
			isSignable: false,
			signableAssigneeId: null,
			color: "powder-blue",
			cards: [],
		});
	});

	it("handles empty inputs gracefully", () => {
		const result = buildBoardResponse([], [], new Map());

		expect(result).toEqual({ columns: [] });
	});
});
