// @vitest-environment node
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propertyParams } from "../../shared/propertyParams.test-support";
import {
	buildBoardTimeline,
	cardPercent,
	unscheduledCards,
} from "./boardTimelineModel";
import type { Card, Column } from "./boardTypes";

// Property tests for the board timeline model (#318). BoardTimelineView.test.tsx
// keeps what only a render shows: bar CSS, aria labels, drag rounding, colours.
// Expectations come from plain filters and integer day numbers, never from
// cardDates or placeBar. Replay a failure with FC_SEED=<seed> FC_PATH=<path>.

const DAY_MS = 86_400_000;
const fmt = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const dayOf = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const WINDOW_START = { min: dayOf("2020-01-01"), max: dayOf("2030-12-31") };

function card(patch: Partial<Card> & { id: number }): Card {
	return {
		columnId: 1,
		title: `Card ${patch.id}`,
		description: "",
		position: patch.id,
		version: 1,
		createdAt: "",
		updatedAt: "",
		startedAt: null,
		doneAt: null,
		dueDate: null,
		startDate: null,
		assignees: [],
		...patch,
	};
}

function column(id: number, position: number, cards: Card[]): Column {
	return {
		id,
		title: `Column ${id}`,
		position,
		wipLimit: null,
		policy: "",
		isDone: false,
		statusRole: "backlog" as const,
		isSignable: false,
		signableAssigneeId: null,
		color: null,
		cards,
	};
}

/** A date near the window edges most of the time, sometimes far outside. */
function dateNear(windowStart: number, days: number) {
	return fc
		.oneof(
			fc.constantFrom(-1, 0, days - 1, days),
			fc.integer({ min: -3, max: days + 3 }),
			fc.integer({ min: -400, max: 400 }),
		)
		.map((offset) => fmt(windowStart + offset));
}

/** A board and a window, with cards dated around that window. */
const scenario = fc
	.record({
		windowStart: fc.integer(WINDOW_START),
		days: fc.integer({ min: 1, max: 60 }),
	})
	.chain(({ windowStart, days }) => {
		const date = dateNear(windowStart, days);
		const cardPatch = fc.record({
			// startDate may be missing, null or set; dueDate null or set.
			startDate: fc.oneof(fc.constant(undefined), fc.constant(null), date),
			dueDate: fc.option(date, { nil: null }),
			done: fc.boolean(),
		});
		return fc.record({
			windowStart: fc.constant(windowStart),
			days: fc.constant(days),
			columns: fc.array(fc.array(cardPatch, { maxLength: 8 }), {
				maxLength: 5,
			}),
			positions: fc.uniqueArray(fc.integer({ min: 0, max: 50 }), {
				minLength: 5,
				maxLength: 5,
			}),
		});
	})
	.map(({ windowStart, days, columns, positions }) => {
		let nextId = 1;
		const board = columns.map((patches, i) =>
			column(
				i + 1,
				positions[i],
				patches.map(({ done, ...dates }) =>
					card({
						id: nextId++,
						columnId: i + 1,
						doneAt: done ? "2026-12-10T10:00:00Z" : null,
						...dates,
					}),
				),
			),
		);
		return { windowStart, days, board };
	});

const hasDate = (c: Card) => c.startDate != null || c.dueDate != null;
const ids = (cards: Card[]) => cards.map((c) => c.id);

describe("board timeline model properties", () => {
	it("groups every dated card once, by column position then card order", () => {
		fc.assert(
			fc.property(scenario, ({ windowStart, days, board }) => {
				const groups = buildBoardTimeline(board, fmt(windowStart), days);
				const byPosition = [...board].sort((a, b) => a.position - b.position);
				expect(groups.map((g) => g.column.id)).toEqual(
					byPosition.map((c) => c.id),
				);
				for (const [i, group] of groups.entries()) {
					expect(group.rows.map((row) => row.card.id)).toEqual(
						ids(byPosition[i].cards.filter(hasDate)),
					);
				}
				// Dated rows and the unscheduled list split the board's cards.
				expect(ids(unscheduledCards(board))).toEqual(
					ids(byPosition.flatMap((c) => c.cards.filter((x) => !hasDate(x)))),
				);
			}),
			propertyParams({ seed: 318_301, numRuns: 100 }),
		);
	});

	it("spans each card's dates and clips its bar exactly at the window edges", () => {
		fc.assert(
			fc.property(scenario, ({ windowStart, days, board }) => {
				const groups = buildBoardTimeline(board, fmt(windowStart), days);
				for (const { card: c, dates, bar } of groups.flatMap((g) => g.rows)) {
					const set = [c.startDate, c.dueDate].filter(
						(d): d is string => d != null,
					);
					const first = set.reduce((a, b) => (a <= b ? a : b));
					const last = set.reduce((a, b) => (a >= b ? a : b));
					expect(dates).toEqual({ start: first, end: last });
					const from = dayOf(first) - windowStart;
					const to = dayOf(last) - windowStart;
					if (to < 0 || from > days - 1) {
						expect(bar).toBeNull();
						continue;
					}
					expect(bar).toEqual({
						startCol: Math.max(from, 0),
						span: Math.min(to, days - 1) - Math.max(from, 0) + 1,
						clippedStart: from < 0,
						clippedEnd: to > days - 1,
					});
				}
			}),
			propertyParams({ seed: 318_302, numRuns: 100 }),
		);
	});

	it("rounds checklist progress to the nearest percent and shows done as 100", () => {
		const checklist = fc
			.integer({ min: 1, max: 9 })
			.chain((total) =>
				fc.integer({ min: 0, max: total }).map((done) => ({ done, total })),
			);
		fc.assert(
			fc.property(
				fc.option(checklist, { nil: undefined }),
				fc.boolean(),
				(list, done) => {
					const out = cardPercent(
						card({
							id: 1,
							checklist: list,
							doneAt: done ? "2026-12-10" : null,
						}),
					);
					expect(out).toBeGreaterThanOrEqual(0);
					expect(out).toBeLessThanOrEqual(100);
					expect(Number.isInteger(out)).toBe(true);
					if (done) expect(out).toBe(100);
					else if (!list) expect(out).toBe(0);
					else {
						// Nearest integer, in integers: |100*done/total - out| <= 1/2.
						expect(
							2 * Math.abs(100 * list.done - out * list.total),
						).toBeLessThanOrEqual(list.total);
					}
				},
			),
			propertyParams({ seed: 318_303, numRuns: 100 }),
		);
	});
});
