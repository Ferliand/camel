import type { Column } from "../../types";

export type BoardStage = "done" | "inProgress" | "inReview";

export function workspaceCalendarDate(now: Date, timezone = "UTC"): string {
	const options = {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	} as const;
	try {
		return new Intl.DateTimeFormat("sv-SE", {
			...options,
			timeZone: timezone,
		}).format(now);
	} catch (error) {
		if (timezone === "UTC" || !(error instanceof RangeError)) throw error;
		return workspaceCalendarDate(now);
	}
}

export function boardStage(
	column: Pick<Column, "title" | "isDone">,
): BoardStage | null {
	if (column.isDone) return "done";
	const title = column.title.trim().toLowerCase().replace(/\s+/g, " ");
	if (title === "in progress") return "inProgress";
	if (title === "in review") return "inReview";
	return null;
}

export function deadlineDaysPast(
	dueDate: string | null,
	today: string | null,
): number | null {
	if (!dueDate || !today) return null;
	const days = (Date.parse(today) - Date.parse(dueDate)) / 86_400_000;
	return Number.isInteger(days) ? days : null;
}

export function summarizeBoard(columns: Column[], today: string | null) {
	const counts = { done: 0, inProgress: 0, inReview: 0 };
	let total = 0;
	let overdue = 0;
	for (const column of columns) {
		const stage = boardStage(column);
		total += column.cards.length;
		if (stage) counts[stage] += column.cards.length;
		if (stage !== "done" && today) {
			overdue += column.cards.filter(
				(card) => card.dueDate !== null && card.dueDate < today,
			).length;
		}
	}
	return {
		total,
		...counts,
		overdue,
		percentDone: total ? Math.round((counts.done / total) * 100) : null,
	};
}

export function restoreDraggedCard(
	columns: Column[],
	before: Column[],
	cardId: number,
	allowMissing = false,
): Column[] {
	const origin = before.find((column) =>
		column.cards.some((card) => card.id === cardId),
	);
	const current = columns
		.flatMap((column) => column.cards)
		.find((card) => card.id === cardId);
	const originalIndex =
		origin?.cards.findIndex((card) => card.id === cardId) ?? -1;
	const original = origin?.cards[originalIndex];
	if (
		!origin ||
		!original ||
		(!current && !allowMissing) ||
		(current && current.version > original.version)
	)
		return columns;
	return columns.map((column) => {
		if (column.id === origin.id) {
			const cards = column.cards.filter((card) => card.id !== cardId);
			cards.splice(originalIndex, 0, original);
			return { ...column, cards };
		}
		return column.cards.some((card) => card.id === cardId)
			? { ...column, cards: column.cards.filter((card) => card.id !== cardId) }
			: column;
	});
}
