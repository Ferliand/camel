import type { MessageThread } from "./messagesTypes";
import type { ThreadFilter } from "./useThreads";

export function matchesFilter(
	row: MessageThread,
	filter: ThreadFilter,
): boolean {
	return (
		filter === "all" || (filter === "mentions" ? row.mentioned : row.unread)
	);
}

/**
 * Rows to render. A conversation read from the Unread tab stays listed while
 * it is open and leaves once the user moves on.
 */
export function visibleThreads(
	rows: MessageThread[],
	filter: ThreadFilter,
	openCardId: number | null,
): MessageThread[] {
	if (filter !== "unread") return rows;
	return rows.filter(
		(row) => row.cardId === openCardId || matchesFilter(row, filter),
	);
}

export function mergePage(
	current: MessageThread[],
	incoming: MessageThread[],
): MessageThread[] {
	const rows = new Map(current.map((row) => [row.cardId, row]));
	for (const row of incoming) {
		const existing = rows.get(row.cardId);
		if (existing) {
			if (row.lastComment.id > existing.lastComment.id)
				rows.set(row.cardId, row);
		} else rows.set(row.cardId, row);
	}
	return [...rows.values()].sort((a, b) => b.lastComment.id - a.lastComment.id);
}

export function appendPage(
	current: MessageThread[],
	incoming: MessageThread[],
): MessageThread[] {
	const rows = [...current];
	const positions = new Map(rows.map((row, index) => [row.cardId, index]));
	for (const row of incoming) {
		const position = positions.get(row.cardId);
		if (position === undefined) {
			positions.set(row.cardId, rows.length);
			rows.push(row);
		} else if (row.lastComment.id > rows[position]!.lastComment.id) {
			rows[position] = row;
		}
	}
	return rows;
}

export function upsertThread(
	current: MessageThread[],
	row: MessageThread,
	filter: ThreadFilter,
): MessageThread[] {
	const existing = current.find((item) => item.cardId === row.cardId);
	if (existing && row.lastComment.id < existing.lastComment.id) return current;
	if (!existing && !matchesFilter(row, filter)) return current;
	const rows = new Map(current.map((item) => [item.cardId, item]));
	rows.set(row.cardId, row);
	return [...rows.values()].sort((a, b) => b.lastComment.id - a.lastComment.id);
}
