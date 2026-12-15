// @vitest-environment node
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propertyParams } from "../propertyParams.test-support";
import {
	addDays,
	type DragMode,
	dayDiff,
	rescheduleDates,
	shiftSpan,
} from "./ganttDates";

// Property tests for timeline day math (#318). ganttDates.test.ts and
// timelineReschedule.test.ts keep the exact one-day-bar regressions. The
// oracle here is plain integer day numbers, never the code under test.
// Replay a failure with FC_SEED=<seed> FC_PATH=<path>.

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 for a `YYYY-MM-DD` string. */
function dayOf(date: string): number {
	const [y, m, d] = date.split("-").map(Number);
	return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** `YYYY-MM-DD` for a day number, formatted without ganttDates. */
function fmt(day: number): string {
	return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

// Years 1970–2100 only: string comparison of dates needs four-digit years,
// and Date.UTC maps years 0–99 to 1900–1999.
const ANCHORS = [
	"1970-01-01",
	"2024-02-28",
	"2024-02-29",
	"2100-12-31",
	// Daylight-saving changes: US spring and fall, New Zealand fall and spring.
	"2026-03-08",
	"2026-11-01",
	"2026-04-05",
	"2026-09-27",
].map(dayOf);

const day = fc.oneof(
	fc.integer({ min: dayOf("1970-01-01"), max: dayOf("2100-12-31") }),
	fc.constantFrom(...ANCHORS),
);
const length = fc.integer({ min: 0, max: 400 });
const drag = fc.oneof(
	fc.integer({ min: -800, max: 800 }),
	fc.integer({ min: -5, max: 5 }),
);
const mode = fc.constantFrom<DragMode>("move", "start", "end");

/** The span a drag produces, in day numbers. */
function model(s: number, e: number, m: DragMode, days: number) {
	if (m === "move") return { s: s + days, e: e + days };
	if (m === "start") return { s: Math.min(s + days, e), e };
	return { s, e: Math.max(e + days, s) };
}

describe("timeline day math properties", () => {
	it("moves, stretches and shrinks a span like the day-number model", () => {
		fc.assert(
			fc.property(day, length, mode, drag, (s, len, m, days) => {
				const e = s + len;
				const next = shiftSpan({ start: fmt(s), end: fmt(e) }, m, days);
				const want = model(s, e, m, days);
				expect(next).toEqual({ start: fmt(want.s), end: fmt(want.e) });
				// Never inverted, and the fixed edge of an edge drag stays put.
				expect(dayOf(next.start)).toBeLessThanOrEqual(dayOf(next.end));
				if (m === "start") expect(next.end).toBe(fmt(e));
				if (m === "end") expect(next.start).toBe(fmt(s));
			}),
			propertyParams({ seed: 318_101, numRuns: 100 }),
		);
	});

	it("reports only the dates a drag really changes", () => {
		// Spans with start after end are out of contract: the server rejects
		// them for cards and tracker items, so they are never generated.
		const dates = fc
			.tuple(day, length, fc.constantFrom("both", "start", "end", "none"))
			.map(([s, len, kept]) => ({
				start: kept === "both" || kept === "start" ? fmt(s) : null,
				end: kept === "both" || kept === "end" ? fmt(s + len) : null,
			}));
		fc.assert(
			fc.property(dates, mode, drag, ({ start, end }, m, days) => {
				const change = rescheduleDates(start, end, m, days);
				if (days === 0 || (start === null && end === null)) {
					expect(change).toBeNull();
					return;
				}
				// A missing date takes the other one, so a one-day bar is a span.
				const s = dayOf(start ?? (end as string));
				const e = dayOf(end ?? (start as string));
				const want = model(s, e, m, days);
				if (want.s === s && want.e === e) {
					expect(change).toBeNull();
					return;
				}
				// A move keeps a missing date missing; a stretch fills it.
				const fill = m !== "move";
				const expected: { start?: string; end?: string } = {};
				if ((fill || start !== null) && fmt(want.s) !== start) {
					expected.start = fmt(want.s);
				}
				if ((fill || end !== null) && fmt(want.e) !== end) {
					expected.end = fmt(want.e);
				}
				expect(change).toEqual(expected);
				expect(change).not.toEqual({});
				if (m === "move" && start === null)
					expect(change).not.toHaveProperty("start");
				if (m === "move" && end === null)
					expect(change).not.toHaveProperty("end");
				const applied = {
					start: change?.start ?? start,
					end: change?.end ?? end,
				};
				if (applied.start !== null && applied.end !== null) {
					expect(dayOf(applied.start)).toBeLessThanOrEqual(dayOf(applied.end));
				}
			}),
			propertyParams({ seed: 318_102, numRuns: 100 }),
		);
	});

	it("adds and counts whole days like the day-number model", () => {
		fc.assert(
			fc.property(day, drag, (d, n) => {
				const date = fmt(d);
				expect(addDays(date, n)).toBe(fmt(d + n));
				expect(addDays(addDays(date, n), -n)).toBe(date);
				expect(dayDiff(date, addDays(date, n))).toBe(n);
			}),
			// Cheap, and boundary days (leap days, year ends) need more draws.
			propertyParams({ seed: 318_103, numRuns: 300 }),
		);
	});
});
