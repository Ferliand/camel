import type { MyWorkItem } from "../../shared/myWorkTypes";
import {
	localDateInTimezone,
	sundayOnOrAfter,
} from "../../shared/workspaceDates";
import { dueDateForComparison } from "./myWorkOrdering";
import { normalizeMyWorkStatus } from "./myWorkStatus";

export interface MyWorkSummaryCounts {
	/** Due from today through this Sunday (overdue excluded). */
	dueThisWeek: number;
	dueToday: number;
	overdue: number;
	inProgress: number;
	notStarted: number;
}

interface WeekWindow {
	today: string;
	weekEnd: string;
}

/** Counts for the My Work hero and stat cards, per item's workspace-local date. */
export function summarizeMyWork(
	items: readonly MyWorkItem[],
	now: Date = new Date(),
): MyWorkSummaryCounts {
	const counts: MyWorkSummaryCounts = {
		dueThisWeek: 0,
		dueToday: 0,
		overdue: 0,
		inProgress: 0,
		notStarted: 0,
	};
	// Intl.DateTimeFormat is costly; resolve each timezone's window once.
	const windows = new Map<string, WeekWindow | null>();
	const windowFor = (timezone: string | null | undefined) => {
		const key = timezone ?? "";
		if (!windows.has(key)) {
			const today = localDateInTimezone(now, timezone);
			windows.set(
				key,
				today ? { today, weekEnd: sundayOnOrAfter(today) } : null,
			);
		}
		return windows.get(key) ?? null;
	};

	for (const item of items) {
		const group = normalizeMyWorkStatus(item);
		if (group === "completed" || group === "canceled") continue;
		if (group === "started") counts.inProgress += 1;
		if (group === "backlog") counts.notStarted += 1;

		const due = dueDateForComparison(item);
		const window = windowFor(item.workspace.timezone);
		if (!due || !window) continue;
		if (due < window.today) counts.overdue += 1;
		else if (due <= window.weekEnd) {
			counts.dueThisWeek += 1;
			if (due === window.today) counts.dueToday += 1;
		}
	}
	return counts;
}
