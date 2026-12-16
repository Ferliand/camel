import { formatDuration } from "../../shared/formatting";
import type { MetricsHistoryBucket } from "./boardTypes";

const DAY_MS = 24 * 60 * 60 * 1000;

// One consistent color per metric, from the creative brief palette.
export const COLORS = {
	throughput: "var(--chart-throughput)",
	leadTime: "var(--chart-lead-time)",
	cycleTime: "var(--chart-cycle-time)",
	wip: "var(--chart-wip)",
	grid: "var(--chart-grid)",
	tick: "var(--chart-tick)",
};

export const AXIS_TICK = { fill: COLORS.tick, fontSize: "0.75rem" };

export interface ChartPoint {
	week: string;
	throughput: number;
	leadDays: number | null;
	cycleDays: number | null;
	wip: number;
}

export function toChartPoints(history: MetricsHistoryBucket[]): ChartPoint[] {
	return history.map((b) => ({
		week: new Date(b.weekStart).toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
		}),
		throughput: b.throughput,
		leadDays:
			b.avgLeadTimeMs === null ? null : +(b.avgLeadTimeMs / DAY_MS).toFixed(1),
		cycleDays:
			b.avgCycleTimeMs === null
				? null
				: +(b.avgCycleTimeMs / DAY_MS).toFixed(1),
		wip: b.wipCount,
	}));
}

export type Tone = "good" | "bad" | "flat";

export interface Delta {
	direction: "up" | "down" | "flat";
	tone: Tone;
	text: string;
}

/** Week-over-week delta for counts (more is better when goodWhen="up"). */
export function countDelta(
	current: number | undefined,
	previous: number | undefined,
	goodWhen: "up" | "down" | "neutral",
): Delta | null {
	if (current === undefined || previous === undefined) return null;
	const diff = current - previous;
	if (diff === 0)
		return { direction: "flat", tone: "flat", text: "same as last week" };
	const direction = diff > 0 ? "up" : "down";
	const tone: Tone =
		goodWhen === "neutral" ? "flat" : direction === goodWhen ? "good" : "bad";
	return {
		direction,
		tone,
		text: `${diff > 0 ? "+" : "−"}${Math.abs(diff)} vs last week`,
	};
}

/** Week-over-week delta for durations (less is better). */
export function durationDelta(
	currentMs: number | null | undefined,
	previousMs: number | null | undefined,
): Delta | null {
	if (currentMs == null || previousMs == null) return null;
	const diff = currentMs - previousMs;
	if (Math.abs(diff) < 60 * 1000) {
		return { direction: "flat", tone: "flat", text: "same as last week" };
	}
	return {
		direction: diff > 0 ? "up" : "down",
		tone: diff > 0 ? "bad" : "good",
		text: `${diff > 0 ? "+" : "−"}${formatDuration(Math.abs(diff))} vs last week`,
	};
}
