// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Card, Column } from "../../types";
import {
	deadlineDaysPast,
	restoreDraggedCard,
	summarizeBoard,
	workspaceCalendarDate,
} from "./boardOverviewStats";

function column(
	id: number,
	title: string,
	count: number,
	{ isDone = false, wipLimit = null }: Partial<Column> = {},
): Column {
	return {
		id,
		title,
		position: id,
		isDone,
		wipLimit,
		policy: "",
		isSignable: false,
		signableAssigneeId: null,
		color: null,
		cards: Array.from(
			{ length: count },
			(_, index): Card => ({
				id: id * 100 + index,
				columnId: id,
				title: `Task ${index + 1}`,
				description: "",
				position: index + 0.5,
				version: 1,
				createdAt: "2026-12-10T00:00:00Z",
				startedAt: "2026-12-11T00:00:00Z",
				doneAt: null,
				dueDate: null,
				assignees: [],
			}),
		),
	};
}

const today = "2026-12-15";

it("uses the workspace calendar date at the local midnight boundary", () => {
	const now = new Date("2026-12-14T17:05:00Z");
	expect(workspaceCalendarDate(now, "Asia/Jakarta")).toBe("2026-12-15");
	expect(workspaceCalendarDate(now, "UTC")).toBe("2026-12-14");
});

describe("board overview", () => {
	it("counts current columns even when older timestamps indicate a different stage", () => {
		const columns = [
			column(1, "Backlog", 11),
			column(2, "To Do", 4),
			column(3, "In Progress", 4),
			column(4, "In Review", 5),
			column(5, "Done", 14, { isDone: true }),
		];

		expect(summarizeBoard(columns, today)).toMatchObject({
			total: 38,
			done: 14,
			percentDone: 37,
			inProgress: 4,
			inReview: 5,
		});

		const moved = columns[3].cards.pop();
		if (!moved) throw new Error("Fixture is missing a review card");
		columns[4].cards.push({ ...moved, columnId: columns[4].id });
		expect(summarizeBoard(columns, today)).toMatchObject({
			total: 38,
			done: 15,
			percentDone: 39,
			inReview: 4,
		});
	});

	it("leaves the percentage blank when zero cards match", () => {
		expect(summarizeBoard([column(1, "Backlog", 0)], today)).toMatchObject({
			total: 0,
			percentDone: null,
		});
	});

	it("counts only open past deadlines and uses calendar days", () => {
		const open = column(1, "In Progress", 4);
		const done = column(2, "Done", 1, { isDone: true });
		open.cards[0].dueDate = "2026-12-14";
		open.cards[1].dueDate = "2026-12-14";
		open.cards[2].dueDate = today;
		done.cards[0].dueDate = "2026-12-14";

		expect(summarizeBoard([open, done], today).overdue).toBe(2);
		expect(deadlineDaysPast("2026-12-14", today)).toBe(1);
		expect(deadlineDaysPast(today, today)).toBe(0);
		expect(deadlineDaysPast(null, today)).toBeNull();
	});

	it("restores the failed move without removing a teammate's new task", () => {
		const before = [column(1, "To Do", 1), column(2, "In Review", 0)];
		const moved = { ...before[0].cards[0], columnId: 2 };
		const newCard = { ...moved, id: 999, columnId: 1 };
		const current = [
			{ ...before[0], cards: [newCard] },
			{ ...before[1], cards: [moved] },
		];

		const restored = restoreDraggedCard(current, before, moved.id);
		expect(restored[0].cards.map((card) => card.id)).toEqual([
			moved.id,
			newCard.id,
		]);
		expect(restored[1].cards).toEqual([]);
	});
});
